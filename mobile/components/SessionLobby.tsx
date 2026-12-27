import { useState } from "react";
import { View } from "react-native";

import { topicLabel } from "@/components/TopicChips";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { inviteToSession, leaveSession, startSession } from "@/lib/api.gen";
import { formatCents } from "@/lib/money";
import { apiErrorText, fundingLabel, type SessionDetailLike } from "@/lib/session";
import { cn } from "@/lib/utils";

interface SessionLobbyProps {
  /** The session as `getSession` last returned it; a refreshed snapshot re-renders the lobby. */
  session: SessionDetailLike;
  /** The creator's start succeeded (Requirement 3.7): the parent moves the flow to live play. */
  onStarted: () => void;
  /** `leaveSession` succeeded, or the session was cancelled: the parent returns to the sessions list. */
  onLeft: () => void;
}

// Enough shape to say the email is worth sending to the invite endpoint.
const EMAIL_LIKE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The session waiting room (Requirement 3.6): the code badge players share, the player list, an
 * invite-by-email row and the Start / Leave actions. Start is the creator's alone and calls
 * `startSession`; the creator's Leave first warns that cancelling ends the session for everyone
 * (Requirement 3.10) before `leaveSession` runs. Every failure lands as inline text in the lobby.
 */
export function SessionLobby({ session, onStarted, onLeft }: SessionLobbyProps) {
  const [email, setEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  // The creator's Leave confirmation step (Requirement 3.10): the warning stays inline in the lobby.
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  async function invite(): Promise<void> {
    const trimmed = email.trim();
    if (trimmed === "" || inviting) return;
    if (!EMAIL_LIKE.test(trimmed)) {
      setInviteNotice(null);
      setInviteError("Enter the email your friend signs in with.");
      return;
    }
    setInviting(true);
    setInviteError(null);
    setInviteNotice(null);
    try {
      const result = await inviteToSession({ id: session.id, email: trimmed });
      setInviteNotice(result.emailSent ? "Invite email queued for " + trimmed + "." : "Saved in Callit. Email wasn’t sent. Share the code above directly.");
      setEmail("");
    } catch (error) {
      setInviteError(apiErrorText(error, "The invite didn't send — try again."));
    } finally {
      setInviting(false);
    }
  }

  async function start(): Promise<void> {
    if (starting) return;
    setStarting(true);
    setStartError(null);
    try {
      await startSession({ id: session.id });
      onStarted();
    } catch (error) {
      setStartError(apiErrorText(error, "The session didn't start — try again."));
    } finally {
      setStarting(false);
    }
  }

  async function leave(): Promise<void> {
    if (leaving) return;
    setLeaving(true);
    setLeaveError(null);
    try {
      await leaveSession({ id: session.id });
      onLeft();
    } catch (error) {
      setLeaveError(apiErrorText(error, "Leaving failed — try again."));
    } finally {
      setLeaving(false);
    }
  }

  return (
    <View className="flex-1 gap-group px-margin" accessibilityLabel="Session lobby">
      <Card className="gap-stack p-inset">
        <View className="items-center rounded-control border border-primary bg-primary/15 px-inset py-item">
          <Text
            className="text-3xl font-bold tracking-[0.3em] text-primary"
            accessibilityLabel={`Session code ${session.code}`}
          >
            {session.code}
          </Text>
          <Text variant="caption">Share this code to invite players</Text>
        </View>
        <View className="flex-row flex-wrap gap-stack">
          <View className="rounded-full border border-border bg-secondary px-item py-1">
            <Text className="text-xs text-secondary-foreground">{topicLabel(session.topic)}</Text>
          </View>
          <View className="rounded-full border border-border bg-secondary px-item py-1">
            <Text className="text-xs text-secondary-foreground">
              {fundingLabel(session.funding)}
            </Text>
          </View>
        </View>
        <View className="flex-row flex-wrap gap-stack">
          <Text variant="caption">Stake {formatCents(session.stakeCents)}</Text>
          <Text variant="caption">Pot {formatCents(session.potCents)}</Text>
          <Text variant="caption">
            {session.questionCount} question{session.questionCount === 1 ? "" : "s"}
          </Text>
        </View>
      </Card>

      <View className="gap-stack" accessibilityLabel="Players">
        <Text variant="subtitle">Players ({session.players.length})</Text>
        {session.players.map((player, index) => (
          <Card
            key={`${player.name}:${index}`}
            className="flex-row items-center justify-between gap-stack px-inset py-item"
          >
            <Text className={cn("text-base", player.isMe && "font-semibold text-primary")}>
              {player.name}
            </Text>
            <Text variant="caption">
              {[player.isMe ? "You" : null, player.isHost ? "Host" : null]
                .filter(Boolean)
                .join(" · ") || `Score ${player.score}`}
            </Text>
          </Card>
        ))}
      </View>

      <View className="gap-stack" accessibilityLabel="Invite a player">
        <Text variant="subtitle">Invite by email</Text>
        <Input
          value={email}
          onChangeText={(text) => setEmail(text)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder="friend@example.com"
          accessibilityLabel="Invite email"
        />
        <Button
          variant="tinted"
          onPress={() => void invite()}
          disabled={inviting || email.trim() === ""}
        >
          {inviting ? "Saving…" : "Invite player"}
        </Button>
        {inviteNotice !== null ? (
          <Text variant="caption" className="text-primary">
            {inviteNotice}
          </Text>
        ) : null}
        {inviteError !== null ? <Text className="text-destructive">{inviteError}</Text> : null}
      </View>

      <View className="gap-stack">
        {session.isCreator && confirmingCancel ? (
          <>
            <Text className="text-destructive">
              You started this session — cancelling ends it for everyone and returns every stake.
            </Text>
            <View className="flex-row gap-stack">
              <Button
                variant="tinted"
                onPress={() => void leave()}
                disabled={leaving}
                className="flex-1"
              >
                {leaving ? "Cancelling…" : "Cancel session"}
              </Button>
              <Button variant="ghost" onPress={() => setConfirmingCancel(false)} className="flex-1">
                Stay in the lobby
              </Button>
            </View>
          </>
        ) : (
          <View className="flex-row gap-stack">
            <Button
              variant="ghost"
              onPress={() => (session.isCreator ? setConfirmingCancel(true) : void leave())}
              disabled={leaving}
              className="flex-1"
            >
              {session.isCreator ? "Leave session" : leaving ? "Leaving…" : "Leave session"}
            </Button>
            {session.isCreator ? (
              <Button onPress={() => void start()} disabled={starting} className="flex-1">
                {starting ? "Starting…" : "Start session"}
              </Button>
            ) : null}
          </View>
        )}
        {startError !== null ? <Text className="text-destructive">{startError}</Text> : null}
        {leaveError !== null ? <Text className="text-destructive">{leaveError}</Text> : null}
      </View>
    </View>
  );
}
