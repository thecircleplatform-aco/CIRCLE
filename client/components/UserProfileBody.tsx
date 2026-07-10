import * as Clipboard from 'expo-clipboard';
import {
  ArrowLeft,
  Bell,
  BellOff,
  BadgeCheck,
  Check,
  CircleDashed,
  CircleHelp,
  ChevronDown,
  ChevronUp,
  Coffee,
  Briefcase,
  Calendar,
  Copy,
  FileText,
  Ghost,
  Heart,
  Languages,
  Link,
  MapPin,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Sun,
  Music,
  Phone,
  Plane,
  Shield,
  Sparkles,
  StickyNote,
  Target,
  User,
  UserPlus,
  Users,
  Video,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewToken,
} from 'react-native';
import { io, type Socket } from 'socket.io-client';

import DropCard from './drops/DropCard';
import DropEditTextModal from './drops/DropEditTextModal';
import { VerifiedBadgeWithHalo, VERIFY_GREEN } from './profile/VerifiedBadgeWithHalo';
import { TranslationPanel } from './TranslationPanel';
import { UserProfileOverflowMenu } from './UserProfileOverflowMenu';
import { BlurChrome } from './ui/BlurChrome';
import CircleLogo from './CircleLogo';
import { preferSimpleExploreMotion, webBackdropBlurCss } from '../lib/webVisualSafe';

/** Lazy break require cycle: UserProfileModal → UserProfileBody → (was) UserProfileModal. */
const UserProfileModalLazy = React.lazy(() =>
  import('./UserProfileModal').then((mod) => ({ default: mod.UserProfileModal }))
);

import {
  blockUserApi,
  fetchUserProfileFollowsApi,
  fetchDmPrefsApi,
  fetchUserProfileDropsApi,
  deleteUserProfileReviewApi,
  fetchUserProfileReviewsApi,
  fetchUserPublicProfileApi,
  openDmApi,
  patchUserProfileReviewApi,
  postUserProfileReviewApi,
  type UserProfileReview,
  postDmGiftApi,
  postDmPrefsApi,
  postDmSecretChatApi,
  type ProfileFollowUser,
  type PublicUserProfile,
} from '../lib/circleSpacesApi';
import { writeChatRouteMemoryCache } from '../lib/chatRouteStorage';
import { circleApiBaseUrl } from '../lib/circleApiEnv';
import {
  getAboutGamifyUi,
  getGhostGamifyUi,
  getModalStatusTabUi,
  getProfileCinematicUi,
} from '../lib/profileModalTheme';
import {
  deleteDropApi,
  editDropApi,
  joinCircleFromDropApi,
  mapDropPost,
  setCircleCreatorApi,
  toggleDropLikeApi,
  toggleDropSaveApi,
  type DropPost,
} from '../lib/dropsApi';
import {
  getContactNote,
  getDmAutoDeletePref,
  getDisableSharingPref,
  setDmAutoDeletePref,
  setDisableSharingPref,
  type DmAutoDeletePref,
} from '../lib/contactDmPrefs';
import { avatarStyleForGender } from '../lib/userGender';
import { presenceFromActivity } from '../lib/userPresence';
import { useChatListPreferencesStore } from '../hooks/useChatListPreferencesStore';
import { cachePublicProfile, takePrefetchedPublicProfile } from '../lib/discoverProfilePreview';
import { ensureSession } from '../lib/circleSession';
import { SAVED_DROPS_PATH } from '../lib/chatRoute';
import { translateText } from '../lib/translateApi';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import RepliesScreen from '../screens/RepliesScreen';
import ProfileNotesTab from './profile/ProfileNotesTab';
import { CinematicStarRating } from './profile/CinematicStarRating';
import { ProfileReviewRow } from './profile/ProfileReviewRow';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';

export type UserProfileBodyProps = {
  sessionUserId: string | null;
  targetUserId: string | null;
  darkMode?: boolean;
  /** Parent can wire the header overflow button to the same menu as the old in-body “More”. */
  overflowMenuOpenRef?: React.MutableRefObject<(() => void) | null>;
  onToggleTheme?: () => void;
  onOpenDirectMessage?: (peerUserId: string) => void;
  onAfterOpenDm?: () => void;
  onInviteVoiceCall?: (ctx: { peerUserId: string; displayName: string; kind?: 'audio' | 'video' }) => void;
  /** Opens full-screen share page with profile URL + QR (web updates URL when provided). */
  onOpenAccountShare?: (userId: string) => void;
  /** Dedicated in-app report flow (full screen). */
  onOpenReportUser?: (userId: string) => void;
  /** Edit local private contact note (full screen). */
  onOpenEditContact?: (userId: string) => void;
  /** Open create-note flow (owner only). */
  onCreateNote?: () => void;
  /** Open friends notes feed (calm timeline). */
  onOpenFriendsNotesFeed?: () => void;
  /** Instant paint from discover list / prefetch while full profile loads. */
  initialProfile?: PublicUserProfile | null;
  /** `modal` uses compact ProfileHeader-style hero inside {@link UserProfileModal}. */
  variant?: 'screen' | 'modal';
  /** Close control rendered on the cover when `variant` is `modal`. */
  onModalClose?: () => void;
};

function asDropRow(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

/** Avatar diameter in the full-screen profile hero. */
const AV = 88;
/** Pull avatar up over the cover by this many pixels (single overlap; avoids stacked negative margins on web). */
const AVATAR_OVERLAP = Math.round(AV * 0.41);
/** Cinematic full-bleed cover height for modal profile preview. */
const MODAL_CINEMATIC_COVER_H = 340;

function formatDropAgo(createdAtMs: number): string {
  const diff = Math.max(0, Date.now() - createdAtMs);
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) {
    const mins = Math.floor(diff / 60000);
    return mins < 1 ? 'Just now' : `${mins}m ago`;
  }
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function interestIconFor(chip: string) {
  const key = chip.toLowerCase();
  if (/(music|beat|dj|song)/.test(key)) return Music;
  if (/(travel|trip|flight|plane)/.test(key)) return Plane;
  if (/(coffee|cafe|tea)/.test(key)) return Coffee;
  return Sparkles;
}

type SecurityTrustTier = 'low' | 'mid' | 'high' | 'elite';

type ProfileSecurityTrust = {
  matchPercent: number;
  tier: SecurityTrustTier;
  verifyColor: string;
  glowColor: string;
  ringBorder: string;
  isVerified: boolean;
};

/** Maps reputation + verification signals to a 0–75% trust match (75 = best). */
function computeProfileSecurityTrust(
  profile: {
    circleId?: string | null;
    statusInsights?: {
      reputation?: { composite?: number; activityScore?: number } | null;
      reviewsSummary?: { avgRating?: number } | null;
    } | null;
  } | null,
  interestCount: number,
  online: boolean
): ProfileSecurityTrust {
  const composite = Number(profile?.statusInsights?.reputation?.composite ?? 0);
  const activity = Number(profile?.statusInsights?.reputation?.activityScore ?? 0);
  const avgReview = Number(profile?.statusInsights?.reviewsSummary?.avgRating ?? 0);
  const hasId = Boolean(profile?.circleId?.trim());

  let score =
    composite * 0.45 +
    activity * 0.25 +
    avgReview * 6 +
    (hasId ? 15 : 0) +
    Math.min(10, interestCount * 2.5) +
    (online ? 6 : 0);
  score = Math.max(12, Math.min(100, score));

  const matchPercent = Math.min(75, Math.max(42, Math.round(score * 0.72)));

  let tier: SecurityTrustTier = 'low';
  if (matchPercent >= 68) tier = 'elite';
  else if (matchPercent >= 55) tier = 'high';
  else if (matchPercent >= 45) tier = 'mid';

  const palettes: Record<
    SecurityTrustTier,
    { verify: string; glow: string; ring: string }
  > = {
    elite: { verify: '#34d399', glow: '#6366f1', ring: '#38bdf8' },
    high: { verify: '#a78bfa', glow: '#818cf8', ring: '#38bdf8' },
    mid: { verify: '#7dd3fc', glow: '#3b82f6', ring: '#60a5fa' },
    low: { verify: '#94a3b8', glow: '#475569', ring: '#64748b' },
  };
  const palette = palettes[tier];

  return {
    matchPercent,
    tier,
    verifyColor: palette.verify,
    glowColor: palette.glow,
    ringBorder: palette.ring,
    isVerified: hasId,
  };
}

function deriveProfileReputationOrbs(
  insights: PublicUserProfile['statusInsights'] | null | undefined,
  isUiZh: boolean
) {
  const rep = insights?.reputation;
  const summary = insights?.reviewsSummary;
  const totalReviews = summary?.totalReviews ?? 0;
  const avgRating = Number(summary?.avgRating ?? 0);
  const bars7 = insights?.activityGraph?.bars7 ?? [];
  const bars30 = insights?.activityGraph?.bars30 ?? [];
  const activeDays7 =
    rep?.activeDays7 ??
    bars7.filter((d) => Number(d.posts || 0) + Number(d.messages || 0) + Number(d.voiceJoins || 0) > 0).length;
  const actions30d =
    rep?.actions30d ??
    bars30.reduce(
      (sum, d) => sum + Number(d.posts || 0) + Number(d.messages || 0) + Number(d.voiceJoins || 0),
      0
    );
  return [
    {
      key: 'composite',
      value: String(rep?.composite ?? 0),
      label: isUiZh ? '综合' : 'Composite',
      hint: isUiZh ? '0–100 声誉' : '0–100 score',
    },
    {
      key: 'activity',
      value: String(activeDays7),
      label: isUiZh ? '本周活跃' : 'Days active',
      hint: isUiZh ? `30 天 ${actions30d} 次互动` : `${actions30d} actions · 30d`,
    },
    {
      key: 'review',
      value: totalReviews > 0 ? avgRating.toFixed(1) : '—',
      label: isUiZh ? '平均评分' : 'Avg rating',
      hint: totalReviews > 0 ? (isUiZh ? `${totalReviews} 条评价` : `${totalReviews} reviews`) : isUiZh ? '暂无评价' : 'No reviews',
    },
  ] as const;
}

/** Green verified tick with rotating halo (shared with ProfileHeader). */
function CinematicHeroVerifyBadge({ isVerified }: Pick<ProfileSecurityTrust, 'isVerified'>) {
  if (!isVerified) {
    return <Shield size={17} color="#94a3b8" strokeWidth={2.2} />;
  }

  return <VerifiedBadgeWithHalo iconSize={18} />;
}

type MatchRingVisuals = {
  glowColor: string;
  ringBorder: string;
  orbitAccent: string;
  orbitDim: string;
  orbitTrack: string;
  badgeBg: string;
  badgeBorder: string;
  badgeBorderBest: string;
  shellBg: string;
  shellBorder: string;
  pctColor: string;
  labelColor: string;
  bestColor: string;
  glowOpacityRange: [number, number];
  glowBoxShadow: string;
};

function matchRingVisuals(isDark: boolean, tier: SecurityTrustTier): MatchRingVisuals {
  const darkTier = {
    elite: { glow: '#6366f1', ring: '#38bdf8', accent: '#a855f7' },
    high: { glow: '#818cf8', ring: '#38bdf8', accent: VERIFY_GREEN },
    mid: { glow: '#3b82f6', ring: '#60a5fa', accent: 'transparent' },
    low: { glow: '#475569', ring: '#64748b', accent: 'transparent' },
  } as const;
  const lightTier = {
    elite: { glow: '#4f46e5', ring: '#1d4ed8', accent: '#7c3aed' },
    high: { glow: '#2563eb', ring: '#2563eb', accent: '#059669' },
    mid: { glow: '#3b82f6', ring: '#3b82f6', accent: '#60a5fa' },
    low: { glow: '#64748b', ring: '#475569', accent: '#94a3b8' },
  } as const;
  const pal = (isDark ? darkTier : lightTier)[tier];
  const orbitAccent = pal.accent === 'transparent' ? pal.ring : pal.accent;

  return {
    glowColor: pal.glow,
    ringBorder: pal.ring,
    orbitAccent,
    orbitDim: isDark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(71, 85, 105, 0.5)',
    orbitTrack: isDark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(37, 99, 235, 0.22)',
    badgeBg: isDark ? 'rgba(15, 23, 42, 0.98)' : '#ffffff',
    badgeBorder: isDark ? 'rgba(56, 189, 248, 0.65)' : 'rgba(37, 99, 235, 0.45)',
    badgeBorderBest: isDark ? 'rgba(52, 211, 153, 0.75)' : 'rgba(5, 150, 105, 0.55)',
    shellBg: isDark ? 'rgba(15, 23, 42, 0.96)' : '#ffffff',
    shellBorder: isDark ? pal.ring : pal.ring,
    pctColor: isDark ? '#f8fafc' : '#0f172a',
    labelColor: isDark ? '#94a3b8' : '#475569',
    bestColor: isDark ? '#34d399' : '#059669',
    glowOpacityRange: isDark
      ? tier === 'elite'
        ? [0.62, 1]
        : [0.48, 0.82]
      : tier === 'elite'
        ? [0.5, 0.88]
        : [0.4, 0.72],
    glowBoxShadow: isDark
      ? `0 0 28px ${pal.glow}cc, 0 0 56px ${pal.glow}66`
      : `0 0 20px ${pal.glow}88, 0 0 40px ${pal.glow}44`,
  };
}

type CinematicHeroAvatarRingProps = Pick<ProfileSecurityTrust, 'matchPercent' | 'tier'> & {
  avatarUrl: string | null;
  displayName: string;
  gender: string;
  isDark: boolean;
};

/** Profile avatar inside animated trust ring; match % on a bottom badge. */
function CinematicHeroAvatarRing({
  avatarUrl,
  displayName,
  gender,
  matchPercent,
  tier,
  isDark,
}: CinematicHeroAvatarRingProps) {
  const ring = useMemo(() => matchRingVisuals(isDark, tier), [isDark, tier]);
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  const spinMs = tier === 'elite' ? 3600 : tier === 'high' ? 4800 : tier === 'mid' ? 6200 : 8000;
  const pulseScale = tier === 'elite' ? 1.1 : tier === 'high' ? 1.07 : tier === 'mid' ? 1.04 : 1.02;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: spinMs,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: tier === 'elite' ? 1400 : 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: tier === 'elite' ? 1400 : 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    spinLoop.start();
    glowLoop.start();
    return () => {
      spinLoop.stop();
      glowLoop.stop();
    };
  }, [spin, pulse, spinMs, tier]);

  const orbitRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const glowScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, pulseScale] });
  const glowOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: ring.glowOpacityRange,
  });
  const isBest = matchPercent >= 75;
  const uri = avatarUrl?.trim() || '';
  const initial = (displayName.trim().slice(0, 1) || '?').toUpperCase();
  const ph = avatarStyleForGender(gender);

  return (
    <Animated.View
      style={[
        trustOrnamentStyles.ringGlow,
        {
          opacity: glowOpacity,
          transform: [{ scale: glowScale }],
          shadowColor: ring.glowColor,
          ...Platform.select({
            web: {
              boxShadow: ring.glowBoxShadow,
            } as object,
            default: {},
          }),
        },
      ]}
    >
      <View style={[trustOrnamentStyles.orbitTrack, { borderColor: ring.orbitTrack }]} />
      <Animated.View
        style={[
          trustOrnamentStyles.orbitRing,
          {
            borderTopColor: ring.ringBorder,
            borderRightColor: ring.orbitAccent,
            borderBottomColor: ring.orbitDim,
            borderLeftColor: ring.orbitDim,
            transform: [{ rotate: orbitRotate }],
          },
        ]}
      />
      <View
        style={[
          trustOrnamentStyles.avatarRingShell,
          { borderColor: ring.shellBorder, backgroundColor: ring.shellBg },
        ]}
      >
        {uri ? (
          <Image source={{ uri }} style={trustOrnamentStyles.avatarRingImg} resizeMode="cover" />
        ) : (
          <View style={[trustOrnamentStyles.avatarRingImg, { backgroundColor: ph.bg }]}>
            <Text style={[trustOrnamentStyles.avatarRingInitial, { color: ph.fg }]}>{initial}</Text>
          </View>
        )}
      </View>
      <View
        style={[
          trustOrnamentStyles.avatarMatchBadge,
          { backgroundColor: ring.badgeBg, borderColor: ring.badgeBorder },
          isBest && { borderColor: ring.badgeBorderBest },
        ]}
      >
        <Text style={[trustOrnamentStyles.matchPct, { color: ring.pctColor }]}>{matchPercent}%</Text>
        <Text style={[trustOrnamentStyles.matchLabel, { color: ring.labelColor }]}>AI Match</Text>
        {isBest ? <Text style={[trustOrnamentStyles.matchBest, { color: ring.bestColor }]}>BEST</Text> : null}
      </View>
    </Animated.View>
  );
}

const trustOrnamentStyles = StyleSheet.create({
  ringGlow: {
    flexShrink: 0,
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 44,
    ...Platform.select({
      ios: {
        shadowOpacity: 0.75,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 0 },
      },
      android: { elevation: 10 },
      default: {},
    }),
  },
  orbitTrack: {
    position: 'absolute',
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 2,
  },
  orbitRing: {
    position: 'absolute',
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 3.5,
  },
  avatarRingShell: {
    width: 68,
    height: 68,
    borderRadius: 34,
    overflow: 'hidden',
    borderWidth: 2.5,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
      },
      web: { boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)' } as object,
      default: { elevation: 3 },
    }),
  },
  avatarRingImg: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRingInitial: {
    fontSize: 24,
    fontWeight: '800',
  },
  avatarMatchBadge: {
    position: 'absolute',
    bottom: -2,
    alignSelf: 'center',
    minWidth: 52,
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  matchPct: {
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 13,
  },
  matchLabel: {
    fontSize: 7,
    fontWeight: '700',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
  },
  matchBest: {
    marginTop: 1,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});

/** Modal profile hero metrics (aligned with {@link ProfileHeader}). */
const MODAL_COVER_H = 108;
const MODAL_AV = 68;
const MODAL_AVATAR_OVERLAP = Math.round(MODAL_AV * 0.4);

type ModalAboutField = {
  key: string;
  label: string;
  value: string | null | undefined;
};

type AboutFieldVisual = {
  Icon: LucideIcon;
  accent: string;
  bg: string;
  border: string;
};

const ABOUT_FIELD_VISUALS: Record<string, AboutFieldVisual> = {
  bio: {
    Icon: FileText,
    accent: '#7dd3fc',
    bg: 'rgba(14, 116, 144, 0.38)',
    border: 'rgba(125, 211, 252, 0.5)',
  },
  location: {
    Icon: MapPin,
    accent: '#34d399',
    bg: 'rgba(6, 78, 59, 0.42)',
    border: 'rgba(52, 211, 153, 0.45)',
  },
  languages: {
    Icon: Languages,
    accent: '#c4b5fd',
    bg: 'rgba(76, 29, 149, 0.38)',
    border: 'rgba(167, 139, 250, 0.48)',
  },
  occupation: {
    Icon: Briefcase,
    accent: '#fbbf24',
    bg: 'rgba(120, 53, 15, 0.42)',
    border: 'rgba(251, 191, 36, 0.45)',
  },
  purpose: {
    Icon: Target,
    accent: '#f472b6',
    bg: 'rgba(131, 24, 67, 0.38)',
    border: 'rgba(244, 114, 182, 0.45)',
  },
  relationship: {
    Icon: Heart,
    accent: '#fb7185',
    bg: 'rgba(136, 19, 55, 0.38)',
    border: 'rgba(251, 113, 133, 0.45)',
  },
  website: {
    Icon: Link,
    accent: '#38bdf8',
    bg: 'rgba(12, 74, 110, 0.48)',
    border: 'rgba(56, 189, 248, 0.5)',
  },
  joined: {
    Icon: Calendar,
    accent: '#94a3b8',
    bg: 'rgba(51, 65, 85, 0.5)',
    border: 'rgba(148, 163, 184, 0.4)',
  },
};

