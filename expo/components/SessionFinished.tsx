import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import type { SessionDetailLike } from "@/lib/session";
import { formatCents } from "@/lib/money";
import { ordinal, rankPlayers } from "@/lib/session";
import { cn } from "@/lib/utils";

interface SessionFinishedProps {
  /** The finished session as `getSession` last returned it, carrying every player's payout. */
  session: SessionDetailLike;
  /** Returns the player to the sessions list (Requirement 3.9). */
  onBack: () => void;
}

/**
 * The final scoreboard (Requirement 3.9): players ranked by score with each one's payout and the
 * pot the winner takes. The leader's row carries the floodlight yellow; the shared palette has no
 * gold, and no color is added here. Copy stays on calls and payouts — never a wagering word.
 */
export function SessionFinished({ session, onBack }: SessionFinishedProps) {
  const ranked = rankPlayers(session.players);
  const leader = ranked[0] ?? null;

  return (
    <View className="flex-1 gap-group px-margin" accessibilityLabel="Session results">
      <Card className="gap-stack p-inset">
        <Text variant="title" className="text-center">
          Final scores
        </Text>
        <Text variant="caption" className="text-center">
          Pot {formatCents(session.potCents)} · {session.questionCount} question
          {session.questionCount === 1 ? "" : "s"}
        </Text>
      </Card>

      <View className="gap-stack" accessibilityLabel="Rankings">
        {ranked.map((player, index) => {
          const isLeader = player === leader;
          return (
            <Card
              key={`${player.name}:${index}`}
              className={cn(
                "gap-stack px-inset py-item",
                isLeader && "border border-primary bg-primary/15",
              )}
            >
              <View className="flex-row items-center justify-between gap-stack">
                <View className="flex-row items-center gap-stack">
                  <Text
                    className={cn(
                      "text-lg font-bold",
                      isLeader ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {ordinal(index + 1)}
                  </Text>
                  <Text className={cn("text-base", player.isMe && "font-semibold text-primary")}>
                    {player.name}
                  </Text>
                </View>
                <Text variant="caption">{player.score} correct</Text>
              </View>
              <Text className={cn(player.payoutCents > 0 && "font-semibold text-primary")}>
                {player.payoutCents > 0
                  ? `Takes home ${formatCents(player.payoutCents)}`
                  : "No payout this time"}
              </Text>
            </Card>
          );
        })}
      </View>

      <Button onPress={onBack}>Back to sessions</Button>
    </View>
  );
}
