import { useCallback, useEffect, useRef, useState } from "react";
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

async function openSmart(owner: Signer) {
  const { accountSigner, provisionSmartAccount } =
    await import("../../../mobile/lib/stellar-smart");
  return openWallet(accountSigner(await provisionSmartAccount(owner), owner));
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
  const [id, setId] = useState("1");
  const [prediction, setPrediction] = useState<Prediction>();
  const [outcome, setOutcome] = useState(0);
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
        const address = authorized ?? (await requestAddress());
        if (!mounted.current) return;
        const owner = await varialSigner(address, () => mounted.current);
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

  async function run(action?: Action | "market" | "switch") {
    if (busy) return;
    if (!wallet) return startConnection();
    setBusy(true);
    setNotice("");
    let current = wallet;
    try {
      if (action === "switch") {
        const address = await requestAddress();
        if (address !== wallet.source)
          throw Error("Varial account changed. Disconnect and reconnect.");
        const owner = await varialSigner(address, () => mounted.current);
        current = smart ? await openWallet(owner) : await openSmart(owner);
        setBalance(undefined);
        setFunds(undefined);
        setReceipt(null);
        setPrediction(undefined);
        setAmount("");
        setOutcome(0);
        action = undefined;
      }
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
        await refreshBalances(current);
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
      <div className="row">
        <h2>Stellar (XLM)</h2>
        <span className="stellar-network" data-network={stellar.name}>
          {stellar.testnet ? "Testnet" : "Mainnet"}
        </span>
      </div>
      {wallet && (
        <>
          <strong>
            {smart ? "Smart account" : "Varial wallet"}{" "}
            {funds !== undefined && decimal(String(funds), 7) + " XLM"}
          </strong>
          <small style={{ overflowWrap: "anywhere" }}>{wallet.address}</small>
          {smart && (
            <>
              <strong>
                Varial wallet{" "}
                {varialFunds === undefined
                  ? busy
                    ? "Loading…"
                    : "Balance unavailable"
                  : decimal(String(varialFunds), 7) + " XLM"}
              </strong>
              <small style={{ overflowWrap: "anywhere" }}>{wallet.source}</small>
            </>
          )}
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
              setVarialFunds(undefined);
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
          Fund from Varial before depositing. Withdrawals go to the smart account. You can return
          funds to your Varial wallet.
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
