import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { SlideInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { discoverCirclesApi, type DiscoverCircle } from '../../lib/circleSpacesApi';
import type { ChatMode } from '../../lib/chatRoute';
import {
  fetchActiveDiscussionSessions,
  type ActiveDiscussionSession,
} from '../../lib/circleMessagesApi';
import { formatDiscussionTimeLeft } from '../../lib/discussionTime';
import { CirclePublicLiveTerminal } from './CirclePublicLiveTerminal';

const REMEMBER_STORAGE_KEY = 'circle_quick_menu_remembered_slugs_v1';
const MAX_DRAWER_W = 360;
/** Live redraw from `/api/circles` while this menu stays open */
const LIVE_POLL_INTERVAL_MS = 12_500;
const DISCUSSION_POLL_MS = 30_000;
const DISCUSSION_TICK_MS = 30_000;

type Props = {
  visible: boolean;
  onClose: () => void;
  darkMode: boolean;
  chatMode: ChatMode;
  roomTitle?: string | null;
  /** Open topic circles — required for pulse + remember. */
  userId?: string | null;
  /** Current circle slug when `chatMode === 'circle'`. */
  currentCircleSlug?: string | null;
  onOpenTaggedPosts: () => void;
  onOpenCircleInfo: () => void;
  onOpenSettings: () => void;
  /** Circle/group chat id — loads ongoing timed side discussions. */
  chatId?: string | null;
  onOpenDiscussion?: (session: ActiveDiscussionSession) => void;
};

function normalizeSlug(raw: string | null | undefined): string | null {
  const s = String(raw || '').trim().toLowerCase();
  return s || null;
}

async function loadRememberSlugs(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(REMEMBER_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((x) => typeof x === 'string').map((s) => s.trim().toLowerCase()).filter(Boolean)
    );
  } catch {
    return new Set();
  }
}

async function persistRememberSlugs(slugs: Set<string>) {
  try {
    await AsyncStorage.setItem(REMEMBER_STORAGE_KEY, JSON.stringify([...slugs]));
  } catch {
    /* ignore */
  }
}

