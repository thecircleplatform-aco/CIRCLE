import { Image } from 'expo-image';
import { MessageCircle, UserPlus, Users } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { countryFlagSourceFromStoredCountry } from '../../lib/countries';
import type { DiscoverableDmUser } from '../../lib/circleSpacesApi';
import { formatAgeGenderChip, formatLangCode, resolveDiscoverUserLangs } from '../../lib/discoverUserLangs';
import { avatarStyleForGender } from '../../lib/userGender';

const TILE_WIDTH = 168;

type Props = {
  user: DiscoverableDmUser;
  isFollowing?: boolean;
  onPressProfile: () => void;
  onWave: () => void;
  onMessage: () => void;
  onCircle: () => void;
  messaging?: boolean;
  waving?: boolean;
  circling?: boolean;
};

export default function DiscoverUserCompactTile({
  user,
  isFollowing = false,
  onPressProfile,
  onWave,
  onMessage,
  onCircle,
  messaging,
  waving,
  circling,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const initials = user.displayName
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const fallbackAvatar = avatarStyleForGender(user.gender);
  const online = Boolean(user.activeToday);
  const { native: nativeLang, learning: learningLang } = resolveDiscoverUserLangs(user);
  const ageGender = formatAgeGenderChip(user.age, user.gender);
  const flagSource = countryFlagSourceFromStoredCountry(user.country);

  return (
    <View style={[styles.tile, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
      <Pressable
        onPress={onPressProfile}
        style={({ pressed }) => [styles.profileTap, pressed && { opacity: 0.88 }]}
      >
        <View style={[styles.avatarRing, { borderColor: online ? theme.accent : theme.listAvatarBorder }]}>
          {user.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: fallbackAvatar.bg }]}>
              <Text style={[styles.avatarText, { color: fallbackAvatar.fg }]}>
                {fallbackAvatar.glyph || initials || '?'}
              </Text>
            </View>
          )}
          <View
            style={[
              styles.onlineDot,
              {
                backgroundColor: online ? '#22c55e' : 'rgba(148, 163, 184, 0.55)',
                borderColor: theme.surface,
              },
            ]}
          />
          {flagSource ? (
            <View style={[styles.flagBadge, { borderColor: theme.surface, backgroundColor: theme.surface }]}>
              <Image source={flagSource} style={styles.flagImg} contentFit="cover" />
            </View>
          ) : null}
        </View>
        <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
          {user.displayName}
        </Text>
        {ageGender ? (
          <Text style={[styles.ageGender, { color: theme.textMuted }]} numberOfLines={1}>
            {ageGender}
          </Text>
        ) : null}
        {(nativeLang || learningLang) && (
          <Text style={[styles.langLine, { color: theme.accent }]} numberOfLines={1}>
            {formatLangCode(nativeLang) || '—'} → {formatLangCode(learningLang) || '—'}
          </Text>
        )}
        {user.circleId?.trim() ? (
          <Text style={[styles.circleId, { color: theme.textMuted }]} numberOfLines={1}>
            {user.circleId.trim()}
          </Text>
        ) : null}
        {online ? (
          <View style={[styles.onTimePill, { backgroundColor: theme.accentSoft }]}>
            <Text style={[styles.onTimeText, { color: theme.accent }]}>{t('discoverUsers.badge.onTime')}</Text>
          </View>
        ) : null}
      </Pressable>

      <View style={styles.miniActions}>
        <Pressable
          onPress={onWave}
          disabled={waving || messaging}
          style={({ pressed }) => [
            styles.miniBtn,
            { borderColor: theme.borderSubtle, backgroundColor: pressed ? theme.listRowPressed : theme.accentSoft },
          ]}
        >
          {waving ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <Text style={styles.waveEmoji}>👋</Text>
          )}
        </Pressable>
        <Pressable
          onPress={onMessage}
          disabled={messaging || waving}
          style={({ pressed }) => [
            styles.miniBtn,
            { borderColor: theme.borderSubtle, backgroundColor: pressed ? theme.listRowPressed : theme.accentSoft },
          ]}
        >
          {messaging ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <MessageCircle size={14} color={theme.accent} strokeWidth={2.2} />
          )}
        </Pressable>
        <Pressable
          onPress={onCircle}
          disabled={circling || waving}
          style={({ pressed }) => [
            styles.miniBtn,
            {
              borderColor: isFollowing ? theme.accent : theme.borderSubtle,
              backgroundColor: isFollowing ? theme.accentSoft : pressed ? theme.listRowPressed : theme.inputBg,
            },
          ]}
        >
          {circling ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : isFollowing ? (
            <Users size={14} color={theme.accent} strokeWidth={2.2} />
          ) : (
            <UserPlus size={14} color={theme.accent} strokeWidth={2.2} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

export const DISCOVER_USER_COMPACT_TILE_WIDTH = TILE_WIDTH;

const styles = StyleSheet.create({
  tile: {
    width: TILE_WIDTH,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
  },
  profileTap: { alignItems: 'center', gap: 4 },
  avatarRing: {
    borderWidth: 1,
    padding: 2,
    borderRadius: 32,
    position: 'relative',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
  },
  onlineDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  flagBadge: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    overflow: 'hidden',
  },
  flagImg: { width: '100%', height: '100%' },
  name: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    maxWidth: TILE_WIDTH - 20,
  },
  ageGender: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  langLine: {
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  circleId: {
    fontSize: 10,
    fontWeight: '500',
    textAlign: 'center',
    maxWidth: TILE_WIDTH - 20,
    opacity: 0.7,
  },
  onTimePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  onTimeText: { fontSize: 9, fontWeight: '700' },
  miniActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  miniBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 34,
  },
  waveEmoji: { fontSize: 14, lineHeight: 17 },
});
