import * as Clipboard from 'expo-clipboard';
import { Bell, Eye, Pencil, Settings } from 'lucide-react-native';
import React, { useEffect, useId, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { uiImpactLight } from '../lib/haptics';
import { youHomeCardElevation, youHomeCardSurface } from '../lib/youHomeNeumorphic';
import { webBackdropBlurCss, webOnlyBoxShadow } from '../lib/webVisualSafe';
import { avatarStyleForGender } from '../lib/userGender';
import CoverThemeToggle from './profile/CoverThemeToggle';
import { VerifiedBadgeWithHalo } from './profile/VerifiedBadgeWithHalo';

const AVATAR_D = 96;
const AVATAR_RING = 1;
/** Negative margin on heroRow — pulls avatar/edit onto the cover fold. */
const AVATAR_OVERLAP = 134;
/** How far the identity sheet slides up under the avatar (paired with heroRow overlap). */
const SHEET_PULL_UP = 56;

type Props = {
  displayName: string;
  circleId?: string | null;
  email?: string | null;
  isVerified?: boolean;
  /** Circle account health (0–100); verified badge when > 65. */
  circleStatusHealthPercent?: number | null;
  circlingCount?: number;
  circledByCount?: number;
  dropsCount?: number;
  notesCount?: number;
  onPressCircling?: () => void;
  onPressCircledBy?: () => void;
  onPressDrops?: () => void;
  onPressNotes?: () => void;
  bio?: string;
  avatarUrl?: string | null;
  profileBannerUrl?: string | null;
  profileAccent?: string | null;
  gender?: string;
  onEditProfile: () => void;
  onChangeAvatar: () => void;
  onChangeCover?: () => void;
  onOpenSettings?: () => void;
  onOpenNotifications?: () => void;
  /** Opens public profile as others see it (same as tapping yourself elsewhere). */
  onPreviewPublicProfile?: () => void;
  hasNotificationDot?: boolean;
};

function coverPlaceholderColor(accent: string | null | undefined, dark: boolean) {
  const t = accent?.trim();
  if (t && /^#[0-9A-Fa-f]{6}$/.test(t)) {
    return `${t}55`;
  }
  return dark ? '#0f172a' : '#cbd5e1';
}

function profileHandle(displayName: string): string {
  const slug = displayName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 24);
  return slug ? `@${slug}` : '';
}

function useCoverHeight() {
  const { width } = useWindowDimensions();
  return Math.round(Math.min(220, Math.max(190, width * 0.54)));
}

function CoverFade({
  width,
  height,
  fadeId,
  mode,
}: {
  width: number;
  height: number;
  fadeId: string;
  mode: 'light' | 'dark';
}) {
  if (mode === 'light') {
    return (
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="rgba(255, 255, 255, 0.04)" />
            <Stop offset="45%" stopColor="rgba(255, 255, 255, 0.12)" />
            <Stop offset="70%" stopColor="rgba(244, 247, 250, 0.55)" />
            <Stop offset="88%" stopColor="rgba(244, 247, 250, 0.92)" />
            <Stop offset="100%" stopColor="#ffffff" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill={`url(#${fadeId})`} />
      </Svg>
    );
  }
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="rgba(2, 6, 23, 0.08)" />
          <Stop offset="55%" stopColor="rgba(2, 6, 23, 0.06)" />
          <Stop offset="78%" stopColor="rgba(2, 6, 23, 0.62)" />
          <Stop offset="100%" stopColor="#020617" />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${fadeId})`} />
    </Svg>
  );
}

function CopyIdentityChip({
  label,
  valueToCopy,
  theme,
}: {
  label: string;
  valueToCopy: string;
  theme: ReturnType<typeof useShellTheme>['theme'];
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const pulseCopy = () => {
    Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.1,
        duration: 90,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 320, useNativeDriver: true }),
    ]).start();
  };

  const onPress = () => {
    uiImpactLight();
    void Clipboard.setStringAsync(valueToCopy)
      .then(() => {
        pulseCopy();
      })
      .catch(() => {});
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
        style={({ pressed }) => [styles.copyIdentityHit, pressed && styles.copyIdentityHitPressed]}
      >
        <Text style={[styles.copyIdentityText, { color: theme.textMuted }]} numberOfLines={1}>
          {valueToCopy}
        </Text>
      </Pressable>
    </Animated.View>
  );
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
        // Web: box-shadow follows border-radius — without a circle, glow reads as a dark square plate.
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
        <Svg width={outer} height={outer} style={StyleSheet.absoluteFill}>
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
          <Circle
            cx={cx}
            cy={cx}
            r={r + 2.4}
            fill="none"
            stroke={`url(#${glowStrokeId})`}
            strokeWidth={3}
            opacity={0.88}
          />
          <Circle cx={cx} cy={cx} r={r} fill={`url(#${gradId})`} />
        </Svg>
        <View
          style={[
            styles.avatarInner,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              left: AVATAR_RING + 2,
              top: AVATAR_RING + 2,
              // Avoid any subpixel square edge behind a circular photo on web.
              ...(avatarUrl ? { backgroundColor: 'transparent' } : null),
            },
          ]}
        >
          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              style={{
                width: size - 2,
                height: size - 2,
                borderRadius: (size - 2) / 2,
                margin: 1,
              }}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.avatarFallback, { width: size, height: size, borderRadius: size / 2, backgroundColor: fallbackBg }]}>
              <Text style={[styles.avatarFallbackText, { color: fallbackFg }]}>{fallbackGlyph}</Text>
            </View>
          )}
        </View>
        <View style={[styles.onlineDot, { borderColor: sheetBg }]} />
      </Pressable>
    </View>
  );
}

