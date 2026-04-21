import { ChevronLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  fetchAdminModerationReports,
  postAdminModerationReportAction,
  type ModerationReportItem,
} from '../lib/adminApi';
import { ensureSession } from '../lib/circleSession';

export type AdminModerationReportsScreenProps = {
  darkMode?: boolean;
  onBack: () => void;
};

function formatTs(ts: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString();
}

export default function AdminModerationReportsScreen({ darkMode = false, onBack }: AdminModerationReportsScreenProps) {
  const bg = darkMode ? '#0f172a' : '#f5f5f5';
  const card = darkMode ? '#1e293b' : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.25)' : 'rgba(0, 0, 0, 0.08)';
  const accent = darkMode ? '#34d399' : '#059669';

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [items, setItems] = useState<ModerationReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'pending' | ''>('pending');

  const load = useCallback(async () => {
    if (!sessionUserId) return;
    setLoading(true);
    setErr(null);
    try {
      const list = await fetchAdminModerationReports(sessionUserId, {
        status: statusFilter || undefined,
        limit: 80,
      });
      setItems(list);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [sessionUserId, statusFilter]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await ensureSession();
        if (!cancelled) setSessionUserId(s.userId);
      } catch {
        if (!cancelled) setSessionUserId(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = useCallback(
    (reportId: string, status: 'resolved' | 'rejected') => {
      if (!sessionUserId) return;
      const label = status === 'resolved' ? 'Resolve' : 'Reject';
      Alert.alert(`${label} report?`, undefined, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: label,
          onPress: () => {
            void (async () => {
              try {
                await postAdminModerationReportAction(sessionUserId, reportId, status);
                await load();
              } catch (e) {
                Alert.alert('Action failed', e instanceof Error ? e.message : String(e));
              }
            })();
          },
        },
      ]);
    },
    [sessionUserId, load]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]} edges={['top', 'left', 'right']}>
      <View style={[styles.header, { borderBottomColor: border }]}>
        <Pressable onPress={onBack} hitSlop={12} style={({ pressed }) => [styles.back, pressed && { opacity: 0.7 }]}>
          <ChevronLeft color={text} size={28} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: text }]} numberOfLines={1}>
          Moderation reports
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.tabs}>
        {(['pending', ''] as const).map((k) => {
          const label = k === 'pending' ? 'Pending' : 'All';
          const on = statusFilter === k;
          return (
            <Pressable
              key={k || 'all'}
              onPress={() => setStatusFilter(k)}
              style={[
                styles.tab,
                { borderColor: border, backgroundColor: on ? accent : card },
              ]}
            >
              <Text style={[styles.tabText, { color: on ? '#fff' : text }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={accent} />
        </View>
      ) : err ? (
        <View style={styles.center}>
          <Text style={[styles.err, { color: darkMode ? '#fecaca' : '#b91c1c' }]}>{err}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {!items.length ? (
            <Text style={[styles.empty, { color: muted }]}>No reports in this view.</Text>
          ) : (
            items.map((it) => (
              <View key={it.id} style={[styles.card, { borderColor: border, backgroundColor: card }]}>
                <Text style={[styles.meta, { color: muted }]}>
                  {formatTs(it.created_at)} · {it.status} · {it.target_type}
                </Text>
                <Text style={[styles.id, { color: muted }]} selectable>
                  Report #{it.id}
                </Text>
                <Text style={[styles.row, { color: text }]}>
                  <Text style={{ fontWeight: '800' }}>Target: </Text>
                  {it.target_id}
                </Text>
                <Text style={[styles.row, { color: text }]}>
                  <Text style={{ fontWeight: '800' }}>Reporter: </Text>
                  {it.reporter_user_id}
                </Text>
                <Text style={[styles.row, { color: text }]}>
                  <Text style={{ fontWeight: '800' }}>Reason: </Text>
                  {it.reason}
                  {it.reason_code ? ` (${it.reason_code})` : ''}
                </Text>
                {it.details ? (
                  <Text style={[styles.details, { color: text }]} selectable>
                    {it.details}
                  </Text>
                ) : null}
                {it.status === 'pending' ? (
                  <View style={styles.actions}>
                    <Pressable
                      onPress={() => act(it.id, 'resolved')}
                      style={({ pressed }) => [styles.btn, styles.btnOk, pressed && { opacity: 0.88 }]}
                    >
                      <Text style={styles.btnText}>Resolve</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => act(it.id, 'rejected')}
                      style={({ pressed }) => [styles.btn, styles.btnNo, pressed && { opacity: 0.88 }]}
                    >
                      <Text style={styles.btnText}>Reject</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '800', textAlign: 'center', marginRight: 36 },
  headerSpacer: { width: 36 },
  tabs: { flexDirection: 'row', gap: 10, padding: 12 },
  tab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  tabText: { fontSize: 14, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  err: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  list: { padding: 12, paddingBottom: 32, gap: 12 },
  empty: { textAlign: 'center', marginTop: 24, fontSize: 15, fontWeight: '600' },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  meta: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  id: { fontSize: 11, marginBottom: 8 },
  row: { fontSize: 14, marginBottom: 4 },
  details: { fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  btnOk: { backgroundColor: '#059669' },
  btnNo: { backgroundColor: '#64748b' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});
