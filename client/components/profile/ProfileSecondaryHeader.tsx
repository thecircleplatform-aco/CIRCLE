import React, { memo, useId, useMemo } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { webOnlyBoxShadow } from '../../lib/webVisualSafe';
import { avatarStyleForGender } from '../../lib/userGender';
import { VerifiedBadgeWithHalo } from './VerifiedBadgeWithHalo';
import { profileMediaUri } from './profileMediaUri';
import { youPageBackground } from './youPageColors';

const AVATAR_D = 92;
const AVATAR_RING = 1;
const CARD_PAD_H = 12;
const CARD_PAD_TOP = 8;
const CARD_PAD_BOTTOM = 12;
const CARD_RADIUS = 24;
/** Rounded profile card rides up over the cover. */
const CARD_OVERLAP = 32;
/** Avatar lifts from the card into the cover. */
const AVATAR_LIFT = 44;

export type ProfileSecondaryHeaderProps = {
  displayName: string;
  circleId?: string | null;
  isVerified?: boolean;
  circleStatusHealthPercent?: number | null;
  circlingCount?: number;
  circledByCount?: number;
  avatarUrl?: string | null;
  profileBannerUrl?: string | null;
  profileAccent?: string | null;
  gender?: string;
  onChangeAvatar: () => void;
  onChangeCover?: () => void;
  onPressCircling?: () => void;
  onPressCircledBy?: () => void;
};

function coverPlaceholderColor(accent: string | null | undefined, dark: boolean) {
  const t = accent?.trim();
  if (t && /^#[0-9A-Fa-f]{6}$/.test(t)) {
    return `${t}55`;
  }
  return dark ? '#0f172a' : '#cbd5e1';
}

function useCoverHeight() {
  const { width } = useWindowDimensions();
  return Math.round(Math.min(220, Math.max(180, width * 0.5)));
}

/** Wireframe-style compact counts (e.g. 10k, 5.2k). */
function formatStatCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  const v = Math.floor(n);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`.replace('.0M', 'M');
  if (v >= 10_000) return `${Math.round(v / 1000)}k`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`.replace('.0k', 'k');
  return String(v);
}

function AvatarGradientRing({
  size,
  avatarUrl,
  fallbackBg,
  fallbackFg,
  fallbackGlyph,
  onPress,
  dark,
  sheetBg,
}: {
  size: number;
  avatarUrl?: string | null;
  fallbackBg: string;
  fallbackFg: string;
  fallbackGlyph: string;
  onPress: () => void;
  dark: boolean;
  sheetBg: string;
}) {
  const baseId = useId().replace(/:/g, '');
  const gradId = `youAvatarRing-${baseId}`;
  const glowStrokeId = `youAvatarGlow-${baseId}`;
  const outer = size + AVATAR_RING * 2 + 4;
  const cx = outer / 2;
  const r = size / 2 + AVATAR_RING;

  return (
    <View
      style={[
        styles.avatarGlowWrap,
        { width: outer, height: outer, borderRadius: outer / 2 },
        Platform.OS === 'web'
          ? webOnlyBoxShadow(
              dark
                ? '0 0 16px rgba(129, 140, 248, 0.5), 0 0 28px rgba(168, 85, 247, 0.38)'
                : '0 0 12px rgba(129, 140, 248, 0.32), 0 0 20px rgba(168, 85, 247, 0.22)'
            )
          : null,
        Platform.OS === 'ios'
          ? {
              shadowColor: '#818cf8',
              shadowOpacity: dark ? 0.48 : 0.28,
              shadowRadius: dark ? 12 : 8,
              shadowOffset: { width: 0, height: 0 },
            }
          : null,
        Platform.OS === 'android' ? { elevation: dark ? 10 : 6 } : null,
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Change profile photo"
        style={({ pressed }) => [
          {
            width: outer,
            height: outer,
            backgroundColor: 'transparent',
            borderRadius: outer / 2,
          },
          Platform.OS === 'web' && pressed ? { opacity: 0.92 } : null,
        ]}
      >
        <Svg width={outer} height={outer} style={[StyleSheet.absoluteFill, styles.avatarRingSvg]} pointerEvents="none">
          <Defs>
            <LinearGradient id={glowStrokeId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#38bdf8" />
              <Stop offset="48%" stopColor="#818cf8" />
              <Stop offset="100%" stopColor="#c084fc" />
            </LinearGradient>
            <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#38bdf8" />
              <Stop offset="52%" stopColor="#818cf8" />
              <Stop offset="100%" stopColor="#c084fc" />
            </LinearGradient>
          </Defs>
          <Circle cx={cx} cy={cx} r={r + 2.4} fill="none" stroke={`url(#${glowStrokeId})`} strokeWidth={3} opacity={0.88} />
          <Circle cx={cx} cy={cx} r={r} fill="none" stroke={`url(#${gradId})`} strokeWidth={2.8} />
        </Svg>
        <View
          style={[
            styles.avatarInner,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              left: (outer - size) / 2,
              top: (outer - size) / 2,
              ...(avatarUrl ? { backgroundColor: 'transparent' } : null),
            },
          ]}
        >
          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              style={{ width: size, height: size }}
              resizeMode="cover"
            />
          ) : (
            <View
              style={[
                styles.avatarFallback,
                { width: size, height: size, borderRadius: size / 2, backgroundColor: fallbackBg },
              ]}
            >
              <Text style={[styles.avatarFallbackText, { color: fallbackFg }]}>{fallbackGlyph}</Text>
            </View>
          )}
        </View>
      </Pressable>
    </View>
  );
}

