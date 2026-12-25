import SignClient from "@walletconnect/sign-client";
import type { Signer } from "../../../mobile/lib/stellar";
import { stellar } from "../../../mobile/lib/stellar-config";

const chainId = stellar.testnet ? "stellar:testnet" : "stellar:pubnet";
const method = "stellar_signXDR";
let initializing: Promise<SignClient> | undefined;
let topic: string | undefined;

async function handoff<T>(result: Promise<T>, uri?: string) {
  const dialog = document.createElement("dialog");
  dialog.className = "varial-prompt";
  const title = document.createElement("strong");
  title.textContent = uri ? "Connect to Varial" : "Approve in Varial";
  const link = document.createElement("a");
  link.textContent = "Open Varial";
  link.href = "freighterwallet://wc" + (uri ? "?uri=" + encodeURIComponent(uri) : "");
  dialog.append(title, link);
  if (uri) {
    const copy = document.createElement("button");
    copy.textContent = "Copy WalletConnect link";
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(uri);
        copy.textContent = "Paste in Varial’s QR scanner";
      } catch {
        copy.textContent = "Clipboard unavailable";
      }
    };
    dialog.append(copy);
  }
  const cancel = document.createElement("button");
  cancel.textContent = "Cancel";
  cancel.onclick = () => dialog.close();
  dialog.append(cancel);
  document.body.append(dialog);
  try {
    dialog.showModal();
    return await Promise.race([
      result,
      new Promise<never>((_, reject) => {
        dialog.onclose = () => reject(Error("Varial request cancelled."));
      }),
    ]);
  } finally {
    dialog.remove();
  }
}

export async function disconnectMobile() {
  const previous = topic;
  topic = undefined;
  if (previous && initializing) {
    await (
      await initializing
    ).disconnect({ topic: previous, reason: { code: 6000, message: "User disconnected" } });
  }
}

export async function mobileSigner(active: () => boolean): Promise<Signer> {
  const projectId = import.meta.env["VITE_WALLETCONNECT_PROJECT_ID"]?.trim();
  if (!projectId)
    throw Error(
      "Mobile wallet connections aren’t configured yet. Use the Varial desktop extension.",
    );
  initializing ??= SignClient.init({
    projectId,
    metadata: {
      name: "Callit",
      description: "Callit Stellar wallet",
      url: location.origin,
      icons: [location.origin + "/favicon.ico"],
    },
  }).catch((error) => {
    initializing = undefined;
    throw error;
  });
  const client = await initializing;
  if (!active()) throw Error("Connection cancelled.");
  if (!topic || !client.session.keys.includes(topic)) {
    const { uri, approval } = await client.connect({
      requiredNamespaces: {
        stellar: { chains: [chainId], methods: [method], events: [] },
      },
    });
    if (!uri) throw Error("WalletConnect link unavailable. Try again.");
    const pending = approval();
    const session = await handoff(pending, uri).catch((error) => {
      void pending
        .then((s) =>
          client.disconnect({ topic: s.topic, reason: { code: 6000, message: "Cancelled" } }),
        )
        .catch(() => {});
      throw error;
    });
    topic = session.topic;
  }
  const connected = topic;
  function account() {
    const session = client.session.get(connected);
    const ns = session.namespaces[chainId] ?? session.namespaces["stellar"];
    return ns?.methods.includes(method) && session.expiry > Date.now() / 1000
      ? ns.accounts.find((a) => a.startsWith(chainId + ":"))?.split(":")[2]
      : undefined;
  }
  const address = account();
  if (!address) {
    await disconnectMobile();
    throw Error("Select Stellar " + stellar.name + " in Varial and reconnect.");
  }
  return {
    address,
    async sign(tx) {
      const check = () => {
        if (!active() || topic !== connected || account() !== address)
          throw Error("Reconnect Varial to continue.");
      };
      check();
      const result = await handoff(
        client.request<{ signedXDR: string }>({
          topic: connected,
          chainId,
          request: { method, params: { xdr: tx.toXDR() } },
        }),
      );
      check();
      if (!result.signedXDR) throw Error("Varial did not return a signed transaction.");
      return result.signedXDR;
    },
  };
}
