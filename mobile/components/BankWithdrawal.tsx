import { useEffect, useState } from "react";
import { View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import {
  withdrawalOptions,
  withdrawFunds,
  type WithdrawalOptionsOutput,
} from "@/lib/api.gen";
import { apiErrorText } from "@/lib/session";
import { naira, transferNotice, withdrawalAmount } from "@/utils/withdrawal";

export function BankWithdrawal({
  refreshWallet,
  balanceCents,
}: {
  balanceCents: number;
  refreshWallet: () => Promise<void>;
}) {
  const [options, setOptions] = useState<WithdrawalOptionsOutput>();
  const [search, setSearch] = useState("");
  const [bank, setBank] = useState<{ code: string; name: string }>();
  const [number, setNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<{
    name: string;
    reference: string;
    amountCents: number;
  }>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const latest = options?.latest;
  async function load() {
    setBusy(true);
    setError("");
    try {
      setOptions(await withdrawalOptions());
      await refreshWallet();
    } catch (e) {
      setError(apiErrorText(e, "Unable to check withdrawals. Try again."));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    void withdrawalOptions()
      .then((data) => {
        if (active) {
          setOptions(data);
          if (data.latest) void refreshWallet();
        }
      })
      .catch((e) => {
        if (active) setError(apiErrorText(e, "Unable to load withdrawals."));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [refreshWallet]);
  async function submit() {
    if (busy || !bank) return;
    setBusy(true);
    setError("");
    try {
      if (review) {
        const result = await withdrawFunds({
          reference: review.reference,
          amountCents: review.amountCents,
        });
        setOptions(
          (current) =>
            current && {
              ...current,
              latest: {
                reference: result.reference,
                status: result.status === "review" ? "pending" : result.status,
                amountCents: review.amountCents,
              },
            },
        );
        setReview(undefined);
        setNumber("");
        setAmount("");
        await refreshWallet();
      } else {
        if (!/^\d{10}$/.test(number))
          throw Error("Enter your 10-digit account number.");
        const amountCents = withdrawalAmount(amount);
        if (amountCents > balanceCents) throw Error("Insufficient wallet balance.");
        const result = await withdrawFunds({
          amountCents,
          bankCode: bank.code,
          accountNumber: number,
        });
        if (!result.accountName || result.status !== "review")
          throw Error("Check your account details.");
        setReview({
          name: result.accountName,
          reference: result.reference,
          amountCents,
        });
      }
    } catch (e) {
      setError(apiErrorText(e, "Check withdrawal status before retrying."));
      if (review) await refreshWallet();
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="mt-inset gap-item rounded-card bg-card p-inset">
      <Text variant="subtitle">Paystack bank withdrawal</Text>
      {options?.domain === "test" && (
        <Text>Test mode · No real bank payout</Text>
      )}
      {latest && (
        <>
          <Text>{transferNotice(latest.status, latest.amountCents)}</Text>
          <Text selectable className="text-xs">
            {latest.reference}
          </Text>
        </>
      )}
      <Button disabled={busy} variant="tinted" onPress={() => void load()}>
        Refresh withdrawal status
      </Button>
      {options && latest?.status !== "pending" && (
        <>
          {!bank ? (
            <>
              <Input
                accessibilityLabel="Search banks"
                placeholder="Search Nigerian banks"
                value={search}
                onChangeText={setSearch}
                editable={!busy}
              />
              {options.banks.length === 0 && (
                <Text>Bank list unavailable. Try refreshing.</Text>
              )}
              {options.banks
                .filter((b) =>
                  b.name.toLowerCase().includes(search.trim().toLowerCase()),
                )
                .slice(0, 6)
                .map((b) => (
                  <Button
                    variant="tinted"
                    key={b.code}
                    disabled={busy}
                    onPress={() => setBank(b)}
                  >
                    {b.name}
                  </Button>
                ))}
            </>
          ) : (
            <>
              <Text>{bank.name}</Text>
              {!review && (
                <Button
                  variant="ghost"
                  disabled={busy}
                  onPress={() => setBank(undefined)}
                >
                  Change bank
                </Button>
              )}
              <Input
                accessibilityLabel="Account number"
                placeholder="10-digit account number"
                keyboardType="number-pad"
                maxLength={10}
                value={number}
                onChangeText={setNumber}
                editable={!busy && !review}
              />
              <Input
                accessibilityLabel="Amount in naira"
                placeholder="Amount in naira"
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={setAmount}
                editable={!busy && !review}
              />
              {!review && (
                <Button
                  variant="ghost"
                  disabled={busy || balanceCents <= 0}
                  onPress={() => setAmount((balanceCents / 100).toFixed(2))}
                >
                  Withdraw all
                </Button>
              )}
              {review && (
                <>
                  <Text>
                    Send {naira(review.amountCents)} to {review.name}?
                  </Text>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onPress={() => setReview(undefined)}
                  >
                    Edit details
                  </Button>
                </>
              )}
              <Button disabled={busy} onPress={() => void submit()}>
                {review ? "Confirm withdrawal" : "Review withdrawal"}
              </Button>
            </>
          )}
        </>
      )}
      {!!error && <Text accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}
