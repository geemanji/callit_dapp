import { createContext, useContext, useCallback, useEffect, useRef, useState } from "react";
import {
  connectOwner,
  connectStakeWallet,
  disconnectOwner,
  openWallet,
  openSmart,
} from "@/integrations/stellar/wallet";
import type { StellarWallet, Action } from "../../../mobile/lib/stellar";
import { traceWallet, walletLog } from "@/integrations/stellar/diagnostics";
export function useStellarWallet(setupOwner?: string) {
  const mounted = useRef(false);
  const connecting = useRef(false);

  const [wallet, setWallet] = useState<StellarWallet>();
  const legacyPending = useRef<StellarWallet | null>(null);
  const [funds, setFunds] = useState<bigint>();
  const [varialFunds, setVarialFunds] = useState<bigint>();
  const [balance, setBalance] = useState<bigint>();
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [transfer, setTransfer] = useState<"deposit" | "withdraw" | "topup" | "return">("deposit");
  const external = transfer === "topup" || transfer === "return";
  useEffect(() => {
    setVarialFunds(undefined);
    if (!wallet || !external || pending || busy) return;
    let active = true;
    void wallet
      .walletBalance(wallet.source)
      .then((value) => {
        if (active) setVarialFunds(value);
      })
      .catch(() => {
        if (active) setNotice("Varial balance unavailable. Refresh to try again.");
      });
    return () => {
      active = false;
    };
  }, [wallet, external, pending, busy]);

  const refreshBalances = useCallback(async (current: StellarWallet) => {
    setBalance(undefined);
    setFunds(undefined);
    const [callit, active] = await Promise.allSettled([current.balance(), current.walletBalance()]);
    if (callit.status === "fulfilled") setBalance(callit.value);
    if (active.status === "fulfilled") setFunds(active.value);
    if ([callit, active].some((result) => result.status === "rejected"))
      throw Error("Some balances are unavailable. Refresh to try again.");
  }, []);

  const startConnection = useCallback(async () => {
    if (connecting.current) return;
    walletLog("Connect requested");

    connecting.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (legacyPending.current) {
        const previous = legacyPending.current;
        try {
          await previous.confirm();
        } finally {
          const hash = await previous.pending();
          setPending(hash);
          if (!hash) legacyPending.current = null;
        }
        if (legacyPending.current) return;
      }
      const owner = await connectOwner(() => mounted.current);
      if (!mounted.current) return;
      const base = await openWallet(owner);
      const previous = await base.pending();
      if (previous) {
        walletLog("Smart account setup paused for a pending Varial transaction");
        legacyPending.current = base;
        setPending(previous);
        setNotice("Check the pending Varial transaction before setting up your smart account.");
        return;
      }
      setNotice("Opening smart account. Approve deployment in Varial if requested.");
      const current = await openSmart(owner);
      if (!mounted.current) return;
      setWallet(current);
      setNotice("Smart account ready.");
      const saved = await current.pending();
      setPending(saved);
      if (saved) {
        walletLog("Smart account has a pending transaction");
        setNotice("Check your pending transaction before continuing.");
        return;
      }
      try {
        await traceWallet("Initial smart account balances", () => refreshBalances(current));
      } catch {
        setNotice("Wallet connected. Refresh to check your balances.");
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

  async function run(action?: Exclude<Action, "place_stake">) {
    if (busy) return;
    if (!wallet) return startConnection();
    setBusy(true);
    setNotice("");
    const current = wallet;
    try {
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
  async function forStake() {
    if (wallet) return wallet;
    const current = await connectStakeWallet(() => mounted.current);
    if (!mounted.current) throw Error("Player session changed.");
    setWallet(current);
    return current;
  }
  const disabled = busy || !wallet || !!pending || balance === undefined;
  function disconnect() {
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
  }
  return {
    wallet,
    forStake,
    refreshBalances,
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
  };
}

export const StellarContext = createContext<ReturnType<typeof useStellarWallet> | null>(null);
export const useStellarSession = () => useContext(StellarContext);
