import { Image } from 'expo-image';
import { ArrowRight, MapPin, MessageCircle, UserPlus, Users } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { countryFlagSourceFromStoredCountry } from '../../lib/countries';
import type { DiscoverableDmUser } from '../../lib/circleSpacesApi';
import {
  formatAgeGenderChip,
  formatLangCode,
  resolveDiscoverUserLangs,
} from '../../lib/discoverUserLangs';
import { avatarStyleForGender } from '../../lib/userGender';

type Props = {
  user: DiscoverableDmUser;
  selfPreferredLang: string | null;
  isFollowing?: boolean;
  onPressProfile: () => void;
  onWave: () => void;
  onMessage: () => void;
  onCircle: () => void;
  messaging?: boolean;
  waving?: boolean;
  circling?: boolean;
  isLast?: boolean;
};

export default function DiscoverUserListRow({
  user,
  selfPreferredLang,
  isFollowing = false,
  onPressProfile,
  onWave,
  onMessage,
  onCircle,
  messaging,
  waving,
  circling,
  isLast,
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
  const displayInterests = Array.isArray(user.interests) && user.interests.length ? user.interests.slice(0, 5) : [];
  const shortBio = user.bio?.trim() || '';
  const { native: nativeLang, learning: learningLang } = resolveDiscoverUserLangs(user);
  const prefersSameLang = Boolean(
    user.translationLang && selfPreferredLang && user.translationLang === selfPreferredLang
  );
  const pillBg =
    prefersSameLang && theme.mode === 'dark'
      ? 'rgba(34, 158, 217, 0.2)'
      : prefersSameLang
        ? 'rgba(34, 158, 217, 0.12)'
        : theme.surface2 || theme.accentSoft;
  const online = Boolean(user.activeToday);
  const ageGender = formatAgeGenderChip(user.age, user.gender);
  const flagSource = countryFlagSourceFromStoredCountry(user.country);
  const hasLangPair = Boolean(nativeLang || learningLang);
  const hasExtras = displayInterests.length > 0 || Boolean(shortBio);

  const langPairA11y = t('discoverUsers.langPair.a11y')
    .replace('{native}', formatLangCode(nativeLang) || '—')
    .replace('{learning}', formatLangCode(learningLang) || '—');

  return (
    <View
      style={[
        styles.rowWrap,
        {
          borderBottomColor: theme.listRowBorder,
          backgroundColor: theme.listRowBg,
          ...(isLast ? styles.rowWrapLast : {}),
        },
      ]}
    >
      <View style={styles.cardHeaderRow}>
        <Pressable
          onPress={onPressProfile}
          style={({ pressed }) => [styles.identityTap, pressed && { opacity: 0.88 }]}
        >
          <View style={[styles.avatarRing, { borderColor: prefersSameLang ? theme.accent : theme.listAvatarBorder }]}>
            <View style={styles.avatarWrapInner}>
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
            </View>
            {flagSource ? (
              <View style={[styles.flagBadge, { borderColor: theme.surface, backgroundColor: theme.surface }]}>
                <Image source={flagSource} style={styles.flagImg} contentFit="cover" />
              </View>
            ) : null}
          </View>
        </Pressable>

        <Pressable onPress={onPressProfile} style={styles.nameCol}>
          <View style={styles.nameRow}>
            <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
              {user.displayName}
            </Text>
            {ageGender ? (
              <View style={[styles.ageGenderChip, { borderColor: theme.borderSubtle, backgroundColor: theme.surface2 }]}>
                <Text style={[styles.ageGenderText, { color: theme.textSecondary }]}>{ageGender}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.idRow}>
            {user.circleId?.trim() ? (
              <Text style={[styles.circleIdLine, { color: theme.textSecondary }]} numberOfLines={1}>
                {user.circleId.trim()}
              </Text>
            ) : null}
            {online ? (
              <View style={[styles.onTimePill, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
                <View style={styles.onTimeDot} />
                <Text style={[styles.onTimeText, { color: theme.accent }]}>{t('discoverUsers.badge.onTime')}</Text>
              </View>
            ) : null}
          </View>
          {user.country?.trim() ? (
            <View style={styles.metaRow}>
              <MapPin size={11} color={theme.textMuted} strokeWidth={2.2} />
              <Text style={[styles.metaInline, { color: theme.textSecondary }]} numberOfLines={1}>
                {user.country.trim()}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {hasLangPair ? (
        <View
          style={[
            styles.langPairRow,
            {
              borderColor: prefersSameLang ? theme.accent : theme.borderSubtle,
              backgroundColor: prefersSameLang ? pillBg : theme.surface2 || theme.inputBg,
            },
          ]}
        >
          <View style={styles.langCol}>
            <Text style={[styles.langLabel, { color: theme.textMuted }]}>{t('discoverUsers.langPair.native')}</Text>
            <Text style={[styles.langCode, { color: theme.text }]}>{formatLangCode(nativeLang) || '—'}</Text>
          </View>
          <ArrowRight size={14} color={prefersSameLang ? theme.accent : theme.textMuted} strokeWidth={2.2} />
          <View style={styles.langCol}>
            <Text style={[styles.langLabel, { color: theme.textMuted }]}>{t('discoverUsers.langPair.learning')}</Text>
            <Text style={[styles.langCode, { color: theme.text }]}>{formatLangCode(learningLang) || '—'}</Text>
          </View>
        </View>
      ) : null}

      {hasExtras ? (
        <View style={styles.cardExtras}>
          {displayInterests.length > 0 ? (
            <View style={styles.tagsWrap}>
              {displayInterests.map((interest, idx) => {
                const lighten = prefersSameLang && idx < 3;
                return (
                  <View
                    key={`${user.peerUserId}-${interest}`}
                    style={[
                      styles.tagPill,
                      {
                        borderColor: lighten ? theme.accent : theme.borderSubtle,
                        backgroundColor: pillBg,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.tagText, { color: theme.accent }, lighten ? styles.tagTextEmph : null]}
                      numberOfLines={1}
                    >
                      {interest.charAt(0).toUpperCase() + interest.slice(1)}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
          {shortBio ? (
            <Text style={[styles.bioText, { color: theme.textSecondary }]} numberOfLines={2}>
              {shortBio}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.actionBar}>
        <Pressable
          onPress={onWave}
          disabled={waving || messaging}
          style={({ pressed }) => [
            styles.actionCell,
            {
              borderColor: theme.borderSubtle,
              backgroundColor: pressed ? theme.listRowPressed : theme.surface2 || theme.inputBg,
              opacity: waving || messaging ? 0.65 : 1,
            },
          ]}
        >
          {waving ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <>
              <Text style={styles.waveEmoji}>👋</Text>
              <Text style={[styles.actionLabel, { color: theme.text }]} numberOfLines={1}>
                {t('discoverUsers.action.wave')}
              </Text>
            </>
          )}
        </Pressable>

        <Pressable
          onPress={onMessage}
          disabled={messaging || waving}
          style={({ pressed }) => [
            styles.actionCell,
            {
              borderColor: prefersSameLang ? theme.accent : theme.borderSubtle,
              backgroundColor: pressed ? theme.listRowPressed : theme.surface2 || theme.inputBg,
              opacity: messaging || waving ? 0.65 : 1,
            },
          ]}
        >
          {messaging ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <>
              <MessageCircle size={15} color={theme.accent} strokeWidth={2.2} />
              <Text style={[styles.actionLabel, { color: theme.accent }]} numberOfLines={1}>
                {t('discoverUsers.message')}
              </Text>
            </>
          )}
        </Pressable>

        <Pressable
          onPress={onCircle}
          disabled={circling || waving}
          style={({ pressed }) => [
            styles.actionCell,
            {
              borderColor: isFollowing ? theme.accent : prefersSameLang ? theme.accent : theme.borderSubtle,
              backgroundColor: isFollowing
                ? theme.accentSoft
                : pressed
                  ? theme.listRowPressed
                  : theme.surface2 || theme.inputBg,
              opacity: circling || waving ? 0.65 : 1,
            },
          ]}
        >
          {circling ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <>
              {isFollowing ? (
                <Users size={15} color={theme.accent} strokeWidth={2.2} />
              ) : (
                <UserPlus size={15} color={theme.accent} strokeWidth={2.2} />
              )}
              <Text
                style={[styles.actionLabel, { color: isFollowing ? theme.accent : theme.text }]}
                numberOfLines={1}
              >
                {isFollowing ? t('discoverUsers.action.circling') : t('discoverUsers.action.circle')}
              </Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowWrap: {
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  rowWrapLast: {
    borderBottomWidth: 0,
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
  identityTap: { flexShrink: 0 },
  nameCol: { flex: 1, minWidth: 0, paddingTop: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  idRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 3,
    minWidth: 0,
  },
  cardExtras: { marginTop: 11, gap: 7, alignSelf: 'stretch' },
  avatarRing: {
    borderWidth: 1,
    padding: 2,
    borderRadius: 28,
    backgroundColor: 'transparent',
    position: 'relative',
  },
  avatarWrapInner: {
    width: 48,
    height: 48,
    position: 'relative',
    borderRadius: 24,
    overflow: 'hidden',
  },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  onlineDot: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  flagBadge: {
    position: 'absolute',
    left: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    overflow: 'hidden',
  },
  flagImg: { width: '100%', height: '100%' },
  avatarText: { fontSize: 16, fontWeight: '600' },
  rowTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.28,
    lineHeight: 22,
  },
  ageGenderChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  ageGenderText: { fontSize: 11, fontWeight: '600' },
  circleIdLine: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.45,
    opacity: 0.48,
    flexShrink: 1,
  },
  onTimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  onTimeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22c55e',
  },
  onTimeText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.2 },
  metaRow: { marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaInline: { flex: 1, fontSize: 12.5, fontWeight: '400', lineHeight: 16 },
  langPairRow: {
    marginTop: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  langCol: { flex: 1, minWidth: 0, gap: 2 },
  langLabel: { fontSize: 10, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
  langCode: { fontSize: 15, fontWeight: '800', letterSpacing: 0.5 },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagPill: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  tagText: { fontSize: 11, fontWeight: '500' },
  tagTextEmph: { letterSpacing: 0.15 },
  bioText: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
  actionBar: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
    alignSelf: 'stretch',
  },
  actionCell: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  waveEmoji: { fontSize: 15, lineHeight: 18 },
  actionLabel: { fontSize: 11.5, fontWeight: '700' },
});
