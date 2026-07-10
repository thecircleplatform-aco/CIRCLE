import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, Languages, Menu, Search } from 'lucide-react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ChatComposerRef } from '@/components/ChatComposer';
import { ComposerBar } from '../../components/chat/ComposerBar';
import { ChatScrollToLatestFab } from '../../components/chat/ChatScrollToLatestFab';
import { MessageBubbleFooterBar } from '../../components/chat/MessageBubbleFooterBar';
import { MessageList } from '../../components/chat/MessageList';
import { TextBubble } from '../../components/chat/TextBubble';
import { TiledChatPattern } from '../../components/TiledChatPattern';
import { SavedMessageSourceHeader } from '../../components/mart/SavedMessageSourceHeader';
import { MiniCircleRowAvatar } from '../../components/mart/MiniCircleRowAvatar';
import {
  CHAT_DOODLE_DARK_ASSET,
  CHAT_TILE_BASE_COLOR,
  CHAT_TILE_DARK_BASE_COLOR,
  CHAT_WALLPAPER_GRADIENT,
  CHAT_WALLPAPER_GRADIENT_DARK,
} from '../../assets/screen-backgrounds/loadTileInner';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { ChatMode } from '../../lib/chatRoute';
import { doodleOpacityFromStrength, useChatAppearancePrefs } from '../../lib/chatAppearancePrefs';
import { chatBubbleFromTheme, formatBubbleTime } from '../../lib/chatBubbleTheme';
import { BRAND_CHAT_COMPOSER_COMPACT_DENSITY } from '../../lib/brandComposerKit';
import { chatKeyboardAvoidingBehavior } from '../../lib/chatComposerLayout';
import { useChatFooterLift, chatComposerBottomInset } from '../../lib/chatKit';
import {
  ensureSaveMessagesInstalledWithRetry,
  fetchSavedMessagesApi,
  postSavedMessageNoteApi,
  type SavedFeedItem,
  type SavedMessageRefItem,
} from '../../lib/circleCatalogApi';
import { sourceModeToChatMode } from '../../lib/circleCatalogHelpers';
import { apiUserFacingErrorMessage } from '../../lib/apiUserFacingError';
import { prepareChatApiSession, withChatApiAuthRetry } from '../../lib/circleSession';
import { ChatBubbleWithTail } from '@/src/chat-kit/bubbles/ChatBubbleWithTail';
import { CHAT_BUBBLE_WEB_FLAT } from '../../lib/chatBubbleWebFlat';
import { ChannelVerifiedBadge } from '../../components/circle/ChannelVerifiedBadge';
import { SAVE_MESSAGES_DISPLAY_TITLE } from '../../lib/miniCircleRoutes';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { ChatMessageSearchBar } from '@/src/chats/components/ChatMessageSearchBar';
import { useChatComposerPanels } from '@/src/chat-kit/keyboard/useChatComposerPanels';
import { ChatSubKeyboardPanel } from '@/src/chat-kit/keyboard/ChatSubKeyboardPanel';
import { KeyboardAccessorySlot } from '@/src/chat-kit/keyboard/KeyboardAccessorySlot';

const LIST_TAIL_PADDING = 16;
const SAVED_MESSAGES_CHAT_ID = 'saved-messages';

export type OpenChatAtMessagePayload = {
  chatRoute: { mode: ChatMode; targetId: string };
  messageId: string;
  chatId?: string;
};

type Props = {
  onBack: () => void;
  onOpenChatAtMessage?: (payload: OpenChatAtMessagePayload) => void;
};

function feedTimestamp(item: SavedFeedItem): number {
  return item.kind === 'ref' ? item.savedAt : item.createdAt;
}

function feedSearchText(item: SavedFeedItem): string {
  if (item.kind === 'note') return item.body;
  return `${item.sourceChatTitle} ${item.senderLabel} ${item.snippet}`;
}

