import 'react-native-gesture-handler';
import 'react-native-reanimated';
import './setup-reanimated-web.js';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ShellThemeProvider } from './contexts/ShellThemeContext';
import { AppUiLocaleProvider } from './contexts/AppUiLocaleContext';
import { loginAccount } from './lib/authApi';
import { clearAuthBundle, ensureSession, saveAuthBundle } from './lib/circleSession';
import {
  approveStudioSubmissionAdmin,
  fetchMyStudioSubmissions,
  fetchStudioAdminMe,
  fetchStudioDevkitBundle,
  fetchStudioHealth,
  fetchStudioProposalsAdmin,
  fetchStudioSubmissionsAdmin,
  rejectStudioProposalAdmin,
  rejectStudioSubmissionAdmin,
  reseedStudioSandbox,
  approveStudioProposalAdmin,
  fetchComponentSubmissionsAdmin,
  approveComponentSubmissionAdmin,
  rejectComponentSubmissionAdmin,
} from './lib/studioApi';

const DEMO_ACCOUNTS = [
  { label: 'Contributor', email: 'demo@circle.local', password: 'studio-demo' },
  { label: 'Reviewer', email: 'admin@circle.local', password: 'studio-demo' },
];

function statusColor(status) {
  if (status === 'approved') return '#34d399';
  if (status === 'rejected') return '#f87171';
  if (status === 'pending') return '#fbbf24';
  return '#94a3b8';
}