export function ChatCircleQuickMenuModal({
  visible,
  onClose,
  darkMode,
  chatMode,
  roomTitle,
  userId,
  currentCircleSlug,
  onOpenTaggedPosts,
  onOpenCircleInfo,
  onOpenSettings,
  chatId,
  onOpenDiscussion,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const drawerWidth = Math.min(MAX_DRAWER_W, Math.round(winW * 0.88));

  const showCommunityRows = chatMode === 'circle' || chatMode === 'group' || chatMode === 'ai';
  const showCircleExtras = chatMode === 'circle' && !!userId;
  const normalizedSlug = normalizeSlug(currentCircleSlug);

  const palette = darkMode ? paletteDark : paletteLight;

  const contextLabel =
    chatMode === 'circle'
      ? 'Public circle'
      : chatMode === 'group'
        ? 'Group chat'
        : chatMode === 'ai'
          ? 'Assistant chat'
          : 'Conversation';

  const taggedLabel =
    chatMode === 'circle'
      ? 'Tagged posts'
      : chatMode === 'group'
        ? 'Tagged posts'
        : chatMode === 'ai'
          ? 'Tagged posts'
          : '';

  const taggedSub =
    chatMode === 'circle'
      ? 'Posts that mention this circle.'
      : chatMode === 'group'
        ? 'Posts tagged with this group.'
        : chatMode === 'ai'
          ? 'Posts linked to this chat.'
          : '';

  const [discover, setDiscover] = useState<DiscoverCircle[] | null>(null);
  const [pulseLoading, setPulseLoading] = useState(false);
  const [livePollUtc, setLivePollUtc] = useState(0);
  const [rememberSlugs, setRememberSlugs] = useState<Set<string>>(() => new Set());
  const [discussions, setDiscussions] = useState<ActiveDiscussionSession[]>([]);
  const [discussionsLoading, setDiscussionsLoading] = useState(false);
  const [discussionTick, setDiscussionTick] = useState(0);

  useEffect(() => {
    if (!visible) return;
    void loadRememberSlugs().then(setRememberSlugs);
  }, [visible]);

  useEffect(() => {
    if (!visible || chatMode !== 'circle' || !userId) {
      setDiscover(null);
      setPulseLoading(false);
      setLivePollUtc(0);
      return;
    }
    let cancelled = false;
    setPulseLoading(true);

    const applyRows = (rows: DiscoverCircle[]) => {
      if (cancelled) return;
      setDiscover(rows);
      setLivePollUtc(Date.now());
    };

    const runQuiet = () =>
      discoverCirclesApi(userId, { limit: 32 }).then(applyRows).catch(() => {
        if (!cancelled) {
          applyRows([]);
        }
      });

    discoverCirclesApi(userId, { limit: 32 })
      .then((rows) => applyRows(rows))
      .catch(() => {
        applyRows([]);
      })
      .finally(() => {
        if (!cancelled) setPulseLoading(false);
      });

    const id = setInterval(() => {
      void runQuiet();
    }, LIVE_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [visible, chatMode, userId]);

  useEffect(() => {
    if (!visible || !userId || !chatId || !onOpenDiscussion) {
      setDiscussions([]);
      setDiscussionsLoading(false);
      return;
    }
    if (chatMode !== 'circle' && chatMode !== 'group') {
      setDiscussions([]);
      return;
    }
    let cancelled = false;
    setDiscussionsLoading(true);
    const load = () =>
      fetchActiveDiscussionSessions(userId, chatId)
        .then((rows) => {
          if (!cancelled) setDiscussions(rows);
        })
        .catch(() => {
          if (!cancelled) setDiscussions([]);
        })
        .finally(() => {
          if (!cancelled) setDiscussionsLoading(false);
        });
    void load();
    const id = setInterval(() => void load(), DISCUSSION_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [visible, userId, chatId, chatMode, onOpenDiscussion]);

  useEffect(() => {
    if (!visible || discussions.length === 0) return;
    const id = setInterval(() => setDiscussionTick((n) => n + 1), DISCUSSION_TICK_MS);
    return () => clearInterval(id);
  }, [visible, discussions.length]);

  const drawerBg = palette.sheetBg;

  const pulseChartWidth = Math.max(240, drawerWidth - 28);

  const onToggleRemember = useCallback(
    (next: boolean) => {
      if (!normalizedSlug) return;
      setRememberSlugs((prev) => {
        const s = new Set(prev);
        if (next) s.add(normalizedSlug);
        else s.delete(normalizedSlug);
        void persistRememberSlugs(s);
        return s;
      });
    },
    [normalizedSlug]
  );

  const drawerFrame = useMemo(() => {
    const base = {
      backgroundColor: drawerBg,
      borderLeftColor: palette.borderHairline,
      width: drawerWidth,
      /** Padding on the shell breaks flex sizing for ScrollView on web; reserve insets inside body. */
      paddingHorizontal: 0 as const,
    };
    /** RN-web: absolute drawer must have a definite height or flex children collapse to zero. */
    if (Platform.OS === 'web') {
      return {
        ...base,
        height: Math.max(winH, 480),
        minHeight: Math.max(winH, 480),
      };
    }
    return {
      ...base,
      paddingTop: Math.max(insets.top, 14),
      paddingBottom: Math.max(12, insets.bottom + 8),
    };
  }, [drawerBg, drawerWidth, insets.bottom, insets.top, palette.borderHairline, winH]);

  if (!visible) return null;

  const remembered = normalizedSlug ? rememberSlugs.has(normalizedSlug) : false;

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <View style={styles.root} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
        <Animated.View entering={SlideInRight.duration(240)} style={[styles.drawer, drawerFrame]}>
          <View
            style={[
              styles.drawerFlexFill,
              Platform.OS === 'web' && {
                paddingTop: Math.max(insets.top, 14),
                paddingBottom: Math.max(12, insets.bottom + 8),
              },
            ]}
          >
          <View style={styles.drawerHeader}>
            <View style={styles.drawerHeaderText}>
              <Text style={[styles.contextLabel, { color: palette.caption }]}>
                Menu · <Text style={{ color: palette.text }}>{contextLabel}</Text>
              </Text>
              {roomTitle ? (
                <Text style={[styles.drawerTitle, { color: palette.text }]} numberOfLines={2}>
                  {roomTitle}
                </Text>
              ) : (
                <Text style={[styles.drawerSubtitle, { color: palette.subtle }]}>Options</Text>
              )}
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              style={({ pressed }) => [
                styles.closeBtn,
                {
                  borderColor: palette.borderHairline,
                  backgroundColor: palette.closeBg,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Close menu"
            >
              <X size={18} color={palette.caption} strokeWidth={2.2} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={[styles.scroll, Platform.OS === 'web' && styles.scrollWeb]}
            contentContainerStyle={styles.scrollContent}
            nestedScrollEnabled
            showsVerticalScrollIndicator={Platform.OS !== 'web'}
          >
            {showCommunityRows ? (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: palette.caption }]}>This space</Text>
                <MenuRow
                  label={taggedLabel}
                  sub={taggedSub}
                  onPress={() => {
                    onOpenTaggedPosts();
                    onClose();
                  }}
                  palette={palette}
                />
                {onOpenDiscussion && chatId && userId ? (
                  <View style={styles.discussionBlock}>
                    <Text style={[styles.sectionLabel, { color: palette.caption, marginTop: 8 }]}>
                      Ongoing discussions
                    </Text>
                    {discussionsLoading && discussions.length === 0 ? (
                      <View style={[styles.chartPad, styles.centerHint]}>
                        <ActivityIndicator color={palette.accentMuted} size="small" />
                      </View>
                    ) : discussions.length === 0 ? (
                      <Text style={[styles.discussionEmpty, { color: palette.subtle }]}>
                        No timed side threads right now. Quote a message and send /Rivenn open discussion to
                        start one.
                      </Text>
                    ) : (
                      discussions.map((sess, idx) => {
                        void discussionTick;
                        const left =
                          sess.endsAt > 0
                            ? formatDiscussionTimeLeft(sess.endsAt)
                            : sess.timeLeftLabel || '';
                        const isLast = idx === discussions.length - 1;
                        return (
                          <Pressable
                            key={sess.rootMessageId}
                            onPress={() => {
                              onOpenDiscussion(sess);
                              onClose();
                            }}
                            style={({ pressed }) => [
                              styles.discussionMenuRow,
                              !isLast && {
                                borderBottomWidth: StyleSheet.hairlineWidth,
                                borderBottomColor: palette.rowBorder,
                              },
                              pressed && { backgroundColor: palette.rowPress },
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={`Open discussion, ${left}`}
                          >
                            <Text style={[styles.discussionTimePrefix, { color: palette.accentMuted }]}>
                              {left || 'open'}
                            </Text>
                            <View style={styles.discussionRowBody}>
                              <Text style={[styles.rowLabel, { color: palette.text }]} numberOfLines={1}>
                                {sess.previewText}
                              </Text>
                              <Text style={[styles.rowSub, { color: palette.subtle }]} numberOfLines={1}>
                                {sess.rootSenderName} · timed side thread
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })
                    )}
                  </View>
                ) : null}
                <ComingSoonRow label="Voice rooms" sub="Drop-in rooms for this space" palette={palette} />
                <ComingSoonRow label="Video rooms" sub="Hosted video conversations" palette={palette} />
              </View>
            ) : null}

            {chatMode === 'circle' ? (
              <View style={[styles.section, showCommunityRows && styles.sectionDivider]}>
                {!showCommunityRows ? (
                  <Text style={[styles.sectionLabel, { color: palette.caption }]}>Circle</Text>
                ) : null}
                <MenuRow
                  label={Platform.OS === 'web' ? 'Circle hub page' : 'Circle details'}
                  sub={
                    Platform.OS === 'web'
                      ? 'Dedicated space: story, invites, hub link.'
                      : 'Membership, invites, limits'
                  }
                  onPress={() => {
                    onOpenCircleInfo();
                    onClose();
                  }}
                  palette={palette}
                />
              </View>
            ) : null}

            <View style={[styles.section, styles.sectionDivider]}>
              <Text style={[styles.sectionLabel, { color: palette.caption }]}>App</Text>
              <MenuRow
                label="Settings"
                sub="Appearance, translation, session"
                onPress={() => {
                  onOpenSettings();
                  onClose();
                }}
                palette={palette}
                isSeparator={false}
              />
            </View>

            {showCircleExtras ? (
              <View style={[styles.section, styles.sectionDivider]}>
                <Text style={[styles.sectionLabel, { color: palette.caption }]}>Public circles · live</Text>
                {normalizedSlug ? (
                  <View
                    style={[
                      styles.rememberRow,
                      {
                        borderColor: palette.rowBorder,
                        backgroundColor: palette.subtleBg,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={[styles.rememberTitle, { color: palette.text }]}>Bookmark this circle</Text>
                      <Text style={[styles.rememberBody, { color: palette.subtle }]}>
                        Quick access later from circles you follow.
                      </Text>
                    </View>
                    <Switch
                      value={remembered}
                      onValueChange={onToggleRemember}
                      accessibilityLabel="Bookmark this circle"
                      trackColor={{ false: palette.trackOff, true: palette.trackOn }}
                      thumbColor="#fff"
                      ios_backgroundColor={palette.trackOff}
                    />
                  </View>
                ) : null}

                {pulseLoading && !livePollUtc ? (
                  <View style={[styles.chartPad, styles.centerHint]}>
                    <ActivityIndicator color={palette.accentMuted} />
                    <Text style={[styles.chartHint, { color: palette.subtle }]}>Fetching circle directory…</Text>
                  </View>
                ) : discover != null && discover.length > 0 && livePollUtc > 0 ? (
                  <View style={styles.chartWrap}>
                    <CirclePublicLiveTerminal
                      discover={discover}
                      pinnedSlug={normalizedSlug}
                      chartWidth={pulseChartWidth}
                      darkMode={darkMode}
                      livePollUtc={livePollUtc}
                    />
                  </View>
                ) : (
                  <View style={[styles.chartPad]}>
                    <Text style={[styles.chartHint, { color: palette.subtle }]}>
                      No public circle listings returned yet — check your connection or try again shortly.
                    </Text>
                  </View>
                )}
              </View>
            ) : null}
          </ScrollView>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const paletteLight = {
  sheetBg: '#f8fafc',
  borderHairline: 'rgba(71, 85, 105, 0.12)',
  caption: '#64748b',
  text: '#0f172a',
  subtle: '#64748b',
  accentMuted: '#0ea5e9',
  subtleBg: 'rgba(15, 23, 42, 0.035)',
  rowBorder: 'rgba(71, 85, 105, 0.1)',
  rowPress: 'rgba(241, 245, 249, 1)',
  closeBg: 'rgba(148, 163, 184, 0.12)',
  trackOff: 'rgba(148, 163, 184, 0.45)',
  trackOn: 'rgba(14, 165, 233, 0.92)',
};

const paletteDark = {
  sheetBg: '#0b1222',
  borderHairline: 'rgba(148, 163, 184, 0.18)',
  caption: '#94a3b8',
  text: '#e2e8f0',
  subtle: '#94a3b8',
  accentMuted: '#38bdf8',
  subtleBg: 'rgba(248, 250, 252, 0.05)',
  rowBorder: 'rgba(148, 163, 184, 0.12)',
  rowPress: 'rgba(148, 163, 184, 0.1)',
  closeBg: 'rgba(248, 250, 252, 0.06)',
  trackOff: 'rgba(148, 163, 184, 0.28)',
  trackOn: 'rgba(56, 189, 248, 0.75)',
};

type PalLight = typeof paletteLight;
type PalDark = typeof paletteDark;
type Pal = PalLight | PalDark;

function MenuRow({
  label,
  sub,
  onPress,
  palette,
  isSeparator = true,
}: {
  label: string;
  sub: string;
  onPress: () => void;
  palette: Pal;
  isSeparator?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        isSeparator && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.rowBorder },
        pressed && { backgroundColor: palette.rowPress },
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={[styles.rowLabel, { color: palette.text }]}>{label}</Text>
      <Text style={[styles.rowSub, { color: palette.subtle }]} numberOfLines={2}>
        {sub}
      </Text>
    </Pressable>
  );
}

function ComingSoonRow({ label, sub, palette }: { label: string; sub: string; palette: Pal }) {
  return (
    <View
      style={[
        styles.menuRowStatic,
        { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.rowBorder },
      ]}
      accessibilityRole="text"
      accessibilityLabel={`${label}. Coming soon.`}
    >
      <Text style={[styles.rowLabelMuted, { color: palette.text, opacity: 0.78 }]}>{label}</Text>
      <View style={styles.comingSoonFoot}>
        <Text style={[styles.rowSubMuted, { color: palette.subtle }]}>{sub}</Text>
        <Text style={[styles.soonTag, { color: palette.subtle }]}>Soon</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.48)',
  },
  drawer: {
    flexDirection: 'column',
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
    overflow: 'hidden',
    ...Platform.select({
      web: {
        boxShadow: '-4px 0 24px rgba(2, 6, 23, 0.18)',
      },
      default: {
        shadowColor: '#020617',
        shadowOpacity: 0.35,
        shadowRadius: 16,
        shadowOffset: { width: -4, height: 0 },
        elevation: 22,
      },
    }),
  },
  drawerFlexFill: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'column',
    width: '100%',
    ...(Platform.OS === 'web' ? ({ alignSelf: 'stretch', maxWidth: '100%' } as const) : {}),
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flexShrink: 0,
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.22)',
  },
  drawerHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  contextLabel: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.2,
    lineHeight: 18,
  },
  drawerTitle: {
    marginTop: 6,
    fontSize: 19,
    fontWeight: '600',
    letterSpacing: -0.25,
    lineHeight: 25,
    fontVariant: Platform.select({ ios: ['proportional-nums'], default: undefined }),
  },
  drawerSubtitle: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 20,
  },
  closeBtn: {
    marginTop: 1,
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scroll: {
    flex: 1,
    minHeight: 0,
    alignSelf: 'stretch',
    width: '100%',
  },
  scrollWeb: {
    overscrollBehavior: 'contain',
  },
  scrollContent: {
    paddingBottom: 20,
    flexGrow: Platform.OS === 'web' ? 0 : 1,
  },
  section: {
    paddingHorizontal: 6,
    paddingTop: 4,
  },
  sectionDivider: {
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.15)',
    paddingTop: 12,
    marginHorizontal: 12,
  },
  sectionLabel: {
    fontSize: 11,
    letterSpacing: 0.06,
    fontWeight: '600',
    textTransform: 'none',
    marginBottom: 5,
    marginHorizontal: 10,
    opacity: 0.88,
  },
  discussionBlock: {
    marginTop: 4,
    marginBottom: 4,
  },
  discussionEmpty: {
    fontSize: 12,
    lineHeight: 17,
    marginHorizontal: 12,
    marginBottom: 10,
    opacity: 0.92,
  },
  discussionTimePrefix: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
    fontVariant: Platform.select({ ios: ['tabular-nums'], default: undefined }),
    minWidth: 72,
    marginRight: 10,
    lineHeight: 18,
  },
  discussionRowBody: {
    flex: 1,
    minWidth: 0,
  },
  discussionMenuRow: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginHorizontal: 4,
    marginBottom: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  menuRow: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginHorizontal: 4,
    marginBottom: 0,
  },
  menuRowStatic: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginHorizontal: 4,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.15,
    lineHeight: 20,
  },
  rowSub: {
    fontSize: 13,
    fontWeight: '400',
    marginTop: 4,
    lineHeight: 18,
  },
  rowLabelMuted: {
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: -0.05,
    lineHeight: 19,
  },
  rowSubMuted: {
    fontSize: 12,
    fontWeight: '400',
    flex: 1,
    paddingRight: 8,
    lineHeight: 16,
    marginTop: 3,
    opacity: 0.92,
  },
  comingSoonFoot: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
    width: '100%',
  },
  soonTag: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
    opacity: 0.75,
    marginTop: 1,
    flexShrink: 0,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 4,
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rememberTitle: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.08,
    lineHeight: 19,
  },
  rememberBody: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
    marginTop: 3,
    opacity: 0.94,
  },
  chartWrap: {
    alignItems: 'stretch',
    marginHorizontal: 2,
    marginTop: 2,
    marginBottom: 8,
  },
  chartPad: {
    marginHorizontal: 10,
    marginTop: 4,
    marginBottom: 8,
    paddingVertical: 10,
    paddingHorizontal: 4,
    minHeight: 56,
  },
  chartHint: {
    fontSize: 11,
    fontWeight: '400',
    lineHeight: 16,
    marginTop: 8,
    marginHorizontal: 4,
    opacity: 0.9,
  },
  centerHint: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
