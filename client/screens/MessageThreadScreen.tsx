import { ArrowLeft, ChevronDown } from 'lucide-react-native';
import { Asset } from 'expo-asset';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image as RNImage,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';

import type { FlashList } from '@shopify/flash-list';
import { MessageList } from '../components/chat/MessageList';
import { TiledChatPattern } from '../components/TiledChatPattern';
import { premiumEnter, premiumExit } from '../lib/premium/motionPresets';
import { ChatAttachSheet } from '../components/chat/ChatAttachSheet';
import { ComposerBar } from '../components/chat/ComposerBar';
import { ChatScrollToLatestFab } from '../components/chat/ChatScrollToLatestFab';
import type { ChatComposerRef } from '../components/ChatComposer';
import {
  ChatComposerAccessoryPanel,
  type AccessoryTabId,
  type FavouriteStickerTile,
} from '../components/ChatComposerAccessoryPanel';
import { ChatMediaAttachModal } from '../components/chats/ChatMediaAttachModal';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { chatKeyboardAvoidingBehavior, useChatFooterLift } from '../lib/chatComposerLayout';
import type { ChatMode } from '../lib/chatRoute';
import {
  CHAT_TILE_BASE_COLOR,
  CHAT_WALLPAPER_GRADIENT,
} from '../assets/screen-backgrounds/loadTileInner';
import { doodleOpacityFromStrength, useChatAppearancePrefs } from '../lib/chatAppearancePrefs';
import { buildChatBubbleSkin, chatBubbleFlatExtras } from '../lib/chatBubbleChrome';
import { CHAT_BUBBLE_WEB_FLAT } from '../lib/chatBubbleWebFlat';
import { chatBubbleFromTheme } from '../lib/chatBubbleTheme';
import {
  coerceDeletedTombstone,
  closeDiscussionSessionApi,
  fetchDiscussionSession,
  fetchMessageThreadReplies,
  fetchMessages,
  messageUsesStickerImageLayout,
  postEddieCoach,
  postMessage,
  type ChatListMessage,
  type DiscussionSessionInfo,
  type ServerMessage,
} from '../lib/circleMessagesApi';
import { formatDiscussionTimeLeft } from '../lib/discussionTime';
import { getFaceStickerById, normalizeFaceStickerKey, type FaceStickerId } from '../lib/faceStickers';
import { compressAndUploadPickedImage, uploadBundledGifFromModule } from '../lib/imageSend';
import { loadCustomStickerPacks, type CustomStickerPack } from '../lib/customStickerPacksStorage';
import type { PickedVideo } from '../lib/videoSend';
import { uploadPickedVideo } from '../lib/videoSend';
import { sanitizePublicMediaUrl } from '../lib/sanitizeMediaUrl';
import {
  fetchCircleContext,
  fetchUserGroupContextApi,
  joinCircleApi,
  openDmApi,
} from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';
import { nativeAndroidGpuSafe } from '../lib/webVisualSafe';
import { getShellTheme } from '../lib/shellTheme';
import { MessageInlineReply } from '../components/quickReply/MessageInlineReply';
import { SwipeableMessageBubble } from '../components/quickReply/SwipeableMessageBubble';
import { GhostAgentChatCard } from '../components/chat/GhostAgentChatCard';
import { deletedMessageTombstoneText } from '../lib/ghostModerationUi';
import { notifyAccountTrustRefresh } from '../lib/accountTrustEvents';
import {
  ghostGuidePlainLine,
  messageHasGhostGuideMarker,
  parseGhostGuidePayload,
} from '../lib/agentMessagePayload';
import { fallbackGhostGuide } from '../lib/ghostModerationUi';
import { chatAuthorColorForMessage } from '../lib/chatAuthorColor';
import { messageThreadAuthor, messageThreadPreview } from '../lib/messageThread';
import {
  buildReplyTargetFromMessage,
  chatMessageAuthorLabel,
  replySnapshotFromTarget,
} from '../lib/replyPreviewFromMessage';
import type { ReplyTarget } from '../lib/replyTypes';

const EDDIE_AGENT_ID = 'eddie-agent';
const GHOST_AGENT_ID = 'ghost-agent';
const ACCESSORY_LIST_PAD = 352;
const ATTACH_SHEET_LIST_PAD = 72;
const LIST_TAIL_PADDING = 16;
const FLOATING_COMPOSER_SPACE = 72;
const EDDIE_POLL_MS = [900, 2200];
/** Hysteresis avoids flicker when the header strip toggles (no layout shift). */
const PARENT_ANCHOR_SHOW_AT = 80;
const PARENT_ANCHOR_HIDE_AT = 36;
const THREAD_HEADER_ROW_H = 52;

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function mergeThreadMessage(
  prev: ChatListMessage[],
  server: ServerMessage,
  optimisticId: string
): ChatListMessage[] {
  const norm = (server.kind === 'deleted' ? coerceDeletedTombstone(server) : server) as ChatListMessage;
  const cid = norm.clientUploadId;
  const next = prev.filter(
    (m) =>
      m.id !== optimisticId &&
      !(cid && 'clientUploadId' in m && m.clientUploadId === cid)
  );
  if (next.some((m) => m.id === norm.id)) return next;
  return [...next, norm];
}

function rowBody(msg: ChatListMessage): string {
  if (msg.kind === 'deleted') return msg.text?.trim() || 'Message deleted';
  if (msg.kind === 'text' || msg.kind == null) {
    const ghostLine = ghostGuidePlainLine(msg.text || '');
    if (ghostLine) return ghostLine;
    return (msg.text || '').trim() || '…';
  }
  if (msg.kind === 'image' || msg.kind === 'image_pending') return 'Photo';
  if (msg.kind === 'video' || msg.kind === 'video_pending') return 'Video';
  if (msg.kind === 'voice' || msg.kind === 'voice_pending') return 'Voice message';
  if (msg.kind === 'poll') return msg.poll?.question || 'Poll';
  return 'Message';
}

