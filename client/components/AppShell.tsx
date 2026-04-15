import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import BottomNavBar from './navigation/BottomNavBar';
import { useShellTheme } from '../contexts/ShellThemeContext';
import {
  setActiveTab,
  setBadges,
  useNavigationStore,
  type NavTabId,
} from '../hooks/useNavigationStore';
import DropsScreen from '../screens/tabs/DropsScreen';
import ExploreScreen from '../screens/tabs/ExploreScreen';
import ChatsScreen from '../screens/tabs/ChatsScreen';
import RoomsScreen from '../screens/tabs/RoomsScreen';
import ProfileScreen from '../screens/tabs/ProfileScreen';

type Props = {
  onOpenCircle: (circleId: string) => void;
  onSignOut: () => void;
};

const TABS: NavTabId[] = ['drops', 'explore', 'chats', 'rooms', 'you'];

export default function AppShell({ onOpenCircle, onSignOut }: Props) {
  const { theme } = useShellTheme();
  const { activeTab, badges } = useNavigationStore();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const { width } = useWindowDimensions();
  const desktopSidebar = Platform.OS === 'web' && width >= 1024;

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    setBadges({ roomsLive: true });
  }, []);

  const tabScreen = useMemo(
    () => ({
      drops: <DropsScreen />,
      explore: <ExploreScreen onOpenCircle={onOpenCircle} />,
      chats: <ChatsScreen onOpenChat={onOpenCircle} />,
      rooms: <RoomsScreen onOpenCircleChat={onOpenCircle} />,
      you: <ProfileScreen onSignOut={onSignOut} onOpenAdminLiveChat={() => onOpenCircle('main')} />,
    }),
    [onOpenCircle, onSignOut]
  );

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.bg }]}
      edges={desktopSidebar ? ['top', 'bottom', 'left'] : ['top']}
    >
      <View style={[styles.shell, desktopSidebar && styles.shellDesktop]}>
        {desktopSidebar ? (
          <BottomNavBar
            variant="sidebar"
            activeTab={activeTab}
            badges={badges}
            onSelectTab={setActiveTab}
          />
        ) : null}

        <View style={styles.stage}>
          {TABS.map((tab) => (
            <TabPane key={tab} visible={activeTab === tab}>
              {tabScreen[tab]}
            </TabPane>
          ))}
        </View>
      </View>

      {!desktopSidebar && !keyboardVisible ? (
        <BottomNavBar activeTab={activeTab} badges={badges} onSelectTab={setActiveTab} />
      ) : null}
    </SafeAreaView>
  );
}

function TabPane({ visible, children }: { visible: boolean; children: React.ReactNode }) {
  return (
    <View
      style={[styles.pane, { opacity: visible ? 1 : 0 }]}
      pointerEvents={visible ? 'auto' : 'none'}
      collapsable={false}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  shell: { flex: 1 },
  shellDesktop: { flexDirection: 'row' },
  stage: { flex: 1, position: 'relative' },
  pane: {
    ...StyleSheet.absoluteFillObject,
  },
});
