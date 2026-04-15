import { Calendar, Lock, Mic, Pin, Radio, ShieldCheck } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
export type CommunityTabId = 'pins' | 'rooms' | 'people' | 'events';

export type CommunityContextDrawerProps = {
  visible: boolean;
  onClose: () => void;
  /**
   * Pixels from the bottom of the host reserved for an inline composer. Use `0` when the input
   * bar is hidden so the sheet and backdrop sit flush (`bottom: 0`) and cover that strip.
   */
  typingAreaFromBottom: number;
  darkMode?: boolean;
  /** Shown in People tab header / context */
  circleTitle?: string;
  memberCount?: number | null;
  /** Top status strip */
  userPresence?: 'online' | 'away';
  /** When true, shows lock + “encrypted” hint */
  encryptionEnabled?: boolean;
  /** Short label for the active-event pill; null hides the banner */
  activeEventLabel?: string | null;
};

const TABS: { id: CommunityTabId; label: string }[] = [
  { id: 'pins', label: 'Pins' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'people', label: 'People' },
  { id: 'events', label: 'Events' },
];

type MockPin = { id: string; author: string; preview: string; pinnedAt: string };
type MockRoom = { id: string; title: string; live: boolean; participants: string[] };
type MockMember = { id: string; name: string; subtitle: string; online: boolean };

const MOCK_PINS: MockPin[] = [
  { id: 'p1', author: 'Circle Team', preview: 'Welcome — read the guidelines before your first post.', pinnedAt: 'Today' },
  { id: 'p2', author: 'Mods', preview: 'Weekly voice hangout moved to Saturday 8pm.', pinnedAt: 'Yesterday' },
  { id: 'p3', author: 'Alex', preview: 'Resource list for new members (updated).', pinnedAt: 'Mon' },
];

const MOCK_ROOMS: MockRoom[] = [
  {
    id: 'r1',
    title: 'General voice',
    live: true,
    participants: ['A', 'B', 'C', 'D', 'E'],
  },
  {
    id: 'r2',
    title: 'After hours',
    live: true,
    participants: ['M', 'K'],
  },
  {
    id: 'r3',
    title: 'Study room',
    live: false,
    participants: [],
  },
];

function buildMockPeople(circleTitle: string | undefined, memberCount: number | null | undefined): MockMember[] {
  const base = circleTitle?.trim() || 'This Circle';
  const n = typeof memberCount === 'number' && memberCount > 0 ? Math.min(memberCount, 12) : 8;
  const names = ['River', 'Jordan', 'Sam', 'Taylor', 'Casey', 'Morgan', 'Riley', 'Quinn', 'Avery', 'Sky', 'Noor', 'Lee'];
  return names.slice(0, n).map((name, i) => ({
    id: `m${i}`,
    name,
    subtitle: i === 0 ? `Host · ${base}` : `Member · ${base}`,
    online: i !== 4 && i !== 7,
  }));
}

const LIGHT = {
  bg: '#f8fafc',
  surface: '#ffffff',
  border: 'rgba(15, 23, 42, 0.08)',
  text: '#0f172a',
  textMuted: '#64748b',
  tabInactive: '#94a3b8',
  tabActive: '#0284c7',
  tabActiveBg: 'rgba(2, 132, 199, 0.12)',
  pill: '#e0f2fe',
  pillText: '#0369a1',
  eventBg: '#fef3c7',
  eventText: '#92400e',
  online: '#22c55e',
  away: '#f59e0b',
  pinRow: '#f1f5f9',
};

const DARK = {
  bg: '#0f172a',
  surface: '#1e293b',
  border: 'rgba(148, 163, 184, 0.15)',
  text: '#f8fafc',
  textMuted: '#94a3b8',
  tabInactive: '#64748b',
  tabActive: '#22d3ee',
  tabActiveBg: 'rgba(34, 211, 238, 0.14)',
  pill: 'rgba(34, 211, 238, 0.12)',
  pillText: '#a5f3fc',
  eventBg: 'rgba(251, 191, 36, 0.12)',
  eventText: '#fcd34d',
  online: '#4ade80',
  away: '#fbbf24',
  pinRow: 'rgba(30, 41, 59, 0.9)',
};

