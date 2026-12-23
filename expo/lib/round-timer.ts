// The quiz-call countdown, as a pure state machine so the timer can be unit tested without React Native
// (expo/__tests__/QuestionView.countdown.test.ts drives these ticks against a fake interval).
// Both the solo Quiz Calls screen and live session questions share it, so keep it free of quiz-specific API calls.

/** Fewer seconds left than this and the live question reads as urgent (Requirement 1.4). */
export const URGENT_BELOW_SECONDS = 5;

/** One live question's clock: `secondsLeft` whole seconds remain, and `settled` freezes it forever. */
export interface RoundClock {
  readonly secondsLeft: number;
  /** True once the clock ran out or the player already answered; a settled clock never ticks again. */
  readonly settled: boolean;
}

/** The clock a question starts with: `secondsLeft` from startRound / getSession, already expired when it is zero. */
export function startRoundClock(totalSeconds: number): RoundClock {
  const secondsLeft = Math.max(0, Math.floor(totalSeconds));
  return { secondsLeft, settled: secondsLeft === 0 };
}

/** One one-second interval tick: takes a second off, and settles the clock exactly when it lands on zero. */
export function tickRoundClock(clock: RoundClock): RoundClock {
  if (clock.settled) return clock;
  const secondsLeft = clock.secondsLeft - 1;
  return secondsLeft <= 0 ? { secondsLeft: 0, settled: true } : { secondsLeft, settled: false };
}

/** Whether the live question should show its urgency treatment (fewer than five seconds left). */
export function isUrgent(clock: RoundClock): boolean {
  return !clock.settled && clock.secondsLeft < URGENT_BELOW_SECONDS;
}
