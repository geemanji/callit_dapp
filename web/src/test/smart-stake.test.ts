import { beforeEach, expect, it, vi } from "vitest";
import { submitXlmMarket } from "@/hooks/useXlmMarket";

const wallet = vi.hoisted(() => ({ balance: vi.fn(), walletBalance: vi.fn(), submit: vi.fn() }));
const connect = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/stellar/wallet", () => ({ connectStakeWallet: connect }));
vi.mock("@/player/client", () => ({
  withInput: () => "",
  request: async () => ({ id: "market", decision: 0xffffffff, count: 2, closes: 4102444800 }),
}));

const form = new FormData();
form.set("amount", "1.0000001");
form.set("source", "base");
beforeEach(() => {
  vi.resetAllMocks();
  connect.mockResolvedValue(wallet);
  wallet.balance.mockResolvedValue(10000000n);
  wallet.walletBalance.mockResolvedValue(1n);
});
it("covers only the shortfall from the smart account, even with a stale source field", async () => {
  await submitXlmMarket("market", form, 0);
  expect(connect).toHaveBeenCalledWith();
  expect(wallet.walletBalance).toHaveBeenCalledWith();
  expect(wallet.submit.mock.calls).toEqual([
    ["deposit", "0.0000001"],
    ["place_stake", "1.0000001", expect.any(Object), 0],
  ]);
});
it("does not fall back to Varial if the smart account is short", async () => {
  wallet.walletBalance.mockResolvedValue(0n);
  await expect(submitXlmMarket("market", form, 0)).rejects.toThrow(/Fund your smart account/);
  expect(wallet.submit).not.toHaveBeenCalled();
});
it("claims through the smart account without requesting balances", async () => {
  await submitXlmMarket("market", form);
  expect(connect).toHaveBeenCalledWith();
  expect(wallet.submit).toHaveBeenCalledWith("claim", "", expect.any(Object));
  expect(wallet.balance).not.toHaveBeenCalled();
  expect(wallet.walletBalance).not.toHaveBeenCalled();
});
