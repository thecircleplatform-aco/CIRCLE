import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  approveCreatorStudioApplicationAdmin,
  fetchCreatorStudioApplicationsAdmin,
  rejectCreatorStudioApplicationAdmin,
  type CreatorStudioAdminApplication,
} from '../../lib/adminApi';
import AdminPrivateCircleUpgradesPanel from './AdminPrivateCircleUpgradesPanel';

type Colors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  ok: string;
  danger: string;
  neutralBtn: string;
};

type Props = {
  sessionUserId: string;
  colors: Colors;
  onReload?: () => Promise<void>;
};

type StudioFilter = 'pending' | 'approved' | 'rejected' | '';

export default function AdminStudioPanel({ sessionUserId, colors, onReload }: Props) {
  const [filter, setFilter] = useState<StudioFilter>('pending');
  const [apps, setApps] = useState<CreatorStudioAdminApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchCreatorStudioApplicationsAdmin(sessionUserId, {
        status: filter || undefined,
        limit: 60,
      });
      setApps(rows);
    } catch (e) {
      setApps([]);
      Alert.alert('Studio load failed', e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [filter, sessionUserId]);

  useEffect(() => {
    void load();
  }, [load]);

  const review = useCallback(
    async (appId: string, approve: boolean) => {
      setBusyId(appId);
      try {
        const note = notes[appId] || '';
        if (approve) await approveCreatorStudioApplicationAdmin(sessionUserId, appId, note);
        else await rejectCreatorStudioApplicationAdmin(sessionUserId, appId, note);
        await load();
        await onReload?.();
      } catch (e) {
        Alert.alert('Review failed', e instanceof Error ? e.message : String(e));
      } finally {
        setBusyId(null);
      }
    },
    [load, notes, onReload, sessionUserId]
  );

  return (
    <View style={styles.root}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Studio management</Text>
        <Text style={[styles.muted, { color: colors.muted }]}>
          Creator Studio applications, circle upgrades, and creator onboarding reviews.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Private circle upgrades</Text>
        <AdminPrivateCircleUpgradesPanel />
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowTop}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Creator Studio applications</Text>
          <Pressable style={[styles.chip, { borderColor: colors.border }]} onPress={() => void load()}>
            <Text style={[styles.chipText, { color: colors.text }]}>Refresh</Text>
          </Pressable>
        </View>
        <View style={styles.filterRow}>
          {(['pending', 'approved', 'rejected', ''] as const).map((f) => {
            const active = filter === f;
            const label = f === '' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1);
            return (
              <Pressable
                key={f || 'all'}
                onPress={() => setFilter(f)}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? colors.accent : colors.border,
                    backgroundColor: active ? 'rgba(37,99,235,0.1)' : colors.cardSoft,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? colors.accent : colors.text }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} /> : null}
        {!loading && !apps.length ? (
          <Text style={[styles.muted, { color: colors.muted, marginTop: 12 }]}>No applications in this queue.</Text>
        ) : null}

        {apps.map((a) => (
          <View key={a.id} style={[styles.appCard, { borderColor: colors.border, backgroundColor: colors.cardSoft }]}>
            <View style={styles.rowTop}>
              <Text style={[styles.appName, { color: colors.text }]}>{a.fullName || a.user?.displayName || 'Applicant'}</Text>
              <Text style={[styles.badge, { color: colors.muted }]}>{a.status}</Text>
            </View>
            <Text style={[styles.muted, { color: colors.muted }]}>{a.email}</Text>
            {a.portfolioUrl ? (
              <Text style={[styles.muted, { color: colors.muted }]} numberOfLines={1}>
                Portfolio: {a.portfolioUrl}
              </Text>
            ) : null}
            {a.motivation ? (
              <Text style={[styles.body, { color: colors.text }]} numberOfLines={4}>
                {a.motivation}
              </Text>
            ) : null}
            {a.payload?.circlePlan?.plannedCircleName ? (
              <Text style={[styles.muted, { color: colors.muted }]}>
                Planned circle: {a.payload.circlePlan.plannedCircleName}
                {a.payload.circlePlan.plannedCircleNiche ? ` · ${a.payload.circlePlan.plannedCircleNiche}` : ''}
              </Text>
            ) : null}
            <TextInput
              value={notes[a.id] || ''}
              onChangeText={(t) => setNotes((prev) => ({ ...prev, [a.id]: t }))}
              placeholder="Review note (optional)"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
            />
            {a.status === 'pending' ? (
              <View style={styles.actions}>
                <Pressable
                  style={[styles.btn, { backgroundColor: colors.ok, opacity: busyId === a.id ? 0.6 : 1 }]}
                  disabled={busyId === a.id}
                  onPress={() => void review(a.id, true)}
                >
                  <Text style={styles.btnText}>Approve</Text>
                </Pressable>
                <Pressable
                  style={[styles.btn, { backgroundColor: colors.danger, opacity: busyId === a.id ? 0.6 : 1 }]}
                  disabled={busyId === a.id}
                  onPress={() => void review(a.id, false)}
                >
                  <Text style={styles.btnText}>Reject</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 14 },
  title: { fontSize: 18, fontWeight: '800' },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  muted: { fontSize: 12, lineHeight: 18, marginTop: 4 },
  body: { fontSize: 13, lineHeight: 19, marginTop: 8 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 11, fontWeight: '700' },
  appCard: { marginTop: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: 12 },
  appName: { fontSize: 15, fontWeight: '800', flex: 1 },
  badge: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  input: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btn: { borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 12 },
});
