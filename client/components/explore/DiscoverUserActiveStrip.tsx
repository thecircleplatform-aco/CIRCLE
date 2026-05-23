import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  FadeInRight,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { androidFabricReanimatedSafe } from '../../lib/webVisualSafe';
import { countryFlagSourceFromStoredCountry } from '../../lib/countries';
import type { DiscoverableDmUser } from '../../lib/circleSpacesApi';
import { avatarStyleForGender } from '../../lib/userGender';

const CHIP_WIDTH = 68;
const AVATAR_SIZE = 56;
const CHIP_GAP = 10;
const CHIP_STEP = CHIP_WIDTH + CHIP_GAP;

const AUTO_SCROLL_MIN_USERS = 3;
const ROTATE_MIN_MS = 14_000;
const ROTATE_MAX_MS = 26_000;
const SCROLL_MIN_MS = 2_800;
const SCROLL_MAX_MS = 5_400;

function randomBetween(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function dedupeUsers(users: DiscoverableDmUser[]): DiscoverableDmUser[] {
  const seen = new Set<string>();
  return users.filter((u) => {
    if (seen.has(u.peerUserId)) return false;
    seen.add(u.peerUserId);
    return true;
  });
}

function rotateUsers(users: DiscoverableDmUser[]): DiscoverableDmUser[] {
  if (users.length < 2) return users;
  const next = [...users];
  const steps = 1 + Math.floor(Math.random() * Math.min(3, next.length));
  for (let i = 0; i < steps; i++) {
    const head = next.shift();
    if (head) next.push(head);
  }
  return next;
}

type Props = {
  users: DiscoverableDmUser[];
  onPressProfile: (peerUserId: string) => void;
  onPrefetchProfile?: (peerUserId: string) => void;
  /** Cinematic auto-scroll, edge fade, and soft order refresh. */
  cinematic?: boolean;
};

function StripChip({
  user,
  index,
  onPress,
  onPressIn,
}: {
  user: DiscoverableDmUser;
  index: number;
  onPress: () => void;
  onPressIn?: () => void;
}) {
  const { theme } = useShellTheme();
  const pulse = useSharedValue(1);

  useEffect(() => {
    const delay = (index % 5) * 220;
    const t = setTimeout(() => {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.045, { duration: 1500 + (index % 3) * 120 }),
          withTiming(1, { duration: 1500 + (index % 3) * 120 })
        ),
        -1,
        true
      );
    }, delay);
    return () => clearTimeout(t);
  }, [index, pulse]);

  const ringAnim = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const initials = user.displayName
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const fallbackAvatar = avatarStyleForGender(user.gender);
  const flagSource = countryFlagSourceFromStoredCountry(user.country);

  const chip = (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
    >
      <Animated.View style={[styles.avatarRing, { borderColor: theme.accent }, ringAnim]}>
        {user.avatarUrl ? (
          <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: fallbackAvatar.bg }]}>
            <Text style={[styles.avatarText, { color: fallbackAvatar.fg }]}>
              {fallbackAvatar.glyph || initials || '?'}
            </Text>
          </View>
        )}
        {flagSource ? (
          <View style={[styles.flagBadge, { borderColor: theme.bg, backgroundColor: theme.bg }]}>
            <Image source={flagSource} style={styles.flagImg} contentFit="cover" />
          </View>
        ) : null}
      </Animated.View>
      <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
        {user.displayName}
      </Text>
    </Pressable>
  );

  if (androidFabricReanimatedSafe()) {
    return <View>{chip}</View>;
  }

  return (
    <Animated.View
      entering={FadeInRight.delay(Math.min(index, 8) * 45).springify().damping(22).stiffness(240)}
    >
      {chip}
    </Animated.View>
  );
}

