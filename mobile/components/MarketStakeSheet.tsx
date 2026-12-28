import { poolQuote } from "@/utils/pool";
import { useEffect, useState } from "react";
import { Modal, Pressable, View } from "react-native";

import type { MarketEntry } from "@/components/MarketCard";
import { StakeSelector } from "@/components/StakeSelector";
import { XlmStake } from "@/components/XlmStake";
import { useSession } from "@/lib/supabase-auth";
import { topicLabel } from "@/components/TopicChips";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { NGN, decimal, parseUnits } from "@/utils/assets";
import {
  backedOptionIndex,
  closesLabel,
  settledOutcomeLabel,
} from "@/lib/market";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

interface MarketStakeSheetProps {
  market: MarketEntry;
  /** The sheet only mounts its rows while the Calls screen has a market picked. */
  visible: boolean;
  /** Dismiss control; also what the hardware back gesture and the scrim call. */
  onClose: () => void;
  /**
   * Backs the picked outcome with the entered stake. The parent runs `stakeOnMarket` so it can also
   * refresh the balance badge and the market list (Requirements 6.4 / 6.6 context).
   */
  onConfirm: (optionIndex: number, stakeCents: number) => void;
  /** While the parent's stake call is in flight the confirm button stays disabled. */
  submitting?: boolean;
  /** An error from `stakeOnMarket`, rendered inline so the sheet stays open (Requirement 6.6). */
  error?: string | null;
}

const defaultStake = decimal(NGN.minStake, NGN.decimals);

function stakeInKobo(text: string) {
  try {
    const amount = Number(parseUnits(text, NGN));
    return amount >= Number(NGN.minStake) && amount <= Number(NGN.maxStake)
      ? amount
      : null;
  } catch {
    return null;
  }
}

/**
 * The prediction sheet opened from a MarketCard (Requirement 6.3): every outcome with its pool size and
 * the player's existing stake, a naira stake input with preset chips, and a "Back this call"
 * confirm button. A settled market swaps the input for the winning outcome and the player's payout
 * (Requirement 6.5); a stake error shows inline and never dismisses the sheet (Requirement 6.6).
 */
