import { useState } from "react";
import varial from "@stellar/varial-sdk";
import { stellar } from "../../../mobile/lib/stellar-config";
import type { StellarWallet, Prediction, Action, Signer } from "../../../mobile/lib/stellar";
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

async function connect(smart = false, expected?: string) {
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
  const address = access.address;
  const { network, StellarWallet, contractId } = await import("../../../mobile/lib/stellar");
  async function checkNetwork() {
    const selected = await walletReply(varial.getNetwork(), 10000);
    if (selected.error) throw Error(selected.error.message);
    if (selected.networkPassphrase !== network)
      throw Error("Switch Varial to Stellar " + stellar.name + ".");
  }
  await checkNetwork();
  if (expected && expected !== address)
    throw Error("Varial account changed. Disconnect and reconnect.");
  let signer: Signer = {
    address,
    async sign(tx) {
      await checkNetwork();
      const result = await varial.signTransaction(tx.toXDR(), {
        address,
        networkPassphrase: network,
      });
      if (result.error || result.signerAddress !== address)
        throw Error("Signature declined or account changed.");
      return result.signedTxXdr;
    },
  };
  if (smart) {
    const { accountSigner, provisionSmartAccount } =
      await import("../../../mobile/lib/stellar-smart");
    signer = accountSigner(await provisionSmartAccount(signer), signer);
  }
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

export function StellarPanel() {
  const [wallet, setWallet] = useState<StellarWallet>();
  const smart = wallet?.address.startsWith("C");
  const [funds, setFunds] = useState<bigint>();
  const [balance, setBalance] = useState<bigint>();
  const [amount, setAmount] = useState("");
  const [id, setId] = useState("1");
  const [prediction, setPrediction] = useState<Prediction>();
  const [outcome, setOutcome] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  async function run(action?: Action | "market" | "switch") {
    if (busy) return;
    setBusy(true);
    setNotice("");
    let current = wallet;
    try {
      if (action === "switch") {
        current = await connect(!smart, wallet?.source);
        setBalance(undefined);
        setFunds(undefined);
        setReceipt(null);
        setPrediction(undefined);
        setAmount("");
        setOutcome(0);
        action = undefined;
      }
      current ??= await connect();
      setWallet(current);
      if (action === "market") {
        setPrediction(await current.prediction(id));
      } else {
        if (action) {
          setReceipt(null);
          setReceipt(await current.submit(action, amount, id, outcome));
          setAmount("");
          setNotice("Transaction confirmed.");
        } else if (await current.pending()) {
          setReceipt(await current.confirm());
          setNotice("Transaction confirmed.");
        }
        setBalance(undefined);
        setFunds(undefined);
        setBalance(await current.balance());
        setFunds(await current.walletBalance());
      }
    } catch (error) {
      setNotice(
        error instanceof Error && error.message.length < 160
          ? error.message
          : "Check your account, balance and prediction status, then refresh.",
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
  return (
    <div className="stack">
      <p>
        Stellar {stellar.name} · {stellar.testnet ? "Test XLM only." : "Real XLM."} Varial pays
        fees. Each account has its own Callit balance and stakes.
      </p>
      {wallet && (
        <>
          <strong>
            {smart ? "Smart account" : "Varial wallet"}{" "}
            {funds !== undefined && decimal(String(funds), 7) + " XLM"}
          </strong>
          <small style={{ overflowWrap: "anywhere" }}>{wallet.address}</small>
          <h3>
            {balance === undefined
              ? "Balance unavailable"
              : decimal(String(balance), 7) + " XLM available in Callit"}
          </h3>
        </>
      )}
      <div className="chips">
        <button type="button" disabled={busy} onClick={() => void run()}>
          {busy
            ? wallet
              ? "Checking…"
              : "Waiting for Varial…"
            : pending
              ? "Check transaction"
              : wallet
                ? "Refresh balance"
                : "Connect Varial"}
        </button>
        {wallet && (
          <button
            className="secondary"
            disabled={busy || !!pending}
            onClick={() => void run("switch")}
          >
            {smart ? "Switch to Varial" : "Open smart account"}
          </button>
        )}
        {wallet && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              setWallet(undefined);
              setFunds(undefined);
              setBalance(undefined);
              setReceipt(null);
              setPending(null);
              setNotice("");
              setPrediction(undefined);
              setAmount("");
            }}
          >
            Disconnect
          </button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {(pending || receipt) && (
        <a href={stellar.explorer + (pending || receipt)} target="_blank" rel="noreferrer">
          View {pending ? "pending" : "confirmed"} transaction ↗
        </a>
      )}
      {smart && (
        <p style={{ overflowWrap: "anywhere" }}>
          Fund from Varial before depositing. Withdrawals go to the smart account. Return funds to{" "}
          {wallet?.source}.
        </p>
      )}
      <label>
        Amount in XLM
        <input
          inputMode="decimal"
          placeholder="0.0000000"
          disabled={disabled}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      <div className="chips">
        {smart && (
          <>
            <button disabled={disabled || !amount} onClick={() => void run("topup")}>
              Fund smart account
            </button>
            <button
              className="secondary"
              disabled={disabled || !amount}
              onClick={() => void run("return")}
            >
              Return to Varial
            </button>
          </>
        )}
        <button disabled={disabled || !amount} onClick={() => void run("deposit")}>
          Deposit XLM
        </button>
        <button
          className="secondary"
          disabled={disabled || !amount}
          onClick={() => void run("withdraw")}
        >
          Withdraw XLM
        </button>
      </div>
      {wallet && (
        <>
          <h3>On-chain predictions</h3>
          <label>
            Prediction ID
            <input
              inputMode="numeric"
              disabled={busy}
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setOutcome(0);
                setPrediction(undefined);
              }}
            />
          </label>
          <button className="secondary" disabled={disabled} onClick={() => void run("market")}>
            Load prediction
          </button>
          {prediction && (
            <>
              <p>
                {prediction.question} · {prediction.status}
                {prediction.status === "settled"
                  ? " · Winner " + (prediction.winning_outcome + 1)
                  : ""}
              </p>
              {prediction.status === "open" ? (
                <>
                  <label>
                    Outcome
                    <select
                      value={outcome}
                      disabled={busy}
                      onChange={(e) => setOutcome(Number(e.target.value))}
                    >
                      {Array.from({ length: prediction.outcome_count }, (_, i) => (
                        <option key={i} value={i}>
                          Outcome {i + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button disabled={disabled || !amount} onClick={() => void run("place_stake")}>
                    Stake {amount || "amount above"} XLM
                  </button>
                </>
              ) : (
                <button disabled={disabled} onClick={() => void run("claim")}>
                  Claim payout or refund
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
