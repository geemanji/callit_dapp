import { LoadingScreen } from "@/components/LoadingScreen";
import { Redirect } from "expo-router";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CreateSessionSheet } from "@/components/CreateSessionSheet";
import { JoinSessionSheet } from "@/components/JoinSessionSheet";
import { SessionFinished } from "@/components/SessionFinished";
import { SessionLobby } from "@/components/SessionLobby";
import { SessionQuestion } from "@/components/SessionQuestion";
import { topicLabel } from "@/components/TopicChips";
import { WalletBadge } from "@/components/WalletBadge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import {
  createSession,
  getSession,
  getWallet,
  joinSession,
  listSessions,
  previewSession,
  type ListSessionsOutput,
  type PreviewSessionOutput,
} from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { formatCents } from "@/lib/money";
import {
  sessionStatusColor,
  sessionStatusLabel,
  sessionsPhase,
  startableSession,
  type SessionsPhase,
} from "@/lib/sessions";
import { apiErrorText, fundingLabel } from "@/lib/session";
import { useSession } from "@/lib/supabase-auth";

type SessionRow = ListSessionsOutput["sessions"][number];
type InviteRow = ListSessionsOutput["invites"][number];
type SheetKind = "none" | "create" | "join";

// The lobby refreshes itself so late joiners and the host's start land without a pull (Requirement 3.6).
const LOBBY_POLL_MS = 3000;

