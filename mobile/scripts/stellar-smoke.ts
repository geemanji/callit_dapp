// Run with Bun. Creates an ephemeral testnet account and never reads a production key.
import { Keypair } from "@stellar/stellar-sdk/base";
import { StellarWallet } from "../lib/stellar";
import {
  accountSigner,
  provisionSmartAccount,
  smartSigner,
} from "../lib/stellar-smart";
import { stellar } from "../lib/stellar-config";
if (!stellar.testnet) throw Error("Smoke checks require testnet.");
const key = Keypair.random();
const address = key.publicKey();
let pending: string | null = null;
const wallet = new StellarWallet(
  {
    address,
    async sign(tx) {
      tx.sign(key);
      return tx.toXDR();
    },
  },
  {
    async read() {
      return pending;
    },
    async save(hash) {
      pending = hash;
    },
  },
);
const response = await fetch("https://friendbot.stellar.org/?addr=" + address);
if (!response.ok) throw Error("Friendbot failed: " + response.status);
console.log("Account", address);
await new Promise((resolve) => setTimeout(resolve, 5000));
console.log("Demo", await wallet.prediction("1"));
if ((await wallet.balance()) !== 0n) throw Error("Unexpected starting balance");
console.log("Deposit", await wallet.submit("deposit", "1.0000001"));
if ((await wallet.balance()) !== 10000001n) throw Error("Deposit mismatch");
console.log("Withdraw", await wallet.submit("withdraw", "1.0000001"));
if ((await wallet.balance()) !== 0n || pending)
  throw Error("Withdrawal mismatch");
console.log("Testnet round trip passed");
const owner = {
  address,
  sign: async (tx: import("@stellar/stellar-sdk/base").Transaction) => {
    tx.sign(key);
    return tx.toXDR();
  },
};
for (const external of [false, true]) {
  console.log("Opening", external ? "device" : "delegated", "smart account");
  const account = await provisionSmartAccount(
    owner,
    external ? key : undefined,
  );
  console.log("Smart account", account);
  const smart = new StellarWallet(
    external ? smartSigner(account, key) : accountSigner(account, owner),
    {
      async read() {
        return pending;
      },
      async save(value) {
        pending = value;
      },
    },
  );
  await smart.submit("topup", "1.0000001");
  console.log("Smart deposit", await smart.submit("deposit", "1.0000001"));
  if ((await smart.balance()) !== 10000001n)
    throw Error("Smart deposit mismatch");
  console.log("Smart withdrawal", await smart.submit("withdraw", "1.0000001"));
  if ((await smart.balance()) !== 0n || pending)
    throw Error("Smart withdrawal mismatch");
  await smart.submit("return", "1.0000001");
  if ((await smart.walletBalance()) !== 0n) throw Error("Return mismatch");
  console.log("Smart account round trip passed");
}
