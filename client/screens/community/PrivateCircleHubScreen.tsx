import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowLeft,
  Bot,
  Calendar,
  Crown,
  FileText,
  Hash,
  Image as ImageIcon,
  Mic,
  Plus,
  Settings,
  Users,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PrivateCircleChannelAdmin from '../../components/community/PrivateCircleChannelAdmin';
import PrivateCircleEmbeddedChat from '../../components/community/PrivateCircleEmbeddedChat';
import PrivateCircleMediaGrid from '../../components/community/PrivateCircleMediaGrid';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { HUB_TABS, ROLE_LABELS } from '../../lib/community/constants';
import {
  applyPrivateCircleUpgradeApi,
  createPrivateCircleEventApi,
  createPrivateCircleNoteApi,
  fetchPrivateCircleContextApi,
  listPrivateCircleEventsApi,
  listPrivateCircleMembersApi,
  listPrivateCircleNotesApi,
  setPrivateCircleMemberRoleApi,
  startPrivateCircleVoiceRoomApi,
} from '../../lib/community/privateCirclesApi';
import type {
  PrivateCircleChannel,
  PrivateCircleContext,
  PrivateCircleEvent,
  PrivateCircleHubTab,
  PrivateCircleMember,
  PrivateCircleNote,
  PrivateCircleRoleKey,
} from '../../lib/community/types';
import { addPrivateCircleEventToDeviceCalendar } from '../../lib/circleCalendar';
import { radius, spacing } from '../../src/shared/theme/tokens';
import { CircleLiveRoomPanel, useCircleLiveRoomContext } from '../../src/rooms';

type Props = {
  privateCircleId: string;
  userId: string | null;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  onBack: () => void;
  onOpenChannelChat?: (chatId: string, channelTitle: string) => void;
  onOpenVoiceRoom?: (roomId: string) => void;
  onOpenUserProfile?: (userId: string) => void;
};

const TAB_ICONS: Record<PrivateCircleHubTab, React.ComponentType<{ size?: number; color?: string }>> = {
  chat: Hash,
  members: Users,
  media: ImageIcon,
  voice: Mic,
  events: Calendar,
  ai: Bot,
  notes: FileText,
  settings: Settings,
};

const ADMIN_ROLES = new Set(['owner', 'co_owner', 'admin', 'moderator']);

