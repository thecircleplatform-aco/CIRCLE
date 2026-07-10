import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, Menu } from 'lucide-react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ChatComposerRef } from '@/components/ChatComposer';
import { ComposerBar } from '../../components/chat/ComposerBar';
import { ChatScrollToLatestFab } from '../../components/chat/ChatScrollToLatestFab';
import { MessageBubbleFooterBar } from '../../components/chat/MessageBubbleFooterBar';
import { MessageList } from '../../components/chat/MessageList';
import { TextBubble } from '../../components/chat/TextBubble';
import { TiledChatPattern } from '../../components/TiledChatPattern';
import { MiniCircleRowAvatar } from '../../components/mart/MiniCircleRowAvatar';
import { CircleStudioCardBubble } from '../../components/mart/CircleStudioCardBubble';
import { CircleStudioApplicationBanner } from '../../components/mart/CircleStudioApplicationBanner';
import { CircleStudioApplicationSheet } from '../../components/mart/CircleStudioApplicationSheet';
import { CircleStudioMenuSheet } from '../../components/mart/CircleStudioMenuSheet';
import { StudioRestartConfirmModal } from '../../components/mart/StudioRestartConfirmModal';
import {
  CHAT_DOODLE_DARK_ASSET,
  CHAT_TILE_BASE_COLOR,
  CHAT_TILE_DARK_BASE_COLOR,
  CHAT_WALLPAPER_GRADIENT,
  CHAT_WALLPAPER_GRADIENT_DARK,
} from '../../assets/screen-backgrounds/loadTileInner';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { doodleOpacityFromStrength, useChatAppearancePrefs } from '../../lib/chatAppearancePrefs';
import { chatBubbleFromTheme, formatBubbleTime } from '../../lib/chatBubbleTheme';
import { BRAND_CHAT_COMPOSER_COMPACT_DENSITY } from '../../lib/brandComposerKit';
import { chatKeyboardAvoidingBehavior } from '../../lib/chatComposerLayout';
import { useChatFooterLift, chatComposerBottomInset } from '../../lib/chatKit';
import {
  ensureCircleStudioInstalledWithRetry,
  type CircleCatalogItem,
} from '../../lib/circleCatalogApi';
import { prepareChatApiSession } from '../../lib/circleSession';
import { compressAndUploadPickedImage } from '../../lib/imageSend';
import { ChatBubbleWithTail } from '@/src/chat-kit/bubbles/ChatBubbleWithTail';
import { CHAT_BUBBLE_WEB_FLAT } from '../../lib/chatBubbleWebFlat';
import { ChannelVerifiedBadge } from '../../components/circle/ChannelVerifiedBadge';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { useChatComposerPanels } from '@/src/chat-kit/keyboard/useChatComposerPanels';
import { ChatSubKeyboardPanel } from '@/src/chat-kit/keyboard/ChatSubKeyboardPanel';
import { KeyboardAccessorySlot } from '@/src/chat-kit/keyboard/KeyboardAccessorySlot';
import {
  applyWizardStepToTurns,
  buildStudioReply,
  isStudioRestartCommand,
  isWizardAssistantTurn,
  makeStudioTurn,
  normalizeStudioCommand,
  replaceTrailingWizardCard,
  stripTrailingWizardCard,
  studioRestartTurns,
  type CircleStudioTurn,
  type StudioBotReply,
} from '../../lib/circleStudioBot';
import { STUDIO_RESTART_USER_MESSAGE } from '../../lib/circleStudioConstants';
import { isStudioRestartAction } from '../../lib/circleStudioMenuActions';
import { loadCircleStudioHistory, saveCircleStudioHistory } from '../../lib/circleStudioStorage';
import { CIRCLE_STUDIO_KEYBOARD } from '../../lib/circleStudioCommands';
import {
  advancePublicWizardFromCommand,
  advancePublicWizardFromText,
  buildMyCirclesStudioReply,
  buildPublicWizardStepReply,
  isPublicWizardActive,
  isPublicWizardCommand,
  maybeAdvancePublicWizardReview,
  publishApprovedPublicCircle,
  publicWizardComposerPlaceholder,
  publicWizardExpectsText,
  startPublicCircleWizard,
  type PublicCircleWizardState,
} from '../../lib/circleStudioPublicWizard';
import { fetchMyStudioCircles } from '../../lib/creatorStudioApi';
import {
  clearPublicCircleWizard,
  loadPublicCircleWizard,
  savePublicCircleWizard,
} from '../../lib/circleStudioWizardStorage';
import { STUDIO_MENU_BY_COMMAND } from '../../lib/circleStudioMenus';

