import React, { memo, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BellOff, Bookmark, Lock, Pin } from 'lucide-react-native';
import { BlurView } from 'expo-blur';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { useNotificationStore, type NotificationState } from '../hooks/useNotificationStore';
import { avatarStyleForGender } from '../lib/userGender';
import { ChannelVerifiedBadge } from './circle/ChannelVerifiedBadge';
import type { CircleCatalogKind } from '../lib/circleCatalogApi';
import { MiniCircleRowAvatar } from './mart/MiniCircleRowAvatar';
import { UnreadBadge } from './UnreadBadge';

export type ChatListAvatarAnchorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type Props = {
  id: string;
  title: string;
  subtitle: string;
  avatarUrl?: string | null;
  avatarGender?: string;
  /** System mini-circle rows (Saved Messages, Mart installs, etc.). */
  miniCircleKind?: CircleCatalogKind;
  /** @deprecated Use miniCircleKind */
  avatarIconKind?: 'bookmark';
  /** Official Circle system channel — show verified badge beside title. */
  showOfficialBadge?: boolean;
  timestampLabel?: string;
  onPress: (id: string) => void;
  onAvatarPress?: (id: string, anchor: ChatListAvatarAnchorRect) => void;
  isPinned?: boolean;
  isMuted?: boolean;
  isSecureLocked?: boolean;
  isSecureBlurred?: boolean;
  /** Green dot when circle has an active voice/video room. */
  isLiveNow?: boolean;
  /** Long-press / web context menu — stable callback preferred (pass `id`). */
  onRequestRowActions?: (id: string) => void;
};

