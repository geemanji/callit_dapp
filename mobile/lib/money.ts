import { formatAsset, NGN } from "../utils/assets";

export function formatCents(cents: number): string {
  return formatAsset(cents, NGN);
}
