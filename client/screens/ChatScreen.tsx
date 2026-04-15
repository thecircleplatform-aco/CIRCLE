import { StatusBar } from 'expo-status-bar';
import * as Crypto from 'expo-crypto';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import {
  Alert,
  BackHandler,
  FlatList as RNFlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  Film,
  Ghost,
  Image as ImageIcon,
  Languages,
  Search,
  Sparkles,
} from 'lucide-react-native';
import { FlatList as GHFlatList } from 'react-native-gesture-handler';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { io } from 'socket.io-client';
import { CHAT_TILE_BASE_COLOR } from '../assets/screen-backgrounds/loadTileInner';
import { ChatComposer, type ChatComposerRef } from '../components/ChatComposer';
import { AgentChartCard } from '../components/AgentChartCard';
import { CommunityContextDrawer } from '../components/CommunityContextDrawer';
import { ImageMessageBubble } from '../components/ImageMessageBubble';
import { VideoMessageBubble } from '../components/VideoMessageBubble';
import {
  MediaViewer,
  alertDownloadError,
  downloadChatImage,
} from '../components/mediaViewer';
import { TiledChatPattern } from '../components/TiledChatPattern';
import { MessageActionsMenu } from '../components/MessageActionsMenu';
import { MessageBubble } from '../components/MessageBubble';
import { TranslationPanel } from '../components/TranslationPanel';
import { PollMessageCard } from '../components/PollMessageCard';
import { MessageInlineReply } from '../components/quickReply/MessageInlineReply';
import { SwipeableMessageBubble } from '../components/quickReply/SwipeableMessageBubble';
import { TranslationLanguagePicker } from '../components/TranslationLanguagePicker';
import { RecordingComposer } from '../components/RecordingComposer';
import { VoiceMessageBubble } from '../components/VoiceMessageBubble';
import SettingsScreen from './SettingsScreen';
import { useMessageActions } from '../hooks/useMessageActions';
import { useReplyStore } from '../hooks/useReplyStore';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type { ChatMode } from '../lib/chatRoute';
import {
  fetchCircleContext,
  joinCircleApi,
  markChatReadApi,
  openDmApi,
} from '../lib/circleSpacesApi';
import {
  buildReplyTargetFromMessage,
  chatMessageAuthorLabel,
  replySnapshotFromTarget,
} from '../lib/replyPreviewFromMessage';
import {
  bubbleMaxLayoutWidth,
  CHAT_BUBBLE,
  formatBubbleTime,
  isOutgoingChatMessage,
} from '../lib/chatBubbleTheme';
import {
  coerceDeletedTombstone,
  createPoll,
  deleteMessage,
  fetchMessages,
  postMessage,
  type ChatListMessage,
  type PendingImageMessage,
  type PendingVideoMessage,
  type PendingVoiceMessage,
  type ServerMessage,
  votePoll,
} from '../lib/circleMessagesApi';
import { parseAgentChartPayload } from '../lib/agentMessagePayload';
import { ensureSession } from '../lib/circleSession';
import { useNotificationStore } from '../hooks/useNotificationStore';
import {
  clipboardTextForCopy,
  messagePlainTextForTranslate,
} from '../lib/messageTranslatableText';
import { translateText } from '../lib/translateApi';
import { TRANSLATION_LANGUAGES } from '../lib/translationLanguages';
import { setActiveTab } from '../hooks/useNavigationStore';
import { fetchTranslationPrefs, saveTranslationPrefs } from '../lib/translationPrefsApi';
import { compressAndUploadPickedImage, pickImageAsset } from '../lib/imageSend';
import { pickVideoFromLibrary, uploadPickedVideo } from '../lib/videoSend';
import {
  captureToBase64Fallback,
  uploadVoiceToR2,
  type VoiceCapturePayload,
  circleApiBaseUrl,
} from '../lib/voiceSend';
import { transcribeVoicePayload } from '../lib/voiceStt';

function mergeServerMessage(
  prev: ChatListMessage[],
  msg: ServerMessage
): ChatListMessage[] {
  const msgNorm = msg.kind === 'deleted' ? coerceDeletedTombstone(msg) : msg;
  /** Always drop matching optimistic rows first — even when `id` already exists (e.g. socket beat HTTP). */
  let base = prev;
  if (msgNorm.clientUploadId) {
    base = prev.filter(
      (m) =>
        !(
          ((m.kind === 'image_pending' ||
            m.kind === 'video_pending' ||
            m.kind === 'voice_pending') &&
            m.clientUploadId === msgNorm.clientUploadId) ||
          ((m.kind === 'text' || m.kind == null) &&
            m.clientUploadId === msgNorm.clientUploadId &&
            m.status === 'sending')
        )
    );
  }
  const existingIdx = base.findIndex((m) => m.id === msgNorm.id);
  if (existingIdx >= 0) {
    return base.map((m, i) => (i === existingIdx ? msgNorm : m));
  }
  return [...base, msgNorm];
}

const TWENTY_FOUR_H_MS = 24 * 60 * 60 * 1000;

function isPendingChatMessage(
  m: ChatListMessage
): m is PendingImageMessage | PendingVideoMessage | PendingVoiceMessage {
  return (
    m.kind === 'image_pending' ||
    m.kind === 'video_pending' ||
    m.kind === 'voice_pending'
  );
}

function canDeleteForEveryone(m: ChatListMessage, me: string | null): boolean {
  if (!me || isPendingChatMessage(m)) return false;
  if (m.kind === 'deleted') return false;
  const senderId = m.senderId;
  if (typeof senderId !== 'string' || senderId !== me) return false;
  return Date.now() - m.sentAt <= TWENTY_FOUR_H_MS;
}

function isServerMessage(msg: unknown): msg is ServerMessage {
  if (!msg || typeof msg !== 'object') return false;
  const m = msg as Record<string, unknown>;
  return typeof m.id === 'string' && typeof m.sentAt === 'number';
}

type ImageViewerOpen = {
  imageUrl: string;
  thumbnailUrl?: string;
  messageId: string;
  senderName: string;
  createdAt: number;
};

const LIST_TAIL_PADDING = 16;
const FLOATING_COMPOSER_SPACE = 128;
const CHAT_TILE_DARK_BASE_COLOR = '#000000';
const CHAT_DOODLE_DARK_ASSET = require('../assets/screen-backgrounds/chatdoodle-dark.svg');
const EDDIE_AGENT_ID = 'eddie-agent';
const GHOST_AGENT_ID = 'ghost-agent';

function parseGhostPollCommand(raw: string): { question: string; options: string[] } | null {
  const t = String(raw || '').trim();
  const m = t.match(/^\/(?:ghost|ghist)\s+poll\s+(.+)$/i);
  if (!m) return null;
  const parts = m[1]
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length < 3) return null;
  const [question, ...opts] = parts;
  return {
    question: question.slice(0, 220),
    options: opts.slice(0, 6).map((o) => o.slice(0, 90)),
  };
}

function formatMemberCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace(/\.0M$/, 'M');
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`.replace(/\.0K$/, 'K');
  return String(Math.round(n));
}

export type ChatScreenProps = {
  /** Community vs direct — same composer and message list; only context + `chatId` resolution differ. */
  mode?: ChatMode;
  /** `circle` id/slug (e.g. main, music) or DM peer `userId` (UUID). */
  targetId?: string;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  onSignOut?: () => void | Promise<void>;
  onGoHome?: () => void;
  onOpenVoiceRooms?: () => void;
};

export default function ChatScreen({
  mode: modeProp = 'circle',
  targetId: targetIdProp = 'main',
  darkMode = false,
  onToggleTheme,
  onSignOut,
  onGoHome,
  onOpenVoiceRooms,
}: ChatScreenProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  /** Max bubble width (~78% screen, WA-style cap). */
  const bubbleLayoutMax = useMemo(() => bubbleMaxLayoutWidth(windowWidth), [windowWidth]);
  const bubbleMediaMaxW = useMemo(
    () => Math.max(96, bubbleLayoutMax - CHAT_BUBBLE.padH * 2),
    [bubbleLayoutMax]
  );
  const bubbleMediaMaxH = useMemo(
    () => Math.max(120, CHAT_BUBBLE.mediaCapH - CHAT_BUBBLE.padV * 2),
    []
  );
  /** Typing bar + list tail: tuck toward the physical bottom (tight; min gap when inset is 0). */
  const composerBottomInset = useMemo(
    () => Math.max(insets.bottom - 16, 2),
    [insets.bottom]
  );
  const [messages, setMessages] = useState<ChatListMessage[]>([]);
  const messagesRef = useRef<ChatListMessage[]>([]);
  messagesRef.current = messages;
  const [draft, setDraft] = useState('');
  const [connected, setConnected] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const socketRef = useRef<ReturnType<typeof io> | null>(null);
  const listRef = useRef<RNFlatList<ChatListMessage> | null>(null);
  const listRefNative = useRef<GHFlatList<ChatListMessage> | null>(null);
  /** Only auto-scroll on layout changes when the user is already near the newest messages. */
  const nearBottomRef = useRef(true);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [quickAttachOpen, setQuickAttachOpen] = useState(false);
  const [communityContextOpen, setCommunityContextOpen] = useState(false);
  /** Measured composer column height so the community drawer leaves the typing bar uncovered. */
  const [communityFooterHeight, setCommunityFooterHeight] = useState(0);

  const [imageViewer, setImageViewer] = useState<ImageViewerOpen | null>(null);
  const [starredIds, setStarredIds] = useState<Set<string>>(() => new Set());
  const [contextMenu, setContextMenu] = useState<{
    item: ChatListMessage;
    x: number;
    y: number;
  } | null>(null);
  const [translatePickerFor, setTranslatePickerFor] = useState<ChatListMessage | null>(null);
  const [translatePickerMode, setTranslatePickerMode] = useState<'message' | 'preferences'>('message');
  const [translationPanel, setTranslationPanel] = useState<{
    originalText: string;
    translatedText: string;
    languageLabel: string;
  } | null>(null);
  const [translations, setTranslations] = useState<Record<string, { text: string; lang: string }>>(
    () => ({})
  );
  const [preferredLangCode, setPreferredLangCode] = useState('en');
  /** Default off until prefs load; header toggles chat translation (triple-tap to translate when on). */
  const [autoTranslateEnabled, setAutoTranslateEnabled] = useState(false);
  const joinSessionAtRef = useRef<number>(Date.now());
  const autoTranslateInflightRef = useRef<Set<string>>(new Set());
  const composerRef = useRef<ChatComposerRef>(null);
  const { replyTarget, setReplyTarget, clearReplyTarget } = useReplyStore();
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [roomTitle, setRoomTitle] = useState('Circle');
  const [roomMemberCount, setRoomMemberCount] = useState<number | null>(null);
  const [roomAvatarUrl, setRoomAvatarUrl] = useState<string | null>(null);

  const chatMode: ChatMode = modeProp;
  const preferredLangLabel = useMemo(() => {
    const hit = TRANSLATION_LANGUAGES.find((l) => l.code.toLowerCase() === preferredLangCode.toLowerCase());
    return hit?.label || preferredLangCode.toUpperCase();
  }, [preferredLangCode]);

  const routeTarget = (targetIdProp ?? 'main').trim() || 'main';
  const headerAvatarLabel = useMemo(() => {
    const words = (roomTitle || 'C')
      .split(/\s+/)
      .map((w) => w.trim())
      .filter(Boolean);
    if (words.length === 0) return 'C';
    if (words.length === 1) return words[0].slice(0, 1).toUpperCase();
    return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
  }, [roomTitle]);

  const chatContextReady = Boolean(userId && chatId);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setSessionError(null);
      setChatId(null);
      setMessages([]);
      setRoomTitle('Circle');
      setRoomMemberCount(null);
      setRoomAvatarUrl(null);
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setUserId(s.userId);

        if (chatMode === 'circle') {
          let ctx = await fetchCircleContext(s.userId, routeTarget);
          if (cancelled) return;
          if (!ctx.isMember) {
            await joinCircleApi(s.userId, routeTarget);
            ctx = await fetchCircleContext(s.userId, routeTarget);
          }
          if (cancelled) return;
          if (!ctx.chatId) {
            throw new Error('invalid_circle_context');
          }
          setChatId(ctx.chatId);
          setRoomTitle(ctx.title || 'Circle');
          setRoomMemberCount(ctx.memberCount);
          setRoomAvatarUrl(ctx.iconUrl || null);
        } else {
          const dm = await openDmApi(s.userId, routeTarget);
          if (cancelled) return;
          if (!dm.chatId) {
            throw new Error('invalid_dm_context');
          }
          setChatId(dm.chatId);
          setRoomTitle(dm.peerDisplayName || 'Chat');
          setRoomMemberCount(null);
          setRoomAvatarUrl(dm.peerAvatarUrl || null);
        }

        if (cancelled) return;
        joinSessionAtRef.current = Date.now();
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : String(e);
        setSessionError(msg);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chatMode, routeTarget]);

  useEffect(() => {
    if (!userId || !chatId) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await fetchMessages(userId, chatId, { limit: 100 });
        if (!cancelled) {
          setMessages(list);
        }
        try {
          await markChatReadApi(userId, chatId);
          const { setUnreadCount } = useNotificationStore.getState();
          if (chatMode === 'circle') {
            setUnreadCount(routeTarget, 'circle', 0);
          } else {
            setUnreadCount(routeTarget, 'private', 0);
          }
        } catch (e) {
          if (!cancelled) {
            console.warn('[mark-read]', e);
          }
        }
      } catch (e) {
        if (!cancelled) {
          console.warn('[messages] load', e);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, chatId, chatMode, routeTarget]);

  useEffect(() => {
    if (chatMode !== 'dm') return;
    if (roomAvatarUrl) return;
    const peerMsg = messages.find((m) => {
      if (isOutgoingChatMessage(m, userId)) return false;
      const a = (m as { senderAvatarUrl?: unknown }).senderAvatarUrl;
      return typeof a === 'string' && a.trim().length > 0;
    }) as { senderAvatarUrl?: string } | undefined;
    if (peerMsg?.senderAvatarUrl) {
      setRoomAvatarUrl(peerMsg.senderAvatarUrl);
    }
  }, [chatMode, messages, roomAvatarUrl, userId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      try {
        const prefs = await fetchTranslationPrefs(userId);
        if (cancelled) return;
        setPreferredLangCode(prefs.targetLang || 'en');
        setAutoTranslateEnabled(Boolean(prefs.autoTranslateEnabled));
      } catch (e) {
        if (!cancelled) {
          console.warn('[translation prefs] load', e);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const translateMessageIntoPreferredLang = useCallback(
    async (row: ChatListMessage, opts?: { force?: boolean; langCode?: string; langLabel?: string }) => {
      const uid = userId;
      if (!uid) return;
      const src = messagePlainTextForTranslate(row);
      if (!src) return;
      const targetCode = (opts?.langCode || preferredLangCode || 'en').trim();
      const targetLabel = opts?.langLabel || preferredLangLabel;
      if (!targetCode) return;
      if (!opts?.force && translations[row.id]) return;
      if (autoTranslateInflightRef.current.has(row.id)) return;
      autoTranslateInflightRef.current.add(row.id);
      try {
        const out = await translateText(uid, src, targetCode);
        const detected = (out.detectedSourceLanguage || '').toLowerCase();
        if (!opts?.force && detected && detected === targetCode.toLowerCase()) {
          return;
        }
        setTranslations((prev) => ({
          ...prev,
          [row.id]: { text: out.translatedText, lang: targetLabel },
        }));
      } catch (e) {
        if (opts?.force) {
          Alert.alert('Translate', e instanceof Error ? e.message : String(e));
        } else {
          console.warn('[translate auto]', e);
        }
      } finally {
        autoTranslateInflightRef.current.delete(row.id);
      }
    },
    [preferredLangCode, preferredLangLabel, translations, userId]
  );

  useEffect(() => {
    if (!userId || !chatId) return;

    const url = circleApiBaseUrl();
    const socket = io(url, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      timeout: 20000,
    });
    socketRef.current = socket;

    const onConnect = () => {
      setConnected(true);
      setConnectError(null);
      socket.emit('identify', { userId, chatId });
    };
    const onDisconnect = () => {
      setConnected(false);
    };
    const onConnectError = (err: Error) => {
      setConnectError(err?.message || 'Connection error');
    };
    const onReceive = (msg: unknown) => {
      if (!isServerMessage(msg)) return;
      const m = msg as Record<string, unknown>;
      if (m.kind === 'deleted') {
        setMessages((prev) => mergeServerMessage(prev, msg as ServerMessage));
        return;
      }
      if (m.kind === 'text' && typeof m.text !== 'string') return;
      if (m.kind === 'voice') {
        if (typeof m.mimeType !== 'string') return;
        if (!m.mediaUrl && !m.audioBase64) return;
      }
      if (m.kind === 'image' && typeof m.mediaUrl !== 'string') return;
      setMessages((prev) => mergeServerMessage(prev, msg as ServerMessage));
    };

    const onMessageDeleted = (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const p = payload as Record<string, unknown>;
      if (typeof p.messageId !== 'string' || !p.message || !isServerMessage(p.message)) return;
      const tombstone = coerceDeletedTombstone(p.message as ServerMessage);
      setMessages((prev) => {
        if (!prev.some((m) => m.id === tombstone.id)) return prev;
        return prev.map((m) => (m.id === tombstone.id ? tombstone : m));
      });
    };

    const onIdentified = () => {
      /* room joined */
    };
    const onIdentifyError = (err: unknown) => {
      console.warn('[socket] identify_error', err);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('receive_message', onReceive);
    socket.on('message_deleted', onMessageDeleted);
    socket.on('identified', onIdentified);
    socket.on('identify_error', onIdentifyError);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('receive_message', onReceive);
      socket.off('message_deleted', onMessageDeleted);
      socket.off('identified', onIdentified);
      socket.off('identify_error', onIdentifyError);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [userId, chatId]);

  const send = useCallback(async () => {
    const text = draft.trim();
    const uid = userId;
    const cid = chatId;
    if (!text || !uid || !cid) return;
    const ghostPoll = parseGhostPollCommand(text);
    const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;
    const clientUploadId = Crypto.randomUUID();
    const optimisticId = `pending-text-${clientUploadId}`;
    if (!ghostPoll) {
      setMessages((prev) => [
        ...prev,
        {
          id: optimisticId,
          sentAt: Date.now(),
          kind: 'text',
          text,
          senderId: uid,
          senderDisplayName: 'You',
          status: 'sending',
          clientUploadId,
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
    }
    setDraft('');
    requestAnimationFrame(() => {
      if (Platform.OS === 'web') {
        listRef.current?.scrollToEnd({ animated: true });
      } else {
        listRefNative.current?.scrollToEnd({ animated: true });
      }
    });
    clearReplyTarget();
    try {
      const msg = ghostPoll
        ? await createPoll(uid, cid, ghostPoll.question, ghostPoll.options)
        : await postMessage(uid, cid, {
            type: 'text',
            text,
            clientUploadId,
            ...(replyTarget ? { replyToMessageId: replyTarget.messageId } : {}),
          });
      setMessages((prev) => mergeServerMessage(prev, msg));
    } catch (e) {
      if (!ghostPoll) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      }
      Alert.alert('Send failed', e instanceof Error ? e.message : String(e));
    }
  }, [draft, userId, chatId, replyTarget, clearReplyTarget]);

  const focusComposer = useCallback(() => {
    composerRef.current?.focusInput();
  }, []);

  const applyQuickReply = useCallback(
    (item: ChatListMessage) => {
      if (!userId) return;
      setReplyTarget(buildReplyTargetFromMessage(item, userId));
    },
    [userId, setReplyTarget]
  );

  useEffect(() => {
    if (replyTarget) {
      focusComposer();
    }
  }, [replyTarget, focusComposer]);

  const sendVoice = useCallback(
    async (payload: VoiceCapturePayload) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      if (!('fileUri' in payload) || !payload.fileUri.trim()) {
        console.warn('[voice] missing local fileUri payload');
        Alert.alert('Voice message failed', 'No local audio file was captured. Please try again.');
        return;
      }
      const voiceTranscript = await transcribeVoicePayload(payload);

      const clientUploadId = Crypto.randomUUID();
      const tempId = `pending-voice-${clientUploadId}`;
      const playUri = payload.fileUri;
      const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;

      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          sentAt: Date.now(),
          kind: 'voice_pending' as const,
          playUri,
          mimeType: payload.mimeType,
          durationMs: payload.durationMs,
          voiceTranscript: voiceTranscript || undefined,
          clientUploadId,
          uploadStatus: 'uploading' as const,
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);

      try {
        const { publicUrl } = await uploadVoiceToR2(payload);
        const msg = await postMessage(uid, cid, {
          type: 'voice',
          mediaUrl: publicUrl,
          mimeType: payload.mimeType,
          durationMs: payload.durationMs,
          voiceTranscript,
          clientUploadId,
          ...(replyTarget ? { replyToMessageId: replyTarget.messageId } : {}),
        });
        setMessages((prev) => mergeServerMessage(prev, msg));
        clearReplyTarget();
        return;
      } catch (e) {
        const errMsg = e instanceof Error ? e.message : String(e);
        if (errMsg !== 'R2_NOT_CONFIGURED') {
          console.warn('[voice] R2 upload failed, trying inline', e);
        }
      }

      try {
        const audioBase64 = await captureToBase64Fallback(payload);
        const msg = await postMessage(uid, cid, {
          type: 'voice',
          audioBase64,
          mimeType: payload.mimeType,
          durationMs: payload.durationMs,
          voiceTranscript,
          clientUploadId,
          ...(replyTarget ? { replyToMessageId: replyTarget.messageId } : {}),
        });
        setMessages((prev) => mergeServerMessage(prev, msg));
        clearReplyTarget();
      } catch (e) {
        console.warn('[voice] send failed', e);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId && m.kind === 'voice_pending'
              ? { ...m, uploadStatus: 'failed' as const }
              : m
          )
        );
        Alert.alert(
          'Voice message failed',
          'Could not upload to R2 or save the message. Set R2_* on the server or check the API.'
        );
      }
    },
    [userId, chatId, replyTarget, clearReplyTarget]
  );

  const voice = useVoiceRecorder({
    connected: connected && chatContextReady,
    holdReleaseBehavior: 'review',
    onSendRequested: (p) => sendVoice(p),
  });

  /** Always include `recording`: `chromeVisible` alone stays false for ~VOICE_HOLD_COMMIT_MS on hold, which hid the whole recording bar. */
  const voiceChromeOpen =
    voice.phase === 'recording' ||
    voice.phase === 'paused' ||
    voice.phase === 'preview' ||
    voice.chromeVisible;

  /** Reserve space under the community sheet = full footer column (composer + reply + attach + voice). */
  const communityTypingReserve = useMemo(() => {
    const measured = communityFooterHeight;
    const replyPad = replyTarget ? 52 : 0;
    const quickPad = quickAttachOpen ? 50 : 0;
    const voicePad = voiceChromeOpen ? 80 : 0;
    const fallback = Math.round(56 + composerBottomInset + replyPad + quickPad + voicePad);
    const base = measured > 0 ? measured : fallback;
    return base + 6;
  }, [
    communityFooterHeight,
    composerBottomInset,
    replyTarget,
    quickAttachOpen,
    voiceChromeOpen,
  ]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sessionError) {
        if (onGoHome) {
          onGoHome();
          return true;
        }
        return false;
      }
      if (settingsVisible) {
        setSettingsVisible(false);
        return true;
      }
      if (imageViewer != null && imageViewer.imageUrl) {
        setImageViewer(null);
        return true;
      }
      if (translationPanel) {
        setTranslationPanel(null);
        return true;
      }
      if (translatePickerFor != null || translatePickerMode === 'preferences') {
        setTranslatePickerFor(null);
        setTranslatePickerMode('message');
        return true;
      }
      if (contextMenu) {
        setContextMenu(null);
        return true;
      }
      if (communityContextOpen) {
        setCommunityContextOpen(false);
        return true;
      }
      if (quickAttachOpen) {
        setQuickAttachOpen(false);
        return true;
      }
      if (voiceChromeOpen) {
        void voice.discardSession();
        return true;
      }
      if (replyTarget) {
        clearReplyTarget();
        return true;
      }
      if (onGoHome) {
        onGoHome();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [
    sessionError,
    settingsVisible,
    imageViewer,
    translationPanel,
    translatePickerFor,
    translatePickerMode,
    contextMenu,
    communityContextOpen,
    quickAttachOpen,
    voiceChromeOpen,
    replyTarget,
    onGoHome,
    voice.discardSession,
    clearReplyTarget,
  ]);

  const sendImageFlow = useCallback(
    async (mode: 'library' | 'camera') => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;

      const picked = await pickImageAsset(mode);
      if (!picked) {
        return;
      }

      const clientUploadId = Crypto.randomUUID();
      const tempId = `pending-img-${clientUploadId}`;
      const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;

      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          sentAt: Date.now(),
          kind: 'image_pending',
          localPreviewUri: picked.uri,
          width: picked.width,
          height: picked.height,
          clientUploadId,
          uploadStatus: 'uploading',
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);

      try {
        const uploaded = await compressAndUploadPickedImage(
          picked.uri,
          picked.width,
          picked.height
        );
        const msg = await postMessage(uid, cid, {
          type: 'image',
          mediaUrl: uploaded.publicUrl,
          mimeType: uploaded.contentType,
          width: uploaded.width,
          height: uploaded.height,
          clientUploadId,
          ...(replyTarget ? { replyToMessageId: replyTarget.messageId } : {}),
        });
        setMessages((prev) => mergeServerMessage(prev, msg));
        clearReplyTarget();
      } catch (e) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId && m.kind === 'image_pending'
              ? { ...m, uploadStatus: 'failed' as const }
              : m
          )
        );
        const m = e instanceof Error ? e.message : String(e);
        if (m === 'R2_NOT_CONFIGURED') {
          Alert.alert('Images need R2', 'Configure R2_* in server/.env to upload images.');
        } else {
          Alert.alert('Image failed', m);
        }
      }
    },
    [userId, chatId, replyTarget, clearReplyTarget]
  );

  const sendVideoFlow = useCallback(async () => {
    const uid = userId;
    const cid = chatId;
    if (!uid || !cid) return;

    const picked = await pickVideoFromLibrary();
    if (!picked) {
      return;
    }

    const clientUploadId = Crypto.randomUUID();
    const tempId = `pending-vid-${clientUploadId}`;
    const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;

    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        sentAt: Date.now(),
        kind: 'video_pending',
        localPreviewUri: picked.uri,
        width: picked.width,
        height: picked.height,
        durationMs: picked.durationMs,
        clientUploadId,
        uploadStatus: 'uploading',
        ...(pendingReply ? { replyTo: pendingReply } : {}),
      },
    ]);

    try {
      const uploaded = await uploadPickedVideo(picked);
      const msg = await postMessage(uid, cid, {
        type: 'video',
        mediaUrl: uploaded.publicUrl,
        mimeType: uploaded.contentType,
        width: picked.width,
        height: picked.height,
        durationMs: picked.durationMs,
        clientUploadId,
        ...(replyTarget ? { replyToMessageId: replyTarget.messageId } : {}),
      });
      setMessages((prev) => mergeServerMessage(prev, msg));
      clearReplyTarget();
    } catch (e) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId && m.kind === 'video_pending'
            ? { ...m, uploadStatus: 'failed' as const }
            : m
        )
      );
      const m = e instanceof Error ? e.message : String(e);
      if (m === 'R2_NOT_CONFIGURED') {
        Alert.alert('Video needs R2', 'Configure R2_* in server/.env to upload videos.');
      } else {
        Alert.alert('Video failed', m);
      }
    }
  }, [userId, chatId, replyTarget, clearReplyTarget]);

  const onSelectTool = useCallback(
    (id: string) => {
      setQuickAttachOpen(false);
      if (id === 'gallery') {
        void sendImageFlow('library');
        return;
      }
      if (id === 'photo') {
        void sendImageFlow('camera');
        return;
      }
      if (id === 'video') {
        void sendVideoFlow();
        return;
      }
    },
    [sendImageFlow, sendVideoFlow]
  );

  const scrollToMessageId = useCallback(
    async (id: string) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;

      const scrollOnce = (index: number) => {
        const list = Platform.OS === 'web' ? listRef.current : listRefNative.current;
        list?.scrollToIndex({
          index,
          animated: true,
          viewPosition: 0.35,
        });
      };

      let merged = messagesRef.current;
      let index = merged.findIndex((m) => m.id === id);
      let loads = 0;
      while (index < 0 && loads < 14) {
        loads += 1;
        const oldest = merged[0];
        if (!oldest?.id) break;
        let older: ServerMessage[];
        try {
          older = await fetchMessages(uid, cid, { limit: 100, before: oldest.id });
        } catch {
          break;
        }
        if (!older.length) break;
        const seen = new Set(merged.map((m) => m.id));
        merged = [...older.filter((m) => !seen.has(m.id)), ...merged];
        messagesRef.current = merged;
        setMessages(merged);
        index = merged.findIndex((m) => m.id === id);
      }

      if (index < 0) {
        Alert.alert(
          'Message',
          'Could not find that message. It may have been removed or is outside the loaded history.'
        );
        return;
      }
      scrollOnce(index);
    },
    [userId, chatId]
  );

  const onScrollToIndexFailed = useCallback(
    (info: { averageItemLength: number; index: number }) => {
      const avg = info.averageItemLength > 0 ? info.averageItemLength : 140;
      const list = Platform.OS === 'web' ? listRef.current : listRefNative.current;
      list?.scrollToOffset({
        offset: Math.max(0, info.index * avg - 80),
        animated: true,
      });
    },
    []
  );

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
    if (Platform.OS === 'web') {
      listRef.current?.scrollToEnd({ animated: true });
    } else {
      listRefNative.current?.scrollToEnd({ animated: true });
    }
  }, []);

  const onListContentSizeChange = useCallback(() => {
    if (!nearBottomRef.current) return;
    if (Platform.OS === 'web') {
      listRef.current?.scrollToEnd({ animated: false });
    } else {
      listRefNative.current?.scrollToEnd({ animated: false });
    }
  }, []);

  /** Keep latest messages in view when the keyboard opens (native; avoids composer covering tail). */
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const eventName = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const sub = Keyboard.addListener(eventName, () => {
      if (!nearBottomRef.current) return;
      listRefNative.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, []);

  const openMessageContextMenu = useCallback((item: ChatListMessage, pageX: number, pageY: number) => {
    setContextMenu({ item, x: pageX, y: pageY });
  }, []);

  const openNativeMessageContextMenu = useCallback(
    (item: ChatListMessage) => {
      const x = Math.max(12, windowWidth / 2 - 96);
      const y = Math.max(48, Math.min(windowHeight * 0.22, windowHeight - 240));
      setContextMenu({ item, x, y });
    },
    [windowWidth, windowHeight]
  );

  const menuItem = contextMenu?.item ?? null;
  const onMenuCopy = useCallback(() => {
    if (!menuItem) return;
    const s = clipboardTextForCopy(menuItem);
    if (!s) {
      Alert.alert('Copy', 'Nothing to copy for this message.');
      return;
    }
    void Clipboard.setStringAsync(s).catch(() => {
      Alert.alert('Copy', 'Could not copy to the clipboard.');
    });
  }, [menuItem]);
  const onMenuReply = useCallback(() => {
    if (!menuItem || !userId) return;
    setReplyTarget(buildReplyTargetFromMessage(menuItem, userId));
  }, [menuItem, setReplyTarget, userId]);
  const onMenuTranslate = useCallback(() => {
    if (!menuItem) return;
    const cached = translations[menuItem.id];
    if (cached) {
      setTranslationPanel({
        originalText: messagePlainTextForTranslate(menuItem) || '',
        translatedText: cached.text,
        languageLabel: cached.lang,
      });
      return;
    }
    setTranslatePickerMode('message');
    setTranslatePickerFor(menuItem);
  }, [menuItem, translations]);
  const onMenuDeleteEveryone = useCallback(() => {
    if (!menuItem || !userId || !chatId) return;
    void (async () => {
      try {
        const tombstone = await deleteMessage(userId, chatId, menuItem.id);
        setMessages((prev) => prev.map((m) => (m.id === menuItem.id ? tombstone : m)));
      } catch (e) {
        Alert.alert('Delete failed', e instanceof Error ? e.message : String(e));
      }
    })();
  }, [chatId, menuItem, userId]);

  const primaryMessageActions = useMessageActions({
    canTranslate: Boolean(menuItem && messagePlainTextForTranslate(menuItem)),
    translatedAlready: Boolean(menuItem && translations[menuItem.id]),
    onCopy: onMenuCopy,
    onReply: onMenuReply,
    onTranslate: onMenuTranslate,
    onDelete: menuItem && canDeleteForEveryone(menuItem, userId) ? onMenuDeleteEveryone : undefined,
  });

  const contextMenuItems = useMemo(() => {
    if (!menuItem) return [];
    if (isPendingChatMessage(menuItem)) {
      return [
        ...primaryMessageActions,
        {
          key: 'remove',
          label: 'Remove',
          destructive: true,
          onPress: () => setMessages((prev) => prev.filter((m) => m.id !== menuItem.id)),
        },
      ];
    }
    return primaryMessageActions;
  }, [menuItem, primaryMessageActions]);

  const persistTranslationPrefs = useCallback(
    async (next: { targetLang: string; autoTranslateEnabled: boolean }) => {
      if (!userId) return;
      try {
        await saveTranslationPrefs(userId, next);
      } catch (e) {
        console.warn('[translation prefs] save', e);
      }
    },
    [userId]
  );

  const toggleChatTranslation = useCallback(() => {
    if (!userId) {
      Alert.alert('Translate', 'Sign in to use translation.');
      return;
    }
    setAutoTranslateEnabled((prev) => {
      const next = !prev;
      void persistTranslationPrefs({ targetLang: preferredLangCode, autoTranslateEnabled: next });
      return next;
    });
  }, [userId, preferredLangCode, persistTranslationPrefs]);

  const openTranslationLanguageFromHeader = useCallback(() => {
    setTranslatePickerMode('preferences');
    setTranslatePickerFor(null);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: ChatListMessage }) => {
      const t = new Date(item.sentAt);
      const time = formatBubbleTime(t);
      const isOutgoing = isOutgoingChatMessage(item, userId);
      const bubbleSkin = isOutgoing ? styles.bubbleOutgoing : styles.bubbleIncoming;
      const bubbleShadow =
        Platform.OS === 'web'
          ? isOutgoing
            ? styles.bubbleShadowWebOutgoing
            : styles.bubbleShadowWebIncoming
          : isOutgoing
            ? styles.bubbleShadowNativeOutgoing
            : styles.bubbleShadowNativeIncoming;
      const isRichMediaKind =
        item.kind === 'image' ||
        item.kind === 'image_pending' ||
        item.kind === 'video' ||
        item.kind === 'video_pending' ||
        item.kind === 'voice' ||
        item.kind === 'voice_pending';
      const quoted =
        'replyTo' in item && item.replyTo && typeof item.replyTo.messageId === 'string'
          ? item.replyTo
          : undefined;
      const isVoiceKind = item.kind === 'voice' || item.kind === 'voice_pending';
      const voiceInitial =
        chatMessageAuthorLabel(item, userId).trim().charAt(0).toUpperCase() || '?';
      const timeOverlayVariant = isOutgoing ? 'outgoing' : 'incoming';
      const senderName = chatMessageAuthorLabel(item, userId);
      const senderInitial = senderName.trim().charAt(0).toUpperCase() || '?';
      const senderAvatarUrl = 'senderAvatarUrl' in item ? item.senderAvatarUrl : undefined;
      const translatedText = translations[item.id]?.text?.trim() || '';
      const incomingBubbleMax = Math.max(120, bubbleLayoutMax - 44);
      const editedAtValue = (item as { editedAt?: unknown }).editedAt;
      const isEdited =
        (typeof editedAtValue === 'number' && editedAtValue > 0) ||
        (item as { isEdited?: boolean }).isEdited === true ||
        (item as { status?: string }).status === 'edited';
      /** Pending rows only use uploading | failed; overlay time once server media exists. */
      const showTimeOnMedia = item.kind === 'image' || item.kind === 'video';
      const isTextMessage =
        item.kind !== 'image' &&
        item.kind !== 'image_pending' &&
        item.kind !== 'video' &&
        item.kind !== 'video_pending' &&
        item.kind !== 'voice' &&
        item.kind !== 'voice_pending' &&
        item.kind !== 'deleted';
      /** Quoted text bubbles get footer meta row (prevents cramped inline timestamp clipping). */
      const showInlineTextMeta = isTextMessage && !quoted;
      /** Tombstones already render time inline with the body; avoid a second meta row. */
      const showListMeta =
        !showTimeOnMedia && !isVoiceKind && (!isTextMessage || !showInlineTextMeta) && item.kind !== 'deleted';
      const voiceTone = isOutgoing ? 'outgoing' : 'incoming';
      const webContextMenuProps =
        Platform.OS === 'web'
          ? {
              onContextMenu: (
                e: {
                  preventDefault?: () => void;
                  nativeEvent: { pageX: number; pageY: number };
                }
              ) => {
                e.preventDefault?.();
                openMessageContextMenu(item, e.nativeEvent.pageX, e.nativeEvent.pageY);
              },
            }
          : {};
      const isEddieAgent = item.kind === 'text' && item.senderId === EDDIE_AGENT_ID && !isOutgoing;
      const isGhostAgent = item.kind === 'text' && item.senderId === GHOST_AGENT_ID && !isOutgoing;
      if (isEddieAgent || isGhostAgent) {
        const AgentIcon = isGhostAgent ? Ghost : Sparkles;
        const agentTitle = isGhostAgent ? 'Ghost Security' : 'Eddie Companion';
        const chartPayload = parseAgentChartPayload(item.text || '');
        const compactAgentChart = windowWidth <= 420;
        const resolvedChartSize =
          chartPayload.chart?.size ||
          (compactAgentChart ? 'small' : 'normal');
        return (
          <View style={styles.agentMessageRow}>
            <View
              style={[
                styles.agentMessageCard,
                darkMode
                  ? isGhostAgent
                    ? styles.agentGhostCard
                    : styles.agentEddieCard
                  : isGhostAgent
                    ? styles.agentGhostCardLight
                    : styles.agentEddieCardLight,
              ]}
            >
              <View style={styles.agentMessageHead}>
                <View style={styles.agentMessageIdentity}>
                  <View
                    style={[
                      styles.agentMessageIconWrap,
                      isGhostAgent
                        ? darkMode
                          ? styles.agentMessageIconWrapGhost
                          : styles.agentMessageIconWrapGhostLight
                        : darkMode
                          ? styles.agentMessageIconWrapEddie
                          : styles.agentMessageIconWrapEddieLight,
                    ]}
                  >
                    <AgentIcon
                      size={14}
                      color={isGhostAgent ? (darkMode ? '#fecaca' : '#7f1d1d') : darkMode ? '#bae6fd' : '#0c4a6e'}
                      strokeWidth={2.3}
                    />
                  </View>
                  <Text
                    style={[
                      styles.agentMessageTitle,
                      isGhostAgent && styles.agentMessageTitleGhost,
                      !darkMode && styles.agentMessageTitleLight,
                      !darkMode && isGhostAgent && styles.agentMessageTitleGhostLight,
                    ]}
                  >
                    {agentTitle}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.agentMessageTime,
                    isGhostAgent && styles.agentMessageTimeGhost,
                    !darkMode && styles.agentMessageTimeLight,
                    !darkMode && isGhostAgent && styles.agentMessageTimeGhostLight,
                  ]}
                >
                  {time}
                </Text>
              </View>
              {!!chartPayload.plainText ? (
                <Text
                  style={[
                    styles.agentMessageBody,
                    isGhostAgent && styles.agentMessageBodyGhost,
                    !darkMode && styles.agentMessageBodyLight,
                    !darkMode && isGhostAgent && styles.agentMessageBodyGhostLight,
                  ]}
                >
                  {chartPayload.plainText}
                </Text>
              ) : null}
              {chartPayload.chart ? (
                <AgentChartCard
                  title={chartPayload.chart.title}
                  labels={chartPayload.chart.labels}
                  values={chartPayload.chart.values}
                  tone={isGhostAgent ? 'ghost' : 'eddie'}
                  chartType={chartPayload.chart.chartType}
                  size={resolvedChartSize}
                  lightMode={!darkMode}
                />
              ) : null}
            </View>
          </View>
        );
      }
      return (
        <View style={styles.messageRowColumn}>
          <View style={[styles.bubbleRow, isOutgoing && styles.bubbleRowOutgoing]}>
            {!isOutgoing ? (
              <View style={styles.incomingMessageRow}>
                {senderAvatarUrl ? (
                  <Image source={{ uri: senderAvatarUrl }} style={styles.rowAvatar} />
                ) : (
                  <View style={[styles.rowAvatar, styles.rowAvatarFallback]}>
                    <Text style={styles.rowAvatarFallbackText}>{senderInitial}</Text>
                  </View>
                )}
                <View style={styles.incomingBubbleWrap}>
                  <Text style={styles.senderNameTop} numberOfLines={1}>
                    {senderName}
                  </Text>
                  <Pressable
                    style={[
                      styles.bubbleOuter,
                      {
                        maxWidth: incomingBubbleMax,
                      },
                    ]}
                    delayLongPress={Platform.OS === 'web' ? undefined : 220}
                    onLongPress={
                      Platform.OS === 'web' ? undefined : () => openNativeMessageContextMenu(item)
                    }
                    {...webContextMenuProps}
                  >
                    <SwipeableMessageBubble
                      onQuickReply={() => applyQuickReply(item)}
                      doubleTapEnabled={!isRichMediaKind}
                      /** Pan + inner play/seek fight on native; bubble can look like it vanishes under clip. */
                      swipeEnabled={!isVoiceKind}
                      disabled={item.kind === 'deleted'}
                      onTripleTapTranslate={
                        userId &&
                        autoTranslateEnabled &&
                        messagePlainTextForTranslate(item)
                          ? () => {
                              void translateMessageIntoPreferredLang(item, { force: true });
                            }
                          : undefined
                      }
                    >
                      <View style={styles.bubbleShell}>
                        <View
                          style={[
                            styles.bubble,
                            bubbleSkin,
                            { maxWidth: incomingBubbleMax },
                            bubbleShadow,
                          ]}
                        >
                          {quoted ? (
                            <MessageInlineReply
                              reply={quoted}
                              currentUserId={userId}
                              onPressOrig={() => void scrollToMessageId(quoted.messageId)}
                              bubbleVariant="incoming"
                              dense={isVoiceKind}
                            />
                          ) : null}
                          {item.kind === 'deleted' ? (
                            <Text style={styles.bubbleText}>
                              <Text style={styles.deletedBubbleBody}>
                                {item.text?.trim() ? item.text : 'This message was deleted'}
                              </Text>
                              <Text style={styles.deletedTombstoneMeta}>
                                {`\u00A0\u00A0`}
                                {time}
                              </Text>
                            </Text>
                          ) : item.kind === 'voice' ? (
                            <VoiceMessageBubble
                              messageId={item.id}
                              mediaUrl={item.mediaUrl}
                              audioBase64={item.audioBase64}
                              mimeType={item.mimeType}
                              durationMs={item.durationMs}
                              senderInitial={voiceInitial}
                              sentTimeLabel={time}
                              tone={voiceTone}
                              fillWidth={!!quoted}
                            />
                          ) : item.kind === 'voice_pending' ? (
                            <View>
                              <VoiceMessageBubble
                                messageId={item.id}
                                mediaUrl={item.playUri}
                                mimeType={item.mimeType}
                                durationMs={item.durationMs}
                                senderInitial={voiceInitial}
                                sentTimeLabel={time}
                                tone={voiceTone}
                                fillWidth={!!quoted}
                              />
                              {item.uploadStatus === 'uploading' ? (
                                <Text style={styles.uploadingHint}>Sending voice…</Text>
                              ) : null}
                              {item.uploadStatus === 'failed' ? (
                                <Text style={styles.imageFail}>Could not send voice — try again.</Text>
                              ) : null}
                            </View>
                          ) : item.kind === 'image_pending' ? (
                            <View>
                              <ImageMessageBubble
                                uri={item.localPreviewUri}
                                width={item.width}
                                height={item.height}
                                maxWidth={bubbleMediaMaxW}
                                maxHeight={bubbleMediaMaxH}
                                timeOverlay={showTimeOnMedia ? time : undefined}
                                timeOverlayVariant={timeOverlayVariant}
                                sendingOverlay={item.uploadStatus === 'uploading'}
                                onOpen={
                                  item.uploadStatus !== 'uploading'
                                    ? () =>
                                        setImageViewer({
                                          imageUrl: item.localPreviewUri,
                                          thumbnailUrl: item.localPreviewUri,
                                          messageId: item.id,
                                          senderName: chatMessageAuthorLabel(item, userId),
                                          createdAt: item.sentAt,
                                        })
                                    : undefined
                                }
                                onQuickReplyDoubleTap={
                                  item.uploadStatus !== 'uploading'
                                    ? () => applyQuickReply(item)
                                    : undefined
                                }
                              />
                              {item.uploadStatus === 'failed' ? (
                                <Text style={styles.imageFail}>Could not send — open + to try again.</Text>
                              ) : null}
                            </View>
                          ) : item.kind === 'video_pending' ? (
                            <View>
                              <VideoMessageBubble
                                uri={item.localPreviewUri}
                                width={item.width}
                                height={item.height}
                                maxWidth={bubbleMediaMaxW}
                                maxHeight={bubbleMediaMaxH}
                                timeOverlay={showTimeOnMedia ? time : undefined}
                                timeOverlayVariant={timeOverlayVariant}
                                sendingOverlay={item.uploadStatus === 'uploading'}
                              />
                              {item.uploadStatus === 'failed' ? (
                                <Text style={styles.imageFail}>Could not send video — try again from +.</Text>
                              ) : null}
                            </View>
                          ) : item.kind === 'video' ? (
                            <VideoMessageBubble
                              uri={item.mediaUrl}
                              width={item.width}
                              height={item.height}
                              maxWidth={bubbleMediaMaxW}
                              maxHeight={bubbleMediaMaxH}
                              timeOverlay={showTimeOnMedia ? time : undefined}
                              timeOverlayVariant={timeOverlayVariant}
                            />
                          ) : item.kind === 'image' ? (
                            <ImageMessageBubble
                              uri={item.thumbnailUrl || item.mediaUrl}
                              width={item.width}
                              height={item.height}
                              maxWidth={bubbleMediaMaxW}
                              maxHeight={bubbleMediaMaxH}
                              timeOverlay={showTimeOnMedia ? time : undefined}
                              timeOverlayVariant={timeOverlayVariant}
                              onOpen={() =>
                                setImageViewer({
                                  imageUrl: item.mediaUrl,
                                  thumbnailUrl: item.thumbnailUrl,
                                  messageId: item.id,
                                  senderName: chatMessageAuthorLabel(item, userId),
                                  createdAt: item.sentAt,
                                })
                              }
                              onQuickReplyDoubleTap={() => applyQuickReply(item)}
                            />
                          ) : item.kind === 'poll' ? (
                            <PollMessageCard
                              poll={item.poll}
                              onVote={(optionId) => {
                                if (!userId || !chatId) return;
                                void (async () => {
                                  try {
                                    const updated = await votePoll(userId, chatId, item.poll.pollId, optionId);
                                    setMessages((prev) => mergeServerMessage(prev, updated));
                                  } catch (e) {
                                    Alert.alert('Poll vote failed', e instanceof Error ? e.message : String(e));
                                  }
                                })();
                              }}
                              disabled={!connected}
                            />
                          ) : (
                            <MessageBubble
                              text={item.text}
                              time={time}
                              isOutgoing={false}
                              edited={isEdited}
                              showInlineMeta={showInlineTextMeta}
                              textStyle={[styles.bubbleText, styles.bubbleTextIncoming]}
                              metaIncomingColor={CHAT_BUBBLE.metaIncoming}
                              metaOutgoingColor={CHAT_BUBBLE.metaOutgoing}
                            />
                          )}
                          {showListMeta ? <Text style={[styles.meta, styles.metaIncoming]}>{time}</Text> : null}
                        </View>
                      </View>
                    </SwipeableMessageBubble>
                  </Pressable>
                  {translatedText ? (
                    <View style={[styles.translatedCard, styles.translatedCardIncoming]}>
                      <Text style={styles.translatedText}>{translatedText}</Text>
                      <Text style={styles.translatedBy}>Translated by Circle</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : (
            <Pressable
              style={[
                styles.bubbleOuter,
                isOutgoing && styles.bubbleOuterOutgoing,
                { maxWidth: bubbleLayoutMax },
              ]}
              delayLongPress={Platform.OS === 'web' ? undefined : 220}
              onLongPress={
                Platform.OS === 'web' ? undefined : () => openNativeMessageContextMenu(item)
              }
              {...webContextMenuProps}
            >
            <SwipeableMessageBubble
              onQuickReply={() => applyQuickReply(item)}
              doubleTapEnabled={!isRichMediaKind}
              /** Pan + inner play/seek fight on native; bubble can look like it vanishes under clip. */
              swipeEnabled={!isVoiceKind}
              disabled={item.kind === 'deleted'}
              onTripleTapTranslate={
                userId &&
                autoTranslateEnabled &&
                messagePlainTextForTranslate(item)
                  ? () => {
                      void translateMessageIntoPreferredLang(item, { force: true });
                    }
                  : undefined
              }
            >
              <View
                style={[styles.bubbleShell, isOutgoing && styles.bubbleShellOutgoing]}
              >
                {isOutgoing ? (
                  <View style={styles.outgoingTail} pointerEvents="none" />
                ) : null}
                <View
                  style={[
                  styles.bubble,
                  bubbleSkin,
                  { maxWidth: bubbleLayoutMax },
                  bubbleShadow,
                  ]}
                >
              {quoted ? (
                <MessageInlineReply
                  reply={quoted}
                  currentUserId={userId}
                  onPressOrig={() => void scrollToMessageId(quoted.messageId)}
                  bubbleVariant={isOutgoing ? 'outgoing' : 'incoming'}
                  dense={isVoiceKind}
                />
              ) : null}
              {item.kind === 'deleted' ? (
                <Text style={styles.bubbleText}>
                  <Text
                    style={[
                      styles.deletedBubbleBody,
                      isOutgoing && styles.deletedBubbleBodyOutgoing,
                    ]}
                  >
                    {item.text?.trim() ? item.text : 'This message was deleted'}
                  </Text>
                  <Text
                    style={[
                      styles.inlineMeta,
                      isOutgoing ? styles.deletedTombstoneMetaOutgoing : styles.deletedTombstoneMeta,
                    ]}
                  >
                    {`\u00A0\u00A0`}
                    {time}
                  </Text>
                </Text>
              ) : item.kind === 'voice' ? (
                <VoiceMessageBubble
                  messageId={item.id}
                  mediaUrl={item.mediaUrl}
                  audioBase64={item.audioBase64}
                  mimeType={item.mimeType}
                  durationMs={item.durationMs}
                  senderInitial={voiceInitial}
                  sentTimeLabel={time}
                  tone={voiceTone}
                  fillWidth={!!quoted}
                />
              ) : item.kind === 'voice_pending' ? (
                <View>
                  <VoiceMessageBubble
                    messageId={item.id}
                    mediaUrl={item.playUri}
                    mimeType={item.mimeType}
                    durationMs={item.durationMs}
                    senderInitial={voiceInitial}
                    sentTimeLabel={time}
                    tone={voiceTone}
                    fillWidth={!!quoted}
                  />
                  {item.uploadStatus === 'uploading' ? (
                    <Text style={styles.uploadingHint}>Sending voice…</Text>
                  ) : null}
                  {item.uploadStatus === 'failed' ? (
                    <Text style={styles.imageFail}>Could not send voice — try again.</Text>
                  ) : null}
                </View>
              ) : item.kind === 'image_pending' ? (
                <View>
                  <ImageMessageBubble
                    uri={item.localPreviewUri}
                    width={item.width}
                    height={item.height}
                    maxWidth={bubbleMediaMaxW}
                    maxHeight={bubbleMediaMaxH}
                    timeOverlay={showTimeOnMedia ? time : undefined}
                    timeOverlayVariant={timeOverlayVariant}
                    sendingOverlay={item.uploadStatus === 'uploading'}
                    onOpen={
                      item.uploadStatus !== 'uploading'
                        ? () =>
                            setImageViewer({
                              imageUrl: item.localPreviewUri,
                              thumbnailUrl: item.localPreviewUri,
                              messageId: item.id,
                              senderName: chatMessageAuthorLabel(item, userId),
                              createdAt: item.sentAt,
                            })
                        : undefined
                    }
                    onQuickReplyDoubleTap={
                      item.uploadStatus !== 'uploading'
                        ? () => applyQuickReply(item)
                        : undefined
                    }
                  />
                  {item.uploadStatus === 'failed' ? (
                    <Text style={styles.imageFail}>Could not send — open + to try again.</Text>
                  ) : null}
                </View>
              ) : item.kind === 'video_pending' ? (
                <View>
                  <VideoMessageBubble
                    uri={item.localPreviewUri}
                    width={item.width}
                    height={item.height}
                    maxWidth={bubbleMediaMaxW}
                    maxHeight={bubbleMediaMaxH}
                    timeOverlay={showTimeOnMedia ? time : undefined}
                    timeOverlayVariant={timeOverlayVariant}
                    sendingOverlay={item.uploadStatus === 'uploading'}
                  />
                  {item.uploadStatus === 'failed' ? (
                    <Text style={styles.imageFail}>Could not send video — try again from +.</Text>
                  ) : null}
                </View>
              ) : item.kind === 'video' ? (
                <VideoMessageBubble
                  uri={item.mediaUrl}
                  width={item.width}
                  height={item.height}
                  maxWidth={bubbleMediaMaxW}
                  maxHeight={bubbleMediaMaxH}
                  timeOverlay={showTimeOnMedia ? time : undefined}
                  timeOverlayVariant={timeOverlayVariant}
                />
              ) : item.kind === 'image' ? (
                <ImageMessageBubble
                  uri={item.thumbnailUrl || item.mediaUrl}
                  width={item.width}
                  height={item.height}
                  maxWidth={bubbleMediaMaxW}
                  maxHeight={bubbleMediaMaxH}
                  timeOverlay={showTimeOnMedia ? time : undefined}
                  timeOverlayVariant={timeOverlayVariant}
                  onOpen={() =>
                    setImageViewer({
                      imageUrl: item.mediaUrl,
                      thumbnailUrl: item.thumbnailUrl,
                      messageId: item.id,
                      senderName: chatMessageAuthorLabel(item, userId),
                      createdAt: item.sentAt,
                    })
                  }
                  onQuickReplyDoubleTap={() => applyQuickReply(item)}
                />
              ) : item.kind === 'poll' ? (
                <PollMessageCard
                  poll={item.poll}
                  onVote={(optionId) => {
                    if (!userId || !chatId) return;
                    void (async () => {
                      try {
                        const updated = await votePoll(userId, chatId, item.poll.pollId, optionId);
                        setMessages((prev) => mergeServerMessage(prev, updated));
                      } catch (e) {
                        Alert.alert('Poll vote failed', e instanceof Error ? e.message : String(e));
                      }
                    })();
                  }}
                  disabled={!connected}
                />
              ) : (
                <>
                  <MessageBubble
                    text={item.text}
                    time={time}
                    isOutgoing={isOutgoing}
                    edited={isEdited}
                    showInlineMeta={showInlineTextMeta}
                    textStyle={[
                      styles.bubbleText,
                      isOutgoing ? styles.bubbleTextOutgoing : styles.bubbleTextIncoming,
                    ]}
                    metaIncomingColor={CHAT_BUBBLE.metaIncoming}
                    metaOutgoingColor={CHAT_BUBBLE.metaOutgoing}
                  />
                  {translatedText ? (
                    <View style={[styles.translatedCard, styles.translatedCardOutgoing]}>
                      <Text style={styles.translatedText}>{translatedText}</Text>
                      <Text style={styles.translatedBy}>Translated by Circle</Text>
                    </View>
                  ) : null}
                </>
              )}
              {showListMeta ? (
                <Text
                  style={[
                    styles.meta,
                    isOutgoing && styles.metaAlignEnd,
                    isOutgoing ? styles.metaOutgoing : styles.metaIncoming,
                  ]}
                >
                  {time}
                </Text>
              ) : null}
                </View>
              </View>
            </SwipeableMessageBubble>
            </Pressable>
            )}
          </View>
        </View>
      );
    },
    [
      userId,
      applyQuickReply,
      scrollToMessageId,
      bubbleLayoutMax,
      bubbleMediaMaxW,
      bubbleMediaMaxH,
      translations,
      openMessageContextMenu,
      openNativeMessageContextMenu,
      autoTranslateEnabled,
      translateMessageIntoPreferredLang,
    ]
  );

  const keyExtractor = useCallback((item: ChatListMessage) => item.id, []);

  const mediaUploading = useMemo(
    () =>
      messages.some(
        (m) =>
          (m.kind === 'image_pending' ||
            m.kind === 'video_pending' ||
            m.kind === 'voice_pending') &&
          m.uploadStatus === 'uploading'
      ),
    [messages]
  );

  const listPadding = useMemo(
    () => ({
      paddingVertical: 10,
      paddingHorizontal: 10,
      flexGrow: 1,
      paddingBottom: LIST_TAIL_PADDING + FLOATING_COMPOSER_SPACE + composerBottomInset,
    }),
    [composerBottomInset]
  );

  const onOpenTools = useCallback(() => {
    setQuickAttachOpen((v) => !v);
  }, []);

  if (sessionError) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <StatusBar style="dark" />
        <View style={styles.sessionErr}>
          <Text style={styles.sessionErrTitle}>Could not start session</Text>
          <Text style={styles.sessionErrBody}>{sessionError}</Text>
          <Text style={styles.sessionErrHint}>
            Is the Circle server running on {circleApiBaseUrl()}?
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (settingsVisible) {
    return (
      <SettingsScreen
        onBack={() => setSettingsVisible(false)}
        darkMode={darkMode}
        onToggleTheme={onToggleTheme}
        onSignOut={onSignOut}
        translationLanguageLabel={preferredLangLabel}
        autoTranslateEnabled={autoTranslateEnabled}
        onOpenTranslationLanguagePicker={() => {
          setTranslatePickerMode('preferences');
          setTranslatePickerFor(null);
        }}
        onToggleAutoTranslate={(enabled) => {
          setAutoTranslateEnabled(enabled);
          void persistTranslationPrefs({
            targetLang: preferredLangCode,
            autoTranslateEnabled: enabled,
          });
        }}
        onOpenYouTab={() => {
          setSettingsVisible(false);
          setActiveTab('you');
          onGoHome?.();
        }}
      />
    );
  }

  return (
    <SafeAreaView style={[styles.safe, darkMode && styles.safeDark]} edges={['top', 'left', 'right']}>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <View style={styles.flex}>
        <View style={[styles.header, darkMode && styles.headerDark]}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Pressable
                style={({ pressed }) => [styles.headerLeadingBtn, pressed && { opacity: 0.65 }]}
                onPress={() => {
                  if (onGoHome) onGoHome();
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Leave chat"
              >
                <ChevronLeft size={26} color={darkMode ? '#cbd5e1' : '#546274'} strokeWidth={2.2} />
              </Pressable>
              <View style={[styles.avatarWrap, darkMode && styles.avatarWrapDark]}>
                {roomAvatarUrl ? (
                  <Image source={{ uri: roomAvatarUrl }} style={styles.headerAvatarImage} />
                ) : (
                  <Text style={[styles.avatarText, darkMode && styles.avatarTextDark]}>{headerAvatarLabel}</Text>
                )}
              </View>
              <Pressable
                style={({ pressed }) => [styles.headerMeta, pressed && styles.headerMetaPressed]}
                onPress={() => setSettingsVisible(true)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${roomTitle} settings`}
              >
                <Text style={[styles.title, darkMode && styles.titleDark]} numberOfLines={1}>
                  {roomTitle}
                </Text>
                {chatMode === 'circle' && roomMemberCount !== null ? (
                  <Text style={[styles.headerSubtitle, darkMode && styles.headerSubtitleDark]} numberOfLines={1}>
                    {formatMemberCount(roomMemberCount)} subscribers
                  </Text>
                ) : (
                  <Text style={[styles.headerSubtitle, darkMode && styles.headerSubtitleDark]} numberOfLines={1}>
                    {connected ? 'online' : connectError || ' '}
                  </Text>
                )}
              </Pressable>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.headerIconBtn,
                  autoTranslateEnabled && (darkMode ? styles.headerTranslateOnDark : styles.headerTranslateOn),
                  pressed && { opacity: 0.65 },
                ]}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={
                  autoTranslateEnabled
                    ? 'Chat translation on. Triple-tap a message to translate. Long press to change target language.'
                    : 'Chat translation off. Tap to turn on, long press to choose target language.'
                }
                onPress={toggleChatTranslation}
                onLongPress={openTranslationLanguageFromHeader}
                delayLongPress={380}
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
              <Pressable
                style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.65 }]}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Search"
              >
                <Search size={20} color={darkMode ? '#cbd5e1' : '#7a8697'} strokeWidth={2.2} />
              </Pressable>
            </View>
          </View>
        </View>

        <KeyboardAvoidingView
          style={styles.chatKeyboardAvoid}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
          keyboardVerticalOffset={0}
        >
          <View style={styles.chatBody}>
            <View style={[styles.listShell, darkMode && styles.listShellDark]}>
              <TiledChatPattern
                baseColor={darkMode ? CHAT_TILE_DARK_BASE_COLOR : CHAT_TILE_BASE_COLOR}
                tileAssetModule={darkMode ? CHAT_DOODLE_DARK_ASSET : undefined}
              />
              {Platform.OS === 'web' ? (
                <RNFlatList
                  ref={listRef}
                  style={styles.list}
                  data={messages}
                  keyExtractor={keyExtractor}
                  renderItem={renderItem}
                  onScrollToIndexFailed={onScrollToIndexFailed}
                  contentContainerStyle={listPadding}
                  onScroll={onListScroll}
                  scrollEventThrottle={100}
                  onContentSizeChange={onListContentSizeChange}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                  ListEmptyComponent={
                    <View style={styles.empty}>
                      <Text style={styles.emptyText}>No messages yet. Say hello.</Text>
                    </View>
                  }
                />
              ) : (
                <GHFlatList
                  ref={listRefNative}
                  style={styles.list}
                  data={messages}
                  keyExtractor={keyExtractor}
                  renderItem={renderItem}
                  onScrollToIndexFailed={onScrollToIndexFailed}
                  contentContainerStyle={listPadding}
                  onScroll={onListScroll}
                  scrollEventThrottle={100}
                  onContentSizeChange={onListContentSizeChange}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                  ListEmptyComponent={
                    <View style={styles.empty}>
                      <Text style={styles.emptyText}>No messages yet. Say hello.</Text>
                    </View>
                  }
                />
              )}
            </View>

            {!communityContextOpen ? (
              <View
                style={[
                  styles.footerColumn,
                  {
                    bottom: 0,
                    paddingBottom: composerBottomInset,
                  },
                ]}
                pointerEvents="box-none"
                onLayout={(e: LayoutChangeEvent) => {
                  setCommunityFooterHeight(e.nativeEvent.layout.height);
                }}
              >
                {quickAttachOpen ? (
                  <View style={styles.quickAttachMenu}>
                    <Pressable
                      onPress={() => onSelectTool('gallery')}
                      style={({ pressed }) => [styles.quickAttachBtn, pressed && styles.quickAttachBtnPressed]}
                      accessibilityRole="button"
                      accessibilityLabel="Open photo library"
                    >
                      <ImageIcon size={15} color="#475569" strokeWidth={2} />
                      <Text style={styles.quickAttachBtnText}>Photos</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => onSelectTool('photo')}
                      style={({ pressed }) => [styles.quickAttachBtn, pressed && styles.quickAttachBtnPressed]}
                      accessibilityRole="button"
                      accessibilityLabel="Open camera"
                    >
                      <Camera size={15} color="#475569" strokeWidth={2} />
                      <Text style={styles.quickAttachBtnText}>Camera</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => onSelectTool('video')}
                      style={({ pressed }) => [styles.quickAttachBtn, pressed && styles.quickAttachBtnPressed]}
                      accessibilityRole="button"
                      accessibilityLabel="Open video picker"
                    >
                      <Film size={15} color="#475569" strokeWidth={2} />
                      <Text style={styles.quickAttachBtnText}>Video</Text>
                    </Pressable>
                  </View>
                ) : null}
                {voiceChromeOpen ? (
                  <View style={styles.voiceChromeAboveComposer} pointerEvents="box-none">
                    <RecordingComposer voice={voice} />
                  </View>
                ) : null}
                <ChatComposer
                  ref={composerRef}
                  value={draft}
                  onChangeText={setDraft}
                  onSend={send}
                  connected={connected && chatContextReady}
                  darkMode={darkMode}
                  replyTarget={replyTarget}
                  onClearReply={clearReplyTarget}
                  onOpenTools={onOpenTools}
                  onStickerPress={onOpenTools}
                  onVoicePressIn={voice.onMicPressIn}
                  onVoicePressOut={voice.onMicPressOut}
                  isRecordingVoice={voice.phase === 'recording' || voice.phase === 'paused'}
                  onOpenVoiceRooms={onOpenVoiceRooms}
                  onCommunityContextPress={() => setCommunityContextOpen(true)}
                />
              </View>
            ) : null}

            {showScrollToBottom && !communityContextOpen ? (
              <Pressable
                onPress={scrollToBottom}
                accessibilityRole="button"
                accessibilityLabel="Scroll to newest messages"
                style={({ pressed }) => [
                  styles.scrollToBottomFab,
                  { bottom: Math.max(110, communityTypingReserve + 16) },
                  pressed && styles.scrollToBottomFabPressed,
                ]}
              >
                <ChevronDown size={20} color="#0f172a" strokeWidth={2.3} />
              </Pressable>
            ) : null}

            <CommunityContextDrawer
              visible={communityContextOpen}
              onClose={() => setCommunityContextOpen(false)}
              typingAreaFromBottom={communityContextOpen ? 0 : communityTypingReserve}
              darkMode={darkMode}
              circleTitle={roomTitle}
              memberCount={chatMode === 'circle' ? roomMemberCount : null}
              userPresence={connected ? 'online' : 'away'}
              encryptionEnabled
              activeEventLabel={chatMode === 'circle' ? 'Community voice · Tonight 7:00' : null}
            />
          </View>
        </KeyboardAvoidingView>
      </View>

      <MessageActionsMenu
        visible={!!contextMenu}
        anchorX={contextMenu?.x ?? 0}
        anchorY={contextMenu?.y ?? 0}
        items={contextMenuItems}
        onClose={() => setContextMenu(null)}
      />
      <TranslationLanguagePicker
        visible={translatePickerMode === 'preferences' || !!translatePickerFor}
        onClose={() => {
          setTranslatePickerFor(null);
          setTranslatePickerMode('message');
        }}
        onSelect={(code, label) => {
          if (translatePickerMode === 'preferences') {
            setPreferredLangCode(code);
            void persistTranslationPrefs({
              targetLang: code,
              autoTranslateEnabled,
            });
            setTranslatePickerMode('message');
            setTranslatePickerFor(null);
            return;
          }
          const row = translatePickerFor;
          if (!row) return;
          void (async () => {
            try {
              const source = messagePlainTextForTranslate(row);
              const uid = userId;
              if (!uid || !source) return;
              const out = await translateText(uid, source, code);
              setTranslations((prev) => ({
                ...prev,
                [row.id]: { text: out.translatedText, lang: label },
              }));
              setTranslationPanel({
                originalText: source,
                translatedText: out.translatedText,
                languageLabel: label,
              });
              setTranslatePickerFor(null);
            } catch (e) {
              Alert.alert('Translate', e instanceof Error ? e.message : String(e));
            }
          })();
        }}
      />
      <TranslationPanel
        visible={!!translationPanel}
        originalText={translationPanel?.originalText ?? ''}
        translatedText={translationPanel?.translatedText ?? ''}
        languageLabel={translationPanel?.languageLabel ?? preferredLangLabel}
        onClose={() => setTranslationPanel(null)}
      />
      <MediaViewer
        visible={imageViewer != null && !!imageViewer.imageUrl}
        imageUrl={imageViewer?.imageUrl ?? ''}
        thumbnailUrl={imageViewer?.thumbnailUrl}
        senderName={imageViewer?.senderName ?? ''}
        createdAt={imageViewer?.createdAt ?? 0}
        messageId={imageViewer?.messageId ?? ''}
        onClose={() => setImageViewer(null)}
        onGoToMessage={(id) => {
          void scrollToMessageId(id);
        }}
        onReply={(id) => {
          setImageViewer(null);
          const hit = messages.find((m) => m.id === id);
          if (hit && userId) {
            setReplyTarget(buildReplyTargetFromMessage(hit, userId));
          } else {
            setReplyTarget({
              messageId: id,
              senderName: 'Photo',
              kind: 'image',
              previewText: '📷 Photo',
            });
          }
        }}
        onReact={(id, emoji) => {
          Alert.alert('Reaction', `${emoji} on message ${id.slice(0, 8)}…`);
        }}
        onStar={(id) => {
          if (starredIds.has(id)) {
            Alert.alert('Starred', 'Already in your starred list for this session.');
            return;
          }
          setStarredIds((prev) => new Set(prev).add(id));
          Alert.alert('Starred', 'Saved locally for this session.');
        }}
        onPin={(_messageId) => {
          Alert.alert('Pin', 'Pinned messages will connect to the server in a future update.');
        }}
        onForward={(_messageId) => {
          Alert.alert('Forward', 'Choose a chat to forward to — coming soon.');
        }}
        onDownload={async (_id, url) => {
          try {
            await downloadChatImage(url, `circle-${Date.now()}.jpg`);
          } catch (e) {
            alertDownloadError(e);
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: CHAT_TILE_BASE_COLOR,
  },
  safeDark: {
    backgroundColor: '#020617',
  },
  flex: {
    flex: 1,
  },
  /** Fills space below header; KeyboardAvoidingView only wraps list + composer. */
  chatKeyboardAvoid: {
    flex: 1,
    minHeight: 0,
  },
  chatBody: {
    flex: 1,
    minHeight: 0,
  },
  footerColumn: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
    zIndex: 8,
    paddingHorizontal: 6,
    backgroundColor: 'transparent',
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0 -4px 20px rgba(15, 23, 42, 0.08)',
        }
      : {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.16,
          shadowRadius: 12,
          elevation: 10,
        }),
  },
  scrollToBottomFab: {
    position: 'absolute',
    right: 18,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.12)',
    zIndex: 9,
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0 6px 18px rgba(15, 23, 42, 0.16)',
        }
      : {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.18,
          shadowRadius: 8,
          elevation: 6,
        }),
  },
  scrollToBottomFabPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  quickAttachMenu: {
    marginHorizontal: 12,
    marginBottom: 2,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#dbe2ea',
  },
  quickAttachBtn: {
    minWidth: 88,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#f1f5f9',
  },
  quickAttachBtnPressed: {
    opacity: 0.72,
  },
  quickAttachBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  voiceChromeAboveComposer: {
    width: '100%',
    marginBottom: 0,
  },
  sessionErr: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  sessionErrTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  sessionErrBody: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 12,
  },
  sessionErrHint: {
    fontSize: 13,
    color: '#94a3b8',
  },
  listShell: {
    flex: 1,
    position: 'relative',
    backgroundColor: CHAT_TILE_BASE_COLOR,
  },
  listShellDark: {
    backgroundColor: CHAT_TILE_DARK_BASE_COLOR,
  },
  list: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(15, 23, 42, 0.12)',
    backgroundColor: '#eef1f3',
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0px 1px 0px rgba(15, 23, 42, 0.04), 0px 8px 24px rgba(15, 23, 42, 0.06)',
        }
      : {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.06,
          shadowRadius: 16,
          elevation: 2,
        }),
  },
  headerDark: {
    backgroundColor: '#000000',
    borderBottomColor: 'rgba(148, 163, 184, 0.24)',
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
  avatarWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#facc15',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 6,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.14)',
  },
  avatarWrapDark: {
    backgroundColor: '#1e293b',
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  headerAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 19,
  },
  avatarText: {
    color: '#1f2937',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  avatarTextDark: {
    color: '#e2e8f0',
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
    borderRadius: 10,
    paddingVertical: 2,
  },
  headerMetaPressed: {
    opacity: 0.7,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
  },
  headerIconBtn: {
    padding: 8,
    borderRadius: 18,
  },
  headerTranslateOn: {
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
  },
  headerTranslateOnDark: {
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: -0.4,
  },
  titleDark: {
    color: '#f8fafc',
  },
  headerSubtitle: {
    marginTop: -2,
    fontSize: 12,
    fontWeight: '500',
    color: '#7b8796',
  },
  headerSubtitleDark: {
    color: '#94a3b8',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 8,
    flexWrap: 'wrap',
  },
  uploadHint: {
    fontSize: 12,
    color: '#22D3EE',
    fontWeight: '600',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotOn: {
    backgroundColor: '#22c55e',
  },
  dotOff: {
    backgroundColor: '#f59e0b',
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  empty: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: '#475569',
    fontWeight: '500',
  },
  messageRowColumn: {
    width: '100%',
    marginBottom: 1,
  },
  bubbleRow: {
    width: '100%',
    alignItems: 'flex-start',
  },
  bubbleRowOutgoing: {
    alignItems: 'flex-end',
  },
  incomingMessageRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  incomingBubbleWrap: {
    flexShrink: 1,
    minWidth: 0,
  },
  rowAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#cbd5e1',
    marginTop: 2,
  },
  rowAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#334155',
  },
  rowAvatarFallbackText: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '800',
  },
  senderNameTop: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '500',
    marginLeft: 4,
    marginBottom: 1,
  },
  bubbleOuter: {
    marginBottom: 4,
    alignSelf: 'flex-start',
    flexShrink: 1,
  },
  bubbleOuterOutgoing: {
    alignSelf: 'flex-end',
  },
  bubbleShell: {
    position: 'relative',
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  bubbleShellOutgoing: {
    alignSelf: 'flex-end',
  },
  /** Small wedge at top-right (outgoing), classic chat shape */
  outgoingTail: {
    position: 'absolute',
    right: -4,
    top: 5,
    width: 0,
    height: 0,
    zIndex: 2,
    borderTopWidth: 4,
    borderTopColor: 'transparent',
    borderBottomWidth: 4,
    borderBottomColor: 'transparent',
    borderLeftWidth: 6,
    borderLeftColor: CHAT_BUBBLE.outgoingBg,
  },
  bubble: {
    overflow: 'hidden',
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingVertical: Math.max(8, CHAT_BUBBLE.padV - 1),
    paddingHorizontal: Math.max(9, CHAT_BUBBLE.padH - 1),
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubbleIncoming: {
    backgroundColor: CHAT_BUBBLE.incomingBg,
    borderColor: CHAT_BUBBLE.incomingBorder,
  },
  bubbleOutgoing: {
    backgroundColor: CHAT_BUBBLE.outgoingBg,
    borderColor: CHAT_BUBBLE.outgoingBorder,
  },
  bubbleShadowWebIncoming: {
    boxShadow:
      '0 1px 0.5px rgba(11, 20, 26, 0.12), 0 1px 1.5px rgba(11, 20, 26, 0.07)',
  },
  bubbleShadowWebOutgoing: {
    boxShadow:
      '0 1px 0.5px rgba(26, 61, 36, 0.12), 0 1px 2px rgba(26, 61, 36, 0.06)',
  },
  bubbleShadowNativeIncoming: {
    shadowColor: '#0b141a',
    shadowOpacity: 0.09,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  bubbleShadowNativeOutgoing: {
    shadowColor: '#1a3d24',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  bubbleText: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    letterSpacing: -0.15,
    maxWidth: '100%',
  },
  translatedCard: {
    marginTop: 1,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 7,
    maxWidth: '100%',
  },
  translatedCardIncoming: {
    alignSelf: 'flex-start',
    backgroundColor: '#f2f2f2',
    borderColor: 'rgba(15, 23, 42, 0.04)',
  },
  translatedCardOutgoing: {
    alignSelf: 'flex-end',
    backgroundColor: '#f2f2f2',
    borderColor: 'rgba(15, 23, 42, 0.04)',
  },
  translatedText: {
    fontSize: 14,
    lineHeight: 21,
    color: '#0f172a',
    fontWeight: '600',
  },
  translatedBy: {
    marginTop: 3,
    fontSize: 11,
    color: '#9ca3af',
    fontWeight: '500',
  },
  bubbleTextIncoming: {
    color: CHAT_BUBBLE.textIncoming,
  },
  bubbleTextOutgoing: {
    color: CHAT_BUBBLE.textOutgoing,
  },
  inlineMeta: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.08,
    fontVariant: ['tabular-nums'],
  },
  uploadingHint: {
    marginTop: 6,
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  imageFail: {
    marginTop: 8,
    fontSize: 12,
    color: '#b91c1c',
    fontWeight: '500',
  },
  meta: {
    marginTop: 5,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.15,
    fontVariant: ['tabular-nums'],
  },
  metaAlignEnd: {
    alignSelf: 'flex-end',
  },
  metaIncoming: {
    color: CHAT_BUBBLE.metaIncoming,
  },
  metaOutgoing: {
    color: CHAT_BUBBLE.metaOutgoing,
  },
  deletedBubbleBody: {
    fontStyle: 'italic',
    color: '#64748B',
  },
  deletedBubbleBodyOutgoing: {
    color: '#64748B',
  },
  deletedTombstoneMeta: {
    color: '#94A3B8',
    fontStyle: 'normal',
  },
  deletedTombstoneMetaOutgoing: {
    color: '#94A3B8',
    fontStyle: 'normal',
  },
  agentMessageRow: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 8,
    marginTop: 2,
  },
  agentMessageCard: {
    width: '100%',
    maxWidth: 760,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  agentEddieCard: {
    backgroundColor: 'rgba(8, 47, 73, 0.16)',
    borderColor: 'rgba(56, 189, 248, 0.42)',
  },
  agentGhostCard: {
    backgroundColor: 'rgba(127, 29, 29, 0.2)',
    borderColor: 'rgba(248, 113, 113, 0.5)',
  },
  agentEddieCardLight: {
    backgroundColor: '#f0f9ff',
    borderColor: 'rgba(14, 116, 144, 0.35)',
  },
  agentGhostCardLight: {
    backgroundColor: '#fef2f2',
    borderColor: 'rgba(185, 28, 28, 0.34)',
  },
  agentMessageHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  agentMessageIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
    flex: 1,
  },
  agentMessageIconWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agentMessageIconWrapEddie: {
    backgroundColor: 'rgba(2, 132, 199, 0.42)',
  },
  agentMessageIconWrapGhost: {
    backgroundColor: 'rgba(185, 28, 28, 0.52)',
  },
  agentMessageIconWrapEddieLight: {
    backgroundColor: 'rgba(14, 116, 144, 0.18)',
  },
  agentMessageIconWrapGhostLight: {
    backgroundColor: 'rgba(185, 28, 28, 0.16)',
  },
  agentMessageTitle: {
    color: '#bae6fd',
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.2,
  },
  agentMessageTitleGhost: {
    color: '#fecaca',
  },
  agentMessageTitleLight: {
    color: '#075985',
  },
  agentMessageTitleGhostLight: {
    color: '#991b1b',
  },
  agentMessageTime: {
    color: '#94a3b8',
    fontWeight: '600',
    fontSize: 11,
  },
  agentMessageTimeGhost: {
    color: '#fca5a5',
  },
  agentMessageTimeLight: {
    color: '#334155',
  },
  agentMessageTimeGhostLight: {
    color: '#b91c1c',
  },
  agentMessageBody: {
    color: '#e0f2fe',
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '500',
  },
  agentMessageBodyGhost: {
    color: '#fecaca',
  },
  agentMessageBodyLight: {
    color: '#0f172a',
  },
  agentMessageBodyGhostLight: {
    color: '#7f1d1d',
  },
});
