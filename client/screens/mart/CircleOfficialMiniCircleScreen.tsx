import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft } from 'lucide-react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';

import type { ChatComposerRef } from '@/components/ChatComposer';
import { ComposerBar } from '@/components/chat/ComposerBar';
import { MessageList } from '@/components/chat/MessageList';
import { ChannelVerifiedBadge } from '@/components/circle/ChannelVerifiedBadge';
import { CircleOfficialAnnouncementCard } from '@/components/mart/CircleOfficialAnnouncementCard';
import { CircleOfficialAnnouncementEditModal } from '@/components/mart/CircleOfficialAnnouncementEditModal';
import { CircleOfficialAvatarDisk } from '@/components/mart/CircleOfficialAvatarDisk';
import { ChatSubKeyboardPanel } from '@/src/chat-kit/keyboard/ChatSubKeyboardPanel';
import { KeyboardAccessorySlot, useChatComposerPanels, useChatFooterLift, chatComposerBottomInset } from '@/lib/chatKit';
import type { ChatScreenProps } from '../ChatScreen';
import { useShellTheme } from '@/contexts/ShellThemeContext';
import { BRAND_CHAT_COMPOSER_COMPACT_DENSITY } from '@/lib/brandComposerKit';
import { chatKeyboardAvoidingBehavior } from '@/lib/chatComposerLayout';
import { ensureOfficialBroadcastApi, deleteOfficialAnnouncementApi, editOfficialAnnouncementApi } from '@/lib/circleSpacesApi';
import { prepareChatApiSession } from '@/lib/circleSession';
import { fetchDiscussionSession, postMessage, type ChatListMessage, type ServerMessage } from '@/lib/circleMessagesApi';
import { CIRCLE_OFFICIAL_USER_ID } from '@/lib/officialPublisher';
import {
  countThreadRepliesByParent,
  filterMainChatTimeline,
  threadCommentersForParent,
  threadReplyCount,
} from '@/lib/messageThread';
import type { CircleCatalogItem } from '@/lib/circleCatalogApi';
import { useChatThreadMessages } from '@/src/chats/hooks/useChatThreadMessages';
import { useChatThreadSocket } from '@/src/chats/hooks/useChatThreadSocket';
import { isServerMessage, mergeServerMessage } from '@/src/chats/utils/chatMessageMerge';
import { showCircleAlert } from '@/lib/circleAlert';

const LIST_TAIL_PADDING = 16;
const TITLE = 'Circle Official';

type Props = {
  onBack: () => void;
  catalogItem?: CircleCatalogItem | null;
  onOpenMessageThread?: ChatScreenProps['onOpenMessageThread'];
};

