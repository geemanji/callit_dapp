/** Monetary wire values use integer minor units. Never parse crypto amounts through a float. */
export interface Asset {
  id: string;
  symbol: string;
  decimals: number;
  minStake: string;
  maxStake: string;
}
export const XLM: Asset = {
  id: "XLM",
  symbol: "XLM",
  decimals: 7,
  minStake: "1",
  maxStake: "9223372036854775807",
};
export const NGN: Asset = {
  id: "NGN",
  symbol: "NGN",
  decimals: 2,
  minStake: "2500",
  maxStake: "10000000",
};

export function decimal(units: string | number, precision: number) {
  if (typeof units === "number" && !Number.isSafeInteger(units))
    throw Error("Unsafe monetary value");
  if (
    !Number.isInteger(precision) ||
    precision < 0 ||
    precision > 30 ||
    !/^-?(0|[1-9]\d*)$/.test(String(units))
  )
    throw Error("Invalid asset amount");
  const sign = String(units).startsWith("-") ? "-" : "";
  const digits = String(units)
    .replace("-", "")
    .padStart(precision + 1, "0");
  return (
    sign +
    (precision
      ? digits.slice(0, -precision) + "." + digits.slice(-precision)
      : digits)
  );
}
export function formatAsset(units: string | number, asset: Asset) {
  const amount = decimal(units, asset.decimals);
  const [whole = "", fraction = ""] = amount.replace("-", "").split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const part = asset.id === "NGN" ? fraction : fraction.replace(/0+$/, "");
  const value = grouped + (part ? "." + part : "");
  return (
    (amount.startsWith("-") ? "-" : "") +
    (asset.id === "NGN" ? "₦" + value : value + " " + asset.symbol)
  );
}
export function parseUnits(input: string, asset: Asset) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(input.trim());
  if (!match || !match[1] || (match[2]?.length ?? 0) > asset.decimals)
    throw Error(
      "Enter a valid " +
        asset.symbol +
        " amount with up to " +
        asset.decimals +
        " decimal places.",
    );
  const digits = (
    match[1] + (match[2] ?? "").padEnd(asset.decimals, "0")
  ).replace(/^0+(?=\d)/, "");
  if (digits === "0" || digits.length > 78)
    throw Error("Amount outside supported range");
  return digits;
}
