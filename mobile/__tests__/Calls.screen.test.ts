import { describe, expect, it } from "vitest";

import {
  applyMarketStake,
  callsPhase,
  resultStatus,
  startableCall,
  type CallsEvent,
  type CallsPhase,
  type SettledRoundLike,
  type StartedRoundLike,
  type StakedMarketLike,
} from "../lib/calls";

function round(overrides: Partial<StartedRoundLike> = {}): StartedRoundLike {
  return {
    id: "round-1",
    topic: "football",
    question: "Who lifts the cup?",
    options: ["Ace", "Blues", "Celts", "Devils"],
    seconds: 10,
    ...overrides,
  };
}

function outcome(overrides: Partial<SettledRoundLike> = {}): SettledRoundLike {
  return { status: "won", correctIndex: 2, payoutCents: 250, balanceCents: 1250, ...overrides };
}

function market(id: string, overrides: Partial<StakedMarketLike> = {}): StakedMarketLike {
  return {
    id,
    status: "open",
    poolCents: 100,
    options: [
      { label: "Yes", poolCents: 60, myStakeCents: 0 },
      { label: "No", poolCents: 40, myStakeCents: 0 },
    ],
    ...overrides,
  };
}

/** Drives the screen's phase machine the way its handlers dispatch, one event at a time. */
function run(start: CallsPhase, ...events: CallsEvent[]): CallsPhase {
  return events.reduce((phase, event) => callsPhase(phase, event), start);
}

describe("quiz calls screen state machine", () => {
  it("only a picked topic with a positive whole-cent stake can start a call (Validates: Requirements 1.1, 1.2, 1.3)", () => {
    for (const topic of [
      null,
      "football",
      "basketball",
      "music",
      "movies",
      "science",
      "history",
      "geography",
      "tech",
      "crypto",
      "general",
    ]) {
      for (const stakeCents of [-100, -1, 0, 0.5, 10, 25, 50, 100, 10_000]) {
        const expected = topic !== null && Number.isSafeInteger(stakeCents) && stakeCents > 0;
        expect(startableCall(topic, stakeCents)).toBe(expected);
      }
    }
  });

  it("a failed start lands back in the picker, so the call button re-enables (Validates: Requirement 1.7)", () => {
    const phase = run({ kind: "picker" }, { type: "startRequested" }, { type: "startFailed" });
    expect(phase).toEqual({ kind: "picker" });
    // And the picker can start again right away.
    expect(run(phase, { type: "startRequested" }, { type: "started", round: round() })).toEqual({
      kind: "live",
      round: round(),
    });
  });

  it("carries the picked index — including a null timeout pick — into the settled result (Validates: Requirements 1.5, 1.6, 1.8)", () => {
    for (const pickedIndex of [null, 0, 1, 2, 3]) {
      const phase = run(
        { kind: "picker" },
        { type: "startRequested" },
        { type: "started", round: round() },
        { type: "answered", pickedIndex },
        { type: "settled", outcome: outcome({ status: pickedIndex === 2 ? "won" : "lost" }) },
      );
      expect(phase).toEqual({
        kind: "result",
        round: round(),
        pickedIndex,
        outcome: outcome({ status: pickedIndex === 2 ? "won" : "lost" }),
      });
      // "Call again" resets to the picker from any settled or failed phase.
      expect(run(phase, { type: "playAgain" })).toEqual({ kind: "picker" });
    }
  });

  it("ignores events the current phase cannot act on, so late responses cannot rewind the flow (Validates: Requirements 1.3, 1.7)", () => {
    const live = run(
      { kind: "picker" },
      { type: "startRequested" },
      { type: "started", round: round() },
    );
    // A second start while a question is live changes nothing.
    expect(
      run(live, { type: "startRequested" }, { type: "started", round: round({ id: "round-2" }) }),
    ).toEqual(live);
    // A settle that arrives without an answer in flight is dropped.
    expect(run(live, { type: "settled", outcome: outcome() })).toEqual(live);
    // An answer report after the result is shown cannot reopen the question.
    const done = run(
      live,
      { type: "answered", pickedIndex: 1 },
      { type: "settled", outcome: outcome() },
    );
    expect(run(done, { type: "answered", pickedIndex: 3 })).toEqual(done);
    // A settle failure keeps the round and pick so the screen can explain itself.
    expect(run(live, { type: "answered", pickedIndex: null }, { type: "settleFailed" })).toEqual({
      kind: "answerFailed",
      round: round(),
      pickedIndex: null,
    });
  });

  it("maps only a settled won status to the winning card, everything else reads as a wrong call (Validates: Requirements 1.5, 1.6)", () => {
    for (const status of ["won", "lost", "__unknown__", "open", ""]) {
      expect(resultStatus(status)).toBe(status === "won" ? "won" : "lost");
    }
  });
});

describe("market stake fold", () => {
  it("grows the backed option's pool and stake and the market pool, leaving other markets alone (Validates: Requirements 6.3, 6.4, 6.5)", () => {
    const markets = [market("a"), market("b"), market("c")];
    for (const marketId of ["a", "b", "c"]) {
      for (const optionIndex of [0, 1]) {
        for (const stakeCents of [1, 10, 25, 250]) {
          const next = applyMarketStake(markets, marketId, optionIndex, stakeCents);
          // Untouched markets keep their references.
          next.forEach((entry, index) => {
            if (entry.id !== marketId) expect(entry).toBe(markets[index]);
          });
          const staked = next.find((entry) => entry.id === marketId)!;
          expect(staked.poolCents).toBe(100 + stakeCents);
          staked.options.forEach((option, index) => {
            if (index === optionIndex) {
              expect(option.poolCents).toBe((index === 0 ? 60 : 40) + stakeCents);
              expect(option.myStakeCents).toBe(stakeCents);
            } else {
              expect(option.poolCents).toBe(index === 0 ? 60 : 40);
              expect(option.myStakeCents).toBe(0);
            }
          });
          // The fold never mutates the list it was handed.
          expect(markets).toEqual([market("a"), market("b"), market("c")]);
        }
      }
    }
  });

  it("changes nothing for a stake or option the endpoint could not have accepted (Validates: Requirement 6.6)", () => {
    const markets = [market("a")];
    for (const stakeCents of [-25, 0, 0.5, Number.NaN]) {
      expect(applyMarketStake(markets, "a", 0, stakeCents)).toBe(markets);
    }
    for (const optionIndex of [-1, 2, 99]) {
      expect(applyMarketStake(markets, "a", optionIndex, 25)).toBe(markets);
    }
    expect(applyMarketStake(markets, "missing", 0, 25)).toBe(markets);
  });
});
