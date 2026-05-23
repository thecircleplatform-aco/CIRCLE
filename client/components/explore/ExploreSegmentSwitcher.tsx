import React, { useEffect } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Compass, Users } from 'lucide-react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { motionMs } from '../../lib/appMotion';
import {
  mobileWebDisableGradientPill,
  preferSimpleExploreMotion,
} from '../../lib/webVisualSafe';

/** Brand blue only — no purple/indigo in the explore segment pill. */
function exploreSegmentPillGradient(accent: string): string {
  return `linear-gradient(120deg, ${accent} 0%, #38bdf8 55%, #0ea5e9 100%)`;
}

export type ExploreSegment = 'people' | 'circles';

type Props = {
  segment: ExploreSegment;
  onSegmentChange: (segment: ExploreSegment) => void;
  /** Tab header: full-width pill next to title. */
  inline?: boolean;
};

export default function ExploreSegmentSwitcher({ segment, onSegmentChange, inline = false }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const personalLabel = t('explore.segment.personal');
  const publicLabel = t('explore.segment.public');

  const progress = useSharedValue(segment === 'people' ? 0 : 1);
  const tabWidth = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(segment === 'people' ? 0 : 1, { duration: motionMs.enter });
  }, [progress, segment]);

  const onTrackLayout = (e: LayoutChangeEvent) => {
    const inner = e.nativeEvent.layout.width - (inline ? 6 : 8);
    tabWidth.value = Math.max(0, inner / 2);
  };

  const pillStyle = useAnimatedStyle(() => ({
    width: tabWidth.value,
    transform: [{ translateX: progress.value * tabWidth.value }],
  }));

  const mutedColor = theme.textMuted;
  const simpleMotion = preferSimpleExploreMotion() || mobileWebDisableGradientPill();
  const gpuSafe = mobileWebDisableGradientPill();
  const personalTextStyle = useAnimatedStyle(
    () => ({
      color: interpolateColor(progress.value, [0, 1], ['#ffffff', mutedColor]),
    }),
    [mutedColor]
  );

  const publicTextStyle = useAnimatedStyle(
    () => ({
      color: interpolateColor(progress.value, [0, 1], [mutedColor, '#ffffff']),
    }),
    [mutedColor]
  );

  const personalTextColor = segment === 'people' ? '#ffffff' : mutedColor;
  const publicTextColor = segment === 'circles' ? '#ffffff' : mutedColor;
  const pillFill = { backgroundColor: theme.accent };
  const pillGradientWeb = { backgroundImage: exploreSegmentPillGradient(theme.accent) } as const;
  const activeBtnStyle = { backgroundColor: theme.accent, borderRadius: 8 as const };

  if (inline) {
    return (
      <View
        onLayout={onTrackLayout}
        style={[
          styles.inlineShell,
          styles.inlineShellFill,
          {
            backgroundColor: theme.inputBg,
            borderColor: theme.inputBorder,
          },
        ]}
      >
        {!gpuSafe ? (
          <Animated.View
            style={[
              styles.inlinePill,
              pillStyle,
              Platform.select({
                web: pillGradientWeb,
                default: pillFill,
              }),
            ]}
          />
        ) : null}
        <Pressable
          onPress={() => onSegmentChange('people')}
          style={[
            styles.inlineBtn,
            gpuSafe && segment === 'people' && activeBtnStyle,
          ]}
        >
          {simpleMotion ? (
            <Text style={[styles.inlineText, { color: personalTextColor }]} numberOfLines={1}>
              {personalLabel}
            </Text>
          ) : (
            <Animated.Text style={[styles.inlineText, personalTextStyle]} numberOfLines={1}>
              {personalLabel}
            </Animated.Text>
          )}
        </Pressable>
        <Pressable
          onPress={() => onSegmentChange('circles')}
          style={[
            styles.inlineBtn,
            gpuSafe && segment === 'circles' && activeBtnStyle,
          ]}
        >
          {simpleMotion ? (
            <Text style={[styles.inlineText, { color: publicTextColor }]} numberOfLines={1}>
              {publicLabel}
            </Text>
          ) : (
            <Animated.Text style={[styles.inlineText, publicTextStyle]} numberOfLines={1}>
              {publicLabel}
            </Animated.Text>
          )}
        </Pressable>
      </View>
    );
  }

  const activePeople = segment === 'people';
  const activeCircles = segment === 'circles';

  return (
    <View
      onLayout={onTrackLayout}
      style={[
        styles.segmentWrap,
        { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
      ]}
    >
      {!gpuSafe ? (
        <Animated.View
          style={[
            styles.overlayPill,
            pillStyle,
            activePeople || activeCircles
              ? Platform.select({
                  web: pillGradientWeb,
                  default: pillFill,
                })
              : null,
          ]}
        />
      ) : null}
      <Pressable
        onPress={() => onSegmentChange('people')}
        style={[styles.segmentBtn, gpuSafe && activePeople && activeBtnStyle]}
      >
        {activePeople ? <Users size={14} color="#fff" strokeWidth={2.4} /> : null}
        {simpleMotion ? (
          <Text style={[styles.segmentText, { color: personalTextColor }]}>{personalLabel}</Text>
        ) : (
          <Animated.Text style={[styles.segmentText, personalTextStyle]}>{personalLabel}</Animated.Text>
        )}
      </Pressable>
      <Pressable
        onPress={() => onSegmentChange('circles')}
        style={[styles.segmentBtn, gpuSafe && activeCircles && activeBtnStyle]}
      >
        {activeCircles ? <Compass size={14} color="#fff" strokeWidth={2.4} /> : null}
        {simpleMotion ? (
          <Text style={[styles.segmentText, { color: publicTextColor }]}>{publicLabel}</Text>
        ) : (
          <Animated.Text style={[styles.segmentText, publicTextStyle]}>{publicLabel}</Animated.Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  inlineShell: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    gap: 0,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  inlineShellFill: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
  },
  inlinePill: {
    position: 'absolute',
    left: 3,
    top: 3,
    bottom: 3,
    borderRadius: 8,
  },
  inlineBtn: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    zIndex: 1,
  },
  inlineText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
  },
  segmentWrap: {
    marginTop: 12,
    marginHorizontal: 14,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  overlayPill: {
    position: 'absolute',
    left: 4,
    top: 4,
    bottom: 4,
    borderRadius: 999,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    zIndex: 1,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
