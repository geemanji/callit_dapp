import { useCallback, useEffect, useRef, useState } from "react";
import {
  connectOwner,
  disconnectOwner,
  openWallet,
  openSmart,
} from "@/integrations/stellar/wallet";
import type { StellarWallet, Action } from "../../../mobile/lib/stellar";
export function useStellarWallet(setupOwner?: string) {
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
  };
}
