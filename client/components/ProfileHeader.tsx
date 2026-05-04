import * as Clipboard from 'expo-clipboard';
import { Camera, Check, Copy, ImagePlus, Moon, Pencil, Sun } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Image, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { avatarStyleForGender } from '../lib/userGender';

const COVER_H = 108;
const AVATAR_D = 68;
/** Pull the avatar up over the cover. */
const AVATAR_OVERLAP = Math.round(AVATAR_D * 0.4);

type Props = {
  displayName: string;
  circleId?: string | null;
  email?: string | null;
  /** People you follow (Circling). */
  circlingCount?: number;
  /** People who follow you (Circled by). */
  circledByCount?: number;
  /** Opens Circling list (e.g. connections screen). */
  onPressCircling?: () => void;
  /** Opens Circled by list. */
  onPressCircledBy?: () => void;
  bio?: string;
  avatarUrl?: string | null;
  /** Wide cover behind the name row; set from Edit profile. */
  profileBannerUrl?: string | null;
  /** Optional #RRGGBB for empty-cover tint (matches profile “accent” field). */
  profileAccent?: string | null;
  gender?: string;
  onEditProfile: () => void;
  onChangeAvatar: () => void;
  /** Optional direct cover picker action; falls back to `onEditProfile` when omitted. */
  onChangeCover?: () => void;
  /** Puts light/dark toggle on the cover (top-right), like a header action. */
  showThemeOnCover?: boolean;
  themeToggleAccessibilityLabel?: string;
};

function coverPlaceholderColor(accent: string | null | undefined, dark: boolean) {
  const t = accent?.trim();
  if (t && /^#[0-9A-Fa-f]{6}$/.test(t)) {
    return `${t}40`;
  }
  return dark ? '#1e293b' : '#e2e8f0';
}

/** Frosted circular controls on the banner (edit + theme). */
const coverRoundIconOverlay = {
  position: 'absolute' as const,
  zIndex: 4,
  width: 40,
  height: 40,
  borderRadius: 20,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  backgroundColor: 'rgba(15, 23, 42, 0.58)',
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: 'rgba(255, 255, 255, 0.28)',
  ...Platform.select({
    web: { boxShadow: '0 2px 10px rgba(2, 6, 23, 0.28)' },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.24,
      shadowRadius: 4,
      elevation: 2,
    },
  }),
};

