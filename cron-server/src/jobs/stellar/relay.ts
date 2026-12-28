import { ConfigurationError, type readStellar } from "../../config.ts";
// Run as a single scheduled worker. Never use the market authority as a fee payer.
import {
  Contract,
  Keypair,
  Networks,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
} from "@stellar/stellar-sdk/base";
import { Api, Server, assembleTransaction } from "@stellar/stellar-sdk/rpc";
import { signTerms } from "./terms.ts";

function seedIssue(name: string, seed: string) {
  if (!seed) return name + " is missing.";
  if (StrKey.isValidEd25519SecretSeed(seed)) return null;
  if (StrKey.isValidEd25519PublicKey(seed))
    return name + " contains a public account address.";
  const issues = [];
  if (seed.length !== 56) issues.push("has " + seed.length + " characters");
  if (!seed.startsWith("S")) issues.push("does not start with S");
  if (!issues.length) issues.push("failed Stellar SDK validation");
  return name + " " + issues.join(" and ") + ".";
}

export function createStellarRelay({
  authority,
  feeSecret,
  contractId,
  rpcUrl,
  network,
}: ReturnType<typeof readStellar>) {
  if (authority && authority === feeSecret)
    throw new ConfigurationError(
      "Configure separate signing and settlement keys.",
    );
  const invalid = [
    seedIssue("STELLAR_MARKET_SIGNING_SECRET", authority),
    seedIssue("STELLAR_SETTLEMENT_FEE_SECRET", feeSecret),
  ].filter(Boolean);
  if (invalid.length)
    throw new ConfigurationError(
      invalid.join(" ") +
        " Use 56-character Stellar secret seeds starting with S for the contract signer and a separate funded fee payer. Restart after updating the environment.",
    );
  if (network !== "testnet" && network !== "mainnet")
    throw new ConfigurationError("Specify testnet or mainnet.");
  if (
    !StrKey.isValidContract(contractId) ||
    !URL.canParse(rpcUrl) ||
    new URL(rpcUrl).protocol !== "https:"
  )
    throw new ConfigurationError(
      "Set a Stellar contract ID and HTTPS RPC URL.",
    );
  if (
    network === "mainnet" &&
    (rpcUrl.includes("soroban-testnet.stellar.org") ||
      contractId === "CALHSMWRM7GTUWXHXY4TYTVY23O3FWBJKHAOQ4ZOW6SHAVIXWOY62RUQ")
  )
    throw new ConfigurationError("Set mainnet contract and RPC settings.");
  const stellar = { testnet: network === "testnet", contractId, rpcUrl };
  const payer = Keypair.fromSecret(feeSecret);
  const rpc = new Server(stellar.rpcUrl, { timeout: 20000 });
  const contract = new Contract(stellar.contractId);

  async function relay(terms: ReturnType<typeof signTerms>) {
    const source = await rpc.getAccount(payer.publicKey());
    const tx = new TransactionBuilder(source, {
      fee: "100",
      networkPassphrase: stellar.testnet ? Networks.TESTNET : Networks.PUBLIC,
    })
      .addOperation(
        contract.call(
          "settle_next",
          nativeToScVal(BigInt("0x" + terms.id.replaceAll("-", "")), {
            type: "u128",
          }),
          nativeToScVal(BigInt(terms.closes), { type: "u64" }),
          nativeToScVal(terms.count, { type: "u32" }),
          nativeToScVal(terms.decision, { type: "u32" }),
          nativeToScVal(Buffer.from(terms.signature, "hex")),
        ),
      )
      .setTimeout(60)
      .build();
    const sim = await rpc.simulateTransaction(tx);
    if (
      !Api.isSimulationSuccess(sim) ||
      !sim.result ||
      Api.isSimulationRestore(sim)
    )
      throw Error("Simulation unavailable");
    if (scValToNative(sim.result.retval) === -1n) return true;
    const prepared = assembleTransaction(tx, sim).build();
    if (BigInt(prepared.fee) > 1000000n)
      throw Error("Settlement fee exceeds 0.1 XLM");
    prepared.sign(payer);
    const sent = await rpc.sendTransaction(prepared);
    if (
      sent.status !== "PENDING" ||
      (await rpc.pollTransaction(sent.hash)).status !== "SUCCESS"
    )
      throw Error("Unconfirmed settlement");
    return false;
  }

  return async (job: {
    market_id: string;
    closes: number;
    outcomes: number;
    winner: number | null;
  }) => {
    const terms = signTerms(
      stellar,
      job.market_id,
      {
        closes: job.closes,
        count: job.outcomes,
        status: "settled",
        winner: job.winner,
      },
      authority,
    );
    for (let i = 0; i < 10; i++) {
      if (await relay(terms)) return true;
    }
    return false;
  };
}
