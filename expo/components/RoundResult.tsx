import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

interface RoundResultProps {
  /** The settled round's status from answerRound; a timeout settles as lost with a null pick. */
  status: "won" | "lost";
  correctIndex: number;
  options: string[];
  /** The option the player picked, or null when the clock ran out. */
  pickedIndex: number | null;
  payoutCents: number;
  /** Resets the screen to the topic/stake picker (Requirement 1.8). */
  onPlayAgain: () => void;
}

/**
 * The card shown the moment a quiz call settles: the verdict, the right call, the payout and a
 * "Call again" button. A correct call is carried by the palette's floodlight yellow and a wrong or
 * missed one by its destructive red — the shared palette has no green, and no color is added here.
 */
export function RoundResult({ status, correctIndex, options, pickedIndex, payoutCents, onPlayAgain }: RoundResultProps) {
  const timedOut = pickedIndex === null;
  const won = status === "won";
  const correctAnswer = options[correctIndex];
  const pickedAnswer = pickedIndex === null ? null : options[pickedIndex];

  return (
    <View className="flex-1 items-center justify-center px-margin" accessibilityLabel="Call result">
      <Card className="w-full gap-group p-margin">
        <Text
          variant="title"
          className={cn("text-center", won ? "text-primary" : "text-destructive")}
          accessibilityLabel={timedOut ? "Time's up, call missed" : won ? "Correct call" : "Wrong call"}
        >
          {timedOut ? "Time's up — call missed" : won ? "Correct call!" : "Wrong call"}
        </Text>
        <Text variant="subtitle" className="text-center">
          The right call: {correctAnswer}
        </Text>
        {pickedAnswer !== null && !won ? (
          <Text variant="caption" className="text-center">
            You backed {pickedAnswer}
          </Text>
        ) : null}
        <Text className={cn("text-center", won && "font-semibold text-primary")}>
          {won ? `Payout ${formatCents(payoutCents)}` : `Payout ${formatCents(payoutCents)} — nothing this time`}
        </Text>
        <Button onPress={onPlayAgain}>Call again</Button>
      </Card>
    </View>
  );
}
