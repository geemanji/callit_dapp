import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { ProgressRing } from "@/components/native/ProgressRing";
import { Text } from "@/components/ui/Text";
import { isUrgent, startRoundClock, tickRoundClock } from "@/lib/round-timer";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

interface QuestionViewProps {
  question: string;
  options: string[];
  /** Seconds on the clock when the question went live (the `seconds` / `secondsLeft` the API returned). */
  secondsLeft: number;
  /** Reports the picked option index, or null when the clock ran out. Fires at most once per question. */
  onAnswer: (index: number | null) => void;
}

/**
 * The live question shared by the Quiz Calls screen and session play (Requirement 3.8): the question text,
 * its options and a draining countdown ring. The clock ticks once a second through lib/round-timer; the moment it
 * settles the options lock and onAnswer(null) fires exactly once. Tapping an option locks them the same way and
 * reports the picked index. Under five seconds the ring turns destructive and the count turns red.
 */
export function QuestionView({ question, options, secondsLeft, onAnswer }: QuestionViewProps) {
  const theme = useThemeColors();
  const [clock, setClock] = useState(() => startRoundClock(secondsLeft));
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  // Guards so a late tick or a double tap can never report the same question twice.
  const reportedRef = useRef(false);
  const onAnswerRef = useRef(onAnswer);
  onAnswerRef.current = onAnswer;

  // A new question (fresh secondsLeft, e.g. the next one in a session) restarts the clock and the guards.
  useEffect(() => {
    reportedRef.current = false;
    setPickedIndex(null);
    setClock(startRoundClock(secondsLeft));
  }, [secondsLeft]);

  useEffect(() => {
    const interval = setInterval(() => setClock((prev) => tickRoundClock(prev)), 1000);
    return () => clearInterval(interval);
  }, [secondsLeft]);

  // The clock settling (timeout) reports null once; the interval above keeps running but the settled
  // clock never changes, so no further tick can fire another report.
  useEffect(() => {
    if (!clock.settled || reportedRef.current) return;
    reportedRef.current = true;
    onAnswerRef.current(null);
  }, [clock.settled]);

  const locked = clock.settled || pickedIndex !== null;
  const urgent = isUrgent(clock);

  return (
    <View className="flex-1 gap-group" accessibilityLabel="Live question">
      <ProgressRing
        progress={secondsLeft > 0 ? clock.secondsLeft / secondsLeft : 0}
        size={96}
        label={String(clock.secondsLeft)}
        caption="seconds left"
        color={urgent ? theme.destructive : theme.primary}
        accessibilityLabel={`${clock.secondsLeft} seconds left`}
      />
      <Text variant="title" className={cn("text-center", urgent && "text-destructive")}>
        {question}
      </Text>
      <View className="gap-stack" accessibilityLabel="Options">
        {options.map((option, index) => {
          const isPicked = pickedIndex === index;
          return (
            <Pressable
              key={option}
              onPress={() => {
                if (locked || reportedRef.current) return;
                reportedRef.current = true;
                setPickedIndex(index);
                onAnswerRef.current(index);
              }}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel={`Option ${index + 1}: ${option}`}
              accessibilityState={{ disabled: locked, selected: isPicked }}
              className={cn(
                "min-h-[52px] justify-center rounded-control border border-border bg-secondary px-inset active:bg-muted",
                isPicked && "border-primary bg-primary/15",
                locked && "opacity-60",
              )}
            >
              <Text className={cn("text-base", isPicked ? "font-semibold text-primary" : "text-secondary-foreground")}>
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
