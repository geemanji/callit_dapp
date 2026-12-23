import { Pressable, View } from "react-native";

import { topicLabel } from "@/components/TopicChips";
import { Text } from "@/components/ui/Text";
import type { ListMarketsOutput } from "@/lib/api.gen";
import { backedOptionLabel, closesLabel, settledOutcomeLabel } from "@/lib/market";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

// One market as listMarkets returns it; the stake sheet imports the same type.
export type MarketEntry = ListMarketsOutput["markets"][number];
export type MarketStatus = MarketEntry["status"];

const STATUS_LABELS: Record<MarketStatus, string> = {
  open: "Open",
  closed: "Closed",
  settled: "Settled",
  void: "Void",
  "__unknown__": "Unknown",
};

interface MarketCardProps {
  market: MarketEntry;
  /** Opens the stake sheet for this market on the Calls screen (Requirement 6.3). */
  onPress?: () => void;
}

/**
 * The compact list item for one live prediction (Requirement 6.2): topic pill, status badge, the
 * question, its close date and the pool. On a settled market it also carries the winning outcome and
 * the player's payout (Requirement 6.5), and it points out which outcome the player backed.
 */
export function MarketCard({ market, onPress }: MarketCardProps) {
  const settled = settledOutcomeLabel(market);
  const backed = backedOptionLabel(market);
  // Open and settled markets are the ones worth the player's attention; the badge stays muted otherwise.
  const highlighted = market.status === "open" || market.status === "settled";

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`Prediction: ${market.question}`}
      accessibilityState={{ disabled: !onPress }}
      className="gap-stack rounded-card border border-border bg-card px-inset py-item active:bg-muted"
    >
      <View className="flex-row items-center justify-between gap-stack">
        <View className="rounded-full border border-border bg-secondary px-item py-1">
          <Text className="text-xs text-secondary-foreground">{topicLabel(market.topic)}</Text>
        </View>
        <View
          className={cn(
            "rounded-full border px-item py-1",
            highlighted ? "border-primary bg-primary/15" : "border-border bg-secondary",
          )}
        >
          <Text className={cn("text-xs", highlighted ? "font-semibold text-primary" : "text-muted-foreground")}>
            {STATUS_LABELS[market.status]}
          </Text>
        </View>
      </View>
      <Text variant="subtitle">{market.question}</Text>
      <View className="flex-row flex-wrap gap-stack">
        <Text variant="caption">{closesLabel(market.closesAt)}</Text>
        <Text variant="caption">Pool {formatCents(market.poolCents)}</Text>
      </View>
      {settled !== null ? (
        <View className="gap-stack">
          <Text className="font-semibold text-primary">Called it: {settled}</Text>
          <Text variant="caption">Your payout {formatCents(market.myPayoutCents)}</Text>
        </View>
      ) : null}
      {backed !== null ? <Text variant="caption">You backed {backed}</Text> : null}
    </Pressable>
  );
}