function FollowStat({
  label,
  value,
  onPress,
  theme,
}: {
  label: string;
  value: number;
  onPress?: () => void;
  theme: ReturnType<typeof useShellTheme>['theme'];
}) {
  const display = formatStatCount(value);
  const body = (
    <>
      <Text style={[styles.statValue, { color: theme.text }]}>{display}</Text>
      <Text style={[styles.statLabel, { color: theme.textMuted }]} numberOfLines={1}>
        {label}
      </Text>
    </>
  );

  if (!onPress) {
    return <View style={styles.statItem}>{body}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${display}`}
      style={({ pressed }) => [styles.statItem, pressed && styles.statItemPressed]}
    >
      {body}
    </Pressable>
  );
}

function ProfileSecondaryHeader({
  displayName,
  isVerified = false,
  circleStatusHealthPercent = null,
  circlingCount = 0,
  circledByCount = 0,
  avatarUrl,
  profileBannerUrl,
  profileAccent,
  gender,
  onChangeAvatar,
  onChangeCover,
  onPressCircling,
  onPressCircledBy,
}: ProfileSecondaryHeaderProps) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const coverH = useCoverHeight();
  const fallbackAvatar = avatarStyleForGender(gender);
  const bannerUri = useMemo(() => profileMediaUri(profileBannerUrl), [profileBannerUrl]);
  const avatarUri = useMemo(() => profileMediaUri(avatarUrl), [avatarUrl]);
  const coverTint = useMemo(() => coverPlaceholderColor(profileAccent, theme.mode === 'dark'), [profileAccent, theme.mode]);
  const dark = theme.mode === 'dark';
  const pageBg = youPageBackground(theme.mode);
  const sheetBg = pageBg;
  const statusHealth = circleStatusHealthPercent ?? 0;
  const showVerifiedBadge = isVerified || statusHealth > 65;

  const profileCardShadow: ViewStyle | null =
    Platform.OS === 'web'
      ? webOnlyBoxShadow(dark ? '0 8px 28px rgba(2, 6, 23, 0.22)' : '0 8px 24px rgba(15, 23, 42, 0.08)')
      : Platform.OS === 'ios'
        ? {
            shadowColor: '#0f172a',
            shadowOpacity: dark ? 0.2 : 0.08,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 6 },
          }
        : Platform.OS === 'android'
          ? { elevation: 6 }
          : null;

  return (
    <View style={[styles.root, { backgroundColor: pageBg }]}>
      <Pressable
        onLongPress={onChangeCover ?? onChangeAvatar}
        accessibilityRole="image"
        accessibilityLabel="Profile cover"
        style={[styles.coverStage, { height: coverH }, !dark && { backgroundColor: pageBg }]}
      >
        {bannerUri ? (
          <Image
            key={bannerUri}
            source={{ uri: bannerUri }}
            style={[styles.coverImage, { height: coverH }]}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={[styles.coverPlaceholder, { height: coverH, backgroundColor: coverTint }]} />
        )}
      </Pressable>

      <View style={[styles.profileCardWrap, { marginTop: -CARD_OVERLAP }]}>
        <View style={[styles.profileCard, profileCardShadow]}>
          <View
            pointerEvents="none"
            style={[
              styles.profileCardBg,
              {
                backgroundColor: sheetBg,
                borderTopLeftRadius: CARD_RADIUS,
                borderTopRightRadius: CARD_RADIUS,
              },
            ]}
          />
          <View
            style={[
              styles.profileCardContent,
              {
                paddingHorizontal: CARD_PAD_H,
                paddingTop: CARD_PAD_TOP,
                paddingBottom: CARD_PAD_BOTTOM,
              },
            ]}
          >
            <View style={styles.heroRow}>
            <View style={[styles.avatarCol, { marginTop: -AVATAR_LIFT, zIndex: 3 }]}>
              <AvatarGradientRing
                size={AVATAR_D}
                avatarUrl={avatarUri}
                fallbackBg={fallbackAvatar.bg}
                fallbackFg={fallbackAvatar.fg}
                fallbackGlyph={fallbackAvatar.glyph}
                onPress={onChangeAvatar}
                dark={dark}
                sheetBg={sheetBg}
              />
            </View>

            <View style={styles.identityCol}>
              <View style={styles.nameRow}>
                <Text style={[styles.displayName, { color: theme.text }]} numberOfLines={1}>
                  {displayName || 'Circle user'}
                </Text>
                {showVerifiedBadge ? (
                  <View style={styles.badgeSlot}>
                    <VerifiedBadgeWithHalo iconSize={20} />
                  </View>
                ) : null}
              </View>

              <View style={styles.statsRow}>
                <FollowStat
                  label={t('profile.statCircling')}
                  value={circlingCount}
                  onPress={onPressCircling}
                  theme={theme}
                />
                <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
                <FollowStat
                  label={t('profile.statCircledBy')}
                  value={circledByCount}
                  onPress={onPressCircledBy}
                  theme={theme}
                />
              </View>
            </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export default memo(ProfileSecondaryHeader);

const AVATAR_OUTER = AVATAR_D + AVATAR_RING * 2 + 4;

const styles = StyleSheet.create({
  root: { width: '100%', alignSelf: 'stretch', overflow: 'hidden' },
  coverStage: {
    width: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0f172a',
  },
  coverPlaceholder: { width: '100%' },
  coverImage: { width: '100%' },
  avatarRingSvg: { zIndex: 1 },
  profileCardWrap: {
    width: '100%',
    alignSelf: 'stretch',
    zIndex: 6,
    overflow: 'visible',
    marginBottom: 8,
  },
  profileCard: {
    position: 'relative',
    overflow: 'visible',
  },
  profileCardBg: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
  profileCardContent: {
    zIndex: 1,
    overflow: 'visible',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    position: 'relative',
  },
  avatarCol: {
    width: AVATAR_OUTER,
    minHeight: AVATAR_OUTER,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  avatarGlowWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  avatarInner: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: '#05070a',
    zIndex: 2,
    elevation: 3,
  },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarFallbackText: { fontSize: 32, fontWeight: '800' },
  identityCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'flex-start',
    alignSelf: 'stretch',
    paddingTop: 2,
    gap: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 28,
  },
  displayName: {
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 27,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  badgeSlot: { flexShrink: 0, marginTop: 1 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginTop: 6,
  },
  statItem: { alignItems: 'flex-start', minWidth: 56 },
  statItemPressed: { opacity: 0.82 },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
    letterSpacing: -0.4,
  },
  statLabel: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 14,
    letterSpacing: 0.15,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    opacity: 0.75,
  },
});
