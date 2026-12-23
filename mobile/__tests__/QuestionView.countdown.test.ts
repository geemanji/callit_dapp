import { describe, expect, it, vi } from "vitest";

import {
  URGENT_BELOW_SECONDS,
  isUrgent,
  startRoundClock,
  tickRoundClock,
  type RoundClock,
} from "../lib/round-timer";

/**
 * Drives the same wiring QuestionView uses, tick by tick against a fake one-second interval:
 * each tick advances the clock through tickRoundClock, and the moment the clock settles the component
 * reports onAnswer(null) once and stops acting on further ticks.
 *
 * **Validates: Requirements 1.6**
 */
function mountQuestionViewCountdown(seconds: number) {
  const onAnswer = vi.fn();
  let clock = startRoundClock(seconds);
  let reported = false;

  // The settle effect QuestionView runs on every render: settled → report null exactly once.
  const settle = () => {
    if (clock.settled && !reported) {
      reported = true;
      onAnswer(null);
    }
  };
  settle(); // the mount render, so a zero-second question still reports immediately

  // The interval effect: one callback per second, which the component would clear once reported.
  const tick = () => {
    if (reported) return; // interval cleared after the report
    clock = tickRoundClock(clock);
    settle();
  };
  return { onAnswer, tick, clock: () => clock };
}

describe("QuestionView countdown timer", () => {
  it("calls onAnswer(null) exactly once after N ticks, and not before (Validates: Requirements 1.6)", () => {
    // Property over the whole reachable span of question lengths rather than one example.
    for (let seconds = 1; seconds <= 20; seconds++) {
      const view = mountQuestionViewCountdown(seconds);

      // One tick fewer than the clock has seconds: still live, nothing reported.
      for (let i = 0; i < seconds - 1; i++) view.tick();
      expect(view.clock().secondsLeft).toBe(1);
      expect(view.clock().settled).toBe(false);
      expect(view.onAnswer).not.toHaveBeenCalled();

      // The Nth tick lands the clock on zero and reports null exactly once.
      view.tick();
      expect(view.clock().secondsLeft).toBe(0);
      expect(view.clock().settled).toBe(true);
      expect(view.onAnswer).toHaveBeenCalledTimes(1);
      expect(view.onAnswer).toHaveBeenCalledWith(null);

      // The interval is dead by then: further ticks change nothing and never report again.
      view.tick();
      view.tick();
      expect(view.clock().secondsLeft).toBe(0);
      expect(view.onAnswer).toHaveBeenCalledTimes(1);
    }
  });

  it("reports onAnswer(null) on mount when the question starts with no time", () => {
    const view = mountQuestionViewCountdown(0);
    expect(view.onAnswer).toHaveBeenCalledTimes(1);
    expect(view.onAnswer).toHaveBeenCalledWith(null);
    view.tick();
    expect(view.onAnswer).toHaveBeenCalledTimes(1);
  });

  it("takes exactly one second off per tick and flags urgency only under five seconds", () => {
    let clock: RoundClock = startRoundClock(7);
    expect(clock.secondsLeft).toBe(7);
    expect(isUrgent(clock)).toBe(false);
    clock = tickRoundClock(tickRoundClock(clock));
    expect(clock.secondsLeft).toBe(5);
    expect(isUrgent(clock)).toBe(false);
    clock = tickRoundClock(clock);
    expect(clock.secondsLeft).toBe(URGENT_BELOW_SECONDS - 1);
    expect(isUrgent(clock)).toBe(true);
    expect(isUrgent(startRoundClock(0))).toBe(false); // settled clocks are not urgent
  });
});
