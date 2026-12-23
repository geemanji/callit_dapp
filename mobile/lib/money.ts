/**
 * Formats a cent amount as a currency string.
 * e.g. 1050 → "$10.50", -500 → "-$5.00"
 */
export function formatCents(cents: number): string {
  const abs = Math.abs(cents);
  const dollars = (abs / 100).toFixed(2);
  return `${cents < 0 ? '-' : ''}$${dollars}`;
}
