/**
 * Pure helpers shared by the Quiz Calls screen, kept free of React Native so they can be unit-tested
 * the same way as lib/round-timer, lib/market and lib/session.
 *
 * The round and market shapes are described structurally (subsets of `StartRoundOutput`,
 * `AnswerRoundOutput` and `ListMarketsOutput["markets"][number]`) rather than imported from
 * lib/api.gen.ts, which pulls in the networked client and its auth storage — the same trade the
 * other helper modules make so plain node test runs can import this file.
 */
export interface StartedRoundLike {
  id: string;
  topic: string;
  question: string;
  options: string[];
  seconds: number;
}

export interface SettledRoundLike {
  status: string;
  correctIndex: number;
  payoutCents: number;
  balanceCents: number;
}

export interface StakedMarketLike {
  id: string;
  status: string;
  poolCents: number;
  options: { label: string; poolCents: number; myStakeCents: number }[];
}

/** One leg of the Quiz Calls state machine (design.md "Calls Screen"): pick → start → live → settle → result. */
export type CallsPhase =
  | { kind: "picker" }
  | { kind: "starting" }
  | { kind: "live"; round: StartedRoundLike }
  | { kind: "answering"; round: StartedRoundLike; pickedIndex: number | null }
  | {
      kind: "result";
      round: StartedRoundLike;
      pickedIndex: number | null;
      outcome: SettledRoundLike;
    }
  | { kind: "answerFailed"; round: StartedRoundLike; pickedIndex: number | null };

export type CallsEvent =
  | { type: "startRequested" }
  | { type: "started"; round: StartedRoundLike }
  | { type: "startFailed" }
  | { type: "answered"; pickedIndex: number | null }
  | { type: "settled"; outcome: SettledRoundLike }
  | { type: "settleFailed" }
  | { type: "playAgain" };

/**
 * The Quiz Calls screen's phase transitions. Events the current phase cannot act on are ignored, so a
 * late `answerRound` response can never jump a settled screen back to a live question, and only the
 * picker can start a call — the "Make your call" button's guard in logic as well as in markup.
 */
export function callsPhase(phase: CallsPhase, event: CallsEvent): CallsPhase {
  switch (event.type) {
    case "startRequested":
      return phase.kind === "picker" ? { kind: "starting" } : phase;
    case "started":
      return phase.kind === "starting" ? { kind: "live", round: event.round } : phase;
    case "startFailed":
      // Back to the picker (Requirement 1.7): the button re-enables and the screen keeps its pick.
      return phase.kind === "starting" ? { kind: "picker" } : phase;
    case "answered":
      return phase.kind === "live"
        ? { kind: "answering", round: phase.round, pickedIndex: event.pickedIndex }
        : phase;
    case "settled":
      return phase.kind === "answering"
        ? {
            kind: "result",
            round: phase.round,
            pickedIndex: phase.pickedIndex,
            outcome: event.outcome,
          }
        : phase;
    case "settleFailed":
      return phase.kind === "answering"
        ? { kind: "answerFailed", round: phase.round, pickedIndex: phase.pickedIndex }
        : phase;
    case "playAgain":
      return { kind: "picker" };
  }
}

/** Whether the "Make your call" button may run `startRound`: a topic and a positive whole-cent stake. */
export function startableCall(topic: string | null, stakeCents: number): boolean {
  return topic !== null && Number.isSafeInteger(stakeCents) && stakeCents > 0;
}

/**
 * The verdict the result card carries (Requirement 1.5): only a settled "won" reads as won; "lost"
 * and any enum value this build was not generated with both fall back to the wrong-call card.
 */
export function resultStatus(status: string): "won" | "lost" {
  return status === "won" ? "won" : "lost";
}

/**
 * Folds a confirmed `stakeOnMarket` into the displayed market list (Requirement 6.4): the backed
 * option's pool and stake grow by the stake, and so does the market's whole pool. Markets other than
 * the staked one keep their references, and a stake the endpoint could not have accepted changes
 * nothing. The fresh `listMarkets` snapshot replaces this optimistic fold when it lands.
 */
export function applyMarketStake<T extends StakedMarketLike>(
  markets: T[],
  marketId: string,
  optionIndex: number,
  stakeCents: number,
): T[] {
  if (!Number.isSafeInteger(stakeCents) || stakeCents <= 0) return markets;
  const staked = markets.find((market) => market.id === marketId);
  // A missing market or option changes nothing, so hand back the very list the screen keeps.
  if (staked === undefined || staked.options[optionIndex] === undefined) return markets;
  return markets.map((market) => {
    if (market.id !== marketId) return market;
    return {
      ...market,
      poolCents: market.poolCents + stakeCents,
      options: market.options.map((candidate, index) =>
        index === optionIndex
          ? {
              ...candidate,
              poolCents: candidate.poolCents + stakeCents,
              myStakeCents: candidate.myStakeCents + stakeCents,
            }
          : candidate,
      ),
    };
  });
}
