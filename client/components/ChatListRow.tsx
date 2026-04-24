import React, { useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BellOff, Pin } from 'lucide-react-native';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { useNotificationStore } from '../hooks/useNotificationStore';
import { avatarStyleForGender } from '../lib/userGender';
import { UnreadBadge } from './UnreadBadge';

type Props = {
  id: string;
  title: string;
  subtitle: string;
  avatarUrl?: string | null;
  avatarGender?: string;
  timestampLabel?: string;
  onPress: (id: string) => void;
  onAvatarPress?: (id: string) => void;
  isPinned?: boolean;
  isMuted?: boolean;
  onRequestActions?: () => void;
};

export function ChatListRow({
  id,
  title,
  subtitle,
  avatarUrl,
  avatarGender,
  timestampLabel,
  onPress,
  onAvatarPress,
  isPinned = false,
  isMuted = false,
  onRequestActions,
}: Props) {
  const { theme } = useShellTheme();
  const [imgFailed, setImgFailed] = useState(false);
  const privatePeerId = useMemo(() => (id.startsWith('dm:') ? id.slice(3) : null), [id]);
  const groupChatId = useMemo(() => (id.startsWith('group:') ? id.slice(6) : null), [id]);
  const unreadCount = useNotificationStore((s) => {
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
      onLongPress={onRequestActions}
      delayLongPress={420}
    >
      <Pressable
        onPress={(e) => {
          e.stopPropagation();
          onAvatarPress?.(id);
        }}
        disabled={!onAvatarPress}
        accessibilityRole={onAvatarPress ? 'button' : undefined}
        accessibilityLabel={onAvatarPress ? `${title} quick actions` : undefined}
        style={({ pressed }) => [pressed && onAvatarPress ? { opacity: 0.86 } : null]}
      >
        {avatarUrl && !imgFailed ? (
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
      </Pressable>
      <View style={styles.mid}>
        <View style={styles.titleRow}>
          {isPinned ? <Pin size={14} color={theme.accent} strokeWidth={2.4} style={styles.pinIcon} /> : null}
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <Text
          style={[styles.subtitle, { color: theme.textMuted }, isMuted && styles.subtitleMuted]}
          numberOfLines={1}
        >
          {isMuted ? 'Muted · ' : ''}
          {subtitle}
        </Text>
      </View>
      <View style={styles.right}>
        {!!timestampLabel ? (
          <Text style={[styles.time, { color: theme.placeholder }]}>{timestampLabel}</Text>
        ) : null}
        <View style={styles.badgeRow}>
          {isMuted ? <BellOff size={14} color={theme.placeholder} strokeWidth={2.2} /> : null}
          <UnreadBadge count={badgeCount} />
        </View>
      </View>
    </Pressable>
  );

  if (Platform.OS === 'web' && onRequestActions) {
    const webProps = {
      onContextMenu: (e: { preventDefault: () => void }) => {
        e.preventDefault();
        onRequestActions();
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

const styles = StyleSheet.create({
  webWrap: { width: '100%', alignSelf: 'stretch' },
  row: {
    minHeight: 74,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden' },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarText: { fontSize: 16, fontWeight: '800' },
  mid: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  pinIcon: { marginTop: 1 },
  title: { flex: 1, fontSize: 16, fontWeight: '700', minWidth: 0 },
  subtitle: { marginTop: 2, fontSize: 13, fontWeight: '500' },
  subtitleMuted: { opacity: 0.85 },
  right: { alignItems: 'flex-end', gap: 6, minWidth: 52 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  time: { fontSize: 11, fontWeight: '600' },
});