export function CommunityContextDrawer({
  visible,
  onClose,
  typingAreaFromBottom,
  darkMode = false,
  circleTitle,
  memberCount,
  userPresence = 'online',
  encryptionEnabled = true,
  activeEventLabel,
}: CommunityContextDrawerProps) {
  const { height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const c = darkMode ? DARK : LIGHT;
  /** 0 = flush to bottom of host (composer hidden); reserve lifts sheet above an inline typing bar. */
  const bottomReserve = Math.max(0, typingAreaFromBottom);
  const sheetBottomPadding = bottomReserve === 0 ? Math.max(insets.bottom, 12) : 12;

  const drawerHeight = useMemo(() => {
    const pct = Math.round(screenH * 0.4);
    return Math.max(300, Math.min(pct, 420));
  }, [screenH]);

  const [modalShown, setModalShown] = useState(visible);
  const progress = useSharedValue(0);
  const [tab, setTab] = useState<CommunityTabId>('pins');

  const mockPeople = useMemo(
    () => buildMockPeople(circleTitle, memberCount),
    [circleTitle, memberCount]
  );

  useEffect(() => {
    if (visible) {
      Keyboard.dismiss();
      setModalShown(true);
    }
  }, [visible]);

  useEffect(() => {
    if (!modalShown) return;
    if (visible) {
      progress.value = withTiming(1, {
        duration: 280,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      progress.value = withTiming(
        0,
        { duration: 220, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) {
            runOnJS(setModalShown)(false);
          }
        }
      );
    }
  }, [visible, modalShown]);

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * drawerHeight }],
  }));

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value * 0.5,
  }));

  const renderPin = useCallback(
    ({ item }: { item: MockPin }) => (
      <View style={[styles.pinRow, { backgroundColor: c.pinRow, borderColor: c.border }]}>
        <View style={[styles.pinIconWrap, { backgroundColor: c.tabActiveBg }]}>
          <Pin size={16} color={c.tabActive} strokeWidth={2.2} />
        </View>
        <View style={styles.pinBody}>
          <Text style={[styles.pinAuthor, { color: c.text }]} numberOfLines={1}>
            {item.author}
          </Text>
          <Text style={[styles.pinPreview, { color: c.textMuted }]} numberOfLines={2}>
            {item.preview}
          </Text>
        </View>
        <Text style={[styles.pinMeta, { color: c.textMuted }]}>{item.pinnedAt}</Text>
      </View>
    ),
    [c]
  );

  const renderMember = useCallback(
    ({ item }: { item: MockMember }) => (
      <View style={[styles.memberRow, { borderBottomColor: c.border }]}>
        <View style={[styles.memberAvatar, { backgroundColor: c.tabActiveBg }]}>
          <Text style={[styles.memberAvatarText, { color: c.tabActive }]}>{item.name.charAt(0)}</Text>
        </View>
        <View style={styles.memberBody}>
          <Text style={[styles.memberName, { color: c.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[styles.memberSub, { color: c.textMuted }]} numberOfLines={1}>
            {item.subtitle}
          </Text>
        </View>
        <View
          style={[
            styles.presenceDot,
            { backgroundColor: item.online ? c.online : c.textMuted, opacity: item.online ? 1 : 0.45 },
          ]}
        />
      </View>
    ),
    [c]
  );

  const roomsBlock = (
    <ScrollView
      style={styles.scrollFlex}
      contentContainerStyle={styles.roomsScrollContent}
      showsVerticalScrollIndicator={false}
    >
      {MOCK_ROOMS.map((room) => (
        <TouchableOpacity
          key={room.id}
          activeOpacity={0.75}
          style={[styles.roomCard, { backgroundColor: c.surface, borderColor: c.border }]}
        >
          <View style={styles.roomCardTop}>
            <View style={styles.roomTitleRow}>
              {room.live ? (
                <Radio size={16} color={c.tabActive} strokeWidth={2.2} />
              ) : (
                <Mic size={16} color={c.textMuted} strokeWidth={2} />
              )}
              <Text style={[styles.roomTitle, { color: c.text }]} numberOfLines={1}>
                {room.title}
              </Text>
            </View>
            <Text style={[styles.roomBadge, { color: room.live ? c.tabActive : c.textMuted }]}>
              {room.live ? 'Live' : 'Empty'}
            </Text>
          </View>
          <View style={styles.avatarStack}>
            {room.participants.length === 0 ? (
              <Text style={[styles.roomEmpty, { color: c.textMuted }]}>No one in call</Text>
            ) : (
              room.participants.slice(0, 6).map((initial, idx) => (
                <View
                  key={`${room.id}-${idx}`}
                  style={[
                    styles.stackAvatar,
                    {
                      backgroundColor: c.tabActiveBg,
                      borderColor: c.surface,
                      marginLeft: idx === 0 ? 0 : -10,
                      zIndex: 20 - idx,
                    },
                  ]}
                >
                  <Text style={[styles.stackAvatarText, { color: c.tabActive }]}>{initial}</Text>
                </View>
              ))
            )}
            {room.participants.length > 6 ? (
              <Text style={[styles.moreCount, { color: c.textMuted }]}>+{room.participants.length - 6}</Text>
            ) : null}
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const eventsPlaceholder = (
    <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.centerPlaceholder}>
      <Calendar size={40} color={c.textMuted} strokeWidth={1.8} />
      <Text style={[styles.placeholderTitle, { color: c.text }]}>Events</Text>
      <Text style={[styles.placeholderBody, { color: c.textMuted }]}>
        Scheduled community events will appear here. Connect a calendar in a future update.
      </Text>
    </ScrollView>
  );

  if (!modalShown) {
    return null;
  }

  return (
    <View style={styles.overlayRoot} pointerEvents="box-none">
      <TouchableOpacity
        style={[styles.backdropTouch, { bottom: bottomReserve }]}
        activeOpacity={1}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss community panel"
      >
        <Animated.View style={[styles.backdrop, backdropAnimatedStyle]} />
      </TouchableOpacity>
      <Animated.View
        style={[
          styles.sheet,
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: bottomReserve,
            height: drawerHeight,
            paddingBottom: sheetBottomPadding,
            backgroundColor: c.bg,
            borderTopColor: c.border,
            zIndex: 2,
          },
          sheetAnimatedStyle,
        ]}
      >
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: c.border }]} />
          </View>

          {/* Section 1: status bar */}
          <View style={[styles.statusBar, { borderBottomColor: c.border }]}>
            <View style={styles.statusLeft}>
              <View
                style={[
                  styles.statusPill,
                  { backgroundColor: userPresence === 'online' ? c.tabActiveBg : 'rgba(245, 158, 11, 0.15)' },
                ]}
              >
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: userPresence === 'online' ? c.online : c.away },
                  ]}
                />
                <Text style={[styles.statusPillText, { color: c.text }]}>
                  {userPresence === 'online' ? 'Online' : 'Away'}
                </Text>
              </View>
              {encryptionEnabled ? (
                <View style={[styles.secChip, { borderColor: c.border, backgroundColor: c.surface }]}>
                  <Lock size={14} color={c.tabActive} strokeWidth={2.2} />
                  <Text style={[styles.secChipText, { color: c.textMuted }]}>E2E</Text>
                </View>
              ) : (
                <View style={[styles.secChip, { borderColor: c.border, backgroundColor: c.surface }]}>
                  <ShieldCheck size={14} color={c.textMuted} strokeWidth={2.2} />
                </View>
              )}
            </View>
            {activeEventLabel ? (
              <View style={[styles.eventBanner, { backgroundColor: darkMode ? DARK.eventBg : LIGHT.eventBg }]}>
                <Text style={[styles.eventBannerText, { color: darkMode ? DARK.eventText : LIGHT.eventText }]} numberOfLines={1}>
                  {activeEventLabel}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Section 2: tabs */}
          <View style={[styles.tabsRow, { borderBottomColor: c.border }]}>
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => setTab(t.id)}
                  activeOpacity={0.7}
                  style={[
                    styles.tabBtn,
                    active && { backgroundColor: c.tabActiveBg },
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.tabLabel,
                      { color: active ? c.tabActive : c.tabInactive, fontWeight: active ? '700' : '600' },
                    ]}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Section 3 */}
          <View style={styles.contentArea}>
            {tab === 'pins' ? (
              <FlatList
                data={MOCK_PINS}
                keyExtractor={(i) => i.id}
                renderItem={renderPin}
                contentContainerStyle={styles.listContent}
                ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
                showsVerticalScrollIndicator={Platform.OS !== 'web'}
              />
            ) : null}
            {tab === 'rooms' ? roomsBlock : null}
            {tab === 'people' ? (
              <FlatList
                data={mockPeople}
                keyExtractor={(i) => i.id}
                renderItem={renderMember}
                ListHeaderComponent={
                  <Text style={[styles.listHeader, { color: c.textMuted }]}>
                    {circleTitle ? `${circleTitle} · ` : ''}
                    {mockPeople.filter((m) => m.online).length} online
                  </Text>
                }
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={Platform.OS !== 'web'}
              />
            ) : null}
            {tab === 'events' ? eventsPlaceholder : null}
          </View>
        </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
  },
  backdropTouch: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
  },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
      },
      /** Inline drawer sits under the composer; non-zero elevation would paint above the footer on Android. */
      android: { elevation: 0 },
      default: {},
    }),
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 4,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  secChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  secChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  eventBanner: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginLeft: 4,
  },
  eventBannerText: {
    fontSize: 11,
    fontWeight: '700',
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 13,
    letterSpacing: -0.2,
  },
  contentArea: {
    flex: 1,
    minHeight: 0,
  },
  scrollFlex: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 20,
  },
  listHeader: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
    letterSpacing: 0.2,
  },
  pinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  pinIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinBody: {
    flex: 1,
    minWidth: 0,
  },
  pinAuthor: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  pinPreview: {
    fontSize: 12,
    lineHeight: 16,
  },
  pinMeta: {
    fontSize: 11,
    fontWeight: '600',
  },
  roomsScrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 20,
    gap: 10,
  },
  roomCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  roomCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  roomTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  roomTitle: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  roomBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
  },
  stackAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  stackAvatarText: {
    fontSize: 13,
    fontWeight: '800',
  },
  moreCount: {
    marginLeft: 10,
    fontSize: 13,
    fontWeight: '600',
  },
  roomEmpty: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  memberAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: {
    fontSize: 16,
    fontWeight: '800',
  },
  memberBody: {
    flex: 1,
    minWidth: 0,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '700',
  },
  memberSub: {
    fontSize: 12,
    marginTop: 2,
  },
  presenceDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  centerPlaceholder: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 32,
    gap: 10,
  },
  placeholderTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 4,
  },
  placeholderBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