const LIST_TAIL_PADDING = 16;
const CIRCLE_STUDIO_CHAT_ID = 'circle-studio';
const STUDIO_TITLE = 'Circle Studio';

type Props = {
  onBack: () => void;
  catalogItem?: CircleCatalogItem | null;
  onOpenExploreCircle?: (slug: string) => void;
};

export default function CircleStudioMiniCircleScreen({ onBack, catalogItem, onOpenExploreCircle }: Props) {
  const { theme: shellTheme, mode } = useShellTheme();
  const darkMode = mode === 'dark';
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { prefs: chatAppearance } = useChatAppearancePrefs();
  const chatDoodleOpacity = useMemo(
    () => doodleOpacityFromStrength(chatAppearance.wallpaperStrength, darkMode),
    [chatAppearance.wallpaperStrength, darkMode]
  );
  const bubbleTokens = useMemo(() => chatBubbleFromTheme(shellTheme), [shellTheme]);
  const bubbleMaxW = useMemo(() => Math.min(Math.floor(windowWidth * 0.72), 480), [windowWidth]);
  const listAvatarBorder = shellTheme.listAvatarBorder;

  const [loading, setLoading] = useState(true);
  const [turns, setTurns] = useState<CircleStudioTurn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [footerColumnHeight, setFooterColumnHeight] = useState(0);
  const [wizardState, setWizardState] = useState<PublicCircleWizardState | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [applicationSheetOpen, setApplicationSheetOpen] = useState(false);
  const [studioMenuOpen, setStudioMenuOpen] = useState(false);
  const wizardStateRef = useRef<PublicCircleWizardState | null>(null);
  wizardStateRef.current = wizardState;

  const listRef = useRef<{ scrollToEnd: (opts?: { animated?: boolean }) => void } | null>(null);
  const composerRef = useRef<ChatComposerRef>(null);
  const nearBottomRef = useRef(true);

  const {
    composerAccessory,
    accessoryOpen,
    accessoryClosing,
    showAccessoryPanel,
    completeAccessoryClose,
    onAccessoryLayout,
    openSmileyPanel,
    openSubKeyboard,
    collapseComposerAccessory,
    onAccessoryCloseOnly,
    onAccessoryViewChange,
    onComposerInputFocus,
  } = useChatComposerPanels(composerRef);

  const footerLiftStyle = useChatFooterLift(insets.bottom, {
    accessoryOpen,
    floatingOverlay: !accessoryOpen,
  });
  const composerBottomInset = useMemo(
    () =>
      typeof footerLiftStyle.paddingBottom === 'number'
        ? footerLiftStyle.paddingBottom
        : chatComposerBottomInset(insets.bottom),
    [footerLiftStyle.paddingBottom, insets.bottom]
  );

  const connected = Boolean(userId) && !busy;
  const chatContextReady = Boolean(userId);
  const title = catalogItem?.title?.trim() || STUDIO_TITLE;

  const footerTypingReserve = useMemo(() => {
    const measured = footerColumnHeight;
    const fallback = Math.round(56 + composerBottomInset);
    const base = measured > 0 ? measured : fallback;
    return base + 6;
  }, [footerColumnHeight, composerBottomInset]);

  const listPadding = useMemo(
    () => ({
      paddingTop: 12,
      paddingHorizontal: 4,
      flexGrow: 1,
      paddingBottom:
        LIST_TAIL_PADDING + footerTypingReserve + (turns.some((t) => t.card?.bottomActions?.length) ? 88 : 0),
    }),
    [footerTypingReserve, turns]
  );

  const pinListTailToEnd = useCallback((animated: boolean) => {
    listRef.current?.scrollToEnd({ animated });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await prepareChatApiSession();
      setUserId(s.userId);
      setDisplayName(s.displayName);
      await ensureCircleStudioInstalledWithRetry(s.userId);
      const rows = await loadCircleStudioHistory(s.userId);
      const wiz = await loadPublicCircleWizard(s.userId);
      let nextTurns = rows;
      if (wiz) {
        let working = wiz;
        if (
          working.step === 'pending' &&
          working.acceptAt &&
          Date.now() >= working.acceptAt &&
          !working.circleId
        ) {
          const published = await publishApprovedPublicCircle(s.userId, working);
          working = published.state;
          if (published.error) setError(published.error);
        } else {
          const advanced = maybeAdvancePublicWizardReview(working);
          if (advanced) working = advanced;
        }
        setWizardState(working);
        if (working !== wiz) void savePublicCircleWizard(s.userId, working);
        const reply = buildPublicWizardStepReply(working);
        if (nextTurns.length > 0 && isWizardAssistantTurn(nextTurns[nextTurns.length - 1]!)) {
          nextTurns = replaceTrailingWizardCard(nextTurns, reply);
        } else {
          nextTurns = [
            ...nextTurns,
            {
              ...makeStudioTurn('assistant', reply.text),
              card: reply.card,
            },
          ];
        }
      }
      setTurns(nextTurns);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      requestAnimationFrame(() => pinListTailToEnd(false));
    }
  }, [pinListTailToEnd]);

  useEffect(() => {
    void load();
  }, [load]);

  const persistTurns = useCallback(
    async (next: CircleStudioTurn[]) => {
      if (!userId) return;
      await saveCircleStudioHistory(userId, next);
    },
    [userId]
  );

  const exitWizardToMenu = useCallback(
    (userLabel: string | null) => {
      setWizardState(null);
      if (userId) void clearPublicCircleWizard(userId);
      const menu = STUDIO_MENU_BY_COMMAND['#studio_new_circle'];
      const assistantTurn = {
        ...makeStudioTurn('assistant', menu.title),
        card: menu,
      };
      setTurns((prev) => {
        const next = stripTrailingWizardCard(prev);
        if (userLabel) next.push(makeStudioTurn('user', userLabel));
        next.push(assistantTurn);
        void persistTurns(next);
        return next;
      });
      pinListTailToEnd(true);
    },
    [persistTurns, pinListTailToEnd, userId]
  );

  const advanceWizardTurns = useCallback(
    (reply: StudioBotReply, nextWizard: PublicCircleWizardState) => {
      setWizardState(nextWizard);
      if (userId) void savePublicCircleWizard(userId, nextWizard);
      setTurns((prev) => {
        const next = applyWizardStepToTurns(prev, reply);
        void persistTurns(next);
        return next;
      });
      pinListTailToEnd(true);
    },
    [persistTurns, pinListTailToEnd, userId]
  );

  const replacePendingWizardCard = useCallback(
    (nextWizard: PublicCircleWizardState) => {
      const reply = buildPublicWizardStepReply(nextWizard);
      setWizardState(nextWizard);
      if (userId) void savePublicCircleWizard(userId, nextWizard);
      setTurns((prev) => {
        const next = replaceTrailingWizardCard(prev, reply);
        void persistTurns(next);
        return next;
      });
      pinListTailToEnd(true);
    },
    [persistTurns, pinListTailToEnd, userId]
  );

  const pickWizardProfilePhoto = useCallback(async () => {
    const state = wizardStateRef.current;
    if (!state || state.step !== 'pfp' || !userId || busy) return;

    setBusy(true);
    Keyboard.dismiss();
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Photos', 'Allow access to your photo library to choose a profile image.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.92,
      });
      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const uploaded = await compressAndUploadPickedImage(
        asset.uri,
        asset.width || 800,
        asset.height || 800
      );
      const next = { ...state, iconUrl: uploaded.publicUrl, step: 'info' as const };
      const reply = buildPublicWizardStepReply(next);
      advanceWizardTurns(reply, next);
    } catch (e) {
      Alert.alert('Circle Studio', e instanceof Error ? e.message : 'Could not upload photo.');
    } finally {
      setBusy(false);
    }
  }, [advanceWizardTurns, busy, userId]);

  const startPublicWizard = useCallback(() => {
    if (!userId || busy) return;
    setBusy(true);
    setDraft('');
    Keyboard.dismiss();
    const { state, reply } = startPublicCircleWizard(displayName);
    setWizardState(state);
    if (userId) void savePublicCircleWizard(userId, state);
    setTurns((prev) => {
      const withEntry = [...prev, makeStudioTurn('user', 'Public Circle')];
      const next = applyWizardStepToTurns(withEntry, reply);
      void persistTurns(next);
      return next;
    });
    pinListTailToEnd(true);
    setBusy(false);
    requestAnimationFrame(() => composerRef.current?.focus?.());
  }, [busy, displayName, persistTurns, pinListTailToEnd, userId]);

  const runWizardCommand = useCallback(
    async (command: string, userLabel: string | null) => {
      const state = wizardStateRef.current;
      if (!state || !userId) return;
      if (normalizeStudioCommand(command) === '#wizard_pfp_photo') {
        void pickWizardProfilePhoto();
        return;
      }
      setBusy(true);
      setDraft('');
      Keyboard.dismiss();
      const result = await advancePublicWizardFromCommand(state, command, userId);
      if (result.exitWizard) {
        exitWizardToMenu(userLabel);
        setBusy(false);
        return;
      }
      if (result.error) {
        setBusy(false);
        return;
      }
      advanceWizardTurns(result.reply, result.state);
      if (result.state.step === 'pending') {
        setApplicationSheetOpen(true);
      }
      setBusy(false);
      requestAnimationFrame(() => composerRef.current?.focus?.());
    },
    [advanceWizardTurns, exitWizardToMenu, pickWizardProfilePhoto, userId]
  );

  const runWizardText = useCallback(
    async (text: string) => {
      const state = wizardStateRef.current;
      if (!state || !userId) return;
      if (state.step === 'pfp' && text === '[Photo]') {
        void pickWizardProfilePhoto();
        return;
      }
      setBusy(true);
      setDraft('');
      Keyboard.dismiss();

      const result = await advancePublicWizardFromText(state, text, userId);
      if (result.error) {
        setBusy(false);
        return;
      }
      advanceWizardTurns(result.reply, result.state);
      if (result.state.step === 'pending') {
        setApplicationSheetOpen(true);
      }
      setBusy(false);
      requestAnimationFrame(() => composerRef.current?.focus?.());
    },
    [advanceWizardTurns, pickWizardProfilePhoto, userId]
  );

  const runWizardPublishIfReady = useCallback(async () => {
    const state = wizardStateRef.current;
    if (!state || state.step !== 'pending' || !state.acceptAt || !userId) return;
    if (Date.now() < state.acceptAt) return;
    if (state.circleId && state.chatId) {
      replacePendingWizardCard({ ...state, step: 'approved' });
      return;
    }
    setBusy(true);
    const result = await publishApprovedPublicCircle(userId, state);
    setBusy(false);
    if (result.error) {
      Alert.alert('Could not publish Circle', result.error);
      return;
    }
    replacePendingWizardCard(result.state);
  }, [replacePendingWizardCard, userId]);

  const handleWizardCountdownDone = useCallback(() => {
    void runWizardPublishIfReady();
  }, [runWizardPublishIfReady]);

  useEffect(() => {
    if (!wizardState || wizardState.step !== 'pending') return undefined;
    const id = setInterval(() => {
      void runWizardPublishIfReady();
    }, 1500);
    return () => clearInterval(id);
  }, [wizardState?.step, wizardState?.acceptAt, runWizardPublishIfReady]);

  const composerPlaceholder = useMemo(() => {
    if (wizardState && publicWizardExpectsText(wizardState.step)) {
      return publicWizardComposerPlaceholder(wizardState.step);
    }
    return Platform.OS === 'web' ? undefined : 'Message';
  }, [wizardState]);

  const performStudioRestart = useCallback(async () => {
    if (busy || !userId) return;
    setBusy(true);
    setDraft('');
    Keyboard.dismiss();
    const next = studioRestartTurns(STUDIO_RESTART_USER_MESSAGE);
    setTurns(next);
    setWizardState(null);
    void clearPublicCircleWizard(userId);
    void persistTurns(next);
    pinListTailToEnd(true);
    setBusy(false);
    requestAnimationFrame(() => composerRef.current?.focus?.());
  }, [busy, persistTurns, pinListTailToEnd, userId]);

  const promptStudioRestart = useCallback(() => {
    setRestartConfirmOpen(true);
  }, []);

  const dismissStudioRestart = useCallback(() => {
    setRestartConfirmOpen(false);
  }, []);

  const confirmStudioRestart = useCallback(() => {
    setRestartConfirmOpen(false);
    void performStudioRestart();
  }, [performStudioRestart]);

  const submitText = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy || !userId) return;

      if (isStudioRestartCommand(text) || isStudioRestartAction(normalizeStudioCommand(text))) {
        promptStudioRestart();
        return;
      }

      const cmd = normalizeStudioCommand(text);
      if (cmd === '#studio_circle_public') {
        startPublicWizard();
        return;
      }

      if (wizardStateRef.current && isPublicWizardCommand(text)) {
        const label =
          text === '#wizard_back'
            ? 'Back'
            : text === '#wizard_exit'
              ? 'Back'
              : text.startsWith('#wizard_handle:')
                ? `@${text.slice('#wizard_handle:'.length)}.circle`
                : text;
        void runWizardCommand(text, label);
        return;
      }

      if (
        wizardStateRef.current &&
        isPublicWizardActive(wizardStateRef.current) &&
        publicWizardExpectsText(wizardStateRef.current.step) &&
        !text.startsWith('#')
      ) {
        void runWizardText(text);
        return;
      }

      if (wizardStateRef.current?.step === 'pfp' && text === '[Photo]') {
        void pickWizardProfilePhoto();
        return;
      }

      if (cmd === '#mycircles' && userId) {
        setBusy(true);
        setDraft('');
        Keyboard.dismiss();
        const userTurn = makeStudioTurn('user', text);
        try {
          const circles = await fetchMyStudioCircles(userId);
          const reply = buildMyCirclesStudioReply(circles);
          const assistantTurn = {
            ...makeStudioTurn('assistant', reply.text),
            card: reply.card,
          };
          setTurns((prev) => {
            const next = [...prev, userTurn, assistantTurn];
            void persistTurns(next);
            return next;
          });
          pinListTailToEnd(true);
        } catch (e) {
          Alert.alert('My Circles', e instanceof Error ? e.message : 'Could not load your Circles.');
        } finally {
          setBusy(false);
        }
        return;
      }

      setBusy(true);
      setDraft('');
      Keyboard.dismiss();

      const userTurn = makeStudioTurn('user', text);
      const reply = buildStudioReply(text);
      const assistantTurn = {
        ...makeStudioTurn('assistant', reply.text),
        card: reply.card,
      };

      setTurns((prev) => {
        const next = [...prev, userTurn, assistantTurn];
        void persistTurns(next);
        return next;
      });
      pinListTailToEnd(true);

      setBusy(false);
      requestAnimationFrame(() => composerRef.current?.focus?.());
    },
    [busy, persistTurns, pinListTailToEnd, pickWizardProfilePhoto, promptStudioRestart, runWizardCommand, runWizardText, startPublicWizard, userId]
  );

  const onStudioAction = useCallback(
    (command: string) => {
      if (busy) return;
      if (isStudioRestartAction(command)) {
        promptStudioRestart();
        return;
      }
      if (normalizeStudioCommand(command) === '#studio_circle_public') {
        startPublicWizard();
        return;
      }
      if (normalizeStudioCommand(command) === '#wizard_pfp_photo') {
        void pickWizardProfilePhoto();
        return;
      }
      if (wizardStateRef.current && isPublicWizardCommand(command)) {
        const label =
          command === '#wizard_back'
            ? 'Back'
            : command === '#wizard_exit'
              ? 'Back'
              : command.startsWith('#wizard_handle:')
                ? `@${command.slice('#wizard_handle:'.length)}.circle`
                : command;
        void runWizardCommand(command, label);
        return;
      }
      void submitText(command);
    },
    [busy, pickWizardProfilePhoto, promptStudioRestart, runWizardCommand, startPublicWizard, submitText]
  );

  const send = useCallback(() => {
    void submitText(draft);
  }, [draft, submitText]);

  const onStudioCommand = useCallback(
    (command: string) => {
      onAccessoryCloseOnly();
      void submitText(command);
    },
    [onAccessoryCloseOnly, submitText]
  );

  const voice = useVoiceRecorder({
    connected,
    onSendRequested: () => {
      void submitText('🎤 Voice message');
    },
  });

  const onListScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    const threshold = 140;
    if (contentSize.height <= layoutMeasurement.height + 2) {
      nearBottomRef.current = true;
      setShowScrollToBottom(false);
      return;
    }
    const distFromBottom = contentSize.height - layoutMeasurement.height - contentOffset.y;
    const nextNearBottom = distFromBottom < threshold;
    nearBottomRef.current = nextNearBottom;
    setShowScrollToBottom(!nextNearBottom);
  }, []);

  const scrollToBottom = useCallback(() => {
    nearBottomRef.current = true;
    setShowScrollToBottom(false);
    pinListTailToEnd(true);
  }, [pinListTailToEnd]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (accessoryOpen) {
        onAccessoryCloseOnly();
        return true;
      }
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [accessoryOpen, onAccessoryCloseOnly, onBack]);

  const attachOrAccessoryOpen = accessoryOpen;

  const onStudioCommandPress = useCallback(
    (command: string) => {
      if (isStudioRestartAction(command) || isStudioRestartCommand(command)) {
        promptStudioRestart();
        return;
      }
      void submitText(command);
    },
    [promptStudioRestart, submitText]
  );

  const renderTurnRow = useCallback(
    (item: CircleStudioTurn) => {
      const isOutgoing = item.role === 'user';
      const isLiveWizardCard =
        Boolean(wizardState) &&
        item.role === 'assistant' &&
        item.card?.variant === 'wizard' &&
        item.card.wizardStep === wizardState?.step &&
        turns[turns.length - 1]?.id === item.id;
      const timeLabel = formatBubbleTime(new Date(item.sentAt));
      const footer = (
        <MessageBubbleFooterBar
          time={timeLabel}
          isOutgoing={isOutgoing}
          darkMode={darkMode}
          metaIncomingColor={bubbleTokens.metaIncoming}
          metaOutgoingColor={bubbleTokens.metaOutgoing}
        />
      );

      const row = isOutgoing ? (
        <View style={styles.msgRowOut}>
          <ChatBubbleWithTail
            side="outgoing"
            backgroundColor={bubbleTokens.outgoingBg}
            borderColor={bubbleTokens.outgoingBorder}
            maxWidth={bubbleMaxW}
            showTail
            style={[styles.bubbleFlat, CHAT_BUBBLE_WEB_FLAT]}
          >
            <TextBubble
              text={item.text}
              time={timeLabel}
              isOutgoing
              showInlineMeta={false}
              darkMode={darkMode}
              metaIncomingColor={bubbleTokens.metaIncoming}
              metaOutgoingColor={bubbleTokens.metaOutgoing}
              textStyle={{ color: bubbleTokens.textOutgoing }}
              onAgentCommandPress={onStudioCommandPress}
            />
            {footer}
          </ChatBubbleWithTail>
        </View>
      ) : (
        <View style={styles.msgRowIn}>
          <View style={styles.inAvatarSlot}>
            <MiniCircleRowAvatar kind="circle_studio" size={32} borderColor={listAvatarBorder} />
          </View>
          {item.card ? (
            <CircleStudioCardBubble
              card={item.card}
              timeLabel={timeLabel}
              darkMode={darkMode}
              bubbleTokens={{
                incomingBg: bubbleTokens.incomingBg,
                incomingBorder: bubbleTokens.incomingBorder,
                textIncoming: bubbleTokens.textIncoming,
                metaIncoming: bubbleTokens.metaIncoming,
                metaOutgoing: bubbleTokens.metaOutgoing,
              }}
              maxWidth={bubbleMaxW}
              userId={userId}
              wizardState={item.card?.variant === 'wizard' ? wizardState : null}
              composerDraft={isLiveWizardCard ? draft : ''}
              isLiveWizardCard={isLiveWizardCard}
              onWizardCountdownDone={handleWizardCountdownDone}
              onOpenExploreCircle={onOpenExploreCircle}
              onAction={onStudioAction}
            />
          ) : (
            <ChatBubbleWithTail
              side="incoming"
              backgroundColor={bubbleTokens.incomingBg}
              borderColor={bubbleTokens.incomingBorder}
              maxWidth={bubbleMaxW}
              showTail
              style={[styles.bubbleFlat, CHAT_BUBBLE_WEB_FLAT]}
            >
              <TextBubble
                text={item.text}
                time={timeLabel}
                isOutgoing={false}
                showInlineMeta={false}
                darkMode={darkMode}
                metaIncomingColor={bubbleTokens.metaIncoming}
                metaOutgoingColor={bubbleTokens.metaOutgoing}
                textStyle={{ color: bubbleTokens.textIncoming }}
                onAgentCommandPress={onStudioCommandPress}
              />
              {footer}
            </ChatBubbleWithTail>
          )}
        </View>
      );

      return row;
    },
    [
      bubbleMaxW,
      bubbleTokens,
      darkMode,
      draft,
      handleWizardCountdownDone,
      listAvatarBorder,
      onStudioAction,
      onStudioCommandPress,
      turns,
      userId,
      wizardState,
    ]
  );

  const renderItem = useCallback(
    ({ item }: { item: CircleStudioTurn }) => renderTurnRow(item),
    [renderTurnRow]
  );

  return (
    <SafeAreaView
      style={[styles.safe, darkMode ? styles.safeDark : { backgroundColor: shellTheme.surface }]}
      edges={['top']}
    >
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <View style={styles.flex}>
        <View style={[styles.header, { backgroundColor: shellTheme.surface }]}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Pressable
                style={({ pressed }) => [styles.headerLeadingBtn, pressed && { opacity: 0.65 }]}
                onPress={onBack}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Leave chat"
              >
                <ChevronLeft size={26} color={darkMode ? '#cbd5e1' : '#546274'} strokeWidth={2.2} />
              </Pressable>
              <View style={styles.headerAvatarOuter}>
                <MiniCircleRowAvatar kind="circle_studio" size={40} borderColor={listAvatarBorder} />
              </View>
              <View style={styles.headerMeta}>
                <View style={styles.headerTitleRow}>
                  <Text
                    style={[styles.title, darkMode && styles.titleDark]}
                    numberOfLines={1}
                  >
                    {title}
                  </Text>
                  <ChannelVerifiedBadge size={20} variant="company" />
                </View>
                <Text
                  style={[
                    styles.headerSubtitle,
                    darkMode ? styles.headerSubtitleDmOnlineDark : styles.headerSubtitleDmOnline,
                  ]}
                  numberOfLines={1}
                >
                  {connected ? 'Studio' : 'Connecting…'}
                </Text>
              </View>
            </View>
            <Pressable
              style={({ pressed }) => [styles.headerMenuBtn, pressed && { opacity: 0.65 }]}
              onPress={() => setStudioMenuOpen(true)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Studio menu"
            >
              <Menu size={24} color={darkMode ? '#cbd5e1' : '#546274'} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>

        {wizardState?.step === 'pending' ? (
          <CircleStudioApplicationBanner
            state={wizardState}
            darkMode={darkMode}
            onPress={() => setApplicationSheetOpen(true)}
          />
        ) : null}

        <KeyboardAvoidingView
          style={styles.chatKeyboardAvoid}
          behavior={chatKeyboardAvoidingBehavior()}
          keyboardVerticalOffset={0}
        >
          <View style={styles.chatBody}>
            <TiledChatPattern
              baseColor={darkMode ? CHAT_TILE_DARK_BASE_COLOR : CHAT_TILE_BASE_COLOR}
              baseGradient={darkMode ? CHAT_WALLPAPER_GRADIENT_DARK : CHAT_WALLPAPER_GRADIENT}
              tileAssetModule={darkMode ? CHAT_DOODLE_DARK_ASSET : undefined}
              doodleOpacity={chatDoodleOpacity}
            />
            <View style={[styles.listShell, darkMode && styles.listShellDark]}>
              {loading ? (
                <ActivityIndicator color={shellTheme.accent} style={styles.loader} />
              ) : error && turns.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Text style={[styles.error, { color: '#e53935' }]}>{error}</Text>
                  <Pressable
                    onPress={() => void load()}
                    style={[styles.retryBtn, { backgroundColor: shellTheme.accent }]}
                  >
                    <Text style={styles.retryText}>Try again</Text>
                  </Pressable>
                </View>
              ) : (
                <MessageList
                  ref={listRef}
                  data={turns}
                  keyExtractor={(item) => item.id}
                  renderItem={renderItem}
                  style={styles.list}
                  contentContainerStyle={listPadding}
                  onScroll={onListScroll}
                  onContentSizeChange={() => {
                    if (nearBottomRef.current) pinListTailToEnd(false);
                  }}
                  keyboardDismissMode={
                    attachOrAccessoryOpen ? 'none' : Platform.OS === 'ios' ? 'interactive' : 'on-drag'
                  }
                />
              )}
            </View>

            {attachOrAccessoryOpen ? (
              <Animated.View
                entering={FadeIn.duration(220)}
                exiting={FadeOut.duration(160)}
                style={styles.accessoryBackdrop}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss sub-keyboard"
                  onPress={() => {
                    if (accessoryOpen) onAccessoryCloseOnly();
                  }}
                  style={StyleSheet.absoluteFillObject}
                />
              </Animated.View>
            ) : null}

            <View
              pointerEvents={attachOrAccessoryOpen ? 'auto' : 'box-none'}
              style={[styles.footerColumn, styles.footerColumnFloat, footerLiftStyle]}
              onLayout={(e: LayoutChangeEvent) => {
                setFooterColumnHeight(e.nativeEvent.layout.height);
              }}
            >
              <View style={styles.composerInset} pointerEvents="box-none">
                <ComposerBar
                  ref={composerRef}
                  value={draft}
                  onChangeText={setDraft}
                  onSend={send}
                  connected={connected && chatContextReady}
                  mentionSessionUserId={userId}
                  darkMode={darkMode}
                  floatingFooter
                  compactDensity={BRAND_CHAT_COMPOSER_COMPACT_DENSITY}
                  inputPlaceholder={composerPlaceholder}
                  accessoryOpen={accessoryOpen}
                  onOpenSubKeyboard={() => openSubKeyboard('emoji')}
                  onOpenSmileyPanel={openSmileyPanel}
                  onOpenMediaPicker={() => {
                    if (!connected || !chatContextReady) return;
                    openSubKeyboard('media');
                  }}
                  onCollapseAccessory={collapseComposerAccessory}
                  onInputFocus={onComposerInputFocus}
                  onVoicePressIn={voice.onMicPressIn}
                  onVoicePressOut={voice.onMicPressOut}
                  isRecordingVoice={voice.phase === 'recording' || voice.phase === 'paused'}
                  voiceInline={voice}
                />
              </View>
              {showAccessoryPanel && composerAccessory ? (
                <KeyboardAccessorySlot
                  visible={!accessoryClosing}
                  onExitComplete={completeAccessoryClose}
                  onLayout={onAccessoryLayout}
                >
                  <View style={styles.accessoryPanelWrap}>
                    <ChatSubKeyboardPanel
                      darkMode={darkMode}
                      connected={connected && chatContextReady}
                      view={composerAccessory.view}
                      onViewChange={onAccessoryViewChange}
                      onClose={onAccessoryCloseOnly}
                      onPickChar={(ch) => setDraft((d) => `${d}${ch}`)}
                      onPickImage={() => {
                        if (wizardStateRef.current?.step === 'pfp') {
                          void pickWizardProfilePhoto();
                          return;
                        }
                        void submitText('[Photo]');
                      }}
                      onPickVideo={() => void submitText('[Video]')}
                      onAfterMediaPick={onAccessoryCloseOnly}
                      userId={userId}
                      chatId={CIRCLE_STUDIO_CHAT_ID}
                      keyboardCustomization={CIRCLE_STUDIO_KEYBOARD}
                      onPickStudioCommand={onStudioCommand}
                    />
                  </View>
                </KeyboardAccessorySlot>
              ) : null}
            </View>

            <ChatScrollToLatestFab
              visible={showScrollToBottom}
              newCount={0}
              bottom={Math.max(110, footerTypingReserve + 16)}
              onPress={scrollToBottom}
              darkMode={darkMode}
            />
          </View>
        </KeyboardAvoidingView>
      </View>
      <StudioRestartConfirmModal
        visible={restartConfirmOpen}
        onStay={dismissStudioRestart}
        onRestart={confirmStudioRestart}
      />
      {wizardState?.step === 'pending' ? (
        <CircleStudioApplicationSheet
          visible={applicationSheetOpen}
          state={wizardState}
          darkMode={darkMode}
          onClose={() => setApplicationSheetOpen(false)}
        />
      ) : null}
      <CircleStudioMenuSheet
        visible={studioMenuOpen}
        userId={userId}
        onClose={() => setStudioMenuOpen(false)}
        onMenuCommand={(command) => {
          void submitText(command);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  safeDark: { backgroundColor: '#000000' },
  flex: { flex: 1 },
  chatKeyboardAvoid: { flex: 1, minHeight: 0 },
  chatBody: { flex: 1, minHeight: 0, flexDirection: 'column', position: 'relative' },
  header: {
    minHeight: 56,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 6,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 },
  headerMenuBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  headerLeadingBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  headerAvatarOuter: { marginHorizontal: 6 },
  headerMeta: { flex: 1, minWidth: 0 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { fontSize: 17, fontWeight: '800', color: '#0f172a', flexShrink: 1 },
  titleDark: { color: '#f8fafc' },
  headerSubtitle: { fontSize: 13, fontWeight: '600', marginTop: 1 },
  headerSubtitleDmOnline: { color: '#229ED9' },
  headerSubtitleDmOnlineDark: { color: '#38bdf8' },
  listShell: { flex: 1, minHeight: 0 },
  listShellDark: {},
  list: { flex: 1 },
  loader: { marginTop: 24 },
  emptyWrap: { padding: 24, alignItems: 'center', gap: 12 },
  error: { textAlign: 'center', fontSize: 14 },
  retryBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  retryText: { color: '#fff', fontWeight: '800' },
  msgRowOut: { alignItems: 'flex-end', paddingHorizontal: 8, marginBottom: 4 },
  msgRowIn: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    marginBottom: 8,
    gap: 6,
  },
  inAvatarSlot: { width: 32, marginBottom: 2 },
  bubbleFlat: { overflow: 'hidden' },
  accessoryBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.12)',
    zIndex: 2,
  },
  footerColumn: { zIndex: 3 },
  footerColumnFloat: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  composerInset: { paddingHorizontal: 0 },
  accessoryPanelWrap: { width: '100%' },
});