export default function ProfileHeader({
  displayName,
  circleId,
  email,
  circlingCount = 0,
  circledByCount = 0,
  onPressCircling,
  onPressCircledBy,
  bio,
  avatarUrl,
  profileBannerUrl,
  profileAccent,
  gender,
  onEditProfile,
  onChangeAvatar,
  onChangeCover,
  showThemeOnCover = false,
  themeToggleAccessibilityLabel = 'Toggle theme',
}: Props) {
  const { theme, mode, toggleTheme } = useShellTheme();
  const { t } = useAppUiLocale();
  const { width: windowWidth } = useWindowDimensions();
  const dark = mode === 'dark';
  const [circleIdCopied, setCircleIdCopied] = useState(false);

  const copyCircleId = useCallback(async () => {
    const id = circleId?.trim();
    if (!id) return;
    try {
      await Clipboard.setStringAsync(id);
      setCircleIdCopied(true);
      setTimeout(() => setCircleIdCopied(false), 2200);
      if (Platform.OS !== 'web') {
        Alert.alert(t('settings.copiedTitle'), t('settings.copiedBody'));
      }
    } catch {
      Alert.alert(t('settings.copyFailTitle'), t('settings.copyFailBody'));
    }
  }, [circleId, t]);
  /** Keeps long name/email from stretching the whole row; short text stays tight. */
  const metaMaxWidth = Math.max(112, Math.floor(windowWidth * 0.36));
  const fallbackAvatar = avatarStyleForGender(gender);
  const coverTint = useMemo(
    () => coverPlaceholderColor(profileAccent, dark),
    [profileAccent, dark]
  );
  const banner = profileBannerUrl?.trim() || '';

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.profileHeaderCardBg, borderColor: theme.profileHeaderCardBorder },
      ]}
    >
      <View style={styles.coverWrap} accessibilityLabel="Profile cover" accessibilityRole="image">
        {banner ? (
          <Image source={{ uri: banner }} style={styles.coverImage} resizeMode="cover" />
        ) : (
          <View style={[styles.coverPlaceholder, { backgroundColor: coverTint }]} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change cover"
          onPress={onChangeCover ?? onEditProfile}
          style={({ pressed }) => [styles.coverEditBtn, pressed && { opacity: 0.86 }]}
          hitSlop={8}
        >
          <ImagePlus size={14} color="#f8fafc" strokeWidth={2.2} />
          <Text style={styles.coverEditText}>{banner ? 'Change cover' : 'Add cover'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
          onPress={onEditProfile}
          hitSlop={8}
          style={({ pressed }) => [coverRoundIconOverlay, styles.coverEditProfileIcon, pressed && { opacity: 0.86 }]}
        >
          <Pencil size={17} color="#f8fafc" strokeWidth={2.25} />
        </Pressable>
        {showThemeOnCover ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={themeToggleAccessibilityLabel}
            onPress={toggleTheme}
            hitSlop={8}
            style={({ pressed }) => [coverRoundIconOverlay, styles.coverThemeIcon, pressed && { opacity: 0.86 }]}
          >
            {mode === 'dark' ? (
              <Moon size={18} color="#f8fafc" strokeWidth={2} />
            ) : (
              <Sun size={18} color="#f59e0b" strokeWidth={2} />
            )}
          </Pressable>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.profileMainRow}>
          <View style={styles.leftCluster}>
            <Pressable
              style={[styles.avatarPress, { marginTop: -AVATAR_OVERLAP }]}
              onPress={onChangeAvatar}
              accessibilityLabel="Change profile photo"
              accessibilityRole="button"
            >
              {avatarUrl ? (
                <Image
                  source={{ uri: avatarUrl }}
                  style={[
                    styles.avatarImg,
                    { borderColor: theme.profileHeaderCardBg },
                  ]}
                />
              ) : (
                <View
                  style={[
                    styles.avatarImg,
                    styles.avatarFallback,
                    { borderColor: theme.profileHeaderCardBg, backgroundColor: fallbackAvatar.bg || theme.profileHeaderAvatarFallback },
                  ]}
                >
                  <Text style={[styles.avatarFallbackText, { color: fallbackAvatar.fg || theme.profileHeaderAvatarText }]}>
                    {fallbackAvatar.glyph}
                  </Text>
                </View>
              )}
              <View style={[styles.cameraBadge, { backgroundColor: theme.accent, borderColor: theme.profileHeaderCardBorder }]}>
                <Camera size={12} color={theme.accentFg} />
              </View>
            </Pressable>
            <View style={[styles.meta, { maxWidth: metaMaxWidth }]}>
              <Text
                style={[styles.name, { color: theme.profileHeaderName }]}
                numberOfLines={2}
                ellipsizeMode="tail"
              >
                {displayName || 'Circle user'}
              </Text>
              {circleId?.trim() ? (
                <Pressable
                  onPress={() => void copyCircleId()}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('settings.circleId')}, copy`}
                  hitSlop={4}
                  style={({ pressed }) => [styles.circleIdRow, pressed && styles.circleIdRowPressed]}
                >
                  <Text
                    style={[styles.circleId, { color: theme.profileHeaderMeta }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {circleId}
                  </Text>
                  {circleIdCopied ? (
                    <Check size={14} color={theme.accent} strokeWidth={2.5} />
                  ) : (
                    <Copy size={14} color={theme.profileHeaderMeta} strokeWidth={2} opacity={0.85} />
                  )}
                </Pressable>
              ) : (
                <Text style={[styles.circleId, { color: theme.profileHeaderMeta }]} numberOfLines={1}>
                  Circle ID unavailable
                </Text>
              )}
              {email ? (
                <Text style={[styles.email, { color: theme.profileHeaderEmail }]} numberOfLines={1} ellipsizeMode="tail">
                  {email}
                </Text>
              ) : null}
              {bio ? (
                <Text style={[styles.bio, { color: theme.profileHeaderBio }]} numberOfLines={2}>
                  {bio}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.profileMainSpacer} />

          <View style={[styles.rightRail, { borderLeftColor: theme.profileHeaderCardBorder }]}>
            <View style={styles.statsCluster}>
              <View style={styles.statsRow}>
                {onPressCircling ? (
                  <Pressable
                    onPress={onPressCircling}
                    accessibilityRole="button"
                    accessibilityLabel={`Circling, ${Math.max(0, circlingCount)} people. Opens list.`}
                    hitSlop={6}
                    style={({ pressed }) => [styles.statHit, pressed && { opacity: 0.85 }]}
                  >
                    <View style={styles.statCol}>
                      <Text style={[styles.statLabel, { color: theme.profileHeaderMeta }]}>Circling</Text>
                      <Text style={[styles.statNum, { color: theme.profileHeaderName }]}>{Math.max(0, circlingCount)}</Text>
                    </View>
                  </Pressable>
                ) : (
                  <View style={styles.statCol}>
                    <Text style={[styles.statLabel, { color: theme.profileHeaderMeta }]}>Circling</Text>
                    <Text style={[styles.statNum, { color: theme.profileHeaderName }]}>{Math.max(0, circlingCount)}</Text>
                  </View>
                )}
                {onPressCircledBy ? (
                  <Pressable
                    onPress={onPressCircledBy}
                    accessibilityRole="button"
                    accessibilityLabel={`Circled by, ${Math.max(0, circledByCount)} people. Opens list.`}
                    hitSlop={6}
                    style={({ pressed }) => [styles.statHit, pressed && { opacity: 0.85 }]}
                  >
                    <View style={styles.statCol}>
                      <Text style={[styles.statLabel, { color: theme.profileHeaderMeta }]}>Circled by</Text>
                      <Text style={[styles.statNum, { color: theme.profileHeaderName }]}>{Math.max(0, circledByCount)}</Text>
                    </View>
                  </Pressable>
                ) : (
                  <View style={styles.statCol}>
                    <Text style={[styles.statLabel, { color: theme.profileHeaderMeta }]}>Circled by</Text>
                    <Text style={[styles.statNum, { color: theme.profileHeaderName }]}>{Math.max(0, circledByCount)}</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const cardShadow = Platform.OS === 'web'
  ? { boxShadow: '0 1px 6px rgba(15, 23, 42, 0.06)' }
  : {
      shadowColor: '#0f172a',
      shadowOpacity: 0.06,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 1 },
      elevation: 2,
    };

const styles = StyleSheet.create({
  card: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    ...cardShadow,
  },
  coverWrap: {
    height: COVER_H,
    width: '100%',
    backgroundColor: '#0f172a',
    position: 'relative',
  },
  coverEditBtn: {
    position: 'absolute',
    right: 10,
    bottom: 8,
    zIndex: 4,
    height: 28,
    borderRadius: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  coverEditText: {
    color: '#f8fafc',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  coverEditProfileIcon: {
    top: 8,
    left: 8,
  },
  coverThemeIcon: {
    top: 8,
    right: 8,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    flex: 1,
    width: '100%',
  },
  body: {
    paddingHorizontal: 12,
    paddingTop: 0,
    paddingBottom: 12,
  },
  profileMainRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 2,
  },
  /** Takes the “awkward” gap and turns it into intentional flexible space between identity and actions. */
  profileMainSpacer: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 8,
  },
  leftCluster: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    alignSelf: 'flex-start',
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '58%',
    gap: 14,
  },
  rightRail: {
    flexShrink: 0,
    flexDirection: 'column',
    alignItems: 'stretch',
    minWidth: 108,
    paddingLeft: 12,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  statsCluster: {
    alignSelf: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 10,
  },
  statHit: {
    borderRadius: 10,
  },
  statCol: {
    minWidth: 52,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
    textAlign: 'center',
    opacity: 0.92,
  },
  statNum: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginTop: 2,
    textAlign: 'center',
  },
  avatarPress: {
    width: AVATAR_D,
    height: AVATAR_D,
    flexShrink: 0,
    alignSelf: 'flex-start',
    zIndex: 2,
  },
  avatarImg: {
    width: AVATAR_D,
    height: AVATAR_D,
    borderRadius: AVATAR_D / 2,
    borderWidth: 3,
    ...Platform.select({
      web: { boxShadow: '0 2px 10px rgba(15, 23, 42, 0.16)' },
      default: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.16,
        shadowRadius: 5,
        elevation: 3,
      },
    }),
  },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarFallbackText: { fontWeight: '700', fontSize: 24 },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  meta: {
    flexShrink: 1,
    minWidth: 0,
    paddingTop: 2,
    paddingBottom: 1,
    gap: 4,
    alignItems: 'flex-start',
    alignSelf: 'flex-start',
  },
  name: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3, textAlign: 'left' },
  circleIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    alignSelf: 'flex-start',
    borderRadius: 6,
    marginLeft: -4,
    paddingLeft: 4,
    paddingRight: 2,
    paddingVertical: 2,
  },
  circleIdRowPressed: { opacity: 0.88 },
  circleId: { fontSize: 12, fontWeight: '600', textAlign: 'left', flexShrink: 1, minWidth: 0 },
  email: { fontSize: 12, fontWeight: '500', textAlign: 'left' },
  bio: { fontSize: 13, lineHeight: 18, marginTop: 2, textAlign: 'left' },
});
