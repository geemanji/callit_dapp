// Run as a single scheduled worker. Never use the market authority as a fee payer.
import {
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
} from "@stellar/stellar-sdk/base";
import { Api, Server, assembleTransaction } from "@stellar/stellar-sdk/rpc";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "../src/integrations/supabase/client.server";

// Bun runs outside Vite. Apply the same network settings before loading the shared signer.
for (const key of ["NETWORK", "CONTRACT_ID", "RPC_URL", "VERIFIER_ID", "ACCOUNT_WASM_HASH"]) {
  process.env["EXPO_PUBLIC_STELLAR_" + key] = process.env["VITE_STELLAR_" + key] ?? "";
}
const { stellar } = await import("../../mobile/lib/stellar-config");
const { signStakeTerms } = await import("../src/integrations/stellar/stake-terms.server");

const db: SupabaseClient = supabaseAdmin;
const authority = process.env["STELLAR_MARKET_SIGNING_SECRET"];
const feeSecret = process.env["STELLAR_SETTLEMENT_FEE_SECRET"];
if (!authority || !feeSecret || authority === feeSecret)
  throw Error("Configure separate signing and settlement keys.");
const payer = Keypair.fromSecret(feeSecret);
const rpc = new Server(stellar.rpcUrl, { timeout: 20000 });
const contract = new Contract(stellar.contractId);

async function relay(terms: ReturnType<typeof signStakeTerms>) {
  const source = await rpc.getAccount(payer.publicKey());
  const tx = new TransactionBuilder(source, {
    fee: "100",
    networkPassphrase: stellar.testnet ? Networks.TESTNET : Networks.PUBLIC,
  })
    .addOperation(
      contract.call(
        "settle_next",
        nativeToScVal(BigInt("0x" + terms.id.replaceAll("-", "")), { type: "u128" }),
        nativeToScVal(BigInt(terms.closes), { type: "u64" }),
        nativeToScVal(terms.count, { type: "u32" }),
        nativeToScVal(terms.decision, { type: "u32" }),
        nativeToScVal(Buffer.from(terms.signature, "hex")),
      ),
    )
    .setTimeout(60)
    .build();
  const sim = await rpc.simulateTransaction(tx);
  if (!Api.isSimulationSuccess(sim) || !sim.result || Api.isSimulationRestore(sim))
    throw Error("Simulation unavailable");
  if (scValToNative(sim.result.retval) === -1n) return true;
  const prepared = assembleTransaction(tx, sim).build();
  if (BigInt(prepared.fee) > 1000000n) throw Error("Settlement fee exceeds 0.1 XLM");
  prepared.sign(payer);
  const sent = await rpc.sendTransaction(prepared);
  if (sent.status !== "PENDING" || (await rpc.pollTransaction(sent.hash)).status !== "SUCCESS")
    throw Error("Unconfirmed settlement");
  return false;
}

const table = "stellar_settlements";
const { data, error } = await db
  .from(table)
  .select("*")
  .is("completed_at", null)
  .lte("next_attempt", new Date().toISOString())
  .order("next_attempt")
  .limit(20);
if (error) throw Error("Cannot read settlement jobs");
for (const job of data ?? []) {
  const id = job.market_id;
  const lock = await db
    .from(table)
    .update({ next_attempt: new Date(Date.now() + 300000).toISOString() })
    .eq("market_id", id)
    .eq("next_attempt", job.next_attempt)
    .is("completed_at", null)
    .select("market_id");
  if (lock.error) throw Error("Cannot reserve settlement job");
  if (!lock.data.length) continue;
  try {
    const terms = signStakeTerms(
      id,
      { closes: job.closes, count: job.outcomes, status: "settled", winner: job.winner },
      authority,
    );
    let done = false;
    for (let i = 0; i < 10 && !done; i++) done = await relay(terms);
    const now = new Date().toISOString();
    const update = await db
      .from(table)
      .update(done ? { completed_at: now } : { next_attempt: now })
      .eq("market_id", id);
    if (update.error) throw Error("Cannot record settlement");
  } catch {
    console.error("Settlement deferred", id);
    process.exitCode = 1;
  }
}
