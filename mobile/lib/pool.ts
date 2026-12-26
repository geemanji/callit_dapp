export function poolQuote(total: bigint, backed: bigint) {
  const share = total ? Number((backed * 1000n + total / 2n) / total) / 10 : 0;
  const net = total - total / 20n;
  const hundredths = backed ? (net * 100n + backed / 2n) / backed : 0n;
  const multiplier = backed
    ? `${hundredths / 100n}.${String(hundredths % 100n).padStart(2, "0")}×`
    : null;
  return { share, multiplier };
}
