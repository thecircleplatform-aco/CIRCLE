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
import { startBadgeCountSync } from '../lib/circleBadge';
import { flushMessageOutbox, registerCircleBackgroundSync } from '../lib/circleBackgroundSync';
import { useMessageOutboxStore } from '../lib/messageOutbox';
import { isOfflineSnapshot, useNetworkSnapshot } from '../lib/circleNetwork';
import { OfflineBanner } from './OfflineBanner';
import BottomNavBar from './navigation/BottomNavBar';
import { useShellTheme } from '../contexts/ShellThemeContext';
import CircleInfoScreen from '../screens/CircleInfoScreen';
import E2eeInfoScreen from '../screens/E2eeInfoScreen';
import {
  getNavigationState,
  setActiveTab,
  setBadges,
  clearExploreCircleFocus,
  useNavigationStore,
  type NavTabId,
} from '../hooks/useNavigationStore';
import { isDropsNewPath, shellPathForTab, chatPathForRoute, parseChatRoute, parseMessageThreadRoute, parseOpenCircleId, parseShellTabFromAnyPath, type ParsedChatRoute } from '../lib/chatRoute';
import { shouldUseDesktopChatsSplit } from '../lib/desktopChatsLayout';
import DesktopChatListColumn from './chats/DesktopChatListColumn';
import DesktopMainStage from './chats/DesktopMainStage';
import DesktopColumnResizeHandle from './desktop/DesktopColumnResizeHandle';
import { useDesktopColumnWidths } from '../hooks/useDesktopColumnWidths';
import type { OpenChatAtMessagePayload } from '../screens/mart/SaveMessageCircleScreen';
import type { ChatScreenProps } from '../screens/ChatScreen';
import type { CircleInfoPreview } from '../lib/circleInfoPreview';
import DmIncomingVoiceCallOverlay from './DmIncomingVoiceCallOverlay';
import DropsScreen from '../screens/tabs/DropsScreen';
import ExploreScreen from '../screens/tabs/ExploreScreen';
import ChatsScreen from '../screens/tabs/ChatsScreen';
import MartScreen from '../screens/tabs/MartScreen';
import ProfileScreen from '../screens/tabs/ProfileScreen';
import { PublicCircleScreenCaptureAllow } from './explore/PublicCircleScreenCaptureAllow';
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
  /** Opens a Mart AI mini-circle in the standard chat thread (`mode: ai`). */
  onOpenAiAssistantChat?: (targetId: string) => void;
  /** Mart-only full-screen mini-circle (e.g. Rivenn canvas — not chat). */
  onOpenMiniCircle?: (kind: import('../lib/circleCatalogApi').CircleCatalogKind) => void;
  onOpenNoteComposer?: () => void;
  onOpenFriendsNotesFeed?: () => void;
  onOpenMessageThread?: ChatScreenProps['onOpenMessageThread'];
  onOpenChatAtMessage?: (payload: OpenChatAtMessagePayload) => void;
  onOpenSavedMessagesCircle?: () => void;
  onOpenMart?: () => void;
};

const TABS: NavTabId[] = ['drops', 'explore', 'chats', 'mart', 'you'];

type DesktopRightPane = 'chat' | 'tab';

