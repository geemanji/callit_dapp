import { describe, expect, it } from "vitest";

import {
  apiErrorText,
  fundingLabel,
  ordinal,
  rankPlayers,
  type SessionPlayerLike,
} from "../lib/session";

function player(
  name: string,
  score: number,
  overrides: Partial<SessionPlayerLike> = {},
): SessionPlayerLike {
  return { name, score, finished: false, isMe: false, isHost: false, payoutCents: 0, ...overrides };
}

// Every ordering of a small roster, so the ranking property is checked across permutations.
function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  const result: T[][] = [];
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const tail of permutations(rest)) result.push([items[i], ...tail]);
  }
  return result;
}

function apiErrorLike(body: unknown, status = 400): Error {
  const error = Object.assign(new Error(`Request failed with status ${status}`), { body });
  error.name = "ApiError";
  return error;
}

describe("session helpers", () => {
  it("labels both funding modes and falls back on unknown enum values (Validates: Requirements 3.3, 3.6)", () => {
    expect(fundingLabel("creator")).toBe("Creator pays");
    expect(fundingLabel("each")).toBe("Each player pays");
    for (const funding of ["__unknown__", "", "later-mode"]) {
      expect(typeof fundingLabel(funding)).toBe("string");
      expect(fundingLabel(funding)).not.toBeNull();
    }
  });

  it("ranks players by score descending across every roster permutation without mutating the input (Validates: Requirements 3.9)", () => {
    const roster = [player("Ada", 3), player("Bo", 1), player("Cy", 2), player("Dee", 5)];
    for (const order of permutations(roster)) {
      const input = order.map((entry) => ({ ...entry }));
      const ranked = rankPlayers(input);
      expect(ranked.map((entry) => entry.score)).toEqual([5, 3, 2, 1]);
      expect(input.map((entry) => entry.score)).toEqual(order.map((entry) => entry.score));
    }
    expect(rankPlayers([])).toEqual([]);
  });

  it("keeps the server order between tied scores and puts shared ranks in sequence (Validates: Requirements 3.9)", () => {
    const tied = [player("Ada", 2), player("Bo", 2), player("Cy", 1)];
    const ranked = rankPlayers(tied);
    expect(ranked.map((entry) => entry.name)).toEqual(["Ada", "Bo", "Cy"]);
    expect(ordinal(1)).toBe("1st");
    expect(ordinal(2)).toBe("2nd");
    expect(ordinal(3)).toBe("3rd");
  });

  it("suffixes ranks for singles, teens and beyond (Validates: Requirements 3.9)", () => {
    const expected: Record<number, string> = {
      1: "1st",
      2: "2nd",
      3: "3rd",
      4: "4th",
      10: "10th",
      11: "11th",
      12: "12th",
      13: "13th",
      21: "21st",
      22: "22nd",
      23: "23rd",
      24: "24th",
      101: "101st",
      111: "111th",
      112: "112th",
      113: "113th",
    };
    for (const [rank, label] of Object.entries(expected)) {
      expect(ordinal(Number(rank))).toBe(label);
    }
  });

  it("extracts an ApiError body message first, then any error message, then the fallback (Validates: Requirements 3.6, 3.10)", () => {
    expect(apiErrorText(apiErrorLike({ message: "Not enough funds" }), "fallback")).toBe(
      "Not enough funds",
    );
    expect(apiErrorText(apiErrorLike({ error: "Session is full" }), "fallback")).toBe(
      "Session is full",
    );
    expect(apiErrorText(apiErrorLike("That player is already in"), "fallback")).toBe(
      "That player is already in",
    );
    expect(apiErrorText(apiErrorLike({ message: "  " }), "fallback")).toBe("fallback");
    expect(apiErrorText(apiErrorLike(null), "fallback")).toBe("fallback");
    expect(apiErrorText(new Error("network down"), "fallback")).toBe("network down");
    expect(apiErrorText(new Error(""), "fallback")).toBe("fallback");
    expect(apiErrorText({ not: "an error" }, "fallback")).toBe("fallback");
    expect(apiErrorText(undefined, "fallback")).toBe("fallback");
  });
});
