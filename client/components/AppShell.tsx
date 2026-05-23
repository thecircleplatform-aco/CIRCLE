import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Keyboard, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { motionEaseOut, motionMs } from '../lib/appMotion';
import { premiumEnter } from '../lib/premium/motionPresets';
import { preferStaticScreenEnter } from '../lib/webVisualSafe';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuthStore } from '../hooks/useAuthStore';
import { postDeviceObservationBestEffort } from '../lib/deviceObservation';
import { syncExpoPushTokenWithServer } from '../lib/circlePush';
import BottomNavBar from './navigation/BottomNavBar';
import { useShellTheme } from '../contexts/ShellThemeContext';
import CircleInfoScreen from '../screens/CircleInfoScreen';
import E2eeInfoScreen from '../screens/E2eeInfoScreen';
import {
  getNavigationState,
  setActiveTab,
  setBadges,
  useNavigationStore,
  type NavTabId,
} from '../hooks/useNavigationStore';
import { isDropsNewPath, shellPathForTab } from '../lib/chatRoute';
import type { CircleInfoPreview } from '../lib/circleInfoPreview';
import DmIncomingVoiceCallOverlay from './DmIncomingVoiceCallOverlay';
import DropsScreen from '../src/drops/screens/DropsScreen';
import ExploreScreen from '../src/explore/screens/ExploreScreen';
import ChatsScreen from '../src/chats/screens/ChatsScreen';
import RoomsScreen from '../src/rooms/screens/RoomsScreen';
import ProfileScreen from '../screens/tabs/ProfileScreen';
import { UserProfileScreenCaptureGuard } from './UserProfileScreenCaptureGuard';
import { GuideProvider } from '../contexts/GuideContext';

type Props = {
  onOpenCircle: (circleId: string) => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenReportUser?: (userId: string) => void;
  onSignOut: () => void;
  /** Opens sign-up after stashing the current session (multi-account). */
  onBeginNewAccount?: () => void | Promise<void>;
  /** Opens AI Support outside the tab shell (full screen; web uses `/ai-support`). */
  onOpenAiSupportFullScreen: () => void;
  onOpenNoteComposer?: () => void;
  onOpenFriendsNotesFeed?: () => void;
};

const TABS: NavTabId[] = ['drops', 'explore', 'chats', 'rooms', 'you'];