export default function AppShell({
  onOpenCircle,
  onOpenUserProfile,
  onOpenReportUser,
  onSignOut,
  onBeginNewAccount,
  onOpenAiSupportFullScreen,
  onOpenAiAssistantChat,
  onOpenMiniCircle,
  onOpenNoteComposer,
  onOpenFriendsNotesFeed,
  onOpenMessageThread,
  onOpenChatAtMessage,
  onOpenSavedMessagesCircle,
  onOpenMart,
}: Props) {
  const { session } = useAuthStore();
  const { theme } = useShellTheme();
  const { activeTab, badges, immersiveVoiceCall, shellBottomNavHidden, exploreCircleFocusSeq, exploreCircleFocusSlug } =
    useNavigationStore();
  const hideTabChromeForVoiceCall = immersiveVoiceCall;
  /** Native: only mount tabs the user has opened; Explore stays mounted for instant Circles layout. */
  const [tabsEverMounted, setTabsEverMounted] = useState<Set<NavTabId>>(() => {
    const t = getNavigationState().activeTab;
    const initial = new Set<NavTabId>(TABS.includes(t) ? [t] : ['chats']);
    initial.add('explore');
    return initial;
  });
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [circleInfoNav, setCircleInfoNav] = useState<{
    slug: string;
    preview?: CircleInfoPreview;
  } | null>(null);
  const openCircleInfo = useCallback((slug: string, preview?: CircleInfoPreview) => {
    setCircleInfoNav({ slug, preview });
  }, []);

  useEffect(() => {
    if (!exploreCircleFocusSeq || !exploreCircleFocusSlug) return;
    openCircleInfo(exploreCircleFocusSlug);
    clearExploreCircleFocus();
  }, [exploreCircleFocusSeq, exploreCircleFocusSlug, openCircleInfo]);

  const openExploreCircleFromMart = useCallback(
    (slug: string) => {
      setActiveTab('explore');
      openCircleInfo(slug);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const path = shellPathForTab('explore');
        if (window.location.pathname !== path) window.history.pushState({}, '', path);
      }
    },
    [openCircleInfo]
  );
  const [e2eeInfoOpen, setE2eeInfoOpen] = useState(false);
  const [openCreatorStudioSeq, setOpenCreatorStudioSeq] = useState(0);
  const { width } = useWindowDimensions();
  const desktopSidebar = Platform.OS === 'web' && width >= 1024;
  const desktopChatsSplit = shouldUseDesktopChatsSplit(width);
  const resizableDesktopColumns = desktopChatsSplit && Platform.OS === 'web';
  const {
    navRailWidth,
    chatListWidth,
    resizeNavRailBy,
    resizeChatListBy,
  } = useDesktopColumnWidths(resizableDesktopColumns);
  const [splitChatRoute, setSplitChatRoute] = useState<ParsedChatRoute | null>(() => {
    if (!shouldUseDesktopChatsSplit()) return null;
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    return parseChatRoute(window.location.pathname);
  });
  const [desktopRightPane, setDesktopRightPane] = useState<DesktopRightPane>(() => {
    if (!shouldUseDesktopChatsSplit()) return 'tab';
    if (Platform.OS !== 'web' || typeof window === 'undefined') return 'tab';
    return parseChatRoute(window.location.pathname) ? 'chat' : 'tab';
  });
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
      if (state === 'active') {
        void syncExpoPushTokenWithServer(token);
        void flushMessageOutbox(token);
      }
    });
    return () => sub.remove();
  }, [session?.accessToken]);

  useEffect(() => {
    void useMessageOutboxStore.getState().hydrate();
    const stopBadge = startBadgeCountSync();
    void registerCircleBackgroundSync();
    return stopBadge;
  }, []);

  const net = useNetworkSnapshot();
  useEffect(() => {
    const token = session?.accessToken?.trim();
    if (!token || isOfflineSnapshot(net)) return;
    void flushMessageOutbox(token);
  }, [net.isConnected, net.isInternetReachable, session?.accessToken]);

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

  useEffect(() => {
    if (!desktopChatsSplit) return;
    const threadRoute = parseMessageThreadRoute(webPathname);
    if (threadRoute) {
      setSplitChatRoute({ mode: threadRoute.mode, targetId: threadRoute.targetId });
      setDesktopRightPane('chat');
      return;
    }
    const parsed = parseChatRoute(webPathname);
    if (parsed) {
      setSplitChatRoute(parsed);
      setDesktopRightPane('chat');
      return;
    }
    if (parseShellTabFromAnyPath(webPathname)) {
      setDesktopRightPane('tab');
    }
  }, [webPathname, desktopChatsSplit]);

  const clearSplitChat = useCallback(() => {
    setSplitChatRoute(null);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const path = shellPathForTab('chats');
      if (window.location.pathname !== path) window.history.pushState({}, '', path);
    }
  }, []);

  const openChatInDesktopPane = useCallback((route: ParsedChatRoute) => {
    setSplitChatRoute(route);
    setDesktopRightPane('chat');
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const path = chatPathForRoute(route);
      if (window.location.pathname !== path) window.history.pushState({}, '', path);
    }
  }, []);

  const handleOpenCircleFromShell = useCallback(
    (id: string) => {
      if (id.startsWith('private-circle:') || id.startsWith('mini:')) {
        onOpenCircle(id);
        return;
      }
      const route = parseOpenCircleId(id);
      if (!route) return;
      if (desktopChatsSplit) {
        openChatInDesktopPane(route);
        return;
      }
      onOpenCircle(id);
    },
    [desktopChatsSplit, onOpenCircle, openChatInDesktopPane]
  );

  const openE2eeInfo = useCallback(() => setE2eeInfoOpen(true), []);

  const onSelectTab = useCallback((tab: NavTabId) => {
    setActiveTab(tab);
    if (desktopChatsSplit) {
      setDesktopRightPane(tab === 'chats' ? 'chat' : 'tab');
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const path = shellPathForTab(tab);
      if (window.location.pathname !== path) window.history.pushState({}, '', path);
    }
  }, [desktopChatsSplit]);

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
              onOpenCircle={desktopChatsSplit ? handleOpenCircleFromShell : onOpenCircle}
              onOpenCircleInfo={openCircleInfo}
              onOpenUserProfile={onOpenUserProfile}
              onOpenDirectMessage={(peerUserId) =>
                desktopChatsSplit ? handleOpenCircleFromShell(`dm:${peerUserId}`) : onOpenCircle(`dm:${peerUserId}`)
              }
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
          if (desktopChatsSplit) return null;
          return (
            <ChatsScreen
              isTabActive={isTabActive}
              webPathname={Platform.OS === 'web' ? webPathname : undefined}
              onOpenChat={handleOpenCircleFromShell}
              onOpenCircleInfo={openCircleInfo}
              onOpenUserProfile={onOpenUserProfile}
              onOpenReportUser={onOpenReportUser}
              onOpenE2eeInfo={openE2eeInfo}
              onOpenNoteComposer={onOpenNoteComposer}
            />
          );
        case 'mart':
          return (
            <MartScreen
              isTabActive={isTabActive}
              onOpenChatAtMessage={onOpenChatAtMessage}
              onOpenPrivateCircle={(pcId) => onOpenCircle(`private-circle:${pcId}`)}
              onOpenAiSupport={onOpenAiSupportFullScreen}
              onOpenAiAssistantChat={onOpenAiAssistantChat}
              onOpenMiniCircle={onOpenMiniCircle}
              onOpenExploreCircle={openExploreCircleFromMart}
              onOpenChat={(id) => {
                if (desktopChatsSplit) handleOpenCircleFromShell(id);
                else onOpenCircle(id);
              }}
              onOpenUserProfile={onOpenUserProfile}
            />
          );
        case 'you':
          return (
            <ProfileScreen
              onSignOut={onSignOut}
              onBeginNewAccount={onBeginNewAccount}
              onOpenAdminLiveChat={() =>
                desktopChatsSplit ? handleOpenCircleFromShell('dm:support:me') : onOpenCircle('dm:support:me')
              }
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
      onOpenAiAssistantChat,
      onOpenMiniCircle,
      onOpenCircle,
      handleOpenCircleFromShell,
      onOpenNoteComposer,
      onOpenReportUser,
      onOpenUserProfile,
      onOpenFriendsNotesFeed,
      onOpenMessageThread,
      onOpenChatAtMessage,
      onOpenSavedMessagesCircle,
      onOpenMart,
      onSignOut,
      onBeginNewAccount,
      openE2eeInfo,
      openCreatorStudioSeq,
      webPathname,
      desktopChatsSplit,
      splitChatRoute,
      clearSplitChat,
      desktopRightPane,
      theme.mode,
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

  const showDesktopChatList = desktopChatsSplit && !dropsNewMode && !hideTabChromeForVoiceCall;
  const showChatInMainPane = desktopChatsSplit && desktopRightPane === 'chat' && !showCircleInfoPage;

  const chatListColumn = showDesktopChatList ? (
    <DesktopChatListColumn
      width={chatListWidth}
      webPathname={Platform.OS === 'web' ? webPathname : undefined}
      onOpenChat={handleOpenCircleFromShell}
      onOpenCircleInfo={openCircleInfo}
      onOpenUserProfile={onOpenUserProfile}
      onOpenReportUser={onOpenReportUser}
      onOpenE2eeInfo={openE2eeInfo}
      onOpenNoteComposer={onOpenNoteComposer}
    />
  ) : null;

  const showSidebarWithResize =
    desktopSidebar && !dropsNewMode && !hideTabChromeForVoiceCall && resizableDesktopColumns;
  const showSidebarPlain =
    desktopSidebar && !dropsNewMode && !hideTabChromeForVoiceCall && !resizableDesktopColumns;

  const mainStageContent =
    showCircleInfoPage && circleInfoNav ? (
      <>
        <PublicCircleScreenCaptureAllow active />
        <CircleInfoScreen
        key={`circle-info-${circleInfoNav.slug}`}
        circleSlug={circleInfoNav.slug}
        initialPreview={circleInfoNav.preview}
        onClose={() => setCircleInfoNav(null)}
        onOpenCircle={(id) => {
          setCircleInfoNav(null);
          if (desktopChatsSplit) handleOpenCircleFromShell(id);
          else onOpenCircle(id);
        }}
        presentation={circleInfoPresentation}
      />
      </>
    ) : Platform.OS === 'web' ? (
      TABS.filter((tab) => tab !== 'chats' || !desktopChatsSplit).map((tab) =>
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
    );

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
        <OfflineBanner />
        {showSidebarWithResize ? (
          <>
            <BottomNavBar
              variant="sidebar"
              activeTab={activeTab}
              badges={badges}
              onSelectTab={onSelectTab}
              sidebarWidth={navRailWidth}
            />
            <DesktopColumnResizeHandle onDrag={resizeNavRailBy} />
          </>
        ) : showSidebarPlain ? (
          <BottomNavBar
            variant="sidebar"
            activeTab={activeTab}
            badges={badges}
            onSelectTab={onSelectTab}
          />
        ) : null}

        {showDesktopChatList && resizableDesktopColumns ? (
          <>
            {chatListColumn}
            <DesktopColumnResizeHandle onDrag={resizeChatListBy} />
          </>
        ) : (
          chatListColumn
        )}

        {desktopChatsSplit ? (
          <DesktopMainStage
            showChat={showChatInMainPane}
            selectedRoute={splitChatRoute}
            onClearChatSelection={clearSplitChat}
            chatProps={{
              darkMode: theme.mode === 'dark',
              onOpenUserProfile,
              onOpenReportUser,
              onOpenMessageThread,
              onOpenSavedMessagesCircle,
              onOpenMart,
            }}
          >
            {mainStageContent}
          </DesktopMainStage>
        ) : (
          <View style={styles.stage}>{mainStageContent}</View>
        )}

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
