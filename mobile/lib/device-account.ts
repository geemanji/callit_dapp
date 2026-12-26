import * as SecureStore from "expo-secure-store";
import { getRandomBytesAsync } from "expo-crypto";
import { Keypair } from "@stellar/stellar-sdk/base";
import { stellar } from "../utils/stellar-config";
import { provisionSmartAccount } from "../utils/stellar-smart";

const opening = new Map<string, Promise<Keypair>>();
const deploying = new Map<string, Promise<string>>();
export const deviceKey = (owner: string) =>
  "callit." + stellar.name + "." + owner;

export function devicePair(owner: string) {
  const pending = opening.get(owner);
  if (pending) return pending;
  const task = (async () => {
    const key = deviceKey(owner);
    const existing = await SecureStore.getItemAsync(key);
    if (existing) return Keypair.fromSecret(existing);
    const pair = Keypair.fromRawEd25519Seed(await getRandomBytesAsync(32));
    await SecureStore.setItemAsync(key, pair.secret(), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return pair;
  })().finally(() => opening.delete(owner));
  opening.set(owner, task);
  return task;
}

export async function setupDeviceAccount(owner: string, manual = false) {
  if (!stellar.testnet && !manual)
    throw Error("Confirm mainnet deployment in Wallet.");
  const pair = await devicePair(owner);
  const address = pair.publicKey();
  const pending = deploying.get(address);
  if (pending) return pending;
  const task = (async () => {
    const slot = deviceKey(owner) + ".smart." + address;
    const saved = await SecureStore.getItemAsync(slot);
    if (saved && !manual) return saved;
    if (stellar.testnet && !manual) {
      const response = await fetch(
        "https://friendbot.stellar.org/?addr=" + address,
      );
      // An already funded device may get a non-success response from Friendbot.
      if (response.ok)
        await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    const account = await provisionSmartAccount(
      {
        address,
        async sign(tx) {
          tx.sign(pair);
          return tx.toXDR();
        },
      },
      pair,
    );
    await SecureStore.setItemAsync(slot, account);
    return account;
  })().finally(() => deploying.delete(address));
  deploying.set(address, task);
  return task;
}
