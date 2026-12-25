import { Keypair } from "@stellar/stellar-sdk/base";
import { expect, it, vi } from "vitest";
import { signStakeTerms } from "@/integrations/stellar/stake-terms.server";

vi.mock("../../../mobile/lib/stellar-config", () => ({
  stellar: {
    testnet: true,
    contractId: "CALHSMWRM7GTUWXHXY4TYTVY23O3FWBJKHAOQ4ZOW6SHAVIXWOY62RUQ",
  },
}));

const secret = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).secret();
const id = "00000000-0000-0000-0000-000000000001";
const terms = { closes: 100, count: 2, status: "open", winner: null };

it("produces the exact testnet signature checked in the Soroban contract tests", () => {
  const proof = signStakeTerms(id, terms, secret);
  expect(proof.decision).toBe(0xffffffff);
  expect(proof.signature).toBe(
    Buffer.from([
      228, 213, 103, 163, 148, 189, 110, 20, 40, 127, 7, 143, 186, 176, 145, 27, 255, 27, 165, 92,
      237, 227, 141, 139, 115, 228, 175, 188, 135, 140, 183, 55, 44, 210, 171, 211, 204, 113, 254,
      99, 84, 70, 226, 254, 151, 186, 158, 86, 120, 143, 248, 200, 26, 160, 152, 193, 104, 33, 120,
      126, 211, 50, 203, 7,
    ]).toString("hex"),
  );
});

it("distinguishes a cancelled market from a winner with no NGN positions", () => {
  const empty = { ...terms, status: "void" };
  expect(signStakeTerms(id, empty, secret).decision).toBe(0xfffffffe);
  expect(signStakeTerms(id, { ...empty, winner: 0 }, secret).decision).toBe(0);
});