function formatSavedSourceTime(ts: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function SaveMessageCircleScreen({ onBack, onOpenChatAtMessage }: Props) {
  const { theme: shellTheme, mode } = useShellTheme();
  const darkMode = mode === 'dark';
  const nativeCompactHeader = Platform.OS !== 'web';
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
  const [items, setItems] = useState<SavedFeedItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState('');
  const [autoTranslateEnabled, setAutoTranslateEnabled] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [footerColumnHeight, setFooterColumnHeight] = useState(0);

  const listRef = useRef<{ scrollToEnd: (opts?: { animated?: boolean }) => void } | null>(null);
  const messageSearchInputRef = useRef<TextInput | null>(null);
  const composerRef = useRef<ChatComposerRef>(null);
  const nearBottomRef = useRef(true);
  const chatListTailAnchoredRef = useRef(false);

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

  const connected = Boolean(userId) && !sending;
  const chatContextReady = Boolean(userId);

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
      paddingBottom: LIST_TAIL_PADDING + footerTypingReserve,
    }),
    [footerTypingReserve]
  );

  const messageSearchNormalized = useMemo(
    () => messageSearchQuery.trim().toLowerCase(),
    [messageSearchQuery]
  );

  const displayItems = useMemo(() => {
    if (!messageSearchNormalized) return items;
    return items.filter((item) => feedSearchText(item).toLowerCase().includes(messageSearchNormalized));
  }, [items, messageSearchNormalized]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await prepareChatApiSession();
      setUserId(s.userId);
      await ensureSaveMessagesInstalledWithRetry(s.userId);
      const saved = await withChatApiAuthRetry(() => fetchSavedMessagesApi(s.userId));
      setItems(saved);
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      setError(apiUserFacingErrorMessage(raw) ?? raw);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pinListTailToEnd = useCallback((animated: boolean) => {
    listRef.current?.scrollToEnd({ animated });
  }, []);

  useEffect(() => {
    if (!loading && displayItems.length > 0) {
      chatListTailAnchoredRef.current = true;
      nearBottomRef.current = true;
      requestAnimationFrame(() => pinListTailToEnd(false));
    }
  }, [loading, displayItems.length, pinListTailToEnd]);

  const postNote = useCallback(
    async (text: string) => {
      const body = text.trim();
      if (!body || !userId || sending) return;
      setSending(true);
      try {
        const note = await withChatApiAuthRetry(() => postSavedMessageNoteApi(userId, body));
        setItems((prev) => [...prev, note]);
        setDraft('');
        if (nearBottomRef.current) {
          requestAnimationFrame(() => pinListTailToEnd(true));
        } else {
          setShowScrollToBottom(true);
        }
      } catch (e) {
        const raw = e instanceof Error ? e.message : String(e);
        setError(apiUserFacingErrorMessage(raw) ?? raw);
      } finally {
        setSending(false);
      }
    },
    [userId, sending, pinListTailToEnd]
  );

  const send = useCallback(() => {
    void postNote(draft);
  }, [draft, postNote]);

  const voice = useVoiceRecorder({
    connected,
    onSendRequested: () => {
      void postNote('🎤 Voice message');
    },
  });

  const appendDraftChar = useCallback((ch: string) => {
    setDraft((d) => `${d}${ch}`);
  }, []);

  const handleComposerInputFocus = useCallback(() => {
    onComposerInputFocus();
  }, [onComposerInputFocus]);

  const openRef = useCallback(
    (item: SavedMessageRefItem) => {
      if (!onOpenChatAtMessage) return;
      onOpenChatAtMessage({
        messageId: item.sourceMessageId,
        chatId: item.sourceChatId,
        chatRoute: {
          mode: sourceModeToChatMode(item.sourceMode),
          targetId: item.sourceTargetId,
        },
      });
    },
    [onOpenChatAtMessage]
  );

  const onListScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!chatListTailAnchoredRef.current) return;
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
    chatListTailAnchoredRef.current = true;
    nearBottomRef.current = true;
    setShowScrollToBottom(false);
    pinListTailToEnd(Platform.OS === 'ios' || Platform.OS === 'web');
  }, [pinListTailToEnd]);

  const onListContentSizeChange = useCallback(() => {
    if (!nearBottomRef.current) return;
    pinListTailToEnd(false);
  }, [pinListTailToEnd]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (accessoryOpen) {
        onAccessoryCloseOnly();
        return true;
      }
      if (messageSearchOpen) {
        setMessageSearchOpen(false);
        setMessageSearchQuery('');
        return true;
      }
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [accessoryOpen, messageSearchOpen, onAccessoryCloseOnly, onBack]);

  const attachOrAccessoryOpen = accessoryOpen;

  const renderItem = useCallback(
    ({ item }: { item: SavedFeedItem }) => {
      const timeLabel = formatBubbleTime(new Date(feedTimestamp(item)));
      const footer = (
        <MessageBubbleFooterBar
          time={timeLabel}
          isOutgoing
          darkMode={darkMode}
          metaIncomingColor={bubbleTokens.metaIncoming}
          metaOutgoingColor={bubbleTokens.metaOutgoing}
          isSaved={item.kind === 'ref'}
        />
      );

      if (item.kind === 'note') {
        return (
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
                text={item.body}
                time={timeLabel}
                isOutgoing
                showInlineMeta={false}
                darkMode={darkMode}
                metaIncomingColor={bubbleTokens.metaIncoming}
                metaOutgoingColor={bubbleTokens.metaOutgoing}
                textStyle={{ color: bubbleTokens.textOutgoing }}
              />
              {footer}
            </ChatBubbleWithTail>
          </View>
        );
      }

      return (
        <Pressable
          onPress={() => openRef(item)}
          style={styles.msgRowOut}
          accessibilityRole="button"
          accessibilityLabel={`Open saved message from ${item.sourceChatTitle}`}
        >
          <ChatBubbleWithTail
            side="outgoing"
            backgroundColor={bubbleTokens.outgoingBg}
            borderColor={bubbleTokens.outgoingBorder}
            maxWidth={bubbleMaxW}
            showTail
            style={[styles.bubbleFlat, CHAT_BUBBLE_WEB_FLAT]}
          >
            <SavedMessageSourceHeader
              chatTitle={item.sourceChatTitle}
              senderLabel={item.senderLabel}
              sentAtLabel={formatSavedSourceTime(item.savedAt)}
              accentColor={shellTheme.accent}
              textColor={bubbleTokens.textOutgoing}
              mutedColor={bubbleTokens.metaOutgoing}
              barColor={shellTheme.accent}
            />
            <Text style={[styles.snippet, { color: bubbleTokens.textOutgoing }]}>{item.snippet}</Text>
            {footer}
          </ChatBubbleWithTail>
        </Pressable>
      );
    },
    [bubbleMaxW, bubbleTokens, darkMode, openRef, shellTheme.accent]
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
                <MiniCircleRowAvatar kind="save_messages" size={40} borderColor={listAvatarBorder} />
              </View>
              <Pressable
                style={({ pressed }) => [styles.headerMeta, pressed && styles.headerMetaPressed]}
                accessibilityRole="button"
                accessibilityLabel={SAVE_MESSAGES_DISPLAY_TITLE}
              >
                <View style={styles.headerTitleRow}>
                  <Text
                    style={[styles.title, darkMode && styles.titleDark, styles.headerTitleText]}
                    numberOfLines={1}
                  >
                    {SAVE_MESSAGES_DISPLAY_TITLE}
                  </Text>
                  <ChannelVerifiedBadge size={20} variant="company" />
                </View>
                <View style={styles.dmHeaderSubtitleRow}>
                  <Text
                    style={[
                      styles.headerSubtitle,
                      darkMode && styles.headerSubtitleDark,
                      styles.dmHeaderSubtitleText,
                      darkMode ? styles.headerSubtitleDmOnlineDark : styles.headerSubtitleDmOnline,
                    ]}
                    numberOfLines={1}
                  >
                    Your personal space
                  </Text>
                </View>
              </Pressable>
            </View>
            <View style={styles.headerActions}>
              {!nativeCompactHeader ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.headerIconBtn,
                    autoTranslateEnabled && (darkMode ? styles.headerTranslateOnDark : styles.headerTranslateOn),
                    pressed && { opacity: 0.65 },
                  ]}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Chat translation"
                  onPress={() => setAutoTranslateEnabled((v) => !v)}
                >
                  <Languages
                    size={20}
                    color={
                      autoTranslateEnabled
                        ? darkMode
                          ? '#22d3ee'
                          : '#0284c7'
                        : darkMode
                          ? '#cbd5e1'
                          : '#7a8697'
                    }
                    strokeWidth={2.2}
                  />
                </Pressable>
              ) : null}
              {!nativeCompactHeader ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.headerIconBtn,
                    messageSearchOpen && (darkMode ? styles.headerSearchIconActiveDark : styles.headerSearchIconActive),
                    pressed && { opacity: 0.65 },
                  ]}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={messageSearchOpen ? 'Close message search' : 'Search messages in this chat'}
                  onPress={() => {
                    setMessageSearchOpen((prev) => {
                      const next = !prev;
                      if (!next) {
                        setMessageSearchQuery('');
                        Keyboard.dismiss();
                      } else {
                        setTimeout(() => messageSearchInputRef.current?.focus(), 60);
                      }
                      return next;
                    });
                  }}
                >
                  <Search
                    size={20}
                    color={
                      messageSearchOpen
                        ? darkMode
                          ? '#22d3ee'
                          : '#0284c7'
                        : darkMode
                          ? '#cbd5e1'
                          : '#7a8697'
                    }
                    strokeWidth={2.2}
                  />
                </Pressable>
              ) : null}
              {nativeCompactHeader ? (
                <Pressable
                  style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.65 }]}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Chat options"
                  onPress={() => {}}
                >
                  <Menu size={20} color={darkMode ? '#cbd5e1' : '#7a8697'} strokeWidth={2.2} />
                </Pressable>
              ) : null}
            </View>
          </View>
          {messageSearchOpen ? (
            <ChatMessageSearchBar
              darkMode={darkMode}
              inputRef={messageSearchInputRef}
              query={messageSearchQuery}
              onChangeQuery={setMessageSearchQuery}
              matchIndex={0}
              matchingCount={displayItems.length}
              hasNormalizedQuery={!!messageSearchNormalized}
              onPrevMatch={() => {}}
              onNextMatch={() => {}}
              onClose={() => {
                setMessageSearchOpen(false);
                setMessageSearchQuery('');
              }}
            />
          ) : null}
        </View>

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
              ) : error && items.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Text style={[styles.error, { color: '#e53935' }]}>{error}</Text>
                  <Pressable onPress={() => void load()} style={[styles.retryBtn, { backgroundColor: shellTheme.accent }]}>
                    <Text style={styles.retryText}>Try again</Text>
                  </Pressable>
                </View>
              ) : (
                <MessageList
                  ref={listRef}
                  data={displayItems}
                  keyExtractor={(item) => item.id}
                  renderItem={renderItem}
                  style={styles.list}
                  contentContainerStyle={listPadding}
                  onScroll={onListScroll}
                  onContentSizeChange={onListContentSizeChange}
                  keyboardDismissMode={
                    attachOrAccessoryOpen ? 'none' : Platform.OS === 'ios' ? 'interactive' : 'on-drag'
                  }
                  ListEmptyComponent={
                    <Text style={[styles.empty, { color: shellTheme.textMuted }]}>
                      {messageSearchNormalized
                        ? 'No saved messages match your search.'
                        : 'Save messages from any chat, or type a note below.'}
                    </Text>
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
                  inputPlaceholder={Platform.OS === 'web' ? undefined : 'Message'}
                  accessoryOpen={accessoryOpen}
                  onOpenSubKeyboard={() => openSubKeyboard('emoji')}
                  onOpenSmileyPanel={openSmileyPanel}
                  onOpenMediaPicker={() => {
                    if (!connected || !chatContextReady) return;
                    openSubKeyboard('media');
                  }}
                  onCollapseAccessory={collapseComposerAccessory}
                  onInputFocus={handleComposerInputFocus}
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
                      onPickChar={appendDraftChar}
                      onPickImage={(_uri, _w, _h) => {
                        void postNote('[Photo]');
                      }}
                      onPickVideo={() => {
                        void postNote('[Video]');
                      }}
                      onAfterMediaPick={onAccessoryCloseOnly}
                      onSendFaceSticker={() => {
                        void postNote('[Sticker]');
                      }}
                      userId={userId}
                      chatId={SAVED_MESSAGES_CHAT_ID}
                      onSendEmojiSticker={(emoji) => {
                        void postNote(emoji);
                      }}
                      onSendCustomSticker={() => {
                        void postNote('[Sticker]');
                      }}
                      onSendFavouriteSticker={() => {
                        void postNote('[Sticker]');
                      }}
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
    borderBottomWidth: 0,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  headerLeadingBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  headerAvatarOuter: {
    position: 'relative',
    marginHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarWrapDark: { backgroundColor: '#1a1a1a' },
  headerMeta: {
    flex: 1,
    minWidth: 0,
    borderRadius: 7,
    paddingVertical: 2,
    alignItems: 'flex-start',
  },
  headerMetaPressed: { opacity: 0.7 },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minWidth: 0,
    flexShrink: 1,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  headerTitleText: {
    flexShrink: 1,
    minWidth: 0,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 4,
    flexShrink: 0,
  },
  headerIconBtn: {
    padding: Platform.OS === 'web' ? 9 : 7,
    borderRadius: 20,
    marginHorizontal: 0,
  },
  headerTranslateOn: { backgroundColor: 'rgba(14, 165, 233, 0.14)' },
  headerTranslateOnDark: { backgroundColor: 'rgba(34, 211, 238, 0.12)' },
  headerSearchIconActive: { backgroundColor: 'rgba(148, 163, 184, 0.2)' },
  headerSearchIconActiveDark: { backgroundColor: 'rgba(51, 65, 85, 0.55)' },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.4,
  },
  titleDark: { color: '#f8fafc' },
  headerSubtitle: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '500',
    color: '#7b8796',
    letterSpacing: 0.1,
  },
  headerSubtitleDark: { color: '#94a3b8' },
  dmHeaderSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    marginTop: -2,
    gap: 6,
    minWidth: 0,
  },
  dmHeaderSubtitleText: {
    flexShrink: 1,
    flexGrow: 1,
    minWidth: 0,
    textAlign: 'left',
    alignSelf: 'stretch',
  },
  headerSubtitleDmOnline: { color: '#15803d', fontWeight: '700' },
  headerSubtitleDmOnlineDark: { color: '#86efac', fontWeight: '700' },
  listShell: {
    flex: 1,
    position: 'relative',
    backgroundColor: 'transparent',
    zIndex: 1,
  },
  listShellDark: { backgroundColor: 'transparent' },
  list: { flex: 1, backgroundColor: 'transparent' },
  accessoryBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.06)',
  },
  accessoryPanelWrap: {
    width: '100%',
    backgroundColor: 'transparent',
    marginTop: 3,
  },
  footerColumn: {
    width: '100%',
    zIndex: 8,
    paddingTop: 0,
    borderTopWidth: 0,
    backgroundColor: 'transparent',
  },
  footerColumnFloat: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  composerInset: {
    width: '100%',
    paddingHorizontal: Platform.OS === 'web' ? 8 : 6,
    paddingBottom: 0,
  },
  msgRowOut: {
    alignSelf: 'flex-end',
    maxWidth: '100%',
    marginBottom: 6,
  },
  bubbleFlat: { overflow: 'hidden' },
  snippet: {
    fontSize: 15,
    lineHeight: 21,
    paddingHorizontal: 2,
  },
  loader: { marginTop: 32 },
  empty: {
    textAlign: 'center',
    marginTop: 48,
    paddingHorizontal: 28,
    lineHeight: 20,
    fontSize: 14,
  },
  emptyWrap: { marginTop: 32, paddingHorizontal: 24, alignItems: 'center', gap: 16 },
  error: { textAlign: 'center', lineHeight: 20 },
  retryBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  retryText: { color: '#fff', fontWeight: '700' },
});
