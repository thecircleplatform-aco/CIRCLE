import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { avatarStyleForGender } from '../../lib/userGender';

type Props = {
  displayName: string;
  subtitle?: string | null;
  avatarUrl?: string | null;
  gender?: string;
  avatarSize?: number;
  onPressAvatar?: () => void;
  actions?: React.ReactNode;
};

/** Shared profile identity row (Instagram/Telegram-style hierarchy). */
export function ProfileIdentityBlock({
  displayName,
  subtitle,
  avatarUrl,
  gender,
  avatarSize = 88,
  onPressAvatar,
  actions,
}: Props) {
  const { theme } = useShellTheme();
  const fallback = avatarStyleForGender(gender);
  const r = avatarSize / 2;

  const avatarNode = avatarUrl ? (
    <Image source={{ uri: avatarUrl }} style={[styles.avatar, { width: avatarSize, height: avatarSize, borderRadius: r }]} />
  ) : (
    <View
      style={[
        styles.avatar,
        styles.avatarFallback,
        { width: avatarSize, height: avatarSize, borderRadius: r, backgroundColor: fallback.bg },
      ]}
    >
      <Text style={[styles.glyph, { color: fallback.fg, fontSize: r * 0.55 }]}>{fallback.glyph}</Text>
    </View>
  );

  return (
    <View style={styles.wrap}>
      {onPressAvatar ? (
        <Pressable onPress={onPressAvatar} accessibilityRole="button" accessibilityLabel="Profile photo">
          {avatarNode}
        </Pressable>
      ) : (
        avatarNode
      )}
      <View style={styles.meta}>
        <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
          {displayName || 'Circle user'}
        </Text>
        {subtitle ? (
          <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 4 },
  avatar: { borderWidth: 2, borderColor: 'transparent' },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  glyph: { fontWeight: '800' },
  meta: { flex: 1, minWidth: 0, gap: 4, paddingTop: 4 },
  name: { fontSize: 20, fontWeight: '800', letterSpacing: -0.35 },
  sub: { fontSize: 14, fontWeight: '500', lineHeight: 19 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
