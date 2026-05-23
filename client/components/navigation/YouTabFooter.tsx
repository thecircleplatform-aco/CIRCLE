import { Activity, ChevronLeft, Settings2, Sparkles } from 'lucide-react-native';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { BlurChrome } from '../ui/BlurChrome';
import {
  isMobileWeb,
  isNativeAndroid,
  nativeAndroidGpuSafe,
  webBackdropBlurCss,
  webOnlyBoxShadow,
} from '../../lib/webVisualSafe';

/** Fixed chrome height (excludes safe-area bottom inset). */
export const YOU_TAB_FOOTER_HEIGHT = 62;

export type YouTabFooterMode = 'root' | 'subpage';

type Props = {
  mode: YouTabFooterMode;
  onBack: () => void;
  onOpenSettings?: () => void;
  onOpenStudio?: () => void;
  onOpenStatus?: () => void;
};

function FooterAction({
  label,
  icon,
  tintBg,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  icon: React.ReactNode;
  tintBg: string;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const { theme } = useShellTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.actionSlot, pressed && styles.pressed]}
    >
      <View style={[styles.actionIconWell, { backgroundColor: tintBg }]}>{icon}</View>
      <Text style={[styles.actionLabel, { color: theme.textMuted }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function YouTabFooter({
  mode,
  onBack,
  onOpenSettings,
  onOpenStudio,
  onOpenStatus,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const accent = theme.accent;
  const isDark = theme.mode === 'dark';
  const showActions = mode === 'root' && onOpenSettings && onOpenStudio && onOpenStatus;

  return (
    <BlurChrome
      intensity={theme.navBlurIntensity}
      tint={theme.navTint}
      style={[
        styles.container,
        isNativeAndroid() && nativeAndroidGpuSafe() ? styles.containerAndroidGpu : null,
        {
          paddingBottom: Math.max(6, insets.bottom),
          backgroundColor: isMobileWeb() && theme.mode === 'dark' ? 'rgba(8,14,30,0.98)' : theme.navBg,
          borderColor: theme.navBorder,
        },
      ]}
    >
      <View style={[styles.inner, !showActions && styles.innerSubpage]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mode === 'root' ? t('you.footer.home') : t('you.footer.back')}
          onPress={onBack}
          style={({ pressed }) => [
            styles.backCircle,
            {
              backgroundColor: isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15, 23, 42, 0.06)',
              borderColor: isDark ? 'rgba(148,163,184,0.22)' : 'rgba(15, 23, 42, 0.08)',
            },
            pressed && styles.pressed,
          ]}
        >
          <ChevronLeft size={22} color={accent} strokeWidth={2.5} />
        </Pressable>

        {showActions ? (
          <>
            <View
              style={[
                styles.divider,
                { backgroundColor: isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15, 23, 42, 0.08)' },
              ]}
            />
            <View style={styles.actionsRow}>
              <FooterAction
                label={t('you.footer.settings')}
                accessibilityLabel={t('you.footer.settings')}
                tintBg={isDark ? 'rgba(100,116,139,0.28)' : 'rgba(100, 116, 139, 0.12)'}
                icon={<Settings2 size={19} color={isDark ? '#cbd5e1' : '#475569'} strokeWidth={2.2} />}
                onPress={onOpenSettings}
              />
              <FooterAction
                label={t('you.footer.studio')}
                accessibilityLabel={t('you.footer.studio')}
                tintBg={isDark ? 'rgba(245,158,11,0.22)' : '#fef3c7'}
                icon={<Sparkles size={18} color={isDark ? '#fcd34d' : '#b45309'} strokeWidth={2.2} />}
                onPress={onOpenStudio}
              />
              <FooterAction
                label={t('you.footer.status')}
                accessibilityLabel={t('you.footer.status')}
                tintBg={isDark ? 'rgba(34,197,94,0.2)' : '#dcfce7'}
                icon={<Activity size={18} color={isDark ? '#86efac' : '#15803d'} strokeWidth={2.2} />}
                onPress={onOpenStatus}
              />
            </View>
          </>
        ) : null}
      </View>
    </BlurChrome>
  );
}

const styles = StyleSheet.create({
  containerAndroidGpu: {
    overflow: 'hidden',
  },
  container: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingTop: 4,
    minHeight: YOU_TAB_FOOTER_HEIGHT,
    ...Platform.select({
      web: {
        ...webOnlyBoxShadow('0 12px 34px rgba(2, 6, 23, 0.16)'),
        ...webBackdropBlurCss(18),
      },
      ios: { boxShadow: '0 12px 28px rgba(2, 6, 23, 0.16)' },
      android: { elevation: 8 },
      default: {},
    }),
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 50,
  },
  innerSubpage: {
    justifyContent: 'flex-start',
  },
  backCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginVertical: 6,
  },
  actionsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    gap: 4,
    minWidth: 0,
  },
  actionSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
    paddingHorizontal: 2,
    minWidth: 0,
  },
  actionIconWell: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.15,
    textTransform: 'uppercase',
    textAlign: 'center',
    maxWidth: '100%',
  },
  pressed: { opacity: 0.86, transform: [{ scale: 0.98 }] },
});