function ChatListRowInner({
  id,
  title,
  subtitle,
  avatarUrl,
  avatarGender,
  avatarIconKind,
  miniCircleKind,
  showOfficialBadge = false,
  timestampLabel,
  onPress,
  onAvatarPress,
  isPinned = false,
  isMuted = false,
  isSecureLocked = false,
  isSecureBlurred = false,
  isLiveNow = false,
  onRequestRowActions,
}: Props) {
  const { theme } = useShellTheme();
  const avatarMeasureRef = useRef<View>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const privatePeerId = useMemo(() => (id.startsWith('dm:') ? id.slice(3) : null), [id]);
  const groupChatId = useMemo(() => (id.startsWith('group:') ? id.slice(6) : null), [id]);
  const unreadCount = useNotificationStore((s: NotificationState) => {
    if (privatePeerId != null) return s.unreadPrivateChats[privatePeerId] ?? 0;
    if (groupChatId != null) return s.unreadGroupChats[groupChatId] ?? 0;
    return s.unreadCircleChats[id] ?? 0;
  });
  const badgeCount = isMuted ? 0 : unreadCount;
  const fallbackAvatar = avatarStyleForGender(avatarGender);

  const pressable = (
    <Pressable
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: theme.listRowBg,
          borderBottomColor: theme.listRowBorder,
        },
        pressed && { backgroundColor: theme.listRowPressed },
      ]}
      onPress={() => onPress(id)}
      onLongPress={onRequestRowActions ? () => onRequestRowActions(id) : undefined}
      delayLongPress={420}
    >
      <Pressable
        onPress={(e) => {
          e.stopPropagation();
          if (!onAvatarPress) return;
          avatarMeasureRef.current?.measureInWindow((x, y, w, h) => {
            onAvatarPress(id, { x, y, width: w, height: h });
          });
        }}
        disabled={!onAvatarPress}
        accessibilityRole={onAvatarPress ? 'button' : undefined}
        accessibilityLabel={onAvatarPress ? `${title} quick actions` : undefined}
        style={({ pressed }) => [pressed && onAvatarPress ? { opacity: 0.86 } : null]}
      >
        <View ref={avatarMeasureRef} collapsable={false}>
          {miniCircleKind ? (
            <MiniCircleRowAvatar
              kind={miniCircleKind}
              size={48}
              borderColor={theme.listAvatarBorder}
            />
          ) : avatarIconKind === 'bookmark' ? (
            <View
              style={[
                styles.avatarFallback,
                { backgroundColor: theme.accentSoft, borderColor: theme.border },
              ]}
            >
              <Bookmark color={theme.accent} size={22} strokeWidth={2.2} />
            </View>
          ) : avatarUrl && !imgFailed ? (
            <Image
              source={{ uri: avatarUrl }}
              style={[
                styles.avatar,
                {
                  backgroundColor: theme.skeletonLine,
                  borderWidth: 1,
                  borderColor: theme.listAvatarBorder,
                },
              ]}
              onError={() => setImgFailed(true)}
            />
          ) : (
            <View
              style={[
                styles.avatarFallback,
                { backgroundColor: fallbackAvatar.bg, borderWidth: 1, borderColor: theme.listAvatarBorder },
              ]}
            >
              <Text style={[styles.avatarText, { color: fallbackAvatar.fg }]}>{fallbackAvatar.glyph}</Text>
            </View>
          )}
          {isLiveNow ? (
            <View
              style={[styles.liveDot, { backgroundColor: theme.securityPositive, borderColor: theme.listRowBg }]}
              accessibilityLabel="Live now"
            />
          ) : null}
        </View>
      </Pressable>
      <View style={styles.mid}>
        <View style={styles.titleRow}>
          {isPinned ? <Pin size={13} color={theme.accent} strokeWidth={2.2} style={styles.pinIcon} /> : null}
          {isSecureLocked ? (
            <Lock size={12} color={theme.securityPositive} strokeWidth={2.4} style={styles.pinIcon} />
          ) : null}
          <View style={styles.titleBadgeCluster}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {title}
            </Text>
            {showOfficialBadge ? <ChannelVerifiedBadge size={18} variant="company" /> : null}
          </View>
        </View>
        <View style={styles.subtitleWrap}>
          {isSecureBlurred && Platform.OS === 'ios' ? (
            <BlurView intensity={28} tint={theme.mode === 'dark' ? 'dark' : 'light'} style={styles.subtitleBlur} />
          ) : null}
          <Text
            style={[
              styles.subtitle,
              { color: theme.textMuted },
              isMuted && styles.subtitleMuted,
              isSecureBlurred && styles.subtitleBlurred,
            ]}
            numberOfLines={1}
          >
            {isSecureLocked ? 'Secure chat · ' : ''}
            {isMuted ? 'Muted · ' : ''}
            {isSecureBlurred ? 'Protected message' : subtitle}
          </Text>
        </View>
      </View>
      <View style={styles.right}>
        {!!timestampLabel ? (
          <Text style={[styles.time, { color: theme.placeholder }]}>{timestampLabel}</Text>
        ) : null}
        <View style={styles.badgeRow}>
          {isMuted ? <BellOff size={13} color={theme.placeholder} strokeWidth={2.1} /> : null}
          <UnreadBadge count={badgeCount} />
        </View>
      </View>
    </Pressable>
  );

  if (Platform.OS === 'web' && onRequestRowActions) {
    const webProps = {
      onContextMenu: (e: { preventDefault: () => void }) => {
        e.preventDefault();
        onRequestRowActions(id);
      },
    };
    return (
      <View style={styles.webWrap} {...(webProps as Record<string, unknown>)}>
        {pressable}
      </View>
    );
  }

  return pressable;
}

export const ChatListRow = memo(ChatListRowInner);

const styles = StyleSheet.create({
  webWrap: { width: '100%', alignSelf: 'stretch' },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden' },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarText: { fontSize: 15, fontWeight: '800' },
  liveDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  mid: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 },
  titleBadgeCluster: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minWidth: 0,
  },
  pinIcon: { marginTop: 0 },
  title: { flexShrink: 1, fontSize: 15, fontWeight: '700', minWidth: 0, lineHeight: 19 },
  subtitleWrap: { marginTop: 1, position: 'relative', overflow: 'hidden', borderRadius: 4 },
  subtitleBlur: { ...StyleSheet.absoluteFillObject },
  subtitle: { fontSize: 12, fontWeight: '500', lineHeight: 15 },
  subtitleBlurred: { opacity: 0.55 },
  subtitleMuted: { opacity: 0.85 },
  right: { alignItems: 'flex-end', gap: 4, minWidth: 48 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  time: { fontSize: 11, fontWeight: '600', lineHeight: 14 },
});
