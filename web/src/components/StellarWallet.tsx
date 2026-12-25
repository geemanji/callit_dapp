import { ArrowRight, Orbit, WalletCards } from "lucide-react";
import { WalletBalance } from "./WalletBalance";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  connectOwner,
  disconnectOwner,
  openWallet,
  openSmart,
} from "@/integrations/stellar/wallet";
import { stellar } from "../../../mobile/lib/stellar-config";
import type { StellarWallet, Action } from "../../../mobile/lib/stellar";
import { decimal } from "../../../mobile/lib/assets";

export function StellarPanel({ setupOwner }: { setupOwner?: string | undefined } = {}) {
  const mounted = useRef(false);
  const connecting = useRef(false);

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

  const startConnection = useCallback(async () => {
    if (connecting.current) return;

    connecting.current = true;
    setBusy(true);
    setNotice("");
    try {
      const owner = await connectOwner(() => mounted.current);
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
  }, [refreshBalances]);

  useEffect(() => {
    mounted.current = true;
    try {
      if (setupOwner && sessionStorage.getItem("callit.varial.pending") === setupOwner) {
        sessionStorage.removeItem("callit.varial.pending");
        localStorage.setItem("callit.varial.welcome." + setupOwner, "shown");
        setNotice("Connect Varial to create or reopen your smart account.");
      }
    } catch {
      /* Storage may be disabled. Manual connection is still available. */
    }
    return () => {
      mounted.current = false;
    };
  }, [setupOwner]);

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
          <WalletBalance
            label="Available in Callit"
            value={display(balance)}
            busy={busy}
            refresh={pending ? undefined : () => void run()}
          >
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
          </WalletBalance>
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
                  void disconnectOwner().catch(() => setNotice("Check connected apps in Varial."));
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
