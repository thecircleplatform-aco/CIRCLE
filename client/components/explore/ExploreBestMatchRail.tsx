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
import Animated, { FadeInRight } from 'react-native-reanimated';

import ExploreFireSectionTitle from './ExploreFireSectionTitle';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  horizontalRailScrollProps,
  isNativeAndroid,
  mobileWebCompositorSafe,
} from '../../lib/webVisualSafe';

const CHIP_STEP_DEFAULT = 120;
const AUTO_SCROLL_MIN = 3;
const ROTATE_MIN_MS = 16_000;
const ROTATE_MAX_MS = 28_000;
const SCROLL_MIN_MS = 3_200;
const SCROLL_MAX_MS = 5_600;

function randomBetween(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function rotateItems<T>(items: T[]): T[] {
  if (items.length < 2) return items;
  const next = [...items];
  const steps = 1 + Math.floor(Math.random() * Math.min(3, next.length));
  for (let i = 0; i < steps; i++) {
    const head = next.shift();
    if (head) next.push(head);
  }
  return next;
}

type Props<T> = {
  title: string;
  seeAllLabel: string;
  onSeeAll?: () => void;
  items: T[];
  itemKey: (item: T) => string;
  chipStep?: number;
  cinematic?: boolean;
  /** When false, timers for auto-scroll / shuffle are not scheduled (e.g. tab in background). */
  autoPlay?: boolean;
  renderItem: (item: T, index: number) => React.ReactNode;
};

export default function ExploreBestMatchRail<T>({
  title,
  seeAllLabel,
  onSeeAll,
  items,
  itemKey,
  chipStep = CHIP_STEP_DEFAULT,
  cinematic = true,
  autoPlay = true,
  renderItem,
}: Props<T>) {
  const { theme } = useShellTheme();
  const scrollRef = useRef<ScrollView>(null);
  const scrollIndexRef = useRef(0);
  const pausedRef = useRef(false);
  const viewportWRef = useRef(0);
  const maxScrollXRef = useRef(0);
  const [displayItems, setDisplayItems] = useState(items);
  const itemsSignature = useMemo(() => items.map((item) => itemKey(item)).join('|'), [itemKey, items]);

  useEffect(() => {
    setDisplayItems(items);
    scrollIndexRef.current = 0;
    scrollRef.current?.scrollTo({ x: 0, animated: false });
  }, [itemsSignature, items]);

  const compositorSafe = mobileWebCompositorSafe();
  const useEnterAnimations = cinematic && !compositorSafe;
  const motionOk = cinematic && autoPlay;
  const canAutoPlay = motionOk && displayItems.length >= AUTO_SCROLL_MIN;
  const canRotate = motionOk && displayItems.length >= AUTO_SCROLL_MIN;
  const [viewportW, setViewportW] = useState(0);

  const contentWidth = useMemo(
    () => Math.max(0, displayItems.length * chipStep - 12),
    [chipStep, displayItems.length]
  );

  useEffect(() => {
    maxScrollXRef.current = Math.max(0, contentWidth - viewportWRef.current);
  }, [contentWidth]);

  const scrollToIndex = useCallback(
    (index: number, animated: boolean) => {
      const clamped = Math.max(0, Math.min(index, displayItems.length - 1));
      scrollIndexRef.current = clamped;
      const x = Math.min(clamped * chipStep, maxScrollXRef.current);
      scrollRef.current?.scrollTo({ x, animated });
    },
    [chipStep, displayItems.length]
  );

  useEffect(() => {
    if (!canRotate || viewportW <= 0) return undefined;

    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    let rotateTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const scheduleScroll = () => {
      if (!canAutoPlay) return;
      if (cancelled) return;
      scrollTimer = setTimeout(() => {
        if (cancelled) return;
        if (pausedRef.current) {
          scheduleScroll();
          return;
        }
        const atEnd =
          scrollIndexRef.current >= displayItems.length - 1 ||
          scrollIndexRef.current * chipStep >= maxScrollXRef.current - 4;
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
          setDisplayItems((prev) => rotateItems(prev));
          scrollToIndex(0, true);
        }
        scheduleRotate();
      }, randomBetween(ROTATE_MIN_MS, ROTATE_MAX_MS));
    };

    const boot = canAutoPlay ? setTimeout(scheduleScroll, randomBetween(1400, 2600)) : undefined;
    const rotateBoot = setTimeout(scheduleRotate, randomBetween(ROTATE_MIN_MS, ROTATE_MAX_MS));

    return () => {
      cancelled = true;
      if (boot) clearTimeout(boot);
      clearTimeout(rotateBoot);
      if (scrollTimer) clearTimeout(scrollTimer);
      if (rotateTimer) clearTimeout(rotateTimer);
    };
  }, [canAutoPlay, canRotate, displayItems.length, scrollToIndex, viewportW]);

  const onViewportLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      viewportWRef.current = w;
      setViewportW(w);
      maxScrollXRef.current = Math.max(0, contentWidth - w);
    },
    [contentWidth]
  );

  const onScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = e.nativeEvent.contentOffset.x;
      scrollIndexRef.current = Math.round(x / chipStep);
    },
    [chipStep]
  );

  const pauseAuto = useCallback(() => {
    pausedRef.current = true;
  }, []);
  const resumeAuto = useCallback(() => {
    pausedRef.current = false;
  }, []);

  if (displayItems.length === 0) return null;

  return (
    <View style={styles.sectionBlock}>
      <View style={styles.sectionTitleRow}>
        <ExploreFireSectionTitle title={title} textColor={theme.text} />
        {onSeeAll ? (
          <Pressable onPress={onSeeAll} style={({ pressed }) => [pressed && { opacity: 0.75 }]}>
            <Text style={[styles.sectionLink, { color: theme.accent }]}>{seeAllLabel}</Text>
          </Pressable>
        ) : null}
      </View>
      <View
        style={styles.railViewport}
        onLayout={onViewportLayout}
      >
        {(() => {
          const railScroll = (
            <ScrollView
              ref={scrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.rail}
              onLayout={onViewportLayout}
              onScrollBeginDrag={pauseAuto}
              onScrollEndDrag={resumeAuto}
              onMomentumScrollEnd={onScrollEnd}
              nestedScrollEnabled
              {...horizontalRailScrollProps()}
            >
              {displayItems.map((item, index) =>
                !useEnterAnimations ? (
                  <View key={itemKey(item)} style={styles.chipSlot}>
                    {renderItem(item, index)}
                  </View>
                ) : (
                  <Animated.View
                    key={itemKey(item)}
                    entering={FadeInRight.delay(Math.min(index, 6) * 40)
                      .springify()
                      .damping(24)
                      .stiffness(260)}
                    style={styles.chipSlot}
                  >
                    {renderItem(item, index)}
                  </Animated.View>
                )
              )}
            </ScrollView>
          );
          return Platform.OS === 'web' || isNativeAndroid() ? (
            <View style={styles.railClip}>{railScroll}</View>
          ) : (
            railScroll
          );
        })()}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionBlock: {
    marginTop: 4,
    marginBottom: 10,
    paddingHorizontal: 16,
    backgroundColor: 'transparent',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionLink: { fontSize: 13, fontWeight: '700' },
  railViewport: {
    marginHorizontal: -16,
    backgroundColor: 'transparent',
  },
  railClip: {
    overflow: 'hidden',
    maxWidth: '100%',
  },
  rail: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 16,
    paddingRight: 20,
  },
  chipSlot: {
    backgroundColor: 'transparent',
  },
});