export default function CircleOfficialMiniCircleScreen({
  onBack,
  catalogItem,
  onOpenMessageThread,
}: Props) {
  const { theme: shellTheme, mode } = useShellTheme();
  const darkMode = mode === 'dark';
  const canvasBg = darkMode ? '#000000' : '#ffffff';
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const cardMaxW = useMemo(() => Math.min(windowWidth - 24, 520), [windowWidth]);
  const listAvatarBorder = shellTheme.listAvatarBorder;

  const [booting, setBooting] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [canPost, setCanPost] = useState(false);
  const [connected, setConnected] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [footerColumnHeight, setFooterColumnHeight] = useState(0);
  const [editingMessage, setEditingMessage] = useState<ChatListMessage | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [deleteBusyId, setDeleteBusyId] = useState<string | null>(null);

  const composerRef = useRef<ChatComposerRef>(null);
  const draftNonEmptyRef = useRef(false);
  draftNonEmptyRef.current = draft.trim().length > 0;

  const title = catalogItem?.title?.trim() || TITLE;

  const { messages, setMessages, refresh } = useChatThreadMessages({
    userId,
    chatId,
    chatMode: 'group',
    routeTarget: chatId ?? '',
    enabled: Boolean(userId && chatId),
  });

  const threadCounts = useMemo(() => countThreadRepliesByParent(messages), [messages]);
  const timelineMessages = useMemo(() => {
    return filterMainChatTimeline(messages).filter((m) => {
      const sid = typeof m.senderId === 'string' ? m.senderId.trim() : '';
      return sid === CIRCLE_OFFICIAL_USER_ID && m.kind !== 'deleted';
    });
  }, [messages]);

  const handleSocketReceive = useCallback(
    (msg: ServerMessage) => {
      if (!isServerMessage(msg)) return;
      const clean = { ...msg } as ServerMessage;
      if ('editedAt' in clean) delete (clean as { editedAt?: number }).editedAt;
      setMessages((prev) => mergeServerMessage(prev, clean));
    },
    [setMessages]
  );

  const removeMessageById = useCallback(
    (messageId: string) => {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    },
    [setMessages]
  );

  useChatThreadSocket({
    userId,
    chatId,
    chatMode: 'group',
    routeTargetUserId: null,
    localDraftNonEmptyRef: draftNonEmptyRef,
    onConnected: () => setConnected(true),
    onDisconnected: () => setConnected(false),
    onConnectError: () => setConnected(false),
    onReceiveMessage: handleSocketReceive,
    onMessageDeleted: (_id, _msg) => {
      // Official announcements are hard-purged — never show tombstones in this feed.
    },
    onMessagePurged: ({ messageId }) => removeMessageById(messageId),
    onDmReadState: () => {},
    onPeerTyping: () => {},
  });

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

  const footerTypingReserve = useMemo(() => {
    const measured = footerColumnHeight;
    const fallback = canPost ? Math.round(56 + composerBottomInset) : 12;
    return (measured > 0 ? measured : fallback) + 6;
  }, [footerColumnHeight, composerBottomInset, canPost]);

  const listPadding = useMemo(
    () => ({
      paddingTop: 12,
      paddingHorizontal: 12,
      flexGrow: 1,
      paddingBottom: LIST_TAIL_PADDING + footerTypingReserve,
    }),
    [footerTypingReserve]
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setBooting(true);
      try {
        const s = await prepareChatApiSession();
        const channel = await ensureOfficialBroadcastApi(s.userId);
        if (cancelled) return;
        setUserId(s.userId);
        setChatId(channel.chatId);
        setCanPost(s.userId.trim() === CIRCLE_OFFICIAL_USER_ID);
      } catch {
        if (!cancelled) {
          setUserId(null);
          setChatId(null);
        }
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!userId || !chatId) return;
    void refresh();
  }, [userId, chatId, refresh]);

  const openComments = useCallback(
    async (item: ChatListMessage) => {
      if (!chatId || !onOpenMessageThread || !userId) return;
      try {
        const session = await fetchDiscussionSession(userId, chatId, item.id);
        if (session.hasSession && !session.active) {
          showCircleAlert(
            'Discussion ended',
            'Discussion has ended for this announcement. Comments are no longer available.'
          );
          return;
        }
      } catch {
        // proceed — thread screen will re-check
      }
      onOpenMessageThread({
        messageId: item.id,
        rootMessage: item,
        chatId,
        seedMessages: messages,
        chatRoute: { mode: 'group', targetId: chatId },
      });
    },
    [chatId, messages, onOpenMessageThread, userId]
  );

  const sendAnnouncement = useCallback(async () => {
    const text = draft.trim();
    if (!userId || !chatId || !canPost || !text || sending) return;
    setSending(true);
    const optimisticId = `opt-${Crypto.randomUUID()}`;
    const clientUploadId = Crypto.randomUUID();
    const sentAt = Date.now();
    setDraft('');
    setMessages((prev) => [
      ...prev,
      {
        id: optimisticId,
        sentAt,
        kind: 'text',
        text,
        senderId: CIRCLE_OFFICIAL_USER_ID,
        clientUploadId,
        uploadStatus: 'uploading',
      } as ChatListMessage,
    ]);
    try {
      const msg = await postMessage(userId, chatId, {
        type: 'text',
        text,
        clientUploadId,
      });
      setMessages((prev) =>
        prev
          .filter((m) => m.id !== optimisticId)
          .concat(msg as ChatListMessage)
      );
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setDraft(text);
      console.warn('[circle-official send]', e);
    } finally {
      setSending(false);
    }
  }, [userId, chatId, canPost, draft, sending, setMessages]);

  const beginEdit = useCallback((item: ChatListMessage) => {
    setEditingMessage(item);
    setEditDraft((item.text || '').trim());
  }, []);

  const cancelEdit = useCallback(() => {
    if (editBusy) return;
    setEditingMessage(null);
    setEditDraft('');
  }, [editBusy]);

  const saveEdit = useCallback(async () => {
    const text = editDraft.trim();
    if (!userId || !editingMessage || !text || editBusy) return;
    setEditBusy(true);
    try {
      const updated = await editOfficialAnnouncementApi(userId, editingMessage.id, text);
      const clean = { ...updated } as ServerMessage;
      if ('editedAt' in clean) delete (clean as { editedAt?: number }).editedAt;
      setMessages((prev) => mergeServerMessage(prev, clean as ChatListMessage));
      setEditingMessage(null);
      setEditDraft('');
    } catch (e) {
      showCircleAlert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setEditBusy(false);
    }
  }, [userId, editingMessage, editDraft, editBusy, setMessages]);

  const confirmDelete = useCallback(
    (item: ChatListMessage) => {
      if (!userId || deleteBusyId) return;
      showCircleAlert(
        'Delete announcement?',
        'This post will be removed for everyone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                setDeleteBusyId(item.id);
                try {
                  await deleteOfficialAnnouncementApi(userId, item.id);
                  removeMessageById(item.id);
                } catch (e) {
                  showCircleAlert('Could not delete', e instanceof Error ? e.message : String(e));
                } finally {
                  setDeleteBusyId(null);
                }
              })();
            },
          },
        ]
      );
    },
    [userId, deleteBusyId, removeMessageById]
  );

  const renderItem = useCallback(
    ({ item }: { item: ChatListMessage }) => (
      <CircleOfficialAnnouncementCard
        message={item}
        darkMode={darkMode}
        userId={userId}
        canModerate={canPost}
        commentCount={threadReplyCount(threadCounts, item.id)}
        commenters={threadCommentersForParent(messages, item.id, 3)}
        onOpenComments={() => void openComments(item)}
        onEdit={() => beginEdit(item)}
        onDelete={() => confirmDelete(item)}
        maxWidth={cardMaxW}
      />
    ),
    [darkMode, userId, canPost, threadCounts, messages, openComments, cardMaxW, beginEdit, confirmDelete]
  );

  const chatContextReady = Boolean(userId && chatId);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const { setStatusBarBackgroundColor, setStatusBarTranslucent } = require('expo-status-bar');
    setStatusBarTranslucent(false);
    setStatusBarBackgroundColor(canvasBg, true);
  }, [canvasBg]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: canvasBg }]} edges={['top']}>
      <StatusBar style={darkMode ? 'light' : 'dark'} backgroundColor={canvasBg} translucent={false} />
      <View style={styles.flex}>
        <View style={[styles.header, { backgroundColor: canvasBg, borderBottomColor: shellTheme.border }]}>
          <Pressable onPress={onBack} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
            <ChevronLeft size={26} color={darkMode ? '#cbd5e1' : '#546274'} strokeWidth={2.2} />
          </Pressable>
          <CircleOfficialAvatarDisk size={40} borderColor={listAvatarBorder} darkMode={darkMode} />
          <View style={styles.headerMeta}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: shellTheme.text }]} numberOfLines={1}>
                {title}
              </Text>
              <ChannelVerifiedBadge size={18} variant="company" />
            </View>
            <Text style={[styles.subtitle, { color: shellTheme.textMuted }]} numberOfLines={1}>
              {connected ? 'Powered by ACO Network' : 'Connecting…'}
            </Text>
          </View>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={chatKeyboardAvoidingBehavior()}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
          <View style={[styles.chatBody, { backgroundColor: canvasBg }]}>
            <View style={styles.listShell}>
              {booting ? (
                <ActivityIndicator color={shellTheme.accent} style={{ marginTop: 40 }} />
              ) : (
                <MessageList
                  data={timelineMessages}
                  keyExtractor={(item) => item.id}
                  renderItem={renderItem}
                  contentContainerStyle={listPadding}
                  estimatedItemSize={320}
                  ListEmptyComponent={
                    <View
                      style={[
                        styles.emptyCard,
                        {
                          backgroundColor: darkMode ? '#111111' : '#ffffff',
                          borderColor: shellTheme.border,
                        },
                      ]}
                    >
                      <Text style={[styles.emptyTitle, { color: shellTheme.text }]}>Welcome to Circle Official</Text>
                      <Text style={[styles.emptyBody, { color: shellTheme.textMuted }]}>
                        Updates and announcements from the Circle team will appear here. Powered by ACO Network.
                      </Text>
                    </View>
                  }
                />
              )}
            </View>

            {canPost ? (
              <View
                pointerEvents="box-none"
                style={[styles.footerColumn, footerLiftStyle]}
                onLayout={(e) => setFooterColumnHeight(e.nativeEvent.layout.height)}
              >
                <View style={[styles.composerInset, { backgroundColor: canvasBg }]} pointerEvents="box-none">
                  <ComposerBar
                    ref={composerRef}
                    value={draft}
                    onChangeText={setDraft}
                    onSend={() => void sendAnnouncement()}
                    connected={connected && chatContextReady && !sending}
                    darkMode={darkMode}
                    floatingFooter
                    compactDensity={BRAND_CHAT_COMPOSER_COMPACT_DENSITY}
                    inputPlaceholder="Post an announcement"
                    accessoryOpen={accessoryOpen}
                    onOpenSubKeyboard={() => openSubKeyboard('emoji')}
                    onOpenSmileyPanel={openSmileyPanel}
                    onOpenMediaPicker={() => {
                      if (!connected || !chatContextReady) return;
                      openSubKeyboard('media');
                    }}
                    onCollapseAccessory={collapseComposerAccessory}
                    onInputFocus={onComposerInputFocus}
                    voiceCaptureEnabled={false}
                  />
                </View>
                {showAccessoryPanel ? (
                  <KeyboardAccessorySlot
                    visible={!accessoryClosing}
                    onExitComplete={completeAccessoryClose}
                    onLayout={onAccessoryLayout}
                  >
                    <View style={[styles.accessoryPanelWrap, { backgroundColor: canvasBg }]}>
                      <ChatSubKeyboardPanel
                        darkMode={darkMode}
                        connected={connected && chatContextReady}
                        view={composerAccessory.view}
                        onViewChange={onAccessoryViewChange}
                        onClose={onAccessoryCloseOnly}
                        onPickChar={(ch) => setDraft((d) => d + ch)}
                        onPickImage={() => {}}
                        onPickVideo={() => {}}
                        userId={userId}
                        chatId={chatId}
                      />
                    </View>
                  </KeyboardAccessorySlot>
                ) : null}
              </View>
            ) : null}

            {!canPost && !booting ? (
              <View
                style={[
                  styles.readOnlyBar,
                  { backgroundColor: darkMode ? '#111111' : '#f4f4f5', borderTopColor: shellTheme.border },
                ]}
              >
                <Text style={[styles.readOnlyText, { color: shellTheme.textMuted }]}>
                  Read-only · announcements from Circle Official only
                </Text>
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </View>
      <CircleOfficialAnnouncementEditModal
        visible={Boolean(editingMessage)}
        draft={editDraft}
        busy={editBusy}
        onChangeDraft={setEditDraft}
        onCancel={cancelEdit}
        onSave={() => void saveEdit()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { fontSize: 17, fontWeight: '900', flexShrink: 1 },
  subtitle: { fontSize: 12, fontWeight: '700' },
  chatBody: { flex: 1, minHeight: 0, flexDirection: 'column', position: 'relative' },
  listShell: { flex: 1, minHeight: 0 },
  footerColumn: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  composerInset: {
    paddingHorizontal: 8,
    paddingTop: 4,
  },
  accessoryPanelWrap: {
    overflow: 'hidden',
  },
  emptyCard: {
    marginTop: 24,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '900',
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '500',
  },
  readOnlyBar: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  readOnlyText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
});