export default function DiscoverUserActiveStrip({
  users,
  onPressProfile,
  onPrefetchProfile,
  cinematic = true,
}: Props) {
  const { theme } = useShellTheme();
  const scrollRef = useRef<ScrollView>(null);
  const scrollIndexRef = useRef(0);
  const pausedRef = useRef(false);
  const viewportWRef = useRef(0);
  const maxScrollXRef = useRef(0);
  const [viewportW, setViewportW] = useState(0);
  const [displayUsers, setDisplayUsers] = useState(users);

  useEffect(() => {
    setDisplayUsers(dedupeUsers(users));
    scrollIndexRef.current = 0;
    scrollRef.current?.scrollTo({ x: 0, animated: false });
  }, [users]);

  const canAutoPlay = cinematic && displayUsers.length >= AUTO_SCROLL_MIN_USERS;

  const contentWidth = useMemo(
    () => Math.max(0, displayUsers.length * CHIP_STEP - CHIP_GAP),
    [displayUsers.length]
  );

  useEffect(() => {
    maxScrollXRef.current = Math.max(0, contentWidth - viewportWRef.current);
  }, [contentWidth, viewportW]);

  const scrollToIndex = useCallback((index: number, animated: boolean) => {
    const clamped = Math.max(0, Math.min(index, displayUsers.length - 1));
    scrollIndexRef.current = clamped;
    const x = Math.min(clamped * CHIP_STEP, maxScrollXRef.current);
    scrollRef.current?.scrollTo({ x, animated });
  }, [displayUsers.length]);

  useEffect(() => {
    if (!canAutoPlay) return undefined;

    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    let rotateTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const scheduleScroll = () => {
      if (cancelled) return;
      scrollTimer = setTimeout(() => {
        if (cancelled) return;
        if (pausedRef.current) {
          scheduleScroll();
          return;
        }
        const atEnd =
          scrollIndexRef.current >= displayUsers.length - 1 ||
          scrollIndexRef.current * CHIP_STEP >= maxScrollXRef.current - 4;
        if (atEnd) {
          scrollToIndex(0, true);
        } else {
          scrollToIndex(scrollIndexRef.current + 1, true);
        }
        scheduleScroll();
      }, randomBetween(SCROLL_MIN_MS, SCROLL_MAX_MS));
    };

    const scheduleRotate = () => {
      if (cancelled) return;
      rotateTimer = setTimeout(() => {
        if (cancelled) return;
        if (!pausedRef.current) {
          setDisplayUsers((prev) => rotateUsers(prev));
          scrollToIndex(0, true);
        }
        scheduleRotate();
      }, randomBetween(ROTATE_MIN_MS, ROTATE_MAX_MS));
    };

    const boot = setTimeout(scheduleScroll, randomBetween(1200, 2400));
    const rotateBoot = setTimeout(scheduleRotate, randomBetween(ROTATE_MIN_MS, ROTATE_MAX_MS));

    return () => {
      cancelled = true;
      clearTimeout(boot);
      clearTimeout(rotateBoot);
      if (scrollTimer) clearTimeout(scrollTimer);
      if (rotateTimer) clearTimeout(rotateTimer);
    };
  }, [canAutoPlay, displayUsers.length, scrollToIndex]);

  const onViewportLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    viewportWRef.current = w;
    setViewportW(w);
    maxScrollXRef.current = Math.max(0, contentWidth - w);
  }, [contentWidth]);

  const onScrollEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    scrollIndexRef.current = Math.round(x / CHIP_STEP);
  }, []);

  const pauseAuto = useCallback(() => {
    pausedRef.current = true;
  }, []);

  const resumeAuto = useCallback(() => {
    pausedRef.current = false;
  }, []);

  const edgeFadeColor = theme.bg;

  return (
    <View
      style={styles.railWrap}
      onTouchStart={canAutoPlay ? pauseAuto : undefined}
      onTouchEnd={canAutoPlay ? resumeAuto : undefined}
      onTouchCancel={canAutoPlay ? resumeAuto : undefined}
      {...(Platform.OS === 'web'
        ? ({
            onMouseEnter: canAutoPlay ? pauseAuto : undefined,
            onMouseLeave: canAutoPlay ? resumeAuto : undefined,
          } as const)
        : {})}
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={canAutoPlay ? CHIP_STEP : undefined}
        snapToAlignment="start"
        disableIntervalMomentum
        scrollEventThrottle={16}
        nestedScrollEnabled
        onLayout={onViewportLayout}
        onMomentumScrollEnd={onScrollEnd}
        onScrollEndDrag={onScrollEnd}
        contentContainerStyle={styles.stripInner}
        style={styles.scroll}
      >
        {displayUsers.map((user, index) => (
          <StripChip
            key={user.peerUserId}
            user={user}
            index={index}
            onPress={() => onPressProfile(user.peerUserId)}
            onPressIn={onPrefetchProfile ? () => onPrefetchProfile(user.peerUserId) : undefined}
          />
        ))}
      </ScrollView>

      {cinematic && viewportW > 0 ? (
        <>
          <View
            pointerEvents="none"
            style={[
              styles.edgeFade,
              styles.edgeFadeLeft,
              Platform.OS === 'web'
                ? ({
                    backgroundImage: `linear-gradient(to right, ${edgeFadeColor} 0%, rgba(0,0,0,0) 100%)`,
                  } as const)
                : { backgroundColor: edgeFadeColor, opacity: 0.94 },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.edgeFade,
              styles.edgeFadeRight,
              Platform.OS === 'web'
                ? ({
                    backgroundImage: `linear-gradient(to left, ${edgeFadeColor} 0%, rgba(0,0,0,0) 100%)`,
                  } as const)
                : { backgroundColor: edgeFadeColor, opacity: 0.94 },
            ]}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  railWrap: {
    position: 'relative',
    marginHorizontal: -2,
  },
  scroll: {
    ...(Platform.OS === 'web'
      ? ({
          scrollBehavior: 'smooth',
        } as const)
      : {}),
  },
  stripInner: {
    paddingRight: 18,
    paddingBottom: 6,
    paddingTop: 2,
    gap: CHIP_GAP,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  chip: {
    width: CHIP_WIDTH,
    alignItems: 'center',
    gap: 6,
  },
  chipPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.97 }],
  },
  avatarRing: {
    width: AVATAR_SIZE + 4,
    height: AVATAR_SIZE + 4,
    borderRadius: (AVATAR_SIZE + 4) / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    ...Platform.select({
      web: { boxShadow: '0 6px 18px rgba(34, 158, 217, 0.22)' },
      default: {},
    }),
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 17,
    fontWeight: '700',
  },
  flagBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    overflow: 'hidden',
  },
  flagImg: { width: '100%', height: '100%' },
  name: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: CHIP_WIDTH,
  },
  edgeFade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 22,
    zIndex: 2,
    opacity: 0.85,
  },
  edgeFadeLeft: {
    left: 0,
  },
  edgeFadeRight: {
    right: 0,
  },
});
