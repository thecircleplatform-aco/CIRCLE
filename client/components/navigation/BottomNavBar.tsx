import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurChrome } from '../ui/BlurChrome';
import { Compass, House, MessageCircle, Radio, UserRound } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { NavTabId } from '../../hooks/useNavigationStore';
import { selectTotalUnreadCount, useNotificationStore } from '../../hooks/useNotificationStore';
import NavTabItem from './NavTabItem';

type Props = {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  badges: {
    roomsLive: boolean;
    youDot: boolean;
  };
  variant?: 'bottom' | 'sidebar';
};

export default function BottomNavBar({ activeTab, onSelectTab, badges, variant = 'bottom' }: Props) {
  const chatsUnreadTotal = useNotificationStore(selectTotalUnreadCount);
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const isSidebar = variant === 'sidebar';
  const accent = theme.accent;
  const muted = theme.navIconMuted;

  const body = (
    <View style={[styles.inner, isSidebar && styles.innerSidebar]}>
      <NavTabItem
        label={t('nav.drops')}
        isActive={activeTab === 'drops'}
        onPress={() => onSelectTab('drops')}
        icon={<House color={activeTab === 'drops' ? accent : muted} size={22} strokeWidth={2.2} />}
      />
      <NavTabItem
        label={t('nav.explore')}
        isActive={activeTab === 'explore'}
        onPress={() => onSelectTab('explore')}
        icon={<Compass color={activeTab === 'explore' ? accent : muted} size={22} strokeWidth={2.2} />}
      />
      <NavTabItem
        label={t('nav.chats')}
        isActive={activeTab === 'chats'}
        onPress={() => onSelectTab('chats')}
        badgeCount={chatsUnreadTotal}
        icon={
          <MessageCircle color={activeTab === 'chats' ? accent : muted} size={22} strokeWidth={2.2} />
        }
      />
      <NavTabItem
        label={t('nav.rooms')}
        isActive={activeTab === 'rooms'}
        onPress={() => onSelectTab('rooms')}
        dot={badges.roomsLive}
        icon={<Radio color={activeTab === 'rooms' ? accent : muted} size={22} strokeWidth={2.2} />}
      />
      <NavTabItem
        label={t('nav.you')}
        isActive={activeTab === 'you'}
        onPress={() => onSelectTab('you')}
        dot={badges.youDot}
        icon={<UserRound color={activeTab === 'you' ? accent : muted} size={22} strokeWidth={2.2} />}
      />
    </View>
  );

  const containerStyle = [
    styles.container,
    isSidebar ? styles.sidebar : styles.bottom,
    {
      paddingBottom: isSidebar ? 14 : Math.max(6, insets.bottom),
      backgroundColor: theme.navBg,
      borderColor: theme.navBorder,
    },
  ];

  return (
    <BlurChrome intensity={theme.navBlurIntensity} tint={theme.navTint} style={containerStyle}>
      {body}
    </BlurChrome>
  );
}

const styles = StyleSheet.create({
  container: {},
  bottom: {
    borderTopWidth: 1,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 10,
    paddingTop: 8,
    ...Platform.select({
      web: { boxShadow: '0 -12px 40px rgba(0,0,0,0.25)' },
      default: {
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: -6 },
        elevation: 18,
      },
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
    justifyContent: 'space-between',
    gap: 2,
  },
  innerSidebar: {
    flexDirection: 'column',
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    gap: 8,
  },
});
