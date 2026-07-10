import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurChrome } from '../ui/BlurChrome';
import { Compass, Droplets, MessageCircle, ShoppingBag, UserRound } from 'lucide-react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { shellSafeBottomInset } from '../../lib/shellLayout';
import {
  isMobileWeb,
  nativeAndroidGpuSafe,
  webBackdropBlurCss,
} from '../../lib/webVisualSafe';
import type { NavTabId } from '../../hooks/useNavigationStore';
import { selectTotalUnreadCount, useNotificationStore } from '../../hooks/useNotificationStore';
import { MART_ENABLED } from '../../lib/martFeature';
import { DESKTOP_NAV_RAIL_WIDTH } from '../../lib/desktopChatsLayout';
import NavTabItem from './NavTabItem';

const NAV_ICON_SIZE = 22;
const SIDEBAR_ICON_SIZE = 24;

/** Telegram-style desktop rail (dark). */
const TELEGRAM_RAIL = {
  bg: '#17212b',
  border: 'rgba(255, 255, 255, 0.06)',
  active: '#6ab3f3',
  muted: '#6c7883',
} as const;

type Props = {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  badges: {
    roomsLive: boolean;
    youDot: boolean;
  };
  variant?: 'bottom' | 'sidebar';
  /** Resizable desktop rail width (sidebar variant). */
  sidebarWidth?: number;
};

function bottomNavGlass(theme: ReturnType<typeof useShellTheme>['theme'], fastNative: boolean) {
  const dark = theme.mode === 'dark';
  if (fastNative) {
    return {
      bg: dark ? 'rgba(8, 8, 10, 0.94)' : 'rgba(255, 255, 255, 0.94)',
      border: dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.08)',
      sheen: dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.7)',
      blur: 0,
      useBlur: false,
    };
  }
  return {
    bg: dark ? 'rgba(18, 18, 20, 0.55)' : 'rgba(255, 255, 255, 0.62)',
    border: dark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.92)',
    sheen: dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.85)',
    blur: dark ? 78 : 88,
    useBlur: true,
  };
}

function sidebarRailColors(theme: ReturnType<typeof useShellTheme>['theme']) {
  if (theme.mode === 'dark') {
    return TELEGRAM_RAIL;
  }
  return {
    bg: '#f0f2f5',
    border: 'rgba(15, 23, 42, 0.08)',
    active: theme.accent,
    muted: '#707579',
  };
}

export default function BottomNavBar({ activeTab, onSelectTab, badges, variant = 'bottom', sidebarWidth }: Props) {
  const chatsUnreadTotal = useNotificationStore(selectTotalUnreadCount);
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const isSidebar = variant === 'sidebar';
  const showLabels = isSidebar;
  const bottomInset = shellSafeBottomInset(insets.bottom);
  const rail = sidebarRailColors(theme);
  const iconSize = isSidebar ? SIDEBAR_ICON_SIZE : NAV_ICON_SIZE;
  const fastNative = nativeAndroidGpuSafe();
  const glass = bottomNavGlass(theme, fastNative);

  const tabColor = (tab: NavTabId) => (activeTab === tab ? rail.active : rail.muted);

  const body = (
    <View style={[styles.inner, isSidebar && styles.innerSidebar]}>
      <NavTabItem
        variant={variant}
        label={t('nav.drops')}
        showLabel={showLabels}
        isActive={activeTab === 'drops'}
        onPress={() => onSelectTab('drops')}
        icon={<Droplets color={tabColor('drops')} size={iconSize} strokeWidth={2} />}
      />
      <NavTabItem
        variant={variant}
        label={t('nav.explore')}
        showLabel={showLabels}
        isActive={activeTab === 'explore'}
        onPress={() => onSelectTab('explore')}
        icon={<Compass color={tabColor('explore')} size={iconSize} strokeWidth={2} />}
      />
      <NavTabItem
        variant={variant}
        label={t('nav.chats')}
        showLabel={showLabels}
        isActive={activeTab === 'chats'}
        onPress={() => onSelectTab('chats')}
        badgeCount={chatsUnreadTotal}
        icon={<MessageCircle color={tabColor('chats')} size={iconSize} strokeWidth={2} />}
      />
      <NavTabItem
        variant={variant}
        label={t('nav.mart')}
        showLabel={showLabels}
        isActive={activeTab === 'mart'}
        onPress={() => onSelectTab('mart')}
        accessibilityLabel={
          !MART_ENABLED ? `${t('nav.mart')}. ${t('common.comingSoon')}` : undefined
        }
        icon={<ShoppingBag color={tabColor('mart')} size={iconSize} strokeWidth={2} />}
      />
      <NavTabItem
        variant={variant}
        label={t('nav.you')}
        showLabel={showLabels}
        isActive={activeTab === 'you'}
        onPress={() => onSelectTab('you')}
        dot={badges.youDot}
        icon={<UserRound color={tabColor('you')} size={iconSize} strokeWidth={2} />}
      />
    </View>
  );

  const containerStyle = [
    styles.container,
    isSidebar ? styles.sidebar : styles.bottom,
    isSidebar
      ? {
          width: sidebarWidth ?? DESKTOP_NAV_RAIL_WIDTH,
          backgroundColor: rail.bg,
        }
      : {
          paddingBottom: Math.max(6, bottomInset),
          backgroundColor: isMobileWeb() && theme.mode === 'dark' ? 'rgba(10,10,12,0.92)' : glass.bg,
          borderColor: glass.border,
        },
  ];

  return (
    <View
      style={
        isSidebar
          ? [styles.sidebarOuter, { width: sidebarWidth ?? DESKTOP_NAV_RAIL_WIDTH }]
          : styles.bottomOuter
      }
    >
      {glass.useBlur && !isSidebar ? (
        <BlurChrome intensity={glass.blur} tint={theme.navTint} style={containerStyle}>
          {body}
        </BlurChrome>
      ) : (
        <View style={containerStyle}>{body}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {},
  bottomOuter: {
    width: '100%',
    alignSelf: 'stretch',
  },
  sidebarOuter: {
    flexShrink: 0,
    alignSelf: 'stretch',
    height: '100%',
  },
  bottom: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    borderRadius: 0,
    paddingHorizontal: 4,
    paddingTop: 6,
    minHeight: 52,
    marginHorizontal: 0,
    overflow: 'hidden',
    ...Platform.select({
      web: {
        ...webBackdropBlurCss(16),
      },
      default: {},
    }),
  },
  sidebar: {
    flex: 1,
    borderRightWidth: 0,
    paddingTop: 10,
    paddingBottom: 12,
    paddingHorizontal: 0,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    gap: 0,
    minHeight: 44,
    overflow: 'visible',
  },
  innerSidebar: {
    flexDirection: 'column',
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    gap: 2,
  },
});
