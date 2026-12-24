import { LoadingScreen } from "@/components/LoadingScreen";
import { Redirect } from "expo-router";
import { useCallback, useEffect, useReducer, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MarketCard, type MarketEntry } from "@/components/MarketCard";
import { MarketStakeSheet } from "@/components/MarketStakeSheet";
import { XlmStake } from "@/components/XlmStake";
import { QuestionView } from "@/components/QuestionView";
import { RoundResult } from "@/components/RoundResult";
import { DEFAULT_STAKE_PRESETS, StakeSelector } from "@/components/StakeSelector";
import { TopicChips, topicLabel } from "@/components/TopicChips";
import { WalletBadge } from "@/components/WalletBadge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import {
  answerRound,
  getWallet,
  listMarkets,
  stakeOnMarket,
  startRound,
  type StartRoundInput,
} from "@/lib/api.gen";
import {
  applyMarketStake,
  callsPhase,
  resultStatus,
  startableCall,
  type CallsPhase,
} from "@/lib/calls";
import { readable } from "@/lib/layout";
import { formatCents } from "@/lib/money";
import { apiErrorText } from "@/lib/session";
import { useSession } from "@/lib/supabase-auth";

export default function CallsScreen() {
  const insets = useSafeAreaInsets();
  const { session, loading } = useSession();

  // Quiz Calls picker state.
  const [topic, setTopic] = useState<StartRoundInput["topic"] | null>(null);
  const [stakeCents, setStakeCents] = useState<number>(DEFAULT_STAKE_PRESETS[0]);
  const [phase, dispatch] = useReducer(callsPhase, { kind: "picker" } as CallsPhase);
  const [startError, setStartError] = useState<string | null>(null);

  // Wallet balance as the screen last heard it (getWallet, then every settling API response).
  const [balanceCents, setBalanceCents] = useState<number | null>(null);

  // Live predictions (Requirement 6.1) and the stake sheet opened from a market card.
  const [markets, setMarkets] = useState<MarketEntry[] | null>(null);
  const [marketsLoading, setMarketsLoading] = useState(false);
  const [marketsError, setMarketsError] = useState<string | null>(null);
  const [sheetMarket, setSheetMarket] = useState<MarketEntry | null>(null);
  const [staking, setStaking] = useState(false);
  const [stakeError, setStakeError] = useState<string | null>(null);

  const refreshBalance = useCallback(async () => {
    try {
      const wallet = await getWallet();
      setBalanceCents(wallet.balanceCents);
    } catch {
      // silent — the badge falls back to its own fetch and stale figures stay on screen
    }
  }, []);

  const loadMarkets = useCallback(async () => {
    setMarketsLoading(true);
    setMarketsError(null);
    try {
      const list = await listMarkets();
      setMarkets(list.markets);
    } catch (error) {
      // Non-blocking (Requirement 6.1): keep whatever was loaded before and offer a retry.
      setMarketsError(apiErrorText(error, "Live predictions didn't load — try again."));
    } finally {
      setMarketsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    void refreshBalance();
    void loadMarkets();
  }, [session, refreshBalance, loadMarkets]);

  async function makeCall(): Promise<void> {
    const pickedTopic = topic;
    // Narrowing the pick by hand: startableCall's boolean guard alone does not rule null out for the compiler.
    if (
      pickedTopic === null ||
      !startableCall(pickedTopic, stakeCents) ||
      phase.kind !== "picker"
    ) {
      return;
    }
    dispatch({ type: "startRequested" });
    setStartError(null);
    try {
      const round = await startRound({ topic: pickedTopic, stakeCents });
      dispatch({ type: "started", round });
    } catch (error) {
      // Inline under the button (Requirement 1.7): the pick stays and the button re-enables.
      setStartError(apiErrorText(error, "The call didn't start — try again."));
      dispatch({ type: "startFailed" });
    }
  }

  async function settleCall(roundId: string, pickedIndex: number | null): Promise<void> {
    dispatch({ type: "answered", pickedIndex });
    try {
      const outcome = await answerRound({ id: roundId, pickedIndex });
      // The settled balance feeds the badge straight from the response (Requirement 1.9).
      setBalanceCents(outcome.balanceCents);
      dispatch({ type: "settled", outcome });
    } catch (error) {
      dispatch({ type: "settleFailed" });
      setStartError(apiErrorText(error, "The result didn't come back — try another call."));
    }
  }

  async function backOutcome(optionIndex: number, stake: number): Promise<void> {
    const market = sheetMarket;
    if (market === null || staking) return;
    setStaking(true);
    setStakeError(null);
    try {
      const result = await stakeOnMarket({ id: market.id, optionIndex, stakeCents: stake });
      setBalanceCents(result.balanceCents);
      // Pools grow at once from the confirmed stake (Requirement 6.4); the fresh snapshot follows.
      setMarkets((previous) =>
        previous === null ? previous : applyMarketStake(previous, market.id, optionIndex, stake),
      );
      setSheetMarket(null);
      void loadMarkets();
    } catch (error) {
      // Inline in the sheet, balance untouched (Requirement 6.6).
      setStakeError(apiErrorText(error, "The call didn't go through — try again."));
    } finally {
      setStaking(false);
    }
  }

  function resetCall(): void {
    setStartError(null);
    dispatch({ type: "playAgain" });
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
      >
        {phase.kind === "live" ? (
          <QuestionView
            question={phase.round.question}
            options={phase.round.options}
            secondsLeft={phase.round.seconds}
            onAnswer={(pickedIndex) => void settleCall(phase.round.id, pickedIndex)}
          />
        ) : phase.kind === "answering" ? (
          <View className="items-center justify-center gap-stack px-margin py-hero">
            <Text variant="subtitle">Locking in your call…</Text>
            <Text variant="caption">The clock stopped the moment you picked.</Text>
          </View>
        ) : phase.kind === "result" ? (
          <RoundResult
            status={resultStatus(phase.outcome.status)}
            correctIndex={phase.outcome.correctIndex}
            options={phase.round.options}
            pickedIndex={phase.pickedIndex}
            payoutCents={phase.outcome.payoutCents}
            onPlayAgain={resetCall}
          />
        ) : phase.kind === "answerFailed" ? (
          <Card className="gap-group p-margin">
            <Text variant="subtitle">
              {startError ?? "The result didn't come back — try another call."}
            </Text>
            <Text variant="caption">
              Your pick didn't reach the desk, so nothing was settled from this call.
            </Text>
            <Button onPress={resetCall}>Call again</Button>
          </Card>
        ) : (
          <Card className="gap-group p-margin">
            <Text variant="title" className="text-center">
              Make your call
            </Text>
            <Text variant="caption" className="text-center">
              Pick a topic, back your stake and beat the clock — a correct call pays the multiplier.
            </Text>
            <Text variant="subtitle">Topic</Text>
            <TopicChips
              selected={topic}
              onSelect={(picked) => setTopic(picked as StartRoundInput["topic"])}
            />
            <Text variant="subtitle">Stake</Text>
            <StakeSelector value={stakeCents} onChange={setStakeCents} />
            <Text variant="caption">
              Backing {topic === null ? "a topic" : topicLabel(topic)} for {formatCents(stakeCents)}
            </Text>
            <Button
              onPress={() => void makeCall()}
              disabled={!startableCall(topic, stakeCents) || phase.kind === "starting"}
            >
              {phase.kind === "starting" ? "Locking it in…" : "Make your call"}
            </Button>
            {startError !== null ? <Text className="text-destructive">{startError}</Text> : null}
          </Card>
        )}

        {/* Live predictions sit below the quiz calls section (Requirement 6.1) once the clock is idle. */}
        {phase.kind === "live" || phase.kind === "answering" ? null : (
          <View className="mt-group gap-stack" accessibilityLabel="Live predictions">
            <Text variant="subtitle">Live predictions</Text>
            {marketsError !== null ? (
              <Card className="gap-stack p-inset">
                <Text className="text-destructive">{marketsError}</Text>
                <Button
                  variant="ghost"
                  onPress={() => void loadMarkets()}
                  disabled={marketsLoading}
                >
                  {marketsLoading ? "Loading…" : "Try again"}
                </Button>
              </Card>
            ) : null}
            {markets === null && marketsError === null
              ? [0, 1].map((row) => (
                  <View
                    key={row}
                    className="gap-stack rounded-card border border-border bg-card px-inset py-item"
                  >
                    <View className="h-[14px] w-2/3 rounded-control bg-muted" />
                    <View className="h-[14px] w-1/3 rounded-control bg-muted" />
                  </View>
                ))
              : null}
            {markets !== null && markets.length === 0 ? (
              <Text variant="caption">No live predictions right now — check back soon.</Text>
            ) : null}
            {session && <XlmStake owner={session.user.id} />}
            {markets?.map((market) => (
              <MarketCard key={market.id} market={market} onPress={() => setSheetMarket(market)} />
            ))}
          </View>
        )}
      </ScrollView>

      {sheetMarket !== null ? (
        <MarketStakeSheet
          market={sheetMarket}
          visible
          onClose={() => {
            setSheetMarket(null);
            setStakeError(null);
          }}
          onConfirm={(optionIndex, stake) => void backOutcome(optionIndex, stake)}
          submitting={staking}
          error={stakeError}
        />
      ) : null}
    </View>
  );
}
