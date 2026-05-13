import { ChevronLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  approveCreatorStudioApplicationAdmin,
  fetchCreatorStudioApplicationsAdmin,
  rejectCreatorStudioApplicationAdmin,
  type CreatorStudioAdminApplication,
} from '../lib/adminApi';
import { ensureSession } from '../lib/circleSession';

type Props = {
  darkMode?: boolean;
  onBack: () => void;
};

function formatTs(ts: number): string {
  if (!ts) return '-';
  return new Date(ts).toLocaleString();
}

export default function CreatorStudioAdminReviewScreen({ darkMode = false, onBack }: Props) {
  const bg = darkMode ? '#0f172a' : '#f5f5f5';
  const card = darkMode ? '#1e293b' : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.25)' : 'rgba(0, 0, 0, 0.08)';
  const accent = darkMode ? '#34d399' : '#059669';

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<CreatorStudioAdminApplication[]>([]);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | ''>('pending');
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sessionUserId) return;
    setLoading(true);
    setErr(null);
    try {
      const out = await fetchCreatorStudioApplicationsAdmin(sessionUserId, {
        status: statusFilter,
        limit: 120,
      });
      setItems(out);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [sessionUserId, statusFilter]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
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
    (applicationId: string, kind: 'approve' | 'reject') => {
      if (!sessionUserId) return;
      const verb = kind === 'approve' ? 'Approve' : 'Reject';
      Alert.alert(`${verb} application?`, undefined, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: verb,
          style: kind === 'approve' ? 'default' : 'destructive',
          onPress: () => {
            void (async () => {
              try {
                if (kind === 'approve') {
                  await approveCreatorStudioApplicationAdmin(sessionUserId, applicationId);
                } else {
                  await rejectCreatorStudioApplicationAdmin(sessionUserId, applicationId);
                }
                await load();
              } catch (e) {
                Alert.alert('Creator Studio', e instanceof Error ? e.message : String(e));
              }
            })();
          },
        },
      ]);
    },
    [load, sessionUserId]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]} edges={['top', 'left', 'right']}>
      <View style={[styles.header, { borderBottomColor: border }]}>
        <Pressable onPress={onBack} hitSlop={12} style={({ pressed }) => [styles.back, pressed && { opacity: 0.7 }]}>
          <ChevronLeft color={text} size={28} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: text }]} numberOfLines={1}>
          Creator Studio Applications
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.tabs}>
        {(['pending', 'approved', 'rejected', ''] as const).map((k) => {
          const label = k === '' ? 'All' : `${k[0].toUpperCase()}${k.slice(1)}`;
          const on = statusFilter === k;
          return (
            <Pressable key={k || 'all'} onPress={() => setStatusFilter(k)} style={[styles.tab, { borderColor: border, backgroundColor: on ? accent : card }]}>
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
        <ScrollView contentContainerStyle={styles.list}>
          {!items.length ? (
            <Text style={[styles.empty, { color: muted }]}>No applications here.</Text>
          ) : (
            items.map((it) => (
              <View key={it.id} style={[styles.card, { borderColor: border, backgroundColor: card }]}>
                <Text style={[styles.meta, { color: muted }]}>{`${it.status.toUpperCase()} • ${formatTs(it.updatedAt)}`}</Text>
                <View style={styles.chips}>
                  <View style={[styles.chip, { borderColor: border }]}><Text style={[styles.chipText, { color: muted }]}>{`Admins: ${it.payload?.teamPlan?.expectedAdminCount || 1}`}</Text></View>
                  {it.reviewSummary?.useType ? <View style={[styles.chip, { borderColor: border }]}><Text style={[styles.chipText, { color: muted }]}>{it.reviewSummary.useType === 'business' ? 'Business Use' : 'Personal Use'}</Text></View> : null}
                  {it.reviewSummary?.circleType ? <View style={[styles.chip, { borderColor: border }]}><Text style={[styles.chipText, { color: muted }]}>{it.reviewSummary.circleType}</Text></View> : null}
                  {it.reviewSummary?.orgStage ? <View style={[styles.chip, { borderColor: border }]}><Text style={[styles.chipText, { color: muted }]}>{`Stage: ${it.reviewSummary.orgStage}`}</Text></View> : null}
                  {it.reviewSummary?.moderationStyle ? <View style={[styles.chip, { borderColor: border }]}><Text style={[styles.chipText, { color: muted }]}>{`Safety: ${it.reviewSummary.moderationStyle}`}</Text></View> : null}
                  {it.payload?.monetization?.adRevenuePreference ? <View style={[styles.chip, { borderColor: border }]}><Text style={[styles.chipText, { color: muted }]}>Ads pref set</Text></View> : null}
                </View>
                <Text style={[styles.row, { color: text }]}><Text style={styles.strong}>Applicant: </Text>{it.user?.displayName || it.fullName}</Text>
                <Text style={[styles.row, { color: text }]}><Text style={styles.strong}>Email: </Text>{it.email}</Text>
                {it.user?.circleId ? <Text style={[styles.row, { color: text }]}><Text style={styles.strong}>Circle ID: </Text>{it.user.circleId}</Text> : null}
                {it.portfolioUrl ? <Text style={[styles.row, { color: text }]}><Text style={styles.strong}>Portfolio: </Text>{it.portfolioUrl}</Text> : null}
                <Text style={[styles.block, { color: text }]}>{it.payload?.portfolio?.motivation || it.motivation}</Text>
                {it.payload?.intent?.purposeStatement ? <Text style={[styles.block, { color: text }]}>{`Purpose: ${it.payload.intent.purposeStatement}`}</Text> : null}
                {it.payload?.intent?.targetAudience ? <Text style={[styles.block, { color: text }]}>{`Audience: ${it.payload.intent.targetAudience}`}</Text> : null}
                {it.reviewSummary?.useType === 'business' ? (
                  <Text style={[styles.block, { color: text }]}>
                    {`Business profile: ${it.payload?.organizationProfile?.orgName || '-'} | stage: ${it.payload?.organizationProfile?.orgStage || '-'}`}
                  </Text>
                ) : (
                  <Text style={[styles.block, { color: text }]}>
                    {`Personal profile: moderation ${it.payload?.governance?.moderationStyle || '-'} | cadence ${it.payload?.programPlan?.cadence || '-'}`}
                  </Text>
                )}
                {(it.payload?.portfolio?.experience || it.experience) ? <Text style={[styles.block, { color: text }]}>{it.payload?.portfolio?.experience || it.experience}</Text> : null}
                {(it.payload?.circlePlan?.plannedCircleName || it.payload?.circlePlan?.plannedMemberRange) ? (
                  <Text style={[styles.block, { color: text }]}>
                    {`Circle: ${it.payload?.circlePlan?.plannedCircleName || '-'} | Members: ${it.payload?.circlePlan?.plannedMemberRange || '-'}`}
                  </Text>
                ) : null}
                {it.payload?.branding?.logoUrl ? <Text style={[styles.row, { color: text }]}><Text style={styles.strong}>Logo: </Text>{it.payload.branding.logoUrl}</Text> : null}
                {it.payload?.branding?.bannerUrl ? <Text style={[styles.row, { color: text }]}><Text style={styles.strong}>Banner: </Text>{it.payload.branding.bannerUrl}</Text> : null}
                {it.scorecard ? (
                  <Text style={[styles.block, { color: text }]}>
                    {`Scorecard - clarity:${it.scorecard.clarity ?? 0}, readiness:${it.scorecard.readiness ?? 0}, safety:${it.scorecard.safety ?? 0}, evidence:${it.scorecard.evidence ?? 0}`}
                  </Text>
                ) : null}
                {it.status === 'pending' ? (
                  <View style={styles.actions}>
                    <Pressable onPress={() => act(it.id, 'approve')} style={({ pressed }) => [styles.btn, styles.btnOk, pressed && { opacity: 0.88 }]}>
                      <Text style={styles.btnText}>Approve</Text>
                    </Pressable>
                    <Pressable onPress={() => act(it.id, 'reject')} style={({ pressed }) => [styles.btn, styles.btnNo, pressed && { opacity: 0.88 }]}>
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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  back: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '800', textAlign: 'center', marginRight: 36 },
  headerSpacer: { width: 36 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 10, flexWrap: 'wrap' },
  tab: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  tabText: { fontSize: 13, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  err: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  list: { padding: 12, paddingBottom: 32, gap: 12 },
  empty: { textAlign: 'center', marginTop: 24, fontSize: 15, fontWeight: '600' },
  card: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 3 },
  meta: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  row: { fontSize: 14, marginBottom: 2 },
  strong: { fontWeight: '800' },
  block: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 8 },
  chip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontSize: 11, fontWeight: '700' },
  btn: { flex: 1, paddingVertical: 10, borderRadius: 7, alignItems: 'center' },
  btnOk: { backgroundColor: '#059669' },
  btnNo: { backgroundColor: '#64748b' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});
