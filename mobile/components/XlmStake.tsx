import { useState } from "react";
import { Alert, View } from "react-native";
import { stellarStakeTerms } from "@/lib/api.gen";
import { stellar } from "@/lib/stellar-config";
import { deviceWallet } from "./StellarPanel";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Text } from "./ui/Text";

export function XlmStake({
  owner,
  pick,
}: {
  owner: string;
  pick?: { id: string; index: number; label: string };
}) {
  const [expanded, toggle] = useState(false);
  const [smart, setSmart] = useState(true);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function submit() {
    const id = pick?.id ?? value.trim();
    setBusy(true);
    setNotice("");
    try {
      const terms = await stellarStakeTerms({ id });
      if (terms.id !== id.toLowerCase()) throw Error("Unexpected market.");
      const wallet = await deviceWallet(owner, smart, true);
      await wallet.submit(
        pick ? "place_stake" : "claim",
        value,
        terms,
        pick?.index,
      );
      setNotice(
        pick
          ? "Stake confirmed. Save the market ID to claim: " + id
          : "Claim confirmed.",
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Check your wallet.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="gap-item">
      <Button variant="ghost" disabled={busy} onPress={() => toggle(!expanded)}>
        {pick ? "Stake XLM" : "Claim XLM"}
      </Button>
      {expanded && (
        <>
          <Button
            variant="tinted"
            disabled={busy}
            onPress={() => setSmart(!smart)}
          >
            {smart ? "Use device wallet instead" : "Use smart account instead"}
          </Button>
          {pick && <Text selectable>Market ID for claims: {pick.id}</Text>}
          <Input
            value={value}
            onChangeText={setValue}
            placeholder={pick ? "Amount in XLM" : "Market ID"}
            keyboardType={pick ? "decimal-pad" : "default"}
            editable={!busy}
          />
          <Button
            disabled={busy || !value}
            onPress={() =>
              Alert.alert(
                "Stellar " + stellar.name,
                (pick
                  ? "Stake " + value + " XLM on " + pick.label
                  : "Claim " + value) +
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
            {pick ? "Confirm XLM stake" : "Claim payout or refund"}
          </Button>
          {notice && <Text selectable>{notice}</Text>}
        </>
      )}
    </View>
  );
}
