import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  fetchAdminPrivateCircleUpgrades,
  reviewAdminPrivateCircleUpgrade,
  type PrivateCircleUpgradeApplication,
} from '../../lib/adminApi';
import { ensureSession } from '../../lib/circleSession';

type Props = {
  darkMode?: boolean;
};

export default function AdminPrivateCircleUpgradesPanel({ darkMode: _darkMode }: Props) {
  const [apps, setApps] = useState<PrivateCircleUpgradeApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await ensureSession();
      const rows = await fetchAdminPrivateCircleUpgrades(s.userId, { status: 'pending', limit: 40 });
      setApps(rows);
    } catch {
      setApps([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const review = useCallback(
    async (appId: string, approve: boolean) => {
      setBusyId(appId);
      try {
        const s = await ensureSession();
        await reviewAdminPrivateCircleUpgrade(s.userId, appId, {
          approve,
          notes: notes[appId] || '',
        });
        await load();
      } finally {
        setBusyId(null);
      }
    },
    [notes, load]
  );

  if (loading) return <ActivityIndicator color="#229ED9" style={{ marginVertical: 16 }} />;

  if (!apps.length) {
    return (
      <Text style={styles.muted}>No pending Private Circle → Public Circle upgrade applications.</Text>
    );
  }

  return (
    <ScrollView style={styles.wrap} nestedScrollEnabled>
      <Text style={styles.heading}>Private Circle upgrades (pending)</Text>
      {apps.map((a) => (
        <View key={a.id} style={styles.card}>
          <Text style={styles.title}>{a.circleTitle}</Text>
          <Text style={styles.meta}>
            {a.communityCircleId} · {a.memberCount} members · trust {Math.round(a.trustScore)} · mod{' '}
            {Math.round(a.moderationScore)} · activity {Math.round(a.activityScore)}
          </Text>
          <Text style={styles.meta}>Applicant: {a.applicantName}</Text>
          <TextInput
            value={notes[a.id] || ''}
            onChangeText={(t) => setNotes((prev) => ({ ...prev, [a.id]: t }))}
            placeholder="Review notes (optional)"
            placeholderTextColor="#94a3b8"
            style={styles.input}
          />
          <View style={styles.actions}>
            <Pressable
              disabled={busyId === a.id}
              onPress={() => void review(a.id, true)}
              style={[styles.btn, styles.approve]}
            >
              <Text style={styles.btnText}>Approve</Text>
            </Pressable>
            <Pressable
              disabled={busyId === a.id}
              onPress={() => void review(a.id, false)}
              style={[styles.btn, styles.reject]}
            >
              <Text style={styles.btnText}>Reject</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { maxHeight: 420, marginBottom: 20 },
  heading: { fontSize: 15, fontWeight: '700', color: '#e2e8f0', marginBottom: 12 },
  muted: { color: '#94a3b8', fontSize: 13, marginBottom: 16 },
  card: {
    backgroundColor: 'rgba(15,23,42,0.6)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.25)',
    padding: 14,
    marginBottom: 10,
  },
  title: { fontSize: 16, fontWeight: '700', color: '#f8fafc' },
  meta: { fontSize: 12, color: '#94a3b8', marginTop: 4 },
  input: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.35)',
    borderRadius: 8,
    padding: 10,
    color: '#f1f5f9',
    fontSize: 13,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  approve: { backgroundColor: '#059669' },
  reject: { backgroundColor: '#dc2626' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
