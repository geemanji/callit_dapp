// @vitest-environment node
import { expect, it, vi } from "vitest";
import { Keypair, Account, scValToNative } from "@stellar/stellar-sdk/base";
import { Server } from "@stellar/stellar-sdk/rpc";
import { accountSigner, provisionSmartAccount } from "../utils/stellar-smart";
import { contractId } from "../utils/stellar";
import { stellarConfig } from "../utils/stellar-config";

it("selects deployment settings without mixing testnet and mainnet", () => {
  const testnet = stellarConfig({});
  expect(testnet.testnet).toBe(true);
  expect(() => stellarConfig({ network: "unknown" })).toThrow();
  expect(() => stellarConfig({ network: "mainnet" })).toThrow();
  expect(() => stellarConfig({ rpcUrl: "http://rpc.example" })).toThrow();
  const mainnet = stellarConfig({
    network: "mainnet",
    rpcUrl: "https://rpc.example",
    contractId: "C" + "A".repeat(55),
    verifier: "C" + "B".repeat(55),
    accountHash: "ab".repeat(32),
  });
  expect(mainnet.testnet).toBe(false);
  expect(mainnet.explorer).toContain("/public/");
  expect(mainnet.rpcUrl).toBe("https://rpc.example");
});

it("reopens an existing account without signing and separates delegated and device accounts", async () => {
  const key = Keypair.random();
  const owner = { address: key.publicKey(), sign: vi.fn() };
  const lookup = vi
    .spyOn(Server.prototype, "getLedgerEntries")
    .mockResolvedValue({
      entries: [{}],
    } as Awaited<ReturnType<Server["getLedgerEntries"]>>);
  try {
    const account = await provisionSmartAccount(owner);
    expect(await provisionSmartAccount(owner)).toBe(account);
    expect(await provisionSmartAccount(owner, key)).not.toBe(account);
    expect(owner.sign).not.toHaveBeenCalled();
  } finally {
    lookup.mockRestore();
  }
});

it.each(["topup", "return"] as const)(
  "routes %s only between the signer and smart account",
  async (action) => {
    const key = Keypair.random();
    const address = key.publicKey();
    const signer = accountSigner(contractId, { address, sign: vi.fn() });
    const wallet = new StellarWallet(signer, {
      read: async () => null,
      save: async () => {},
    });
    vi.spyOn(Server.prototype, "getAccount").mockResolvedValue(
      new Account(address, "2"),
    );
    const simulate = vi
      .spyOn(Server.prototype, "simulateTransaction")
      .mockRejectedValue(Error("stop"));
    const prepare = vi
      .spyOn(Server.prototype, "prepareTransaction")
      .mockRejectedValue(Error("stop"));
    try {
      await expect(wallet.submit(action, "0.0000001")).rejects.toThrow("stop");
      const tx = (action === "return" ? simulate : prepare).mock
        .calls[0]![0] as import("@stellar/stellar-sdk/base").Transaction;
      const op = tx.operations[0]!;
      if (op.type !== "invokeHostFunction")
        throw Error("Expected native transfer");
      const call = op.func.invokeContract;
      expect(call.functionName.toString()).toBe("transfer");
      expect(call.args.map((arg) => scValToNative(arg))).toEqual(
        action === "return"
          ? [contractId, address, 1n]
          : [address, contractId, 1n],
      );
      expect(signer.sign).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  },
);
import {
  StellarWallet,
  stroops,
  predictionId,
  formatXlm,
} from "../utils/stellar";

it("parses XLM and prediction IDs without floating point conversion", () => {
  expect(stroops("0.0000001")).toBe(1n);
  expect(formatXlm(10000000n)).toBe("1 XLM");
  expect(stroops("922337203685.4775807")).toBe(9223372036854775807n);
  for (const value of [
    "0",
    "1e4",
    "-0.1",
    "0.00000001",
    "922337203685.4775808",
  ])
    expect(() => stroops(value)).toThrow();
  const id = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  expect(scValToNative(predictionId(id))).toBe(
    BigInt("0x" + id.replaceAll("-", "")),
  );
  expect(() => predictionId("1")).toThrow();
});

it("retains an ambiguous submission until confirmation and prevents resubmission", async () => {
  const key = Keypair.random();
  let pending: string | null = null;
  const wallet = new StellarWallet(
    {
      address: key.publicKey(),
      async sign(tx) {
        tx.sign(key);
        return tx.toXDR();
      },
    },
    {
      async read() {
        return pending;
      },
      async save(value) {
        pending = value;
      },
    },
  );
  vi.spyOn(Server.prototype, "getAccount").mockResolvedValue(
    new Account(key.publicKey(), "2"),
  );
  vi.spyOn(Server.prototype, "prepareTransaction").mockImplementation(
    async (tx) => tx as import("@stellar/stellar-sdk/base").Transaction,
  );
  const send = vi
    .spyOn(Server.prototype, "sendTransaction")
    .mockRejectedValue(Error("offline"));
  try {
    await expect(wallet.submit("withdraw", "1")).rejects.toThrow("offline");
    expect(await wallet.pending()).toMatch(/^[0-9a-f]{64}$/);
    await expect(wallet.submit("withdraw", "1")).rejects.toThrow("previous");
    expect(send).toHaveBeenCalledTimes(1);
    const poll = vi.spyOn(Server.prototype, "pollTransaction");
    type Receipt = Awaited<ReturnType<Server["pollTransaction"]>>;
    poll.mockResolvedValueOnce({ status: "NOT_FOUND" } as Receipt);
    await expect(wallet.confirm()).rejects.toThrow("pending");
    const hash = await wallet.pending();
    poll.mockResolvedValueOnce({ status: "SUCCESS" } as Receipt);
    expect(await wallet.confirm()).toBe(hash);
    expect(pending).toBeNull();
  } finally {
    vi.restoreAllMocks();
  }
});