export default function MultiplayerScreen() {
  const insets = useSafeAreaInsets();
  const { session, loading } = useSession();

  // Sessions list (Requirement 3.2): the player's sessions and their pending invites.
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [rooms, setRooms] = useState<(InviteRow & { players: number })[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // The screen's phase machine (design.md "Multiplayer Screen"): list → lobby → live → finished.
  const [phase, dispatch] = useReducer(sessionsPhase, { kind: "list" } as SessionsPhase);
  // An inline error for entering a session from the list; the list below it stays usable.
  const [flowError, setFlowError] = useState<string | null>(null);

  // The create and join sheets (Requirements 3.3, 3.4): errors stay inside the open sheet (3.11).
  const [sheet, setSheet] = useState<SheetKind>("none");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinPreview, setJoinPreview] = useState<PreviewSessionOutput | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Wallet balance as the screen last heard it, so money-moving session actions refresh the badge.
  const [balanceCents, setBalanceCents] = useState<number | null>(null);
  // The finished session whose payout the badge last refreshed for.
  const settledFor = useRef<string | null>(null);

  const refreshBalance = useCallback(async () => {
    try {
      const wallet = await getWallet();
      setBalanceCents(wallet.balanceCents);
    } catch {
      // silent — the badge falls back to its own fetch and stale figures stay on screen
    }
  }, []);

  const loadSessions = useCallback(async () => {
    setListError(null);
    try {
      const list = await listSessions();
      setSessions(list.sessions);
      setInvites(list.invites);
      setRooms(list.publicRooms ?? []);
    } catch (error) {
      // Non-blocking (Requirement 3.2): keep whatever was loaded before and offer a retry.
      setListError(apiErrorText(error, "Your sessions didn't load — try again."));
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    void refreshBalance();
    void loadSessions();
  }, [session, refreshBalance, loadSessions]);

  // A payout lands when a session finishes; refresh the badge once per finished session.
  useEffect(() => {
    if (phase.kind !== "finished") return;
    if (settledFor.current === phase.session.id) return;
    settledFor.current = phase.session.id;
    void refreshBalance();
  }, [phase, refreshBalance]);

  // The lobby polls `getSession` so joiners, invites and the host's start reach this player
  // (Requirement 3.6); the live phase polls inside SessionQuestion and reports back instead.
  const lobbySessionId = phase.kind === "lobby" ? phase.session.id : null;
  useEffect(() => {
    if (lobbySessionId === null) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const next = await getSession({ id: lobbySessionId });
        if (!cancelled) dispatch({ type: "sessionRefreshed", session: next });
      } catch {
        // Keep the last snapshot; the next tick retries.
      }
    };
    const interval = setInterval(() => void poll(), LOBBY_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [lobbySessionId]);

  /** Fetches a session and moves the phase machine onto whatever its status calls for. */
  const enterSession = useCallback(async (id: string): Promise<void> => {
    setFlowError(null);
    try {
      const detail = await getSession({ id });
      dispatch({ type: "sessionEntered", session: detail });
    } catch (error) {
      setFlowError(apiErrorText(error, "That session didn't open — try again."));
    }
  }, []);

  function returnToList(): void {
    dispatch({ type: "returnedToList" });
    setFlowError(null);
    // The list refreshes as the flow returns to it, so leaving and settling both show fresh rows.
    void loadSessions();
    void refreshBalance();
  }

  function openCreate(): void {
    setCreateError(null);
    setSheet("create");
  }

  function openJoin(): void {
    setJoinError(null);
    setPreviewError(null);
    setJoinPreview(null);
    setSheet("join");
  }

  async function createConfirmed(
    topic: string,
    stakeCents: number,
    funding: "creator" | "each",
    publicRoom: boolean,
  ): Promise<void> {
    if (!startableSession(topic, stakeCents) || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createSession({ topic, stakeCents, funding, ...(publicRoom && {publicRoom}) });
      // Success closes the sheet and drops the creator straight into their lobby.
      setSheet("none");
      await enterSession(created.id);
      void refreshBalance();
      void loadSessions();
    } catch (error) {
      // Inline in the sheet (Requirement 3.11): the picks stay and the sheet stays open.
      setCreateError(apiErrorText(error, "The session didn't open — try again."));
    } finally {
      setCreating(false);
    }
  }

  async function joinConfirmed(code: string): Promise<void> {
    if (code === "" || joining) return;
    setJoining(true);
    setJoinError(null);
    try {
      const joined = await joinSession({ code });
      // Success closes the sheet and lands the player in the session's lobby (Requirement 3.4).
      setSheet("none");
      setJoinPreview(null);
      setPreviewError(null);
      await enterSession(joined.id);
      void refreshBalance();
      void loadSessions();
    } catch (error) {
      // Inline in the sheet (Requirement 3.11): the code and the preview stay on screen.
      setJoinError(apiErrorText(error, "That code didn't get you in — try again."));
    } finally {
      setJoining(false);
    }
  }

  /** An invite tap previews the session first (Requirement 3.5), then joins it from the sheet. */
  async function invitePressed(invite: InviteRow): Promise<void> {
    setJoinError(null);
    setJoinPreview(null);
    setPreviewError(null);
    setPreviewing(true);
    setSheet("join");
    try {
      const preview = await previewSession({ code: invite.code });
      setJoinPreview(preview);
    } catch (error) {
      setPreviewError(apiErrorText(error, "That invite didn't preview — try again."));
    } finally {
      setPreviewing(false);
    }
  }

  function onRefresh(): void {
    setRefreshing(true);
    void loadSessions().finally(() => setRefreshing(false));
  }

  if (loading) return <LoadingScreen />;
  if (!session) return <Redirect href="/sign-in" />;

  return (
    <View className="flex-1 bg-background">
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, alignItems: "flex-end" }}>
        <WalletBadge balanceCents={balanceCents} />
      </View>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          ...readable,
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: insets.bottom + 32,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#eef20a"
            colors={["#eef20a"]}
            progressBackgroundColor="#10141b"
          />
        }
      >
        {phase.kind === "list" ? (
          <>
            <Text variant="title">Group sessions</Text>
            <Text variant="caption">
              Call it together — the sharpest caller in the room takes the pot.
            </Text>

            {/* Entry points (Requirement 3.1). */}
            <View className="mt-item flex-row gap-stack">
              <Button className="flex-1" onPress={openCreate}>
                Create session
              </Button>
              <Button variant="tinted" className="flex-1" onPress={openJoin}>
                Join session
              </Button>
            </View>

            {flowError !== null ? (
              <Text className="mt-item text-destructive">{flowError}</Text>
            ) : null}

            {/* The player's sessions (Requirement 3.2). */}
            <Text className="mt-group text-[13px] font-semibold uppercase tracking-widest text-muted-foreground">
              Your sessions
            </Text>
            {listError !== null ? (
              <Card className="mt-item gap-stack p-inset">
                <Text className="text-destructive">{listError}</Text>
                <Button variant="ghost" onPress={() => void loadSessions()} disabled={listLoading}>
                  {listLoading ? "Loading…" : "Try again"}
                </Button>
              </Card>
            ) : null}
            {listLoading && sessions === null && listError === null
              ? [0, 1].map((row) => (
                  <View key={row} className="mt-item gap-stack rounded-card bg-card p-inset">
                    <View className="h-[14px] w-2/3 rounded-control bg-muted" />
                    <View className="h-[14px] w-1/3 rounded-control bg-muted" />
                  </View>
                ))
              : null}
            {sessions !== null && sessions.length === 0 && listError === null ? (
              <Text className="mt-item text-muted-foreground">
                No sessions yet — create one and share the code.
              </Text>
            ) : null}
            {sessions?.map((entry) => (
              <Pressable
                key={entry.id}
                onPress={() => void enterSession(entry.id)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${topicLabel(entry.topic)} session, ${sessionStatusLabel(entry.status)}`}
              >
                <Card className="mt-item gap-stack p-inset">
                  <View className="flex-row items-center justify-between gap-item">
                    <Text className="text-[15px] font-medium text-foreground">
                      {topicLabel(entry.topic)}
                    </Text>
                    <View className="rounded-full border border-border bg-secondary px-item py-1">
                      <Text
                        className="text-xs font-semibold"
                        style={{ color: sessionStatusColor(entry.status) }}
                      >
                        {sessionStatusLabel(entry.status)}
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row flex-wrap gap-item">
                    <Text variant="caption">Stake {formatCents(entry.stakeCents)}</Text>
                    <Text variant="caption">{fundingLabel(entry.funding)}</Text>
                    <Text variant="caption">
                      {entry.players} player{entry.players === 1 ? "" : "s"}
                    </Text>
                    <Text variant="caption">Pot {formatCents(entry.potCents)}</Text>
                  </View>
                  {entry.status === "finished" ? (
                    <Text variant="caption">
                      {entry.payoutCents > 0
                        ? `You took home ${formatCents(entry.payoutCents)}`
                        : "No payout this time"}
                    </Text>
                  ) : (
                    <Text variant="caption">
                      {entry.isCreator ? "You host this session" : "You are in this session"} · code{" "}
                      {entry.code}
                    </Text>
                  )}
                </Card>
              </Pressable>
            ))}

            <Text variant="subtitle">Public rooms</Text>
            {!rooms.length && <Text variant="caption">No open rooms yet.</Text>}
            {rooms.map(room => (
              <Button key={room.code} variant="tinted" onPress={() => void invitePressed(room)}>
                {`${topicLabel(room.topic)} · ${room.hostName} · ${room.players} players`}
              </Button>
            ))}
            {/* Pending invites (Requirements 3.2, 3.5): each row previews then joins. */}
            <Text className="mt-group text-[13px] font-semibold uppercase tracking-widest text-muted-foreground">
              Invites
            </Text>
            {invites.length === 0 ? (
              <Text className="mt-item text-muted-foreground">
                No invites waiting. Friends can invite you using your Callit email.
              </Text>
            ) : null}
            {invites.map((invite) => (
              <Pressable
                key={invite.code}
                onPress={() => void invitePressed(invite)}
                accessibilityRole="button"
                accessibilityLabel={`Preview invite from ${invite.hostName}, ${topicLabel(invite.topic)}`}
              >
                <Card className="mt-item gap-stack p-inset">
                  <View className="flex-row items-center justify-between gap-item">
                    <Text className="text-[15px] font-medium text-foreground">
                      {topicLabel(invite.topic)}
                    </Text>
                    <Text className="text-xs font-semibold text-primary">
                      Tap to preview &amp; join
                    </Text>
                  </View>
                  <View className="flex-row flex-wrap gap-item">
                    <Text variant="caption">Host {invite.hostName}</Text>
                    <Text variant="caption">Stake {formatCents(invite.stakeCents)}</Text>
                    <Text variant="caption">{fundingLabel(invite.funding)}</Text>
                  </View>
                  <Text variant="caption">Code {invite.code}</Text>
                </Card>
              </Pressable>
            ))}
          </>
        ) : phase.kind === "lobby" ? (
          <SessionLobby
            session={phase.session}
            onStarted={() => void enterSession(phase.session.id)}
            onLeft={returnToList}
          />
        ) : phase.kind === "live" ? (
          <SessionQuestion
            session={phase.session}
            onSessionChange={(next) => dispatch({ type: "sessionRefreshed", session: next })}
          />
        ) : (
          <SessionFinished session={phase.session} onBack={returnToList} />
        )}
      </ScrollView>

      <CreateSessionSheet
        visible={sheet === "create"}
        onClose={() => {
          setSheet("none");
          setCreateError(null);
        }}
        onConfirm={(topic, stakeCents, funding, publicRoom) => void createConfirmed(topic, stakeCents, funding, publicRoom)}
        submitting={creating}
        error={createError}
      />

      <JoinSessionSheet
        visible={sheet === "join"}
        preview={joinPreview}
        previewing={previewing}
        previewError={previewError}
        onClose={() => {
          setSheet("none");
          setJoinError(null);
          setPreviewError(null);
          setJoinPreview(null);
        }}
        onJoin={(code) => void joinConfirmed(code)}
        submitting={joining}
        error={joinError}
      />
    </View>
  );
}
