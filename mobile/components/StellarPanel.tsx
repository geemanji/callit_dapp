import { useState } from "react";
import { stellar } from "@/utils/stellar-config";
import { Alert, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import {
  deviceKey,
  devicePair,
  setupDeviceAccount,
} from "@/lib/device-account";
import { Keypair } from "@stellar/stellar-sdk/base";
import { smartSigner, provisionSmartAccount } from "@/utils/stellar-smart";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import {
  StellarWallet,
  xlmLedger,
  type XlmEntry,
  contractId,
  formatXlm,
  type Action,
} from "@/utils/stellar";

export async function deviceWallet(
  owner: string,
  smart = false,
  existingOnly = false,
) {
  const key = deviceKey(owner);
  const pair = await devicePair(owner);
  const address = smart
    ? existingOnly
      ? await provisionSmartAccount(
          {
            address: pair.publicKey(),
            sign: async () => {
              throw Error("Open Wallet to deploy.");
            },
          },
          pair,
          false,
        )
      : await setupDeviceAccount(owner, true)
    : pair.publicKey();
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
      ledger: xlmLedger(
        (id) => SecureStore.getItemAsync(pending + ".ledger." + id),
        (id, data) => SecureStore.setItemAsync(pending + ".ledger." + id, data),
      ),
      read: () => SecureStore.getItemAsync(pending),
      save: (hash) =>
        hash
          ? SecureStore.setItemAsync(pending, hash)
          : SecureStore.deleteItemAsync(pending),
    },
  );
}

