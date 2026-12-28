import {
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  type Transaction,
  xdr,
} from "@stellar/stellar-sdk/base";
import { Api, Server } from "@stellar/stellar-sdk/rpc";
import { decimal, parseUnits, XLM } from "./assets";

import { stellar } from "./stellar-config";
export const contractId = stellar.contractId;
export const network = stellar.testnet ? Networks.TESTNET : Networks.PUBLIC;

const native = Asset.native().contractId(network);
export function stroops(value: string) {
  const amount = BigInt(parseUnits(value, XLM));
  if (amount > BigInt(XLM.maxStake))
    throw Error("Amount exceeds the XLM limit.");
  return amount;
}
export function formatXlm(amount: bigint) {
  return decimal(String(amount), 7).replace(/\.?0+$/, "") + " XLM";
}

export type Action =
  "topup" | "return" | "deposit" | "withdraw" | "place_stake" | "change_pick";
export type StakeTerms = {
  /** Local receipt text only. The contract identifies the market by ID. */
  activityLabel?: string;
  id: string;
  closes: number;
  count: number;
  decision: number;
  signature: string;
};
export type Signer = {
  address: string;
  source?: string;
  authorize?: (
    method: string,
    args: xdr.ScVal[],
    entry: xdr.SorobanAuthorizationEntry,
    expiry: number,
  ) => Promise<xdr.SorobanAuthorizationEntry[]>;
  sign: (tx: Transaction) => Promise<string>;
};
export type PendingStore = {
  ledger?: ReturnType<typeof xlmLedger>;
  read: () => Promise<string | null>;
  save: (hash: string | null) => Promise<void>;
};
export type XlmEntry = {
  id: string;
  kind: Action;
  amountCents: string;
  createdAt: string;
  note: string;
  market?: string;
  outcome?: number;
};

// One record per key keeps individual device secure-store values small.
export function xlmLedger(
  read: (key: string) => Promise<string | null>,
  write: (key: string, value: string) => Promise<void>,
) {
  return {
    async append(entry: XlmEntry) {
      const head = await read("head");
      if (head === entry.id) return;
      await write(entry.id, JSON.stringify({ entry, previous: head }));
      await write("head", entry.id);
    },
    async list(limit = 50) {
      const rows: XlmEntry[] = [];
      let key = await read("head");
      while (key && rows.length < limit) {
        const value = await read(key);
        if (!value) break;
        const record = JSON.parse(value);
        rows.push(record.entry);
        key = record.previous;
      }
      return rows;
    },
  };
}
export function predictionId(id: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw Error("Invalid market ID.");
  return nativeToScVal(BigInt("0x" + id.replaceAll("-", "")), { type: "u128" });
}

// Read all outcome balances from the same ledger without connecting a wallet.
export async function readXlmPool(id: string, count: number) {
  const rpc = new Server(stellar.rpcUrl, { timeout: 20000 });
  const keys = Array.from({ length: count }, (_, index) =>
    xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: Address.fromString(contractId).toScAddress(),
        durability: xdr.ContractDataDurability.persistent,
        key: xdr.ScVal.scvVec([
          xdr.ScVal.scvSymbol("Pool"),
          predictionId(id),
          xdr.ScVal.scvU32(index),
        ]),
      }),
    ),
  );
  const { entries } = await rpc.getLedgerEntries(...keys);
  const amounts = keys.map((key) => {
    const entry = entries.find((item) => item.key.equals(key));
    return entry?.val.type === "contractData"
      ? BigInt(scValToNative(entry.val.contractData.val))
      : 0n;
  });
  return { amounts, total: amounts.reduce((sum, amount) => sum + amount, 0n) };
}

