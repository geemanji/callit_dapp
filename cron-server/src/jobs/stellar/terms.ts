import {
  Address,
  Keypair,
  Networks,
  hash,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk/base";

export function signTerms(
  stellar: { testnet: boolean; contractId: string },
  id: string,
  market: {
    closes: number;
    count: number;
    status: string;
    winner: number | null;
  },
  secret: string,
) {
  const { closes, count, status, winner } = market;
  // A void NGN pool can still have an actual winner in the independent XLM pool.
  const decision = status === "open" ? 0xffffffff : (winner ?? 0xfffffffe);
  const network = stellar.testnet ? Networks.TESTNET : Networks.PUBLIC;
  const message = xdr.ScVal.scvVec([
    xdr.ScVal.scvBytes(hash(Uint8Array.from(network, (c) => c.charCodeAt(0)))),
    Address.fromString(stellar.contractId).toScVal(),
    nativeToScVal(BigInt("0x" + id.replaceAll("-", "")), { type: "u128" }),
    nativeToScVal(BigInt(closes), { type: "u64" }),
    nativeToScVal(count, { type: "u32" }),
    nativeToScVal(decision, { type: "u32" }),
  ]);
  const signature = Buffer.from(
    Keypair.fromSecret(secret).sign(message.toXDR()),
  ).toString("hex");
  return { id, closes, count, decision, signature };
}
