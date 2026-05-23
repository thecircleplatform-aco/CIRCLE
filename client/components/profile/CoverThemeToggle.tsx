import { Moon, Sun } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { uiImpactLight } from '../../lib/haptics';
import { webBackdropBlurCss } from '../../lib/webVisualSafe';

const TRACK_W = 56;
const TRACK_H = 30;
const THUMB = 24;
const PAD = 3;

export default function CoverThemeToggle() {
  const { mode, toggleTheme } = useShellTheme();
  const { t } = useAppUiLocale();
  const isDark = mode === 'dark';
  const slide = useRef(new Animated.Value(isDark ? 1 : 0)).current;
  const [trackInnerW, setTrackInnerW] = useState(TRACK_W - PAD * 2);

  useEffect(() => {
    Animated.spring(slide, {
      toValue: isDark ? 1 : 0,
      speed: 22,
      bounciness: 7,
      useNativeDriver: true,
    }).start();
  }, [isDark, slide]);

  const thumbTravel = Math.max(0, trackInnerW - THUMB);
  const thumbX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [0, thumbTravel],
  });

  const onPress = () => {
    uiImpactLight();
    toggleTheme();
  };

  const a11y = `${t('profile.theme')}: ${isDark ? t('profile.themeDark') : t('profile.themeLight')}. ${t('profile.themeSub')}`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: isDark }}
      accessibilityLabel={a11y}
      hitSlop={6}
      style={({ pressed }) => [styles.track, pressed && styles.trackPressed]}
    >
      <View
        style={styles.trackInner}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0) setTrackInnerW(w);
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              transform: [{ translateX: thumbX }],
            },
          ]}
        />
        <View style={styles.iconSlot} pointerEvents="none">
          <Sun size={14} color={isDark ? 'rgba(248, 250, 252, 0.45)' : '#f59e0b'} strokeWidth={2.3} />
        </View>
        <View style={styles.iconSlot} pointerEvents="none">
          <Moon size={14} color={isDark ? '#f8fafc' : 'rgba(248, 250, 252, 0.45)'} strokeWidth={2.3} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    backgroundColor: 'rgba(15, 23, 42, 0.32)',
    overflow: 'hidden',
    ...webBackdropBlurCss(10),
  },
  trackPressed: {
    opacity: 0.88,
  },
  trackInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: PAD,
    position: 'relative',
  },
  thumb: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    shadowColor: '#020617',
    shadowOpacity: 0.22,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  iconSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: THUMB,
    zIndex: 1,
  },
});
