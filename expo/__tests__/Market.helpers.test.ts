import { describe, expect, it } from "vitest";

import {
  backedOptionIndex,
  backedOptionLabel,
  closesLabel,
  parseStakeCents,
  settledOutcomeLabel,
  type MarketLike,
} from "../lib/market";

// The same fixed abbreviations lib/market formats close dates with.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function market(overrides: Partial<MarketLike> = {}): MarketLike {
  return {
    status: "open",
    closesAt: "2026-03-04T12:00:00.000Z",
    resultIndex: null,
    myPayoutCents: 0,
    options: [
      { label: "Yes", myStakeCents: 0 },
      { label: "No", myStakeCents: 0 },
    ],
    ...overrides,
  };
}

describe("market helpers", () => {
  it("labels the close date as month and day, adding the year only for other years (Validates: Requirements 6.2)", () => {
    const now = new Date();
    const inYear = (iso: string) =>
      new Date(iso).getFullYear() === now.getFullYear()
        ? `Closes ${MONTHS[new Date(iso).getMonth()]} ${new Date(iso).getDate()}`
        : `Closes ${MONTHS[new Date(iso).getMonth()]} ${new Date(iso).getDate()}, ${new Date(iso).getFullYear()}`;
    for (let month = 0; month < 12; month++) {
      const iso = new Date(Date.UTC(2026, month, 4)).toISOString();
      expect(closesLabel(iso)).toBe(inYear(iso));
    }
    // A close date inside the running year drops the year from the label.
    const isoThisYear = new Date(Date.UTC(now.getFullYear(), 5, 21, 12)).toISOString();
    expect(closesLabel(isoThisYear)).toBe(`Closes Jun 21`);
    expect(closesLabel("not a date")).toBe("Closes soon");
  });

  it("reports the winning outcome only for settled markets with an in-range result (Validates: Requirements 6.5)", () => {
    for (const status of ["open", "closed", "void", "__unknown__", "settled"] as const) {
      for (const resultIndex of [null, 0, 1, 99] as const) {
        const outcome = settledOutcomeLabel(market({ status, resultIndex }));
        if (status === "settled" && resultIndex === 0) expect(outcome).toBe("Yes");
        else if (status === "settled" && resultIndex === 1) expect(outcome).toBe("No");
        else expect(outcome).toBeNull();
      }
    }
  });

  it("finds the backed outcome only where a stake is positive, and keeps index and label in step (Validates: Requirements 6.2, 6.5)", () => {
    const stakes = [0, 0, 0];
    for (let backed = 0; backed < 3; backed++) {
      const entry = market({
        options: stakes.map((_, index) => ({
          label: `Outcome ${index}`,
          myStakeCents: index === backed ? 25 : 0,
        })),
      });
      expect(backedOptionIndex(entry)).toBe(backed);
      expect(backedOptionLabel(entry)).toBe(`Outcome ${backed}`);
    }
    expect(backedOptionIndex(market())).toBeNull();
    expect(backedOptionLabel(market())).toBeNull();
  });

  it("parses only whole positive cent amounts, rejecting everything else (Validates: Requirements 6.3, 6.6)", () => {
    for (let cents = 1; cents <= 500; cents++) {
      expect(parseStakeCents(String(cents))).toBe(cents);
      expect(parseStakeCents(` ${cents} `)).toBe(cents);
    }
    for (const bad of ["", " ", "0", "00", "-25", "1.5", "12a", "a12", "１０"]) {
      expect(parseStakeCents(bad)).toBeNull();
    }
    expect(parseStakeCents(`${Number.MAX_SAFE_INTEGER + 1}`)).toBeNull();
  });
});
