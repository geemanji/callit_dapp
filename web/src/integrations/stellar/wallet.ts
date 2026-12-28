import { stellar } from "@/utils/stellar-config";
import type { Signer } from "@/utils/stellar";
import { traceWallet } from "./diagnostics";
export async function connectOwner(active: () => boolean) {
  return traceWallet("Varial connection", async () =>
    (await import("./appkit")).connectOwner(active),
  );
}
export async function disconnectOwner() {
  return traceWallet("Varial disconnect", async () => (await import("./appkit")).disconnectOwner());
}
export async function openWallet(signer: Signer) {
  const { StellarWallet, contractId, xlmLedger } = await import("@/utils/stellar");
  const key =
    (stellar.testnet ? "callit.pending." : "callit.pending.mainnet.") +
    contractId +
    "." +
    signer.address;
  return new StellarWallet(signer, {
    ledger: xlmLedger(
      async (id) => localStorage.getItem(key + ".ledger." + id),
      async (id, value) => localStorage.setItem(key + ".ledger." + id, value),
    ),
    async read() {
      return localStorage.getItem(key);
    },
    async save(hash) {
      if (hash) localStorage.setItem(key, hash);
      else localStorage.removeItem(key);
    },
  });
}

export async function openSmart(owner: Signer, deploy = true) {
  return traceWallet(deploy ? "Smart account setup" : "Smart account lookup", async () => {
    const { accountSigner, provisionSmartAccount } = await import("@/utils/stellar-smart");
    return openWallet(accountSigner(await provisionSmartAccount(owner, undefined, deploy), owner));
  });
}

export async function connectStakeWallet(active: () => boolean = () => true) {
  const owner = await connectOwner(active);
  return openSmart(owner, false);
}
