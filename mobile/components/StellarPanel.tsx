import { useState } from "react";
import { stellar } from "@/lib/stellar-config";
import { Alert, Linking, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { getRandomBytesAsync } from "expo-crypto";
import { Keypair } from "@stellar/stellar-sdk/base";
import { provisionSmartAccount, smartSigner } from "@/lib/stellar-smart";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import {
  StellarWallet,
  contractId,
  formatXlm,
  type Action,
  type Prediction,
} from "@/lib/stellar";

async function deviceWallet(owner: string, smart = false) {
  const key = "callit." + stellar.name + "." + owner;
  const existing = await SecureStore.getItemAsync(key);
  const pair = existing
    ? Keypair.fromSecret(existing)
    : Keypair.fromRawEd25519Seed(await getRandomBytesAsync(32));
  if (!existing)
    await SecureStore.setItemAsync(key, pair.secret(), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  let address = pair.publicKey();
  if (smart) {
    address = await provisionSmartAccount(
      {
        address,
        async sign(tx) {
          tx.sign(pair);
          return tx.toXDR();
        },
      },
      pair,
    );
  }
  const pending =
    (stellar.testnet ? "pending." : "pending.mainnet.") +
    contractId +
    "." +
    address;
  return new StellarWallet(
    smart
      ? smartSigner(address, pair)
      : {
          address,
          async sign(tx) {
            const secret = await SecureStore.getItemAsync(key);
            if (!secret)
              throw Error("This device no longer has the signing key.");
            tx.sign(Keypair.fromSecret(secret));
            return tx.toXDR();
          },
        },
    {
      read: () => SecureStore.getItemAsync(pending),
      save: (hash) =>
        hash
          ? SecureStore.setItemAsync(pending, hash)
          : SecureStore.deleteItemAsync(pending),
    },
  );
}

export function StellarPanel({ owner }: { owner: string }) {
  const [wallet, setWallet] = useState<StellarWallet>();
  const [amount, setAmount] = useState("");
  const [balance, setBalance] = useState<bigint>();
  const [funds, setFunds] = useState<bigint>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [hash, setHash] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [id, setId] = useState("1");
  const [prediction, setPrediction] = useState<Prediction>();
  const [outcome, setOutcome] = useState(0);
  const smart = wallet?.address.startsWith("C");
  async function run(action?: Action | "load" | "fund" | "switch" | "topup") {
    if (busy) return;
    setBusy(true);
    setNotice("");
    let current = wallet;
    try {
      if (action === "switch") {
        current = await deviceWallet(owner, !smart);
        setBalance(undefined);
        setHash(null);
        setPrediction(undefined);
        setAmount("");
        action = undefined;
      }
      current ??= await deviceWallet(owner);
      setWallet(current);
      if (action === "load") {
        setPrediction(await current.prediction(id));
      } else {
        if (action === "fund") {
          if (!stellar.testnet) throw Error("Friendbot requires testnet.");
          const result = await fetch(
            "https://friendbot.stellar.org/?addr=" + current.address,
          );
          if (!result.ok)
            throw Error(
              "Friendbot unavailable or account already funded. Refresh your balance.",
            );
          setNotice("Test XLM requested. Refresh in a few seconds.");
          return;
        }
        if (action) {
          setHash(null);
          setHash(await current.submit(action, amount, id, outcome));
          setAmount("");
          setNotice("Transaction confirmed.");
        } else if (await current.pending()) {
          setHash(await current.confirm());
          setNotice("Transaction confirmed.");
        }
        setBalance(undefined);
        setFunds(undefined);
        setBalance(await current.balance());
        setFunds(await current.walletBalance());
      }
    } catch (error) {
      setNotice(
        error instanceof Error && error.message.length < 145
          ? error.message
          : "Check your funding, balance and prediction status.",
      );
    } finally {
      try {
        const saved = await current?.pending();
        setPending(!!saved);
        if (saved) setHash(saved);
      } catch {
        setNotice("Cannot read this device’s transaction history.");
      }
      setBusy(false);
    }
  }
  function approve(action: Action) {
    const description =
      action === "place_stake"
        ? "Stake " +
          amount +
          " XLM on prediction " +
          id +
          ", outcome " +
          (outcome + 1)
        : action === "claim"
          ? "Claim prediction " + id
          : (action === "deposit" ? "Deposit " : "Withdraw ") + amount + " XLM";
    Alert.alert(
      "Stellar " + stellar.name,
      description + " using " + wallet?.address + "? Network fees apply.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Confirm", onPress: () => void run(action) },
      ],
    );
  }
  const disabled = busy || pending || balance === undefined;
  return (
    <View className="mt-inset gap-item rounded-card bg-card p-inset">
      <Text className="font-bold">Stellar {stellar.name} · XLM</Text>
      <Text className="text-sm text-muted-foreground">
        {stellar.testnet ? "Test funds only." : "Mainnet uses real XLM."} This
        wallet belongs to this device and cannot be recovered with your
        password.
      </Text>
      {wallet && (
        <Text selectable className="text-xs">
          {wallet.address}
        </Text>
      )}
      {balance !== undefined && funds !== undefined && (
        <Text>
          {smart ? "Smart account" : "Device wallet"} {formatXlm(funds)}
        </Text>
      )}
      {balance !== undefined && (
        <Text className="font-bold text-primary">
          {formatXlm(balance)} available in Callit
        </Text>
      )}
      <Button disabled={busy} onPress={() => void run()}>
        {busy
          ? "Checking…"
          : pending
            ? "Check transaction"
            : wallet
              ? "Refresh XLM"
              : "Open " + stellar.name + " wallet"}
      </Button>
      {notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}
      {hash && (
        <Button
          variant="ghost"
          onPress={() => void Linking.openURL(stellar.explorer + hash)}
        >
          View transaction
        </Button>
      )}
      {stellar.testnet &&
        wallet &&
        !smart &&
        balance === undefined &&
        !pending && (
          <Button
            variant="tinted"
            disabled={busy}
            onPress={() => void run("fund")}
          >
            Request test XLM from Friendbot
          </Button>
        )}
      {wallet && (smart || balance !== undefined) && (
        <Button
          variant="ghost"
          disabled={busy || pending}
          onPress={() => {
            if (smart) void run("switch");
            else
              Alert.alert(
                "Open smart account",
                "Create or reopen a separate " +
                  stellar.name +
                  " account controlled by this device signer. Deployment uses XLM.",
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Continue", onPress: () => void run("switch") },
                ],
              );
          }}
        >
          {smart ? "Switch to device account" : "Open smart account"}
        </Button>
      )}
      {wallet && balance !== undefined && (
        <>
          <Input
            placeholder="Amount in XLM"
            accessibilityLabel="Amount in XLM"
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
            editable={!disabled}
          />
          {smart && (
            <>
              <Text className="text-sm">
                Fund the smart account from your device account before
                depositing. Withdrawals return to the smart account.
              </Text>
              <Button
                disabled={disabled || !amount}
                variant="tinted"
                onPress={() =>
                  Alert.alert(
                    "Fund smart account",
                    "Send " +
                      amount +
                      " XLM on " +
                      stellar.name +
                      " from this device account to " +
                      wallet.address +
                      "?",
                    [
                      { text: "Cancel", style: "cancel" },
                      { text: "Confirm", onPress: () => void run("topup") },
                    ],
                  )
                }
              >
                Fund smart account
              </Button>
              <Button
                disabled={disabled || !amount}
                variant="tinted"
                onPress={() =>
                  Alert.alert(
                    "Return to device wallet",
                    "Send " +
                      amount +
                      " XLM on " +
                      stellar.name +
                      " to " +
                      wallet.source +
                      "?",
                    [
                      { text: "Cancel", style: "cancel" },
                      { text: "Confirm", onPress: () => void run("return") },
                    ],
                  )
                }
              >
                Return to device wallet
              </Button>
            </>
          )}
          <View className="flex-row gap-item">
            <Button
              className="flex-1"
              disabled={disabled || !amount}
              onPress={() => approve("deposit")}
            >
              Deposit XLM
            </Button>
            <Button
              className="flex-1"
              variant="tinted"
              disabled={disabled || !amount}
              onPress={() => approve("withdraw")}
            >
              Withdraw XLM
            </Button>
          </View>
          <Text>On-chain prediction ID</Text>
          <Input
            value={id}
            accessibilityLabel="Prediction ID"
            keyboardType="number-pad"
            editable={!disabled}
            onChangeText={(value) => {
              setId(value);
              setPrediction(undefined);
              setOutcome(0);
            }}
          />
          <Button
            variant="tinted"
            disabled={disabled}
            onPress={() => void run("load")}
          >
            Load prediction
          </Button>
          {prediction && (
            <>
              <Text>
                {prediction.question} · {prediction.status}
                {prediction.status === "settled"
                  ? " · Winner " + (prediction.winning_outcome + 1)
                  : ""}
              </Text>
              {prediction.status === "open" ? (
                <>
                  {Array.from({ length: prediction.outcome_count }, (_, i) => (
                    <Button
                      key={i}
                      variant={outcome === i ? "default" : "tinted"}
                      disabled={disabled}
                      onPress={() => setOutcome(i)}
                    >
                      {"Outcome " + (i + 1)}
                    </Button>
                  ))}
                  <Button
                    disabled={disabled || !amount}
                    onPress={() => approve("place_stake")}
                  >
                    Stake amount above
                  </Button>
                </>
              ) : (
                <Button disabled={disabled} onPress={() => approve("claim")}>
                  Claim payout or refund
                </Button>
              )}
            </>
          )}
        </>
      )}
    </View>
  );
}
