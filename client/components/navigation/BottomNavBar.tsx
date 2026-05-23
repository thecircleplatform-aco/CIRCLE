import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurChrome } from '../ui/BlurChrome';
import { Compass, Droplets, MessageCircle, Radio, UserRound } from 'lucide-react-native';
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
import NavTabItem from './NavTabItem';

const NAV_ICON_SIZE = 22;

type Props = {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  badges: {
    roomsLive: boolean;
    youDot: boolean;
  };
  variant?: 'bottom' | 'sidebar';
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

export default function BottomNavBar({ activeTab, onSelectTab, badges, variant = 'bottom' }: Props) {
  const chatsUnreadTotal = useNotificationStore(selectTotalUnreadCount);
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const isSidebar = variant === 'sidebar';
  /** Bottom dock: icons only — accent on active icon, muted on inactive. */
  const showLabels = isSidebar;
  const bottomInset = shellSafeBottomInset(insets.bottom);
  const accent = theme.accent;
  const muted = theme.navIconMuted;
  const fastNative = nativeAndroidGpuSafe();
  const glass = bottomNavGlass(theme, fastNative);

  const body = (
    <View style={[styles.inner, isSidebar && styles.innerSidebar]}>
      <NavTabItem
        label={t('nav.drops')}
        showLabel={showLabels}
        isActive={activeTab === 'drops'}
        onPress={() => onSelectTab('drops')}
        icon={<Droplets color={activeTab === 'drops' ? accent : muted} size={NAV_ICON_SIZE} strokeWidth={2.1} />}
      />
      <NavTabItem
        label={t('nav.explore')}
        showLabel={showLabels}
        isActive={activeTab === 'explore'}
        onPress={() => onSelectTab('explore')}
        icon={<Compass color={activeTab === 'explore' ? accent : muted} size={NAV_ICON_SIZE} strokeWidth={2.1} />}
      />
      <NavTabItem
        label={t('nav.chats')}
        showLabel={showLabels}
        isActive={activeTab === 'chats'}
        onPress={() => onSelectTab('chats')}
        badgeCount={chatsUnreadTotal}
        icon={
          <MessageCircle
            color={activeTab === 'chats' ? accent : muted}
            size={NAV_ICON_SIZE}
            strokeWidth={2.1}
          />
        }
      />
      <NavTabItem
        label={t('nav.rooms')}
        showLabel={showLabels}
        isActive={activeTab === 'rooms'}
        onPress={() => onSelectTab('rooms')}
        dot={badges.roomsLive}
        icon={<Radio color={activeTab === 'rooms' ? accent : muted} size={NAV_ICON_SIZE} strokeWidth={2.1} />}
      />
      <NavTabItem
        label={t('nav.you')}
        showLabel={showLabels}
        isActive={activeTab === 'you'}
        onPress={() => onSelectTab('you')}
        dot={badges.youDot}
        icon={<UserRound color={activeTab === 'you' ? accent : muted} size={NAV_ICON_SIZE} strokeWidth={2.1} />}
      />
    </View>
  );

  const containerStyle = [
    styles.container,
    isSidebar ? styles.sidebar : styles.bottom,
    {
      paddingBottom: isSidebar ? 14 : Math.max(6, bottomInset),
      backgroundColor: isMobileWeb() && theme.mode === 'dark' ? 'rgba(10,10,12,0.92)' : glass.bg,
      borderColor: glass.border,
    },
  ];

  return (
    <View style={isSidebar ? undefined : styles.bottomOuter}>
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
    width: 92,
    borderRightWidth: 1,
    paddingTop: 16,
    paddingHorizontal: 8,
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
    gap: 8,
  },
});