function isAgentMessage(msg: ChatListMessage | null): 'eddie' | 'ghost' | null {
  if (!msg || msg.kind !== 'text' && msg.kind != null) return null;
  const sid = 'senderId' in msg ? msg.senderId : undefined;
  if (sid === EDDIE_AGENT_ID) return 'eddie';
  if (sid === GHOST_AGENT_ID) return 'ghost';
  return null;
}

export type MessageThreadScreenProps = {
  mode: ChatMode;
  targetId: string;
  messageId: string;
  chatId?: string | null;
  rootMessage?: ChatListMessage | null;
  seedMessages?: ChatListMessage[];
  darkMode?: boolean;
  onBack: () => void;
  onMessagePosted?: (msg: ServerMessage) => void;
};

export default function MessageThreadScreen({
  mode,
  targetId,
  messageId,
  chatId: chatIdProp,
  rootMessage: rootMessageProp,
  seedMessages = [],
  darkMode = false,
  onBack,
  onMessagePosted,
}: MessageThreadScreenProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { theme } = useShellTheme();
  const { lang } = useAppUiLocale();
  const shell = useMemo(() => getShellTheme(darkMode ? 'dark' : 'light'), [darkMode]);
  const bubbleTokens = useMemo(() => chatBubbleFromTheme(shell), [shell]);
  const { prefs: chatAppearance } = useChatAppearancePrefs();
  const chatBubbleRadius = chatAppearance.bubbleRadius;
  /** Match main chat wallpaper strength — thread was hardcoded far too strong (0.35–0.5). */
  const threadDoodleOpacity = useMemo(
    () => doodleOpacityFromStrength(chatAppearance.wallpaperStrength),
    [chatAppearance.wallpaperStrength]
  );
  const bubbleSkinIncomingArr = useMemo(
    () => buildChatBubbleSkin('incoming', bubbleTokens, chatBubbleRadius),
    [bubbleTokens, chatBubbleRadius]
  );
  const bubbleSkinOutgoingArr = useMemo(
    () => buildChatBubbleSkin('outgoing', bubbleTokens, chatBubbleRadius),
    [bubbleTokens, chatBubbleRadius]
  );
  const bubbleMaxW = useMemo(() => Math.min(Math.floor(windowWidth * 0.82), 420), [windowWidth]);
  const footerLiftStyle = useChatFooterLift(insets.bottom);
  const composerBottomInset = useMemo(
    () =>
      typeof footerLiftStyle.paddingBottom === 'number'
        ? footerLiftStyle.paddingBottom
        : Math.max(insets.bottom, 6) + 8,
    [footerLiftStyle.paddingBottom, insets.bottom]
  );
  const listRef = useRef<FlashList<ChatListMessage>>(null);
  const itemsRef = useRef<ChatListMessage[]>([]);
  const nearBottomRef = useRef(true);
  const androidTailPinRafRef = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);

  const pinThreadTailToEnd = useCallback((animated = false) => {
    if (nativeAndroidGpuSafe()) {
      if (androidTailPinRafRef.current != null) return;
      androidTailPinRafRef.current = requestAnimationFrame(() => {
        androidTailPinRafRef.current = null;
        listRef.current?.scrollToEnd({ animated: false });
      });
      return;
    }
    listRef.current?.scrollToEnd({ animated });
  }, []);
  const [showParentAnchor, setShowParentAnchor] = useState(false);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const [newMessagesBelowCount, setNewMessagesBelowCount] = useState(0);
  const [footerColumnHeight, setFooterColumnHeight] = useState(0);

  const [userId, setUserId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(chatIdProp ?? null);
  const [rootMessage, setRootMessage] = useState<ChatListMessage | null>(rootMessageProp ?? null);
  const [items, setItems] = useState<ChatListMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [composerAccessory, setComposerAccessory] = useState<null | { tab: AccessoryTabId }>(null);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [mediaAttachOpen, setMediaAttachOpen] = useState(false);
  const [customStickerPacks, setCustomStickerPacks] = useState<CustomStickerPack[]>([]);
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const composerRef = useRef<ChatComposerRef>(null);
  const sendLockRef = useRef(false);
  const eddiePollTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [discussionSession, setDiscussionSession] = useState<DiscussionSessionInfo | null>(null);
  const rootId = messageId;
  const parentAgent = isAgentMessage(rootMessage);
  const accessoryOpen = composerAccessory != null;
  const attachOrAccessoryOpen = accessoryOpen || attachSheetOpen;
  const connected = Boolean(userId && chatId);

  useEffect(() => {
    setChatId(chatIdProp ?? null);
  }, [chatIdProp]);

  useEffect(() => {
    if (rootMessageProp) setRootMessage(rootMessageProp);
  }, [rootMessageProp]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setBootError(null);
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setUserId(s.userId);
        let resolvedChatId = chatIdProp ?? null;
        if (!resolvedChatId) {
          if (mode === 'circle') {
            let ctx = await fetchCircleContext(s.userId, targetId);
            if (!ctx.isMember) {
              await joinCircleApi(s.userId, targetId);
              ctx = await fetchCircleContext(s.userId, targetId);
            }
            resolvedChatId = ctx.chatId ?? null;
          } else if (mode === 'group') {
            const gc = await fetchUserGroupContextApi(s.userId, targetId);
            resolvedChatId = gc.chatId ?? null;
          } else {
            const dm = await openDmApi(s.userId, targetId);
            resolvedChatId = dm.chatId ?? null;
          }
        }
        if (cancelled) return;
        if (!resolvedChatId) {
          setBootError('Could not open this thread.');
          return;
        }
        setChatId(resolvedChatId);
        if (!rootMessageProp) {
          const { messages: recent } = await fetchMessages(s.userId, resolvedChatId, { limit: 120 });
          if (cancelled) return;
          const parent = recent.find((m) => m.id === rootId) as ChatListMessage | undefined;
          if (parent) setRootMessage(parent);
        }
      } catch (e) {
        if (!cancelled) {
          setBootError(e instanceof Error ? e.message : String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, targetId, chatIdProp, rootId, rootMessageProp]);

  const syncLocal = useCallback(() => {
    const local = seedMessages
      .filter((m) => m.replyTo?.messageId === rootId)
      .sort((a, b) => a.sentAt - b.sentAt);
    setItems(local);
    return local;
  }, [seedMessages, rootId]);

  const loadReplies = useCallback(async () => {
    if (!userId || !chatId || !rootId) return;
    setLoading(true);
    setError(null);
    const local = syncLocal();
    try {
      const prevIds = new Set(itemsRef.current.map((m) => m.id));
      const rows = await fetchMessageThreadReplies(userId, chatId, rootId, { limit: 120 });
      const typed = rows as ChatListMessage[];
      const fresh = typed.filter((m) => !prevIds.has(m.id));
      const fromOthers = fresh.filter(
        (m) => m.senderId && userId && String(m.senderId) !== userId
      ).length;
      setItems(typed);
      if (fromOthers > 0 && !nearBottomRef.current) {
        setNewMessagesBelowCount((n) => Math.min(99, n + fromOthers));
        setShowScrollToLatest(true);
      } else if (nearBottomRef.current) {
        requestAnimationFrame(() => pinThreadTailToEnd(Platform.OS === 'ios' || Platform.OS === 'web'));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (local.length > 0) {
        setItems(local);
        setError(msg.includes('404') ? null : msg);
      } else if (msg.includes('404')) {
        setError('Restart the Circle API server to load thread replies.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [userId, chatId, rootId, syncLocal, pinThreadTailToEnd]);

  useEffect(() => {
    nearBottomRef.current = true;
    setShowScrollToLatest(false);
    setNewMessagesBelowCount(0);
  }, [rootId, chatId]);

  useEffect(() => {
    if (!chatId || !userId) return;
    syncLocal();
    void loadReplies();
  }, [chatId, userId, loadReplies, syncLocal]);

  useEffect(() => {
    syncLocal();
  }, [seedMessages, syncLocal]);

  useEffect(() => {
    let cancelled = false;
    void loadCustomStickerPacks()
      .then((rows) => {
        if (!cancelled) setCustomStickerPacks(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const t of eddiePollTimers.current) clearTimeout(t);
      eddiePollTimers.current = [];
    };
  }, []);

  useEffect(() => {
    if (composerAccessory) setAttachSheetOpen(false);
  }, [composerAccessory]);

  useEffect(() => {
    if (!attachSheetOpen) return;
    Keyboard.dismiss();
  }, [attachSheetOpen]);

  const scheduleEddieReplyPoll = useCallback(() => {
    for (const t of eddiePollTimers.current) clearTimeout(t);
    eddiePollTimers.current = [];
    for (const ms of EDDIE_POLL_MS) {
      const t = setTimeout(() => void loadReplies(), ms);
      eddiePollTimers.current.push(t);
    }
  }, [loadReplies]);

  const threadPostBody = useCallback(
    (extra: Record<string, unknown>) => {
      const quoteId =
        replyTarget && replyTarget.messageId !== rootId ? replyTarget.messageId : undefined;
      return {
        ...extra,
        replyToMessageId: rootId,
        threadAnchorMessageId: rootId,
        ...(quoteId ? { quoteMessageId: quoteId } : {}),
      };
    },
    [rootId, replyTarget]
  );

  const clearReplyTarget = useCallback(() => setReplyTarget(null), []);

  const startReplyToMessage = useCallback((msg: ChatListMessage) => {
    setReplyTarget(buildReplyTargetFromMessage(msg, userId));
    requestAnimationFrame(() => composerRef.current?.focusInput());
  }, [userId]);

  const parentAuthorColor = useMemo(() => {
    if (!rootMessage) return darkMode ? '#facc15' : '#ca8a04';
    return chatAuthorColorForMessage(rootMessage, userId, darkMode);
  }, [rootMessage, userId, darkMode]);

  const parentAuthor = useMemo(
    () => (rootMessage ? messageThreadAuthor(rootMessage, userId) : 'Message'),
    [rootMessage, userId]
  );
  const parentPreview = useMemo(
    () => (rootMessage ? messageThreadPreview(rootMessage, userId) : '…'),
    [rootMessage, userId]
  );

  const replyItems = useMemo(
    () => items.filter((m) => m.id !== rootId),
    [items, rootId]
  );

  const threadFrozen = useMemo(
    () => Boolean(discussionSession?.hasSession && !discussionSession.active),
    [discussionSession]
  );

  useEffect(() => {
    if (!userId || !chatId || !rootId || (mode !== 'circle' && mode !== 'group')) {
      setDiscussionSession(null);
      return undefined;
    }
    let cancelled = false;
    void (async () => {
      try {
        const s = await fetchDiscussionSession(userId, chatId, rootId);
        if (!cancelled) setDiscussionSession(s);
      } catch {
        if (!cancelled) setDiscussionSession(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, chatId, rootId, mode]);

  const endDiscussionEarly = useCallback(async () => {
    if (!userId || !chatId || !rootId) return;
    try {
      await closeDiscussionSessionApi(userId, chatId, rootId);
      const s = await fetchDiscussionSession(userId, chatId, rootId);
      setDiscussionSession(s);
    } catch (e) {
      Alert.alert('Could not end discussion', e instanceof Error ? e.message : String(e));
    }
  }, [userId, chatId, rootId]);

  const [discussionTick, setDiscussionTick] = useState(0);
  useEffect(() => {
    if (!discussionSession?.active || !discussionSession.endsAt) return;
    const id = setInterval(() => setDiscussionTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, [discussionSession?.active, discussionSession?.endsAt]);

  const discussionEndsLabel = useMemo(() => {
    const t = discussionSession?.endsAt;
    if (!t || !Number.isFinite(t)) return '';
    void discussionTick;
    return formatDiscussionTimeLeft(t);
  }, [discussionSession?.endsAt, discussionTick]);

  const listData = useMemo(() => {
    if (!rootMessage) return replyItems;
    return [rootMessage, ...replyItems];
  }, [rootMessage, replyItems]);

  itemsRef.current = items;

  const onListScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      const threshold = 120;
      const distFromBottom =
        contentSize.height - layoutMeasurement.height - contentOffset.y;
      const nextNearBottom =
        contentSize.height <= layoutMeasurement.height + 2 || distFromBottom < threshold;
      nearBottomRef.current = nextNearBottom;
      if (nextNearBottom) {
        setShowScrollToLatest(false);
        setNewMessagesBelowCount(0);
      } else {
        setShowScrollToLatest(true);
      }
      if (!rootMessage) return;
      const y = contentOffset.y;
      setShowParentAnchor((prev) => {
        if (prev) return y < PARENT_ANCHOR_HIDE_AT ? false : true;
        return y > PARENT_ANCHOR_SHOW_AT ? true : false;
      });
    },
    [rootMessage]
  );

  const scrollToParentMessage = useCallback(() => {
    if (!rootMessage) return;
    setShowParentAnchor(false);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, [rootMessage]);

  const scrollThreadToEnd = useCallback(() => {
    nearBottomRef.current = true;
    setShowScrollToLatest(false);
    setNewMessagesBelowCount(0);
    requestAnimationFrame(() => {
      pinThreadTailToEnd(Platform.OS === 'ios' || Platform.OS === 'web');
    });
  }, [pinThreadTailToEnd]);

  const notifyThreadNewMessage = useCallback(
    (senderId?: string | null) => {
      const uid = userId;
      const isOwn = Boolean(uid && senderId && String(senderId) === uid);
      if (isOwn || nearBottomRef.current) {
        scrollThreadToEnd();
        return;
      }
      setNewMessagesBelowCount((n) => Math.min(99, n + 1));
      setShowScrollToLatest(true);
    },
    [userId, scrollThreadToEnd]
  );

  const onThreadListContentSizeChange = useCallback(() => {
    if (!nearBottomRef.current) return;
    pinThreadTailToEnd(false);
  }, [pinThreadTailToEnd]);

  const appendThreadMessage = useCallback(
    (msg: ServerMessage) => {
      const norm = msg.kind === 'deleted' ? coerceDeletedTombstone(msg) : msg;
      setItems((prev) => {
        if (prev.some((m) => m.id === norm.id)) return prev;
        return [...prev, norm as ChatListMessage];
      });
      onMessagePosted?.(norm);
      notifyThreadNewMessage(norm.senderId ?? null);
    },
    [onMessagePosted, notifyThreadNewMessage]
  );

  const sendChatImage = useCallback(
    async (localUri: string, width: number, height: number, sticker = false) => {
      if (!userId || !chatId || !rootId) return;
      if (threadFrozen) {
        Alert.alert(
          'Discussion closed',
          'This timed discussion has ended. You cannot post new replies here.'
        );
        return;
      }
      setMediaAttachOpen(false);
      setComposerAccessory(null);
      Keyboard.dismiss();
      const clientUploadId = Crypto.randomUUID();
      setSending(true);
      setError(null);
      try {
        const uploaded = await compressAndUploadPickedImage(localUri, width, height);
        const msg = await postMessage(
          userId,
          chatId,
          threadPostBody({
            type: 'image',
            mediaUrl: uploaded.publicUrl,
            width: uploaded.width,
            height: uploaded.height,
            mimeType: uploaded.contentType,
            clientUploadId,
            ...(sticker ? { sticker: true } : {}),
          })
        );
        appendThreadMessage(msg);
      } catch (e) {
        Alert.alert(sticker ? 'Sticker' : 'Photo', e instanceof Error ? e.message : String(e));
      } finally {
        setSending(false);
      }
    },
    [userId, chatId, rootId, threadPostBody, appendThreadMessage, threadFrozen]
  );

  const sendChatVideo = useCallback(
    async (picked: PickedVideo) => {
      if (!userId || !chatId || !rootId) return;
      if (threadFrozen) {
        Alert.alert(
          'Discussion closed',
          'This timed discussion has ended. You cannot post new replies here.'
        );
        return;
      }
      setMediaAttachOpen(false);
      setComposerAccessory(null);
      Keyboard.dismiss();
      const clientUploadId = Crypto.randomUUID();
      setSending(true);
      setError(null);
      try {
        const { publicUrl } = await uploadPickedVideo(picked);
        const msg = await postMessage(
          userId,
          chatId,
          threadPostBody({
            type: 'video',
            mediaUrl: publicUrl,
            mimeType: picked.mimeType,
            width: picked.width,
            height: picked.height,
            durationMs: picked.durationMs,
            clientUploadId,
          })
        );
        appendThreadMessage(msg);
      } catch (e) {
        Alert.alert('Video', e instanceof Error ? e.message : String(e));
      } finally {
        setSending(false);
      }
    },
    [userId, chatId, rootId, threadPostBody, appendThreadMessage, threadFrozen]
  );

  const sendChatFaceSticker = useCallback(
    async (stickerId: FaceStickerId) => {
      if (!userId || !chatId || !rootId) return;
      if (threadFrozen) {
        Alert.alert(
          'Discussion closed',
          'This timed discussion has ended. You cannot post new replies here.'
        );
        return;
      }
      const def = getFaceStickerById(stickerId);
      setComposerAccessory(null);
      setAttachSheetOpen(false);
      Keyboard.dismiss();
      const ex = Asset.fromModule(def.module);
      await ex.downloadAsync();
      const localUri = ex.localUri ?? ex.uri;
      if (!localUri) {
        Alert.alert('Sticker', 'Could not load sticker asset.');
        return;
      }
      let width = 200;
      let height = 200;
      try {
        const sz = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          RNImage.getSize(
            localUri,
            (w, h) => resolve({ w, h }),
            (e) => reject(e)
          );
        });
        width = sz.w;
        height = sz.h;
      } catch {
        /* defaults */
      }
      setSending(true);
      setError(null);
      try {
        const uploaded = await uploadBundledGifFromModule(def.module);
        const msg = await postMessage(
          userId,
          chatId,
          threadPostBody({
            type: 'image',
            mediaUrl: uploaded.publicUrl,
            width: uploaded.width,
            height: uploaded.height,
            mimeType: uploaded.contentType,
            sticker: true,
            clientUploadId: Crypto.randomUUID(),
          })
        );
        appendThreadMessage(msg);
      } catch (e) {
        Alert.alert('Sticker', e instanceof Error ? e.message : String(e));
      } finally {
        setSending(false);
      }
    },
    [userId, chatId, rootId, threadPostBody, appendThreadMessage, threadFrozen]
  );

  const sendChatCustomSticker = useCallback(
    async (localUri: string, width: number, height: number) => {
      await sendChatImage(localUri, width, height, true);
    },
    [sendChatImage]
  );

  const sendFavouriteStickerResend = useCallback(
    async (tile: FavouriteStickerTile) => {
      if (!userId || !chatId || !rootId) return;
      if (threadFrozen) {
        Alert.alert(
          'Discussion closed',
          'This timed discussion has ended. You cannot post new replies here.'
        );
        return;
      }
      setComposerAccessory(null);
      Keyboard.dismiss();
      setSending(true);
      setError(null);
      try {
        const msg = await postMessage(
          userId,
          chatId,
          threadPostBody({
            type: 'image',
            mediaUrl: tile.uri,
            width: tile.width,
            height: tile.height,
            mimeType: tile.mimeType,
            sticker: tile.sticker,
          })
        );
        appendThreadMessage(msg);
      } catch (e) {
        Alert.alert('Sticker', e instanceof Error ? e.message : String(e));
      } finally {
        setSending(false);
      }
    },
    [userId, chatId, rootId, threadPostBody, appendThreadMessage, threadFrozen]
  );

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!text || !userId || !chatId || !rootId || sendLockRef.current) return;
    if (threadFrozen) {
      Alert.alert(
        'Discussion closed',
        'This timed discussion has ended. You cannot post new replies here.'
      );
      return;
    }
    const loneSticker = normalizeFaceStickerKey(text);
    if (loneSticker) {
      setDraft('');
      void sendChatFaceSticker(loneSticker);
      return;
    }
    setComposerAccessory(null);
    const mentionsEddie = /\beddie\b/i.test(text);
    const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;
    const clientUploadId = Crypto.randomUUID();
    const optimisticId = `pending-text-${clientUploadId}`;
    sendLockRef.current = true;
    setError(null);
    setItems((prev) => [
      ...prev,
      {
        id: optimisticId,
        sentAt: Date.now(),
        kind: 'text',
        text,
        senderId: userId,
        senderDisplayName: 'You',
        status: 'sending',
        clientUploadId,
        ...(pendingReply ? { replyTo: pendingReply } : {}),
      },
    ]);
    setDraft('');
    scrollThreadToEnd();

    const postBody = threadPostBody({
      type: 'text',
      text,
      clientUploadId,
    });
    clearReplyTarget();

    try {
      const msg = await postMessage(userId, chatId, postBody);
      setItems((prev) => mergeThreadMessage(prev, msg, optimisticId));
      onMessagePosted?.(msg);
      notifyThreadNewMessage(userId);
      const ghostMod = (msg as ServerMessage & { ghostModerationReply?: ServerMessage }).ghostModerationReply;
      if (ghostMod) {
        appendThreadMessage(ghostMod);
        notifyAccountTrustRefresh();
      }
      const agentReply = (msg as ServerMessage & { agentReply?: ServerMessage }).agentReply;
      if (agentReply) {
        appendThreadMessage(agentReply);
        scrollThreadToEnd();
      } else if (parentAgent === 'eddie' || mentionsEddie) {
        scheduleEddieReplyPoll();
      }
    } catch (e) {
      setItems((prev) => prev.filter((m) => m.id !== optimisticId));
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      if (msg.toLowerCase().includes('discussion_closed') || msg.includes('409')) {
        Alert.alert('Discussion closed', 'This thread is no longer accepting messages.');
      } else {
        Alert.alert('Send failed', msg);
      }
    } finally {
      sendLockRef.current = false;
    }
  }, [
    draft,
    userId,
    chatId,
    rootId,
    threadPostBody,
    appendThreadMessage,
    sendChatFaceSticker,
    parentAgent,
    scheduleEddieReplyPoll,
    replyTarget,
    clearReplyTarget,
    scrollThreadToEnd,
    notifyThreadNewMessage,
    onMessagePosted,
    threadFrozen,
  ]);

  const openSmileyPanel = useCallback(() => {
    setComposerAccessory({ tab: 'emoji' });
    requestAnimationFrame(() => composerRef.current?.focusInput());
  }, []);

  const onAccessoryCloseOnly = useCallback(() => {
    setComposerAccessory(null);
  }, []);

  const openSmileyFromAttachSheet = useCallback(() => {
    setAttachSheetOpen(false);
    openSmileyPanel();
  }, [openSmileyPanel]);

  const openMediaFromAttachSheet = useCallback(() => {
    if (!connected) return;
    setAttachSheetOpen(false);
    setComposerAccessory(null);
    Keyboard.dismiss();
    setMediaAttachOpen(true);
  }, [connected]);

  const onAccessoryTabChange = useCallback((tab: AccessoryTabId) => {
    setComposerAccessory((prev) => (prev ? { tab } : { tab }));
  }, []);

  const appendDraftChar = useCallback((ch: string) => {
    setDraft((d) => `${d}${ch}`);
  }, []);

  const askEddieCoach = useCallback(
    async (query: string) => {
      if (!userId || !chatId) throw new Error('Thread is not ready yet.');
      const { text } = await postEddieCoach(userId, chatId, query);
      return text;
    },
    [userId, chatId]
  );

  const composerPlaceholder =
    parentAgent === 'eddie' ? 'Reply in this thread…' : 'Reply in thread…';

  const footerTypingReserve = useMemo(() => {
    const replyPad = replyTarget ? 52 : 0;
    const measured = footerColumnHeight;
    const fallback = Math.round(56 + composerBottomInset + replyPad);
    const base = measured > 0 ? measured : fallback;
    return base + 8;
  }, [footerColumnHeight, composerBottomInset, replyTarget]);

  const listBottomPad = useMemo(
    () =>
      LIST_TAIL_PADDING +
      FLOATING_COMPOSER_SPACE +
      composerBottomInset +
      (composerAccessory ? ACCESSORY_LIST_PAD : 0) +
      (attachSheetOpen ? ATTACH_SHEET_LIST_PAD : 0) +
      (replyTarget ? 48 : 0),
    [composerBottomInset, composerAccessory, attachSheetOpen, replyTarget]
  );

  const renderRow = ({ item }: { item: ChatListMessage }) => {
    const isThreadRoot = item.id === rootId;
    const author = chatMessageAuthorLabel(item, userId);
    const outgoing =
      userId && 'senderId' in item && typeof item.senderId === 'string' && item.senderId === userId;
    const body = rowBody(item);
    const time = formatTime(item.sentAt);
    const isSticker = item.kind === 'image' && messageUsesStickerImageLayout(item);
    const imageUri =
      item.kind === 'image' && typeof item.mediaUrl === 'string'
        ? sanitizePublicMediaUrl(item.mediaUrl)
        : null;
    const nameColor = chatAuthorColorForMessage(item, userId, darkMode);
    const showQuote =
      item.replyTo &&
      typeof item.replyTo.messageId === 'string' &&
      item.replyTo.messageId !== rootId;

    const textRaw = item.kind === 'text' || item.kind == null ? item.text || '' : '';
    const agentKind = isAgentMessage(item);
    const isGhostNotice =
      messageHasGhostGuideMarker(textRaw) ||
      agentKind === 'ghost' ||
      ('senderId' in item && item.senderId === GHOST_AGENT_ID);
    if (isGhostNotice && textRaw.trim()) {
      const ghostGuidePayload = parseGhostGuidePayload(textRaw);
      const guide = ghostGuidePayload.guide ?? fallbackGhostGuide(lang);
      return (
        <View style={[styles.msgRow, styles.msgRowIn, isThreadRoot && styles.msgRowThreadRoot]}>
          <GhostAgentChatCard
            guide={guide}
            darkMode={darkMode}
            lang={guide.lang || lang}
            trustSessionUserId={userId}
            maxWidth={bubbleMaxW}
            warnedUserName={chatMessageAuthorLabel(item, userId)}
            linkedAfterTombstone
          />
        </View>
      );
    }

    const bubbleSide = outgoing ? 'outgoing' : 'incoming';
    const bubbleChrome = [
      ...(outgoing ? bubbleSkinOutgoingArr : bubbleSkinIncomingArr),
      styles.bubbleFlat,
      CHAT_BUBBLE_WEB_FLAT,
      chatBubbleFlatExtras,
      { maxWidth: bubbleMaxW, position: 'relative' as const },
    ];
    const bubble = (
      <View
        {...(Platform.OS === 'web' ? { dataSet: { chatBubble: 'true' } } : {})}
        style={[...(isSticker ? [styles.bubbleSticker] : bubbleChrome)]}
      >
        {showQuote && item.replyTo ? (
          <MessageInlineReply
            reply={item.replyTo}
            currentUserId={userId}
            bubbleVariant={outgoing ? 'outgoing' : 'incoming'}
            dense
            onPressOrig={() => {
              const target = listData.find((m) => m.id === item.replyTo?.messageId);
              if (target) startReplyToMessage(target);
            }}
          />
        ) : null}
        {item.kind === 'image' && imageUri ? (
          <Image
            source={{ uri: imageUri }}
            style={[
              isSticker ? styles.threadStickerImg : styles.threadPhotoImg,
              item.width && item.height
                ? { aspectRatio: Math.max(0.4, item.width / Math.max(1, item.height)) }
                : null,
            ]}
            contentFit="contain"
          />
        ) : item.kind === 'deleted' ? (
          <Text
            style={[
              styles.bubbleBody,
              styles.threadDeletedBody,
              { color: outgoing ? bubbleTokens.metaOutgoing : bubbleTokens.metaIncoming },
            ]}
          >
            {deletedMessageTombstoneText(item, lang)}
          </Text>
        ) : (
          <Text
            style={[
              styles.bubbleBody,
              { color: outgoing ? bubbleTokens.textOutgoing : bubbleTokens.textIncoming },
            ]}
          >
            {body}
          </Text>
        )}
        {item.kind !== 'deleted' ? (
          <View style={styles.bubbleMetaRow}>
            <Text
              style={[
                styles.bubbleTime,
                { color: outgoing ? bubbleTokens.metaOutgoing : bubbleTokens.metaIncoming },
              ]}
            >
              {time}
            </Text>
          </View>
        ) : null}
      </View>
    );

    return (
      <View
        style={[
          styles.msgRow,
          outgoing ? styles.msgRowOut : styles.msgRowIn,
          isThreadRoot && styles.msgRowThreadRoot,
        ]}
      >
        {!outgoing ? (
          <Text style={[styles.senderLabel, { color: nameColor }]} numberOfLines={1}>
            {author}
          </Text>
        ) : null}
        <SwipeableMessageBubble
          onQuickReply={() => startReplyToMessage(item)}
          doubleTapEnabled
          swipeEnabled={Platform.OS !== 'web'}
        >
          {bubble}
        </SwipeableMessageBubble>
      </View>
    );
  };

  return (
    <SafeAreaView
      style={[
        styles.safe,
        { backgroundColor: darkMode ? '#000000' : CHAT_TILE_BASE_COLOR },
      ]}
      edges={['top', 'left', 'right']}
    >
      <TiledChatPattern
        baseColor={darkMode ? '#000000' : CHAT_TILE_BASE_COLOR}
        baseGradient={darkMode ? undefined : CHAT_WALLPAPER_GRADIENT}
        doodleOpacity={threadDoodleOpacity}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={chatKeyboardAvoidingBehavior()}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
      >
        <View style={styles.threadBody}>
          <View
            style={[
              styles.headerChrome,
              { backgroundColor: shell.surface, borderBottomColor: shell.border },
            ]}
          >
            <View style={styles.header}>
              <Pressable onPress={onBack} hitSlop={12} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
                <ArrowLeft size={22} color={theme.text} strokeWidth={2.4} />
              </Pressable>
              <Text style={[styles.headerTitle, { color: theme.text }]}>Thread</Text>
              <View style={styles.headerSpacer} />
            </View>
          </View>

          {rootMessage && showParentAnchor ? (
            <View
              style={[
                styles.parentAnchorOverlay,
                {
                  top: THREAD_HEADER_ROW_H,
                  backgroundColor: shell.surface,
                  borderBottomColor: shell.border,
                },
              ]}
              pointerEvents="box-none"
            >
              <Pressable
                onPress={scrollToParentMessage}
                style={({ pressed }) => [
                  styles.parentAnchor,
                  pressed && styles.parentAnchorPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Jump to message from ${parentAuthor}`}
              >
                <View style={[styles.parentAnchorLine, { backgroundColor: parentAuthorColor }]} />
                <View style={styles.parentAnchorText}>
                  <Text style={[styles.parentAnchorKicker, { color: theme.textMuted }]}>
                    Original post
                  </Text>
                  <Text style={[styles.parentAnchorAuthor, { color: parentAuthorColor }]} numberOfLines={1}>
                    {parentAuthor}
                  </Text>
                  <Text
                    style={[styles.parentAnchorPreview, { color: theme.textSecondary }]}
                    numberOfLines={1}
                  >
                    {parentPreview}
                  </Text>
                </View>
                <ChevronDown size={18} color={parentAuthorColor} strokeWidth={2.4} />
              </Pressable>
            </View>
          ) : null}

        {bootError ? (
          <View style={styles.centered}>
            <Text style={styles.errorText}>{bootError}</Text>
          </View>
        ) : (
          <>
            {error ? (
              <Text style={styles.errorText} numberOfLines={2}>
                {error}
              </Text>
            ) : null}

            {discussionSession?.hasSession ? (
              <View
                style={[
                  styles.discussionBanner,
                  { backgroundColor: darkMode ? '#1e3a5f' : '#e0f2fe', borderColor: darkMode ? '#334155' : '#bae6fd' },
                ]}
              >
                {discussionSession.active ? (
                  <>
                    <Text
                      style={[styles.discussionBannerText, { color: darkMode ? '#e0f2fe' : '#0c4a6e' }]}
                      numberOfLines={2}
                    >
                      {discussionEndsLabel
                        ? `Timed side discussion · ${discussionEndsLabel}`
                        : 'Timed side discussion is open.'}
                    </Text>
                    {discussionSession.canClose ? (
                      <Pressable
                        onPress={() => void endDiscussionEarly()}
                        style={({ pressed }) => [
                          styles.discussionEndBtn,
                          pressed && { opacity: 0.85 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="End discussion early"
                      >
                        <Text style={styles.discussionEndBtnText}>End early</Text>
                      </Pressable>
                    ) : null}
                  </>
                ) : (
                  <Text
                    style={[styles.discussionBannerText, { color: darkMode ? '#fecaca' : '#991b1b' }]}
                    numberOfLines={2}
                  >
                    This discussion window has ended — you cannot post new replies here.
                  </Text>
                )}
              </View>
            ) : null}

            {loading && listData.length === 0 ? (
              <ActivityIndicator style={styles.loader} color={theme.accent} />
            ) : (
              <MessageList
                ref={listRef}
                data={listData}
                keyExtractor={(m) => m.id}
                renderItem={renderRow}
                style={styles.list}
                contentContainerStyle={[styles.listContent, { paddingBottom: listBottomPad }]}
                onScroll={onListScroll}
                onContentSizeChange={onThreadListContentSizeChange}
                ListEmptyComponent={
                  !rootMessage ? (
                    <Text style={[styles.empty, { color: theme.textMuted }]}>
                      No replies yet — be the first.
                    </Text>
                  ) : null
                }
                ListFooterComponent={
                  rootMessage && replyItems.length === 0 ? (
                    <Text style={[styles.empty, { color: theme.textMuted }]}>
                      No replies yet — be the first.
                    </Text>
                  ) : null
                }
              />
            )}

            {attachOrAccessoryOpen ? (
              <Animated.View
                entering={premiumEnter.fade}
                exiting={premiumExit.fade}
                style={[styles.accessoryBackdrop, { bottom: footerTypingReserve }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss panels"
                  onPress={() => {
                    onAccessoryCloseOnly();
                    setAttachSheetOpen(false);
                  }}
                  style={StyleSheet.absoluteFillObject}
                />
              </Animated.View>
            ) : null}

            <ChatScrollToLatestFab
              visible={showScrollToLatest}
              newCount={newMessagesBelowCount}
              bottom={Math.max(88, footerTypingReserve + 12)}
              onPress={scrollThreadToEnd}
              darkMode={darkMode}
            />

            <View
              onLayout={(e) => setFooterColumnHeight(e.nativeEvent.layout.height)}
              pointerEvents="box-none"
              style={[styles.footerColumn, footerLiftStyle]}
            >
              {attachSheetOpen ? (
                <Animated.View
                  entering={SlideInDown.springify().damping(17).stiffness(220)}
                  exiting={SlideOutDown.duration(200)}
                  style={styles.accessoryPanelWrap}
                >
                  <ChatAttachSheet
                    darkMode={darkMode}
                    onOpenSmiley={openSmileyFromAttachSheet}
                    onOpenMedia={openMediaFromAttachSheet}
                  />
                </Animated.View>
              ) : null}
              <ComposerBar
                ref={composerRef}
                value={draft}
                onChangeText={setDraft}
                onSend={() => void send()}
                connected={connected}
                darkMode={darkMode}
                floatingFooter
                replyTarget={replyTarget}
                onClearReply={clearReplyTarget}
                accessoryOpen={accessoryOpen}
                attachSheetOpen={attachSheetOpen}
                onAttachSheetOpenChange={setAttachSheetOpen}
                onOpenSmileyPanel={openSmileyPanel}
                onOpenMediaPicker={() => {
                  if (!connected) return;
                  setComposerAccessory(null);
                  Keyboard.dismiss();
                  setMediaAttachOpen(true);
                }}
                onCollapseAccessory={() => {
                  setComposerAccessory(null);
                  requestAnimationFrame(() => composerRef.current?.focusInput());
                }}
                voiceCaptureEnabled={false}
                inputPlaceholder={composerPlaceholder}
                mentionSessionUserId={null}
              />
              {composerAccessory ? (
                <Animated.View
                  entering={SlideInDown.springify().damping(17).stiffness(220)}
                  exiting={SlideOutDown.duration(200)}
                  style={styles.accessoryPanelWrap}
                >
                  <ChatComposerAccessoryPanel
                    darkMode={darkMode}
                    connected={connected}
                    activeTab={composerAccessory.tab}
                    onTabChange={onAccessoryTabChange}
                    onPickChar={appendDraftChar}
                    onClose={onAccessoryCloseOnly}
                    onSendFaceSticker={(id) => {
                      void sendChatFaceSticker(id);
                    }}
                    onEddieCoachAsk={parentAgent === 'eddie' ? askEddieCoach : undefined}
                    customStickerPacks={customStickerPacks}
                    onSendCustomSticker={(_packId, _stickerId, uri, w, h) => {
                      void sendChatCustomSticker(uri, w, h);
                    }}
                    favouriteStickerTiles={[]}
                    onSendFavouriteSticker={(t) => {
                      void sendFavouriteStickerResend(t);
                    }}
                  />
                </Animated.View>
              ) : null}
            </View>
          </>
        )}
        </View>
      </KeyboardAvoidingView>

      <ChatMediaAttachModal
        visible={mediaAttachOpen}
        onClose={() => setMediaAttachOpen(false)}
        darkMode={darkMode}
        onPickImage={(uri, w, h) => {
          void sendChatImage(uri, w, h, false);
        }}
        onPickVideo={(picked) => {
          void sendChatVideo(picked);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  threadBody: {
    flex: 1,
    flexDirection: 'column',
    position: 'relative',
    minHeight: 0,
  },
  headerChrome: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    zIndex: 3,
  },
  parentAnchorOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      web: { boxShadow: '0 4px 12px rgba(15, 23, 42, 0.12)' },
      default: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 4,
      },
    }),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  parentAnchor: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 10,
    paddingTop: 8,
    gap: 10,
  },
  parentAnchorPressed: {
    opacity: 0.72,
  },
  parentAnchorLine: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
    minHeight: 40,
  },
  parentAnchorText: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    gap: 1,
  },
  parentAnchorKicker: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  parentAnchorAuthor: {
    fontSize: 13,
    fontWeight: '800',
  },
  parentAnchorPreview: {
    fontSize: 13,
    lineHeight: 17,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
  },
  headerSpacer: { width: 40 },
  list: { flex: 1, zIndex: 2 },
  listContent: { paddingHorizontal: 10, paddingTop: 4, paddingBottom: 12, flexGrow: 1 },
  loader: { marginVertical: 32, zIndex: 2 },
  empty: { textAlign: 'center', marginTop: 32, fontSize: 15 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  msgRow: {
    marginBottom: 10,
    maxWidth: '100%',
    position: 'relative',
  },
  msgRowIn: { alignSelf: 'flex-start' },
  msgRowOut: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  msgRowThreadRoot: {
    marginTop: 4,
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.35)',
  },
  senderLabel: {
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 4,
    marginBottom: 4,
    letterSpacing: 0.15,
  },
  bubbleFlat: {
    elevation: 0,
    boxShadow: 'none',
    opacity: 1,
  },
  bubbleBody: {
    fontSize: 15,
    lineHeight: 20,
  },
  threadDeletedBody: {
    fontStyle: 'italic',
  },
  threadDeletedMeta: {
    fontStyle: 'normal',
    fontSize: 11,
  },
  threadGhostDeletedBody: {
    color: '#ef4444',
  },
  threadGhostDeletedBodyOut: {
    color: '#fecaca',
  },
  threadGhostDeletedMeta: {
    color: '#f87171',
  },
  threadGhostDeletedMetaOut: {
    color: '#fca5a5',
  },
  bubbleMetaRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 5,
  },
  bubbleTime: {
    fontSize: 10,
    fontWeight: '500',
    opacity: 0.72,
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    color: '#dc2626',
    fontSize: 13,
    paddingHorizontal: 16,
    marginBottom: 6,
    zIndex: 2,
  },
  discussionBanner: {
    marginHorizontal: 12,
    marginBottom: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  discussionBannerText: {
    flex: 1,
    minWidth: 120,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  discussionEndBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#0284c7',
  },
  discussionEndBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  accessoryBackdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.06)',
  },
  accessoryPanelWrap: {
    width: '100%',
    overflow: 'hidden',
  },
  footerColumn: {
    flexShrink: 0,
    width: '100%',
    zIndex: 8,
    paddingHorizontal: 10,
    backgroundColor: 'transparent',
    borderTopWidth: 0,
  },
  bubbleSticker: {
    borderWidth: 0,
    paddingHorizontal: 4,
    paddingVertical: 4,
    backgroundColor: 'transparent',
  },
  threadPhotoImg: {
    width: 220,
    maxWidth: '100%',
    minHeight: 120,
    maxHeight: 280,
    borderRadius: 12,
  },
  threadStickerImg: {
    width: 160,
    height: 160,
    maxWidth: '100%',
  },
});
