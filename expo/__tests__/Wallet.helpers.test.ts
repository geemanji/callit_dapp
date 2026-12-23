import { describe, expect, it } from "vitest";

import { formatCents } from "../lib/money";
import {
  amountColor,
  amountLabel,
  CREDIT_COLOR,
  DEBIT_COLOR,
  dateLabel,
  MUTED_COLOR,
  recentTransactions,
  RECENT_TRANSACTION_LIMIT,
  ticketPayoutColor,
  ticketPayoutLabel,
  ticketStatusLabel,
  ticketStatusColor,
  ticketTone,
  transactionKindLabel,
  type RoundTicketLike,
  type WalletTransactionLike,
} from "../lib/wallet";

function transaction(overrides: Partial<WalletTransactionLike> = {}): WalletTransactionLike {
  return { id: "tx-1", kind: "quiz_win", amountCents: 250, createdAt: "2025-03-04T12:00:00.000Z", ...overrides };
}

function ticket(overrides: Partial<RoundTicketLike> = {}): RoundTicketLike {
  return {
    id: "round-1",
    topic: "football",
    stakeCents: 25,
    status: "won",
    payoutCents: 250,
    startedAt: "2025-03-04T12:00:00.000Z",
    ...overrides,
  };
}

describe("wallet transactions", () => {
  it("lists at most the ten most recent transactions as a prefix of the server order (Validates: Requirement 2.2)", () => {
    const many = Array.from({ length: 25 }, (_, index) => transaction({ id: `tx-${index}` }));
    const shown = recentTransactions(many);
    expect(shown).toHaveLength(RECENT_TRANSACTION_LIMIT);
    expect(shown.map((tx) => tx.id)).toEqual(many.slice(0, 10).map((tx) => tx.id));
    for (const limit of [0, 1, 3, 10, 25, 100]) {
      expect(recentTransactions(many, limit).length).toBeLessThanOrEqual(limit);
      expect(recentTransactions(many, limit)[0]?.id ?? "tx-0").toBe("tx-0");
    }
    expect(recentTransactions([])).toEqual([]);
  });

  it("labels every kind with spaced words, never blank, across kind spellings (Validates: Requirement 2.2)", () => {
    for (const kind of ["deposit", "quiz_win", "session_payout", "withdraw", "", "  ", "__unknown__"]) {
      const label = transactionKindLabel(kind);
      expect(label.trim().length).toBeGreaterThan(0);
      expect(label.includes("_")).toBe(false);
    }
    expect(transactionKindLabel("quiz_win")).toBe("quiz win");
  });

  it("signs and colours amounts green for credits and destructive red for debits across cent values (Validates: Requirement 2.2)", () => {
    for (const amountCents of [-250, -1, 0, 1, 25, 1050]) {
      const credit = amountCents >= 0;
      expect(amountColor(amountCents)).toBe(credit ? CREDIT_COLOR : DEBIT_COLOR);
      const label = amountLabel(amountCents);
      if (credit) expect(label.startsWith("+")).toBe(true);
      else expect(label.startsWith("-")).toBe(true);
      expect(label).toContain(formatCents(Math.abs(amountCents)).slice(1));
    }
  });

  it("dates every timestamp as month day, year and blank only for unparsable ones", () => {
    expect(dateLabel("2025-03-04T12:00:00.000Z")).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
    expect(dateLabel("2025-03-04")).toMatch(/, 2025$/);
    for (const bad of ["", "not-a-date", "0000-00-00"]) {
      expect(dateLabel(bad)).toBe("");
    }
  });
});

describe("my calls tickets", () => {
  it("badges only a settled won round as Correct and a lost one as Incorrect; everything else stays Open (Validates: Requirement 2.3)", () => {
    const expectations: Record<string, { label: string; tone: string; color: string }> = {
      won: { label: "Correct", tone: "won", color: CREDIT_COLOR },
      lost: { label: "Incorrect", tone: "lost", color: DEBIT_COLOR },
      open: { label: "Open", tone: "open", color: MUTED_COLOR },
      "__unknown__": { label: "Open", tone: "open", color: MUTED_COLOR },
      "": { label: "Open", tone: "open", color: MUTED_COLOR },
    };
    for (const [status, expected] of Object.entries(expectations)) {
      expect(ticketTone(status)).toBe(expected.tone);
      expect(ticketStatusLabel(status)).toBe(expected.label);
      expect(ticketStatusColor(status)).toBe(expected.color);
    }
  });

  it("pays the payout on a correct call, shows the lost stake on an incorrect one and In play while open (Validates: Requirement 2.3)", () => {
    expect(ticketPayoutLabel(ticket({ status: "won", payoutCents: 250 }))).toBe(`Paid ${formatCents(250)}`);
    expect(ticketPayoutLabel(ticket({ status: "won", payoutCents: 0 }))).toBe("Correct call");
    expect(ticketPayoutLabel(ticket({ status: "lost", stakeCents: 25 }))).toBe(`Lost ${formatCents(25)}`);
    expect(ticketPayoutLabel(ticket({ status: "open" }))).toBe("In play");
    expect(ticketPayoutLabel(ticket({ status: "__unknown__" }))).toBe("In play");
    for (const status of ["won", "lost", "open", "__unknown__", ""]) {
      expect(ticketPayoutColor(ticket({ status }))).toBe(ticketStatusColor(status));
    }
  });
});