export default function AppShell({
  onOpenCircle,
  onOpenUserProfile,
  onOpenReportUser,
  onSignOut,
  onBeginNewAccount,
  onOpenAiSupportFullScreen,
  onOpenNoteComposer,
  onOpenFriendsNotesFeed,
}: Props) {
  const { session } = useAuthStore();
  const { theme } = useShellTheme();
  const { activeTab, badges, immersiveVoiceCall, shellBottomNavHidden } = useNavigationStore();
  const hideTabChromeForVoiceCall = immersiveVoiceCall && activeTab === 'rooms';
  /** Native: only mount tabs the user has opened (default shell used to mount all five at once). */
  const [tabsEverMounted, setTabsEverMounted] = useState<Set<NavTabId>>(() => {
    const t = getNavigationState().activeTab;
    return new Set<NavTabId>(TABS.includes(t) ? [t] : ['chats']);
  });
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [circleInfoNav, setCircleInfoNav] = useState<{
    slug: string;
    preview?: CircleInfoPreview;
  } | null>(null);
  const openCircleInfo = useCallback((slug: string, preview?: CircleInfoPreview) => {
    setCircleInfoNav({ slug, preview });
  }, []);
  const [e2eeInfoOpen, setE2eeInfoOpen] = useState(false);
  const [openCreatorStudioSeq, setOpenCreatorStudioSeq] = useState(0);
  const { width } = useWindowDimensions();
  const desktopSidebar = Platform.OS === 'web' && width >= 1024;
  const [webPathname, setWebPathname] = useState(() =>
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.pathname : ''
  );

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
    setTabsEverMounted((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const token = session?.accessToken?.trim();
    if (!token) return;
    void syncExpoPushTokenWithServer(token);
  }, [session?.accessToken]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const token = session?.accessToken?.trim();
    if (!token) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncExpoPushTokenWithServer(token);
    });
    return () => sub.remove();
  }, [session?.accessToken]);

  useEffect(() => {
    const uid = session?.userId?.trim();
    const token = session?.accessToken?.trim();
    if (!uid || !token) return;
    void postDeviceObservationBestEffort(uid, { countryHint: session?.country ?? null });
  }, [session?.userId, session?.accessToken, session?.country]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const updatePath = () => setWebPathname(window.location.pathname);
    updatePath();
    const originalPush = window.history.pushState.bind(window.history);
    const originalReplace = window.history.replaceState.bind(window.history);
    window.history.pushState = function patchedPushState(...args) {
      originalPush(...args);
      updatePath();
    };
    window.history.replaceState = function patchedReplaceState(...args) {
      originalReplace(...args);
      updatePath();
    };
    window.addEventListener('popstate', updatePath);
    return () => {
      window.history.pushState = originalPush;
      window.history.replaceState = originalReplace;
      window.removeEventListener('popstate', updatePath);
    };
  }, []);

  const openE2eeInfo = useCallback(() => setE2eeInfoOpen(true), []);

  const onSelectTab = useCallback((tab: NavTabId) => {
    setActiveTab(tab);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const path = shellPathForTab(tab);
      if (window.location.pathname !== path) window.history.pushState({}, '', path);
    }
  }, []);

  const renderTab = useCallback(
    (tab: NavTabId) => {
      const isTabActive = activeTab === tab;
      switch (tab) {
        case 'drops':
          return <DropsScreen isTabActive={isTabActive} />;
        case 'explore':
          return (
            <ExploreScreen
              isTabActive={isTabActive}
              webPathname={Platform.OS === 'web' ? webPathname : undefined}
              onOpenCircle={onOpenCircle}
              onOpenCircleInfo={openCircleInfo}
              onOpenUserProfile={onOpenUserProfile}
              onOpenDirectMessage={(peerUserId) => onOpenCircle(`dm:${peerUserId}`)}
              onOpenCreatorStudio={() => {
                setActiveTab('you');
                setOpenCreatorStudioSeq((n) => n + 1);
                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                  const path = shellPathForTab('you');
                  if (window.location.pathname !== path) window.history.pushState({}, '', path);
                }
              }}
            />
          );
        case 'chats':
          return (
            <ChatsScreen
              isTabActive={isTabActive}
              webPathname={Platform.OS === 'web' ? webPathname : undefined}
              onOpenChat={onOpenCircle}
              onOpenCircleInfo={openCircleInfo}
              onOpenUserProfile={onOpenUserProfile}
              onOpenReportUser={onOpenReportUser}
              onOpenE2eeInfo={openE2eeInfo}
              onOpenNoteComposer={onOpenNoteComposer}
            />
          );
        case 'rooms':
          return <RoomsScreen onOpenCircleChat={onOpenCircle} />;
        case 'you':
          return (
            <ProfileScreen
              onSignOut={onSignOut}
              onBeginNewAccount={onBeginNewAccount}
              onOpenAdminLiveChat={() => onOpenCircle('dm:support:me')}
              onOpenAiSupportFullScreen={onOpenAiSupportFullScreen}
              onOpenUserProfile={onOpenUserProfile}
              onOpenNoteComposer={onOpenNoteComposer}
              onOpenFriendsNotesFeed={onOpenFriendsNotesFeed}
              openCreatorStudioTrigger={openCreatorStudioSeq}
            />
          );
        default:
          return null;
      }
    },
    [
      activeTab,
      onOpenAiSupportFullScreen,
      onOpenCircle,
      onOpenNoteComposer,
      onOpenReportUser,
      onOpenUserProfile,
      onOpenFriendsNotesFeed,
      onSignOut,
      onBeginNewAccount,
      openE2eeInfo,
      openCreatorStudioSeq,
      webPathname,
    ]
  );

  const dropsNewMode = Platform.OS === 'web' && activeTab === 'drops' && isDropsNewPath(webPathname);
  const showCircleInfoPage = circleInfoNav != null;
  const circleInfoPresentation = Platform.OS === 'web' ? 'page' : 'modal';
  const chromeVisible =
    !desktopSidebar &&
    !keyboardVisible &&
    !dropsNewMode &&
    !hideTabChromeForVoiceCall &&
    !showCircleInfoPage &&
    !shellBottomNavHidden;

  const onYouTab = activeTab === 'you';
  const showGlobalBottomNav = chromeVisible && !onYouTab;

  return (
    <GuideProvider>
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.bg }]}
      edges={
        desktopSidebar
          ? dropsNewMode
            ? ['left']
            : hideTabChromeForVoiceCall
              ? ['top', 'left']
              : ['top', 'bottom', 'left']
          : ['top']
      }
    >
      <View style={[styles.shell, desktopSidebar && styles.shellDesktop]}>
        {desktopSidebar && !dropsNewMode && !hideTabChromeForVoiceCall ? (
          <BottomNavBar
            variant="sidebar"
            activeTab={activeTab}
            badges={badges}
            onSelectTab={onSelectTab}
          />
        ) : null}

        <View style={styles.stage}>
          {showCircleInfoPage && circleInfoNav ? (
            <CircleInfoScreen
              key={`circle-info-${circleInfoNav.slug}`}
              circleSlug={circleInfoNav.slug}
              initialPreview={circleInfoNav.preview}
              onClose={() => setCircleInfoNav(null)}
              onOpenCircle={(id) => {
                setCircleInfoNav(null);
                onOpenCircle(id);
              }}
              presentation={circleInfoPresentation}
            />
          ) : Platform.OS === 'web' ? (
            TABS.map((tab) =>
              tabsEverMounted.has(tab) ? (
                preferStaticScreenEnter() ? (
                  <View
                    key={tab}
                    style={[styles.webTabPane, activeTab !== tab && styles.webHiddenTab]}
                    pointerEvents={activeTab === tab ? 'auto' : 'none'}
                  >
                    {renderTab(tab)}
                  </View>
                ) : (
                  <Animated.View
                    key={tab}
                    entering={premiumEnter.fade}
                    style={[styles.webTabPane, activeTab !== tab && styles.webHiddenTab]}
                    pointerEvents={activeTab === tab ? 'auto' : 'none'}
                  >
                    {renderTab(tab)}
                  </Animated.View>
                )
              ) : null
            )
          ) : (
            TABS.map((tab) =>
              tabsEverMounted.has(tab) ? (
                <TabPane key={tab} visible={activeTab === tab}>
                  {renderTab(tab)}
                </TabPane>
              ) : null
            )
          )}
        </View>

        {showGlobalBottomNav ? (
          <View
            style={styles.dockedBottomNavWrap}
            pointerEvents="box-none"
          >
            <BottomNavBar activeTab={activeTab} badges={badges} onSelectTab={onSelectTab} />
          </View>
        ) : null}
      </View>

      {e2eeInfoOpen ? <E2eeInfoScreen onClose={() => setE2eeInfoOpen(false)} /> : null}
      <DmIncomingVoiceCallOverlay />
    </SafeAreaView>
    </GuideProvider>
  );
}

