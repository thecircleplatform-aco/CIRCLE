import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { formatMartPrice, type MartListing } from '../../lib/circleMartCatalog';
import { adminFetchMartListings, adminModerateMartListing } from '../../lib/adminApi';

type Props = {
  sessionUserId: string;
};

export default function AdminMartPanel({ sessionUserId }: Props) {
  const { theme } = useShellTheme();
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'pending' | 'approved' | 'all'>('pending');
  const [listings, setListings] = useState<MartListing[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminFetchMartListings(sessionUserId, {
        status: filter === 'all' ? undefined : filter,
      });
      setListings(rows);
    } catch {
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, [sessionUserId, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const moderate = useCallback(
    async (id: string, action: string) => {
      setBusyId(id);
      try {
        await adminModerateMartListing(sessionUserId, id, action);
        await load();
      } finally {
        setBusyId(null);
      }
    },
    [sessionUserId, load]
  );

  const chip = (id: typeof filter, label: string) => {
    const active = filter === id;
    return (
      <Pressable
        key={id}
        onPress={() => setFilter(id)}
        style={[
          styles.chip,
          {
            borderColor: active ? theme.accent : theme.border,
            backgroundColor: active ? theme.accentSoft : theme.inputBg,
          },
        ]}
      >
        <Text style={{ color: active ? theme.accent : theme.textMuted, fontWeight: '700', fontSize: 12 }}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: theme.text }]}>Mart listings</Text>
      <Text style={{ color: theme.textMuted, marginBottom: 10 }}>
        Approve seller posts — apps, freelance, skills, digital & physical (no Circle shipping).
      </Text>
      <View style={styles.chips}>{chip('pending', 'Pending')}{chip('approved', 'Live')}{chip('all', 'All')}</View>
      {loading ? (
        <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} />
      ) : (
        <ScrollView style={{ maxHeight: 520 }}>
          {listings.map((l) => (
            <View key={l.id} style={[styles.row, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: theme.text, fontWeight: '700' }} numberOfLines={1}>
                  {l.title}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                  {l.type} · {formatMartPrice(l.price)} · {l.builderName || l.builderUserId}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>{l.status || 'pending'}</Text>
              </View>
              <View style={styles.actions}>
                {l.status !== 'approved' ? (
                  <Pressable
                    disabled={busyId === l.id}
                    onPress={() => void moderate(l.id, 'approve')}
                    style={[styles.actBtn, { backgroundColor: theme.securityPositive }]}
                  >
                    <Text style={styles.actText}>Approve</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  disabled={busyId === l.id}
                  onPress={() => void moderate(l.id, l.isFeatured ? 'unfeature' : 'feature')}
                  style={[styles.actBtn, { backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.accent }]}
                >
                  <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 11 }}>
                    {l.isFeatured ? 'Unfeature' : 'Feature'}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={busyId === l.id}
                  onPress={() => void moderate(l.id, 'reject')}
                  style={[styles.actBtn, { backgroundColor: '#fee2e2' }]}
                >
                  <Text style={{ color: '#b91c1c', fontWeight: '700', fontSize: 11 }}>Reject</Text>
                </Pressable>
              </View>
            </View>
          ))}
          {!listings.length ? (
            <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 24 }}>No listings in this queue.</Text>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 12 },
  title: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  chips: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
    alignItems: 'center',
  },
  actions: { gap: 6, alignItems: 'flex-end' },
  actBtn: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6 },
  actText: { color: '#fff', fontWeight: '700', fontSize: 11 },
});
