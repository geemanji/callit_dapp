import { ArrowRight, Orbit, RefreshCw, WalletCards } from "lucide-react";
import "./stellar-wallet.css";
import { useCallback, useEffect, useRef, useState } from "react";
import varial from "@stellar/varial-sdk";
import { stellar } from "../../../mobile/lib/stellar-config";
import type { StellarWallet, Action, Signer } from "../../../mobile/lib/stellar";
import { decimal } from "../../../mobile/lib/assets";

async function walletReply<T>(request: Promise<T>, timeout: number) {
  let timer: number | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(
          () =>
            reject(
              Error(
                "Varial did not respond. Unlock the extension, check for a pending request and retry.",
              ),
            ),
          timeout,
        );
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}

function mobileBrowser() {
  return (
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

async function connectOwner(active: () => boolean, authorized?: string) {
  if (mobileBrowser()) return (await import("@/player/mobile-varial")).mobileSigner(active);
  return varialSigner(authorized ?? (await requestAddress()), active);
}

async function requestAddress() {
  // Send the extension request during the click, before loading Stellar or contacting RPC.
  const request = varial.requestAccess();
  const detection = varial.isConnected().then(({ isConnected }) => {
    if (!isConnected)
      throw Error(
        "Varial was not detected. Install or enable it for this site, then reload the page.",
      );
    return request;
  });
  const access = await walletReply(Promise.race([request, detection]), 60000);
  if (access.error || !access.address)
    throw Error(access.error?.message || "Varial access was declined. Connect again to retry.");
  return access.address;
}

async function varialSigner(address: string, active: () => boolean): Promise<Signer> {
  const { network } = await import("../../../mobile/lib/stellar");
  async function checkNetwork() {
    const selected = await walletReply(varial.getNetwork(), 10000);
    if (selected.error) throw Error(selected.error.message);
    if (selected.networkPassphrase !== network)
      throw Error("Switch Varial to Stellar " + stellar.name + ".");
  }
  await checkNetwork();
  return {
    address,
    async sign(tx) {
      await checkNetwork();
      const selected = await walletReply(varial.getAddress(), 10000);
      if (!active() || selected.error || selected.address !== address)
        throw Error("Varial account changed. Disconnect and reconnect.");
      const result = await varial.signTransaction(tx.toXDR(), {
        address,
        networkPassphrase: network,
      });
      if (result.error || result.signerAddress !== address)
        throw Error("Signature declined or account changed.");
      return result.signedTxXdr;
    },
  };
}

async function openWallet(signer: Signer) {
  const { StellarWallet, contractId } = await import("../../../mobile/lib/stellar");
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

async function openSmart(owner: Signer, deploy = true) {
  const { accountSigner, provisionSmartAccount } =
    await import("../../../mobile/lib/stellar-smart");
  return openWallet(accountSigner(await provisionSmartAccount(owner, undefined, deploy), owner));
}

export async function connectStakeWallet(smart: boolean) {
  const owner = await connectOwner(() => true);
  return smart ? openSmart(owner, false) : openWallet(owner);
}

export function StellarPanel({ setupOwner }: { setupOwner?: string | undefined } = {}) {
  const mounted = useRef(false);
  const connecting = useRef(false);
  const manualConnection = useRef(false);
  const [wallet, setWallet] = useState<StellarWallet>();
  const smart = wallet?.address.startsWith("C");
  const [funds, setFunds] = useState<bigint>();
  const [varialFunds, setVarialFunds] = useState<bigint>();
  const [balance, setBalance] = useState<bigint>();
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  const refreshBalances = useCallback(async (current: StellarWallet) => {
    setBalance(undefined);
    setFunds(undefined);
    setVarialFunds(undefined);
    const [callit, active, owner] = await Promise.allSettled([
      current.balance(),
      current.walletBalance(),
      current.source !== current.address ? current.walletBalance(current.source) : undefined,
    ]);
    if (callit.status === "fulfilled") setBalance(callit.value);
    if (active.status === "fulfilled") setFunds(active.value);
    if (owner.status === "fulfilled") setVarialFunds(owner.value);
    if ([callit, active, owner].some((result) => result.status === "rejected"))
      throw Error("Some balances are unavailable. Refresh to try again.");
  }, []);

  const startConnection = useCallback(
    async (authorized?: string) => {
      if (connecting.current) return;
      if (!authorized) manualConnection.current = true;
      connecting.current = true;
      setBusy(true);
      setNotice("");
      try {
        const owner = await connectOwner(() => mounted.current, authorized);
        if (!mounted.current) return;
        const base = await openWallet(owner);
        setWallet(base);
        const previous = await base.pending();
        if (previous) {
          setPending(previous);
          setNotice("Check the pending Varial transaction before setting up your smart account.");
          return;
        }
        let current = base;
        let setupError = "";
        try {
          setNotice("Opening smart account. Approve deployment in Varial if requested.");
          current = await openSmart(owner);
          setWallet(current);
          setNotice("Smart account ready.");
        } catch (error) {
          setupError =
            error instanceof Error && error.message.length < 120
              ? "Smart account setup incomplete. " + error.message
              : "Fund your Varial wallet and retry smart account setup.";
          setNotice(setupError);
        }
        const saved = await current.pending();
        setPending(saved);
        if (saved) {
          setNotice("Check your pending transaction before continuing.");
          return;
        }
        try {
          await refreshBalances(current);
        } catch {
          setNotice(setupError || "Wallet connected. Refresh to check your balances.");
        }
      } catch (error) {
        setNotice(
          error instanceof Error && error.message.length < 160
            ? error.message
            : "Reconnect Varial to retry.",
        );
      } finally {
        connecting.current = false;
        setBusy(false);
      }
    },
    [refreshBalances],
  );

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    async function welcome() {
      if (!setupOwner || cancelled) return;
      try {
        if (sessionStorage.getItem("callit.varial.pending") !== setupOwner) return;
        sessionStorage.removeItem("callit.varial.pending");
        localStorage.setItem("callit.varial.welcome." + setupOwner, "shown");
        if (mobileBrowser()) {
          setNotice("Connect Varial to finish setup.");
          return;
        }
        const access = await walletReply(varial.getAddress(), 5000);
        if (cancelled || manualConnection.current) return;
        if (!access.error && access.address) await startConnection(access.address);
        else setNotice("Connect Varial to create or reopen your smart account.");
      } catch {
        if (!cancelled && !manualConnection.current) setNotice("Connect Varial to finish setup.");
      }
    }
    queueMicrotask(() => void welcome());
    return () => {
      cancelled = true;
      mounted.current = false;
    };
  }, [setupOwner, startConnection]);

  async function run(action?: Action | "switch") {
    if (busy) return;
    if (!wallet) return startConnection();
    setBusy(true);
    setNotice("");
    let current = wallet;
    try {
      if (action === "switch") {
        const owner = await connectOwner(() => mounted.current);
        if (owner.address !== wallet.source)
          throw Error("Varial account changed. Disconnect and reconnect.");

        current = smart ? await openWallet(owner) : await openSmart(owner);
        setBalance(undefined);
        setFunds(undefined);
        setReceipt(null);
        setAmount("");
        action = undefined;
      }
      setWallet(current);
      if (action) {
        setReceipt(null);
        setReceipt(await current.submit(action, amount));
        setAmount("");
        setNotice("Transaction confirmed.");
      } else if (await current.pending()) {
        setReceipt(await current.confirm());
        setNotice("Transaction confirmed.");
      }
      await refreshBalances(current);
    } catch (error) {
      setNotice(
        error instanceof Error && error.message.length < 160
          ? error.message
          : "Check your account and balance, then refresh.",
      );
    } finally {
      try {
        setPending((await current?.pending()) ?? null);
      } catch {
        setNotice("Enable browser storage to track confirmations.");
      }
      setBusy(false);
    }
  }
  const disabled = busy || !wallet || !!pending || balance === undefined;
  const [transfer, setTransfer] = useState<"deposit" | "withdraw" | "topup" | "return">("deposit");
  const account = smart ? "Smart account" : "Varial wallet";
  const options = {
    deposit: ["Deposit XLM", account, "Callit"],
    withdraw: ["Withdraw XLM", "Callit", account],
    topup: ["Fund smart account", "Varial wallet", "Smart account"],
    return: ["Return to Varial", "Smart account", "Varial wallet"],
  } as const;
  const [label, from, to] = options[transfer];
  function display(value?: bigint) {
    return value === undefined
      ? busy
        ? "Checking…"
        : "Unavailable"
      : decimal(String(value), 7).replace(/\.?0+$/, "") + " XLM";
  }
  return (
    <section className="stack xlm-panel" aria-label="Stellar wallet">
      <div className="row">
        <h2 className="xlm-title">
          <Orbit aria-hidden size={24} /> Stellar <small>XLM</small>
        </h2>
        <span className="stellar-network" data-network={stellar.name}>
          {stellar.testnet ? "Testnet" : "Mainnet"}
        </span>
      </div>
      {!wallet ? (
        <div className="xlm-card xlm-connect">
          <WalletCards aria-hidden size={36} />
          <button type="button" disabled={busy} onClick={() => void run()}>
            {busy ? "Waiting for Varial…" : "Connect Varial"}
          </button>
        </div>
      ) : (
        <div className="xlm-layout">
          <div className="xlm-card">
            <div className="row">
              <span>Available in Callit</span>
              {!pending && (
                <button
                  type="button"
                  className="xlm-refresh"
                  aria-label="Refresh balance"
                  title="Refresh balance"
                  disabled={busy}
                  onClick={() => void run()}
                >
                  <RefreshCw size={17} aria-hidden />
                </button>
              )}
            </div>
            <strong className="xlm-value">{display(balance)}</strong>
            <div className="xlm-breakdown">
              <div className="row">
                <span>{account}</span>
                <b>{display(funds)}</b>
              </div>
              {smart && (
                <div className="row">
                  <span>Varial wallet</span>
                  <b>{display(varialFunds)}</b>
                </div>
              )}
            </div>
          </div>
          {pending ? (
            <div className="stack">
              <p>Transaction pending</p>
              <button disabled={busy} onClick={() => void run()}>
                {busy ? "Checking…" : "Check transaction"}
              </button>
            </div>
          ) : (
            <div className="xlm-transfer">
              <label>
                Transfer
                <select
                  disabled={busy}
                  value={transfer}
                  onChange={(e) => {
                    setTransfer(e.target.value as typeof transfer);
                    setAmount("");
                  }}
                >
                  <option value="deposit">Deposit XLM</option>
                  <option value="withdraw">Withdraw XLM</option>
                  {smart && (
                    <>
                      <option value="topup">Fund smart account</option>
                      <option value="return">Return to Varial</option>
                    </>
                  )}
                </select>
              </label>
              <small className="xlm-path">
                {from} <ArrowRight size={15} aria-label="to" /> {to}
              </small>
              <label>
                Amount in XLM
                <input
                  inputMode="decimal"
                  placeholder="0.00"
                  disabled={disabled}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
              <button disabled={disabled || !amount.trim()} onClick={() => void run(transfer)}>
                {label}
              </button>
            </div>
          )}
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {(pending || receipt) && (
        <a href={stellar.explorer + (pending || receipt)} target="_blank" rel="noreferrer">
          View {pending ? "pending" : "confirmed"} transaction ↗
        </a>
      )}
      {wallet && (
        <details className="xlm-details" key={wallet.address}>
          <summary>Account details</summary>
          <div className="stack">
            <label>
              {account}
              <input readOnly value={wallet.address} onFocus={(e) => e.target.select()} />
            </label>
            {smart && (
              <label>
                Varial wallet
                <input readOnly value={wallet.source} onFocus={(e) => e.target.select()} />
              </label>
            )}
            <div className="chips">
              <button
                className="secondary"
                disabled={busy || !!pending}
                onClick={() => {
                  setTransfer("deposit");
                  void run("switch");
                }}
              >
                {smart ? "Switch to Varial" : "Open smart account"}
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  if (mobileBrowser())
                    void import("@/player/mobile-varial")
                      .then((m) => m.disconnectMobile())
                      .catch(() => setNotice("Check connected apps in Varial."));
                  setWallet(undefined);
                  setFunds(undefined);
                  setVarialFunds(undefined);
                  setBalance(undefined);
                  setReceipt(null);
                  setPending(null);
                  setNotice("");
                  setAmount("");
                  setTransfer("deposit");
                }}
              >
                Disconnect
              </button>
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
