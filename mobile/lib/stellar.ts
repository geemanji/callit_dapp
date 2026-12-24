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
  type xdr,
} from "@stellar/stellar-sdk/base";
import { Api, Server } from "@stellar/stellar-sdk/rpc";
import { decimal, parseUnits } from "./assets";

import { stellar } from "./stellar-config";
export const contractId = stellar.contractId;
export const network = stellar.testnet ? Networks.TESTNET : Networks.PUBLIC;

const native = Asset.native().contractId(network);
const xlm = {
  id: native,
  symbol: "XLM",
  decimals: 7,
  minStake: "1",
  maxStake: "9223372036854775807",
};
export function stroops(value: string) {
  const amount = BigInt(parseUnits(value, xlm));
  if (amount > BigInt(xlm.maxStake))
    throw Error("Amount exceeds the XLM limit.");
  return amount;
}
export function formatXlm(amount: bigint) {
  return decimal(String(amount), 7).replace(/\.?0+$/, "") + " XLM";
}

export type Action =
  "topup" | "return" | "deposit" | "withdraw" | "place_stake" | "claim";
export type Prediction = {
  question: string;
  status: string;
  outcome_count: number;
  winning_outcome: number;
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
  read: () => Promise<string | null>;
  save: (hash: string | null) => Promise<void>;
};
export function predictionId(id: string) {
  if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > 18446744073709551615n)
    throw Error("Enter a valid prediction ID.");
  return nativeToScVal(BigInt(id), { type: "u64" });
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
  async prediction(id: string): Promise<Prediction> {
    return this.read("get_prediction", predictionId(id));
  }
  async pending() {
    return (await this.store.read())?.split(":")[0] ?? null;
  }
  async confirm() {
    const [hash, expiry] = (await this.store.read())?.split(":") ?? [];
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
    await this.store.save(null);
    if (result.status !== "SUCCESS")
      throw Error("Transaction failed on " + stellar.name + ".");
    return hash;
  }
  async submit(action: Action, amount = "", id = "", outcome = 0) {
    if (this.busy) throw Error("Transaction already in progress.");
    this.busy = true;
    try {
      if (await this.pending())
        throw Error("Check the previous transaction first.");
      const args = [this.user];
      if (action === "place_stake" || action === "claim")
        args.push(predictionId(id));
      if (action === "place_stake") {
        if (!Number.isInteger(outcome) || outcome < 0 || outcome > 7)
          throw Error("Invalid outcome.");
        args.push(nativeToScVal(outcome, { type: "u32" }));
      }
      if (action !== "claim")
        args.push(nativeToScVal(stroops(amount), { type: "i128" }));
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
      await this.store.save(hash + ":" + tx.timeBounds!.maxTime);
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