const DEFAULT_ABOUT_FIELD_VISUAL: AboutFieldVisual = {
  Icon: Sparkles,
  accent: '#7dd3fc',
  bg: 'rgba(30, 58, 138, 0.42)',
  border: 'rgba(125, 211, 252, 0.4)',
};

const ABOUT_FIELD_VISUALS_LIGHT: Record<string, AboutFieldVisual> = {
  bio: {
    Icon: FileText,
    accent: '#0369a1',
    bg: 'rgba(224, 242, 254, 0.95)',
    border: 'rgba(37, 99, 235, 0.22)',
  },
  location: {
    Icon: MapPin,
    accent: '#047857',
    bg: 'rgba(209, 250, 229, 0.95)',
    border: 'rgba(5, 150, 105, 0.22)',
  },
  languages: {
    Icon: Languages,
    accent: '#6d28d9',
    bg: 'rgba(237, 233, 254, 0.95)',
    border: 'rgba(124, 58, 237, 0.22)',
  },
  occupation: {
    Icon: Briefcase,
    accent: '#b45309',
    bg: 'rgba(255, 251, 235, 0.95)',
    border: 'rgba(245, 158, 11, 0.25)',
  },
  purpose: {
    Icon: Target,
    accent: '#be185d',
    bg: 'rgba(252, 231, 243, 0.95)',
    border: 'rgba(219, 39, 119, 0.2)',
  },
  relationship: {
    Icon: Heart,
    accent: '#be123c',
    bg: 'rgba(255, 228, 230, 0.95)',
    border: 'rgba(225, 29, 72, 0.2)',
  },
  website: {
    Icon: Link,
    accent: '#0369a1',
    bg: 'rgba(224, 242, 254, 0.95)',
    border: 'rgba(37, 99, 235, 0.22)',
  },
  joined: {
    Icon: Calendar,
    accent: '#475569',
    bg: 'rgba(241, 245, 249, 0.95)',
    border: 'rgba(100, 116, 139, 0.2)',
  },
};

function aboutFieldVisualFor(key: string, isDark: boolean): AboutFieldVisual {
  if (isDark) return ABOUT_FIELD_VISUALS[key] ?? DEFAULT_ABOUT_FIELD_VISUAL;
  return ABOUT_FIELD_VISUALS_LIGHT[key] ?? ABOUT_FIELD_VISUALS_LIGHT.bio;
}

type ModalAboutGamifiedCardProps = {
  isDark?: boolean;
  isUiZh: boolean;
  displayName: string;
  circleId: string;
  fields: ModalAboutField[];
  interestChips: string[];
  following: number;
  followers: number;
  drops: number;
  onPressCircling?: () => void;
  onPressCircledBy?: () => void;
  onPressDrops?: () => void;
};

