import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { getWallet } from '@/lib/api.gen';
import { formatCents } from '@/lib/money';
import { useSession } from '@/lib/supabase-auth';

/**
 * A tappable balance chip shown in the top-right corner of game pages (except Leaderboard).
 * Tapping navigates to the full Wallet screen.
 */
export function WalletBadge() {
  const router = useRouter();
  const { session } = useSession();
  const [balanceCents, setBalanceCents] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    if (!session) return;
    try {
      const data = await getWallet();
      setBalanceCents(data.balanceCents);
    } catch {
      // silent — badge shows stale value or nothing
    }
  }, [session]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (balanceCents === null) return null;

  return (
    <Pressable
      onPress={() => router.push('/wallet')}
      style={styles.badge}
      accessibilityRole="button"
      accessibilityLabel={`Wallet balance ${formatCents(balanceCents)}`}
      hitSlop={8}
    >
      <Text style={styles.icon}>💳</Text>
      <Text style={styles.label}>{formatCents(balanceCents)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#1a1f28',
    borderRadius: 20,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#232a34',
  },
  icon: {
    fontSize: 14,
    lineHeight: 18,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#eef20a',
  },
});