function hashOf(tx: { hash(): Uint8Array }) {
  return Array.from(tx.hash(), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export class StellarWallet {
  private rpc = new Server(stellar.rpcUrl, { timeout: 20000 });
  private busy = false;
  constructor(
    private signer: Signer,
    private store: PendingStore,
  ) {}
  get address() {
    return this.signer.address;
  }
  get source() {
    return this.signer.source ?? this.address;
  }
  private get user() {
    return Address.fromString(this.address).toScVal();
  }
  private async build(
    method: string,
    args: xdr.ScVal[],
    auth?: xdr.SorobanAuthorizationEntry[],
    target = contractId,
  ) {
    const account = await this.rpc.getAccount(
      this.signer.source ?? this.address,
    );
    return new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: network,
    })
      .addOperation(
        auth
          ? Operation.invokeContractFunction({
              contract: target,
              function: method,
              args,
              auth,
            })
          : new Contract(target).call(method, ...args),
      )
      .setTimeout(120)
      .build();
  }
  private async read(method: string, ...args: xdr.ScVal[]) {
    const simulation = await this.rpc.simulateTransaction(
      await this.build(method, args),
    );
    if (!Api.isSimulationSuccess(simulation) || !simulation.result)
      throw Error("Could not read " + method + " on " + stellar.name + ".");
    return scValToNative(simulation.result.retval);
  }
  async walletBalance(address = this.address): Promise<bigint> {
    const holder = Address.fromString(address).toScVal();
    const sim = await this.rpc.simulateTransaction(
      await this.build("balance", [holder], undefined, native),
    );
    if (!Api.isSimulationSuccess(sim) || !sim.result)
      throw Error("Cannot read wallet XLM.");
    return scValToNative(sim.result.retval);
  }
  async balance(): Promise<bigint> {
    if ((await this.read("xlm")) !== native)
      throw Error("Unexpected Stellar asset.");
    return this.read("balance", this.user);
  }
  async position(
    id: string,
  ): Promise<{ amount: bigint; outcome_index: number } | null> {
    return (await this.read("get_stake", this.user, predictionId(id))) ?? null;
  }
  async pending() {
    return (await this.store.read())?.split(":")[0] ?? null;
  }
  async confirm() {
    const [hash, expiry, ...metadata] =
      (await this.store.read())?.split(":") ?? [];
    if (!hash) return null;
    const result = await this.rpc.pollTransaction(hash);
    if (result.status === "NOT_FOUND") {
      if (expiry && result.latestLedgerCloseTime > Number(expiry)) {
        await this.store.save(null);
        throw Error(
          "Transaction expired or outside RPC history. Check the explorer and refresh before retrying.",
        );
      }
      throw Error("Confirmation pending. Check again before retrying.");
    }
    if (result.status === "SUCCESS" && metadata.length && this.store.ledger) {
      await this.store.ledger.append({
        ...JSON.parse(metadata.join(":")),
        id: hash,
        createdAt: new Date(result.createdAt * 1000).toISOString(),
      });
    }
    await this.store.save(null);
    if (result.status !== "SUCCESS")
      throw Error("Transaction failed on " + stellar.name + ".");
    return hash;
  }
  history() {
    return this.store.ledger?.list() ?? Promise.resolve([]);
  }
  async submit(action: Action, amount = "", terms?: StakeTerms, outcome = 0) {
    if (this.busy) throw Error("Transaction already in progress.");
    this.busy = true;
    try {
      if (await this.pending())
        throw Error("Check the previous transaction first.");
      const args = [this.user];
      if (action === "place_stake" || action === "change_pick") {
        if (!terms || !/^[a-f0-9]{128}$/.test(terms.signature))
          throw Error("Missing market authorization.");
        args.push(predictionId(terms.id));
        if (terms.decision !== 0xffffffff || Date.now() / 1000 >= terms.closes)
          throw Error("Market closed.");
        if (!Number.isInteger(outcome) || outcome < 0 || outcome >= terms.count)
          throw Error("Invalid outcome.");
        args.push(nativeToScVal(outcome, { type: "u32" }));
        if (action === "place_stake")
          args.push(nativeToScVal(stroops(amount), { type: "i128" }));
        args.push(
          nativeToScVal(BigInt(terms.closes), { type: "u64" }),
          nativeToScVal(terms.count, { type: "u32" }),
        );
        args.push(
          nativeToScVal(
            Uint8Array.from(terms.signature.match(/../g)!, (v) =>
              parseInt(v, 16),
            ),
          ),
        );
      } else args.push(nativeToScVal(stroops(amount), { type: "i128" }));
      const transfer = action === "topup" || action === "return";
      const target = transfer ? native : contractId;
      const method = transfer ? "transfer" : action;
      if (transfer) {
        if (!this.signer.source || !this.signer.authorize)
          throw Error("Open a smart account first.");
        const device = Address.fromString(this.source).toScVal();
        if (action === "topup") args.unshift(device);
        else args.splice(1, 0, device);
      }
      let raw = await this.build(method, args, undefined, target);
      if (this.signer.authorize && action !== "topup") {
        const sim = await this.rpc.simulateTransaction(raw);
        if (!Api.isSimulationSuccess(sim) || sim.result?.auth.length !== 1)
          throw Error("Expected one account authorization.");
        const auth = await this.signer.authorize(
          method,
          args,
          sim.result.auth[0]!,
          sim.latestLedger + 30,
        );
        raw = await this.build(method, args, auth, target);
      }
      const tx = await this.rpc.prepareTransaction(raw);
      const hash = hashOf(tx);
      const signed = TransactionBuilder.fromXDR(
        await this.signer.sign(tx),
        network,
      );
      if (hashOf(signed) !== hash || !signed.signatures.length)
        throw Error("Wallet returned a different or unsigned transaction.");
      const label = terms?.activityLabel || "Option " + (outcome + 1);
      const notes = {
        topup: "Smart account funded",
        return: "Returned to source wallet",
        deposit: "Deposit to Callit",
        withdraw: "Withdrawal from Callit",
        change_pick: "Pick changed · " + label,
        place_stake: "Prediction · " + label,
      };
      const entry = {
        kind: action,
        note: notes[action],
        amountCents:
          action === "change_pick"
            ? "0"
            : String(
                stroops(amount) *
                  (action === "deposit" || action === "topup" ? 1n : -1n),
              ),
        ...(terms && { market: terms.id, outcome }),
      };
      await this.store.save(
        hash + ":" + tx.timeBounds!.maxTime + ":" + JSON.stringify(entry),
      );
      const reply = await this.rpc.sendTransaction(signed);
      if (reply.status === "ERROR" || reply.status === "TRY_AGAIN_LATER") {
        await this.store.save(null);
        throw Error("Transaction rejected. Refresh your balance.");
      }
      return await this.confirm();
    } finally {
      this.busy = false;
    }
  }
}
