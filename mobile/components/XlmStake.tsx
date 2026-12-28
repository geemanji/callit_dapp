import { poolQuote } from "@/utils/pool";
import { formatXlm } from "@/utils/stellar";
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
  pick: {
    count: number;
    id: string;
    index: number;
    label: string;
    question: string;
    labels: string[];
  };
}) {
  const [expanded, toggle] = useState(false);
  const [smart, setSmart] = useState(true);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [quote, setQuote] = useState("");
  const { id, count, index } = pick;
  const [position, setPosition] = useState<{
    amount: bigint;
    outcome_index: number;
  } | null>();
  useEffect(() => {
    setPosition(undefined);
    if (!expanded) return;
    let active = true;
    void deviceWallet(owner, smart, true)
      .then((wallet) => wallet.position(id))
      .then((value) => {
        if (active) setPosition(value);
      })
      .catch(() => {
        if (active) setNotice("Could not check your current pick.");
      });
    return () => {
      active = false;
    };
  }, [owner, smart, expanded, id]);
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
  async function submit(change = false) {
    setBusy(true);
    setNotice("");
    try {
      const terms = await stellarStakeTerms({ id });
      if (terms.id !== id.toLowerCase()) throw Error("Unexpected market.");
      const wallet = await deviceWallet(owner, smart, true);
      await wallet.submit(
        change ? "change_pick" : "place_stake",
        change ? "" : value,
        { ...terms, activityLabel: pick.question + " · " + pick.label },
        pick.index,
      );
      setNotice(change ? "Pick changed." : "Stake confirmed.");
      setPosition(await wallet.position(id).catch(() => undefined));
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
          {position && (
            <Text>
              Your stake · {formatXlm(position.amount)} on{" "}
              {pick.labels[position.outcome_index]}
            </Text>
          )}
          {!position && (
            <>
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
            </>
          )}
          {position !== null && (
            <Button
              variant="ghost"
              disabled={busy || position?.outcome_index === index}
              onPress={() =>
                Alert.alert(
                  "Change existing pick",
                  "Move your existing stake to " +
                    pick.label +
                    "? Network fees apply.",
                  [
                    { text: "Cancel", style: "cancel" },
                    { text: "Sign change", onPress: () => void submit(true) },
                  ],
                )
              }
            >
              Change existing pick
            </Button>
          )}
          {notice && <Text selectable>{notice}</Text>}
        </>
      )}
    </View>
  );
}
