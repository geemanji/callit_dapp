// @vitest-environment node
import { expect, it, vi } from "vitest";
import { Server } from "@stellar/stellar-sdk/rpc";
import { StellarWallet, xlmLedger } from "@/utils/stellar";

it("recovers pending metadata and records only successful transactions once", async () => {
  const values = new Map<string, string>();
  const ledger = xlmLedger(
    async (key) => values.get(key) ?? null,
    async (key, value) => {
      values.set(key, value);
    },
  );
  const entry = {
    kind: "place_stake",
    amountCents: "-10000001",
    market: "market",
    outcome: 1,
    note: "Prediction",
  };
  const saved = "abc:9999999999:" + JSON.stringify(entry);
  let pending: string | null = saved;
  const wallet = new StellarWallet(
    { address: "test", sign: vi.fn() },
    {
      ledger,
      read: async () => pending,
      save: async (value) => {
        pending = value;
      },
    },
  );
  const poll = vi.spyOn(Server.prototype, "pollTransaction");
  try {
    poll.mockResolvedValueOnce({ status: "NOT_FOUND" } as Awaited<
      ReturnType<Server["pollTransaction"]>
    >);
    await expect(wallet.confirm()).rejects.toThrow(/pending/);
    expect(await wallet.history()).toEqual([]);
    poll.mockResolvedValue({ status: "SUCCESS", createdAt: 123 } as Awaited<
      ReturnType<Server["pollTransaction"]>
    >);
    await wallet.confirm();
    expect(pending).toBeNull();
    pending = saved;
    await wallet.confirm();
    expect(await wallet.history()).toEqual([
      { ...entry, id: "abc", createdAt: new Date(123000).toISOString() },
    ]);
  } finally {
    poll.mockRestore();
  }
});