function StatCard({
  label,
  value,
  onPress,
  theme,
  enterDelay,
}: {
  label: string;
  value: number;
  onPress?: () => void;
  theme: ReturnType<typeof useShellTheme>['theme'];
  enterDelay: number;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 400,
        delay: enterDelay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 400,
        delay: enterDelay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [enterDelay, opacity, translateY]);

  const cardStyle = [styles.statCard, youHomeCardSurface(theme), ...youHomeCardElevation(theme)];

  const body = (
    <>
      <Text style={[styles.statLabel, { color: theme.textMuted }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.statValue, { color: theme.text }]}>{Math.max(0, value)}</Text>
    </>
  );

  const wrap = (
    <Animated.View
      style={[styles.statCardWrap, { opacity, transform: [{ translateY }] }]}
    >
      {!onPress ? (
        <View style={cardStyle}>{body}</View>
      ) : (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${value}`}
          style={({ pressed }) => [
            cardStyle,
            pressed && styles.statCardPressed,
          ]}
        >
          {body}
        </Pressable>
      )}
    </Animated.View>
  );

  return wrap;
}

export default function ProfileHeader({
  displayName,
  circleId,
  isVerified = false,
  circleStatusHealthPercent = null,
  circlingCount = 0,
  circledByCount = 0,
  dropsCount = 0,
  notesCount = 0,
  onPressCircling,
  onPressCircledBy,
  onPressDrops,
  onPressNotes,
  bio,
  avatarUrl,
  profileBannerUrl,
  profileAccent,
  gender,
  onEditProfile,
  onChangeAvatar,
  onChangeCover,
  onOpenSettings,
  onOpenNotifications,
  onPreviewPublicProfile,
  hasNotificationDot = false,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const { width: windowW } = useWindowDimensions();
  const coverH = useCoverHeight();
  const fadeId = `youCoverFade-${useId().replace(/:/g, '')}`;
  const fallbackAvatar = avatarStyleForGender(gender);
  const banner = profileBannerUrl?.trim() || '';
  const coverTint = useMemo(() => coverPlaceholderColor(profileAccent, theme.mode === 'dark'), [profileAccent, theme.mode]);
  const handle = profileHandle(displayName);
  const circleIdTrimmed = circleId?.trim() ?? '';
  const dark = theme.mode === 'dark';
  const pageBg = dark ? '#020617' : theme.bg;
  const sheetBg = dark ? '#020617' : '#ffffff';
  const heroOverlap = AVATAR_OVERLAP - SHEET_PULL_UP;
  const statusHealth = circleStatusHealthPercent ?? 0;
  const showVerifiedBadge = isVerified || statusHealth > 65;

  const heroPillUi = useMemo(() => {
    if (dark) {
      return {
        icon: '#f8fafc',
        label: '#f8fafc',
        edit: {
          borderColor: 'rgba(255, 255, 255, 0.28)',
          backgroundColor: 'rgba(15, 23, 42, 0.42)',
        },
        preview: {
          borderColor: 'rgba(255, 255, 255, 0.22)',
          backgroundColor: 'rgba(15, 23, 42, 0.32)',
        },
      };
    }
    return {
      icon: theme.text,
      label: theme.text,
      edit: {
        borderColor: 'rgba(15, 23, 42, 0.14)',
        backgroundColor: '#ffffff',
      },
      preview: {
        borderColor: 'rgba(34, 158, 217, 0.42)',
        backgroundColor: 'rgba(34, 158, 217, 0.08)',
      },
    };
  }, [dark, theme.text]);

  const coverTitleDyn = useMemo(() => {
    const narrow = windowW < 400;
    const fs = narrow ? 28 : 32;
    const web = Platform.OS === 'web';
    return {
      fontSize: fs,
      lineHeight: Math.round(fs * 1.12),
      // Keep tight but readable — extreme negative tracking reads “broken” on web.
      letterSpacing: narrow ? -0.45 : -0.5,
      textShadowRadius: web ? 4 : 7,
      ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
      ...(web
        ? ({
            // RN Web → CSS; improves subpixel rendering for large hero type.
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
          } as Record<string, string>)
        : {}),
    };
  }, [windowW]);

  return (
    <View style={[styles.root, { backgroundColor: pageBg }]}>
      <Pressable
        onLongPress={onChangeCover ?? onEditProfile}
        accessibilityRole="image"
        accessibilityLabel="Profile cover"
        style={[
          styles.coverStage,
          { height: coverH },
          !dark && { backgroundColor: '#e8eef4' },
        ]}
      >
        {banner ? (
          <Image
            source={{ uri: banner }}
            style={[styles.coverImage, { height: coverH }]}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.coverPlaceholder, { height: coverH, backgroundColor: coverTint }]} />
        )}
        <CoverFade width={windowW} height={coverH} fadeId={fadeId} mode={theme.mode} />

        <View style={styles.coverTopRow}>
          <View style={styles.coverTitleBlock}>
            <Text style={[styles.coverTitle, coverTitleDyn]}>{t('nav.you')}</Text>
            <Text style={[styles.coverTagline, Platform.OS === 'web' && styles.coverTaglineWeb]}>
              {t('profile.youTagline')}
            </Text>
          </View>
          <View style={styles.coverActions}>
            <CoverThemeToggle />
            {onOpenSettings ? (
              <Pressable
                onPress={onOpenSettings}
                accessibilityRole="button"
                accessibilityLabel={t('settings.title')}
                hitSlop={10}
                style={({ pressed }) => [styles.coverIconHit, pressed && styles.coverIconPressed]}
              >
                <Settings size={22} color="#f8fafc" strokeWidth={2.1} />
              </Pressable>
            ) : null}
            {onOpenNotifications ? (
              <Pressable
                onPress={onOpenNotifications}
                accessibilityRole="button"
                accessibilityLabel={t('pref.notify')}
                hitSlop={10}
                style={({ pressed }) => [styles.coverIconHit, pressed && styles.coverIconPressed]}
              >
                <Bell size={22} color="#f8fafc" strokeWidth={2.1} />
                {hasNotificationDot ? <View style={styles.notifyDot} /> : null}
              </Pressable>
            ) : null}
          </View>
        </View>
      </Pressable>

      <View
        style={[
          styles.heroBodySheet,
          {
            backgroundColor: sheetBg,
            marginTop: -SHEET_PULL_UP,
          },
          Platform.OS === 'web' &&
            webOnlyBoxShadow(
              dark ? '0 -10px 32px rgba(2, 6, 23, 0.45)' : '0 -8px 28px rgba(15, 23, 42, 0.06)'
            ),
        ]}
      >
        <View style={[styles.heroRow, { marginTop: -heroOverlap }]}>
          <View style={styles.avatarSlot}>
            <AvatarGradientRing
              size={AVATAR_D}
              avatarUrl={avatarUrl}
              fallbackBg={fallbackAvatar.bg}
              fallbackFg={fallbackAvatar.fg}
              fallbackGlyph={fallbackAvatar.glyph}
              onPress={onChangeAvatar}
              dark={dark}
              sheetBg={sheetBg}
            />
          </View>
          <View style={styles.heroActions}>
            <Pressable
              onPress={onEditProfile}
              accessibilityRole="button"
              accessibilityLabel={t('profile.editProfile')}
              style={({ pressed }) => [
                styles.heroPill,
                {
                  borderColor: heroPillUi.edit.borderColor,
                  backgroundColor: heroPillUi.edit.backgroundColor,
                },
                !dark && webOnlyBoxShadow('0 1px 4px rgba(15, 23, 42, 0.08)'),
                pressed && { opacity: 0.88 },
              ]}
            >
              <Pencil size={14} color={heroPillUi.icon} strokeWidth={2.2} />
              <Text style={[styles.heroPillText, { color: heroPillUi.label }]}>{t('profile.editProfile')}</Text>
            </Pressable>
            {onPreviewPublicProfile ? (
              <Pressable
                onPress={onPreviewPublicProfile}
                accessibilityRole="button"
                accessibilityLabel={t('profile.previewPublicProfileA11y')}
                style={({ pressed }) => [
                  styles.heroPill,
                  {
                    borderColor: heroPillUi.preview.borderColor,
                    backgroundColor: heroPillUi.preview.backgroundColor,
                  },
                  !dark && webOnlyBoxShadow('0 1px 4px rgba(15, 23, 42, 0.08)'),
                  pressed && { opacity: 0.88 },
                ]}
              >
                <Eye size={14} color={dark ? heroPillUi.icon : theme.accent} strokeWidth={2.2} />
                <Text style={[styles.heroPillText, { color: dark ? heroPillUi.label : theme.accent }]}>
                  {t('profile.previewPublicProfile')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.body}>
        <View style={styles.identityBlock}>
          <View style={styles.nameRow}>
            <Text
              style={[styles.displayName, styles.displayNameWeb, { color: theme.text }]}
              numberOfLines={1}
            >
              {displayName || 'Circle user'}
            </Text>
            {showVerifiedBadge ? <VerifiedBadgeWithHalo iconSize={20} /> : null}
          </View>
          {handle || circleIdTrimmed ? (
            <View style={styles.handleRow}>
              {handle ? <CopyIdentityChip label={t('profile.copyHandleA11y')} valueToCopy={handle} theme={theme} /> : null}
              {handle && circleIdTrimmed ? (
                <Text style={[styles.handleSep, { color: theme.textMuted }]} accessibilityElementsHidden>
                  {' · '}
                </Text>
              ) : null}
              {circleIdTrimmed ? (
                <CopyIdentityChip label={t('profile.copyCircleIdA11y')} valueToCopy={circleIdTrimmed} theme={theme} />
              ) : null}
            </View>
          ) : null}
          {bio?.trim() ? (
            <Text style={[styles.bio, { color: theme.text }]} numberOfLines={3}>
              {bio}
            </Text>
          ) : null}
        </View>

        <View style={styles.statsRow}>
          <StatCard
            label={t('profile.statCircling')}
            value={circlingCount}
            onPress={onPressCircling}
            theme={theme}
            enterDelay={0}
          />
          <StatCard
            label={t('profile.statCircledBy')}
            value={circledByCount}
            onPress={onPressCircledBy}
            theme={theme}
            enterDelay={55}
          />
          <StatCard label={t('nav.drops')} value={dropsCount} onPress={onPressDrops} theme={theme} enterDelay={110} />
          <StatCard
            label={t('profile.statNotes')}
            value={notesCount}
            onPress={onPressNotes}
            theme={theme}
            enterDelay={165}
          />
        </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    marginBottom: 0,
  },
  coverStage: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0f172a',
  },
  coverImage: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    width: '100%',
  },
  coverPlaceholder: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    width: '100%',
  },
  coverTopRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'web' ? 8 : 4,
    zIndex: 2,
  },
  coverTitleBlock: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  coverTitle: {
    color: '#f8fafc',
    fontWeight: '800',
    textShadowColor: 'rgba(2, 6, 23, 0.65)',
    textShadowOffset: { width: 0, height: 1 },
  },
  coverTagline: {
    color: 'rgba(248, 250, 252, 0.9)',
    fontSize: 14,
    fontWeight: '500',
    marginTop: 1,
    lineHeight: 20,
    letterSpacing: -0.05,
    textShadowColor: 'rgba(2, 6, 23, 0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  coverTaglineWeb: {
    WebkitFontSmoothing: 'antialiased',
    MozOsxFontSmoothing: 'grayscale',
  } as Record<string, string>,
  coverActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  coverIconHit: {
    position: 'relative',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverIconPressed: {
    opacity: 0.72,
  },
  notifyDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#38bdf8',
    borderWidth: 1.5,
    borderColor: 'rgba(15, 23, 42, 0.9)',
  },
  heroBodySheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'visible',
    zIndex: 4,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    zIndex: 5,
  },
  avatarGlowWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarSlot: {
    flexShrink: 0,
  },
  avatarInner: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: '#05070a',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    fontSize: 32,
    fontWeight: '800',
  },
  onlineDot: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#22c55e',
    borderWidth: 3,
    borderColor: '#05070a',
    zIndex: 4,
  },
  body: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 12,
  },
  identityBlock: {
    gap: 5,
    overflow: 'visible',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    overflow: 'visible',
  },
  displayName: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
    letterSpacing: -0.22,
    flexShrink: 1,
  },
  displayNameWeb: Platform.select({
    web: {
      WebkitFontSmoothing: 'antialiased',
      MozOsxFontSmoothing: 'grayscale',
    } as Record<string, string>,
    default: {},
  }),
  handleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 2,
    maxWidth: '100%',
    overflow: 'visible',
  },
  copyIdentityHit: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    paddingVertical: 2,
    paddingHorizontal: 0,
    maxWidth: '100%',
  },
  copyIdentityHitPressed: {
    opacity: 0.65,
  },
  copyIdentityText: {
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: -0.08,
    textDecorationLine: 'underline',
    textDecorationColor: 'rgba(148, 163, 184, 0.45)',
  },
  handleSep: {
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  heroActions: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
    zIndex: 6,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    flexShrink: 0,
    ...webBackdropBlurCss(10),
  },
  heroPillText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.02,
  },
  bio: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statCardWrap: {
    flex: 1,
    minWidth: 0,
  },
  statCard: {
    width: '100%',
    minHeight: 72,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  statCardPressed: {
    opacity: 0.88,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  statValue: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
});
