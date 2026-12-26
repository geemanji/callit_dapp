import { useStellarSession, useStellarWallet } from "@/hooks/useStellarWallet";
import { ArrowRight, Orbit, WalletCards } from "lucide-react";
import { WalletBalance } from "./WalletBalance";

import { stellar } from "../../../mobile/lib/stellar-config";

import { decimal } from "../../../mobile/lib/assets";

export function StellarPanel({ setupOwner }: { setupOwner?: string | undefined } = {}) {
  const session = useStellarSession();
  return session ? <Panel state={session} /> : <Standalone setupOwner={setupOwner} />;
}
function Standalone({ setupOwner }: { setupOwner?: string | undefined }) {
  return <Panel state={useStellarWallet(setupOwner)} />;
}
function Panel({ state }: { state: ReturnType<typeof useStellarWallet> }) {
  const {
    wallet,
    external,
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
  } = state;
  const account = "Smart account";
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
            {busy ? "Waiting for Varial…" : pending ? "Check transaction" : "Connect Varial"}
          </button>
        </div>
      ) : (
        <div className="xlm-layout">
          <WalletBalance
            label="Smart account balance"
            value={display(funds)}
            busy={busy}
            refresh={pending ? undefined : () => void run()}
          >
            <div className="xlm-breakdown">
              <div className="row">
                <span>In Callit</span>
                <b>{display(balance)}</b>
              </div>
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
                  <option value="topup">Fund smart account</option>
                  <option value="return">Return to Varial</option>
                </select>
              </label>
              <small className="xlm-path">
                {from} <ArrowRight size={15} aria-label="to" /> {to}
              </small>
              {external && <small>Varial balance · {display(varialFunds)}</small>}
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
            {external && (
              <label>
                Varial wallet
                <input readOnly value={wallet.source} onFocus={(e) => e.target.select()} />
              </label>
            )}
            <div className="chips">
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
