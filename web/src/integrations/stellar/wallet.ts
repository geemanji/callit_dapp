import { stellar } from "../../../../mobile/lib/stellar-config";
import type { Signer } from "../../../../mobile/lib/stellar";
export async function connectOwner(active: () => boolean) {
  return (await import("./appkit")).connectOwner(active);
}
export async function disconnectOwner() {
  return (await import("./appkit")).disconnectOwner();
}
export async function openWallet(signer: Signer) {
  const { StellarWallet, contractId } = await import("../../../../mobile/lib/stellar");
  const key =
    (stellar.testnet ? "callit.pending." : "callit.pending.mainnet.") +
    contractId +
    "." +
    signer.address;
  return new StellarWallet(signer, {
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
  const { accountSigner, provisionSmartAccount } =
    await import("../../../../mobile/lib/stellar-smart");
  return openWallet(accountSigner(await provisionSmartAccount(owner, undefined, deploy), owner));
}

export async function connectStakeWallet(smart: boolean) {
  const owner = await connectOwner(() => true);
  return smart ? openSmart(owner, false) : openWallet(owner);
}
