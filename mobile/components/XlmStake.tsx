import { poolQuote } from "@/utils/pool";
import { useEffect, useState } from "react";
import { Alert, View } from "react-native";
import { stellarStakeTerms } from "@/lib/api.gen";
import { stellar } from "@/utils/stellar-config";
import { deviceWallet } from "./StellarPanel";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Text } from "./ui/Text";

export function XlmStake({
  owner,
  pick,
}: {
  owner: string;
  pick: { count: number; id: string; index: number; label: string };
}) {
  const [expanded, toggle] = useState(false);
  const [smart, setSmart] = useState(true);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [quote, setQuote] = useState("");
  const { id, count, index } = pick;
  useEffect(() => {
    if (!expanded) return;
    let active = true;
    async function refresh() {
      try {
        const { readXlmPool } = await import("@/utils/stellar");
        const { total, amounts } = await readXlmPool(id, count);
        const { share, multiplier } = poolQuote(total, amounts[index]);
        if (active)
          setQuote(
            share +
              "% of XLM pool" +
              (multiplier ? " · Est. " + multiplier : ""),
          );
      } catch {
        if (active) setQuote("XLM pool unavailable");
      }
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [expanded, id, count, index]);
  async function submit() {
    setBusy(true);
    setNotice("");
    try {
      const terms = await stellarStakeTerms({ id });
      if (terms.id !== id.toLowerCase()) throw Error("Unexpected market.");
      const wallet = await deviceWallet(owner, smart, true);
      await wallet.submit("place_stake", value, terms, pick.index);
      setNotice("Stake confirmed.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Check your wallet.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="gap-item">
      <Button variant="ghost" disabled={busy} onPress={() => toggle(!expanded)}>
        Stake XLM
      </Button>
      {expanded && (
        <>
          <Text variant="caption">
            {quote} · 5% platform fee on settled XLM pools with winners
          </Text>
          <Button
            variant="tinted"
            disabled={busy}
            onPress={() => setSmart(!smart)}
          >
            {smart ? "Use device wallet instead" : "Use smart account instead"}
          </Button>
          <Input
            value={value}
            onChangeText={setValue}
            placeholder="Amount in XLM"
            keyboardType="decimal-pad"
            editable={!busy}
          />
          <Button
            disabled={busy || !value}
            onPress={() =>
              Alert.alert(
                "Stellar " + stellar.name,
                "Stake " +
                  value +
                  " XLM on " +
                  pick.label +
                  " using your " +
                  (smart ? "smart account" : "device wallet") +
                  "? Network fees apply.",
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Confirm", onPress: () => void submit() },
                ],
              )
            }
          >
            Confirm XLM stake
          </Button>
          {notice && <Text selectable>{notice}</Text>}
        </>
      )}
    </View>
  );
}
