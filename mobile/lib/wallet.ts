/**
 * Pure helpers shared by the Wallet tab screen, kept free of React Native so they can be unit-tested
 * the same way as lib/round-timer, lib/market and lib/session.
 *
 * The transaction and round shapes are described structurally (subsets of `GetWalletOutput` and
 * `ListRoundsOutput["rounds"][number]`) rather than imported from lib/api.gen.ts, which pulls in the
 * networked client and its auth storage. Colours mirror the palette hexes in lib/theme.ts / global.css
 * plus the credit green the full wallet screen already uses — no new colours.
 */
import { formatCents } from "./money";

export interface WalletTransactionLike {
  id: string;
  kind: string;
  amountCents: number;
  createdAt: string;
}

export interface RoundTicketLike {
  id: string;
  topic: string;
  stakeCents: number;
  status: string;
  payoutCents: number;
  startedAt: string;
}

/** How many recent transactions the Wallet tab lists (Requirement 2.2). */
export const RECENT_TRANSACTION_LIMIT = 10;

// Palette mirrors: credit green as used by app/wallet.tsx, destructive and muted-foreground hexes from lib/theme.ts.
export const CREDIT_COLOR = "#4ade80";
export const DEBIT_COLOR = "#ff5a4f";
export const MUTED_COLOR = "#9aa3ad";

// Fixed month abbreviations so neither the Hermes runtime nor a device locale can change the copy.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * The ten most recent transactions (Requirement 2.2): a prefix of the server's already-newest-first
 * list, never a reordering, and an unusable limit keeps the whole list instead of hiding activity.
 */
export function recentTransactions(
  transactions: WalletTransactionLike[],
  limit: number = RECENT_TRANSACTION_LIMIT,
): WalletTransactionLike[] {
  const cap = Number.isSafeInteger(limit) && limit >= 0 ? limit : transactions.length;
  return transactions.slice(0, cap);
}

/** "quiz_win" → "quiz win"; an empty kind reads as plain "Activity" rather than a blank row. */
export function transactionKindLabel(kind: string): string {
  const spaced = kind.replace(/_/g, " ").trim();
  return spaced === "" ? "Activity" : spaced;
}

/** Credits (money in) read green, debits (money out) read the palette's destructive red (Requirement 2.2). */
export function amountColor(amountCents: number): string {
  return amountCents >= 0 ? CREDIT_COLOR : DEBIT_COLOR;
}

/** "+$2.50" for a credit, "-$0.25" for a debit (formatCents already signs negatives). */
export function amountLabel(amountCents: number): string {
  return amountCents >= 0 ? `+${formatCents(amountCents)}` : formatCents(amountCents);
}

/** "Mar 4, 2025"; an unparsable timestamp renders as an empty line instead of "Invalid Date". */
export function dateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export type TicketTone = "won" | "lost" | "open";

/**
 * A ticket's badge tone (Requirement 2.3): only "won" and "lost" count as settled verdicts, and any
 * enum value this build was not generated with ("open", "__unknown__") falls back to the open tone.
 */
export function ticketTone(status: string): TicketTone {
  return status === "won" || status === "lost" ? status : "open";
}

/** The badge copy per call ticket: Correct / Incorrect / Open (Requirement 2.3). */
export function ticketStatusLabel(status: string): string {
  switch (ticketTone(status)) {
    case "won":
      return "Correct";
    case "lost":
      return "Incorrect";
    default:
      return "Open";
  }
}

/** The badge colour per call ticket: credit green, destructive red, or muted while still open. */
export function ticketStatusColor(status: string): string {
  const tone = ticketTone(status);
  return tone === "won" ? CREDIT_COLOR : tone === "lost" ? DEBIT_COLOR : MUTED_COLOR;
}

/**
 * The payout line per call ticket (Requirement 2.3): a correct call pays its payout, an incorrect
 * one shows the stake it lost, and an open ticket says it is still in play.
 */
export function ticketPayoutLabel(round: RoundTicketLike): string {
  switch (ticketTone(round.status)) {
    case "won":
      return round.payoutCents > 0 ? `Paid ${formatCents(round.payoutCents)}` : "Correct call";
    case "lost":
      return `Lost ${formatCents(Math.abs(round.stakeCents))}`;
    default:
      return "In play";
  }
}

/** The payout line's colour: green for a paid-out call, red for a lost one, muted while open. */
export function ticketPayoutColor(round: RoundTicketLike): string {
  return ticketStatusColor(round.status);
}
