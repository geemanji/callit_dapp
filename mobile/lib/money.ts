import { formatAsset, NGN } from "./assets";

export function formatCents(cents: number): string {
  return formatAsset(cents, NGN);
}