function TabPane({ visible, children }: { visible: boolean; children: React.ReactNode }) {
  if (Platform.OS === 'android') {
    return (
      <View
        style={[
          styles.pane,
          { opacity: visible ? 1 : 0 },
          !visible && styles.paneHidden,
          !visible && styles.paneAndroidHidden,
        ]}
        pointerEvents={visible ? 'auto' : 'none'}
        collapsable={false}
        importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
        accessibilityElementsHidden={!visible}
      >
        {children}
      </View>
    );
  }

  const opacity = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    opacity.value = withTiming(visible ? 1 : 0, {
      duration: visible ? motionMs.sheet : motionMs.exit,
      easing: motionEaseOut,
    });
  }, [visible, opacity]);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[styles.pane, !visible && styles.paneHidden, animStyle]}
      pointerEvents={visible ? 'auto' : 'none'}
      collapsable={false}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!visible}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, ...(Platform.OS === 'web' ? { minHeight: 0 } : {}) },
  shell: { flex: 1, ...(Platform.OS === 'web' ? { minHeight: 0, width: '100%' } : {}) },
  shellDesktop: { flexDirection: 'row' },
  stage: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? { minHeight: 0, isolation: 'isolate' } as object : {}),
  },
  paneAndroidHidden: {
    display: 'none',
  },
  dockedBottomNavWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 80,
    pointerEvents: 'box-none',
  },
  pane: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
  paneHidden: {
    zIndex: -1,
    ...(Platform.OS === 'web' ? { display: 'none' as const } : {}),
  },
  /** Web only: one in-flow child so the stage gets real height (absoluteFill tabs collapse on RN-web). */
  webHiddenTab: {
    display: 'none',
  },
  webTabPane: {
    ...StyleSheet.absoluteFillObject,
    flex: 1,
    width: '100%',
    minHeight: 0,
  },
  webActiveTab: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    alignSelf: 'stretch',
  },
});
