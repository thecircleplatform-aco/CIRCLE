import React, { useEffect, useMemo } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { BRAND_APP_ICON, BRAND_MASCOT } from '../../lib/brandAssets';

const FEATURE_KEYS = [
  'auth.register.hero.feature1',
  'auth.register.hero.feature2',
  'auth.register.hero.feature3',
] as const;

const ADMIN_FEATURE_KEYS = [
  'auth.admin.hero.feature1',
  'auth.admin.hero.feature2',
  'auth.admin.hero.feature3',
] as const;

type Props = {
  variant?: 'consumer' | 'admin';
};

/** Left marketing column for full-width desktop auth. */
export function AuthMarketingPane({ variant = 'consumer' }: Props) {
  const isAdmin = variant === 'admin';
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const float = useSharedValue(0);

  useEffect(() => {
    float.value = withRepeat(
      withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [float]);

  const mascotAnim = useAnimatedStyle(() => ({
    transform: [{ translateY: -6 * float.value }],
  }));

  const orbAnim = useAnimatedStyle(() => ({
    transform: [
      { translateX: 10 * float.value },
      { translateY: 5 * (1 - float.value) },
    ],
  }));

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.root}>
        <Animated.View style={[styles.orbA, orbAnim]} pointerEvents="none" />
        <Animated.View style={[styles.orbB, orbAnim]} pointerEvents="none" />
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.brandRow}>
            <Image source={BRAND_APP_ICON} style={styles.logo} resizeMode="contain" />
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandTitle}>
                {isAdmin ? t('auth.admin.hero.brandTitle') : t('auth.register.hero.brandTitle')}
              </Text>
              <Text style={styles.brandSub}>
                {isAdmin ? t('auth.admin.hero.brandSub') : t('auth.register.hero.brandSub')}
              </Text>
            </View>
          </View>

          <Animated.View style={[styles.mascotWrap, mascotAnim]}>
            <View style={styles.mascotRing}>
              <Image source={BRAND_MASCOT} style={styles.mascot} resizeMode="contain" />
            </View>
          </Animated.View>

          <Text style={styles.headline}>
            {isAdmin ? t('auth.admin.hero.headline') : t('auth.register.hero.headline')}
          </Text>
          <Text style={styles.lead}>
            {isAdmin ? t('auth.admin.hero.lead') : t('auth.register.hero.lead')}
          </Text>

          <View style={styles.features}>
            {(isAdmin ? ADMIN_FEATURE_KEYS : FEATURE_KEYS).map((key) => (
              <View key={key} style={styles.featureRow}>
                <View style={styles.featureDot} />
                <Text style={styles.featureText}>{t(key)}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    root: { flex: 1, overflow: 'hidden' },
    orbA: {
      position: 'absolute',
      width: 220,
      height: 220,
      borderRadius: 999,
      top: '8%',
      right: '-12%',
      backgroundColor: theme.accentSoft,
      opacity: 0.55,
    },
    orbB: {
      position: 'absolute',
      width: 160,
      height: 160,
      borderRadius: 999,
      bottom: '12%',
      left: '-8%',
      backgroundColor: 'rgba(34, 158, 217, 0.12)',
      opacity: 0.7,
    },
    scroll: { flex: 1 },
    scrollContent: {
      flexGrow: 1,
      paddingHorizontal: 36,
      paddingVertical: 28,
      justifyContent: 'center',
      gap: 18,
      maxWidth: 440,
      alignSelf: 'center',
      width: '100%',
    },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    logo: { width: 52, height: 52, borderRadius: 14 },
    brandTextWrap: { flex: 1, gap: 2 },
    brandTitle: { fontSize: 20, fontWeight: '900', color: theme.text, letterSpacing: -0.4 },
    brandSub: { fontSize: 13, fontWeight: '600', color: theme.textSecondary },
    mascotWrap: { alignItems: 'center', marginVertical: 8 },
    mascotRing: {
      width: 168,
      height: 168,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
    },
    mascot: { width: 132, height: 132 },
    headline: {
      fontSize: 30,
      fontWeight: '900',
      color: theme.text,
      letterSpacing: -0.6,
      lineHeight: 36,
    },
    lead: {
      fontSize: 15,
      lineHeight: 22,
      fontWeight: '500',
      color: theme.textSecondary,
    },
    features: { gap: 10, marginTop: 4 },
    featureRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    featureDot: {
      width: 8,
      height: 8,
      borderRadius: 999,
      backgroundColor: theme.accent,
    },
    featureText: { flex: 1, fontSize: 14, fontWeight: '600', color: theme.textSecondary },
  });
}