export function StellarPanel({
  owner,
  autoSetup,
}: {
  owner: string;
  autoSetup: boolean;
}) {
  const [wallet, setWallet] = useState<StellarWallet>();
  const [amount, setAmount] = useState("");
  const [balance, setBalance] = useState<bigint>();
  const [funds, setFunds] = useState<bigint>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [rows, setRows] = useState<XlmEntry[]>([]);
  const [pending, setPending] = useState(false);
  const smart = wallet?.address.startsWith("C");
  async function run(action?: Action | "fund" | "switch" | "topup") {
    if (busy) return;
    setBusy(true);
    setNotice("");
    let current = wallet;
    try {
      if (action === "switch") {
        current = await deviceWallet(owner, !smart);
        setBalance(undefined);
        setAmount("");
        action = undefined;
      }
      if (!current && autoSetup && stellar.testnet) {
        try {
          await setupDeviceAccount(owner);
          current = await deviceWallet(owner, true);
        } catch {
          setNotice(
            "Smart account setup incomplete. Check device funding and retry.",
          );
        }
      }
      current ??= await deviceWallet(owner);
      if (current !== wallet) setRows([]);
      setWallet(current);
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
        await current.submit(action, amount);
        setAmount("");
        setNotice("Transaction confirmed.");
      } else if (await current.pending()) {
        await current.confirm();
        setNotice("Transaction confirmed.");
      }
      setBalance(undefined);
      setFunds(undefined);
      setBalance(await current.balance());
      setFunds(await current.walletBalance());
    } catch (error) {
      setNotice(
        error instanceof Error && error.message.length < 145
          ? error.message
          : "Check your funding and balance.",
      );
    } finally {
      try {
        const saved = await current?.pending();
        setPending(!!saved);
        setRows((await current?.history()) ?? []);
      } catch {
        setNotice("Cannot read this device’s transaction history.");
      }
      setBusy(false);
    }
  }
  const [details, showDetails] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [choice, setChoice] = useState<
    "deposit" | "withdraw" | "return" | "topup"
  >("deposit");
  const account = smart ? "Smart account" : "Device wallet";
  const moves = {
    deposit: ["Deposit XLM", account, "Callit"],
    withdraw: ["Withdraw XLM", "Callit", account],
    topup: ["Fund smart account", "Device wallet", "Smart account"],
    return: ["Return to device wallet", "Smart account", "Device wallet"],
  } as const;
  const available = smart
    ? (["deposit", "withdraw", "topup", "return"] as const)
    : (["deposit", "withdraw"] as const);
  const action =
    smart || choice === "deposit" || choice === "withdraw" ? choice : "deposit";
  const [label, from, to] = moves[action];
  const disabled = busy || pending || balance === undefined;
  function approve() {
    Alert.alert(
      label,
      amount +
        " XLM on " +
        stellar.name +
        "\n" +
        from +
        " → " +
        to +
        "\n" +
        (action === "return" ? wallet?.source : wallet?.address) +
        "\nNetwork fees apply.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Confirm", onPress: () => void run(action) },
      ],
    );
  }
  return (
    <View className="mt-inset gap-item rounded-card bg-card p-inset">
      <View className="flex-row items-center justify-between">
        <Text className="text-lg font-bold">Stellar · XLM</Text>
        <Text className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">
          {stellar.testnet ? "● Testnet" : "● Mainnet"}
        </Text>
      </View>
      {wallet && (
        <View className="gap-item rounded-card bg-secondary p-inset">
          <View className="flex-row items-center justify-between">
            <Text variant="caption">Available in Callit</Text>
            {!pending && (
              <Button
                variant="ghost"
                disabled={busy}
                onPress={() => void run()}
              >
                {busy ? "Checking…" : "Refresh"}
              </Button>
            )}
          </View>
          <Text className="text-2xl font-bold text-primary">
            {balance === undefined
              ? busy
                ? "Checking…"
                : "Unavailable"
              : formatXlm(balance)}
          </Text>
          <View className="flex-row flex-wrap items-center justify-between gap-item border-t border-border pt-3">
            <Text>{account}</Text>
            <Text className="font-semibold">
              {funds === undefined ? "—" : formatXlm(funds)}
            </Text>
          </View>
        </View>
      )}
      {(!wallet || pending) && (
        <Button disabled={busy} onPress={() => void run()}>
          {busy
            ? "Checking…"
            : pending
              ? "Check transaction"
              : "Open " + stellar.name + " wallet"}
        </Button>
      )}
      {notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}
      {wallet && (
        <View className="gap-item">
          <Text className="font-bold">XLM activity on this device</Text>
          {!rows.length && <Text>No confirmed transactions yet.</Text>}
          {rows.map((row) => (
            <View key={row.id}>
              <Text>
                {row.note} · {formatXlm(BigInt(row.amountCents))}
              </Text>
              <Text variant="caption">
                {new Date(row.createdAt).toLocaleString()}
              </Text>
            </View>
          ))}
        </View>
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
      {wallet && balance !== undefined && !pending && (
        <>
          <Button
            variant="tinted"
            disabled={busy}
            onPress={() => setChoosing(!choosing)}
          >
            {from + " → " + to + (choosing ? "  ▴" : "  ▾")}
          </Button>
          {choosing ? (
            <View className="rounded-card border border-border">
              {available.map((key) => (
                <Button
                  key={key}
                  variant="ghost"
                  onPress={() => {
                    setChoice(key);
                    setChoosing(false);
                    setAmount("");
                  }}
                >
                  {moves[key][0]}
                </Button>
              ))}
            </View>
          ) : (
            <>
              <Input
                placeholder="Amount in XLM"
                accessibilityLabel="Amount in XLM"
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={setAmount}
                editable={!disabled}
              />
              <Button disabled={disabled || !amount.trim()} onPress={approve}>
                {label}
              </Button>
            </>
          )}
        </>
      )}
      {wallet && (
        <>
          <Button variant="ghost" onPress={() => showDetails(!details)}>
            {details ? "Hide account details" : "Account details"}
          </Button>
          {details && (
            <>
              <Text variant="caption">{account}</Text>
              <Text selectable className="text-xs">
                {wallet.address}
              </Text>
              {smart && (
                <>
                  <Text variant="caption">Device wallet</Text>
                  <Text selectable className="text-xs">
                    {wallet.source}
                  </Text>
                </>
              )}
              {(smart || balance !== undefined) && (
                <Button
                  variant="tinted"
                  disabled={busy || pending}
                  onPress={() => {
                    const change = () => {
                      setChoosing(false);
                      setChoice("deposit");
                      showDetails(false);
                      void run("switch");
                    };
                    if (smart) change();
                    else
                      Alert.alert(
                        "Open smart account",
                        "Create or reopen your " +
                          stellar.name +
                          " smart account. Deployment uses XLM.",
                        [
                          { text: "Cancel", style: "cancel" },
                          { text: "Continue", onPress: change },
                        ],
                      );
                  }}
                >
                  {smart ? "Switch to device account" : "Open smart account"}
                </Button>
              )}
            </>
          )}
        </>
      )}
      <Text variant="caption">
        {stellar.testnet ? "Test funds only." : "Mainnet uses real XLM."} This
        wallet belongs to this device and cannot be recovered with your
        password.
      </Text>
    </View>
  );
}