/** Cyan / violet glow dossier card for profile About. */
function ModalAboutGamifiedCard({
  isDark = true,
  isUiZh,
  displayName,
  circleId,
  fields,
  interestChips,
  following,
  followers,
  drops,
  onPressCircling,
  onPressCircledBy,
  onPressDrops,
}: ModalAboutGamifiedCardProps) {
  const cardUi = useMemo(() => getAboutGamifyUi(isDark), [isDark]);
  const pulse = useRef(new Animated.Value(0)).current;
  const [copiedFieldKey, setCopiedFieldKey] = useState<string | null>(null);

  const simpleFx = preferSimpleExploreMotion();

  useEffect(() => {
    if (simpleFx) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, simpleFx]);

  const auraScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] });
  const auraOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.78] });
  const iconScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const filledFields = fields.filter((f) => f.value?.trim());
  const profileCompleteness = Math.round(
    (filledFields.length / Math.max(1, fields.length)) * 100
  );
  const completenessWidth = `${Math.max(12, Math.min(100, profileCompleteness))}%`;
  const notSet = isUiZh ? '未填写' : 'Not set';

  const flashCopied = (key: string) => {
    setCopiedFieldKey(key);
    setTimeout(() => setCopiedFieldKey((prev) => (prev === key ? null : prev)), 1400);
  };

  const copyCircleId = async () => {
    const id = circleId.startsWith('@') ? circleId : `@${circleId}`;
    await Clipboard.setStringAsync(id);
    flashCopied('circleId');
    Alert.alert(isUiZh ? '已复制' : 'Copied', id);
  };

  const onFieldPress = async (field: ModalAboutField) => {
    const raw = field.value?.trim();
    if (!raw) return;
    if (field.key === 'website') {
      const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      try {
        const can = await Linking.canOpenURL(url);
        if (can) await Linking.openURL(url);
        else Alert.alert(isUiZh ? '无法打开链接' : 'Cannot open link', url);
      } catch {
        Alert.alert(isUiZh ? '无法打开链接' : 'Cannot open link', url);
      }
      return;
    }
    await Clipboard.setStringAsync(raw);
    flashCopied(field.key);
    Alert.alert(isUiZh ? '已复制' : 'Copied', `${field.label}: ${raw}`);
  };

  const onInterestPress = async (chip: string) => {
    await Clipboard.setStringAsync(chip);
    flashCopied(`interest-${chip}`);
    Alert.alert(isUiZh ? '已复制' : 'Copied', chip);
  };

  return (
    <View style={aboutGamifyStyles.outer}>
      {!simpleFx ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              aboutGamifyStyles.aura,
              { backgroundColor: cardUi.auraBg, opacity: auraOpacity, transform: [{ scale: auraScale }] },
              Platform.OS === 'web' ? ({ boxShadow: cardUi.auraShadow } as object) : null,
            ]}
          />
          <View
            pointerEvents="none"
            style={[aboutGamifyStyles.gridOverlay, cardUi.gridOverlay, { borderColor: cardUi.gridBorder }]}
          />
        </>
      ) : null}
      <View style={[aboutGamifyStyles.inner, cardUi.inner]}>
        {circleId ? (
          <Pressable
            onPress={() => void copyCircleId()}
            accessibilityRole="button"
            accessibilityLabel={isUiZh ? '复制 Circle ID' : 'Copy Circle ID'}
            style={({ pressed }) => [
              aboutGamifyStyles.idBadge,
              cardUi.idBadge,
              pressed && { opacity: 0.86, transform: [{ scale: 0.98 }] },
            ]}
          >
            <BadgeCheck size={12} color={isDark ? '#c4b5fd' : '#2563eb'} strokeWidth={2.4} />
            <Text style={[aboutGamifyStyles.idBadgeText, cardUi.idBadgeText]} numberOfLines={1}>
              {circleId.startsWith('@') ? circleId : `@${circleId}`}
            </Text>
            {copiedFieldKey === 'circleId' ? (
              <Check size={12} color="#86efac" strokeWidth={2.5} />
            ) : (
              <Copy size={11} color={isDark ? '#c4b5fd' : '#2563eb'} strokeWidth={2} />
            )}
          </Pressable>
        ) : null}

        <View style={aboutGamifyStyles.header}>
          {simpleFx ? (
            <View style={[aboutGamifyStyles.iconRing, cardUi.iconRing]}>
              <User size={22} color={isDark ? '#7dd3fc' : '#2563eb'} strokeWidth={2.3} />
            </View>
          ) : (
            <Animated.View style={[aboutGamifyStyles.iconRing, cardUi.iconRing, { transform: [{ scale: iconScale }] }]}>
              <User size={22} color={isDark ? '#7dd3fc' : '#2563eb'} strokeWidth={2.3} />
            </Animated.View>
          )}
          <View style={aboutGamifyStyles.headerText}>
            <Text style={[aboutGamifyStyles.title, cardUi.title]}>{isUiZh ? '资料' : 'About'}</Text>
            <Text style={[aboutGamifyStyles.subtitle, cardUi.subtitle]} numberOfLines={1}>
              {displayName}
            </Text>
          </View>
        </View>

        <View style={aboutGamifyStyles.xpRow}>
          <Text style={[aboutGamifyStyles.xpLabel, cardUi.xpLabel]}>{isUiZh ? '资料完整度' : 'Profile level'}</Text>
          <Text style={[aboutGamifyStyles.xpValue, cardUi.xpValue]}>{profileCompleteness}%</Text>
        </View>
        <View style={[aboutGamifyStyles.xpTrack, cardUi.xpTrack]}>
          <Animated.View style={[aboutGamifyStyles.xpFill, { width: completenessWidth }]} />
          <View style={aboutGamifyStyles.xpShine} />
        </View>

        <View style={[aboutGamifyStyles.dossierLog, cardUi.dossierLog]}>
          <View style={aboutGamifyStyles.dossierHeader}>
            <Sparkles size={14} color={isDark ? '#38bdf8' : '#2563eb'} strokeWidth={2.2} />
            <Text style={[aboutGamifyStyles.dossierTitle, cardUi.dossierTitle]}>
              {isUiZh ? '玩家档案' : 'Player dossier'}
            </Text>
          </View>
          {fields.map((field) => {
            const visual = aboutFieldVisualFor(field.key, isDark);
            const { Icon } = visual;
            const raw = field.value?.trim() || '';
            const displayValue = raw || notSet;
            const hasValue = Boolean(raw);
            const showRowCard = hasValue || !isDark;
            const isWebsite = field.key === 'website' && hasValue;
            const isCopied = copiedFieldKey === field.key;

            return (
              <Pressable
                key={field.key}
                onPress={() => void onFieldPress(field)}
                disabled={!hasValue}
                accessibilityRole="button"
                accessibilityState={{ disabled: !hasValue }}
                accessibilityLabel={
                  hasValue
                    ? isWebsite
                      ? `${field.label}, ${displayValue}, ${isUiZh ? '打开链接' : 'open link'}`
                      : `${field.label}, ${displayValue}, ${isUiZh ? '复制' : 'copy'}`
                    : `${field.label}, ${displayValue}`
                }
                style={({ pressed }) => [
                  aboutGamifyStyles.dossierRow,
                  showRowCard && aboutGamifyStyles.dossierRowHookable,
                  showRowCard && cardUi.dossierRowHookable,
                  showRowCard && pressed && aboutGamifyStyles.dossierRowPressed,
                ]}
              >
                <View
                  style={[
                    aboutGamifyStyles.fieldIconOrb,
                    { backgroundColor: visual.bg, borderColor: visual.border },
                  ]}
                >
                  <Icon size={17} color={visual.accent} strokeWidth={2.2} />
                </View>
                <View style={aboutGamifyStyles.dossierCopy}>
                  <Text style={[aboutGamifyStyles.fieldLabel, { color: visual.accent }]}>{field.label}</Text>
                  <Text
                    style={[
                      aboutGamifyStyles.fieldValue,
                      cardUi.fieldValue,
                      hasValue && aboutGamifyStyles.fieldValueSet,
                      hasValue && cardUi.fieldValueSet,
                    ]}
                    numberOfLines={3}
                  >
                    {displayValue}
                  </Text>
                </View>
                {hasValue ? (
                  <View style={[aboutGamifyStyles.fieldHook, cardUi.fieldHook, { borderColor: visual.border }]}>
                    {isCopied ? (
                      <Check size={14} color="#86efac" strokeWidth={2.5} />
                    ) : isWebsite ? (
                      <Link size={14} color={visual.accent} strokeWidth={2.2} />
                    ) : (
                      <Copy size={14} color={visual.accent} strokeWidth={2} />
                    )}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {interestChips.length > 0 ? (
          <>
            <Text style={[aboutGamifyStyles.sectionLabel, cardUi.sectionLabel]}>
              {isUiZh ? '兴趣' : 'Interests'}
            </Text>
            <View style={aboutGamifyStyles.personaRow}>
              {interestChips.map((chip) => {
                const InterestIcon = interestIconFor(chip);
                return (
                  <Pressable
                    key={chip}
                    onPress={() => void onInterestPress(chip)}
                    accessibilityRole="button"
                    accessibilityLabel={`${isUiZh ? '复制兴趣' : 'Copy interest'}: ${chip}`}
                    style={({ pressed }) => [
                      aboutGamifyStyles.personaChip,
                      cardUi.personaChip,
                      pressed && { opacity: 0.88, transform: [{ scale: 0.97 }] },
                    ]}
                  >
                    <InterestIcon size={13} color={isDark ? '#bae6fd' : '#2563eb'} strokeWidth={2.2} />
                    <Text style={[aboutGamifyStyles.personaChipText, cardUi.personaChipText]}>{chip}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        <View style={aboutGamifyStyles.statsRow}>
          {(
            [
              {
                key: 'following' as const,
                label: 'Circling',
                value: following,
                Icon: UserPlus,
                accent: isDark ? '#38bdf8' : '#2563eb',
                bg: isDark ? 'rgba(12, 74, 110, 0.55)' : 'rgba(224, 242, 254, 0.95)',
                border: isDark ? 'rgba(56, 189, 248, 0.45)' : 'rgba(37, 99, 235, 0.2)',
                onPress: onPressCircling,
              },
              {
                key: 'followers' as const,
                label: 'Circled by',
                value: followers,
                Icon: Users,
                accent: isDark ? '#c4b5fd' : '#7c3aed',
                bg: isDark ? 'rgba(76, 29, 149, 0.45)' : 'rgba(237, 233, 254, 0.95)',
                border: isDark ? 'rgba(167, 139, 250, 0.45)' : 'rgba(124, 58, 237, 0.2)',
                onPress: onPressCircledBy,
              },
              {
                key: 'drops' as const,
                label: 'Drops',
                value: drops,
                Icon: MessageCircle,
                accent: isDark ? '#fbbf24' : '#d97706',
                bg: isDark ? 'rgba(120, 53, 15, 0.48)' : 'rgba(255, 251, 235, 0.95)',
                border: isDark ? 'rgba(251, 191, 36, 0.42)' : 'rgba(245, 158, 11, 0.25)',
                onPress: onPressDrops,
              },
            ] as const
          ).map((stat) => (
            <Pressable
              key={stat.key}
              onPress={stat.onPress}
              disabled={!stat.onPress}
              accessibilityRole="button"
              accessibilityLabel={stat.label}
              style={({ pressed }) => [
                aboutGamifyStyles.statOrb,
                cardUi.statOrb,
                { backgroundColor: stat.bg, borderColor: stat.border },
                stat.onPress && pressed && { opacity: 0.88, transform: [{ scale: 0.97 }] },
              ]}
            >
              <stat.Icon size={16} color={stat.accent} strokeWidth={2.2} />
              <Text style={[aboutGamifyStyles.statValue, cardUi.statValue]}>{stat.value}</Text>
              <Text style={[aboutGamifyStyles.statLabel, cardUi.statLabel, { color: stat.accent }]}>{stat.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const aboutGamifyStyles = StyleSheet.create({
  outer: {
    alignSelf: 'stretch',
    width: '100%',
    borderRadius: 20,
    overflow: 'visible',
  },
  aura: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
    ...Platform.select({
      ios: {
        shadowColor: '#38bdf8',
        shadowOpacity: 0.85,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 0 },
      },
      android: { elevation: 10 },
      web: {
        boxShadow:
          '0 0 32px rgba(56, 189, 248, 0.5), 0 0 56px rgba(99, 102, 241, 0.28), 0 0 12px rgba(125, 211, 252, 0.35)',
      } as object,
      default: {},
    }),
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 20,
    opacity: 0.38,
    borderWidth: 1,
    borderColor: 'rgba(125, 211, 252, 0.22)',
    ...Platform.select({
      web: {
        backgroundImage:
          'repeating-linear-gradient(0deg, rgba(56,189,248,0.06) 0px, rgba(56,189,248,0.06) 1px, transparent 1px, transparent 14px), repeating-linear-gradient(90deg, rgba(99,102,241,0.06) 0px, rgba(99,102,241,0.06) 1px, transparent 1px, transparent 14px), radial-gradient(ellipse at 15% 0%, rgba(56,189,248,0.3) 0%, transparent 55%), radial-gradient(ellipse at 95% 100%, rgba(99,102,241,0.32) 0%, transparent 50%)',
      } as object,
      default: {
        backgroundColor: 'rgba(30, 27, 75, 0.15)',
      },
    }),
  },
  inner: {
    borderRadius: 20,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.5)',
    backgroundColor: 'rgba(8, 15, 35, 0.94)',
    ...Platform.select({
      web: {
        backgroundImage:
          'linear-gradient(145deg, rgba(30, 27, 75, 0.95) 0%, rgba(15, 23, 42, 0.98) 45%, rgba(12, 74, 110, 0.45) 100%)',
        boxShadow: 'inset 0 1px 0 rgba(186, 230, 253, 0.22), inset 0 -12px 32px rgba(0,0,0,0.32)',
      } as object,
      default: {},
    }),
  },
  idBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '58%',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(49, 46, 129, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.55)',
    ...Platform.select({
      web: { cursor: 'pointer' } as object,
      default: {},
    }),
  },
  idBadgeText: {
    color: '#e9d5ff',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingRight: 88,
  },
  iconRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(30, 58, 138, 0.75)',
    borderWidth: 2,
    borderColor: '#38bdf8',
    ...Platform.select({
      ios: {
        shadowColor: '#38bdf8',
        shadowOpacity: 0.8,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 0 },
      },
      web: { boxShadow: '0 0 18px rgba(56, 189, 248, 0.7)' } as object,
      default: { elevation: 6 },
    }),
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    color: '#e0f2fe',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    color: '#7dd3fc',
    fontSize: 13,
    fontWeight: '600',
  },
  xpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  xpLabel: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  xpValue: {
    color: '#bae6fd',
    fontSize: 13,
    fontWeight: '800',
  },
  xpTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#0ea5e9',
    ...Platform.select({
      web: {
        backgroundImage: 'linear-gradient(90deg, #1d4ed8 0%, #38bdf8 50%, #a5f3fc 100%)',
        boxShadow: '0 0 12px rgba(56, 189, 248, 0.75)',
      } as object,
      default: {},
    }),
  },
  xpShine: {
    position: 'absolute',
    top: 1,
    left: 8,
    right: 8,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  sectionLabel: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.55,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  dossierLog: {
    marginTop: 2,
    padding: 12,
    borderRadius: 14,
    gap: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
    borderLeftWidth: 3,
    borderLeftColor: '#38bdf8',
  },
  dossierHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dossierTitle: {
    color: '#bae6fd',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  dossierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  dossierRowHookable: {
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.2)',
  },
  dossierRowPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  fieldIconOrb: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
  dossierCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.45,
    textTransform: 'uppercase',
  },
  fieldValue: {
    color: '#64748b',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  fieldValueSet: {
    color: '#f0f9ff',
    fontWeight: '600',
  },
  fieldHook: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderWidth: 1,
    flexShrink: 0,
  },
  personaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  personaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(30, 58, 138, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(125, 211, 252, 0.4)',
  },
  personaChipText: {
    color: '#bae6fd',
    fontSize: 12,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  statOrb: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  statValue: {
    color: '#f0f9ff',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
  },
  statLabel: {
    color: '#7dd3fc',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});

type ModalGhostGamifiedCardProps = {
  isDark?: boolean;
  isUiZh: boolean;
  presenceLabel: string;
  aiMatchPercent: number;
  personaLabels: string[];
  trust: number | string;
  activity: number | string;
  reviews: string;
  ghostNotes: string[];
  contactNote: string;
  contactNoteLoading: boolean;
  statusReviewsLoading: boolean;
  reviewRows: Array<{
    id: string;
    reviewerDisplayName: string;
    rating: number;
    body: string;
    createdAt: number;
  }>;
};

/** Gold glow + quest-log styling for profile Ghost AI intel. */
function ModalGhostGamifiedCard({
  isDark = true,
  isUiZh,
  presenceLabel,
  aiMatchPercent,
  personaLabels,
  trust,
  activity,
  reviews,
  ghostNotes,
  contactNote,
  contactNoteLoading,
  statusReviewsLoading,
  reviewRows,
}: ModalGhostGamifiedCardProps) {
  const cardUi = useMemo(() => getGhostGamifyUi(isDark), [isDark]);
  const pulse = useRef(new Animated.Value(0)).current;
  const simpleFx = preferSimpleExploreMotion();

  useEffect(() => {
    if (simpleFx) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 2000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 2000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, simpleFx]);

  const auraScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });
  const auraOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.85] });
  const iconScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const syncWidth = `${Math.max(8, Math.min(100, aiMatchPercent))}%`;

  return (
    <View style={ghostGamifyStyles.outer}>
      {!simpleFx ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              ghostGamifyStyles.aura,
              { backgroundColor: cardUi.auraBg, opacity: auraOpacity, transform: [{ scale: auraScale }] },
              Platform.OS === 'web' ? ({ boxShadow: cardUi.auraShadow } as object) : null,
            ]}
          />
          <View
            pointerEvents="none"
            style={[ghostGamifyStyles.gridOverlay, cardUi.gridOverlay, { borderColor: cardUi.gridBorder }]}
          />
        </>
      ) : null}
      <View style={[ghostGamifyStyles.inner, cardUi.inner]}>
        <View style={[ghostGamifyStyles.matchBadge, cardUi.matchBadge]}>
          <Sparkles size={12} color={isDark ? '#fde68a' : '#d97706'} strokeWidth={2.4} />
          <Text style={[ghostGamifyStyles.matchBadgeText, cardUi.matchBadgeText]}>
            {aiMatchPercent}% {isUiZh ? '同步' : 'SYNC'}
          </Text>
        </View>

        <View style={ghostGamifyStyles.header}>
          {simpleFx ? (
            <View style={[ghostGamifyStyles.iconRing, cardUi.iconRing]}>
              <Ghost size={22} color={isDark ? '#fcd34d' : '#d97706'} strokeWidth={2.3} />
            </View>
          ) : (
            <Animated.View style={[ghostGamifyStyles.iconRing, cardUi.iconRing, { transform: [{ scale: iconScale }] }]}>
              <Ghost size={22} color={isDark ? '#fcd34d' : '#d97706'} strokeWidth={2.3} />
            </Animated.View>
          )}
          <View style={ghostGamifyStyles.headerText}>
            <Text style={[ghostGamifyStyles.title, cardUi.title]}>Ghost AI</Text>
            <Text style={[ghostGamifyStyles.subtitle, cardUi.subtitle]} numberOfLines={2}>
              {presenceLabel}
            </Text>
          </View>
        </View>

        <View style={ghostGamifyStyles.xpRow}>
          <Text style={[ghostGamifyStyles.xpLabel, cardUi.xpLabel]}>{isUiZh ? '契合度' : 'Affinity'}</Text>
          <Text style={[ghostGamifyStyles.xpValue, cardUi.xpValue]}>{aiMatchPercent}%</Text>
        </View>
        <View style={[ghostGamifyStyles.xpTrack, cardUi.xpTrack]}>
          <Animated.View style={[ghostGamifyStyles.xpFill, { width: syncWidth }]} />
          <View style={ghostGamifyStyles.xpShine} />
        </View>

        <Text style={[ghostGamifyStyles.sectionLabel, cardUi.sectionLabel]}>{isUiZh ? '状态' : 'State'}</Text>
        <View style={ghostGamifyStyles.personaRow}>
          {personaLabels.map((label) => (
            <View key={label} style={[ghostGamifyStyles.personaChip, cardUi.personaChip]}>
              <Text style={[ghostGamifyStyles.personaChipText, cardUi.personaChipText]}>{label}</Text>
            </View>
          ))}
        </View>

        <View style={ghostGamifyStyles.statsRow}>
          {(
            [
              { key: 'trust', label: isUiZh ? '综合' : 'Composite', value: trust },
              { key: 'activity', label: isUiZh ? '本周活跃' : 'Days active', value: activity },
              { key: 'reviews', label: isUiZh ? '平均评分' : 'Avg rating', value: reviews },
            ] as const
          ).map((stat) => (
            <View key={stat.key} style={[ghostGamifyStyles.statOrb, cardUi.statOrb]}>
              <Text style={[ghostGamifyStyles.statValue, cardUi.statValue]}>{stat.value}</Text>
              <Text style={[ghostGamifyStyles.statLabel, cardUi.statLabel]}>{stat.label}</Text>
            </View>
          ))}
        </View>

        <View style={[ghostGamifyStyles.questLog, cardUi.dossierLog]}>
          <View style={ghostGamifyStyles.questHeader}>
            <Sparkles size={14} color={isDark ? '#fbbf24' : '#d97706'} strokeWidth={2.2} />
            <Text style={[ghostGamifyStyles.questTitle, cardUi.dossierTitle]}>
              {isUiZh ? 'Ghost 情报' : 'Ghost intel'}
            </Text>
          </View>
          {ghostNotes.map((tip, idx) => (
            <View key={`ghost-tip-${idx}`} style={ghostGamifyStyles.questRow}>
              <View style={ghostGamifyStyles.questBullet}>
                <Text style={ghostGamifyStyles.questBulletText}>{idx + 1}</Text>
              </View>
              <Text style={[ghostGamifyStyles.questBody, cardUi.fieldValueSet]}>{tip}</Text>
            </View>
          ))}
        </View>

        {!contactNoteLoading && contactNote.trim() ? (
          <View style={ghostGamifyStyles.sideQuest}>
            <Text style={[ghostGamifyStyles.sectionLabel, cardUi.sectionLabel]}>
              {isUiZh ? '你的备注' : 'Your note'}
            </Text>
            <Text style={[ghostGamifyStyles.questBody, cardUi.fieldValueSet]}>{contactNote.trim()}</Text>
          </View>
        ) : null}

        {statusReviewsLoading ? (
          <ActivityIndicator size="small" color="#fbbf24" style={{ marginTop: 10 }} />
        ) : reviewRows.length > 0 ? (
          <View style={ghostGamifyStyles.sideQuest}>
            <Text style={[ghostGamifyStyles.sectionLabel, cardUi.sectionLabel]}>
              {isUiZh ? '社区评价' : 'Community reviews'}
            </Text>
            {reviewRows.slice(0, 3).map((r) => (
              <View key={r.id} style={ghostGamifyStyles.reviewRow}>
                <Text style={[ghostGamifyStyles.reviewAuthor, cardUi.reviewAuthor]}>{r.reviewerDisplayName}</Text>
                <Text style={[ghostGamifyStyles.questBody, cardUi.fieldValueSet]} numberOfLines={3}>
                  {r.body}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const ghostGamifyStyles = StyleSheet.create({
  outer: {
    alignSelf: 'stretch',
    width: '100%',
    borderRadius: 20,
    overflow: 'visible',
    marginTop: 4,
  },
  aura: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
    backgroundColor: 'rgba(251, 191, 36, 0.22)',
    ...Platform.select({
      ios: {
        shadowColor: '#fbbf24',
        shadowOpacity: 0.9,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 0 },
      },
      android: { elevation: 12 },
      web: {
        boxShadow:
          '0 0 32px rgba(251, 191, 36, 0.55), 0 0 64px rgba(245, 158, 11, 0.28), 0 0 12px rgba(253, 224, 71, 0.4)',
      } as object,
      default: {},
    }),
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 20,
    opacity: 0.35,
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.2)',
    ...Platform.select({
      web: {
        backgroundImage:
          'repeating-linear-gradient(0deg, rgba(251,191,36,0.06) 0px, rgba(251,191,36,0.06) 1px, transparent 1px, transparent 14px), repeating-linear-gradient(90deg, rgba(251,191,36,0.05) 0px, rgba(251,191,36,0.05) 1px, transparent 1px, transparent 14px), radial-gradient(ellipse at 20% 0%, rgba(251,191,36,0.28) 0%, transparent 55%), radial-gradient(ellipse at 90% 100%, rgba(180,83,9,0.35) 0%, transparent 50%)',
      } as object,
      default: {
        backgroundColor: 'rgba(120, 53, 15, 0.12)',
      },
    }),
  },
  inner: {
    borderRadius: 20,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(251, 191, 36, 0.55)',
    backgroundColor: 'rgba(15, 10, 2, 0.92)',
    ...Platform.select({
      web: {
        backgroundImage:
          'linear-gradient(145deg, rgba(69, 26, 3, 0.95) 0%, rgba(15, 23, 42, 0.98) 42%, rgba(120, 53, 15, 0.55) 100%)',
        boxShadow: 'inset 0 1px 0 rgba(253, 224, 71, 0.25), inset 0 -12px 32px rgba(0,0,0,0.35)',
      } as object,
      default: {},
    }),
  },
  matchBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(120, 53, 15, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.65)',
  },
  matchBadgeText: {
    color: '#fde68a',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingRight: 88,
  },
  iconRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(120, 53, 15, 0.75)',
    borderWidth: 2,
    borderColor: '#fbbf24',
    ...Platform.select({
      ios: {
        shadowColor: '#fbbf24',
        shadowOpacity: 0.85,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 0 },
      },
      web: { boxShadow: '0 0 18px rgba(251, 191, 36, 0.75)' } as object,
      default: { elevation: 6 },
    }),
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    color: '#fef3c7',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    color: '#fcd34d',
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.9,
  },
  xpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  xpLabel: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  xpValue: {
    color: '#fde68a',
    fontSize: 13,
    fontWeight: '800',
  },
  xpTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#f59e0b',
    ...Platform.select({
      web: {
        backgroundImage: 'linear-gradient(90deg, #b45309 0%, #fbbf24 45%, #fde68a 100%)',
        boxShadow: '0 0 12px rgba(251, 191, 36, 0.8)',
      } as object,
      default: {},
    }),
  },
  xpShine: {
    position: 'absolute',
    top: 1,
    left: 8,
    right: 8,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  sectionLabel: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.55,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  personaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  personaChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(180, 83, 9, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.45)',
  },
  personaChipText: {
    color: '#fde68a',
    fontSize: 12,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  statOrb: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(69, 26, 3, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.4)',
    ...Platform.select({
      web: {
        backgroundImage: 'linear-gradient(180deg, rgba(251,191,36,0.18) 0%, rgba(15,23,42,0.9) 100%)',
      } as object,
      default: {},
    }),
  },
  statValue: {
    color: '#fef3c7',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
  },
  statLabel: {
    color: '#fbbf24',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  questLog: {
    marginTop: 4,
    padding: 12,
    borderRadius: 14,
    gap: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.28)',
    borderLeftWidth: 3,
    borderLeftColor: '#fbbf24',
  },
  questHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  questTitle: {
    color: '#fde68a',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  questRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  questBullet: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(251, 191, 36, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.5)',
  },
  questBulletText: {
    color: '#fde68a',
    fontSize: 11,
    fontWeight: '800',
  },
  questBody: {
    flex: 1,
    color: '#e7e5e4',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  sideQuest: {
    gap: 8,
    paddingTop: 4,
  },
  reviewRow: {
    gap: 4,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(251, 191, 36, 0.2)',
  },
  reviewAuthor: {
    color: '#fde68a',
    fontSize: 13,
    fontWeight: '700',
  },
});

/**
 * Shared profile content (load + layout) for {@link UserProfileModal} and {@link UserProfileScreen}.
 * Flat “Telegram-style” layout: avatar, last-seen status with chevron to reveal Circle / Message / Mute / Call / Video, shared media. Account share / QR opens from the display name when wired.
 */
export function UserProfileBody({
  sessionUserId,
  targetUserId,
  darkMode = false,
  overflowMenuOpenRef,
  onToggleTheme,
  onOpenDirectMessage,
  onAfterOpenDm,
  onInviteVoiceCall,
  onOpenAccountShare,
  onOpenReportUser,
  onOpenEditContact,
  onCreateNote,
  onOpenFriendsNotesFeed,
  initialProfile = null,
  variant = 'screen',
  onModalClose,
}: UserProfileBodyProps) {
  const { toggleTheme: shellToggleTheme } = useShellTheme();
  const handleToggleTheme = onToggleTheme ?? shellToggleTheme;

  type ProfileBottomTab = 'drops' | 'info' | 'notes' | 'status';
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [openingDm, setOpeningDm] = useState(false);
  const [drops, setDrops] = useState<unknown[]>([]);
  const [dropsLoading, setDropsLoading] = useState(false);
  const [dropsError, setDropsError] = useState<string | null>(null);
  const [circleBusy, setCircleBusy] = useState(false);
  const [overflowMenuVisible, setOverflowMenuVisible] = useState(false);
  /** Peer profile: Circle / Message / … bar starts collapsed; chevron in the status row expands it. */
  const [peerActionsOpen, setPeerActionsOpen] = useState(false);
  const [followsOpen, setFollowsOpen] = useState(false);
  const [followsMode, setFollowsMode] = useState<'following' | 'followers'>('following');
  const [followRows, setFollowRows] = useState<ProfileFollowUser[]>([]);
  const [followsLoading, setFollowsLoading] = useState(false);
  const [followsErr, setFollowsErr] = useState<string | null>(null);
  const [viewerDisplayName, setViewerDisplayName] = useState('');
  const [viewerAvatarUrl, setViewerAvatarUrl] = useState<string | null>(null);
  const [profileDropPosts, setProfileDropPosts] = useState<DropPost[]>([]);
  const [visiblePostId, setVisiblePostId] = useState<string | null>(null);
  const [repliesPost, setRepliesPost] = useState<DropPost | null>(null);
  const [translationPanel, setTranslationPanel] = useState<{
    originalText: string;
    translatedText: string;
    languageLabel: string;
  } | null>(null);
  const [webDropEdit, setWebDropEdit] = useState<{ postId: string; text: string } | null>(null);
  const [nestedProfileUserId, setNestedProfileUserId] = useState<string | null>(null);
  const defaultProfileTab: ProfileBottomTab = variant === 'modal' ? 'info' : 'drops';
  const [activeProfileTab, setActiveProfileTab] = useState<ProfileBottomTab>(defaultProfileTab);
  const [contactNote, setContactNote] = useState('');
  const [contactNoteLoading, setContactNoteLoading] = useState(false);
  const [statusReviews, setStatusReviews] = useState<UserProfileReview[]>([]);
  const [statusReviewsLoading, setStatusReviewsLoading] = useState(false);
  const [reviewRating, setReviewRating] = useState(4);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editReviewRating, setEditReviewRating] = useState(4);
  const [editReviewBody, setEditReviewBody] = useState('');
  const [reviewActionBusyId, setReviewActionBusyId] = useState<string | null>(null);

  const { theme } = useShellTheme();
  const { lang, t } = useAppUiLocale();
  const [modalCircleIdCopied, setModalCircleIdCopied] = useState(false);
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isModal = variant === 'modal';
  const cinematicCoverHeight = isModal
    ? Math.max(280, Math.round(windowHeight * 0.46))
    : MODAL_CINEMATIC_COVER_H;
  const cinematicCoverGradId = useId().replace(/:/g, '');
  const isUiZh = lang === 'zh';
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 55 }).current;
  const onProfileDropViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<DropPost>[] }) => {
      const row = viewableItems.find((v) => v.isViewable);
      if (row?.item?.id) setVisiblePostId(row.item.id);
      else if (!viewableItems.some((v) => v.isViewable)) setVisiblePostId(null);
    },
    []
  );

  type ProfileCircleUpdatedPayload = {
    actorUserId: string;
    targetUserId: string;
    circled: boolean;
    actorStats?: { followersCount?: number; followingCount?: number };
    targetStats?: { followersCount?: number; followingCount?: number };
  };

  function prefFromServerSec(sec: number): DmAutoDeletePref {
    if (sec >= 604800) return '7d';
    if (sec >= 86400) return '1d';
    return 'off';
  }

  type ChatListPrefs = ReturnType<typeof useChatListPreferencesStore.getState>;
  const toggleMute = useChatListPreferencesStore((s: ChatListPrefs) => s.toggleMute);
  const isDmMuted = useChatListPreferencesStore((s: ChatListPrefs) =>
    targetUserId ? s.isMuted('private', `dm:${targetUserId}`) : false
  );

  /** Match shell / Drops canvas so the feed is not a different color slab than the header. */
  const cinematicUi = useMemo(() => getProfileCinematicUi(darkMode), [darkMode]);
  const statusTabUi = useMemo(() => getModalStatusTabUi(darkMode), [darkMode]);
  const bg = isModal ? cinematicUi.pageBg : darkMode ? theme.bg : '#ffffff';
  const surface = darkMode ? theme.surface2 : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.22)' : 'rgba(0, 0, 0, 0.06)';
  const iconStroke = darkMode ? '#e2e8f0' : '#0f172a';
  const accentSoft = darkMode ? 'rgba(56, 189, 248, 0.22)' : '#e0f2fe';
  const accentText = darkMode ? '#7dd3fc' : '#0369a1';
  const bottomNavGap = Math.max(6, insets.bottom);
  const contentBottomPad = isModal ? Math.max(insets.bottom, 12) + 24 : Math.max(insets.bottom, 16) + 20;

  useEffect(() => {
    if (!sessionUserId || !targetUserId) {
      setProfile(null);
      setErr(null);
      setLoading(false);
      return;
    }
    let cancelled = false;

    const instantSeed =
      initialProfile?.peerUserId === targetUserId
        ? initialProfile
        : takePrefetchedPublicProfile(sessionUserId, targetUserId);

    if (instantSeed) {
      setProfile(instantSeed);
      setLoading(false);
      setErr(null);
    } else {
      setProfile(null);
      setLoading(true);
      setErr(null);
    }
    setDrops([]);
    setDropsError(null);

    void (async () => {
      try {
        const p = await fetchUserPublicProfileApi(sessionUserId, targetUserId);
        if (!cancelled) {
          setProfile(p);
          cachePublicProfile(sessionUserId, targetUserId, p);
          setErr(null);
        }
      } catch (e) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : String(e);
          if (!instantSeed) setErr(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [sessionUserId, targetUserId, initialProfile]);

  useEffect(() => {
    setActiveProfileTab(variant === 'modal' ? 'info' : 'drops');
  }, [targetUserId, variant]);

  useEffect(() => {
    const peer = targetUserId?.trim();
    if (!peer) {
      setContactNote('');
      setContactNoteLoading(false);
      return;
    }
    let cancelled = false;
    setContactNoteLoading(true);
    void (async () => {
      try {
        const note = await getContactNote(peer);
        if (!cancelled) setContactNote(note);
      } catch {
        if (!cancelled) setContactNote('');
      } finally {
        if (!cancelled) setContactNoteLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetUserId]);

  useEffect(() => {
    const wantsStatusData =
      activeProfileTab === 'status' || (isModal && activeProfileTab === 'info');
    if (!sessionUserId || !targetUserId || !wantsStatusData) {
      return;
    }
    const seeded = profile?.statusInsights?.recentReviews;
    if (seeded?.length) {
      setStatusReviews(seeded);
    }
    let cancelled = false;
    if (!seeded?.length) setStatusReviewsLoading(true);
    void (async () => {
      try {
        const rows = await fetchUserProfileReviewsApi(sessionUserId, targetUserId, { limit: 12, offset: 0 });
        if (!cancelled) {
          setStatusReviews(rows);
        }
      } catch {
        if (!cancelled && !seeded?.length) {
          setStatusReviews([]);
        }
      } finally {
        if (!cancelled) setStatusReviewsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, targetUserId, activeProfileTab, isModal, profile?.statusInsights?.recentReviews]);

  useEffect(() => {
    setPeerActionsOpen(false);
  }, [targetUserId]);

  useEffect(() => {
    if (!sessionUserId || !targetUserId || !profile || profile.isSelf) return;
    let cancelled = false;
    void (async () => {
      try {
        const row = await fetchDmPrefsApi(sessionUserId, targetUserId);
        if (cancelled || !row.dmPrefs) return;
        await setDmAutoDeletePref(targetUserId, prefFromServerSec(row.dmPrefs.myAutoDeleteSec));
        await setDisableSharingPref(targetUserId, row.dmPrefs.myDisableSharing);
      } catch {
        /* older API or offline */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, targetUserId, profile]);

  useEffect(() => {
    if (!sessionUserId || !targetUserId) {
      setDrops([]);
      setDropsLoading(false);
      setDropsError(null);
      return;
    }
    if (activeProfileTab !== 'drops') {
      return;
    }
    let cancelled = false;
    if (!drops.length) {
      setDropsLoading(true);
      setDropsError(null);
    }
    void (async () => {
      try {
        const items = await fetchUserProfileDropsApi(sessionUserId, targetUserId, 72);
        if (!cancelled) {
          setDrops(items);
          setDropsError(null);
        }
      } catch {
        if (!cancelled) {
          setDrops([]);
          setDropsError('Could not load drops. You can try again later.');
        }
      } finally {
        if (!cancelled) setDropsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, targetUserId, activeProfileTab, drops.length]);

  useEffect(() => {
    setProfileDropPosts(
      drops.map((raw) => mapDropPost(asDropRow(raw))).filter((p) => Boolean(p.id))
    );
  }, [drops]);

  useEffect(() => {
    if (!sessionUserId) {
      setViewerDisplayName('');
      setViewerAvatarUrl(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setViewerDisplayName(s.displayName || (isUiZh ? 'Circle 用户' : 'Circle user'));
        setViewerAvatarUrl(s.avatarUrl ?? null);
      } catch {
        if (!cancelled) {
          setViewerDisplayName(isUiZh ? 'Circle 用户' : 'Circle user');
          setViewerAvatarUrl(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, isUiZh]);

  useEffect(() => {
    if (!sessionUserId || !targetUserId) return;
    let socket: Socket | null = null;
    let cancelled = false;

    const applyCounts = (
      next:
        | {
            followersCount?: number;
            followingCount?: number;
          }
        | undefined
    ) => {
      if (!next) return;
      setProfile((prev) => {
        if (!prev) return prev;
        const stats = prev.stats ?? {
          circlesJoined: 0,
          dropsPosted: 0,
          roomsHosted: 0,
          roomsJoined: 0,
          followersCount: 0,
          followingCount: 0,
        };
        return {
          ...prev,
          stats: {
            ...stats,
            followersCount: Number(next.followersCount ?? stats.followersCount ?? 0),
            followingCount: Number(next.followingCount ?? stats.followingCount ?? 0),
          },
        };
      });
    };

    void (async () => {
      try {
        const s = await ensureSession();
        if (cancelled || !s.accessToken) return;
        const url = circleApiBaseUrl();
        socket = io(url, {
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 800,
          timeout: 20000,
        });
        const identify = () => {
          socket?.emit('identify_app', { accessToken: s.accessToken });
        };
        const onCirclesUpdated = (payload: unknown) => {
          if (!payload || typeof payload !== 'object') return;
          const p = payload as ProfileCircleUpdatedPayload;
          if (typeof p.actorUserId !== 'string' || typeof p.targetUserId !== 'string') return;
          if (typeof p.circled !== 'boolean') return;
          if (p.targetUserId === targetUserId) {
            applyCounts(p.targetStats);
            if (p.actorUserId === sessionUserId) {
              setProfile((prev) => (prev ? { ...prev, isFollowing: p.circled } : prev));
            }
          }
          if (p.actorUserId === targetUserId) {
            applyCounts(p.actorStats);
          }
        };
        socket.on('connect', identify);
        socket.on('profile_circles_updated', onCirclesUpdated);
        if (socket.connected) identify();
      } catch {
        /* keep profile usable without realtime */
      }
    })();

    return () => {
      cancelled = true;
      socket?.removeAllListeners();
      socket?.disconnect();
    };
  }, [sessionUserId, targetUserId]);

  const onMessage = useCallback(async () => {
    if (!sessionUserId || !targetUserId || profile?.isSelf) return;
    if (!onOpenDirectMessage) {
      Alert.alert('Messages', 'Direct messages are not available here.');
      return;
    }
    setOpeningDm(true);
    try {
      const dm = await openDmApi(sessionUserId, targetUserId);
      writeChatRouteMemoryCache(sessionUserId, 'dm', targetUserId, dm.chatId);
      onOpenDirectMessage(targetUserId);
      onAfterOpenDm?.();
    } catch (e) {
      Alert.alert('Could not open chat', e instanceof Error ? e.message : String(e));
    } finally {
      setOpeningDm(false);
    }
  }, [sessionUserId, targetUserId, profile?.isSelf, onOpenDirectMessage, onAfterOpenDm]);

  const onToggleCircle = useCallback(async () => {
    if (!sessionUserId || !targetUserId || profile?.isSelf || !profile) return;
    setCircleBusy(true);
    try {
      const next = await setCircleCreatorApi(sessionUserId, targetUserId, !profile.isFollowing);
      setProfile((p) => (p ? { ...p, isFollowing: next } : p));
    } catch (e) {
      Alert.alert('Contacts', e instanceof Error ? e.message : String(e));
    } finally {
      setCircleBusy(false);
    }
  }, [sessionUserId, targetUserId, profile]);

  const openSelfOverflow = useCallback(() => {
    if (!profile?.isSelf) return;
    if (onToggleTheme) {
      Alert.alert('Options', undefined, [
        { text: darkMode ? 'Light mode' : 'Dark mode', onPress: () => onToggleTheme() },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } else {
      Alert.alert('Profile', 'You are viewing your profile.');
    }
  }, [profile?.isSelf, onToggleTheme, darkMode]);

  const runBlock = useCallback(() => {
    if (!sessionUserId || !targetUserId) return;
    Alert.alert('Block user?', 'You will not see each other’s activity.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await blockUserApi(sessionUserId, targetUserId);
              Alert.alert('Blocked', 'This member is blocked.');
            } catch (e) {
              Alert.alert('Block', e instanceof Error ? e.message : String(e));
            }
          })();
        },
      },
    ]);
  }, [sessionUserId, targetUserId]);

  const runDeleteContactFromMenu = useCallback(() => {
    if (!sessionUserId || !targetUserId || !profile) return;
    if (!profile.isFollowing) {
      Alert.alert('Delete Contact', 'This person is not in your contacts.');
      return;
    }
    Alert.alert('Delete contact?', 'Remove them from your contacts?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await setCircleCreatorApi(sessionUserId, targetUserId, false);
              setProfile((p) => (p ? { ...p, isFollowing: false } : p));
            } catch (e) {
              Alert.alert('Delete Contact', e instanceof Error ? e.message : String(e));
            }
          })();
        },
      },
    ]);
  }, [sessionUserId, targetUserId, profile]);

  const openPeerOverflow = useCallback(() => {
    if (!sessionUserId || !targetUserId || !profile || profile.isSelf) return;
    setOverflowMenuVisible(true);
  }, [sessionUserId, targetUserId, profile]);

  const openOverflowEntry = useCallback(() => {
    if (!sessionUserId || !targetUserId || !profile) return;
    if (profile.isSelf) openSelfOverflow();
    else openPeerOverflow();
  }, [sessionUserId, targetUserId, profile, openSelfOverflow, openPeerOverflow]);

  useEffect(() => {
    if (!overflowMenuOpenRef) return;
    if (profile && sessionUserId && targetUserId) {
      overflowMenuOpenRef.current = () => openOverflowEntry();
    } else {
      overflowMenuOpenRef.current = null;
    }
    return () => {
      overflowMenuOpenRef.current = null;
    };
  }, [overflowMenuOpenRef, profile, sessionUserId, targetUserId, openOverflowEntry]);

  const onToggleDmMute = useCallback(() => {
    if (!targetUserId) return;
    toggleMute('private', `dm:${targetUserId}`);
  }, [targetUserId, toggleMute]);

  const onOpenShareOrCopy = useCallback(() => {
    if (!targetUserId) return;
    if (onOpenAccountShare) {
      onOpenAccountShare(targetUserId);
      return;
    }
    void (async () => {
      const id = profile?.circleId?.trim();
      if (!id) {
        Alert.alert('Username', 'No username on file.');
        return;
      }
      try {
        await Clipboard.setStringAsync(id);
        Alert.alert('Copied', 'Username copied to the clipboard.');
      } catch {
        Alert.alert('Copy', 'Could not copy to the clipboard.');
      }
    })();
  }, [targetUserId, onOpenAccountShare, profile?.circleId]);

  const copyModalCircleId = useCallback(async () => {
    const id = profile?.circleId?.trim();
    if (!id) return;
    try {
      await Clipboard.setStringAsync(id);
      setModalCircleIdCopied(true);
      setTimeout(() => setModalCircleIdCopied(false), 2200);
      if (Platform.OS !== 'web') {
        Alert.alert(t('settings.copiedTitle'), t('settings.copiedBody'));
      }
    } catch {
      Alert.alert(t('settings.copyFailTitle'), t('settings.copyFailBody'));
    }
  }, [profile?.circleId, t]);

  const startDmP2pFromProfile = useCallback(
    (kind: 'audio' | 'video') => {
      if (!onInviteVoiceCall || !targetUserId || !profile || profile.isSelf) {
        Alert.alert(kind === 'video' ? 'Video' : 'Call', `${kind === 'video' ? 'Video' : 'Voice'} calls are not available here.`);
        return;
      }
      onInviteVoiceCall({
        peerUserId: targetUserId,
        displayName: profile.displayName || 'Circle member',
        kind,
      });
    },
    [onInviteVoiceCall, targetUserId, profile]
  );

  const onCall = useCallback(() => {
    if (!onInviteVoiceCall || !targetUserId || !profile || profile.isSelf) {
      Alert.alert('Call', 'Voice calls are not available here.');
      return;
    }
    startDmP2pFromProfile('audio');
  }, [onInviteVoiceCall, targetUserId, profile, startDmP2pFromProfile]);

  const openFollows = useCallback((mode: 'following' | 'followers') => {
    setFollowsMode(mode);
    setFollowsOpen(true);
  }, []);

  useEffect(() => {
    const uid = sessionUserId?.trim();
    const tid = targetUserId?.trim();
    if (!followsOpen || !uid || !tid) return;
    let cancelled = false;
    setFollowsLoading(true);
    setFollowsErr(null);
    void (async () => {
      try {
        const rows = await fetchUserProfileFollowsApi(uid, tid, { mode: followsMode, limit: 80 });
        if (!cancelled) setFollowRows(rows);
      } catch (e) {
        if (!cancelled) {
          setFollowRows([]);
          setFollowsErr(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setFollowsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [followsOpen, followsMode, sessionUserId, targetUserId]);

  const openReportFlow = useCallback(() => {
    if (!targetUserId) return;
    if (onOpenReportUser) onOpenReportUser(targetUserId);
    else Alert.alert('Report', 'Reporting is not available in this view.');
  }, [targetUserId, onOpenReportUser]);

  const openEditContactFlow = useCallback(() => {
    if (!targetUserId) return;
    if (onOpenEditContact) onOpenEditContact(targetUserId);
    else Alert.alert('Edit contact', 'Open the full profile to add a private note.');
  }, [targetUserId, onOpenEditContact]);

  const handleAutoDeletePicker = useCallback(() => {
    if (!targetUserId || !sessionUserId) return;
    void (async () => {
      const cur = await getDmAutoDeletePref(targetUserId);
      const fmt = (p: DmAutoDeletePref) => (p === 'off' ? 'Off' : p === '1d' ? 'After 1 day' : 'After 1 week');
      const sync = async (pref: DmAutoDeletePref) => {
        try {
          await setDmAutoDeletePref(targetUserId, pref);
          await postDmPrefsApi(sessionUserId, targetUserId, { autoDelete: pref });
          Alert.alert('Saved', 'Auto-delete is enforced on the server for this DM.');
        } catch (e) {
          Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
        }
      };
      Alert.alert(
        'Auto-delete messages',
        `Current: ${fmt(cur)}. The stricter window you or your contact picks applies on Circle’s servers (Fly.io).`,
        [
          { text: 'Off', onPress: () => void sync('off') },
          { text: 'After 1 day', onPress: () => void sync('1d') },
          { text: 'After 1 week', onPress: () => void sync('7d') },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    })();
  }, [targetUserId, sessionUserId]);

  const handleDisableSharingToggle = useCallback(() => {
    if (!targetUserId || !sessionUserId) return;
    void (async () => {
      const cur = await getDisableSharingPref(targetUserId);
      Alert.alert(
        cur ? 'Re-enable sharing?' : 'Disable sharing?',
        cur
          ? 'Allow copying and rich previews for messages in this DM (server + this device).'
          : 'When either person enables this, new and existing messages in the DM are marked protected on the server.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: cur ? 'Enable' : 'Disable',
            onPress: () => {
              void (async () => {
                try {
                  const next = !cur;
                  await setDisableSharingPref(targetUserId, next);
                  await postDmPrefsApi(sessionUserId, targetUserId, { disableSharing: next });
                  Alert.alert('Saved', 'Sharing rules updated for this DM.');
                } catch (e) {
                  Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
                }
              })();
            },
          },
        ]
      );
    })();
  }, [targetUserId, sessionUserId]);

  const handleSendGift = useCallback(() => {
    if (!sessionUserId || !targetUserId || profile?.isSelf) return;
    Alert.alert('Send a gift', 'Pick a quick emoji gift. They get a notification in Circle.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: '🎁',
        onPress: () => {
          void (async () => {
            try {
              await postDmGiftApi(sessionUserId, targetUserId, { emoji: '🎁', note: 'Thinking of you!' });
              Alert.alert('Sent', 'Your gift was delivered.');
            } catch (e) {
              Alert.alert('Gift failed', e instanceof Error ? e.message : String(e));
            }
          })();
        },
      },
      {
        text: '⭐',
        onPress: () => {
          void (async () => {
            try {
              await postDmGiftApi(sessionUserId, targetUserId, { emoji: '⭐', note: 'Great work!' });
              Alert.alert('Sent', 'Your gift was delivered.');
            } catch (e) {
              Alert.alert('Gift failed', e instanceof Error ? e.message : String(e));
            }
          })();
        },
      },
    ]);
  }, [sessionUserId, targetUserId, profile?.isSelf]);

  const handleSecretChat = useCallback(() => {
    if (!sessionUserId || !targetUserId || profile?.isSelf) return;
    if (!onOpenDirectMessage) {
      Alert.alert('Secret chat', 'Open a direct message with this person from Chats.');
      return;
    }
    Alert.alert(
      'Secret chat',
      'Marks this DM as protected on the server and opens the conversation. Both people share the same thread.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Enable & open',
          onPress: () => {
            void (async () => {
              try {
                await postDmSecretChatApi(sessionUserId, targetUserId);
                await onMessage();
              } catch (e) {
                Alert.alert('Secret chat', e instanceof Error ? e.message : String(e));
              }
            })();
          },
        },
      ]
    );
  }, [sessionUserId, targetUserId, profile?.isSelf, onOpenDirectMessage, onMessage]);

  const handleAddToHome = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      type Pwa = { prompt: () => Promise<void>; userChoice?: Promise<{ outcome: string }> };
      const d = (window as unknown as { __circleDeferredInstall?: Pwa }).__circleDeferredInstall;
      if (d && typeof d.prompt === 'function') {
        void (async () => {
          try {
            await d.prompt();
            if (d.userChoice) await d.userChoice;
          } catch {
            Alert.alert('Install', 'Use your browser menu → Install / Add to Home Screen.');
          }
        })();
        return;
      }
      Alert.alert('Add to Home Screen', 'Use your browser menu (⋮) → Install app, or bookmark this page.');
      return;
    }
    Alert.alert('Add to Home Screen', 'Install Circle from your store, or add a home screen shortcut from your launcher.');
  }, []);

  const presence = profile ? presenceFromActivity(profile.activity, Date.now()) : { online: false, label: null as string | null };
  const dropsSurfaceBg = isModal ? cinematicUi.pageBg : theme.dropCardBg || theme.bg;
  const prefZh = (profile?.preferredLanguage || '').toLowerCase().startsWith('zh');

  const coverPlaceholderBg = profile?.accentColor?.trim()
    ? `${profile.accentColor.trim()}33`
    : darkMode
      ? '#1e293b'
      : '#e2e8f0';
  const profileInterestChips = (profile?.about?.interests || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);
  const securityTrust = useMemo(
    () =>
      computeProfileSecurityTrust(profile, profileInterestChips.length, presence.online),
    [profile, profileInterestChips.length, presence.online]
  );
  const aiMatchPercent = securityTrust.matchPercent;

  const renderProfileStatus = (layout: 'screen' | 'modal' = 'screen') => {
    const statusBody = presence.label ? (
      <Text
        style={{
          color: presence.online ? (darkMode ? '#86efac' : '#15803d') : muted,
          fontWeight: presence.online ? '600' : '500',
        }}
      >
        {presence.label}
      </Text>
    ) : (
      <Text style={{ color: muted, fontWeight: '500' }}>Circle member</Text>
    );

    if (profile!.isSelf) {
      return (
        <Text
          style={[layout === 'modal' ? styles.modalStatusLine : styles.statusLineSingle, { color: muted }]}
          numberOfLines={2}
        >
          <Text style={{ fontWeight: '600', color: text }}>You</Text>
        </Text>
      );
    }

    return (
      <View style={styles.statusRowWithChevron}>
        <Text
          style={[styles.statusLineInRow, { color: muted }]}
          numberOfLines={2}
          accessibilityLabel={
            presence.label
              ? presence.label
              : 'Circle member. Use the chevron to show contact actions.'
          }
        >
          {statusBody}
        </Text>
        <Pressable
          onPress={() => setPeerActionsOpen((o) => !o)}
          style={({ pressed }) => [styles.statusChevronBtn, pressed && { opacity: 0.72 }]}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={peerActionsOpen ? 'Hide contact actions' : 'Show contact actions'}
          accessibilityState={{ expanded: peerActionsOpen }}
        >
          {peerActionsOpen ? (
            <ChevronUp size={18} color={muted} strokeWidth={2} />
          ) : (
            <ChevronDown size={18} color={muted} strokeWidth={2} />
          )}
        </Pressable>
      </View>
    );
  };

  const renderModalNameBlock = () => {
    if (!profile) return null;
    const circleId = profile.circleId?.trim() || '';
    return (
      <View style={styles.modalNameBlock}>
        <Text style={[styles.modalDisplayName, { color: text }]} numberOfLines={2}>
          {profile.displayName}
        </Text>
        {circleId ? (
          <Pressable
            onPress={() => void copyModalCircleId()}
            accessibilityRole="button"
            accessibilityLabel={`${t('settings.circleId')}, copy`}
            hitSlop={4}
            style={({ pressed }) => [styles.modalCircleIdRow, pressed && { opacity: 0.82 }]}
          >
            <Text style={[styles.modalCircleIdText, { color: muted }]} numberOfLines={1} ellipsizeMode="tail">
              {circleId.startsWith('@') ? circleId : `@${circleId}`}
            </Text>
            {modalCircleIdCopied ? (
              <Check size={14} color={theme.accent} strokeWidth={2.5} />
            ) : (
              <Copy size={14} color={muted} strokeWidth={2} opacity={0.85} />
            )}
          </Pressable>
        ) : (
          <Text style={[styles.modalCircleIdText, { color: muted }]} numberOfLines={1}>
            Circle ID unavailable
          </Text>
        )}
      </View>
    );
  };

  const renderModalActionRow = () => {
    if (!profile) return null;
    if (profile.isSelf) {
      return (
        <Text style={[styles.modalStatusLine, { color: muted }]} numberOfLines={2}>
          <Text style={{ fontWeight: '600', color: text }}>You</Text>
        </Text>
      );
    }

    const ui = cinematicUi;
    return (
      <View style={styles.modalActionRow}>
        <Pressable
          onPress={() => void onToggleCircle()}
          disabled={circleBusy}
          accessibilityRole="button"
          accessibilityLabel={profile.isFollowing ? 'Uncircle' : 'Circle'}
          style={({ pressed }) => [
            styles.modalPrimaryCta,
            styles.modalPrimaryCtaHalf,
            styles.modalGradientCta,
            { opacity: circleBusy ? 0.65 : pressed ? 0.9 : 1 },
          ]}
        >
          {circleBusy ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <UserPlus size={18} color="#fff" strokeWidth={2.2} />
              <Text style={[styles.modalPrimaryCtaText, { color: '#fff' }]}>
                {profile.isFollowing ? 'Circled' : 'Circle'}
              </Text>
            </>
          )}
        </Pressable>
        <Pressable
          onPress={() => void onMessage()}
          disabled={openingDm || !onOpenDirectMessage}
          accessibilityRole="button"
          accessibilityLabel={`Say hi to ${profile.displayName}`}
          style={({ pressed }) => [
            styles.modalPrimaryCta,
            styles.modalPrimaryCtaHalf,
            styles.modalGlassCta,
            {
              backgroundColor: ui.sayHiBg,
              borderColor: ui.sayHiBorder,
              opacity: openingDm ? 0.65 : pressed ? 0.9 : !onOpenDirectMessage ? 0.45 : 1,
            },
          ]}
        >
          {openingDm ? (
            <ActivityIndicator size="small" color={ui.sayHiSpinner} />
          ) : (
            <>
              <MessageCircle size={18} color={ui.sayHiText} strokeWidth={2.2} />
              <Text style={[styles.modalPrimaryCtaText, { color: ui.sayHiText }]}>Say hi</Text>
            </>
          )}
        </Pressable>
      </View>
    );
  };

  const renderCinematicUnderlineTabs = () => {
    const ui = cinematicUi;
    const tabs = [
      { key: 'info' as const, label: 'Info' },
      { key: 'drops' as const, label: 'Drops' },
      { key: 'notes' as const, label: 'Notes' },
      { key: 'status' as const, label: 'Status' },
    ];
    return (
      <View style={[styles.cinematicTabBar, { borderBottomColor: ui.tabBarBorder }]}>
        {tabs.map(({ key, label }) => {
          const active = activeProfileTab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setActiveProfileTab(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [styles.cinematicTabItem, pressed && { opacity: 0.86 }]}
            >
              <Text
                style={[
                  styles.cinematicTabLabel,
                  { color: ui.tabLabel },
                  active && { color: ui.tabLabelActive, fontWeight: '700' },
                ]}
              >
                {label}
              </Text>
              {active ? (
                <View style={[styles.cinematicTabUnderline, { backgroundColor: ui.tabUnderline }]} />
              ) : (
                <View style={styles.cinematicTabUnderlineSpacer} />
              )}
            </Pressable>
          );
        })}
      </View>
    );
  };

  const renderCinematicDropPreview = (item: DropPost) => {
    const ui = cinematicUi;
    const caption = item.text?.trim() || item.originalText?.trim() || 'Drop';
    const thumbUri = item.imageUrl?.trim() || '';
    return (
      <View
        style={[
          styles.cinematicDropCard,
          { backgroundColor: ui.dropCardBg, borderColor: ui.dropCardBorder },
        ]}
      >
        <View style={styles.cinematicDropMain}>
          <Text style={[styles.cinematicDropCaption, { color: ui.dropCaption }]} numberOfLines={2}>
            {caption}
          </Text>
          <Text style={[styles.cinematicDropTime, { color: ui.dropTime }]}>{formatDropAgo(item.createdAt)}</Text>
        </View>
        <View style={styles.cinematicDropThumbWrap}>
          {thumbUri ? (
            <Image source={{ uri: thumbUri }} style={styles.cinematicDropThumb} resizeMode="cover" />
          ) : (
            <View
              style={[styles.cinematicDropThumb, styles.cinematicDropThumbPh, { backgroundColor: ui.dropThumbPh }]}
            />
          )}
          <View style={styles.cinematicDropLikeBadge}>
            <Heart size={11} color="#f8fafc" fill="#f87171" strokeWidth={2} />
            <Text style={styles.cinematicDropLikeCount}>{Math.max(0, item.likeCount)}</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderCinematicModalHero = () => {
    if (!profile) return null;
    const ui = cinematicUi;
    const coverUri = profile.bannerUrl?.trim() || profile.avatarUrl?.trim() || '';
    const interestList = profileInterestChips;
    const extraInterestCount = Math.max(
      0,
      (profile.about?.interests || '').split(/[,;|]/).map((s) => s.trim()).filter(Boolean).length - interestList.length
    );
    const circleId = profile.circleId?.trim() || '';
    const followingCount = Math.max(0, Math.floor(Number(profile.stats?.followingCount || 0)));
    const followersCount = Math.max(0, Math.floor(Number(profile.stats?.followersCount || 0)));

    return (
      <View style={styles.cinematicHero}>
        <View
          style={[
            styles.cinematicCover,
            { height: cinematicCoverHeight, width: windowWidth, maxWidth: windowWidth, alignSelf: 'center' },
          ]}
        >
          {coverUri ? (
            <Image source={{ uri: coverUri }} style={styles.cinematicCoverImg} resizeMode="cover" />
          ) : (
            <View style={[styles.cinematicCoverImg, { backgroundColor: ui.coverPlaceholder }]} />
          )}
          <View style={styles.cinematicCoverScrim} pointerEvents="none">
            <Svg width="100%" height="100%" style={StyleSheet.absoluteFillObject} preserveAspectRatio="none">
              <Defs>
                <SvgLinearGradient id={cinematicCoverGradId} x1="0" y1="0" x2="0" y2="1">
                  {ui.scrimStops.map(([color, opacity], i) => (
                    <Stop key={`${color}-${i}`} offset={i / (ui.scrimStops.length - 1)} stopColor={color} stopOpacity={opacity} />
                  ))}
                </SvgLinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${cinematicCoverGradId})`} />
            </Svg>
          </View>
          <View style={[styles.cinematicTopBar, { paddingTop: Math.max(insets.top, 8) }]}>
            <Pressable
              onPress={onModalClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => [
                styles.cinematicTopBtn,
                { backgroundColor: ui.topBtnBg, borderColor: ui.topBtnBorder },
                pressed && { opacity: 0.86 },
              ]}
            >
              <ArrowLeft size={20} color={ui.topIcon} strokeWidth={2.4} />
            </Pressable>
            <View style={[styles.cinematicGrabber, { backgroundColor: ui.grabber }]} accessibilityElementsHidden importantForAccessibility="no" />
            <Pressable
              onPress={handleToggleTheme}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              style={({ pressed }) => [
                styles.cinematicTopBtn,
                { backgroundColor: ui.topBtnBg, borderColor: ui.topBtnBorder },
                pressed && { opacity: 0.86 },
              ]}
            >
              {darkMode ? (
                <Moon size={20} color={ui.topIcon} strokeWidth={2.4} />
              ) : (
                <Sun size={20} color="#d97706" strokeWidth={2.4} />
              )}
            </Pressable>
          </View>
        </View>

        <BlurChrome
          intensity={darkMode ? 72 : 48}
          tint={ui.blurTint}
          style={[styles.cinematicGlass, { backgroundColor: ui.glassBg, borderColor: ui.glassBorder }]}
        >
          {presence.online ? (
            <View style={[styles.cinematicOnlinePill, { backgroundColor: ui.onlinePillBg }]}>
              <View style={styles.cinematicOnlineDot} />
              <Text style={[styles.cinematicOnlineText, { color: ui.onlineText }]}>Online now</Text>
            </View>
          ) : null}

          <View style={styles.cinematicIdentityRow}>
            <View style={styles.cinematicIdentityMain}>
              <View style={styles.cinematicNameRow}>
                <Text style={[styles.cinematicName, { color: ui.name }]} numberOfLines={1}>
                  {profile.displayName}
                </Text>
                <CinematicHeroVerifyBadge isVerified={securityTrust.isVerified} />
              </View>
              {circleId ? (
                <Pressable
                  onPress={() => void copyModalCircleId()}
                  style={({ pressed }) => [styles.modalCircleIdRow, pressed && { opacity: 0.82 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('settings.circleId')}, copy`}
                >
                  <Text style={[styles.cinematicHandle, { color: ui.handle }]} numberOfLines={1}>
                    {circleId.startsWith('@') ? circleId : `@${circleId}`}
                  </Text>
                  {modalCircleIdCopied ? (
                    <Check size={14} color={ui.copyDone} strokeWidth={2.5} />
                  ) : (
                    <Copy size={14} color={ui.copyIdle} strokeWidth={2} />
                  )}
                </Pressable>
              ) : null}
              {profile.stats ? (
                <View style={styles.cinematicFollowRow}>
                  <Pressable
                    onPress={() => openFollows('following')}
                    accessibilityRole="button"
                    accessibilityLabel="Open circling list"
                    style={({ pressed }) => [styles.cinematicFollowCell, pressed && { opacity: 0.82 }]}
                  >
                    <Text style={[styles.cinematicFollowValue, { color: ui.followValue }]}>{followingCount}</Text>
                    <Text style={[styles.cinematicFollowLabel, { color: ui.followLabel }]}>Circling</Text>
                  </Pressable>
                  <View style={[styles.cinematicFollowDivider, { backgroundColor: ui.followDivider }]} />
                  <Pressable
                    onPress={() => openFollows('followers')}
                    accessibilityRole="button"
                    accessibilityLabel="Open circled by list"
                    style={({ pressed }) => [styles.cinematicFollowCell, pressed && { opacity: 0.82 }]}
                  >
                    <Text style={[styles.cinematicFollowValue, { color: ui.followValue }]}>{followersCount}</Text>
                    <Text style={[styles.cinematicFollowLabel, { color: ui.followLabel }]}>Circled by</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
            <CinematicHeroAvatarRing
              avatarUrl={profile.avatarUrl}
              displayName={profile.displayName}
              gender={profile.gender}
              matchPercent={securityTrust.matchPercent}
              tier={securityTrust.tier}
              isDark={darkMode}
            />
          </View>

          {interestList.length > 0 || extraInterestCount > 0 ? (
            <View style={styles.cinematicInterestRow}>
              {interestList.slice(0, 3).map((chip) => {
                const InterestIcon = interestIconFor(chip);
                return (
                  <View
                    key={chip}
                    style={[
                      styles.cinematicInterestChip,
                      { backgroundColor: ui.interestChipBg, borderColor: ui.interestChipBorder },
                    ]}
                  >
                    <InterestIcon size={13} color={ui.interestIcon} strokeWidth={2.2} />
                    <Text style={[styles.cinematicInterestText, { color: ui.interestText }]}>{chip}</Text>
                  </View>
                );
              })}
              {extraInterestCount > 0 ? (
                <View
                  style={[
                    styles.cinematicInterestChip,
                    { backgroundColor: ui.interestChipBg, borderColor: ui.interestChipBorder },
                  ]}
                >
                  <Text style={[styles.cinematicInterestText, { color: ui.interestText }]}>+{extraInterestCount}</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {!profile.isSelf ? renderModalActionRow() : null}
        </BlurChrome>

        {profile.bio?.trim() ? (
          <View style={styles.cinematicAbout}>
            <Text style={[styles.cinematicAboutTitle, { color: ui.aboutTitle }]}>About me</Text>
            <Text style={[styles.cinematicAboutBody, { color: ui.aboutBody }]}>{profile.bio.trim()}</Text>
          </View>
        ) : null}

        {renderCinematicUnderlineTabs()}
      </View>
    );
  };

  const renderProfileName = (nameStyle: object) =>
    onOpenAccountShare && targetUserId ? (
      <Pressable
        onPress={onOpenShareOrCopy}
        style={({ pressed }) => [pressed && { opacity: 0.88 }]}
        accessibilityRole="button"
        accessibilityLabel="Profile link and QR code"
      >
        <Text style={[nameStyle, { color: text }]} numberOfLines={2}>
          {profile!.displayName}
        </Text>
      </Pressable>
    ) : (
      <Text style={[nameStyle, { color: text }]} numberOfLines={2}>
        {profile!.displayName}
      </Text>
    );

  const renderProfileMeta = (nameStyle: object) => (
    <View style={[styles.heroMeta, isModal && styles.modalHeroMeta]}>
      {renderProfileName(nameStyle)}
      {renderProfileStatus()}
    </View>
  );

  const renderModalStats = () => {
    if (!profile?.stats) return null;
    const following = Math.max(0, Math.floor(Number(profile.stats.followingCount || 0)));
    const followers = Math.max(0, Math.floor(Number(profile.stats.followersCount || 0)));
    return (
      <View style={styles.modalRightRail}>
        <View style={styles.modalStatsRow}>
          <Pressable
            onPress={() => openFollows('following')}
            accessibilityRole="button"
            accessibilityLabel="Open circling list"
            hitSlop={6}
            style={({ pressed }) => [styles.modalStatHit, pressed && { opacity: 0.85 }]}
          >
            <View style={styles.modalStatCol}>
              <Text style={[styles.modalStatLabel, { color: muted }]}>Circling</Text>
              <Text style={[styles.modalStatNum, { color: text }]}>{following}</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => openFollows('followers')}
            accessibilityRole="button"
            accessibilityLabel="Open circled by list"
            hitSlop={6}
            style={({ pressed }) => [styles.modalStatHit, pressed && { opacity: 0.85 }]}
          >
            <View style={styles.modalStatCol}>
              <Text style={[styles.modalStatLabel, { color: muted }]}>Circled by</Text>
              <Text style={[styles.modalStatNum, { color: text }]}>{followers}</Text>
            </View>
          </Pressable>
        </View>
      </View>
    );
  };

  const renderModalAvatar = () => (
    <View style={[styles.avatarRing, { marginTop: -MODAL_AVATAR_OVERLAP }]}>
      {profile!.avatarUrl?.trim() ? (
        <Image
          source={{ uri: profile!.avatarUrl.trim() }}
          style={[styles.modalAvatarImg, { borderColor: surface }]}
        />
      ) : (
        <View
          style={[
            styles.modalAvatarImg,
            styles.modalAvatarPh,
            { borderColor: surface, backgroundColor: avatarStyleForGender(profile!.gender).bg },
          ]}
        >
          <Text style={[styles.modalAvatarPhText, { color: avatarStyleForGender(profile!.gender).fg }]}>
            {(profile!.displayName.trim().slice(0, 1) || '?').toUpperCase()}
          </Text>
        </View>
      )}
      {!profile!.isSelf && presence.online ? (
        <View style={[styles.avatarOnlineDot, { borderColor: surface, backgroundColor: '#22c55e' }]} />
      ) : null}
    </View>
  );

  const renderPeerActionBar = () => {
    if (!profile || profile.isSelf || isModal || !peerActionsOpen) return null;

    return (
      <View style={[styles.actionBar, { borderColor: border, backgroundColor: surface }]}>
        <Pressable
          onPress={() => void onToggleCircle()}
          disabled={circleBusy}
          accessibilityRole="button"
          accessibilityLabel={profile.isFollowing ? 'Uncircle me' : 'Circle me'}
          style={({ pressed }) => [
            styles.actionBarCell,
            {
              opacity: circleBusy ? 0.65 : pressed ? 0.88 : 1,
            },
            profile.isFollowing ? { backgroundColor: accentSoft } : null,
          ]}
        >
          {circleBusy ? (
            <ActivityIndicator color={iconStroke} size="small" />
          ) : (
            <>
              <UserPlus
                size={18}
                color={profile.isFollowing ? iconStroke : accentText}
                strokeWidth={2}
              />
              <Text style={[styles.actionLabel, { color: text }]}>
                {profile.isFollowing ? 'Uncircle' : 'Circle'}
              </Text>
            </>
          )}
        </Pressable>
        <View style={[styles.actionBarVsep, { backgroundColor: border }]} />
        <Pressable
          onPress={() => void onMessage()}
          disabled={openingDm || !onOpenDirectMessage}
          style={({ pressed }) => [
            styles.actionBarCell,
            {
              opacity: openingDm ? 0.65 : pressed ? 0.88 : !onOpenDirectMessage ? 0.45 : 1,
            },
          ]}
        >
          {openingDm ? (
            <ActivityIndicator color={iconStroke} size="small" />
          ) : (
            <>
              <MessageCircle size={18} color={iconStroke} strokeWidth={2} />
              <Text style={[styles.actionLabel, { color: text }]}>Message</Text>
            </>
          )}
        </Pressable>
        <View style={[styles.actionBarVsep, { backgroundColor: border }]} />
        <Pressable
          onPress={onToggleDmMute}
          style={({ pressed }) => [
            styles.actionBarCell,
            { opacity: pressed ? 0.88 : 1 },
            isDmMuted && { backgroundColor: accentSoft },
          ]}
        >
          {isDmMuted ? (
            <BellOff size={18} color={iconStroke} strokeWidth={2} />
          ) : (
            <Bell size={18} color={iconStroke} strokeWidth={2} />
          )}
          <Text style={[styles.actionLabel, { color: text }]}>{isDmMuted ? 'Unmute' : 'Mute'}</Text>
        </Pressable>
        <View style={[styles.actionBarVsep, { backgroundColor: border }]} />
        <Pressable
          onPress={() => onCall()}
          style={({ pressed }) => [styles.actionBarCell, { opacity: pressed ? 0.88 : 1 }]}
        >
          <Phone size={18} color={iconStroke} strokeWidth={2} />
          <Text style={[styles.actionLabel, { color: text }]}>Call</Text>
        </Pressable>
        <View style={[styles.actionBarVsep, { backgroundColor: border }]} />
        <Pressable
          onPress={() => {
            startDmP2pFromProfile('video');
          }}
          style={({ pressed }) => [styles.actionBarCell, { opacity: pressed ? 0.88 : 1 }]}
        >
          <Video size={18} color={iconStroke} strokeWidth={2} />
          <Text style={[styles.actionLabel, { color: text }]}>Video</Text>
        </Pressable>
      </View>
    );
  };

  const renderScreenPrimaryActions = () => {
    if (!profile || profile.isSelf) return null;
    return (
      <View style={styles.screenPrimaryActions}>
        <Pressable
          onPress={() => void onToggleCircle()}
          disabled={circleBusy}
          style={({ pressed }) => [
            styles.screenPrimaryBtn,
            styles.screenPrimaryBtnGhost,
            {
              borderColor: theme.accent,
              backgroundColor: profile.isFollowing ? theme.accentSoft : 'transparent',
              opacity: circleBusy ? 0.65 : pressed ? 0.88 : 1,
            },
          ]}
        >
          {circleBusy ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <Text style={[styles.screenPrimaryBtnText, { color: theme.accent }]}>
              {profile.isFollowing ? 'Circled' : 'Circle'}
            </Text>
          )}
        </Pressable>
        <Pressable
          onPress={() => void onMessage()}
          disabled={openingDm || !onOpenDirectMessage}
          style={({ pressed }) => [
            styles.screenPrimaryBtn,
            { backgroundColor: theme.accent, opacity: openingDm ? 0.65 : pressed ? 0.9 : !onOpenDirectMessage ? 0.45 : 1 },
          ]}
        >
          {openingDm ? (
            <ActivityIndicator size="small" color={theme.accentFg} />
          ) : (
            <Text style={[styles.screenPrimaryBtnText, { color: theme.accentFg }]}>Say hi</Text>
          )}
        </Pressable>
      </View>
    );
  };

  const renderScreenAvatar = () => (
    <View style={[styles.avatarRing, { marginTop: -AVATAR_OVERLAP }]}>
      {profile!.avatarUrl?.trim() ? (
        <Image source={{ uri: profile!.avatarUrl.trim() }} style={styles.avatarImgOnCover} />
      ) : (
        <View style={[styles.avatarPhOnCover, { backgroundColor: avatarStyleForGender(profile!.gender).bg }]}>
          <Text style={[styles.avatarPhText, { color: avatarStyleForGender(profile!.gender).fg }]}>
            {(profile!.displayName.trim().slice(0, 1) || '?').toUpperCase()}
          </Text>
        </View>
      )}
      {!profile!.isSelf && presence.online ? (
        <View style={[styles.avatarOnlineDot, { borderColor: bg, backgroundColor: '#22c55e' }]} />
      ) : null}
    </View>
  );

  const profileListHeader = profile ? (
        <View style={[styles.content, isModal && styles.contentModal, { backgroundColor: dropsSurfaceBg }]}>
          <View style={[styles.hero, isModal && styles.heroModal]}>
            {isModal ? (
              renderCinematicModalHero()
            ) : (
            <>
            <View style={styles.coverBleed}>
              {profile.bannerUrl?.trim() ? (
                <Image
                  source={{ uri: profile.bannerUrl.trim() }}
                  style={styles.coverImage}
                  resizeMode="cover"
                  accessibilityLabel="Profile cover"
                />
              ) : (
                <View style={[styles.coverPlaceholder, { backgroundColor: coverPlaceholderBg }]} />
              )}
              <View style={styles.coverOverlayTop}>
                <View style={styles.coverBrandPill}>
                  <CircleLogo size={18} stroke="#7dd3fc" />
                  <Text style={styles.coverBrandText}>Circle</Text>
                </View>
                <View style={styles.coverBadgeRow}>
                  <View style={styles.coverBadgePill}>
                    <Text style={styles.coverBadgeText}>{profile.circleId?.trim() ? 'Verified' : 'Member'}</Text>
                  </View>
                  {presence.online ? (
                    <View style={[styles.coverBadgePill, styles.coverBadgeOnline]}>
                      <Text style={styles.coverBadgeText}>Online</Text>
                    </View>
                  ) : null}
                  <View style={styles.coverBadgePill}>
                    <Text style={styles.coverBadgeText}>AI match {aiMatchPercent}%</Text>
                  </View>
                </View>
              </View>
            </View>
              <View style={[styles.heroIdentity, styles.heroInset]}>
                <View style={[styles.heroHeadRow, { marginTop: -AVATAR_OVERLAP }]}>
                  {renderScreenAvatar()}
                  {renderProfileMeta(styles.displayName)}
                </View>
                {profile.stats ? (
                  <View style={styles.followCountsRow}>
                    <Pressable
                      style={styles.followCountItem}
                      onPress={() => openFollows('following')}
                      accessibilityRole="button"
                      accessibilityLabel="Open circling list"
                    >
                      <Text style={[styles.followCountValue, { color: text }]}>
                        {Math.max(0, Math.floor(Number(profile.stats.followingCount || 0)))}
                      </Text>
                      <Text style={[styles.followCountLabel, { color: muted }]}>Circling</Text>
                    </Pressable>
                    <View style={[styles.followCountDivider, { backgroundColor: border }]} />
                    <Pressable
                      style={styles.followCountItem}
                      onPress={() => openFollows('followers')}
                      accessibilityRole="button"
                      accessibilityLabel="Open circled by list"
                    >
                      <Text style={[styles.followCountValue, { color: text }]}>
                        {Math.max(0, Math.floor(Number(profile.stats.followersCount || 0)))}
                      </Text>
                      <Text style={[styles.followCountLabel, { color: muted }]}>Circled By</Text>
                    </Pressable>
                  </View>
                ) : null}
                {profileInterestChips.length > 0 ? (
                  <View style={styles.interestsWrap}>
                    {profileInterestChips.map((chip) => (
                      <View key={chip} style={styles.interestChip}>
                        <Text style={styles.interestChipText}>{chip}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {renderScreenPrimaryActions()}
              </View>
            </>
            )}
          </View>

          {renderPeerActionBar()}

        </View>
  ) : null;

  const joinedText =
    profile?.joinedAt && profile.joinedAt > 0 ? new Date(profile.joinedAt).toLocaleDateString() : isUiZh ? 'Unknown' : 'Unknown';

  const renderInfoTab = () => (
    <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
      <Text style={[styles.tabPanelTitle, { color: text }]}>Info</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Bio</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>{profile?.bio?.trim() || 'No bio yet'}</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Location</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>{profile?.about?.location || 'Not set'}</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Languages</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>{profile?.about?.languages || 'Not set'}</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Joined</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>{joinedText}</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Stats</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>
        {`Drops ${profile?.stats?.dropsPosted ?? 0} · Circles ${profile?.stats?.circlesJoined ?? 0} · Rooms ${profile?.stats?.roomsJoined ?? 0}`}
      </Text>
    </View>
  );

  const renderModalInfoTab = () => {
    const insights = profile?.statusInsights;
    const infoOrbs = deriveProfileReputationOrbs(insights, isUiZh);
    const personaLabels = insights?.persona?.labels?.length ? insights.persona.labels : ['getting to know'];
    const ghostNotes = insights?.aiSuggestions?.length
      ? insights.aiSuggestions
      : [
          presence.online
            ? 'Active now — a good moment to connect.'
            : 'Quiet on Circle lately. Ghost has limited recent signals for them.',
        ];
    const following = Math.max(0, Math.floor(Number(profile?.stats?.followingCount || 0)));
    const followers = Math.max(0, Math.floor(Number(profile?.stats?.followersCount || 0)));

    return (
      <View style={styles.modalInfoSections}>
        <ModalAboutGamifiedCard
          isDark={darkMode}
          isUiZh={isUiZh}
          displayName={profile?.displayName?.trim() || 'Member'}
          circleId={profile?.circleId?.trim() || ''}
          fields={[
            { key: 'bio', label: isUiZh ? '简介' : 'Bio', value: profile?.bio },
            { key: 'location', label: isUiZh ? '位置' : 'Location', value: profile?.about?.location },
            { key: 'languages', label: isUiZh ? '语言' : 'Languages', value: profile?.about?.languages },
            { key: 'occupation', label: isUiZh ? '职业' : 'Occupation', value: profile?.about?.occupation },
            { key: 'purpose', label: isUiZh ? '目的' : 'Here for', value: profile?.about?.purpose },
            { key: 'relationship', label: isUiZh ? '关系' : 'Relationship', value: profile?.about?.relationship },
            { key: 'website', label: isUiZh ? '网站' : 'Website', value: profile?.about?.website },
            { key: 'joined', label: isUiZh ? '加入' : 'Joined', value: joinedText },
          ]}
          interestChips={profileInterestChips}
          following={following}
          followers={followers}
          drops={profile?.stats?.dropsPosted ?? 0}
          onPressCircling={() => openFollows('following')}
          onPressCircledBy={() => openFollows('followers')}
          onPressDrops={() => setActiveProfileTab('drops')}
        />

        <ModalGhostGamifiedCard
          isDark={darkMode}
          isUiZh={isUiZh}
          presenceLabel={presence.label || (presence.online ? 'Online now' : 'Offline')}
          aiMatchPercent={aiMatchPercent}
          personaLabels={personaLabels}
          trust={infoOrbs[0]?.value ?? '—'}
          activity={infoOrbs[1]?.value ?? '—'}
          reviews={infoOrbs[2]?.value ?? '—'}
          ghostNotes={ghostNotes}
          contactNote={contactNote}
          contactNoteLoading={contactNoteLoading}
          statusReviewsLoading={statusReviewsLoading}
          reviewRows={
            statusReviews.length > 0 ? statusReviews : insights?.recentReviews || []
          }
        />
      </View>
    );
  };

  const renderNotesTab = () => {
    if (!sessionUserId || !targetUserId) return null;
    return (
      <ProfileNotesTab
        sessionUserId={sessionUserId}
        targetUserId={targetUserId}
        profileIsSelf={Boolean(profile?.isSelf)}
        darkMode={darkMode}
        cinematic={isModal}
        onCreateNote={profile?.isSelf ? onCreateNote : undefined}
        onOpenFriendsFeed={profile?.isSelf ? onOpenFriendsNotesFeed : undefined}
      />
    );
  };

  const statusInsights = profile?.statusInsights;
  const activityBars = statusInsights?.activityGraph?.bars7 || [];
  const activityBars30 = statusInsights?.activityGraph?.bars30 || [];
  const reviewRows: UserProfileReview[] =
    statusReviews.length > 0 ? statusReviews : statusInsights?.recentReviews || [];

  const refreshStatusReviews = async () => {
    if (!sessionUserId || !targetUserId) return;
    const rows = await fetchUserProfileReviewsApi(sessionUserId, targetUserId, { limit: 12, offset: 0 });
    setStatusReviews(rows);
  };

  const refreshProfileInsights = async () => {
    if (!sessionUserId || !targetUserId) return;
    const p = await fetchUserPublicProfileApi(sessionUserId, targetUserId);
    setProfile(p);
    cachePublicProfile(sessionUserId, targetUserId, p);
  };

  const reputationOrbs = deriveProfileReputationOrbs(statusInsights, isUiZh);

  const canEditProfileReview = (review: UserProfileReview) =>
    Boolean(sessionUserId && review.reviewerUserId === sessionUserId);

  const canDeleteProfileReview = (review: UserProfileReview) =>
    Boolean(
      sessionUserId &&
        (review.reviewerUserId === sessionUserId || targetUserId === sessionUserId)
    );

  const startEditProfileReview = (review: UserProfileReview) => {
    setEditingReviewId(review.id);
    setEditReviewRating(Math.max(1, Math.min(5, Math.floor(review.rating || 4))));
    setEditReviewBody(review.body || '');
  };

  const cancelEditProfileReview = () => {
    setEditingReviewId(null);
    setEditReviewBody('');
  };

  const onSaveProfileReviewEdit = async (reviewId: string) => {
    if (!sessionUserId || !targetUserId) return;
    if (!editReviewBody.trim() || editReviewBody.trim().length < 6) {
      Alert.alert(isUiZh ? '评价' : 'Review', isUiZh ? '请至少输入 6 个字符。' : 'Please write at least 6 characters.');
      return;
    }
    setReviewActionBusyId(reviewId);
    try {
      await patchUserProfileReviewApi(sessionUserId, targetUserId, reviewId, {
        rating: editReviewRating,
        body: editReviewBody.trim(),
      });
      await Promise.all([refreshStatusReviews(), refreshProfileInsights()]);
      cancelEditProfileReview();
    } catch (e) {
      Alert.alert(isUiZh ? '评价' : 'Review', e instanceof Error ? e.message : String(e));
    } finally {
      setReviewActionBusyId(null);
    }
  };

  const onDeleteProfileReview = (review: UserProfileReview) => {
    if (!sessionUserId || !targetUserId) return;
    const isAuthor = review.reviewerUserId === sessionUserId;
    Alert.alert(
      isUiZh ? '删除评价' : 'Delete review',
      isAuthor
        ? isUiZh
          ? '确定删除你的评价吗？'
          : 'Remove your review from this profile?'
        : isUiZh
          ? '确定从个人资料中移除此评价吗？'
          : 'Remove this review from your profile?',
      [
        { text: isUiZh ? '取消' : 'Cancel', style: 'cancel' },
        {
          text: isUiZh ? '删除' : 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setReviewActionBusyId(review.id);
              try {
                await deleteUserProfileReviewApi(sessionUserId, targetUserId, review.id);
                if (editingReviewId === review.id) cancelEditProfileReview();
                await Promise.all([refreshStatusReviews(), refreshProfileInsights()]);
              } catch (e) {
                Alert.alert(isUiZh ? '评价' : 'Review', e instanceof Error ? e.message : String(e));
              } finally {
                setReviewActionBusyId(null);
              }
            })();
          },
        },
      ]
    );
  };

  const renderProfileReviewRow = (review: UserProfileReview, variant: 'light' | 'cinematic') => (
    <ProfileReviewRow
      key={review.id}
      review={review}
      variant={variant}
      text={text}
      muted={muted}
      accent={theme.accent}
      border={border}
      surface={surface}
      canEdit={canEditProfileReview(review)}
      canDelete={canDeleteProfileReview(review)}
      isEditing={editingReviewId === review.id}
      editRating={editReviewRating}
      editBody={editReviewBody}
      busy={reviewActionBusyId === review.id}
      isUiZh={isUiZh}
      onStartEdit={() => startEditProfileReview(review)}
      onCancelEdit={cancelEditProfileReview}
      onChangeEditRating={setEditReviewRating}
      onChangeEditBody={setEditReviewBody}
      onSaveEdit={() => void onSaveProfileReviewEdit(review.id)}
      onDelete={() => onDeleteProfileReview(review)}
    />
  );

  const onSubmitStatusReview = async () => {
    if (!sessionUserId || !targetUserId) return;
    if (!reviewBody.trim() || reviewBody.trim().length < 6) {
      Alert.alert('Review', 'Please write at least 6 characters.');
      return;
    }
    setReviewSubmitting(true);
    const bodyTrim = reviewBody.trim();
    try {
      await postUserProfileReviewApi(sessionUserId, targetUserId, { rating: reviewRating, body: bodyTrim });
      const now = Date.now();
      setStatusReviews((prev) => {
        const idx = prev.findIndex((r) => r.reviewerUserId === sessionUserId);
        const next: UserProfileReview = {
          id: idx >= 0 ? prev[idx].id : `pending-${now}`,
          reviewerUserId: sessionUserId,
          reviewerDisplayName: viewerDisplayName || (isUiZh ? '你' : 'You'),
          rating: reviewRating,
          body: bodyTrim,
          createdAt: idx >= 0 ? prev[idx].createdAt : now,
          updatedAt: now,
        };
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = next;
          return copy;
        }
        return [next, ...prev];
      });
      await refreshProfileInsights();
      void refreshStatusReviews();
      setReviewBody('');
      Alert.alert(
        isUiZh ? '评价已保存' : 'Review saved',
        isUiZh ? '已计入对方声誉与推荐排名。' : 'Saved to their profile and Explore ranking.'
      );
    } catch (e) {
      Alert.alert('Review', e instanceof Error ? e.message : String(e));
    } finally {
      setReviewSubmitting(false);
    }
  };

  const renderStatusTab = () => (
    <View style={styles.statusTabWrap}>
      <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.tabPanelTitle, { color: text }]}>Status</Text>
        <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Presence</Text>
        <Text style={[styles.tabPanelRowValue, { color: presence.online ? (darkMode ? '#86efac' : '#15803d') : text }]}>
          {presence.label || 'Offline'}
        </Text>
        <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Activity this week</Text>
        {activityBars.length > 0 ? (
          <View style={styles.weekBars}>
            {activityBars.map((row, idx) => {
              const v = Number(row.posts || 0) + Number(row.messages || 0) + Number(row.voiceJoins || 0);
              return (
                <View
                  key={`bar-${idx}`}
                  style={[
                    styles.weekBar,
                    {
                      height: Math.max(6, Math.min(28, v * 3 + 6)),
                      backgroundColor: v > 0 ? theme.accent : theme.borderSubtle,
                    },
                  ]}
                />
              );
            })}
          </View>
        ) : (
          <Text style={[styles.tabPanelRowValue, { color: muted }]}>No activity data yet</Text>
        )}
        <Text style={[styles.tabPanelSubtle, { color: muted }]}>
          30d totals: Posts {activityBars30.reduce((s, d) => s + Number(d.posts || 0), 0)} · Messages{' '}
          {activityBars30.reduce((s, d) => s + Number(d.messages || 0), 0)} · Voice{' '}
          {activityBars30.reduce((s, d) => s + Number(d.voiceJoins || 0), 0)}
        </Text>
      </View>

      <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.tabPanelTitle, { color: text }]}>Personality & Reputation</Text>
        <View style={styles.personaChips}>
          {(statusInsights?.persona?.labels || ['low-key']).map((label) => (
            <View key={label} style={[styles.personaChip, { backgroundColor: accentSoft }]}>
              <Text style={[styles.personaChipText, { color: accentText }]}>{label}</Text>
            </View>
          ))}
        </View>
        <View style={styles.reputationRow}>
          {reputationOrbs.map((orb) => (
            <View key={orb.key} style={[styles.reputationTile, { borderColor: border }]}>
              <Text style={[styles.reputationValue, { color: text }]}>{orb.value}</Text>
              <Text style={[styles.reputationLabel, { color: muted }]}>{orb.label}</Text>
              {orb.hint ? (
                <Text style={[styles.reputationHint, { color: muted }]} numberOfLines={1}>
                  {orb.hint}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.tabPanelTitle, { color: text }]}>AI Suggestions</Text>
        {(statusInsights?.aiSuggestions || ['No AI suggestions yet.']).map((tip, idx) => (
          <Text key={`tip-${idx}`} style={[styles.tabPanelBullet, { color: text }]}>
            {'\u2022'} {tip}
          </Text>
        ))}
      </View>

      <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.tabPanelTitle, { color: text }]}>Public Reviews</Text>
        <Text style={[styles.tabPanelSubtle, { color: muted }]}>
          Avg {Number(statusInsights?.reviewsSummary?.avgRating || 0).toFixed(1)} / 5 from{' '}
          {statusInsights?.reviewsSummary?.totalReviews ?? 0} reviews
        </Text>
        {statusReviewsLoading ? (
          <ActivityIndicator size="small" color={theme.accent} />
        ) : reviewRows.length > 0 ? (
          reviewRows.slice(0, 6).map((r) => renderProfileReviewRow(r, 'light'))
        ) : (
          <Text style={[styles.tabPanelRowValue, { color: muted }]}>No public reviews yet.</Text>
        )}
      </View>

      {!profile?.isSelf ? (
        <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
          <Text style={[styles.tabPanelTitle, { color: text }]}>Write a Review</Text>
          <CinematicStarRating
            value={reviewRating}
            onChange={setReviewRating}
            variant={isModal ? 'cinematic' : 'light'}
            accentColor={isModal ? '#fbbf24' : theme.accent}
            mutedColor={isModal ? '#475569' : theme.textMuted}
          />
          <TextInput
            value={reviewBody}
            onChangeText={setReviewBody}
            placeholder="Share your experience..."
            placeholderTextColor={theme.textMuted}
            multiline
            style={[styles.reviewInput, { borderColor: border, color: text, backgroundColor: surface }]}
          />
          <Pressable
            onPress={() => void onSubmitStatusReview()}
            disabled={reviewSubmitting}
            style={({ pressed }) => [
              styles.submitReviewBtn,
              { backgroundColor: theme.accent, opacity: reviewSubmitting ? 0.7 : pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.submitReviewBtnText, { color: theme.accentFg }]}>
              {reviewSubmitting ? 'Submitting...' : 'Submit review'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  const renderModalStatusTab = () => {
    const sui = statusTabUi;
    const reviewVariant = darkMode ? 'cinematic' : 'light';
    return (
    <View style={styles.modalTabStack}>
      <View
        style={[
          styles.modalGamifyPanel,
          sui.panel,
          { borderLeftWidth: 3, borderLeftColor: sui.accentCyan },
        ]}
      >
        <Text style={[styles.modalGamifyTitle, sui.title]}>Status</Text>
        <Text style={[styles.modalGamifyLabel, sui.label]}>Presence</Text>
        <Text
          style={[
            styles.modalGamifyValue,
            sui.value,
            presence.online && { color: sui.valueOnline },
          ]}
        >
          {presence.label || 'Offline'}
        </Text>
        <Text style={[styles.modalGamifyLabel, sui.label]}>Activity this week</Text>
        {activityBars.length > 0 ? (
          <View style={styles.weekBars}>
            {activityBars.map((row, idx) => {
              const v = Number(row.posts || 0) + Number(row.messages || 0) + Number(row.voiceJoins || 0);
              return (
                <View
                  key={`modal-bar-${idx}`}
                  style={[
                    styles.weekBar,
                    {
                      height: Math.max(6, Math.min(28, v * 3 + 6)),
                      backgroundColor: v > 0 ? sui.barActive : sui.barInactive,
                    },
                  ]}
                />
              );
            })}
          </View>
        ) : (
          <Text style={[styles.modalGamifyMuted, sui.muted]}>No activity data yet</Text>
        )}
        <Text style={[styles.modalGamifySubtle, sui.subtle]}>
          30d totals: Posts {activityBars30.reduce((s, d) => s + Number(d.posts || 0), 0)} · Messages{' '}
          {activityBars30.reduce((s, d) => s + Number(d.messages || 0), 0)} · Voice{' '}
          {activityBars30.reduce((s, d) => s + Number(d.voiceJoins || 0), 0)}
        </Text>
      </View>

      <View
        style={[
          styles.modalGamifyPanel,
          sui.panel,
          { borderLeftWidth: 3, borderLeftColor: sui.accentViolet },
        ]}
      >
        <Text style={[styles.modalGamifyTitle, sui.title]}>Personality & Reputation</Text>
        <View style={styles.personaChips}>
          {(statusInsights?.persona?.labels || ['low-key']).map((label) => (
            <View key={label} style={[styles.modalPersonaChip, sui.personaChip]}>
              <Text style={[styles.modalPersonaChipText, sui.personaChipText]}>{label}</Text>
            </View>
          ))}
        </View>
        <View style={styles.reputationRow}>
          {reputationOrbs.map((orb) => (
            <View key={orb.key} style={[styles.modalStatOrb, sui.statOrb]}>
              <Text style={[styles.modalStatOrbValue, sui.statOrbValue]}>{orb.value}</Text>
              <Text style={[styles.modalStatOrbLabel, sui.statOrbLabel]}>{orb.label}</Text>
              {orb.hint ? (
                <Text style={[styles.modalStatOrbHint, sui.statOrbHint]} numberOfLines={2}>
                  {orb.hint}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      </View>

      <View
        style={[
          styles.modalGamifyPanel,
          sui.panel,
          { borderLeftWidth: 3, borderLeftColor: sui.accentGold },
        ]}
      >
        <View style={styles.modalGamifyHeaderRow}>
          <Sparkles size={14} color={sui.aiSparkle} strokeWidth={2.2} />
          <Text style={[styles.modalGamifyTitle, sui.title, { color: sui.aiTitle }]}>AI Suggestions</Text>
        </View>
        {(statusInsights?.aiSuggestions || ['No AI suggestions yet.']).map((tip, idx) => (
          <Text key={`modal-tip-${idx}`} style={[styles.modalGamifyBullet, sui.bullet]}>
            {'\u2022'} {tip}
          </Text>
        ))}
      </View>

      <View style={[styles.modalGamifyPanel, sui.panel]}>
        <Text style={[styles.modalGamifyTitle, sui.title]}>Public Reviews</Text>
        <Text style={[styles.modalGamifySubtle, sui.subtle]}>
          Avg {Number(statusInsights?.reviewsSummary?.avgRating || 0).toFixed(1)} / 5 from{' '}
          {statusInsights?.reviewsSummary?.totalReviews ?? 0} reviews
        </Text>
        {statusReviewsLoading ? (
          <ActivityIndicator size="small" color={sui.accentCyan} style={styles.tabPanelBusy} />
        ) : reviewRows.length > 0 ? (
          reviewRows.slice(0, 6).map((r) => renderProfileReviewRow(r, reviewVariant))
        ) : (
          <Text style={[styles.modalGamifyMuted, sui.muted]}>No public reviews yet.</Text>
        )}
      </View>

      {!profile?.isSelf ? (
        <View
          style={[
            styles.modalGamifyPanel,
            sui.panel,
            { borderLeftWidth: 3, borderLeftColor: sui.accentCyan },
          ]}
        >
          <Text style={[styles.modalGamifyTitle, sui.title]}>Write a Review</Text>
          <CinematicStarRating
            value={reviewRating}
            onChange={setReviewRating}
            variant={darkMode ? 'cinematic' : 'light'}
            accentColor="#fbbf24"
            mutedColor={sui.starMuted}
          />
          <TextInput
            value={reviewBody}
            onChangeText={setReviewBody}
            placeholder="Share your experience..."
            placeholderTextColor={sui.inputPlaceholder}
            multiline
            style={[styles.modalReviewInput, sui.reviewInput]}
          />
          <Pressable
            onPress={() => void onSubmitStatusReview()}
            disabled={reviewSubmitting}
            style={({ pressed }) => [
              styles.modalSubmitReviewBtn,
              { opacity: reviewSubmitting ? 0.7 : pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={styles.modalSubmitReviewBtnText}>
              {reviewSubmitting ? 'Submitting...' : 'Submit review'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
    );
  };

  return (
    <>
      {loading && !profile ? (
        <ScrollView
          style={styles.scrollFlex}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollBody, { backgroundColor: bg }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.centerPad}>
            <ActivityIndicator size="large" color={accentText} />
            <Text style={[styles.muted, { color: muted, marginTop: 12 }]}>Loading profile…</Text>
          </View>
        </ScrollView>
      ) : err && !profile ? (
        <ScrollView
          style={styles.scrollFlex}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollBody, { backgroundColor: bg }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.centerPad}>
            <Text
              style={[styles.errorText, { color: darkMode ? '#fecaca' : '#b91c1c' }]}
              selectable
            >
              {err === 'not_found' ? 'This profile is hidden or not available.' : err}
            </Text>
          </View>
        </ScrollView>
      ) : profile && activeProfileTab === 'drops' ? (
        <FlatList
          style={[styles.scrollFlex, { backgroundColor: dropsSurfaceBg }]}
          data={profileDropPosts}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollBody,
            styles.profileFeedContent,
            {
              backgroundColor: dropsSurfaceBg,
              paddingHorizontal: 0,
              flexGrow: 1,
              paddingBottom: contentBottomPad,
            },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onProfileDropViewableItemsChanged}
          ListHeaderComponent={profileListHeader}
          ListFooterComponent={
            !profile.isSelf && !overflowMenuOpenRef && !isModal ? (
              <View style={[styles.content, { backgroundColor: dropsSurfaceBg }]}>
                <Pressable
                  onPress={() => openPeerOverflow()}
                  style={({ pressed }) => [styles.inlineMore, { opacity: pressed ? 0.75 : 1 }]}
                >
                  <MoreHorizontal size={22} color={muted} strokeWidth={2} />
                  <Text style={[styles.inlineMoreText, { color: muted }]}>More options</Text>
                </Pressable>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View
              style={[
                styles.profileDropsEmptyWrap,
                isModal && styles.profileDropsEmptyWrapModal,
                { backgroundColor: dropsSurfaceBg },
              ]}
            >
              {dropsLoading ? (
                <View style={styles.profileDropsEmptyInner}>
                  <ActivityIndicator size="large" color={isModal ? '#38bdf8' : theme.accent} />
                  <Text style={[styles.profileDropsEmptyBody, { color: isModal ? '#94a3b8' : theme.textMuted }]}>
                    {prefZh ? '加载动态中…' : 'Loading drops…'}
                  </Text>
                </View>
              ) : dropsError ? (
                <Text style={[styles.profileDropsEmptyBody, { color: theme.textMuted }]}>{dropsError}</Text>
              ) : (
                <View style={styles.profileDropsEmptyInner}>
                  <Text
                    style={[
                      styles.profileDropsEmptyTitle,
                      isModal && styles.profileDropsEmptyTitleModal,
                      { color: isModal ? '#f0f9ff' : theme.text },
                    ]}
                  >
                    {prefZh ? '这里还没有内容' : 'Nothing here yet'}
                  </Text>
                  <Text
                    style={[
                      styles.profileDropsEmptySub,
                      isModal && styles.profileDropsEmptySubModal,
                      { color: isModal ? '#94a3b8' : theme.textMuted },
                    ]}
                  >
                    {profile.isSelf
                      ? prefZh
                        ? '你还没有发布过动态。'
                        : "You haven't posted any drops yet."
                      : prefZh
                        ? '暂无可见动态。'
                        : 'No drops to show yet.'}
                  </Text>
                </View>
              )}
            </View>
          }
          renderItem={({ item }) =>
            isModal ? (
              <View style={styles.cinematicDropListItem}>{renderCinematicDropPreview(item)}</View>
            ) : (
            <DropCard
              item={item}
              viewerUserId={sessionUserId}
              viewerDisplayName={viewerDisplayName}
              viewerAvatarUrl={viewerAvatarUrl}
              isMediaActive={visiblePostId === item.id}
              onLike={async (postId) => {
                if (!sessionUserId) return;
                const liked = await toggleDropLikeApi(sessionUserId, postId);
                setProfileDropPosts((prev) =>
                  prev.map((p) =>
                    p.id === postId
                      ? { ...p, likedByMe: liked, likeCount: Math.max(0, p.likeCount + (liked ? 1 : -1)) }
                      : p
                  )
                );
              }}
              onSave={async (postId) => {
                if (!sessionUserId) return;
                const saved = await toggleDropSaveApi(sessionUserId, postId);
                setProfileDropPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, savedByMe: saved } : p)));
                if (saved) {
                  Alert.alert(
                    isUiZh ? '已保存动态' : 'Drop saved',
                    isUiZh ? '已添加到已保存动态。' : 'Added to Saved Drops.',
                    [
                      { text: isUiZh ? '关闭' : 'Close', style: 'cancel' },
                      {
                        text: isUiZh ? '查看已保存' : 'View saved',
                        onPress: () => {
                          if (Platform.OS === 'web' && typeof window !== 'undefined') {
                            window.history.pushState({}, '', SAVED_DROPS_PATH);
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }
                        },
                      },
                    ]
                  );
                }
              }}
              onFollowRequest={async (authorUserId) => {
                if (!sessionUserId) return false;
                const row = profileDropPosts.find((p) => p.authorUserId === authorUserId);
                const nextCircled = !(row?.authorCircledByMe ?? row?.authorFollowedByMe);
                return setCircleCreatorApi(sessionUserId, authorUserId, nextCircled);
              }}
              onFollowChange={(authorUserId, following) => {
                setProfileDropPosts((prev) =>
                  prev.map((p) =>
                    p.authorUserId === authorUserId
                      ? { ...p, authorFollowedByMe: following, authorCircledByMe: following }
                      : p
                  )
                );
              }}
              onOpenReplies={(post) => setRepliesPost(post)}
              onCommentPosted={(postId) => {
                setProfileDropPosts((prev) =>
                  prev.map((p) => (p.id === postId ? { ...p, replyCount: p.replyCount + 1 } : p))
                );
              }}
              onEdit={async (postId, currentText) => {
                if (!sessionUserId) return;
                if (Platform.OS !== 'web' || typeof window === 'undefined') {
                  Alert.alert(
                    isUiZh ? '暂不支持' : 'Not supported yet',
                    isUiZh ? '当前平台请使用网页版编辑动态。' : 'Please edit this post from web for now.'
                  );
                  return;
                }
                setWebDropEdit({ postId, text: currentText || '' });
              }}
              onDelete={(postId) => {
                if (!sessionUserId) return;
                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                  const ok = window.confirm(
                    isUiZh ? '删除后无法恢复，确定删除吗？' : 'This cannot be undone. Delete this post?'
                  );
                  if (!ok) return;
                  void (async () => {
                    try {
                      await deleteDropApi(sessionUserId, postId);
                      setProfileDropPosts((prev) => prev.filter((p) => p.id !== postId));
                    } catch (e) {
                      const msg = e instanceof Error ? e.message : String(e);
                      window.alert(`${isUiZh ? '删除失败' : 'Delete failed'}\n\n${msg}`);
                    }
                  })();
                  return;
                }
                Alert.alert(
                  isUiZh ? '删除动态' : 'Delete post',
                  isUiZh ? '删除后无法恢复，确定删除吗？' : 'This cannot be undone. Delete this post?',
                  [
                    { text: isUiZh ? '取消' : 'Cancel', style: 'cancel' },
                    {
                      text: isUiZh ? '删除' : 'Delete',
                      style: 'destructive',
                      onPress: () => {
                        void (async () => {
                          try {
                            await deleteDropApi(sessionUserId, postId);
                            setProfileDropPosts((prev) => prev.filter((p) => p.id !== postId));
                          } catch (e) {
                            Alert.alert(isUiZh ? '删除失败' : 'Delete failed', e instanceof Error ? e.message : String(e));
                          }
                        })();
                      },
                    },
                  ]
                );
              }}
              onJoinCircle={async (postId, circleId) => {
                if (!sessionUserId) return;
                await joinCircleFromDropApi(sessionUserId, postId, circleId);
                Alert.alert(isUiZh ? '已加入' : 'Joined', isUiZh ? '你已从动态加入该圈子。' : 'You joined this Circle from Drops.');
              }}
              onTranslate={async (_postId, text) => {
                if (!sessionUserId) return;
                const out = await translateText(sessionUserId, text, 'en');
                setTranslationPanel({
                  originalText: text,
                  translatedText: out.translatedText,
                  languageLabel: isUiZh ? '中文' : 'English',
                });
              }}
              onOpenCreator={(authorUserId) => {
                if (authorUserId === targetUserId) return;
                setNestedProfileUserId(authorUserId);
              }}
            />
            )
          }
        />
      ) : profile ? (
        <ScrollView
          style={[styles.scrollFlex, { backgroundColor: dropsSurfaceBg }]}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollBody,
            { backgroundColor: dropsSurfaceBg, paddingHorizontal: 0, flexGrow: 1, paddingBottom: contentBottomPad },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {profileListHeader}
          <View
            style={[
              isModal ? styles.modalTabPanelWrap : styles.content,
              styles.tabPanelWrap,
              { backgroundColor: dropsSurfaceBg },
            ]}
          >
            {activeProfileTab === 'info' ? (isModal ? renderModalInfoTab() : renderInfoTab()) : null}
            {activeProfileTab === 'notes' ? renderNotesTab() : null}
            {activeProfileTab === 'status' ? (isModal ? renderModalStatusTab() : renderStatusTab()) : null}
          </View>
          {!profile.isSelf && !overflowMenuOpenRef && !isModal ? (
            <View style={[styles.content, { backgroundColor: dropsSurfaceBg }]}>
              <Pressable
                onPress={() => openPeerOverflow()}
                style={({ pressed }) => [styles.inlineMore, { opacity: pressed ? 0.75 : 1 }]}
              >
                <MoreHorizontal size={22} color={muted} strokeWidth={2} />
                <Text style={[styles.inlineMoreText, { color: muted }]}>More options</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      ) : null}
      {profile && !isModal ? (
        <View style={styles.profileBottomNavWrap} pointerEvents="box-none">
          <BlurChrome
            intensity={theme.navBlurIntensity}
            tint={theme.navTint}
            style={[
              styles.profileBottomNav,
              isModal && styles.profileBottomNavModal,
              {
                paddingBottom: isModal ? Math.max(4, bottomNavGap) : bottomNavGap,
                backgroundColor: darkMode ? 'rgba(30, 41, 59, 0.94)' : 'rgba(255, 255, 255, 0.96)',
                borderColor: theme.navBorder,
              },
            ]}
          >
            <View style={styles.profileBottomNavInner}>
              {(isModal
                ? [
                    { key: 'info' as const, label: 'Info', Icon: CircleHelp },
                    { key: 'drops' as const, label: 'Drops', Icon: MessageCircle },
                    { key: 'notes' as const, label: 'Notes', Icon: StickyNote },
                    { key: 'status' as const, label: 'Status', Icon: CircleDashed },
                  ]
                : [
                    { key: 'drops' as const, label: 'Drops', Icon: MessageCircle },
                    { key: 'info' as const, label: 'Info', Icon: CircleHelp },
                    { key: 'notes' as const, label: 'Notes', Icon: StickyNote },
                    { key: 'status' as const, label: 'Status', Icon: CircleDashed },
                  ]
              ).map(({ key, label, Icon }) => {
                const active = activeProfileTab === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setActiveProfileTab(key)}
                    style={({ pressed }) => [styles.profileBottomNavItem, pressed && { opacity: 0.84 }]}
                  >
                    <View style={[styles.profileBottomNavIconWrap, active && { backgroundColor: theme.accentSoft }]}>
                      <Icon size={17} color={active ? theme.accent : theme.navIconMuted} strokeWidth={2.2} />
                    </View>
                    <Text style={[styles.profileBottomNavLabel, { color: active ? theme.accent : theme.navIconMuted }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </BlurChrome>
        </View>
      ) : null}
      {!profile?.isSelf ? (
      <UserProfileOverflowMenu
        visible={overflowMenuVisible}
        darkMode={darkMode}
        onClose={() => setOverflowMenuVisible(false)}
        onAutoDelete={() => handleAutoDeletePicker()}
        onBlockUser={() => runBlock()}
        onEditContact={() => openEditContactFlow()}
        onDeleteContact={() => runDeleteContactFromMenu()}
        onSendGift={() => handleSendGift()}
        onStartSecretChat={() => handleSecretChat()}
        onDisableSharing={() => handleDisableSharingToggle()}
        onAddToHomeScreen={() => handleAddToHome()}
        onReportUser={() => openReportFlow()}
      />
      ) : null}
      <Modal visible={!!repliesPost} animationType="slide" onRequestClose={() => setRepliesPost(null)}>
        {repliesPost && sessionUserId ? (
          <RepliesScreen
            postId={repliesPost.id}
            targetUsername={repliesPost.authorName.replace(/\s+/g, '_').toLowerCase()}
            userId={sessionUserId}
            viewerAvatarUrl={viewerAvatarUrl}
            viewerDisplayName={viewerDisplayName}
            onClose={() => setRepliesPost(null)}
            onReplied={() => {
              setProfileDropPosts((prev) =>
                prev.map((p) => (p.id === repliesPost.id ? { ...p, replyCount: p.replyCount + 1 } : p))
              );
            }}
          />
        ) : null}
      </Modal>
      <TranslationPanel
        visible={!!translationPanel}
        originalText={translationPanel?.originalText || ''}
        translatedText={translationPanel?.translatedText || ''}
        languageLabel={translationPanel?.languageLabel || (isUiZh ? '中文' : 'English')}
        onClose={() => setTranslationPanel(null)}
      />
      <DropEditTextModal
        visible={webDropEdit !== null}
        initialText={webDropEdit?.text ?? ''}
        title={isUiZh ? '编辑动态内容' : 'Edit your drop'}
        saveLabel={isUiZh ? '保存' : 'Save'}
        cancelLabel={isUiZh ? '取消' : 'Cancel'}
        emptyError={isUiZh ? '无法保存：内容不能为空。' : 'Unable to save: post text cannot be empty.'}
        onClose={() => setWebDropEdit(null)}
        onSave={async (trimmed) => {
          if (!webDropEdit || !sessionUserId) return;
          try {
            await editDropApi(sessionUserId, webDropEdit.postId, trimmed);
            const pid = webDropEdit.postId;
            setProfileDropPosts((prev) =>
              prev.map((p) => (p.id === pid ? { ...p, text: trimmed, originalText: trimmed } : p))
            );
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            window.alert(`${isUiZh ? '编辑失败' : 'Edit failed'}\n\n${msg}`);
            throw e;
          }
        }}
      />
      {nestedProfileUserId ? (
        <React.Suspense fallback={null}>
          <UserProfileModalLazy
            visible
            sessionUserId={sessionUserId}
            targetUserId={nestedProfileUserId}
            darkMode={darkMode}
            onClose={() => setNestedProfileUserId(null)}
            onOpenDirectMessage={
              onOpenDirectMessage
                ? (peerUserId) => {
                    onOpenDirectMessage(peerUserId);
                    setNestedProfileUserId(null);
                  }
                : undefined
            }
            onOpenAccountShare={onOpenAccountShare}
            onOpenReportUser={onOpenReportUser}
            onOpenEditContact={onOpenEditContact}
          />
        </React.Suspense>
      ) : null}
    <Modal visible={followsOpen} transparent animationType="fade" onRequestClose={() => setFollowsOpen(false)}>
      <View style={styles.followsModalRoot}>
        <Pressable
          style={styles.followsBackdrop}
          onPress={() => setFollowsOpen(false)}
          accessibilityLabel="Close circles list"
        />
        <View style={[styles.followsCard, { backgroundColor: surface, borderColor: border }]}>
          <View style={styles.followsTabs}>
            <Pressable
              onPress={() => setFollowsMode('following')}
              style={({ pressed }) => [
                styles.followsTabBtn,
                followsMode === 'following' && { backgroundColor: accentSoft, borderColor: accentText },
                pressed && { opacity: 0.86 },
              ]}
            >
              <Text style={[styles.followsTabText, { color: followsMode === 'following' ? accentText : muted }]}>
                Circling
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setFollowsMode('followers')}
              style={({ pressed }) => [
                styles.followsTabBtn,
                followsMode === 'followers' && { backgroundColor: accentSoft, borderColor: accentText },
                pressed && { opacity: 0.86 },
              ]}
            >
              <Text style={[styles.followsTabText, { color: followsMode === 'followers' ? accentText : muted }]}>
                Circled By
              </Text>
            </Pressable>
          </View>
          {followsLoading ? (
            <View style={styles.followsBusy}>
              <ActivityIndicator color={accentText} />
            </View>
          ) : followsErr ? (
            <Text style={[styles.followsErr, { color: '#ef4444' }]}>{followsErr}</Text>
          ) : followRows.length === 0 ? (
            <Text style={[styles.followsEmpty, { color: muted }]}>No people yet.</Text>
          ) : (
            <ScrollView style={styles.followsList} contentContainerStyle={styles.followsListInner}>
              {followRows.map((u) => {
                const av = avatarStyleForGender(u.gender);
                return (
                  <View key={`${u.peerUserId}-${u.sinceAt}`} style={[styles.followsRow, { borderColor: border }]}>
                    {u.avatarUrl ? (
                      <Image source={{ uri: u.avatarUrl }} style={styles.followsAvatar} />
                    ) : (
                      <View style={[styles.followsAvatar, { backgroundColor: av.bg }]}>
                        <Text style={[styles.followsAvatarText, { color: av.fg }]}>
                          {(u.displayName.trim().slice(0, 1) || '?').toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View style={styles.followsMeta}>
                      <Text style={[styles.followsName, { color: text }]} numberOfLines={1}>
                        {u.displayName}
                      </Text>
                      <Text style={[styles.followsCircleId, { color: muted }]} numberOfLines={1}>
                        {u.circleId || 'No Circle ID'}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        if (!onOpenDirectMessage) return;
                        onOpenDirectMessage(u.peerUserId);
                        onAfterOpenDm?.();
                        setFollowsOpen(false);
                      }}
                      disabled={!onOpenDirectMessage}
                      style={({ pressed }) => [
                        styles.followsMessageBtn,
                        {
                          borderColor: border,
                          backgroundColor: accentSoft,
                          opacity: !onOpenDirectMessage ? 0.45 : pressed ? 0.86 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.followsMessageBtnText, { color: accentText }]}>Message</Text>
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  scrollFlex: {
    flex: 1,
    ...Platform.select({
      web: { minHeight: 0 } as const,
      default: {},
    }),
  },
  scrollBody: {
    paddingBottom: 28,
    flexGrow: 1,
  },
  content: {
    paddingHorizontal: 0,
  },
  heroInset: {
    paddingHorizontal: 16,
  },
  contentModal: {
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  modalContentInset: {
    paddingHorizontal: 12,
  },
  centerPad: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  muted: {
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
  },
  hero: {
    alignItems: 'stretch',
    paddingBottom: 20,
    ...Platform.select({
      web: { overflow: 'visible' } as const,
      default: {},
    }),
  },
  heroModal: {
    paddingBottom: 0,
  },
  modalHeroBody: {
    width: '100%',
    paddingTop: 4,
    paddingBottom: 8,
  },
  modalInfoStack: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  modalProfileMainRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingTop: 2,
    gap: 10,
  },
  modalAvatarOnly: {
    flexShrink: 0,
    width: MODAL_AV,
  },
  modalTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    width: '100%',
  },
  modalNameCell: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'flex-start',
    paddingRight: 10,
    paddingTop: 2,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  modalNameBlock: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  modalCircleIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    maxWidth: '100%',
    marginLeft: -2,
    paddingLeft: 2,
    paddingRight: 2,
    paddingVertical: 2,
    borderRadius: 6,
  },
  modalCircleIdText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
    minWidth: 0,
  },
  modalActionRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  modalPrimaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modalPrimaryCtaHalf: {
    flex: 1,
    minWidth: 0,
  },
  modalPrimaryCtaText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.12,
  },
  modalGradientCta: Platform.select({
    web: {
      backgroundImage: 'linear-gradient(120deg, #3b82f6 0%, #6366f1 52%, #a855f7 100%)',
      borderColor: 'transparent',
    } as object,
    default: { backgroundColor: '#4f46e5', borderColor: 'transparent' },
  }),
  modalGlassCta: {
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderColor: 'rgba(148, 163, 184, 0.42)',
  },
  cinematicHero: {
    width: '100%',
    alignSelf: 'stretch',
    marginBottom: 8,
    overflow: 'hidden',
  },
  cinematicCover: {
    overflow: 'hidden',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  cinematicCoverImg: {
    width: '100%',
    height: '100%',
    ...Platform.select({
      web: { objectFit: 'cover' } as object,
      default: {},
    }),
  },
  cinematicCoverScrim: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  cinematicTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  cinematicTopBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  cinematicGrabber: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(248, 250, 252, 0.38)',
  },
  cinematicGlass: {
    marginTop: -88,
    zIndex: 2,
    marginHorizontal: 12,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 12,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.32)',
    gap: 10,
    ...Platform.select({
      web: webBackdropBlurCss(22) as object,
      default: {},
    }),
  },
  cinematicOnlinePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(34, 197, 94, 0.18)',
  },
  cinematicOnlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22c55e',
  },
  cinematicOnlineText: {
    color: '#86efac',
    fontSize: 11,
    fontWeight: '700',
  },
  cinematicIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cinematicIdentityMain: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  cinematicNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cinematicName: {
    color: '#f8fafc',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    flexShrink: 1,
  },
  cinematicHandle: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  cinematicFollowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 12,
  },
  cinematicFollowCell: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    paddingVertical: 2,
    paddingHorizontal: 2,
    borderRadius: 8,
  },
  cinematicFollowValue: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '800',
  },
  cinematicFollowLabel: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  cinematicFollowDivider: {
    width: StyleSheet.hairlineWidth,
    height: 16,
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
  },
  cinematicAiRingGlow: {
    flexShrink: 0,
    borderRadius: 999,
    ...Platform.select({
      ios: {
        shadowColor: '#6366f1',
        shadowOpacity: 0.55,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 0 },
      },
      android: { elevation: 8 },
      web: {
        boxShadow: '0 0 22px rgba(99, 102, 241, 0.55), 0 0 8px rgba(56, 189, 248, 0.35)',
      } as object,
      default: {},
    }),
  },
  cinematicAiRing: {
    flexShrink: 0,
    padding: 3,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  cinematicAiRingOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 2,
    borderColor: '#a855f7',
    ...Platform.select({
      web: {
        backgroundImage:
          'radial-gradient(circle at 30% 20%, rgba(56,189,248,0.35) 0%, rgba(15,23,42,0.95) 55%, rgba(168,85,247,0.25) 100%)',
      } as object,
      default: {},
    }),
  },
  cinematicAiPct: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '800',
  },
  cinematicAiLabel: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  cinematicInterestRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  cinematicInterestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(51, 65, 85, 0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  cinematicInterestText: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '600',
  },
  cinematicAbout: {
    marginTop: 14,
    marginHorizontal: 12,
    gap: 6,
  },
  cinematicAboutTitle: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '800',
  },
  cinematicAboutBody: {
    color: '#cbd5e1',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  cinematicTabBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 18,
    marginHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  cinematicTabItem: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: 10,
    paddingTop: 4,
    gap: 8,
  },
  cinematicTabLabel: {
    color: '#64748b',
    fontSize: 14,
    fontWeight: '600',
  },
  cinematicTabLabelActive: {
    color: '#f8fafc',
    fontWeight: '700',
  },
  cinematicTabUnderline: {
    width: '72%',
    maxWidth: 56,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#38bdf8',
  },
  cinematicTabUnderlineSpacer: {
    height: 3,
  },
  cinematicDropListItem: {
    marginBottom: 10,
    paddingHorizontal: 12,
  },
  cinematicDropCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.22)',
  },
  cinematicDropMain: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  cinematicDropCaption: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  cinematicDropTime: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '500',
  },
  cinematicDropThumbWrap: {
    width: 88,
    height: 72,
    borderRadius: 12,
    overflow: 'hidden',
    flexShrink: 0,
  },
  cinematicDropThumb: {
    width: '100%',
    height: '100%',
  },
  cinematicDropThumbPh: {
    backgroundColor: 'rgba(51, 65, 85, 0.9)',
  },
  cinematicDropLikeBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
  },
  cinematicDropLikeCount: {
    color: '#f8fafc',
    fontSize: 11,
    fontWeight: '700',
  },
  modalInfoSections: {
    alignSelf: 'stretch',
    width: '100%',
    gap: 12,
    paddingBottom: 8,
  },
  modalStatusLine: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 16,
    textAlign: 'left',
    marginTop: 0,
    paddingTop: 0,
  },
  modalRightRail: {
    flexShrink: 0,
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    paddingLeft: 8,
    paddingTop: 2,
  },
  modalStatsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    gap: 8,
  },
  modalStatHit: {
    borderRadius: 10,
  },
  modalStatCol: {
    minWidth: 52,
    alignItems: 'center',
  },
  modalStatLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
    textAlign: 'center',
    opacity: 0.92,
  },
  modalStatNum: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginTop: 2,
    textAlign: 'center',
  },
  modalCoverClose: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 4,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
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
  },
  modalDisplayName: {
    marginTop: 0,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'left',
    alignSelf: 'stretch',
    letterSpacing: -0.3,
    lineHeight: 24,
  },
  modalHeroMeta: {
    flex: 1,
    minWidth: 0,
    paddingTop: 2,
    paddingBottom: 1,
    gap: 3,
  },
  modalAvatarImg: {
    width: MODAL_AV,
    height: MODAL_AV,
    borderRadius: MODAL_AV / 2,
    borderWidth: 3,
    zIndex: 1,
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
  modalAvatarPh: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalAvatarPhText: {
    fontSize: 24,
    fontWeight: '700',
  },
  heroIdentity: {
    width: '100%',
    alignItems: 'flex-start',
    gap: 10,
  },
  heroHeadRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroMeta: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 2,
    paddingBottom: 2,
  },
  coverBleed: {
    alignSelf: 'stretch',
    marginHorizontal: 0,
    height: 112,
    borderRadius: 0,
    overflow: 'hidden',
  },
  coverBleedModal: {
    marginHorizontal: 0,
    height: MODAL_COVER_H,
    borderRadius: 0,
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    flex: 1,
    width: '100%',
  },
  coverOverlayTop: {
    position: 'absolute',
    top: 8,
    left: 10,
    right: 10,
    zIndex: 3,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  coverBrandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
    backgroundColor: 'rgba(15,23,42,0.56)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148,163,184,0.45)',
  },
  coverBrandText: {
    color: '#dbeafe',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.18,
  },
  coverBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
    maxWidth: '75%',
  },
  coverBadgePill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: 'rgba(15,23,42,0.62)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148,163,184,0.4)',
  },
  coverBadgeOnline: {
    backgroundColor: 'rgba(21,128,61,0.4)',
    borderColor: 'rgba(74,222,128,0.6)',
  },
  coverBadgeText: {
    color: '#e2e8f0',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  avatarImgOnCover: {
    width: AV,
    height: AV,
    borderRadius: AV / 2,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.95)',
    zIndex: 1,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(15,23,42,0.18)' },
      default: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        elevation: 4,
      },
    }),
  },
  avatarPhOnCover: {
    width: AV,
    height: AV,
    borderRadius: AV / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.95)',
    zIndex: 1,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(15,23,42,0.18)' },
      default: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        elevation: 4,
      },
    }),
  },
  avatarPhText: {
    fontSize: 32,
    fontWeight: '700',
  },
  displayName: {
    marginTop: 0,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'left',
    alignSelf: 'stretch',
    letterSpacing: -0.2,
    lineHeight: 26,
  },
  followCountsRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 16,
  },
  followCountItem: {
    alignItems: 'flex-start',
    minWidth: 64,
  },
  followCountValue: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 19,
  },
  followCountLabel: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 14,
  },
  followCountDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    opacity: 0.8,
  },
  interestsWrap: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  interestChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: 'rgba(14,165,233,0.2)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(56,189,248,0.45)',
  },
  interestChipText: {
    color: '#bae6fd',
    fontSize: 11,
    fontWeight: '700',
  },
  screenPrimaryActions: {
    marginTop: 10,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  screenPrimaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  screenPrimaryBtnGhost: {
    backgroundColor: 'transparent',
  },
  screenPrimaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  followsModalRoot: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingBottom: 18,
  },
  followsBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.46)',
  },
  followsCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 460,
    maxHeight: '72%',
    overflow: 'hidden',
  },
  followsTabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
  },
  followsTabBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  followsTabText: {
    fontSize: 12,
    fontWeight: '800',
  },
  followsBusy: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followsErr: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  followsEmpty: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  followsList: {
    minHeight: 120,
  },
  followsListInner: {
    paddingHorizontal: 10,
    paddingBottom: 12,
  },
  followsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  followsAvatar: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#cbd5e1',
    overflow: 'hidden',
  },
  followsAvatarText: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 34,
  },
  followsMeta: {
    flex: 1,
    minWidth: 0,
  },
  followsName: {
    fontSize: 14,
    fontWeight: '700',
  },
  followsCircleId: {
    marginTop: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  followsMessageBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  followsMessageBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  avatarRing: {
    position: 'relative',
    zIndex: 2,
    flexShrink: 0,
  },
  avatarOnlineDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 16,
    height: 16,
    borderRadius: 6,
    borderWidth: 2,
  },
  statusLineSingle: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'left',
    lineHeight: 18,
    alignSelf: 'stretch',
  },
  statusRowWithChevron: {
    marginTop: 2,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusLineInRow: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    textAlign: 'left',
  },
  statusChevronBtn: {
    flexShrink: 0,
    paddingVertical: 1,
    paddingHorizontal: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
    overflow: 'hidden',
    minHeight: 52,
    ...Platform.select({
      web: { boxShadow: '0 1px 2px rgba(15,23,42,0.06)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
      },
    }),
  },
  actionBarCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 2,
    gap: 3,
  },
  actionBarVsep: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    opacity: 1,
  },
  actionLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.15,
  },
  profileFeedContent: {
    paddingBottom: 56,
  },
  tabPanelWrap: {
    paddingTop: 6,
    paddingHorizontal: 16,
  },
  modalTabPanelWrap: {
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  modalTabStack: {
    gap: 12,
    paddingBottom: 8,
  },
  modalGamifyPanel: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.22)',
    gap: 8,
  },
  modalGamifyPanelCyan: {
    borderLeftWidth: 3,
    borderLeftColor: '#38bdf8',
  },
  modalGamifyPanelViolet: {
    borderLeftWidth: 3,
    borderLeftColor: '#a78bfa',
  },
  modalGamifyPanelGold: {
    borderLeftWidth: 3,
    borderLeftColor: '#fbbf24',
  },
  modalGamifyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modalGamifyTitle: {
    color: '#f0f9ff',
    fontSize: 16,
    fontWeight: '800',
  },
  modalGamifyLabel: {
    marginTop: 4,
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.45,
    textTransform: 'uppercase',
  },
  modalGamifyValue: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  modalGamifyMuted: {
    color: '#64748b',
    fontSize: 14,
    fontWeight: '500',
  },
  modalGamifySubtle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  modalGamifyBullet: {
    color: '#e2e8f0',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  modalPersonaChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(76, 29, 149, 0.35)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.4)',
  },
  modalPersonaChipText: {
    color: '#e9d5ff',
    fontSize: 12,
    fontWeight: '700',
  },
  modalStatOrb: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(30, 27, 75, 0.5)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.35)',
  },
  modalStatOrbValue: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '800',
  },
  modalStatOrbLabel: {
    color: '#c4b5fd',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.35,
    textAlign: 'center',
  },
  modalStatOrbHint: {
    color: '#94a3b8',
    fontSize: 8,
    fontWeight: '600',
    marginTop: 3,
    textAlign: 'center',
    lineHeight: 11,
  },
  modalReviewRow: {
    gap: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
  },
  modalReviewAuthor: {
    color: '#fde68a',
    fontSize: 13,
    fontWeight: '700',
  },
  modalReviewInput: {
    minHeight: 88,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    color: '#f0f9ff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  modalSubmitReviewBtn: {
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#4f46e5',
    ...Platform.select({
      web: {
        backgroundImage: 'linear-gradient(120deg, #3b82f6 0%, #6366f1 52%, #a855f7 100%)',
      } as object,
      default: {},
    }),
  },
  modalSubmitReviewBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },
  statusTabWrap: {
    gap: 10,
  },
  tabPanelCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 6,
  },
  tabPanelTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 2,
  },
  tabPanelRowLabel: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  tabPanelRowValue: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  tabPanelSubtle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  tabPanelBullet: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  tabPanelBusy: {
    paddingVertical: 10,
    alignItems: 'flex-start',
  },
  tabPanelNoteBody: {
    minHeight: 48,
  },
  tabPanelActionBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  tabPanelActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  weekBars: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
    minHeight: 30,
  },
  weekBar: {
    width: 12,
    borderRadius: 4,
  },
  personaChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  personaChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  personaChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  reputationRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 8,
  },
  reputationTile: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  reputationValue: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 22,
  },
  reputationLabel: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
  reputationHint: {
    marginTop: 2,
    fontSize: 9,
    fontWeight: '600',
    textAlign: 'center',
    opacity: 0.85,
  },
  reviewRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
  },
  reviewAuthor: {
    fontSize: 13,
    fontWeight: '800',
  },
  reviewMeta: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '600',
  },
  reviewBody: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  ratingPickerRow: {
    marginTop: 2,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ratingStarBtn: {
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  ratingStarText: {
    fontSize: 26,
    lineHeight: 28,
    fontWeight: '700',
  },
  reviewInput: {
    minHeight: 92,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlignVertical: 'top',
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '500',
  },
  submitReviewBtn: {
    marginTop: 10,
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitReviewBtnText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.12,
  },
  profileBottomNavWrap: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    pointerEvents: 'box-none',
  },
  profileBottomNavWrapModal: {
    paddingHorizontal: 0,
  },
  profileBottomNav: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingTop: 5,
    minHeight: 58,
    marginBottom: 8,
    ...Platform.select({
      web: { boxShadow: '0 12px 34px rgba(2,6,23,0.16)', ...webBackdropBlurCss(18) },
      ios: { boxShadow: '0 12px 28px rgba(2,6,23,0.16)' },
      android: { elevation: 10 },
      default: {},
    }),
  },
  profileBottomNavModal: {
    borderRadius: 0,
    marginBottom: 0,
    borderWidth: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    minHeight: 52,
    ...Platform.select({
      web: { boxShadow: 'none', ...webBackdropBlurCss(12) },
      ios: { shadowOpacity: 0 },
      android: { elevation: 0 },
      default: {},
    }),
  },
  profileBottomNavInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  profileBottomNavItem: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  profileBottomNavIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileBottomNavLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.12,
  },
  profileDropsEmptyWrap: {
    paddingHorizontal: 12,
    paddingVertical: 28,
    alignItems: 'center',
  },
  profileDropsEmptyWrapModal: {
    paddingVertical: 16,
  },
  profileDropsEmptyInner: {
    alignItems: 'center',
    gap: 12,
    maxWidth: 340,
  },
  profileDropsEmptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  profileDropsEmptyTitleModal: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  profileDropsEmptySub: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
  },
  profileDropsEmptySubModal: {
    fontSize: 13,
    lineHeight: 18,
  },
  profileDropsEmptyBody: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  inlineMore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  inlineMoreText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
