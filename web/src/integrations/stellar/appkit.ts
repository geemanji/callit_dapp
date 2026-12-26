import { createAppKit } from "@reown/appkit/core";
import { stellar as stellarMainnet, stellarTestnet } from "@reown/appkit/networks";
import { traceWallet, walletLog } from "./diagnostics";
import { UniversalProvider } from "@walletconnect/universal-provider";
import { stellar } from "../../../../mobile/lib/stellar-config";
import type { Signer } from "../../../../mobile/lib/stellar";

const network = stellar.testnet ? stellarTestnet : stellarMainnet;
const chain = network.caipNetworkId;
const method = "stellar_signXDR";
const varialId = "997a355c8f682468706a76cff1b004a7115f505fb962dac54b6e9b442dd1c380";

async function initialize() {
  const projectId = import.meta.env["VITE_WALLETCONNECT_PROJECT_ID"]?.trim();
  if (!projectId) {
    walletLog("Missing VITE_WALLETCONNECT_PROJECT_ID");
    throw Error("Wallet connections are not configured.");
  }
  const metadata = {
    name: "Callit",
    description: "Callit Stellar wallet",
    url: location.origin,
    icons: [location.origin + "/logo.png"],
  };
  const provider = await traceWallet("Universal Provider initialization", () =>
    UniversalProvider.init({ projectId, metadata }),
  );
  const modal = createAppKit({
    projectId,
    metadata,
    // Keep the Stellar metadata without viem's optional EVM transaction hooks.
    networks: [
      {
        id: network.id,
        name: network.name,
        chainNamespace: network.chainNamespace,
        caipNetworkId: chain,
        testnet: network.testnet,
        nativeCurrency: network.nativeCurrency,
        rpcUrls: network.rpcUrls,
        blockExplorers: network.blockExplorers,
      },
    ],
    universalProvider: provider,
    manualWCControl: true,
    featuredWalletIds: [varialId],
  });
  walletLog(`AppKit ready on ${chain}`);
  return { provider, modal };
}

type Kit = Awaited<ReturnType<typeof initialize>>;
let kit: Promise<Kit> | undefined;
let pairing: Promise<void> | undefined;

async function pair({ provider, modal }: Kit) {
  let opened = false;
  let cancelled = false;
  let unsubscribe = () => {};
  let timer: number | undefined;
  let fail!: (reason: unknown) => void;
  const interruption = new Promise<never>((_, reject) => {
    fail = reject;
    unsubscribe = modal.subscribeState(({ open }) => {
      if (opened !== open) walletLog(open ? "AppKit modal opened" : "AppKit modal closed");
      if (open) opened = true;
      else if (opened && !provider.session) reject(Error("Wallet connection cancelled."));
    });
    timer = window.setTimeout(
      () => reject(Error("Wallet connection timed out. Try again.")),
      120000,
    );
  });
  const show = (uri: string) => {
    walletLog("Pairing URI received, opening AppKit");
    void modal.open({ uri, view: "Connect" }).catch(fail);
  };
  provider.on("display_uri", show);
  try {
    const approval = provider
      .connect({
        namespaces: { stellar: { chains: [chain], methods: [method], events: [] } },
      })
      .then(async (session) => {
        if (!session) throw Error("Wallet connection declined.");
        if (cancelled && provider.session?.topic === session.topic) await provider.disconnect();
      });
    await Promise.race([approval, interruption]);
  } catch (error) {
    cancelled = true;
    throw error;
  } finally {
    window.clearTimeout(timer);
    unsubscribe();
    provider.off("display_uri", show);
    await modal.close();
    modal.resetWalletConnectUri();
  }
}

function account(provider: Kit["provider"]) {
  const session = provider.session;
  if (!session || session.expiry <= Date.now() / 1000) return;
  const ns = session.namespaces[chain] ?? session.namespaces["stellar"];
  if (!ns?.methods.includes(method)) return;
  return ns.accounts.find((id) => id.startsWith(chain + ":"))?.split(":")[2];
}

export async function connectOwner(active: () => boolean): Promise<Signer> {
  kit ??= initialize().catch((error) => {
    kit = undefined;
    throw error;
  });
  const client = await kit;
  const { provider } = client;
  if (!active()) throw Error("Wallet connection cancelled.");
  if (!provider.session) {
    pairing ??= traceWallet("WalletConnect pairing", () => pair(client)).finally(() => {
      pairing = undefined;
    });
    await pairing;
  } else {
    walletLog("Checking existing WalletConnect session");
  }
  const address = account(provider);
  const topic = provider.session?.topic;
  if (!address || !topic) {
    walletLog("Session expired or missing the required Stellar account or signing method");
    await disconnectOwner();
    throw Error("Select Stellar " + stellar.name + " in Varial and reconnect.");
  }
  walletLog("Stellar account and signing method verified");
  function check() {
    if (!active() || provider.session?.topic !== topic || account(provider) !== address)
      throw Error("Wallet account changed. Reconnect to continue.");
  }
  return {
    address,
    async sign(tx) {
      check();
      const result = await provider.request<{ signedXDR: string }>(
        { method, params: { xdr: tx.toXDR() } },
        chain,
      );
      check();
      if (!result?.signedXDR) throw Error("Wallet did not return a signed transaction.");
      return result.signedXDR;
    },
  };
}

export async function disconnectOwner() {
  if (!kit) return;
  const { provider } = await kit;
  if (provider.session) await provider.disconnect();
}
