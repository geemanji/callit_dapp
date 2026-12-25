import { vi, it, expect, afterEach } from "vitest";
import { NGN, formatAsset, parseUnits } from "../../../mobile/lib/assets";
import { walletClient } from "@/hooks/useWallet";
import { assetAction, assetCatalog } from "@/lib/api-schemas/assets";
import { request } from "@/player/client";
import { StakeCents } from "@/lib/api-schemas/game";

it("accepts 25 naira and rejects one kobo less", () => {
  expect(NGN.minStake).toBe("2500");
  expect(StakeCents.safeParse(2499).success).toBe(false);
  expect(StakeCents.parse(2500)).toBe(2500);
});

vi.mock("@/player/client", () => ({ request: vi.fn() }));
afterEach(() => vi.resetAllMocks());
const coin = {
  id: "network:coin",
  symbol: "COIN",
  decimals: 18,
  minStake: "1",
  maxStake: "999999999999999999999",
};
it("retains exact precision for balances and stakes beyond safe integer range", () => {
  const units = parseUnits("100.000000000000000001", coin);
  expect(units).toBe("100000000000000000001");
  expect(formatAsset(units, coin)).toBe("100.000000000000000001 COIN");
  expect(formatAsset("-1", coin)).toBe("-0.000000000000000001 COIN");
  expect(formatAsset(10001, NGN)).toBe("₦100.01");
  expect(formatAsset("10", { ...coin, decimals: 0 })).toBe("10 COIN");
  expect(() => formatAsset(Number.MAX_SAFE_INTEGER + 1, coin)).toThrow();
});
it.each(["0", "-1", "1.001", "1e7", "Infinity", "0x10", "1,500", ""])(
  "rejects invalid NGN amount %s",
  (value) => expect(() => parseUnits(value, NGN)).toThrow(),
);
it("sends exact stake units to the asset endpoint and reads same-asset payouts", async () => {
  const wallet = walletClient(coin);
  const form = new FormData();
  form.set("amount", "100.000000000000000001");
  vi.mocked(request).mockResolvedValue({
    assetId: coin.id,
    data: { payoutUnits: "200000000000000000002" },
  });
  const result = await wallet.request<{ payoutCents: string }>("rounds", {
    topic: "music",
    stakeCents: wallet.cents(form),
  });
  expect(request).toHaveBeenCalledWith("assets", {
    assetId: coin.id,
    path: "rounds",
    method: "POST",
    params: { topic: "music", stakeUnits: "100000000000000000001" },
  });
  expect(wallet.money(result.payoutCents)).toBe("200.000000000000000002 COIN");
});
it("refuses cross-asset data and never retries against a naira endpoint", async () => {
  const wallet = walletClient(coin);
  vi.mocked(request).mockResolvedValueOnce({ assetId: "other", data: { balanceUnits: "5" } });
  await expect(wallet.request("wallet")).rejects.toThrow("mismatch");
  vi.mocked(request).mockResolvedValueOnce({ assetId: coin.id, data: { balanceCents: 10000 } });
  await expect(wallet.request("wallet")).rejects.toThrow("Legacy");
  await expect(wallet.request("rounds", { stakeCents: "0" })).rejects.toThrow();
  await expect(wallet.request("wallet/deposit", { amountCents: 50000 })).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(2);
});
it("keeps the legacy asset and transfer routes out of the asset API", () => {
  expect(assetCatalog.safeParse({ assets: [{ ...NGN, balance: "1" }] }).success).toBe(false);
  expect(
    assetAction.safeParse({ assetId: coin.id, method: "POST", path: "wallet/withdraw", params: {} })
      .success,
  ).toBe(false);
});