export default function PrivateCircleHubScreen({
  privateCircleId,
  userId,
  darkMode = false,
  onToggleTheme,
  onBack,
  onOpenChannelChat,
  onOpenVoiceRoom,
  onOpenUserProfile,
}: Props) {
  const { theme } = useShellTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<PrivateCircleHubTab>('chat');
  const [ctx, setCtx] = useState<PrivateCircleContext | null>(null);
  const [activeChannel, setActiveChannel] = useState<PrivateCircleChannel | null>(null);
  const [members, setMembers] = useState<PrivateCircleMember[]>([]);
  const [events, setEvents] = useState<PrivateCircleEvent[]>([]);
  const [notes, setNotes] = useState<PrivateCircleNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const { enterVoiceRoomById } = useCircleLiveRoomContext();
  const [upgradeBusy, setUpgradeBusy] = useState(false);
  const [eventModal, setEventModal] = useState(false);
  const [noteModal, setNoteModal] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [roleTarget, setRoleTarget] = useState<PrivateCircleMember | null>(null);

  const canAdmin = useMemo(
    () => Boolean(ctx?.viewerRole && ADMIN_ROLES.has(ctx.viewerRole)),
    [ctx?.viewerRole]
  );

  const load = useCallback(async () => {
    if (!userId) return;
    setErr(null);
    setLoading(true);
    try {
      const context = await fetchPrivateCircleContextApi(userId, privateCircleId);
      setCtx(context);
      const general = context.channels.find((c) => c.channelKind === 'general') ?? context.channels[0];
      setActiveChannel((prev) => prev ?? general ?? null);
      if (tab === 'members') setMembers(await listPrivateCircleMembersApi(userId, privateCircleId));
      if (tab === 'events') setEvents(await listPrivateCircleEventsApi(userId, privateCircleId));
      if (tab === 'notes') setNotes(await listPrivateCircleNotesApi(userId, privateCircleId));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [userId, privateCircleId, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!userId || loading) return;
    if (tab === 'members') {
      void listPrivateCircleMembersApi(userId, privateCircleId).then(setMembers).catch(() => {});
    } else if (tab === 'events') {
      void listPrivateCircleEventsApi(userId, privateCircleId).then(setEvents).catch(() => {});
    } else if (tab === 'notes') {
      void listPrivateCircleNotesApi(userId, privateCircleId).then(setNotes).catch(() => {});
    }
  }, [tab, userId, privateCircleId, loading]);

  const onStartVoice = useCallback(async () => {
    if (!userId || !ctx?.voiceRoomsEnabled) return;
    setVoiceBusy(true);
    try {
      const { roomId } = await startPrivateCircleVoiceRoomApi(userId, privateCircleId, {
        kind: 'voice',
        title: ctx.title,
      });
      await enterVoiceRoomById(roomId, {
        circleId: ctx.communityCircleId || privateCircleId,
        title: ctx.title,
        kind: 'voice',
      });
      onOpenVoiceRoom?.(roomId);
    } catch (e) {
      Alert.alert('Voice room', e instanceof Error ? e.message : 'Could not start room');
    } finally {
      setVoiceBusy(false);
    }
  }, [userId, ctx, privateCircleId, enterVoiceRoomById, onOpenVoiceRoom]);

  const onUpgrade = useCallback(async () => {
    if (!userId || !ctx?.canUpgrade) return;
    setUpgradeBusy(true);
    try {
      await applyPrivateCircleUpgradeApi(userId, privateCircleId);
      Alert.alert(
        'Upgrade submitted',
        'Your application to become a Public Circle is under review.'
      );
      void load();
    } catch (e) {
      Alert.alert('Upgrade', e instanceof Error ? e.message : 'Not eligible yet');
    } finally {
      setUpgradeBusy(false);
    }
  }, [userId, ctx?.canUpgrade, privateCircleId, load]);

  const submitEvent = useCallback(async () => {
    if (!userId || !eventTitle.trim()) return;
    try {
      await createPrivateCircleEventApi(userId, privateCircleId, {
        title: eventTitle.trim(),
        startsAt: Date.now() + 86400000,
      });
      setEventModal(false);
      setEventTitle('');
      setEvents(await listPrivateCircleEventsApi(userId, privateCircleId));
    } catch (e) {
      Alert.alert('Event', e instanceof Error ? e.message : 'Failed');
    }
  }, [userId, privateCircleId, eventTitle]);

  const submitNote = useCallback(async () => {
    if (!userId || !noteBody.trim()) return;
    try {
      await createPrivateCircleNoteApi(userId, privateCircleId, {
        title: noteTitle.trim(),
        body: noteBody.trim(),
      });
      setNoteModal(false);
      setNoteTitle('');
      setNoteBody('');
      setNotes(await listPrivateCircleNotesApi(userId, privateCircleId));
    } catch (e) {
      Alert.alert('Note', e instanceof Error ? e.message : 'Failed');
    }
  }, [userId, privateCircleId, noteTitle, noteBody]);

  const assignRole = useCallback(
    async (roleKey: PrivateCircleRoleKey) => {
      if (!userId || !roleTarget) return;
      try {
        await setPrivateCircleMemberRoleApi(userId, privateCircleId, roleTarget.userId, roleKey);
        setRoleTarget(null);
        setMembers(await listPrivateCircleMembersApi(userId, privateCircleId));
      } catch (e) {
        Alert.alert('Role', e instanceof Error ? e.message : 'Failed');
      }
    },
    [userId, roleTarget, privateCircleId]
  );

  if (loading && !ctx) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  if (err && !ctx) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.errorText }}>{err}</Text>
        <Pressable onPress={() => void load()} style={{ marginTop: spacing.lg }}>
          <Text style={{ color: theme.accent, fontWeight: '600' }}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (!ctx) return null;

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable onPress={onBack} hitSlop={12}>
          <ArrowLeft size={24} color={theme.text} />
        </Pressable>
        <View style={styles.topBarMeta}>
          <Text style={[styles.communityId, { color: theme.textMuted }]}>{ctx.communityCircleId}</Text>
          <Text style={[styles.topTitle, { color: theme.text }]} numberOfLines={1}>
            {ctx.title}
          </Text>
        </View>
        <View style={[styles.memberPill, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Users size={14} color={theme.accent} />
          <Text style={[styles.memberPillText, { color: theme.text }]}>{ctx.memberCount}</Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.tabBar, { borderBottomColor: theme.border }]}
        contentContainerStyle={styles.tabBarInner}
      >
        {HUB_TABS.map((t) => {
          const Icon = TAB_ICONS[t.id];
          const active = tab === t.id;
          return (
            <Pressable key={t.id} onPress={() => setTab(t.id)} style={styles.tabItem}>
              <Icon size={16} color={active ? theme.accent : theme.textMuted} />
              <Text
                style={[
                  styles.tabLabel,
                  { color: active ? theme.accent : theme.textMuted, fontWeight: active ? '700' : '500' },
                ]}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.body}>
        {tab === 'chat' && (
          <View style={styles.chatSplit}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.channelStrip, { borderBottomColor: theme.border }]}
              contentContainerStyle={{ paddingHorizontal: spacing.md, gap: spacing.sm }}
            >
              {ctx.channels.map((ch) => {
                const active = activeChannel?.id === ch.id;
                return (
                  <Pressable
                    key={ch.id}
                    onPress={() => setActiveChannel(ch)}
                    style={[
                      styles.channelChip,
                      {
                        borderColor: active ? theme.accent : theme.border,
                        backgroundColor: active ? `${theme.accent}18` : theme.surface,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.text, fontWeight: active ? '700' : '500', fontSize: 13 }}>
                      {ch.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <PrivateCircleEmbeddedChat
              chatId={activeChannel?.chatId ?? null}
              darkMode={darkMode}
              onToggleTheme={onToggleTheme}
              onOpenUserProfile={onOpenUserProfile}
            />
          </View>
        )}

        {tab === 'members' && (
          <FlatList
            data={members}
            keyExtractor={(m) => m.userId}
            contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 40 }}
            renderItem={({ item }) => (
              <Pressable
                onLongPress={() => (canAdmin ? setRoleTarget(item) : undefined)}
                style={[styles.memberRow, { borderColor: theme.border }]}
              >
                <View style={[styles.memberAvatar, { backgroundColor: theme.surface }]}>
                  <Text style={{ color: theme.accent, fontWeight: '700' }}>
                    {(item.displayName[0] || '?').toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.memberName, { color: theme.text }]}>{item.displayName}</Text>
                  {item.circleId ? (
                    <Text style={[styles.memberSub, { color: theme.textMuted }]}>@{item.circleId}</Text>
                  ) : null}
                </View>
                <View style={[styles.roleBadge, { backgroundColor: `${theme.accent}18` }]}>
                  <Text style={[styles.roleBadgeText, { color: theme.accent }]}>
                    {ROLE_LABELS[item.roleKey] || item.roleKey}
                  </Text>
                </View>
              </Pressable>
            )}
          />
        )}

        {tab === 'media' && userId ? (
          <PrivateCircleMediaGrid
            userId={userId}
            privateCircleId={privateCircleId}
            onOpenChat={(chatId) => {
              const ch = ctx.channels.find((c) => c.chatId === chatId);
              if (ch) {
                setActiveChannel(ch);
                setTab('chat');
              }
            }}
          />
        ) : null}

        {tab === 'voice' && (
          <View style={[styles.placeholderTab, { paddingBottom: insets.bottom }]}>
            <Mic size={40} color={theme.accent} />
            <Text style={[styles.placeholderTitle, { color: theme.text }]}>Voice lounge</Text>
            <Text style={[styles.placeholderSub, { color: theme.textMuted }]}>
              Speaker roles, listener mode, raise hand, and live captions-ready architecture.
            </Text>
            {ctx?.communityCircleId ? (
              <View style={{ width: '100%', maxWidth: 420, marginBottom: 12 }}>
                <CircleLiveRoomPanel
                  circleId={ctx.communityCircleId}
                  circleTitle={ctx.title}
                  isMember
                />
              </View>
            ) : null}
            {ctx.voiceRoomsEnabled ? (
              <Pressable
                onPress={() => void onStartVoice()}
                disabled={voiceBusy}
                style={[styles.voiceCta, { backgroundColor: theme.accent }]}
              >
                {voiceBusy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.voiceCtaText}>Start voice room</Text>
                )}
              </Pressable>
            ) : null}
          </View>
        )}

        {tab === 'events' && (
          <>
            {canAdmin ? (
              <Pressable
                onPress={() => setEventModal(true)}
                style={[styles.fabRow, { borderColor: theme.border }]}
              >
                <Plus size={18} color={theme.accent} />
                <Text style={{ color: theme.accent, fontWeight: '600' }}>Schedule event</Text>
              </Pressable>
            ) : null}
            <FlatList
              data={events}
              keyExtractor={(e) => e.id}
              ListEmptyComponent={
                <Text style={[styles.empty, { color: theme.textMuted }]}>No upcoming events</Text>
              }
              contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 40 }}
              renderItem={({ item }) => (
                <View style={[styles.eventCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Calendar size={18} color={theme.accent} />
                  <View style={{ flex: 1, marginLeft: spacing.md }}>
                    <Text style={[styles.eventTitle, { color: theme.text }]}>{item.title}</Text>
                    <Text style={[styles.eventSub, { color: theme.textMuted }]}>
                      {new Date(item.startsAt).toLocaleString()}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add to calendar"
                    onPress={() => void addPrivateCircleEventToDeviceCalendar(item)}
                    style={[styles.eventAddCal, { borderColor: theme.border }]}
                  >
                    <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '600' }}>Add</Text>
                  </Pressable>
                </View>
              )}
            />
          </>
        )}

        {tab === 'ai' && (
          <View style={[styles.placeholderTab, { paddingBottom: insets.bottom }]}>
            <Bot size={40} color={theme.accent} />
            <Text style={[styles.placeholderTitle, { color: theme.text }]}>AI assistant</Text>
            <Text style={[styles.placeholderSub, { color: theme.textMuted }]}>
              Translation, summaries, and language help — assist-only, never auto-punish.
            </Text>
            <Pressable
              onPress={() => {
                const aiCh = ctx.channels.find((c) => c.channelKind === 'ai');
                if (aiCh) {
                  setActiveChannel(aiCh);
                  setTab('chat');
                }
              }}
              style={[styles.voiceCta, { backgroundColor: theme.accent }]}
            >
              <Text style={styles.voiceCtaText}>Open AI channel</Text>
            </Pressable>
          </View>
        )}

        {tab === 'notes' && (
          <>
            <Pressable
              onPress={() => setNoteModal(true)}
              style={[styles.fabRow, { borderColor: theme.border }]}
            >
              <Plus size={18} color={theme.accent} />
              <Text style={{ color: theme.accent, fontWeight: '600' }}>Add note</Text>
            </Pressable>
            <FlatList
              data={notes}
              keyExtractor={(n) => n.id}
              contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 40 }}
              renderItem={({ item }) => (
                <View style={[styles.noteCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={[styles.noteTitle, { color: theme.text }]}>{item.title || 'Note'}</Text>
                  <Text style={[styles.noteBody, { color: theme.textSecondary }]} numberOfLines={6}>
                    {item.body}
                  </Text>
                </View>
              )}
            />
          </>
        )}

        {tab === 'settings' && userId && (
          <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 40 }}>
            {ctx.canUpgrade || ctx.upgradeEligible ? (
              <Pressable
                onPress={() => void onUpgrade()}
                disabled={upgradeBusy || !ctx.canUpgrade}
                style={[styles.upgradeBtn, { backgroundColor: ctx.canUpgrade ? theme.accent : theme.surface }]}
              >
                <Crown size={20} color={ctx.canUpgrade ? '#fff' : theme.textMuted} />
                <Text style={{ color: ctx.canUpgrade ? '#fff' : theme.text, fontWeight: '700', marginLeft: 8 }}>
                  Apply for Public Circle
                </Text>
              </Pressable>
            ) : null}
            <Text style={[styles.settingsSection, { color: theme.textMuted, marginTop: spacing.xl }]}>
              CHANNEL ADMIN
            </Text>
            <PrivateCircleChannelAdmin
              userId={userId}
              privateCircleId={privateCircleId}
              channels={ctx.channels}
              canAdmin={canAdmin}
              onUpdated={() => void load()}
            />
          </ScrollView>
        )}
      </View>

      <Modal visible={eventModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>New event</Text>
            <TextInput
              value={eventTitle}
              onChangeText={setEventTitle}
              placeholder="Event title"
              placeholderTextColor={theme.textMuted}
              style={[styles.modalInput, { color: theme.text, borderColor: theme.border }]}
            />
            <Pressable onPress={() => void submitEvent()} style={[styles.modalBtn, { backgroundColor: theme.accent }]}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Create</Text>
            </Pressable>
            <Pressable onPress={() => setEventModal(false)}>
              <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 12 }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={noteModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>New note</Text>
            <TextInput
              value={noteTitle}
              onChangeText={setNoteTitle}
              placeholder="Title (optional)"
              placeholderTextColor={theme.textMuted}
              style={[styles.modalInput, { color: theme.text, borderColor: theme.border }]}
            />
            <TextInput
              value={noteBody}
              onChangeText={setNoteBody}
              placeholder="Note body"
              multiline
              placeholderTextColor={theme.textMuted}
              style={[styles.modalInput, styles.modalArea, { color: theme.text, borderColor: theme.border }]}
            />
            <Pressable onPress={() => void submitNote()} style={[styles.modalBtn, { backgroundColor: theme.accent }]}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Save</Text>
            </Pressable>
            <Pressable onPress={() => setNoteModal(false)}>
              <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 12 }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(roleTarget)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Set role</Text>
            {(['moderator', 'admin', 'vip_member', 'verified_member', 'muted_member'] as PrivateCircleRoleKey[]).map(
              (rk) => (
                <Pressable key={rk} onPress={() => void assignRole(rk)} style={styles.rolePick}>
                  <Text style={{ color: theme.text }}>{ROLE_LABELS[rk] || rk}</Text>
                </Pressable>
              )
            )}
            <Pressable onPress={() => setRoleTarget(null)}>
              <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 12 }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
  topBarMeta: { flex: 1 },
  communityId: { fontSize: 11, fontWeight: '600' },
  topTitle: { fontSize: 17, fontWeight: '700' },
  memberPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  memberPillText: { fontSize: 13, fontWeight: '700' },
  tabBar: { maxHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  tabBarInner: { paddingHorizontal: spacing.sm, alignItems: 'center' },
  tabItem: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, alignItems: 'center' },
  tabLabel: { fontSize: 11, marginTop: 2 },
  body: { flex: 1 },
  chatSplit: { flex: 1 },
  channelStrip: { maxHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth },
  channelChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    alignSelf: 'center',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberName: { fontSize: 15, fontWeight: '600' },
  memberSub: { fontSize: 12, marginTop: 2 },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm },
  roleBadgeText: { fontSize: 11, fontWeight: '700' },
  placeholderTab: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing['2xl'] },
  placeholderTitle: { fontSize: 18, fontWeight: '700', marginTop: spacing.lg },
  placeholderSub: { fontSize: 14, textAlign: 'center', marginTop: spacing.sm, lineHeight: 20 },
  voiceCta: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing['2xl'],
    paddingVertical: 14,
    borderRadius: radius.full,
    minWidth: 180,
    alignItems: 'center',
  },
  voiceCtaText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  eventCard: {
    flexDirection: 'row',
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  eventTitle: { fontSize: 16, fontWeight: '600' },
  eventSub: { fontSize: 12, marginTop: 2 },
  eventAddCal: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    alignSelf: 'center',
  },
  noteCard: { padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, marginBottom: spacing.sm },
  noteTitle: { fontSize: 16, fontWeight: '700' },
  noteBody: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  empty: { textAlign: 'center', padding: spacing['2xl'] },
  settingsSection: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, marginBottom: spacing.sm },
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.lg,
  },
  fabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: { borderRadius: radius.xl, padding: spacing.xl },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: spacing.md },
  modalInput: { borderWidth: 1, borderRadius: radius.lg, padding: 12, marginBottom: spacing.md },
  modalArea: { minHeight: 100, textAlignVertical: 'top' },
  modalBtn: { padding: 14, borderRadius: radius.lg, alignItems: 'center' },
  rolePick: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
});
