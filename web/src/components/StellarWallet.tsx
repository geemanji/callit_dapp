import { useStellarWallet } from "@/hooks/useStellarWallet";
import { ArrowRight, Orbit, WalletCards } from "lucide-react";
import { WalletBalance } from "./WalletBalance";

import { stellar } from "../../../mobile/lib/stellar-config";

import { decimal } from "../../../mobile/lib/assets";

export function StellarPanel({ setupOwner }: { setupOwner?: string | undefined } = {}) {
  const {
    wallet,
    smart,
    funds,
    varialFunds,
    balance,
    amount,
    setAmount,
    busy,
    notice,
    pending,
    receipt,
    run,
    disabled,
    transfer,
    setTransfer,
    disconnect,
  } = useStellarWallet(setupOwner);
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
              <button className="secondary" disabled={busy} onClick={disconnect}>
                Disconnect
              </button>
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