export function MarketStakeSheet({
  market,
  visible,
  onClose,
  onConfirm,
  submitting = false,
  error = null,
}: MarketStakeSheetProps) {
  const settled = market.status === "settled";
  const { session } = useSession();
  const accepting = market.status === "open";
  const winningLabel = settledOutcomeLabel(market);

  const [selected, setSelected] = useState<number | null>(() =>
    backedOptionIndex(market),
  );
  const [stake, setStake] = useState(defaultStake);

  // A different market resets the pick and the stake; sheet state never leaks across predictions.
  useEffect(() => {
    setSelected(backedOptionIndex(market));
    setStake(defaultStake);
  }, [market]);

  const stakeCents = stakeInKobo(stake);
  const canConfirm =
    accepting && selected !== null && stakeCents !== null && !submitting;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        className="flex-1 justify-end bg-black/60 px-margin pb-margin"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss prediction sheet"
      >
        {/* The sheet swallows taps so only the scrim or the close button dismisses it. */}
        <Pressable
          className="gap-group rounded-card bg-card p-margin"
          accessibilityLabel={`Back this call: ${market.question}`}
        >
          <View className="flex-row items-center justify-between gap-stack">
            <View className="rounded-full border border-border bg-secondary px-item py-1">
              <Text className="text-xs text-secondary-foreground">
                {topicLabel(market.topic)}
              </Text>
            </View>
            <Text variant="caption">{closesLabel(market.closesAt)}</Text>
          </View>
          <Text variant="subtitle">{market.question}</Text>
          {accepting && (
            <Text variant="caption">
              Naira estimates include your stake after a 5% platform fee.
              Multipliers change with the pool.
            </Text>
          )}

          <View className="gap-stack" accessibilityLabel="Outcomes">
            {market.options.map((option, index) => {
              const isSelected = selected === index;
              const { share, multiplier } = poolQuote(
                BigInt(market.poolCents),
                BigInt(option.poolCents),
              );
              const isWinner = settled && market.resultIndex === index;
              return (
                <Pressable
                  key={option.label}
                  onPress={() => setSelected(index)}
                  disabled={settled || !accepting}
                  accessibilityRole="button"
                  accessibilityLabel={`Outcome ${index + 1}: ${option.label}`}
                  accessibilityState={{
                    selected: isSelected || isWinner,
                    disabled: settled || !accepting,
                  }}
                  className={cn(
                    "overflow-hidden gap-stack rounded-control border border-border bg-secondary px-inset py-item active:bg-muted",
                    (isSelected || isWinner) && "border-primary bg-primary/15",
                  )}
                >
                  <View
                    pointerEvents="none"
                    className="absolute inset-y-0 left-0 bg-primary/20"
                    style={{ width: `${share}%` }}
                  />
                  <View className="flex-row items-center justify-between gap-stack">
                    <Text
                      className={cn(
                        "text-base",
                        isSelected || isWinner
                          ? "font-semibold text-primary"
                          : "text-secondary-foreground",
                      )}
                    >
                      {option.label}
                    </Text>
                    {isWinner ? (
                      <Text className="text-xs font-semibold text-primary">
                        Winning call
                      </Text>
                    ) : null}
                  </View>
                  <View className="flex-row flex-wrap gap-stack">
                    <Text variant="caption">
                      Pool {formatCents(option.poolCents)} · {share}%
                      {accepting && multiplier ? " · " + multiplier : ""}
                    </Text>
                    {option.myStakeCents > 0 ? (
                      <Text variant="caption">
                        You backed {formatCents(option.myStakeCents)}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {settled ? (
            <View className="gap-stack">
              <Text className="font-semibold text-primary">
                {winningLabel !== null
                  ? `Called it: ${winningLabel}`
                  : "Settled — stakes returned"}
              </Text>
              <Text variant="caption">
                Your payout {formatCents(market.myPayoutCents)}
              </Text>
            </View>
          ) : (
            <View className="gap-stack">
              {!accepting ? (
                <Text variant="caption">
                  Calls on this prediction are closed.
                </Text>
              ) : null}
              <Text variant="caption">
                Your stake in naira (minimum {formatCents(Number(NGN.minStake))}
                )
              </Text>
              <Input
                value={stake}
                onChangeText={setStake}
                keyboardType="decimal-pad"
                accessibilityLabel="Stake in naira"
                placeholder={defaultStake}
              />
              <Text variant="caption">
                Backing{" "}
                {selected !== null
                  ? market.options[selected].label
                  : "an outcome"}{" "}
                for {formatCents(stakeCents ?? 0)}
              </Text>
              <StakeSelector
                value={stakeCents ?? 0}
                onChange={(cents) => setStake(decimal(cents, NGN.decimals))}
              />
              {session && accepting && selected !== null && (
                <XlmStake
                  key={selected}
                  owner={session.user.id}
                  pick={{
                    question: market.question,
                    labels: market.options.map((option) => option.label),
                    count: market.options.length,
                    id: market.id,
                    index: selected,
                    label: market.options[selected]!.label,
                  }}
                />
              )}
            </View>
          )}

          {error !== null && error !== "" ? (
            <Text className="text-destructive">{error}</Text>
          ) : null}

          <View className="flex-row gap-stack">
            <Button variant="ghost" onPress={onClose} className="flex-1">
              Close
            </Button>
            {!settled ? (
              <Button
                onPress={() => {
                  if (selected !== null && stakeCents !== null)
                    onConfirm(selected, stakeCents);
                }}
                disabled={!canConfirm}
                className="flex-1"
              >
                Back this call
              </Button>
            ) : null}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
