import { LoadingScreen } from "@/components/LoadingScreen";
import { Redirect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform, RefreshControl, ScrollView, View } from "react-native";
import { StellarPanel } from "@/components/StellarPanel";
import { BankWithdrawal } from "@/components/BankWithdrawal";
import { naira } from "@/utils/withdrawal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { topicLabel } from "@/components/TopicChips";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getWallet, listRounds } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { formatCents } from "@/lib/money";
import { apiErrorText } from "@/lib/session";
import { useSession } from "@/lib/supabase-auth";
import {
  amountColor,
  dateLabel,
  recentTransactions,
  ticketPayoutColor,
  ticketPayoutLabel,
  ticketStatusLabel,
  ticketStatusColor,
  transactionKindLabel,
  type RoundTicketLike,
  type WalletTransactionLike,
} from "@/lib/wallet";

export default function WalletScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session, loading } = useSession();

  // Wallet snapshot (Requirements 2.1, 2.2) and My Calls tickets (Requirement 2.3).
  const [balanceCents, setBalanceCents] = useState<number | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionLike[]>([]);
  const [rounds, setRounds] = useState<RoundTicketLike[]>([]);
  const [walletLoading, setWalletLoading] = useState(true);
  const [roundsLoading, setRoundsLoading] = useState(true);
  // One inline error per section (Requirement 2.5); stale data is never cleared on failure.
  const [walletError, setWalletError] = useState<string | null>(null);
  const [roundsError, setRoundsError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const loadWallet = useCallback(async () => {
    setWalletError(null);
    try {
      const wallet = await getWallet();
      setBalanceCents(wallet.balanceCents);
      setTransactions(wallet.transactions);
    } catch (error) {
      setWalletError(apiErrorText(error, "Your wallet didn't load — try again."));
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const loadCalls = useCallback(async () => {
    setRoundsError(null);
    try {
      const list = await listRounds();
      setRounds(list.rounds);
    } catch (error) {
      setRoundsError(apiErrorText(error, "My Calls didn't load — try again."));
    } finally {
      setRoundsLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    // Both fetches leave at once (Requirement 2.4); each keeps its own inline error slot.
    await Promise.all([loadWallet(), loadCalls()]);
  }, [loadWallet, loadCalls]);

  useEffect(() => {
    if (session) void refreshAll();
  }, [session, refreshAll]);

  function onRefresh(): void {
    setRefreshing(true);
    void refreshAll().finally(() => setRefreshing(false));
  }

  if (loading) return <LoadingScreen />;
  if (!session) return <Redirect href="/sign-in" />;

  const shownTransactions = recentTransactions(transactions);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        ...readable,
        paddingHorizontal: 20,
        paddingTop: insets.top + 16,
        paddingBottom: insets.bottom + 32,
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="#eef20a"
          colors={["#eef20a"]}
          progressBackgroundColor="#10141b"
        />
      }
    >
      {/* Balance card (Requirement 2.1). */}
      <Text variant="title" className="px-inset">
        Wallet
      </Text>
      <View className="mt-inset rounded-card bg-card p-inset">
        <Text className="text-sm text-muted-foreground">Available balance</Text>
        <Text className="mt-stack text-[32px] font-bold text-primary">
          {balanceCents !== null ? naira(balanceCents) : "—"}
        </Text>
        <View className="mt-item flex-row gap-item">
          <Button className="flex-1" onPress={() => router.push("/wallet")}>
            Add funds
          </Button>
          <Button variant="tinted" className="flex-1" onPress={() => setWithdrawing(!withdrawing)}>
            Withdraw
          </Button>
        </View>
      </View>

      {withdrawing && (
        <BankWithdrawal
          key={session.user.id}
          refreshWallet={loadWallet}
          balanceCents={balanceCents ?? 0}
        />
      )}
      {Platform.OS !== "web" && <StellarPanel key={session.user.id} owner={session.user.id} autoSetup={session.user.user_metadata?.setup_stellar === "device"} />}
      {/* Inline wallet error (Requirement 2.5): non-blocking, stale figures stay above it. */}
      {walletError !== null ? (
        <View className="mt-item gap-stack rounded-card bg-card p-inset">
          <Text className="text-destructive">{walletError}</Text>
          <Button variant="ghost" onPress={() => void loadWallet()} disabled={walletLoading}>
            {walletLoading ? "Loading…" : "Try again"}
          </Button>
        </View>
      ) : null}

      {/* Transactions (Requirement 2.2). */}
      <Text className="mt-group text-[13px] font-semibold uppercase tracking-widest text-muted-foreground">
        Recent activity
      </Text>
      {walletLoading && transactions.length === 0 && walletError === null
        ? [0, 1].map((row) => (
            <View key={row} className="mt-item gap-stack rounded-card bg-card p-inset">
              <View className="h-[14px] w-2/3 rounded-control bg-muted" />
              <View className="h-[14px] w-1/3 rounded-control bg-muted" />
            </View>
          ))
        : null}
      {!walletLoading && walletError === null && shownTransactions.length === 0 ? (
        <Text className="mt-item text-muted-foreground">No transactions yet.</Text>
      ) : null}
      {shownTransactions.map((tx) => (
        <View
          key={tx.id}
          className="mt-item flex-row items-center gap-item rounded-card bg-card p-inset"
        >
          <View className="flex-1">
            <Text className="text-[15px] font-medium capitalize text-foreground">
              {transactionKindLabel(tx.kind)}
            </Text>
            <Text className="mt-inline text-xs text-muted-foreground">
              {dateLabel(tx.createdAt)}
            </Text>
          </View>
          <Text
            className="text-[15px] font-semibold"
            style={{ color: amountColor(tx.amountCents) }}
          >
            {tx.amountCents < 0 ? "-" : "+"}{naira(Math.abs(tx.amountCents))}
          </Text>
        </View>
      ))}

      {/* My Calls (Requirement 2.3). */}
      <Text className="mt-group text-[13px] font-semibold uppercase tracking-widest text-muted-foreground">
        My Calls
      </Text>
      {roundsLoading && rounds.length === 0 && roundsError === null
        ? [0, 1].map((row) => (
            <View key={row} className="mt-item gap-stack rounded-card bg-card p-inset">
              <View className="h-[14px] w-2/3 rounded-control bg-muted" />
              <View className="h-[14px] w-1/3 rounded-control bg-muted" />
            </View>
          ))
        : null}
      {roundsError !== null ? (
        <View className="mt-item gap-stack rounded-card bg-card p-inset">
          <Text className="text-destructive">{roundsError}</Text>
          <Button variant="ghost" onPress={() => void loadCalls()} disabled={roundsLoading}>
            {roundsLoading ? "Loading…" : "Try again"}
          </Button>
        </View>
      ) : null}
      {!roundsLoading && roundsError === null && rounds.length === 0 ? (
        <Text className="mt-item text-muted-foreground">
          No calls yet — make your first call from the Calls tab.
        </Text>
      ) : null}
      {rounds.map((round) => (
        <View key={round.id} className="mt-item rounded-card bg-card p-inset">
          <View className="flex-row items-center justify-between gap-item">
            <Text className="text-[15px] font-medium text-foreground">
              {topicLabel(round.topic)}
            </Text>
            <View className="rounded-full border border-border bg-secondary px-item py-1">
              <Text
                className="text-xs font-semibold"
                style={{ color: ticketStatusColor(round.status) }}
              >
                {ticketStatusLabel(round.status)}
              </Text>
            </View>
          </View>
          <View className="mt-stack flex-row items-center justify-between gap-item">
            <Text className="text-xs text-muted-foreground">
              Stake {formatCents(round.stakeCents)}
            </Text>
            <Text className="text-[15px] font-semibold" style={{ color: ticketPayoutColor(round) }}>
              {ticketPayoutLabel(round)}
            </Text>
          </View>
          <Text className="mt-inline text-xs text-muted-foreground">
            {dateLabel(round.startedAt)}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}
