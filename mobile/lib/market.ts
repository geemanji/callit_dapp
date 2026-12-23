/**
 * Pure helpers shared by the Market card and the market stake sheet, kept free of React Native so
 * they can be unit-tested the same way as lib/round-timer.
 *
 * The market shape is described structurally (a subset of `ListMarketsOutput["markets"][number]`)
 * rather than imported from lib/api.gen.ts, which pulls in the networked client and its auth storage.
 */
export interface MarketLike {
  status: string;
  closesAt: string;
  resultIndex: number | null;
  myPayoutCents: number;
  options: { label: string; myStakeCents: number }[];
}

// Fixed month abbreviations so neither the Hermes runtime nor a device locale can change the copy.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Closes Mar 4", with the year appended when the close date is not in the current year. */
export function closesLabel(closesAt: string): string {
  const close = new Date(closesAt);
  if (Number.isNaN(close.getTime())) return "Closes soon";
  const sameYear = close.getFullYear() === new Date().getFullYear();
  return `Closes ${MONTHS[close.getMonth()]} ${close.getDate()}${sameYear ? "" : `, ${close.getFullYear()}`}`;
}

/**
 * The winning outcome of a settled market, or null while it is open, closed, voided or settled with
 * a null result (a voided pool returned to backers). An out-of-range result index also reads as null.
 */
export function settledOutcomeLabel(market: MarketLike): string | null {
  if (market.status !== "settled" || market.resultIndex === null) return null;
  return market.options[market.resultIndex]?.label ?? null;
}

/** The option the player has already backed on this market, or null when every stake is zero. */
export function backedOptionIndex(market: MarketLike): number | null {
  const index = market.options.findIndex((option) => option.myStakeCents > 0);
  return index >= 0 ? index : null;
}

export function backedOptionLabel(market: MarketLike): string | null {
  const index = backedOptionIndex(market);
  return index === null ? null : market.options[index].label;
}

/** Parses the sheet's stake input: whole positive cent amounts only ("25" → 25, anything else → null). */
export function parseStakeCents(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const cents = Number(trimmed);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}