export default function StudioApp() {
  const [tab, setTab] = useState('home');
  const [sessionUserId, setSessionUserId] = useState(null);
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('demo@circle.local');
  const [password, setPassword] = useState('studio-demo');
  const [authErr, setAuthErr] = useState(null);
  const [health, setHealth] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [reviewItems, setReviewItems] = useState([]);
  const [proposalItems, setProposalItems] = useState([]);
  const [componentItems, setComponentItems] = useState([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [busy, setBusy] = useState(false);

  const refreshSubmissions = useCallback(async (uid) => {
    if (!uid) return;
    const items = await fetchMyStudioSubmissions(uid);
    setSubmissions(items);
  }, []);

  const refreshReview = useCallback(async (uid) => {
    if (!uid) return;
    const [items, proposals, components] = await Promise.all([
      fetchStudioSubmissionsAdmin(uid, { status: 'pending' }),
      fetchStudioProposalsAdmin(uid, { status: 'submitted' }),
      fetchComponentSubmissionsAdmin(uid, { status: 'submitted' }),
    ]);
    setReviewItems(items);
    setProposalItems(proposals);
    setComponentItems(components);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const h = await fetchStudioHealth();
        if (!cancelled) setHealth(h);
      } catch {
        if (!cancelled) setHealth(null);
      }
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setSessionUserId(s.userId);
        setDisplayName(s.displayName || s.userId);
        const admin = await fetchStudioAdminMe(s.userId);
        if (!cancelled) setIsSuperAdmin(admin.isSuperAdmin);
        await refreshSubmissions(s.userId);
        if (admin.isSuperAdmin) await refreshReview(s.userId);
      } catch {
        if (!cancelled) setSessionUserId(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshReview, refreshSubmissions]);

  const onLogin = useCallback(async () => {
    setAuthErr(null);
    setBusy(true);
    try {
      const out = await loginAccount({ emailOrCircleId: email.trim(), password });
      if (out.pendingDeletion) throw new Error('account_pending_deletion');
      await saveAuthBundle({
        userId: out.userId,
        displayName: out.displayName,
        chatId: out.chatId,
        accessToken: out.accessToken,
        refreshToken: out.refreshToken,
      });
      setSessionUserId(out.userId);
      setDisplayName(out.displayName);
      const admin = await fetchStudioAdminMe(out.userId);
      setIsSuperAdmin(admin.isSuperAdmin);
      await refreshSubmissions(out.userId);
      if (admin.isSuperAdmin) await refreshReview(out.userId);
    } catch (e) {
      setAuthErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [email, password, refreshReview, refreshSubmissions]);

  const onLogout = useCallback(async () => {
    await clearAuthBundle();
    setSessionUserId(null);
    setDisplayName('');
    setIsSuperAdmin(false);
    setSubmissions([]);
    setReviewItems([]);
    setProposalItems([]);
    setComponentItems([]);
  }, []);

  const reviewProposal = useCallback(
    (proposalId, kind) => {
      if (!sessionUserId) return;
      const verb = kind === 'approve' ? 'Approve' : 'Reject';
      Alert.alert(`${verb} Virtual Circle proposal?`, 'Sandbox changes are not applied to production until approved.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: verb,
          style: kind === 'reject' ? 'destructive' : 'default',
          onPress: () => {
            void (async () => {
              setBusy(true);
              try {
                if (kind === 'approve') {
                  await approveStudioProposalAdmin(sessionUserId, proposalId, 'Approved via Dev Portal');
                } else {
                  await rejectStudioProposalAdmin(sessionUserId, proposalId, 'Needs changes');
                }
                await refreshReview(sessionUserId);
              } catch (e) {
                Alert.alert('Review failed', e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ]);
    },
    [refreshReview, sessionUserId]
  );

  const reviewComponent = useCallback(
    (submissionId, kind) => {
      if (!sessionUserId) return;
      const verb = kind === 'approve' ? 'Approve' : 'Reject';
      Alert.alert(`${verb} component submission?`, 'Approved components can be merged into Circle incrementally.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: verb,
          style: kind === 'reject' ? 'destructive' : 'default',
          onPress: () => {
            void (async () => {
              setBusy(true);
              try {
                if (kind === 'approve') {
                  await approveComponentSubmissionAdmin(sessionUserId, submissionId, 'Approved via Dev Portal');
                } else {
                  await rejectComponentSubmissionAdmin(sessionUserId, submissionId, 'Needs changes');
                }
                await refreshReview(sessionUserId);
              } catch (e) {
                Alert.alert('Review failed', e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ]);
    },
    [refreshReview, sessionUserId]
  );

  const review = useCallback(
    (submissionId, kind) => {
      if (!sessionUserId) return;
      const verb = kind === 'approve' ? 'Approve' : 'Reject';
      Alert.alert(`${verb} submission?`, 'Approved work earns Team page credit.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: verb,
          style: kind === 'reject' ? 'destructive' : 'default',
          onPress: () => {
            void (async () => {
              setBusy(true);
              try {
                if (kind === 'approve') {
                  await approveStudioSubmissionAdmin(sessionUserId, submissionId, 'Approved via Dev Portal');
                } else {
                  await rejectStudioSubmissionAdmin(sessionUserId, submissionId, 'Needs changes');
                }
                await refreshReview(sessionUserId);
                await refreshSubmissions(sessionUserId);
              } catch (e) {
                Alert.alert('Review failed', e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ]);
    },
    [refreshReview, refreshSubmissions, sessionUserId]
  );

  const downloadDevkit = useCallback(async () => {
    setBusy(true);
    try {
      const bundle = await fetchStudioDevkitBundle();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `circle-devkit-${bundle.version || '0.1.0'}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        Alert.alert('DevKit', `Bundle v${bundle.version} — ${bundle.files?.length || 0} files (use desktop Studio to init workspace).`);
      }
    } catch (e) {
      Alert.alert('DevKit download failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  if (loading) {
    return (
      <SafeAreaProvider>
        <View style={[styles.root, styles.centered]}>
          <ActivityIndicator color="#38bdf8" />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <AppUiLocaleProvider>
        <GestureHandlerRootView style={styles.root}>
          <ShellThemeProvider mode="dark" preference="dark" onToggleTheme={() => {}} onSetMode={() => {}}>
            <ScrollView contentContainerStyle={styles.content}>
              <Text style={styles.title}>Circle Dev Portal</Text>
              <Text style={styles.sub}>
                Edit UI in Circle Studio desktop — live preview, Circle AI, submit for review, earn Team page credit.
              </Text>

              <View style={styles.tabs}>
                {['home', 'submissions', ...(isSuperAdmin ? ['review'] : [])].map((t) => (
                  <Pressable key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
                    <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                      {t === 'home' ? 'Home' : t === 'submissions' ? 'My work' : 'Review'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {tab === 'home' ? (
                <>
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Stack status</Text>
                    <Text style={styles.body}>
                      API: {health?.ok ? `phase ${health.phase} · :${health.sandboxPort}` : 'offline'}
                    </Text>
                    <Text style={styles.body}>Portal: :5180 · Preview: :5181 · Desktop: npm run studio</Text>
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Sign in (sandbox)</Text>
                    {sessionUserId ? (
                      <>
                        <Text style={styles.body}>
                          Signed in as {displayName} ({sessionUserId})
                        </Text>
                        <Pressable style={styles.btnGhost} onPress={() => void onLogout()}>
                          <Text style={styles.btnGhostText}>Sign out</Text>
                        </Pressable>
                      </>
                    ) : (
                      <>
                        <TextInput
                          style={styles.input}
                          value={email}
                          onChangeText={setEmail}
                          placeholder="Email"
                          placeholderTextColor="#64748b"
                          autoCapitalize="none"
                        />
                        <TextInput
                          style={styles.input}
                          value={password}
                          onChangeText={setPassword}
                          placeholder="Password"
                          placeholderTextColor="#64748b"
                          secureTextEntry
                        />
                        {authErr ? <Text style={styles.err}>{authErr}</Text> : null}
                        <Pressable style={styles.btn} onPress={() => void onLogin()} disabled={busy}>
                          <Text style={styles.btnText}>{busy ? 'Signing in…' : 'Sign in'}</Text>
                        </Pressable>
                        {DEMO_ACCOUNTS.map((a) => (
                          <Pressable
                            key={a.email}
                            style={styles.linkRow}
                            onPress={() => {
                              setEmail(a.email);
                              setPassword(a.password);
                            }}
                          >
                            <Text style={styles.linkText}>
                              {a.label}: {a.email} / {a.password}
                            </Text>
                          </Pressable>
                        ))}
                      </>
                    )}
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>DevKit</Text>
                    <Text style={styles.body}>Download the UI snapshot bundle or init workspace in Circle Studio desktop.</Text>
                    <Pressable style={styles.btn} onPress={() => void downloadDevkit()} disabled={busy}>
                      <Text style={styles.btnText}>Download DevKit JSON</Text>
                    </Pressable>
                    {isSuperAdmin ? (
                      <Pressable
                        style={styles.btnGhost}
                        onPress={() => {
                          void (async () => {
                            try {
                              await reseedStudioSandbox();
                              Alert.alert('Sandbox reseeded', 'Demo users and circles restored.');
                            } catch (e) {
                              Alert.alert('Reseed failed', e instanceof Error ? e.message : String(e));
                            }
                          })();
                        }}
                      >
                        <Text style={styles.btnGhostText}>Reseed sandbox DB</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </>
              ) : null}

              {tab === 'submissions' ? (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>My submissions</Text>
                  {!sessionUserId ? (
                    <Text style={styles.body}>Sign in to see your submissions.</Text>
                  ) : submissions.length === 0 ? (
                    <Text style={styles.body}>
                      No submissions yet. Edit files in Circle Studio desktop (Design panel) and use Submit.
                    </Text>
                  ) : (
                    submissions.map((s) => (
                      <View key={s.id} style={styles.rowCard}>
                        <Text style={styles.rowTitle}>{s.title}</Text>
                        <Text style={[styles.badge, { color: statusColor(s.status) }]}>{s.status}</Text>
                        <Text style={styles.rowHint}>{s.summary || '—'}</Text>
                        {s.review_note ? <Text style={styles.rowHint}>Note: {s.review_note}</Text> : null}
                      </View>
                    ))
                  )}
                </View>
              ) : null}

              {tab === 'review' && isSuperAdmin ? (
                <>
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>DevKit submissions</Text>
                    {reviewItems.length === 0 ? (
                      <Text style={styles.body}>No pending DevKit submissions.</Text>
                    ) : (
                      reviewItems.map((s) => (
                        <View key={s.id} style={styles.rowCard}>
                          <Text style={styles.rowTitle}>{s.title}</Text>
                          <Text style={styles.rowHint}>
                            {s.contributor_name || s.user_id} · {new Date(s.updated_at).toLocaleString()}
                          </Text>
                          <Text style={styles.rowHint}>{s.summary || '—'}</Text>
                          <View style={styles.rowActions}>
                            <Pressable style={styles.btnSmall} onPress={() => review(s.id, 'approve')}>
                              <Text style={styles.btnText}>Approve</Text>
                            </Pressable>
                            <Pressable style={styles.btnSmallGhost} onPress={() => review(s.id, 'reject')}>
                              <Text style={styles.btnGhostText}>Reject</Text>
                            </Pressable>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Virtual Circle proposals</Text>
                    {proposalItems.length === 0 ? (
                      <Text style={styles.body}>No pending Virtual Circle proposals.</Text>
                    ) : (
                      proposalItems.map((p) => (
                        <View key={p.id} style={styles.rowCard}>
                          <Text style={styles.rowTitle}>{p.title}</Text>
                          <Text style={styles.rowHint}>
                            {p.contributor_name || p.user_id}
                            {p.workspace_name ? ` · ${p.workspace_name}` : ''}
                            {' · '}
                            {new Date(p.updated_at).toLocaleString()}
                          </Text>
                          <Text style={styles.rowHint}>{p.summary || '—'}</Text>
                          <View style={styles.rowActions}>
                            <Pressable style={styles.btnSmall} onPress={() => reviewProposal(p.id, 'approve')}>
                              <Text style={styles.btnText}>Approve</Text>
                            </Pressable>
                            <Pressable style={styles.btnSmallGhost} onPress={() => reviewProposal(p.id, 'reject')}>
                              <Text style={styles.btnGhostText}>Reject</Text>
                            </Pressable>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Component submissions</Text>
                    {componentItems.length === 0 ? (
                      <Text style={styles.body}>No pending component submissions.</Text>
                    ) : (
                      componentItems.map((c) => (
                        <View key={c.id} style={styles.rowCard}>
                          <Text style={styles.rowTitle}>{c.title || `${c.section}/${c.component_id}`}</Text>
                          <Text style={styles.rowHint}>
                            {c.contributor_name || c.user_id} · {new Date(c.updated_at).toLocaleString()}
                          </Text>
                          <Text style={styles.rowHint}>{c.change_summary || '—'}</Text>
                          <View style={styles.rowActions}>
                            <Pressable style={styles.btnSmall} onPress={() => reviewComponent(c.id, 'approve')}>
                              <Text style={styles.btnText}>Approve</Text>
                            </Pressable>
                            <Pressable style={styles.btnSmallGhost} onPress={() => reviewComponent(c.id, 'reject')}>
                              <Text style={styles.btnGhostText}>Reject</Text>
                            </Pressable>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                </>
              ) : null}

            </ScrollView>
          </ShellThemeProvider>
        </GestureHandlerRootView>
      </AppUiLocaleProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0f14' },
  centered: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: 32, maxWidth: 760, alignSelf: 'center', width: '100%' },
  title: { fontSize: 28, fontWeight: '700', color: '#f8fafc', marginBottom: 8 },
  sub: { fontSize: 15, color: '#94a3b8', lineHeight: 22, marginBottom: 20 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  tabActive: { backgroundColor: '#1e293b', borderColor: '#38bdf8' },
  tabText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#38bdf8' },
  card: {
    backgroundColor: '#0f1419',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  cardTitle: { fontSize: 13, fontWeight: '600', color: '#38bdf8', marginBottom: 12, textTransform: 'uppercase' },
  body: { color: '#94a3b8', fontSize: 14, lineHeight: 20, marginBottom: 8 },
  input: {
    backgroundColor: '#070a0e',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    color: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    fontSize: 14,
  },
  err: { color: '#f87171', fontSize: 13, marginBottom: 8 },
  btn: {
    alignSelf: 'flex-start',
    backgroundColor: '#0369a1',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  btnText: { color: '#f8fafc', fontWeight: '600', fontSize: 13 },
  btnGhost: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 8,
  },
  btnGhostText: { color: '#94a3b8', fontWeight: '600', fontSize: 13 },
  linkRow: { marginTop: 8 },
  linkText: { color: '#64748b', fontSize: 12 },
  rowCard: {
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 12,
    marginTop: 12,
  },
  rowTitle: { color: '#e2e8f0', fontSize: 15, fontWeight: '600' },
  rowHint: { color: '#64748b', fontSize: 12, marginTop: 4 },
  badge: { fontSize: 12, fontWeight: '700', marginTop: 4, textTransform: 'uppercase' },
  rowActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnSmall: {
    backgroundColor: '#0369a1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  btnSmallGhost: {
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
});
