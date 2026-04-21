import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuthStore } from '../hooks/useAuthStore';
import { syncExpoPushTokenWithServer } from '../lib/circlePush';
import BottomNavBar from './navigation/BottomNavBar';
import { useShellTheme } from '../contexts/ShellThemeContext';
import CircleInfoScreen from '../screens/CircleInfoScreen';
import E2eeInfoScreen from '../screens/E2eeInfoScreen';
import {
  setActiveTab,
  setBadges,
  useNavigationStore,
  type NavTabId,
} from '../hooks/useNavigationStore';
import { useDmVoiceSocket } from '../hooks/useDmVoiceSocket';
import DmIncomingVoiceCallOverlay from './DmIncomingVoiceCallOverlay';
import DropsScreen from '../screens/tabs/DropsScreen';
import ExploreScreen from '../screens/tabs/ExploreScreen';
import ChatsScreen from '../screens/tabs/ChatsScreen';
import RoomsScreen from '../screens/tabs/RoomsScreen';
import ProfileScreen from '../screens/tabs/ProfileScreen';

type Props = {
  onOpenCircle: (circleId: string) => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenReportUser?: (userId: string) => void;
  onSignOut: () => void;
};

const TABS: NavTabId[] = ['drops', 'explore', 'chats', 'rooms', 'you'];

export default function AppShell({ onOpenCircle, onOpenUserProfile, onOpenReportUser, onSignOut }: Props) {
  const { session } = useAuthStore();
  const { theme } = useShellTheme();
  const { activeTab, badges } = useNavigationStore();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [circleInfoSlug, setCircleInfoSlug] = useState<string | null>(null);
  const [e2eeInfoOpen, setE2eeInfoOpen] = useState(false);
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

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const token = session?.accessToken?.trim();
    if (!token) return;
    void syncExpoPushTokenWithServer(token);
  }, [session?.accessToken]);

  useDmVoiceSocket();

  const openE2eeInfo = useCallback(() => setE2eeInfoOpen(true), []);

  const tabScreen = useMemo(
    () => ({
      drops: <DropsScreen />,
      explore: <ExploreScreen onOpenCircle={onOpenCircle} onOpenCircleInfo={setCircleInfoSlug} />,
      chats: (
        <ChatsScreen
          onOpenChat={onOpenCircle}
          onOpenCircleInfo={setCircleInfoSlug}
          onOpenUserProfile={onOpenUserProfile}
          onOpenReportUser={onOpenReportUser}
          onOpenE2eeInfo={openE2eeInfo}
        />
      ),
      rooms: <RoomsScreen onOpenCircleChat={onOpenCircle} />,
      you: <ProfileScreen onSignOut={onSignOut} onOpenAdminLiveChat={() => onOpenCircle('main')} />,
    }),
    [onOpenCircle, onOpenReportUser, onOpenUserProfile, onSignOut, openE2eeInfo]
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
          {Platform.OS === 'web' ? (
            <View style={styles.webActiveTab} key={activeTab}>
              {tabScreen[activeTab]}
            </View>
          ) : (
            TABS.map((tab) => (
              <TabPane key={tab} visible={activeTab === tab}>
                {tabScreen[tab]}
              </TabPane>
            ))
          )}
        </View>
      </View>

      {!desktopSidebar && !keyboardVisible ? (
        <BottomNavBar activeTab={activeTab} badges={badges} onSelectTab={setActiveTab} />
      ) : null}

      {circleInfoSlug ? (
        <CircleInfoScreen circleSlug={circleInfoSlug} onClose={() => setCircleInfoSlug(null)} />
      ) : null}
      {e2eeInfoOpen ? <E2eeInfoScreen onClose={() => setE2eeInfoOpen(false)} /> : null}
      <DmIncomingVoiceCallOverlay />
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
  root: { flex: 1, ...(Platform.OS === 'web' ? { minHeight: 0 } : {}) },
  shell: { flex: 1, ...(Platform.OS === 'web' ? { minHeight: 0, width: '100%' } : {}) },
  shellDesktop: { flexDirection: 'row' },
  stage: {
    flex: 1,
    position: 'relative',
    ...(Platform.OS === 'web' ? { minHeight: 0 } : {}),
  },
  pane: {
    ...StyleSheet.absoluteFillObject,
  },
  /** Web only: one in-flow child so the stage gets real height (absoluteFill tabs collapse on RN-web). */
  webActiveTab: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    alignSelf: 'stretch',
  },
});
