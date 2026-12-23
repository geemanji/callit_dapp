import { LoadingScreen } from "@/components/LoadingScreen";
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/Text';
import { getWallet } from '@/lib/api.gen';
import { readable } from '@/lib/layout';
import { formatCents } from '@/lib/money';
import { useSession } from '@/lib/supabase-auth';

interface Transaction {
  id: string;
  kind: string;
  amountCents: number;
  note: string | null;
  createdAt: string;
}

export default function WalletScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session, loading } = useSession();

  const [balanceCents, setBalanceCents] = useState<number | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [fetching, setFetching] = useState(false);

  const load = useCallback(async () => {
    setFetching(true);
    try {
      const data = await getWallet();
      setBalanceCents(data.balanceCents);
      setTransactions(data.transactions);
    } catch {
      // leave stale data visible
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  if (loading) return <LoadingScreen />;
  if (!session) {
    router.replace('/sign-in');
    return null;
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        ...readable,
        paddingHorizontal: 20,
        paddingTop: insets.top + 16,
        paddingBottom: insets.bottom + 32,
      }}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityLabel="Go back"
          hitSlop={12}
        >
          <Text style={styles.backLabel}>‹ Back</Text>
        </Pressable>
        <Text className="text-[20px] font-bold text-foreground">Wallet</Text>
        <View style={{ width: 60 }} />
      </View>

      {/* Balance card */}
      <View className="mt-inset rounded-card bg-card p-inset">
        <Text className="text-sm text-muted-foreground">Available balance</Text>
        <Text className="mt-stack text-[32px] font-bold text-primary">
          {balanceCents !== null ? formatCents(balanceCents) : fetching ? '—' : '—'}
        </Text>
      </View>

      {/* Transactions */}
      <Text className="mt-group text-[13px] font-semibold uppercase tracking-widest text-muted-foreground">
        Recent activity
      </Text>

      {transactions.length === 0 ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text className="text-center text-muted-foreground">
            {fetching ? 'Loading…' : 'No transactions yet.'}
          </Text>
        </View>
      ) : (
        transactions.map((tx) => (
          <View key={tx.id} style={styles.txRow} className="rounded-card bg-card p-inset mt-item">
            <View style={{ flex: 1 }}>
              <Text className="text-[15px] font-medium text-foreground capitalize">
                {tx.kind.replace(/_/g, ' ')}
              </Text>
              {tx.note ? (
                <Text className="mt-inline text-sm text-muted-foreground">{tx.note}</Text>
              ) : null}
              <Text className="mt-inline text-xs text-muted-foreground">
                {new Date(tx.createdAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </Text>
            </View>
            <Text
              className="text-[15px] font-semibold"
              style={{ color: tx.amountCents >= 0 ? '#4ade80' : '#ff5a4f' }}
            >
              {tx.amountCents >= 0 ? '+' : ''}
              {formatCents(tx.amountCents)}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 60,
  },
  backLabel: {
    fontSize: 17,
    color: '#eef20a',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
