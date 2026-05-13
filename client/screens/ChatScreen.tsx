import { StatusBar } from 'expo-status-bar';
import { Asset } from 'expo-asset';
import * as Crypto from 'expo-crypto';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import {
  Alert,
  AppState,
  BackHandler,
  FlatList as RNFlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextStyle,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeInLeft,
  FadeInRight,
  FadeOut,
  FadeOutUp,
  LinearTransition,
  SlideInDown,
  SlideOutDown,
} from 'react-native-reanimated';
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Eye,
  EyeOff,
  Ghost,
  Info,
  Languages,
  Menu,
  Phone,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react-native';
import { FlatList as GHFlatList } from 'react-native-gesture-handler';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { io } from 'socket.io-client';
import { CHAT_TILE_BASE_COLOR } from '../assets/screen-backgrounds/loadTileInner';
import { resolveShadow } from '../lib/platformShadow';
import { ChatMediaAttachModal } from '../components/chats/ChatMediaAttachModal';
import { queueDmP2pOutgoing } from '../calls/dmP2pCallStore';
import { requestDmDirectVoiceCall } from '../hooks/useNavigationStore';
import { hasRealtimeVoiceWorkerUrl, prefetchRealtimeVoiceWorkerUrl } from '../lib/realtimeVoiceApi';
import DmIncomingVoiceCallOverlay from '../components/DmIncomingVoiceCallOverlay';
import { type ChatComposerRef } from '../components/ChatComposer';
import {
  ChatComposerAccessoryPanel,
  type AccessoryTabId,
  type FavouriteStickerTile,
} from '../components/ChatComposerAccessoryPanel';
import { StickerQuickActionsModal } from '../components/stickers/StickerQuickActionsModal';
import { StickerWorkshopModal } from '../components/stickers/StickerWorkshopModal';
import { AgentChartCard } from '../components/AgentChartCard';
import { ImageBubble } from '../components/chat/ImageBubble';
import { VideoMessageBubble } from '../components/VideoMessageBubble';
import {
  MediaViewer,
  alertDownloadError,
  downloadChatImage,
  type WebGalleryItem,
} from '../components/mediaViewer';
import { AppListStateBlock } from '../components/ui/AppListStateBlock';
import { ScreenProfiler } from '../components/dev/ScreenProfiler';
import { PeerTypingDotRow, PeerTypingPill } from '../components/PeerTypingIndicator';
import { TiledChatPattern } from '../components/TiledChatPattern';
import { MessageActionsMenu } from '../components/MessageActionsMenu';
import { MessageReactionPickerModal } from '../components/MessageReactionPickerModal';
import { MessageReactionStrip } from '../components/MessageReactionStrip';
import { normalizePlainMessageBody } from '../components/MessageBubble';
import { TextBubble } from '../components/chat/TextBubble';
import { MentionTextParts } from '../components/MentionTextParts';
import { HighlightedPlainText } from '../components/HighlightedPlainText';
import { TranslationPanel } from '../components/TranslationPanel';
import { PollMessageCard } from '../components/PollMessageCard';
import { MessageInlineReply } from '../components/quickReply/MessageInlineReply';
import { SwipeableMessageBubble } from '../components/quickReply/SwipeableMessageBubble';
import { TranslationLanguagePicker } from '../components/TranslationLanguagePicker';
import { VoiceBubble } from '../components/chat/VoiceBubble';
import { ChatAttachSheet } from '../components/chat/ChatAttachSheet';
import { ComposerBar } from '../components/chat/ComposerBar';
import { ChatCircleQuickMenuModal } from '../components/chat/ChatCircleQuickMenuModal';
import ChatAvatarQuickActionsModal, {
  type ChatAvatarQuickActionsAnchorRect,
} from '../components/chats/ChatAvatarQuickActionsModal';
import GroupInfoModal from '../components/chats/GroupInfoModal';
import SettingsScreen from './SettingsScreen';
import CircleInfoScreen from './CircleInfoScreen';
import { useMessageActions } from '../hooks/useMessageActions';
import { useReplyStore } from '../hooks/useReplyStore';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { shellPathForTab, type ChatMode } from '../lib/chatRoute';
import { resolveCircleAvatarUrl } from '../lib/circleAvatarUrl';
import {
  blockUserApi,
  discoverUsersForDmApi,
  fetchCircleContext,
  fetchUserGroupContextApi,
  fetchUserPublicProfileApi,
  hideDmFromListApi,
  joinCircleApi,
  lookupUserByCircleIdApi,
  markChatReadApi,
  openDmApi,
  type ProfileActivity,
} from '../lib/circleSpacesApi';
import { presenceFromActivity } from '../lib/userPresence';
import { runWhenIdle } from '../lib/runWhenIdle';
import { findUserForMentionToken, type MentionResolveRow } from '../lib/chatMentionUtils';
import {
  buildReplyTargetFromMessage,
  chatMessageAuthorLabel,
  replySnapshotFromTarget,
} from '../lib/replyPreviewFromMessage';
import {
  bubbleMaxLayoutWidth,
  CHAT_BUBBLE,
  formatBubbleTime,
  formatStickerCaptionTime,
  isOutgoingChatMessage,
} from '../lib/chatBubbleTheme';
import { countryFlagSourceFromStoredCountry } from '../lib/countries';
import {
  coerceDeletedTombstone,
  createPoll,
  deleteMessage,
  fetchMessages,
  patchVoiceMessageTranscript,
  postEddieCoach,
  postMessage,
  setGhostMessagePublic,
  type ChatListMessage,
  messageUsesStickerImageLayout,
  type PendingImageMessage,
  type PendingVideoMessage,
  type PendingVoiceMessage,
  type ServerMessage,
  votePoll,
} from '../lib/circleMessagesApi';
import { chatMessageSearchHaystack } from '../lib/chatMessageSearchHaystack';
import { parseAgentChartPayload } from '../lib/agentMessagePayload';
import { getShellTheme } from '../lib/shellTheme';
import { ensureSession, setMemoryAccessToken } from '../lib/circleSession';
import { useNotificationStore } from '../hooks/useNotificationStore';
import {
  clipboardTextForCopy,
  messagePlainTextForTranslate,
} from '../lib/messageTranslatableText';
import { translateText } from '../lib/translateApi';
import { TRANSLATION_LANGUAGES } from '../lib/translationLanguages';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { setActiveTab } from '../hooks/useNavigationStore';
import { fetchTranslationPrefs, saveTranslationPrefs } from '../lib/translationPrefsApi';
import { fetchPowerSavingEnabled, savePowerSavingEnabled } from '../lib/powerSavingPrefsApi';
import { circleApiBaseUrl } from '../lib/circleApiEnv';
import { sanitizePublicMediaUrl } from '../lib/sanitizeMediaUrl';
import { getFaceStickerById, normalizeFaceStickerKey, type FaceStickerId } from '../lib/faceStickers';
import {
  findStickerBySourceUrl,
  importStickerFromChatImage,
  loadCustomStickerPacks,
  removeStickerBySourceUrl,
  type CustomStickerPack,
} from '../lib/customStickerPacksStorage';
import { compressAndUploadPickedImage, uploadBundledGifFromModule } from '../lib/imageSend';
import { uploadPickedVideo, type PickedVideo } from '../lib/videoSend';
import {
  captureToBase64Fallback,
  uploadVoiceToR2,
  type VoiceCapturePayload,
} from '../lib/voiceSend';
import { transcribeVoicePayload } from '../lib/voiceStt';
import { transcribeExistingVoiceMessage } from '../lib/voiceTranscribeExisting';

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

/** Merge a fresh REST snapshot (e.g. on app resume) without dropping paginated older rows. */
function mergeFetchedSnapshotIntoMessages(
  prev: ChatListMessage[],
  latest: ServerMessage[]
): ChatListMessage[] {
  let next = prev;
  for (const msg of latest) {
    const norm = msg.kind === 'deleted' ? coerceDeletedTombstone(msg) : msg;
    next = mergeServerMessage(next, norm);
  }
  return [...next].sort((a, b) => {
    const ta = Number(a.sentAt) - Number(b.sentAt);
    if (ta !== 0) return ta;
    return String(a.id).localeCompare(String(b.id));
  });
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

function messageSupportsLocalReaction(m: ChatListMessage): boolean {
  if (isPendingChatMessage(m)) return false;
  if (m.kind === 'deleted') return false;
  return true;
}

function canDeleteForEveryone(m: ChatListMessage, me: string | null): boolean {
  if (!me || isPendingChatMessage(m)) return false;
  if (m.kind === 'deleted') return false;
  const senderId = m.senderId;
  if (typeof senderId !== 'string' || senderId !== me) return false;
  return Date.now() - m.sentAt <= TWENTY_FOUR_H_MS;
}

/** DM outgoing: red = not on server / failed, blue = on server, peer not read, green = peer read. */
function dmReceiptColorForOutgoing(
  item: ChatListMessage,
  me: string | null,
  chatMode: ChatMode,
  peerLastReadAt: number | null
): string | null {
  if (chatMode !== 'dm' || !me) return null;
  if (!isOutgoingChatMessage(item, me)) return null;
  if (peerLastReadAt == null) {
    return '#3b82f6';
  }
  if (isPendingChatMessage(item)) {
    if (item.uploadStatus === 'failed') return '#ef4444';
    return '#ef4444';
  }
  const st = (item as { status?: string }).status;
  if (st === 'sending') return '#ef4444';
  if (item.sentAt <= peerLastReadAt) return '#22c55e';
  return '#3b82f6';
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
  /** Chat sticker message — viewer shows add/remove library actions */
  isSticker?: boolean;
  /** Multi-image message (2+); opens web carousel / mobile counter */
  galleryUrls?: string[];
  /** 1-based slide index when `galleryUrls` is set */
  initialSlideIndex?: number;
};

function buildImageViewerState(
  item: Extract<ChatListMessage, { kind: 'image' }>,
  viewerUserId: string | null,
  slideIndex?: number
): ImageViewerOpen {
  const album =
    Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2 ? item.mediaUrls : null;
  const urls = album ?? [item.mediaUrl];
  const idx = Math.min(Math.max(0, slideIndex ?? 0), urls.length - 1);
  const base: ImageViewerOpen = {
    imageUrl: urls[idx]!,
    thumbnailUrl: idx === 0 ? item.thumbnailUrl : undefined,
    messageId: item.id,
    senderName: chatMessageAuthorLabel(item, viewerUserId),
    createdAt: item.sentAt,
    isSticker: item.sticker === true,
  };
  if (album) {
    base.galleryUrls = album;
    base.initialSlideIndex = idx + 1;
  }
  return base;
}

function stickerPrimaryUrlFromImageMessage(
  item: Extract<ChatListMessage, { kind: 'image' } | { kind: 'image_pending' }>,
  slide?: number
): string {
  if (item.kind === 'image_pending') return item.localPreviewUri;
  const album = Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2 ? item.mediaUrls : null;
  const urls = album ?? [item.mediaUrl];
  const i = Math.min(Math.max(0, slide ?? 0), urls.length - 1);
  return urls[i] ?? item.mediaUrl;
}

const LIST_TAIL_PADDING = 16;
const FLOATING_COMPOSER_SPACE = 128;
const PEER_TYPING_LIST_PAD = 36;
/** Extra list padding when the Telegram-style emoji/sticker panel is open (footer grows). */
const ACCESSORY_LIST_PAD = 352;
/** List tail room when the inline + attach strip is open (matches footer height growth). */
const ATTACH_SHEET_LIST_PAD = 124;
/** Same as shell dark `bg` / safe area — avoids a second blue-gray plane behind messages. */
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
  /** Open DM route after the server opens a DM (e.g. from user profile). */
  onOpenDirectMessage?: (peerUserId: string) => void;
  /** Open full-screen / web `/user/:id` profile (App shell). */
  onOpenUserProfile?: (userId: string) => void;
  /** Report user without message context (e.g. DM header quick menu). */
  onOpenReportUser?: (userId: string) => void;
  /** Report a message (opens app report flow with message context). */
  onOpenReportFromChat?: (
    reportedUserId: string,
    meta: { messageId: string; chatId: string }
  ) => void;
  /** Web: `/circle/:slug` dedicated hub instead of overlay-only info. Native ignores. */
  onOpenCircleHub?: (circleSlugOrId: string) => void;
};

export default function ChatScreen({
  mode: modeProp = 'circle',
  targetId: targetIdProp = 'main',
  darkMode = false,
  onToggleTheme,
  onSignOut,
  onGoHome,
  onOpenVoiceRooms,
  onOpenDirectMessage,
  onOpenUserProfile,
  onOpenReportUser,
  onOpenReportFromChat,
  onOpenCircleHub,
}: ChatScreenProps) {
  const insets = useSafeAreaInsets();
  const { t, lang } = useAppUiLocale();
  const isZh = lang === 'zh';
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
  /** Standalone video (no quote): no inner bubble padding + taller cap so the clip fills the bubble. */
  const bubbleVideoFlushMaxH = useMemo(() => Math.max(120, CHAT_BUBBLE.mediaCapH), []);
  /** In-chat sticker (face pack) — very small, transparent chrome (see `sticker` on message). */
  const STICKER_BUBBLE_MAX = 64;

  const imageBubbleMaxForMessage = useCallback(
    (m: ChatListMessage) => {
      if (messageUsesStickerImageLayout(m)) {
        return { w: STICKER_BUBBLE_MAX, h: STICKER_BUBBLE_MAX };
      }
      return { w: bubbleMediaMaxW, h: bubbleMediaMaxH };
    },
    [bubbleMediaMaxW, bubbleMediaMaxH]
  );
  const listAvatarBorder = useMemo(
    () => getShellTheme(darkMode ? 'dark' : 'light').listAvatarBorder,
    [darkMode]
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
  /** 1:1 DMs: other person’s read cursor (from API + `dm_read_state` socket). */
  const [dmPeerLastReadAt, setDmPeerLastReadAt] = useState<number | null>(null);
  const socketRef = useRef<ReturnType<typeof io> | null>(null);
  const peerRemoteTypingClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localTypingIdleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localDraftNonEmptyRef = useRef(false);
  const localTypingPulseAtRef = useRef(0);
  const [peerIsTyping, setPeerIsTyping] = useState(false);
  const routeTargetRef = useRef((targetIdProp ?? 'main').trim() || 'main');
  const listRef = useRef<RNFlatList<ChatListMessage> | null>(null);
  const listRefNative = useRef<GHFlatList<ChatListMessage> | null>(null);
  /** Only auto-scroll on layout changes when the user is already near the newest messages. */
  const nearBottomRef = useRef(true);
  /**
   * Until this is true, ignore `onScroll` for pin-to-tail (avoids a race where the first scroll event
   * reports offset 0 at the top while `nearBottomRef` is still true, then `onContentSizeChange` never
   * runs the initial jump to newest). Reset when `chatId` changes.
   */
  const chatListTailAnchoredRef = useRef(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  /** In-app emoji / GIF / sticker strip; keeps the typing area “up” like Telegram’s sticker keyboard. */
  const [composerAccessory, setComposerAccessory] = useState<null | { tab: AccessoryTabId }>(null);
  /** Inline + menu (same column as composer / emoji keyboard — not a centered modal). */
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [mediaAttachOpen, setMediaAttachOpen] = useState(false);
  const [stickerWorkshopOpen, setStickerWorkshopOpen] = useState(false);
  const [customStickerPacks, setCustomStickerPacks] = useState<CustomStickerPack[]>([]);
  /** Measured height of the footer column (composer + accessory) for scroll-to-bottom FAB offset. */
  const [footerColumnHeight, setFooterColumnHeight] = useState(0);

  const [imageViewer, setImageViewer] = useState<ImageViewerOpen | null>(null);
  const [stickerQuickSheet, setStickerQuickSheet] = useState<null | { imageUrl: string; messageId: string }>(null);
  const imageViewerGalleryItems = useMemo((): WebGalleryItem[] | undefined => {
    const v = imageViewer;
    if (!v?.galleryUrls?.length) return undefined;
    return v.galleryUrls.map((u, i) => ({
      messageId: v.messageId,
      imageUrl: u,
      thumbnailUrl: i === 0 ? v.thumbnailUrl : undefined,
    }));
  }, [imageViewer]);
  const [starredIds, setStarredIds] = useState<Set<string>>(() => new Set());
  const favouriteStickerTiles = useMemo<FavouriteStickerTile[]>(() => {
    if (starredIds.size === 0) return [];
    const imageById = new Map<string, Extract<ChatListMessage, { kind: 'image' }>>();
    for (const m of messages) {
      if (m.kind === 'image') {
        imageById.set(m.id, m);
      }
    }
    const out: FavouriteStickerTile[] = [];
    for (const id of starredIds) {
      const m = imageById.get(id);
      if (!m) continue;
      const uri = sanitizePublicMediaUrl(m.mediaUrl) || m.mediaUrl;
      const inferredMime =
        m.mimeType ||
        (/\.gif($|[?#])/i.test(uri) ? 'image/gif' : /\.png($|[?#])/i.test(uri) ? 'image/png' : 'image/jpeg');
      out.push({
        messageId: m.id,
        uri,
        width: Math.max(1, Math.round(m.width || STICKER_BUBBLE_MAX)),
        height: Math.max(1, Math.round(m.height || STICKER_BUBBLE_MAX)),
        mimeType: inferredMime,
        sticker: messageUsesStickerImageLayout(m),
      });
    }
    return out;
  }, [messages, starredIds]);
  const [contextMenu, setContextMenu] = useState<{
    item: ChatListMessage;
    x: number;
    y: number;
  } | null>(null);
  const [deletingMessageIds, setDeletingMessageIds] = useState<Record<string, true>>({});
  /** Device-local quick reactions until server sync exists. */
  const [localMessageReactions, setLocalMessageReactions] = useState<Record<string, string>>({});
  const [reactionPickerForMessageId, setReactionPickerForMessageId] = useState<string | null>(null);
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
  const translationsRef = useRef(translations);
  translationsRef.current = translations;
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState('');
  const [messageSearchMatchIndex, setMessageSearchMatchIndex] = useState(0);
  const messageSearchInputRef = useRef<TextInput>(null);
  const [preferredLangCode, setPreferredLangCode] = useState('en');
  /** Default off until prefs load; when on, incoming/outgoing text is translated into the chosen language. */
  const [autoTranslateEnabled, setAutoTranslateEnabled] = useState(false);
  const [powerSavingEnabled, setPowerSavingEnabled] = useState(false);
  const joinSessionAtRef = useRef<number>(Date.now());
  const autoTranslateInflightRef = useRef<Set<string>>(new Set());
  const autoTranslateSweepTokenRef = useRef(0);
  const composerRef = useRef<ChatComposerRef>(null);
  const { replyTarget, setReplyTarget, clearReplyTarget } = useReplyStore();
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [circleQuickMenuVisible, setCircleQuickMenuVisible] = useState(false);
  const [circleInfoOpen, setCircleInfoOpen] = useState(false);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [roomTitle, setRoomTitle] = useState('Circle');
  const [dmUiSecret, setDmUiSecret] = useState(false);

  const [roomMemberCount, setRoomMemberCount] = useState<number | null>(null);
  const [roomAvatarUrl, setRoomAvatarUrl] = useState<string | null>(null);
  /** DM peer’s saved country (from `/api/dm/open`), for header flag. */
  const [dmPeerCountry, setDmPeerCountry] = useState<string | null>(null);
  /** DM header quick menu: peer gender from public profile (avatar fallback tint). */
  const [dmPeerGender, setDmPeerGender] = useState('');
  const [dmHeaderAvatarMenuOpen, setDmHeaderAvatarMenuOpen] = useState(false);
  const [dmHeaderAvatarAnchor, setDmHeaderAvatarAnchor] = useState<ChatAvatarQuickActionsAnchorRect | null>(
    null
  );
  const dmHeaderAvatarAnchorRef = useRef<View>(null);
  /** DM header: peer activity from public profile (not socket “connected”). */
  const [dmPeerActivity, setDmPeerActivity] = useState<ProfileActivity | null>(null);
  const [dmPresenceTick, setDmPresenceTick] = useState(0);

  const chatMode: ChatMode = modeProp;
  const preferredLangLabel = useMemo(() => {
    const hit = TRANSLATION_LANGUAGES.find((l) => l.code.toLowerCase() === preferredLangCode.toLowerCase());
    return hit?.label || preferredLangCode.toUpperCase();
  }, [preferredLangCode]);

  const routeTarget = (targetIdProp ?? 'main').trim() || 'main';
  routeTargetRef.current = routeTarget;

  /** DM route `support:…` is the member↔staff help thread — never treat as a normal peer profile. */
  const isSupportDmChat = useMemo(
    () => chatMode === 'dm' && routeTarget.trim().toLowerCase().startsWith('support:'),
    [chatMode, routeTarget]
  );

  useEffect(() => {
    setGroupInfoOpen(false);
  }, [chatMode, routeTarget]);

  /**
   * Canonical peer user id for the open DM (from `openDmApi`); prefer over `routeTarget` so calls work
   * if the URL uses an alias and for short ids that must not fall back to legacy P2P.
   */
  const [dmPeerUserId, setDmPeerUserId] = useState<string | null>(null);

  /** Prefer Cloudflare RealtimeKit (Worker) when configured; legacy WebRTC DM is the fallback. */
  const startDmCallFromHeader = useCallback(
    (kind: 'audio' | 'video') => {
      void (async () => {
        try {
          // Resolve peer synchronously from route + state so we don't fall through to legacy P2P
          // while `openDmApi` is still loading `dmPeerUserId`.
          const peerEarly = String(dmPeerUserId ?? routeTarget ?? '').trim();
          const s = await ensureSession();
          setMemoryAccessToken(s.accessToken ?? null);
          const peer = peerEarly || String(dmPeerUserId ?? routeTarget ?? '').trim();

          await prefetchRealtimeVoiceWorkerUrl();
          const useRealtimeKitDm =
            hasRealtimeVoiceWorkerUrl() && chatMode === 'dm' && peer.length > 0 && !isSupportDmChat;

          if (useRealtimeKitDm) {
            // Open the tab shell + Rooms first (web: exit full-screen `phase === 'chat'`). If we bump
            // `dmDirectCallSeq` while RoomsScreen is still unmounted, the effect can miss the tick.
            if (onOpenVoiceRooms) {
              onOpenVoiceRooms();
            } else if (Platform.OS === 'web' && typeof window !== 'undefined') {
              const path = shellPathForTab('rooms');
              if (window.location.pathname !== path) window.history.pushState({}, '', path);
            }
            const displayName = (roomTitle || 'Circle member').trim().slice(0, 80) || 'Circle member';
            queueMicrotask(() =>
              requestDmDirectVoiceCall({ peerUserId: peer, displayName })
            );
            return;
          }

          queueDmP2pOutgoing({
            userId: s.userId,
            accessToken: s.accessToken ?? null,
            chatId,
            peerDisplayName: roomTitle,
            kind: kind === 'video' ? 'video' : 'audio',
          });
        } catch (e) {
          Alert.alert(kind === 'video' ? 'Video call' : 'Call', e instanceof Error ? e.message : String(e));
        }
      })();
    },
    [chatMode, routeTarget, dmPeerUserId, isSupportDmChat, roomTitle, chatId, onOpenVoiceRooms]
  );

  useEffect(() => {
    setDmPeerLastReadAt(null);
  }, [chatId]);

  useEffect(() => {
    setLocalMessageReactions({});
  }, [chatId]);

  const refreshCustomStickerPacks = useCallback(async () => {
    try {
      const rows = await loadCustomStickerPacks();
      setCustomStickerPacks(rows);
    } catch {
      setCustomStickerPacks([]);
    }
  }, []);

  const addStickerFromViewer = useCallback(
    async (imageUrl: string) => {
      try {
        const r = await importStickerFromChatImage(imageUrl, 'From chat');
        await refreshCustomStickerPacks();
        Alert.alert(
          'Stickers',
          r === 'duplicate'
            ? 'Already in your sticker library.'
            : 'Added to Saved from chat. Open Stickers in the composer to send it.'
        );
      } catch (e) {
        Alert.alert('Stickers', e instanceof Error ? e.message : String(e));
      }
    },
    [refreshCustomStickerPacks]
  );

  const removeStickerFromViewer = useCallback(
    async (imageUrl: string) => {
      try {
        const ok = await removeStickerBySourceUrl(imageUrl);
        await refreshCustomStickerPacks();
        Alert.alert(
          'Stickers',
          ok ? 'Removed from your sticker library.' : 'This image is not in your sticker library.'
        );
      } catch (e) {
        Alert.alert('Stickers', e instanceof Error ? e.message : String(e));
      }
    },
    [refreshCustomStickerPacks]
  );

  useEffect(() => {
    void refreshCustomStickerPacks();
  }, [refreshCustomStickerPacks]);

  useEffect(() => {
    if (chatMode !== 'dm' || !userId || !routeTarget || isSupportDmChat) {
      setDmPeerActivity(null);
      setDmPeerGender('');
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const p = await fetchUserPublicProfileApi(userId, routeTarget);
        if (!cancelled) {
          setDmPeerActivity(p.activity);
          setDmPeerGender(typeof p.gender === 'string' ? p.gender : '');
        }
      } catch {
        if (!cancelled) {
          setDmPeerActivity(null);
          setDmPeerGender('');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chatMode, userId, routeTarget, isSupportDmChat]);

  useEffect(() => {
    if (chatMode !== 'dm' || !userId || !routeTarget || isSupportDmChat) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      void (async () => {
        try {
          const p = await fetchUserPublicProfileApi(userId, routeTarget);
          setDmPeerActivity(p.activity);
          setDmPeerGender(typeof p.gender === 'string' ? p.gender : '');
        } catch {
          /* keep previous activity */
        }
      })();
    });
    return () => sub.remove();
  }, [chatMode, userId, routeTarget, isSupportDmChat]);

  useEffect(() => {
    if (chatMode !== 'dm') return;
    const id = setInterval(() => setDmPresenceTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, [chatMode]);

  /** Below this width the DM “last seen …” line is shortened so the time stays visible (see userPresence). */
  const dmPresenceCompactHeader = windowWidth < 420;

  const dmPeerPresence = useMemo(() => {
    if (chatMode !== 'dm') {
      return { online: false, label: null as string | null, accessibilityLabel: null as string | null };
    }
    const now = Date.now();
    const full = presenceFromActivity(dmPeerActivity, now);
    if (!dmPresenceCompactHeader) {
      return { online: full.online, label: full.label, accessibilityLabel: full.label };
    }
    const vis = presenceFromActivity(dmPeerActivity, now, { compact: true });
    return {
      online: vis.online,
      label: vis.label,
      accessibilityLabel: full.label ?? vis.label,
    };
  }, [chatMode, dmPeerActivity, dmPresenceTick, dmPresenceCompactHeader]);

  const openDmPeerProfile = useCallback(() => {
    if (chatMode !== 'dm' || !onOpenUserProfile || isSupportDmChat) return;
    const peer = routeTarget.trim();
    if (!peer || peer === 'main') return;
    onOpenUserProfile(peer);
  }, [chatMode, onOpenUserProfile, routeTarget, isSupportDmChat]);

  const closeDmHeaderAvatarMenu = useCallback(() => {
    setDmHeaderAvatarMenuOpen(false);
    setDmHeaderAvatarAnchor(null);
  }, []);

  const openDmHeaderAvatarQuickMenu = useCallback(() => {
    if (chatMode !== 'dm' || !onOpenUserProfile || isSupportDmChat) return;
    dmHeaderAvatarAnchorRef.current?.measureInWindow((x, y, w, h) => {
      setDmHeaderAvatarAnchor({ x, y, width: w, height: h });
      setDmHeaderAvatarMenuOpen(true);
    });
  }, [chatMode, onOpenUserProfile, isSupportDmChat]);

  const handleGroupMembersCountUpdated = useCallback((n: number) => {
    setRoomMemberCount(n);
  }, []);

  const handleGroupTitleRenamed = useCallback((ttl: string) => {
    setRoomTitle(ttl);
  }, []);

  const handleGroupProfileOpenFromInfo = useCallback(
    (profileUserId: string) => {
      setGroupInfoOpen(false);
      onOpenUserProfile?.(profileUserId);
    },
    [onOpenUserProfile]
  );

  const handleGroupLeftFromInfo = useCallback(() => {
    onGoHome?.();
  }, [onGoHome]);

  const onDmHeaderQuickMenuMessage = useCallback(() => {
    closeDmHeaderAvatarMenu();
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: true });
      listRefNative.current?.scrollToEnd({ animated: true });
      composerRef.current?.focusInput();
    });
  }, [closeDmHeaderAvatarMenu]);

  const onDmHeaderQuickMenuReport = useCallback(() => {
    const peer = routeTarget.trim();
    closeDmHeaderAvatarMenu();
    if (!peer || !onOpenReportUser) return;
    onOpenReportUser(peer);
  }, [routeTarget, onOpenReportUser, closeDmHeaderAvatarMenu]);

  const onDmHeaderQuickMenuInfo = useCallback(() => {
    closeDmHeaderAvatarMenu();
    openDmPeerProfile();
  }, [openDmPeerProfile, closeDmHeaderAvatarMenu]);

  const onDmHeaderQuickMenuBlock = useCallback(() => {
    closeDmHeaderAvatarMenu();
    const sid = userId?.trim();
    const peer = routeTarget.trim();
    if (!sid || !peer || isSupportDmChat) return;

    const title = isZh ? '拉黑用户' : 'Block user';
    const body = isZh
      ? `将“${roomTitle}”拉黑？双方将无法看到对方动态，此对话会从列表移除。`
      : `Block “${roomTitle}”? You will not see each other's activity and this chat leaves your list.`;

    const run = async () => {
      try {
        await blockUserApi(sid, peer);
        await hideDmFromListApi(sid, peer).catch(() => {});
        useNotificationStore.getState().setUnreadCount(peer, 'private', 0);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.alert(isZh ? '已拉黑' : 'Blocked');
        } else {
          Alert.alert(isZh ? '已拉黑' : 'Blocked', isZh ? '该用户已被拉黑。' : 'This user is blocked.');
        }
        onGoHome?.();
      } catch (e) {
        Alert.alert(
          isZh ? '操作失败' : 'Could not block',
          e instanceof Error ? e.message : isZh ? '请重试。' : 'Please try again.'
        );
      }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (!window.confirm(`${title}\n\n${body}`)) return;
      void run();
      return;
    }

    Alert.alert(title, body, [
      { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
      { text: isZh ? '拉黑' : 'Block', style: 'destructive', onPress: () => void run() },
    ]);
  }, [userId, routeTarget, isSupportDmChat, isZh, roomTitle, onGoHome, closeDmHeaderAvatarMenu]);

  const headerAvatarLabel = useMemo(() => {
    const words = (roomTitle || 'C')
      .split(/\s+/)
      .map((w) => w.trim())
      .filter(Boolean);
    if (words.length === 0) return 'C';
    if (words.length === 1) return words[0].slice(0, 1).toUpperCase();
    return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
  }, [roomTitle]);

  const dmPeerFlagSource = useMemo(
    () => countryFlagSourceFromStoredCountry(dmPeerCountry),
    [dmPeerCountry]
  );

  const chatContextReady = Boolean(userId && chatId);

  useEffect(() => {
    chatListTailAnchoredRef.current = false;
  }, [chatId]);

  useEffect(() => {
    closeDmHeaderAvatarMenu();
  }, [chatId, routeTarget, closeDmHeaderAvatarMenu]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setSessionError(null);
      setChatId(null);
      setMessages([]);
      setRoomTitle('Circle');
      setDmUiSecret(false);
      setRoomMemberCount(null);
      setRoomAvatarUrl(null);
      setDmPeerCountry(null);
      setDmPeerGender('');
      setDmPeerUserId(null);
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
          setRoomAvatarUrl(
            resolveCircleAvatarUrl({
              iconUrl: ctx.iconUrl,
              bannerUrl: ctx.bannerUrl,
              title: ctx.title,
              slug: ctx.slug,
              rulesText: ctx.rulesText,
            })
          );
        } else if (chatMode === 'group') {
          const gc = await fetchUserGroupContextApi(s.userId, routeTarget);
          if (cancelled) return;
          if (!gc.chatId) {
            throw new Error('invalid_group_context');
          }
          setChatId(gc.chatId);
          setRoomTitle(gc.title || 'Group');
          setRoomMemberCount(gc.memberCount);
          setRoomAvatarUrl(null);
        } else {
          const dm = await openDmApi(s.userId, routeTarget);
          if (cancelled) return;
          if (!dm.chatId) {
            throw new Error('invalid_dm_context');
          }
          setChatId(dm.chatId);
          setDmPeerUserId(String(dm.peerUserId || routeTarget).trim() || null);
          setRoomTitle(dm.peerDisplayName || 'Chat');
          setDmUiSecret(Boolean(dm.isSecret));
          setRoomMemberCount(null);
          setRoomAvatarUrl(dm.peerAvatarUrl || null);
          const supportDm = routeTarget.trim().toLowerCase().startsWith('support:');
          const pc =
            typeof dm.peerCountry === 'string' && dm.peerCountry.trim() ? dm.peerCountry.trim() : null;
          setDmPeerCountry(supportDm ? null : pc);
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
        const { messages: list, dmPeerLastReadAt: peerRead } = await fetchMessages(userId, chatId, {
          limit: 100,
        });
        if (!cancelled) {
          setMessages(list);
          setDmPeerLastReadAt(peerRead);
        }
        try {
          await markChatReadApi(userId, chatId);
          const { setUnreadCount } = useNotificationStore.getState();
          if (chatMode === 'circle') {
            setUnreadCount(routeTarget, 'circle', 0);
          } else if (chatMode === 'group') {
            setUnreadCount(routeTarget, 'group', 0);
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
    const { cancel } = runWhenIdle(() => {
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
    });
    return () => {
      cancelled = true;
      cancel();
    };
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    const { cancel } = runWhenIdle(() => {
      void (async () => {
        const enabled = await fetchPowerSavingEnabled();
        if (!cancelled) {
          setPowerSavingEnabled(enabled);
        }
      })();
    });
    return () => {
      cancelled = true;
      cancel();
    };
  }, []);

  const translateMessageIntoPreferredLang = useCallback(
    async (row: ChatListMessage, opts?: { force?: boolean; langCode?: string; langLabel?: string }) => {
      const uid = userId;
      if (!uid) return;
      const src = messagePlainTextForTranslate(row);
      if (!src) return;
      const targetCode = (opts?.langCode || preferredLangCode || 'en').trim();
      const targetLabel = opts?.langLabel || preferredLangLabel;
      if (!targetCode) return;
      if (!opts?.force && translationsRef.current[row.id]) return;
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
    [preferredLangCode, preferredLangLabel, userId]
  );

  /** While chat translation is on, translate eligible messages (text / voice transcript) in batches. */
  useEffect(() => {
    if (!userId || !autoTranslateEnabled || powerSavingEnabled) return;

    const sweepToken = ++autoTranslateSweepTokenRef.current;
    let cancelled = false;
    const START_DELAY_MS = 90;
    const BETWEEN_MS = 85;

    const timer = setTimeout(() => {
      void (async () => {
        const list = messagesRef.current;
        const pending = list.filter((m) => {
          if (!messagePlainTextForTranslate(m)) return false;
          if (translationsRef.current[m.id]) return false;
          if (autoTranslateInflightRef.current.has(m.id)) return false;
          return true;
        });
        for (const m of pending) {
          if (cancelled || autoTranslateSweepTokenRef.current !== sweepToken) return;
          await translateMessageIntoPreferredLang(m);
          if (cancelled || autoTranslateSweepTokenRef.current !== sweepToken) return;
          await new Promise<void>((resolve) => setTimeout(resolve, BETWEEN_MS));
        }
      })();
    }, START_DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [messages, userId, autoTranslateEnabled, powerSavingEnabled, translateMessageIntoPreferredLang]);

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

    const identifyInRoom = () => {
      socket.emit('identify', { userId, chatId });
    };
    const onConnect = () => {
      setConnected(true);
      setConnectError(null);
      identifyInRoom();
    };
    const onReconnect = () => {
      identifyInRoom();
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

    const onDmReadState = (payload: unknown) => {
      if (chatMode !== 'dm') return;
      if (!payload || typeof payload !== 'object') return;
      const p = payload as { chatId?: string; readerUserId?: string; readAt?: number };
      if (p.chatId !== chatId) return;
      if (p.readerUserId !== routeTargetRef.current) return;
      if (typeof p.readAt === 'number' && Number.isFinite(p.readAt)) {
        setDmPeerLastReadAt(p.readAt);
      }
    };

    const onPeerTyping = (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const p = payload as { chatId?: string; userId?: string; typing?: boolean };
      if (p.chatId !== chatId) return;
      if (p.userId && userId && p.userId === userId) return;
      if (p.typing) {
        setPeerIsTyping(true);
        if (peerRemoteTypingClearRef.current) {
          clearTimeout(peerRemoteTypingClearRef.current);
        }
        peerRemoteTypingClearRef.current = setTimeout(() => {
          setPeerIsTyping(false);
          peerRemoteTypingClearRef.current = null;
        }, 3600);
      } else {
        if (peerRemoteTypingClearRef.current) {
          clearTimeout(peerRemoteTypingClearRef.current);
          peerRemoteTypingClearRef.current = null;
        }
        setPeerIsTyping(false);
      }
    };

    socket.on('connect', onConnect);
    socket.on('reconnect', onReconnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('receive_message', onReceive);
    socket.on('message_deleted', onMessageDeleted);
    socket.on('identified', onIdentified);
    socket.on('identify_error', onIdentifyError);
    socket.on('dm_read_state', onDmReadState);
    socket.on('peer_typing', onPeerTyping);

    return () => {
      if (peerRemoteTypingClearRef.current) {
        clearTimeout(peerRemoteTypingClearRef.current);
        peerRemoteTypingClearRef.current = null;
      }
      const sLeave = socketRef.current;
      if (sLeave?.connected && localDraftNonEmptyRef.current) {
        sLeave.emit('chat_typing', { chatId, typing: false });
        localDraftNonEmptyRef.current = false;
      }
      setPeerIsTyping(false);
      socket.off('connect', onConnect);
      socket.off('reconnect', onReconnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('receive_message', onReceive);
      socket.off('message_deleted', onMessageDeleted);
      socket.off('identified', onIdentified);
      socket.off('identify_error', onIdentifyError);
      socket.off('dm_read_state', onDmReadState);
      socket.off('peer_typing', onPeerTyping);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [userId, chatId, chatMode]);

  /** Emit `chat_typing` to the room so peers can show a typing state (throttled + idle stop). */
  useEffect(() => {
    if (!userId || !chatId || !connected) {
      if (localTypingIdleRef.current) {
        clearTimeout(localTypingIdleRef.current);
        localTypingIdleRef.current = null;
      }
      return;
    }
    const s = socketRef.current;
    if (!s?.connected) {
      if (localTypingIdleRef.current) {
        clearTimeout(localTypingIdleRef.current);
        localTypingIdleRef.current = null;
      }
      return;
    }
    if (localTypingIdleRef.current) {
      clearTimeout(localTypingIdleRef.current);
      localTypingIdleRef.current = null;
    }
    if (!draft.trim()) {
      if (localDraftNonEmptyRef.current) {
        s.emit('chat_typing', { chatId, typing: false });
      }
      localDraftNonEmptyRef.current = false;
      return;
    }
    localDraftNonEmptyRef.current = true;
    const now = Date.now();
    if (now - localTypingPulseAtRef.current >= 1100) {
      localTypingPulseAtRef.current = now;
      s.emit('chat_typing', { chatId, typing: true });
    }
    localTypingIdleRef.current = setTimeout(() => {
      s.emit('chat_typing', { chatId, typing: false });
      localTypingIdleRef.current = null;
    }, 2700);
    return () => {
      if (localTypingIdleRef.current) {
        clearTimeout(localTypingIdleRef.current);
        localTypingIdleRef.current = null;
      }
    };
  }, [draft, userId, chatId, connected]);

  useEffect(() => {
    if (!userId || !chatId) return;
    let cancelled = false;
    const uid = userId;
    const cid = chatId;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || cancelled) return;
      const s = socketRef.current;
      if (s && !s.connected) {
        s.connect();
      }
      void (async () => {
        try {
          const { messages: latest, dmPeerLastReadAt: peerRead } = await fetchMessages(uid, cid, {
            limit: 100,
          });
          if (cancelled) return;
          setMessages((prev) => mergeFetchedSnapshotIntoMessages(prev, latest));
          setDmPeerLastReadAt(peerRead);
        } catch (e) {
          if (!cancelled) {
            console.warn('[messages] foreground sync', e);
          }
        }
      })();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [userId, chatId]);

  const sendChatImage = useCallback(
    async (localUri: string, width: number, height: number) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      setMediaAttachOpen(false);
      setComposerAccessory(null);
      Keyboard.dismiss();
      const clientUploadId = Crypto.randomUUID();
      const tempId = `pending-image-${clientUploadId}`;
      const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;
      const replyToMessageId = replyTarget?.messageId;
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          sentAt: Date.now(),
          kind: 'image_pending' as const,
          localPreviewUri: localUri,
          width,
          height,
          clientUploadId,
          uploadStatus: 'uploading' as const,
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
      requestAnimationFrame(() => {
        if (Platform.OS === 'web') {
          listRef.current?.scrollToEnd({ animated: true });
        } else {
          listRefNative.current?.scrollToEnd({ animated: true });
        }
      });
      try {
        const uploaded = await compressAndUploadPickedImage(localUri, width, height);
        const msg = await postMessage(uid, cid, {
          type: 'image',
          mediaUrl: uploaded.publicUrl,
          width: uploaded.width,
          height: uploaded.height,
          mimeType: uploaded.contentType,
          clientUploadId,
          ...(replyToMessageId ? { replyToMessageId: replyToMessageId } : {}),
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
        Alert.alert('Photo', e instanceof Error ? e.message : String(e));
      }
    },
    [userId, chatId, replyTarget, clearReplyTarget]
  );

  const sendChatVideo = useCallback(
    async (picked: PickedVideo) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      setMediaAttachOpen(false);
      setComposerAccessory(null);
      Keyboard.dismiss();
      const clientUploadId = Crypto.randomUUID();
      const tempId = `pending-video-${clientUploadId}`;
      const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;
      const replyToMessageId = replyTarget?.messageId;
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          sentAt: Date.now(),
          kind: 'video_pending' as const,
          localPreviewUri: picked.uri,
          width: picked.width,
          height: picked.height,
          durationMs: picked.durationMs,
          clientUploadId,
          uploadStatus: 'uploading' as const,
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
      requestAnimationFrame(() => {
        if (Platform.OS === 'web') {
          listRef.current?.scrollToEnd({ animated: true });
        } else {
          listRefNative.current?.scrollToEnd({ animated: true });
        }
      });
      try {
        const { publicUrl } = await uploadPickedVideo(picked);
        const msg = await postMessage(uid, cid, {
          type: 'video',
          mediaUrl: publicUrl,
          mimeType: picked.mimeType,
          width: picked.width,
          height: picked.height,
          durationMs: picked.durationMs,
          clientUploadId,
          ...(replyToMessageId ? { replyToMessageId: replyToMessageId } : {}),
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
        Alert.alert('Video', e instanceof Error ? e.message : String(e));
      }
    },
    [userId, chatId, replyTarget, clearReplyTarget]
  );

  const sendChatFaceSticker = useCallback(
    async (stickerId: FaceStickerId) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      const def = getFaceStickerById(stickerId);
      setComposerAccessory(null);
      setMediaAttachOpen(false);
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
          Image.getSize(
            localUri,
            (w, h) => resolve({ w, h }),
            (e) => reject(e)
          );
        });
        width = sz.w;
        height = sz.h;
      } catch {
        /* use defaults */
      }
      const clientUploadId = Crypto.randomUUID();
      const tempId = `pending-image-${clientUploadId}`;
      const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;
      const replyToMessageId = replyTarget?.messageId;
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          sentAt: Date.now(),
          kind: 'image_pending' as const,
          localPreviewUri: localUri,
          width,
          height,
          mimeType: 'image/gif',
          sticker: true,
          clientUploadId,
          uploadStatus: 'uploading' as const,
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
      requestAnimationFrame(() => {
        if (Platform.OS === 'web') {
          listRef.current?.scrollToEnd({ animated: true });
        } else {
          listRefNative.current?.scrollToEnd({ animated: true });
        }
      });
      try {
        const uploaded = await uploadBundledGifFromModule(def.module);
        const msg = await postMessage(uid, cid, {
          type: 'image',
          mediaUrl: uploaded.publicUrl,
          width: uploaded.width,
          height: uploaded.height,
          mimeType: uploaded.contentType,
          sticker: true,
          clientUploadId,
          ...(replyToMessageId ? { replyToMessageId: replyToMessageId } : {}),
        });
        setMessages((prev) => mergeServerMessage(prev, msg));
        clearReplyTarget();
      } catch (e) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId && m.kind === 'image_pending' ? { ...m, uploadStatus: 'failed' as const } : m
          )
        );
        Alert.alert('Sticker', e instanceof Error ? e.message : String(e));
      }
    },
    [userId, chatId, replyTarget, clearReplyTarget]
  );

  const sendChatCustomSticker = useCallback(
    async (localUri: string, width: number, height: number) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      setComposerAccessory(null);
      setMediaAttachOpen(false);
      Keyboard.dismiss();
      const clientUploadId = Crypto.randomUUID();
      const tempId = `pending-image-${clientUploadId}`;
      const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;
      const replyToMessageId = replyTarget?.messageId;
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          sentAt: Date.now(),
          kind: 'image_pending' as const,
          localPreviewUri: localUri,
          width,
          height,
          mimeType: 'image/jpeg',
          sticker: true,
          clientUploadId,
          uploadStatus: 'uploading' as const,
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
      requestAnimationFrame(() => {
        if (Platform.OS === 'web') {
          listRef.current?.scrollToEnd({ animated: true });
        } else {
          listRefNative.current?.scrollToEnd({ animated: true });
        }
      });
      try {
        const uploaded = await compressAndUploadPickedImage(localUri, width, height);
        const msg = await postMessage(uid, cid, {
          type: 'image',
          mediaUrl: uploaded.publicUrl,
          width: uploaded.width,
          height: uploaded.height,
          mimeType: uploaded.contentType,
          sticker: true,
          clientUploadId,
          ...(replyToMessageId ? { replyToMessageId: replyToMessageId } : {}),
        });
        setMessages((prev) => mergeServerMessage(prev, msg));
        clearReplyTarget();
      } catch (e) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId && m.kind === 'image_pending' ? { ...m, uploadStatus: 'failed' as const } : m
          )
        );
        Alert.alert('Sticker', e instanceof Error ? e.message : String(e));
      }
    },
    [userId, chatId, replyTarget, clearReplyTarget]
  );

  const sendFavouriteStickerResend = useCallback(
    async (tile: FavouriteStickerTile) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      setComposerAccessory(null);
      Keyboard.dismiss();
      const replyToMessageId = replyTarget?.messageId;
      try {
        const msg = await postMessage(uid, cid, {
          type: 'image',
          mediaUrl: tile.uri,
          width: tile.width,
          height: tile.height,
          mimeType: tile.mimeType,
          sticker: tile.sticker,
          ...(replyToMessageId ? { replyToMessageId } : {}),
        });
        setMessages((prev) => mergeServerMessage(prev, msg));
        clearReplyTarget();
      } catch (e) {
        Alert.alert('Sticker', e instanceof Error ? e.message : String(e));
      }
    },
    [userId, chatId, replyTarget, clearReplyTarget]
  );

  const send = useCallback(async () => {
    const text = draft.trim();
    const uid = userId;
    const cid = chatId;
    if (!text || !uid || !cid) return;
    const loneSticker = normalizeFaceStickerKey(text);
    if (loneSticker) {
      setDraft('');
      void sendChatFaceSticker(loneSticker);
      return;
    }
    setComposerAccessory(null);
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
  }, [draft, userId, chatId, replyTarget, clearReplyTarget, sendChatFaceSticker]);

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

  const toggleGhostPublicForMessage = useCallback(
    async (messageId: string, nextPublic: boolean) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      try {
        const updated = await setGhostMessagePublic(uid, cid, messageId, nextPublic);
        setMessages((prev) => mergeServerMessage(prev, updated));
      } catch (e) {
        Alert.alert('Ghost', e instanceof Error ? e.message : String(e));
      }
    },
    [userId, chatId]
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
      if (!('fileUri' in payload) && !('blob' in payload)) {
        console.warn('[voice] missing local fileUri payload');
        Alert.alert('Voice message failed', 'No local audio file was captured. Please try again.');
        return;
      }
      const voiceTranscript = await transcribeVoicePayload(payload);

      const clientUploadId = Crypto.randomUUID();
      const tempId = `pending-voice-${clientUploadId}`;
      const playUri =
        'fileUri' in payload && payload.fileUri.trim()
          ? payload.fileUri
          : 'blob' in payload
            ? URL.createObjectURL(payload.blob)
            : '';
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

  /** Reserve space for the composer column (composer + reply + voice chrome) for FAB positioning. */
  const footerTypingReserve = useMemo(() => {
    const measured = footerColumnHeight;
    const replyPad = replyTarget ? 52 : 0;
    const voicePad = 0;
    const fallback = Math.round(56 + composerBottomInset + replyPad + voicePad);
    const base = measured > 0 ? measured : fallback;
    return base + 6;
  }, [footerColumnHeight, composerBottomInset, replyTarget, voiceChromeOpen]);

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
      if (circleQuickMenuVisible) {
        setCircleQuickMenuVisible(false);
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
      if (mediaAttachOpen) {
        setMediaAttachOpen(false);
        return true;
      }
      if (attachSheetOpen) {
        setAttachSheetOpen(false);
        return true;
      }
      if (composerAccessory) {
        setComposerAccessory(null);
        return true;
      }
      if (voiceChromeOpen) {
        void voice.discardSession();
        return true;
      }
      if (messageSearchOpen) {
        setMessageSearchOpen(false);
        setMessageSearchQuery('');
        Keyboard.dismiss();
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
    circleQuickMenuVisible,
    imageViewer,
    translationPanel,
    translatePickerFor,
    translatePickerMode,
    contextMenu,
    mediaAttachOpen,
    attachSheetOpen,
    composerAccessory,
    voiceChromeOpen,
    messageSearchOpen,
    replyTarget,
    onGoHome,
    voice.discardSession,
    clearReplyTarget,
  ]);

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
          const page = await fetchMessages(uid, cid, { limit: 100, before: oldest.id });
          older = page.messages;
          if (typeof page.dmPeerLastReadAt === 'number' && Number.isFinite(page.dmPeerLastReadAt)) {
            setDmPeerLastReadAt(page.dmPeerLastReadAt);
          }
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
    if (Platform.OS === 'web') {
      listRef.current?.scrollToEnd({ animated: true });
    } else {
      listRefNative.current?.scrollToEnd({ animated: true });
    }
  }, []);

  const onListContentSizeChange = useCallback(() => {
    if (!chatListTailAnchoredRef.current && messagesRef.current.length > 0) {
      chatListTailAnchoredRef.current = true;
      nearBottomRef.current = true;
      setShowScrollToBottom(false);
      if (Platform.OS === 'web') {
        listRef.current?.scrollToEnd({ animated: false });
      } else {
        listRefNative.current?.scrollToEnd({ animated: false });
      }
      return;
    }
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
    if ('noForward' in menuItem && (menuItem as { noForward?: boolean }).noForward) {
      Alert.alert(
        'Copy unavailable',
        'This message is in a protected chat. Copying text and media links is disabled.'
      );
      return;
    }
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
    setDeletingMessageIds((prev) => ({ ...prev, [menuItem.id]: true }));
    void (async () => {
      try {
        await new Promise((resolve) => setTimeout(resolve, 140));
        const tombstone = await deleteMessage(userId, chatId, menuItem.id);
        setMessages((prev) => prev.map((m) => (m.id === menuItem.id ? tombstone : m)));
      } catch (e) {
        Alert.alert('Delete failed', e instanceof Error ? e.message : String(e));
      } finally {
        setDeletingMessageIds((prev) => {
          const next = { ...prev };
          delete next[menuItem.id];
          return next;
        });
      }
    })();
  }, [chatId, menuItem, userId]);

  const onMenuReportMessage = useCallback(() => {
    if (!menuItem || !chatId || !onOpenReportFromChat) return;
    const sid = typeof menuItem.senderId === 'string' ? menuItem.senderId.trim() : '';
    if (!sid || sid === userId?.trim()) return;
    setContextMenu(null);
    onOpenReportFromChat(sid, { messageId: menuItem.id, chatId });
  }, [chatId, menuItem, onOpenReportFromChat, userId]);

  const onMenuViewProfile = useCallback(() => {
    if (!menuItem || !onOpenUserProfile) return;
    let sid = typeof menuItem.senderId === 'string' ? menuItem.senderId.trim() : '';
    if (!sid && chatMode === 'dm') {
      const p = routeTarget.trim();
      if (p && p !== 'main') sid = p;
    }
    if (!sid) return;
    onOpenUserProfile(sid);
  }, [menuItem, onOpenUserProfile, chatMode, routeTarget]);

  const applyChatReaction = useCallback((messageId: string, emoji: string) => {
    setLocalMessageReactions((prev) => {
      const cur = prev[messageId];
      if (cur === emoji) {
        const next = { ...prev };
        delete next[messageId];
        return next;
      }
      return { ...prev, [messageId]: emoji };
    });
  }, []);

  const onMenuTranscribeVoice = useCallback(() => {
    const item = menuItem;
    const uid = userId;
    const cid = chatId;
    if (!item || item.kind !== 'voice' || !uid || !cid) return;
    if ('noForward' in item && item.noForward) {
      Alert.alert('Transcribe', 'Transcription is not available for protected messages in this chat.');
      return;
    }
    void (async () => {
      if (Platform.OS === 'web') {
        Alert.alert(
          'Transcribe',
          'Voice transcription uses on-device speech recognition and is available in the Circle mobile app.'
        );
        return;
      }
      try {
        const text = await transcribeExistingVoiceMessage({
          mimeType: item.mimeType,
          mediaUrl: item.mediaUrl,
          audioBase64: item.audioBase64,
        });
        if (!text?.trim()) {
          Alert.alert(
            'Transcribe',
            'Could not detect speech in this clip. Check that speech recognition is enabled, or try a clearer recording.'
          );
          return;
        }
        const updated = await patchVoiceMessageTranscript(uid, cid, item.id, text.trim());
        setMessages((prev) => mergeServerMessage(prev, updated));
      } catch (e) {
        Alert.alert('Transcribe failed', e instanceof Error ? e.message : String(e));
      }
    })();
  }, [menuItem, userId, chatId]);

  const openProfileFromMention = useCallback(
    async (mentionWithAt: string) => {
      const uid = userId?.trim();
      if (!uid) return;
      const token = mentionWithAt.replace(/^@/, '').trim();
      if (!token) return;

      const bgMatch = /^bg(\d{9})$/i.exec(token);
      if (bgMatch) {
        const circleId = `BG${bgMatch[1]}`;
        try {
          const hit = await lookupUserByCircleIdApi(uid, circleId);
          if (hit?.peerUserId) {
            onOpenUserProfile?.(hit.peerUserId);
            return;
          }
        } catch {
          /* try discover below */
        }
      }

      const queries = Array.from(
        new Set([token, token.replace(/_/g, ' '), token.replace(/_/g, '')].filter((q) => q.length > 0))
      );
      const merged: MentionResolveRow[] = [];
      const seen = new Set<string>();
      for (const q of queries) {
        try {
          const rows = await discoverUsersForDmApi(uid, { limit: 40, search: q });
          for (const r of rows) {
            if (!seen.has(r.peerUserId)) {
              seen.add(r.peerUserId);
              merged.push({
                peerUserId: r.peerUserId,
                displayName: r.displayName,
                circleId: r.circleId ?? '',
              });
            }
          }
        } catch {
          /* continue */
        }
      }
      const hit = findUserForMentionToken(token, merged);
      if (hit) {
        onOpenUserProfile?.(hit.peerUserId);
        return;
      }
      Alert.alert(
        'Profile',
        'Could not find that person. They may use a private profile, or try their Circle ID (@BG…).'
      );
    },
    [userId, onOpenUserProfile]
  );

  const primaryMessageActions = useMessageActions({
    canTranslate: Boolean(menuItem && messagePlainTextForTranslate(menuItem)),
    translatedAlready: Boolean(menuItem && translations[menuItem.id]),
    canCopy: !(
      menuItem &&
      'noForward' in menuItem &&
      Boolean((menuItem as { noForward?: boolean }).noForward)
    ),
    onCopy: onMenuCopy,
    onReply: onMenuReply,
    onTranslate: onMenuTranslate,
    onDelete: menuItem && canDeleteForEveryone(menuItem, userId) ? onMenuDeleteEveryone : undefined,
    onReport:
      menuItem &&
      !isPendingChatMessage(menuItem) &&
      onOpenReportFromChat &&
      chatId &&
      typeof menuItem.senderId === 'string' &&
      menuItem.senderId.trim() &&
      menuItem.senderId.trim() !== userId?.trim()
        ? onMenuReportMessage
        : undefined,
  });

  const contextMenuItems = useMemo(() => {
    if (!menuItem) return [];
    const sid = menuItem.senderId;
    const profileItem =
      typeof sid === 'string' && sid.trim().length > 0
        ? [
            {
              key: 'profile',
              label: sid.trim() === userId?.trim() ? 'Your profile' : 'View profile',
              onPress: onMenuViewProfile,
            },
          ]
        : [];
    const voiceTranscribeItem =
      menuItem.kind === 'voice' && !('noForward' in menuItem && menuItem.noForward)
        ? [
            {
              key: 'transcribe_voice',
              label:
                'voiceTranscript' in menuItem &&
                typeof menuItem.voiceTranscript === 'string' &&
                menuItem.voiceTranscript.trim()
                  ? 'Transcribe again…'
                  : 'Transcribe',
              onPress: onMenuTranscribeVoice,
            },
          ]
        : [];
    const reactMenuItem =
      userId && messageSupportsLocalReaction(menuItem)
        ? [
            {
              key: 'react',
              label: localMessageReactions[menuItem.id] ? 'Change reaction…' : 'React…',
              onPress: () => {
                setReactionPickerForMessageId(menuItem.id);
              },
            },
          ]
        : [];
    if (isPendingChatMessage(menuItem)) {
      return [
        ...profileItem,
        ...primaryMessageActions,
        {
          key: 'remove',
          label: 'Remove',
          destructive: true,
          onPress: () => setMessages((prev) => prev.filter((m) => m.id !== menuItem.id)),
        },
      ];
    }
    return [...profileItem, ...voiceTranscribeItem, ...reactMenuItem, ...primaryMessageActions];
  }, [
    menuItem,
    primaryMessageActions,
    userId,
    localMessageReactions,
    onMenuViewProfile,
    onMenuReportMessage,
    onMenuTranscribeVoice,
  ]);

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

  const messageSearchNormalized = useMemo(
    () => messageSearchQuery.trim().toLowerCase(),
    [messageSearchQuery]
  );

  const messageSearchMatchingIndices = useMemo(() => {
    if (!messageSearchOpen || !messageSearchNormalized) return [];
    const out: number[] = [];
    for (let i = 0; i < messages.length; i += 1) {
      const m = messages[i]!;
      const tr = translations[m.id]?.text;
      if (chatMessageSearchHaystack(m, tr).includes(messageSearchNormalized)) {
        out.push(i);
      }
    }
    return out;
  }, [messages, translations, messageSearchOpen, messageSearchNormalized]);

  const messageSearchActiveHighlight = messageSearchOpen ? messageSearchQuery.trim() : '';

  useEffect(() => {
    setMessageSearchMatchIndex(0);
  }, [messageSearchNormalized, messageSearchOpen]);

  const jumpMessageSearchMatch = useCallback(
    (delta: number) => {
      const matches = messageSearchMatchingIndices;
      if (!matches.length) return;
      setMessageSearchMatchIndex((prev) => {
        const next = (prev + delta + matches.length) % matches.length;
        const idx = matches[next]!;
        requestAnimationFrame(() => {
          const list = Platform.OS === 'web' ? listRef.current : listRefNative.current;
          list?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.35 });
        });
        return next;
      });
    },
    [messageSearchMatchingIndices]
  );

  const renderItem = useCallback(
    ({ item, index }: { item: ChatListMessage; index: number }) => {
      const t = new Date(item.sentAt);
      const time = formatBubbleTime(t);
      const imBubble = imageBubbleMaxForMessage(item);
      const isStickerBubble = messageUsesStickerImageLayout(item);
      const isOutgoing = isOutgoingChatMessage(item, userId);
      const ghostTextMeta =
        item.kind === 'text'
          ? (item as { ghostCanTogglePublic?: boolean; ghostPublic?: boolean })
          : {};
      const showUserGhostRevealEye =
        isOutgoing && item.kind === 'text' && Boolean(ghostTextMeta.ghostCanTogglePublic);
      const userGhostIsPublic = Boolean(ghostTextMeta.ghostPublic);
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
      const supportAdminDisplayName =
        !isOutgoing &&
        'supportAdminDisplayName' in item &&
        typeof (item as { supportAdminDisplayName?: string }).supportAdminDisplayName === 'string'
          ? String((item as { supportAdminDisplayName?: string }).supportAdminDisplayName).trim()
          : '';
      const incomingSenderKind =
        !isOutgoing && 'senderKind' in item && typeof (item as { senderKind?: string }).senderKind === 'string'
          ? String((item as { senderKind?: string }).senderKind).toLowerCase()
          : '';
      const senderAvatarUrl = 'senderAvatarUrl' in item ? item.senderAvatarUrl : undefined;
      const incomingProfileUserId = (() => {
        if (isOutgoing) return '';
        if (incomingSenderKind === 'support') return '';
        const sid = typeof item.senderId === 'string' ? item.senderId.trim() : '';
        if (sid) return sid;
        if (chatMode === 'dm') {
          const p = routeTarget.trim();
          if (p && p !== 'main' && !p.toLowerCase().startsWith('support:')) return p;
        }
        return '';
      })();
      const translatedText = translations[item.id]?.text?.trim() || '';
      const incomingBubbleMax = isStickerBubble
        ? STICKER_BUBBLE_MAX + 8
        : Math.max(120, bubbleLayoutMax - 44);
      const editedAtValue = (item as { editedAt?: unknown }).editedAt;
      const isEdited =
        (typeof editedAtValue === 'number' && editedAtValue > 0) ||
        (item as { isEdited?: boolean }).isEdited === true ||
        (item as { status?: string }).status === 'edited';
      /** Pending rows only use uploading | failed; overlay time once server media exists. */
      const showTimeOnMedia = item.kind === 'image' || item.kind === 'video';
      /** Image bubbles: compact under-sticker time for sticker layout; pending stickers always get a label. */
      const imageTimeOverlayForBubble =
        item.kind === 'image'
          ? isStickerBubble
            ? formatStickerCaptionTime(t)
            : time
          : item.kind === 'image_pending'
            ? isStickerBubble
              ? formatStickerCaptionTime(t)
              : showTimeOnMedia
                ? time
                : undefined
            : undefined;
      /** Stickers: single tap opens viewer (no double-tap delay). Pending upload: no reply gesture. */
      const imageDoubleTapToReply =
        isStickerBubble || (item.kind === 'image_pending' && item.uploadStatus === 'uploading')
          ? undefined
          : () => applyQuickReply(item);
      const videoFlushLayout =
        (item.kind === 'video' || item.kind === 'video_pending') &&
        !quoted &&
        !isStickerBubble;
      /** Standalone photo: no inner bubble padding so the image fills the bubble (like video). */
      const imageFlushLayout =
        (item.kind === 'image' || item.kind === 'image_pending') && !quoted && !isStickerBubble;
      const mediaFlushLayout = videoFlushLayout || imageFlushLayout;
      const videoMediaMaxW = videoFlushLayout
        ? Math.max(96, incomingBubbleMax)
        : bubbleMediaMaxW;
      const videoMediaMaxH = videoFlushLayout ? bubbleVideoFlushMaxH : bubbleMediaMaxH;
      const imageBubbleMaxW = imageFlushLayout ? Math.max(96, incomingBubbleMax) : imBubble.w;
      const imageBubbleMaxH = imageFlushLayout ? bubbleVideoFlushMaxH : imBubble.h;
      const isPlainTextBody = item.kind === 'text' || item.kind == null;
      /** Time always in a fixed footer row (not inline) so the clock stays in one place. */
      const showInlineTextMeta = false;
      /** Tombstones keep time inline; plain text uses the footer row only. */
      const showListMeta =
        isPlainTextBody &&
        !showTimeOnMedia &&
        !isVoiceKind &&
        item.kind !== 'deleted';
      const plainBodyIsEmpty =
        isPlainTextBody &&
        normalizePlainMessageBody(typeof item.text === 'string' ? item.text : '').length === 0;
      const receiptColor =
        chatMode === 'dm' ? dmReceiptColorForOutgoing(item, userId, chatMode, dmPeerLastReadAt) : null;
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
      const isSystemDmLine =
        (item.kind === 'text' || item.kind == null) &&
        (item as { senderKind?: string }).senderKind === 'system';
      const prevItem = index > 0 ? messages[index - 1] : null;
      const sameSenderAsPrev =
        !!prevItem &&
        isOutgoingChatMessage(prevItem, userId) === isOutgoing &&
        String(prevItem.senderId || '') === String(item.senderId || '');
      const spacingTop = prevItem ? (sameSenderAsPrev ? 4 : 12) : 0;
      const isDeleting = Boolean(deletingMessageIds[item.id]);
      const rowReaction = localMessageReactions[item.id];
      const messageEntering = isOutgoing
        ? FadeInRight.duration(170).springify().damping(19).stiffness(240)
        : FadeInLeft.duration(170).springify().damping(19).stiffness(240);
      const messageExiting = FadeOutUp.duration(140);
      if (isSystemDmLine) {
        return (
          <Animated.View
            entering={FadeInDown.duration(160)}
            exiting={FadeOutUp.duration(120)}
            layout={LinearTransition.springify().damping(18).stiffness(220)}
            style={[styles.messageRowColumn, spacingTop ? { marginTop: spacingTop } : null]}
          >
            <View style={styles.systemMsgWrap}>
              <Text style={[styles.systemMsgText, darkMode && styles.systemMsgTextDark]}>
                {typeof item.text === 'string' ? item.text : ''}
              </Text>
            </View>
          </Animated.View>
        );
      }
      const isEddieAgent = item.kind === 'text' && item.senderId === EDDIE_AGENT_ID && !isOutgoing;
      const isGhostAgent = item.kind === 'text' && item.senderId === GHOST_AGENT_ID && !isOutgoing;
      if (isEddieAgent || isGhostAgent) {
        const AgentIcon = isGhostAgent ? Ghost : Sparkles;
        const agentTitle = isGhostAgent ? 'Ghost Security' : 'Eddie Companion';
        const chartPayload = parseAgentChartPayload(item.text || '');
        const ghostMeta =
          (isGhostAgent || isEddieAgent) && item.kind === 'text'
            ? (item as {
                ghostContentHidden?: boolean;
                ghostCanTogglePublic?: boolean;
                ghostPublic?: boolean;
              })
            : {};
        const ghostContentHidden = Boolean((isGhostAgent || isEddieAgent) && ghostMeta.ghostContentHidden);
        const ghostCanToggle = Boolean((isGhostAgent || isEddieAgent) && ghostMeta.ghostCanTogglePublic && userId);
        const ghostIsPublic = Boolean((isGhostAgent || isEddieAgent) && ghostMeta.ghostPublic);
        const ghostToggleColor = darkMode ? '#fecaca' : '#991b1b';
        const compactAgentChart = windowWidth <= 420;
        const resolvedChartSize =
          chartPayload.chart?.size ||
          (compactAgentChart ? 'small' : 'normal');
        const agentTripleTranslate =
          userId &&
          !powerSavingEnabled &&
          autoTranslateEnabled &&
          messagePlainTextForTranslate(item)
            ? () => {
                void translateMessageIntoPreferredLang(item, { force: true });
              }
            : undefined;
        const parsedPlain =
          typeof chartPayload.plainText === 'string' ? chartPayload.plainText.trim() : '';
        const agentVisibleBody =
          parsedPlain.length > 0
            ? String(chartPayload.plainText ?? '')
            : typeof item.text === 'string'
              ? item.text
              : '';
        return (
          <Animated.View
            entering={FadeInDown.duration(160)}
            exiting={FadeOutUp.duration(120)}
            layout={LinearTransition.springify().damping(18).stiffness(220)}
            style={[styles.messageRowColumn, spacingTop ? { marginTop: spacingTop } : null]}
          >
            <SwipeableMessageBubble
              onQuickReply={() => applyQuickReply(item)}
              doubleTapEnabled
              swipeEnabled
              disabled={false}
              onTripleTapTranslate={agentTripleTranslate}
            >
              <Pressable
                style={styles.agentMessageRow}
                delayLongPress={Platform.OS === 'web' ? undefined : 220}
                onLongPress={
                  Platform.OS === 'web' ? undefined : () => openNativeMessageContextMenu(item)
                }
                {...webContextMenuProps}
              >
                <View style={styles.agentCardLeadRow}>
                  {(isGhostAgent || isEddieAgent) && ghostCanToggle ? (
                    <Pressable
                      hitSlop={8}
                      onPress={() => void toggleGhostPublicForMessage(item.id, !ghostIsPublic)}
                      style={({ pressed }) => [styles.agentGhostToggleOutside, pressed && { opacity: 0.65 }]}
                      accessibilityRole="button"
                      accessibilityLabel={
                        ghostIsPublic
                          ? isGhostAgent
                            ? 'Hide Ghost Security reply from others in this chat'
                            : 'Hide Eddie Companion reply from others in this chat'
                          : isGhostAgent
                            ? 'Show Ghost Security reply to everyone in this chat'
                            : 'Show Eddie Companion reply to everyone in this chat'
                      }
                    >
                      {ghostIsPublic ? (
                        <EyeOff size={18} color={ghostToggleColor} strokeWidth={2.4} />
                      ) : (
                        <Eye size={18} color={ghostToggleColor} strokeWidth={2.4} />
                      )}
                    </Pressable>
                  ) : null}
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
                      ghostContentHidden ? { opacity: 0.9 } : null,
                    ]}
                  >
                  {quoted ? (
                    <MessageInlineReply
                      reply={quoted}
                      currentUserId={userId}
                      onPressOrig={() => void scrollToMessageId(quoted.messageId)}
                      bubbleVariant="incoming"
                      dense={false}
                      onMentionPress={openProfileFromMention}
                      highlightQuery={messageSearchActiveHighlight}
                    />
                  ) : null}
                  <View style={styles.agentMessageHeadOuter}>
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
                            color={
                              isGhostAgent ? (darkMode ? '#fecaca' : '#7f1d1d') : darkMode ? '#bae6fd' : '#0c4a6e'
                            }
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
                  </View>
                  {agentVisibleBody.trim().length > 0 ? (
                    <Text
                      selectable={Platform.OS !== 'web'}
                      style={[
                        styles.agentMessageBody,
                        isGhostAgent && styles.agentMessageBodyGhost,
                        !darkMode && styles.agentMessageBodyLight,
                        !darkMode && isGhostAgent && styles.agentMessageBodyGhostLight,
                      ]}
                    >
                      <MentionTextParts
                        text={agentVisibleBody.trim()}
                        isOutgoing={false}
                        plainStyle={[
                          styles.agentMessageBody,
                          isGhostAgent && styles.agentMessageBodyGhost,
                          !darkMode && styles.agentMessageBodyLight,
                          !darkMode && isGhostAgent && styles.agentMessageBodyGhostLight,
                        ]}
                        onMentionPress={openProfileFromMention}
                        highlightQuery={messageSearchActiveHighlight}
                      />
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
              </Pressable>
            </SwipeableMessageBubble>
            {messageSupportsLocalReaction(item) && localMessageReactions[item.id] ? (
              <MessageReactionStrip
                emoji={localMessageReactions[item.id]}
                isOutgoing={false}
                onClear={() => applyChatReaction(item.id, localMessageReactions[item.id]!)}
              />
            ) : null}
          </Animated.View>
        );
      }
      return (
        <Animated.View
          entering={messageEntering}
          exiting={messageExiting}
          layout={LinearTransition.springify().damping(18).stiffness(220)}
          style={[
            styles.messageRowColumn,
            spacingTop ? { marginTop: spacingTop } : null,
            isDeleting ? styles.messageRowDeleting : null,
          ]}
        >
          <View style={[styles.bubbleRow, isOutgoing && styles.bubbleRowOutgoing]}>
            {!isOutgoing ? (
              <View style={styles.incomingMessageRow}>
                <Pressable
                  onPress={() => {
                    if (incomingProfileUserId) onOpenUserProfile?.(incomingProfileUserId);
                  }}
                  disabled={!incomingProfileUserId}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="View profile"
                >
                  {senderAvatarUrl ? (
                    <Image
                      source={{ uri: senderAvatarUrl }}
                      style={[styles.rowAvatar, { borderWidth: 1, borderColor: listAvatarBorder }]}
                    />
                  ) : (
                    <View
                      style={[
                        styles.rowAvatar,
                        styles.rowAvatarFallback,
                        { borderWidth: 1, borderColor: listAvatarBorder },
                      ]}
                    >
                      <Text style={styles.rowAvatarFallbackText}>{senderInitial}</Text>
                    </View>
                  )}
                </Pressable>
                <View style={styles.incomingBubbleWrap}>
                  <Pressable
                    onPress={() => {
                      if (incomingProfileUserId) onOpenUserProfile?.(incomingProfileUserId);
                    }}
                    disabled={!incomingProfileUserId}
                    hitSlop={{ top: 4, bottom: 4, left: 0, right: 12 }}
                    accessibilityRole="button"
                    accessibilityLabel="View profile"
                  >
                    <Text style={styles.senderNameTop} numberOfLines={1}>
                      {senderName}
                    </Text>
                    {senderName === 'Support' && supportAdminDisplayName ? (
                      <Text style={styles.supportAdminTag} numberOfLines={1}>
                        {`Admin: ${supportAdminDisplayName}`}
                      </Text>
                    ) : null}
                  </Pressable>
                  <Pressable
                    style={[
                      { pointerEvents: Platform.OS === 'web' ? 'box-none' : 'auto' },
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
                        !powerSavingEnabled &&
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
                            isStickerBubble ? styles.bubbleSticker : bubbleSkin,
                            mediaFlushLayout && styles.bubbleMediaFlush,
                            mediaFlushLayout && styles.bubbleMediaFlushRadius,
                            isVoiceKind && styles.bubbleVoiceTight,
                            isPlainTextBody && showListMeta && styles.bubblePlainWithMeta,
                            plainBodyIsEmpty && showListMeta && styles.bubblePlainMetaOnly,
                            { maxWidth: incomingBubbleMax },
                            !isStickerBubble && bubbleShadow,
                            Platform.OS === 'web' && !isStickerBubble && styles.bubbleWebFlat,
                          ]}
                        >
                          {quoted ? (
                            <MessageInlineReply
                              reply={quoted}
                              currentUserId={userId}
                              onPressOrig={() => void scrollToMessageId(quoted.messageId)}
                              bubbleVariant="incoming"
                              dense={isVoiceKind}
                              onMentionPress={openProfileFromMention}
                              highlightQuery={messageSearchActiveHighlight}
                            />
                          ) : null}
                          {item.kind === 'deleted' ? (
                            <Text style={styles.bubbleText}>
                              <HighlightedPlainText
                                text={item.text?.trim() ? item.text : 'This message was deleted'}
                                highlightQuery={messageSearchActiveHighlight}
                                style={styles.deletedBubbleBody}
                                matchStyle={styles.messageSearchHlMatch}
                              />
                              <Text style={styles.deletedTombstoneMeta}>
                                {`\u00A0\u00A0`}
                                {time}
                              </Text>
                            </Text>
                          ) : item.kind === 'voice' ? (
                            <VoiceBubble
                              messageId={item.id}
                              mediaUrl={item.mediaUrl}
                              audioBase64={item.audioBase64}
                              mimeType={item.mimeType}
                              durationMs={item.durationMs}
                              voiceTranscript={item.voiceTranscript}
                              senderInitial={voiceInitial}
                              senderAvatarUrl={senderAvatarUrl}
                              sentTimeLabel={time}
                              tone={voiceTone}
                              fillWidth={!!quoted}
                              highlightQuery={messageSearchActiveHighlight}
                            />
                          ) : item.kind === 'voice_pending' ? (
                            <View>
                              <VoiceBubble
                                messageId={item.id}
                                mediaUrl={item.playUri}
                                mimeType={item.mimeType}
                                durationMs={item.durationMs}
                                voiceTranscript={item.voiceTranscript}
                                senderInitial={voiceInitial}
                                senderAvatarUrl={senderAvatarUrl}
                                sentTimeLabel={time}
                                tone={voiceTone}
                                fillWidth={!!quoted}
                                highlightQuery={messageSearchActiveHighlight}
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
                              <ImageBubble
                                uri={item.localPreviewUri}
                                width={item.width}
                                height={item.height}
                                maxWidth={imageBubbleMaxW}
                                maxHeight={imageBubbleMaxH}
                                displayMode={isStickerBubble ? 'sticker' : 'default'}
                                timeOverlay={imageTimeOverlayForBubble}
                                timeOverlayVariant={timeOverlayVariant}
                                sendingOverlay={item.uploadStatus === 'uploading'}
                                onStickerPress={
                                  isStickerBubble && item.uploadStatus !== 'uploading'
                                    ? () =>
                                        setStickerQuickSheet({
                                          imageUrl: item.localPreviewUri,
                                          messageId: item.id,
                                        })
                                    : undefined
                                }
                                onOpen={
                                  isStickerBubble
                                    ? undefined
                                    : item.uploadStatus !== 'uploading'
                                      ? () =>
                                          setImageViewer({
                                            imageUrl: item.localPreviewUri,
                                            thumbnailUrl: item.localPreviewUri,
                                            messageId: item.id,
                                            senderName: chatMessageAuthorLabel(item, userId),
                                            createdAt: item.sentAt,
                                            isSticker: item.sticker === true,
                                          })
                                      : undefined
                                }
                                flushInBubble={imageFlushLayout}
                                bubbleTone={timeOverlayVariant === 'outgoing' ? 'outgoing' : 'incoming'}
                                onQuickReplyDoubleTap={imageDoubleTapToReply}
                              />
                              {item.uploadStatus === 'failed' ? (
                                <Text style={styles.imageFail}>Could not send — tap the media button to try again.</Text>
                              ) : null}
                            </View>
                          ) : item.kind === 'video_pending' ? (
                            <View>
                              <VideoMessageBubble
                                uri={item.localPreviewUri}
                                width={item.width}
                                height={item.height}
                                maxWidth={videoMediaMaxW}
                                maxHeight={videoMediaMaxH}
                                timeOverlay={showTimeOnMedia ? time : undefined}
                                timeOverlayVariant={timeOverlayVariant}
                                sendingOverlay={item.uploadStatus === 'uploading'}
                              />
                              {item.uploadStatus === 'failed' ? (
                                <Text style={styles.imageFail}>Could not send video — tap the media button to try again.</Text>
                              ) : null}
                            </View>
                          ) : item.kind === 'video' ? (
                            <VideoMessageBubble
                              uri={item.mediaUrl}
                              width={item.width}
                              height={item.height}
                              maxWidth={videoMediaMaxW}
                              maxHeight={videoMediaMaxH}
                              timeOverlay={showTimeOnMedia ? time : undefined}
                              timeOverlayVariant={timeOverlayVariant}
                            />
                          ) : item.kind === 'image' ? (
                            <ImageBubble
                              uri={
                                Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2
                                  ? item.mediaUrls[0]
                                  : item.thumbnailUrl || item.mediaUrl
                              }
                              galleryUris={
                                Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2
                                  ? item.mediaUrls
                                  : undefined
                              }
                              galleryThumbnailUris={
                                Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2
                                  ? item.mediaUrls.map((u, i) =>
                                      i === 0 && item.thumbnailUrl ? item.thumbnailUrl : u
                                    )
                                  : undefined
                              }
                              width={item.width}
                              height={item.height}
                              maxWidth={imageBubbleMaxW}
                              maxHeight={imageBubbleMaxH}
                              displayMode={isStickerBubble ? 'sticker' : 'default'}
                              timeOverlay={imageTimeOverlayForBubble}
                              timeOverlayVariant={timeOverlayVariant}
                              onStickerPress={
                                isStickerBubble
                                  ? (slide) =>
                                      setStickerQuickSheet({
                                        imageUrl: stickerPrimaryUrlFromImageMessage(item, slide),
                                        messageId: item.id,
                                      })
                                  : undefined
                              }
                              onOpen={
                                isStickerBubble
                                  ? undefined
                                  : (slide) =>
                                      setImageViewer(buildImageViewerState(item, userId, slide))
                              }
                              flushInBubble={imageFlushLayout}
                              bubbleTone={timeOverlayVariant === 'outgoing' ? 'outgoing' : 'incoming'}
                              onQuickReplyDoubleTap={imageDoubleTapToReply}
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
                              highlightQuery={messageSearchActiveHighlight}
                            />
                          ) : (
                            <TextBubble
                              text={item.text}
                              time={time}
                              isOutgoing={false}
                              edited={isEdited}
                              showInlineMeta={showInlineTextMeta}
                              textStyle={[styles.bubbleText, styles.bubbleTextIncoming]}
                              metaIncomingColor={CHAT_BUBBLE.metaIncoming}
                              metaOutgoingColor={CHAT_BUBBLE.metaOutgoing}
                              onMentionPress={openProfileFromMention}
                              highlightQuery={messageSearchActiveHighlight}
                            />
                          )}
                          {showListMeta ? (
                            <View
                              style={[
                                styles.metaRow,
                                styles.metaRowFootIncoming,
                                plainBodyIsEmpty && styles.metaRowTight,
                              ]}
                            >
                              {receiptColor ? (
                                <View
                                  style={[styles.dmReceiptDot, { backgroundColor: receiptColor }]}
                                />
                              ) : null}
                              <Text style={[styles.meta, styles.metaIncoming]}>{time}</Text>
                            </View>
                          ) : null}
                        </View>
                        {messageSupportsLocalReaction(item) && rowReaction ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Remove reaction"
                            onPress={() => applyChatReaction(item.id, rowReaction)}
                            style={({ pressed }) => [
                              styles.reactionCornerBadge,
                              styles.reactionCornerIncoming,
                              pressed && styles.reactionCornerBadgePressed,
                            ]}
                          >
                            <Text style={styles.reactionCornerEmoji}>{rowReaction}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </SwipeableMessageBubble>
                  </Pressable>
                  {translatedText ? (
                    <View style={[styles.translatedCard, styles.translatedCardIncoming]}>
                      <Text style={[styles.translatedText, styles.translatedCaptionIncoming]}>
                        <MentionTextParts
                          text={translatedText}
                          isOutgoing={false}
                          onMentionPress={openProfileFromMention}
                          highlightQuery={messageSearchActiveHighlight}
                        />
                      </Text>
                      <Text style={styles.translatedBy}>Translated by Circle</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : (
            <View style={[styles.outgoingRow, showUserGhostRevealEye && styles.outgoingRowWithLead]}>
              {showUserGhostRevealEye ? (
                <Pressable
                  hitSlop={10}
                  onPress={() => void toggleGhostPublicForMessage(item.id, !userGhostIsPublic)}
                  style={({ pressed }) => [styles.userGhostRevealEye, pressed && { opacity: 0.72 }]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    userGhostIsPublic
                      ? 'Hide your /ghost command from others in this chat'
                      : 'Show your /ghost command to everyone in this chat'
                  }
                >
                  {userGhostIsPublic ? (
                    <EyeOff size={20} color={darkMode ? '#7dd3fc' : '#0369a1'} strokeWidth={2.4} />
                  ) : (
                    <Eye size={20} color={darkMode ? '#7dd3fc' : '#0369a1'} strokeWidth={2.4} />
                  )}
                </Pressable>
              ) : null}
              <Pressable
                style={[
                  { pointerEvents: Platform.OS === 'web' ? 'box-none' : 'auto' },
                  styles.bubbleOuter,
                  isOutgoing && styles.bubbleOuterOutgoing,
                  showUserGhostRevealEye && styles.bubbleOuterOutgoingFlex,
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
                !powerSavingEnabled &&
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
                {isOutgoing && !isStickerBubble ? (
                  <View style={[styles.outgoingTail, { pointerEvents: 'none' }]} />
                ) : null}
                <View
                  style={[
                    styles.bubble,
                    isStickerBubble ? styles.bubbleSticker : bubbleSkin,
                    mediaFlushLayout && styles.bubbleMediaFlush,
                    mediaFlushLayout && styles.bubbleMediaFlushRadius,
                    isVoiceKind && styles.bubbleVoiceTight,
                    isPlainTextBody && showListMeta && styles.bubblePlainWithMeta,
                    plainBodyIsEmpty && showListMeta && styles.bubblePlainMetaOnly,
                    { maxWidth: incomingBubbleMax },
                    !isStickerBubble && bubbleShadow,
                    Platform.OS === 'web' && !isStickerBubble && styles.bubbleWebFlat,
                  ]}
                >
              {quoted ? (
                <MessageInlineReply
                  reply={quoted}
                  currentUserId={userId}
                  onPressOrig={() => void scrollToMessageId(quoted.messageId)}
                  bubbleVariant={isOutgoing ? 'outgoing' : 'incoming'}
                  dense={isVoiceKind}
                  onMentionPress={openProfileFromMention}
                  highlightQuery={messageSearchActiveHighlight}
                />
              ) : null}
              {item.kind === 'deleted' ? (
                <Text style={styles.bubbleText}>
                  <HighlightedPlainText
                    text={item.text?.trim() ? item.text : 'This message was deleted'}
                    highlightQuery={messageSearchActiveHighlight}
                    style={[styles.deletedBubbleBody, isOutgoing && styles.deletedBubbleBodyOutgoing]}
                    matchStyle={styles.messageSearchHlMatch}
                  />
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
                <VoiceBubble
                  messageId={item.id}
                  mediaUrl={item.mediaUrl}
                  audioBase64={item.audioBase64}
                  mimeType={item.mimeType}
                  durationMs={item.durationMs}
                  voiceTranscript={item.voiceTranscript}
                  senderInitial={voiceInitial}
                  senderAvatarUrl={senderAvatarUrl}
                  sentTimeLabel={time}
                  receiptDotColor={receiptColor ?? undefined}
                  tone={voiceTone}
                  fillWidth={!!quoted}
                  highlightQuery={messageSearchActiveHighlight}
                />
              ) : item.kind === 'voice_pending' ? (
                <View>
                  <VoiceBubble
                    messageId={item.id}
                    mediaUrl={item.playUri}
                    mimeType={item.mimeType}
                    durationMs={item.durationMs}
                    voiceTranscript={item.voiceTranscript}
                    senderInitial={voiceInitial}
                    senderAvatarUrl={senderAvatarUrl}
                    sentTimeLabel={time}
                    receiptDotColor={receiptColor ?? undefined}
                    tone={voiceTone}
                    fillWidth={!!quoted}
                    highlightQuery={messageSearchActiveHighlight}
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
                  <ImageBubble
                    uri={item.localPreviewUri}
                    width={item.width}
                    height={item.height}
                    maxWidth={imageBubbleMaxW}
                    maxHeight={imageBubbleMaxH}
                    displayMode={isStickerBubble ? 'sticker' : 'default'}
                    timeOverlay={imageTimeOverlayForBubble}
                    timeOverlayVariant={timeOverlayVariant}
                    receiptDotColor={receiptColor ?? undefined}
                    sendingOverlay={item.uploadStatus === 'uploading'}
                    onStickerPress={
                      isStickerBubble && item.uploadStatus !== 'uploading'
                        ? () =>
                            setStickerQuickSheet({
                              imageUrl: item.localPreviewUri,
                              messageId: item.id,
                            })
                        : undefined
                    }
                    onOpen={
                      isStickerBubble
                        ? undefined
                        : item.uploadStatus !== 'uploading'
                          ? () =>
                              setImageViewer({
                                imageUrl: item.localPreviewUri,
                                thumbnailUrl: item.localPreviewUri,
                                messageId: item.id,
                                senderName: chatMessageAuthorLabel(item, userId),
                                createdAt: item.sentAt,
                                isSticker: item.sticker === true,
                              })
                          : undefined
                    }
                    flushInBubble={imageFlushLayout}
                    bubbleTone={timeOverlayVariant === 'outgoing' ? 'outgoing' : 'incoming'}
                    onQuickReplyDoubleTap={imageDoubleTapToReply}
                  />
                  {item.uploadStatus === 'failed' ? (
                    <Text style={styles.imageFail}>Could not send — tap the media button to try again.</Text>
                  ) : null}
                </View>
              ) : item.kind === 'video_pending' ? (
                <View>
                  <VideoMessageBubble
                    uri={item.localPreviewUri}
                    width={item.width}
                    height={item.height}
                    maxWidth={videoMediaMaxW}
                    maxHeight={videoMediaMaxH}
                    timeOverlay={showTimeOnMedia ? time : undefined}
                    timeOverlayVariant={timeOverlayVariant}
                    receiptDotColor={receiptColor ?? undefined}
                    sendingOverlay={item.uploadStatus === 'uploading'}
                  />
                  {item.uploadStatus === 'failed' ? (
                    <Text style={styles.imageFail}>Could not send video — tap the media button to try again.</Text>
                  ) : null}
                </View>
              ) : item.kind === 'video' ? (
                <VideoMessageBubble
                  uri={item.mediaUrl}
                  width={item.width}
                  height={item.height}
                  maxWidth={videoMediaMaxW}
                  maxHeight={videoMediaMaxH}
                  timeOverlay={showTimeOnMedia ? time : undefined}
                  timeOverlayVariant={timeOverlayVariant}
                  receiptDotColor={receiptColor ?? undefined}
                />
              ) : item.kind === 'image' ? (
                <ImageBubble
                  uri={
                    Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2
                      ? item.mediaUrls[0]
                      : item.thumbnailUrl || item.mediaUrl
                  }
                  galleryUris={
                    Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2
                      ? item.mediaUrls
                      : undefined
                  }
                  galleryThumbnailUris={
                    Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2
                      ? item.mediaUrls.map((u, i) =>
                          i === 0 && item.thumbnailUrl ? item.thumbnailUrl : u
                        )
                      : undefined
                  }
                  width={item.width}
                  height={item.height}
                  maxWidth={imageBubbleMaxW}
                  maxHeight={imageBubbleMaxH}
                  displayMode={isStickerBubble ? 'sticker' : 'default'}
                  timeOverlay={imageTimeOverlayForBubble}
                  timeOverlayVariant={timeOverlayVariant}
                  receiptDotColor={receiptColor ?? undefined}
                  onStickerPress={
                    isStickerBubble
                      ? (slide) =>
                          setStickerQuickSheet({
                            imageUrl: stickerPrimaryUrlFromImageMessage(item, slide),
                            messageId: item.id,
                          })
                      : undefined
                  }
                  onOpen={
                    isStickerBubble
                      ? undefined
                      : (slide) =>
                          setImageViewer(buildImageViewerState(item, userId, slide))
                  }
                  flushInBubble={imageFlushLayout}
                  bubbleTone={timeOverlayVariant === 'outgoing' ? 'outgoing' : 'incoming'}
                  onQuickReplyDoubleTap={imageDoubleTapToReply}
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
                  highlightQuery={messageSearchActiveHighlight}
                />
              ) : (
                <>
                  <TextBubble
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
                    onMentionPress={openProfileFromMention}
                    highlightQuery={messageSearchActiveHighlight}
                  />
                  {translatedText ? (
                    <View style={[styles.translatedCard, styles.translatedCardOutgoing]}>
                      <Text style={[styles.translatedText, styles.translatedCaptionOutgoing]}>
                        <MentionTextParts
                          text={translatedText}
                          isOutgoing={false}
                          onMentionPress={openProfileFromMention}
                          highlightQuery={messageSearchActiveHighlight}
                        />
                      </Text>
                      <Text style={styles.translatedBy}>Translated by Circle</Text>
                    </View>
                  ) : null}
                </>
              )}
              {showListMeta ? (
                <View
                  style={[
                    styles.metaRow,
                    isOutgoing ? styles.metaRowFootOutgoing : styles.metaRowFootIncoming,
                    plainBodyIsEmpty && styles.metaRowTight,
                  ]}
                >
                  {receiptColor ? (
                    <View style={[styles.dmReceiptDot, { backgroundColor: receiptColor }]} />
                  ) : null}
                  <Text
                    style={[
                      styles.meta,
                      isOutgoing ? styles.metaOutgoing : styles.metaIncoming,
                    ]}
                  >
                    {time}
                  </Text>
                </View>
              ) : null}
                </View>
                {messageSupportsLocalReaction(item) && rowReaction ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove reaction"
                    onPress={() => applyChatReaction(item.id, rowReaction)}
                    style={({ pressed }) => [
                      styles.reactionCornerBadge,
                      isOutgoing ? styles.reactionCornerOutgoing : styles.reactionCornerIncoming,
                      pressed && styles.reactionCornerBadgePressed,
                    ]}
                  >
                    <Text style={styles.reactionCornerEmoji}>{rowReaction}</Text>
                  </Pressable>
                ) : null}
              </View>
            </SwipeableMessageBubble>
              </Pressable>
            </View>
            )}
          </View>
        </Animated.View>
      );
    },
    [
      userId,
      applyQuickReply,
      applyChatReaction,
      localMessageReactions,
      toggleGhostPublicForMessage,
      darkMode,
      scrollToMessageId,
      bubbleLayoutMax,
      bubbleMediaMaxW,
      bubbleMediaMaxH,
      imageBubbleMaxForMessage,
      translations,
      openMessageContextMenu,
      openNativeMessageContextMenu,
      autoTranslateEnabled,
      powerSavingEnabled,
      translateMessageIntoPreferredLang,
      listAvatarBorder,
      onOpenUserProfile,
      openProfileFromMention,
      chatMode,
      routeTarget,
      dmPeerLastReadAt,
      messageSearchActiveHighlight,
      messages,
      deletingMessageIds,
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
      paddingTop: 12,
      paddingHorizontal: 4,
      flexGrow: 1,
      paddingBottom:
        90 +
        LIST_TAIL_PADDING +
        FLOATING_COMPOSER_SPACE +
        composerBottomInset +
        (composerAccessory ? ACCESSORY_LIST_PAD : 0) +
        (attachSheetOpen ? ATTACH_SHEET_LIST_PAD : 0) +
        (peerIsTyping ? PEER_TYPING_LIST_PAD : 0),
    }),
    [composerBottomInset, composerAccessory, attachSheetOpen, peerIsTyping]
  );

  const accessoryOpen = composerAccessory != null;
  const attachOrAccessoryOpen = accessoryOpen || attachSheetOpen;

  const openSmileyPanel = useCallback(() => {
    setComposerAccessory({ tab: 'emoji' });
    requestAnimationFrame(() => {
      composerRef.current?.focusInput();
    });
  }, []);

  const collapseComposerAccessory = useCallback(() => {
    setComposerAccessory(null);
    requestAnimationFrame(() => {
      composerRef.current?.focusInput();
    });
  }, []);

  const onAccessoryCloseOnly = useCallback(() => {
    setComposerAccessory(null);
  }, []);

  const openSmileyFromAttachSheet = useCallback(() => {
    setAttachSheetOpen(false);
    openSmileyPanel();
  }, [openSmileyPanel]);

  const openMediaFromAttachSheet = useCallback(() => {
    if (!connected || !chatContextReady) return;
    setAttachSheetOpen(false);
    setComposerAccessory(null);
    Keyboard.dismiss();
    setMediaAttachOpen(true);
  }, [connected, chatContextReady]);

  const onAccessoryTabChange = useCallback((tab: AccessoryTabId) => {
    setComposerAccessory((prev) => (prev ? { tab } : { tab }));
  }, []);

  useEffect(() => {
    if (composerAccessory) setAttachSheetOpen(false);
  }, [composerAccessory]);

  /** Hide OS keyboard when the inline attach strip opens (keyboard-style panel above the composer). */
  useEffect(() => {
    if (!attachSheetOpen) return;
    Keyboard.dismiss();
  }, [attachSheetOpen]);

  const askEddieCoach = useCallback(
    async (query: string) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) {
        throw new Error('Chat is not ready yet.');
      }
      const { text } = await postEddieCoach(uid, cid, query);
      return text;
    },
    [userId, chatId]
  );

  const appendDraftChar = useCallback((ch: string) => {
    setDraft((d) => `${d}${ch}`);
  }, []);

  if (sessionError) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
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
        powerSavingEnabled={powerSavingEnabled}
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
        onTogglePowerSaving={(enabled) => {
          setPowerSavingEnabled(enabled);
          void savePowerSavingEnabled(enabled);
          if (enabled && autoTranslateEnabled) {
            setAutoTranslateEnabled(false);
            void persistTranslationPrefs({
              targetLang: preferredLangCode,
              autoTranslateEnabled: false,
            });
          }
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
    <SafeAreaView style={[styles.safe, darkMode && styles.safeDark]} edges={['top']}>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <ScreenProfiler id="Chat">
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
              {chatMode === 'dm' && onOpenUserProfile && !isSupportDmChat ? (
                <Pressable
                  onPress={openDmHeaderAvatarQuickMenu}
                  style={({ pressed }) => [pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityLabel={isZh ? '快捷菜单' : 'Quick menu'}
                >
                  <View ref={dmHeaderAvatarAnchorRef} collapsable={false} style={styles.headerAvatarOuter}>
                    <View
                      style={[
                        styles.avatarWrap,
                        darkMode && styles.avatarWrapDark,
                        { borderWidth: 1, borderColor: listAvatarBorder },
                      ]}
                    >
                      {roomAvatarUrl ? (
                        <Image source={{ uri: roomAvatarUrl }} style={styles.headerAvatarImage} />
                      ) : (
                        <Text style={[styles.avatarText, darkMode && styles.avatarTextDark]}>{headerAvatarLabel}</Text>
                      )}
                    </View>
                    {dmPeerFlagSource ? (
                      <Image
                        source={dmPeerFlagSource}
                        style={[
                          styles.headerAvatarCountryFlag,
                          darkMode && styles.headerAvatarCountryFlagDark,
                        ]}
                        resizeMode="cover"
                        accessibilityLabel="Peer country"
                      />
                    ) : null}
                    {dmPeerPresence.online ? (
                      <View
                        style={[
                          styles.headerOnlineDot,
                          { borderColor: darkMode ? '#000000' : '#eef1f3' },
                        ]}
                        accessibilityLabel="Online"
                      />
                    ) : null}
                  </View>
                </Pressable>
              ) : (
                <View style={styles.headerAvatarOuter}>
                  <View
                    style={[
                      styles.avatarWrap,
                      darkMode && styles.avatarWrapDark,
                      { borderWidth: 1, borderColor: listAvatarBorder },
                    ]}
                  >
                    {roomAvatarUrl ? (
                      <Image source={{ uri: roomAvatarUrl }} style={styles.headerAvatarImage} />
                    ) : (
                      <Text style={[styles.avatarText, darkMode && styles.avatarTextDark]}>{headerAvatarLabel}</Text>
                    )}
                  </View>
                  {dmPeerFlagSource ? (
                    <Image
                      source={dmPeerFlagSource}
                      style={[
                        styles.headerAvatarCountryFlag,
                        darkMode && styles.headerAvatarCountryFlagDark,
                      ]}
                      resizeMode="cover"
                      accessibilityLabel="Peer country"
                    />
                  ) : null}
                </View>
              )}
              <Pressable
                style={({ pressed }) => [styles.headerMeta, pressed && styles.headerMetaPressed]}
                onPress={() => {
                  if (chatMode === 'dm' && onOpenUserProfile && !isSupportDmChat) {
                    openDmPeerProfile();
                    return;
                  }
                  if (chatMode === 'group') {
                    setGroupInfoOpen(true);
                    return;
                  }
                  setSettingsVisible(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={
                  chatMode === 'dm' && onOpenUserProfile && !isSupportDmChat
                    ? 'View profile'
                    : chatMode === 'group'
                      ? 'Group info'
                      : `Open ${roomTitle} settings`
                }
              >
                <Text style={[styles.title, darkMode && styles.titleDark]} numberOfLines={1}>
                  {chatMode === 'dm' && dmUiSecret ? `${roomTitle} · Secret` : roomTitle}
                </Text>
                {(chatMode === 'circle' || chatMode === 'group') && roomMemberCount !== null ? (
                  <Text style={[styles.headerSubtitle, darkMode && styles.headerSubtitleDark]} numberOfLines={1}>
                    {chatMode === 'group'
                      ? `${formatMemberCount(roomMemberCount)} members`
                      : `${formatMemberCount(roomMemberCount)} subscribers`}
                  </Text>
                ) : chatMode === 'dm' ? (
                  <View style={styles.dmHeaderSubtitleRow}>
                    {peerIsTyping ? (
                      <Animated.View
                        entering={FadeIn.duration(200)}
                        style={styles.dmHeaderTypingLine}
                        accessibilityLabel="Peer is typing"
                      >
                        <Text
                          style={[
                            styles.headerSubtitle,
                            darkMode && styles.headerSubtitleDark,
                            styles.dmHeaderSubtitleText,
                            styles.dmHeaderTypingLabel,
                          ]}
                          numberOfLines={1}
                        >
                          Typing
                        </Text>
                        <PeerTypingDotRow darkMode={darkMode} />
                      </Animated.View>
                    ) : (
                      <Text
                        style={[
                          styles.headerSubtitle,
                          darkMode && styles.headerSubtitleDark,
                          styles.dmHeaderSubtitleText,
                          dmPeerPresence.online &&
                            (darkMode ? styles.headerSubtitleDmOnlineDark : styles.headerSubtitleDmOnline),
                        ]}
                        numberOfLines={1}
                        accessibilityLabel={
                          dmPeerPresence.accessibilityLabel ?? dmPeerPresence.label ?? undefined
                        }
                      >
                        {dmPeerPresence.label ?? ' '}
                      </Text>
                    )}
                  </View>
                ) : (
                  <View style={styles.dmHeaderSubtitleRow}>
                    <Text
                      style={[styles.headerSubtitle, darkMode && styles.headerSubtitleDark, styles.dmHeaderSubtitleText]}
                      numberOfLines={1}
                    >
                      {connected ? 'online' : connectError || ' '}
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>
            <View style={styles.headerActions}>
              {chatMode === 'dm' && chatId && userId ? (
                <>
                  <Pressable
                    style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.65 }]}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Voice call"
                    onPress={() => startDmCallFromHeader('audio')}
                  >
                    <Phone size={20} color={darkMode ? '#cbd5e1' : '#7a8697'} strokeWidth={2.2} />
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.65 }]}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Video call"
                    onPress={() => startDmCallFromHeader('video')}
                  >
                    <Video size={20} color={darkMode ? '#cbd5e1' : '#7a8697'} strokeWidth={2.2} />
                  </Pressable>
                </>
              ) : null}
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
                    ? 'Chat translation on. Messages are translated automatically. Long press to change target language.'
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
              {chatMode !== 'dm' ? (
                <Pressable
                  style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.65 }]}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityHint={
                    chatMode === 'circle' || chatMode === 'group' || chatMode === 'ai'
                      ? 'Circle and app options'
                      : 'App and chat options'
                  }
                  accessibilityLabel="Open menu"
                  onPress={() => setCircleQuickMenuVisible(true)}
                >
                  <Menu size={20} color={darkMode ? '#cbd5e1' : '#7a8697'} strokeWidth={2.2} />
                </Pressable>
              ) : null}
            </View>
          </View>
          {messageSearchOpen ? (
            <View style={[styles.messageSearchRow, darkMode && styles.messageSearchRowDark]}>
              <TextInput
                ref={messageSearchInputRef}
                value={messageSearchQuery}
                onChangeText={setMessageSearchQuery}
                placeholder="Search messages…"
                placeholderTextColor={darkMode ? '#64748b' : '#94a3b8'}
                style={[
                  styles.messageSearchInput,
                  darkMode && styles.messageSearchInputDark,
                  Platform.OS === 'web' &&
                    ({
                      outlineWidth: 0,
                      outlineStyle: 'solid',
                      outlineColor: 'transparent',
                      boxShadow: 'none',
                    } as TextStyle),
                ]}
                autoCorrect={false}
                autoCapitalize="none"
                autoComplete="off"
                returnKeyType="search"
                accessibilityLabel="Message search field"
              />
              <Text
                style={[styles.messageSearchCount, darkMode && styles.messageSearchCountDark]}
                numberOfLines={1}
              >
                {messageSearchMatchingIndices.length
                  ? `${messageSearchMatchIndex + 1}/${messageSearchMatchingIndices.length}`
                  : messageSearchNormalized
                    ? '0'
                    : '—'}
              </Text>
              <Pressable
                onPress={() => jumpMessageSearchMatch(-1)}
                disabled={!messageSearchMatchingIndices.length}
                style={({ pressed }) => [
                  styles.messageSearchNavBtn,
                  !messageSearchMatchingIndices.length && styles.messageSearchNavBtnDisabled,
                  pressed && messageSearchMatchingIndices.length > 0 && { opacity: 0.65 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Previous search result"
              >
                <ChevronUp
                  size={22}
                  color={
                    messageSearchMatchingIndices.length
                      ? darkMode
                        ? '#e2e8f0'
                        : '#475569'
                      : darkMode
                        ? '#475569'
                        : '#cbd5e1'
                  }
                  strokeWidth={2.2}
                />
              </Pressable>
              <Pressable
                onPress={() => jumpMessageSearchMatch(1)}
                disabled={!messageSearchMatchingIndices.length}
                style={({ pressed }) => [
                  styles.messageSearchNavBtn,
                  !messageSearchMatchingIndices.length && styles.messageSearchNavBtnDisabled,
                  pressed && messageSearchMatchingIndices.length > 0 && { opacity: 0.65 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Next search result"
              >
                <ChevronDown
                  size={22}
                  color={
                    messageSearchMatchingIndices.length
                      ? darkMode
                        ? '#e2e8f0'
                        : '#475569'
                      : darkMode
                        ? '#475569'
                        : '#cbd5e1'
                  }
                  strokeWidth={2.2}
                />
              </Pressable>
              <Pressable
                onPress={() => {
                  setMessageSearchOpen(false);
                  setMessageSearchQuery('');
                  Keyboard.dismiss();
                }}
                style={({ pressed }) => [styles.messageSearchNavBtn, pressed && { opacity: 0.65 }]}
                accessibilityRole="button"
                accessibilityLabel="Close search"
              >
                <X size={20} color={darkMode ? '#cbd5e1' : '#64748b'} strokeWidth={2.2} />
              </Pressable>
            </View>
          ) : null}
        </View>

        <KeyboardAvoidingView
          style={styles.chatKeyboardAvoid}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
          keyboardVerticalOffset={0}
        >
          <View style={styles.chatBody}>
            <View style={[styles.listShell, darkMode && styles.listShellDark]}>
              <TiledChatPattern
                baseColor={
                  powerSavingEnabled
                    ? darkMode
                      ? CHAT_TILE_DARK_BASE_COLOR
                      : '#f3f4f6'
                    : darkMode
                      ? CHAT_TILE_DARK_BASE_COLOR
                      : CHAT_TILE_BASE_COLOR
                }
                tileAssetModule={powerSavingEnabled ? undefined : darkMode ? CHAT_DOODLE_DARK_ASSET : undefined}
              />
              {Platform.OS === 'web' ? (
                <RNFlatList
                  ref={listRef}
                  style={styles.list}
                  data={messages}
                  keyExtractor={keyExtractor}
                  renderItem={renderItem}
                  initialNumToRender={18}
                  maxToRenderPerBatch={12}
                  windowSize={14}
                  updateCellsBatchingPeriod={50}
                  onScrollToIndexFailed={onScrollToIndexFailed}
                  contentContainerStyle={listPadding}
                  onScroll={onListScroll}
                  scrollEventThrottle={16}
                  showsVerticalScrollIndicator={false}
                  decelerationRate="fast"
                  removeClippedSubviews
                  onContentSizeChange={onListContentSizeChange}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode={attachOrAccessoryOpen ? 'none' : 'on-drag'}
                  ListEmptyComponent={
                    <View style={styles.empty}>
                      <AppListStateBlock
                        kind="empty"
                        layout="compact"
                        title={t('chat.empty.title')}
                        subtitle={t('chat.empty.hint')}
                      />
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
                  initialNumToRender={18}
                  maxToRenderPerBatch={12}
                  windowSize={14}
                  updateCellsBatchingPeriod={50}
                  onScrollToIndexFailed={onScrollToIndexFailed}
                  contentContainerStyle={listPadding}
                  onScroll={onListScroll}
                  scrollEventThrottle={16}
                  showsVerticalScrollIndicator={false}
                  decelerationRate="fast"
                  removeClippedSubviews
                  onContentSizeChange={onListContentSizeChange}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode={
                    attachOrAccessoryOpen ? 'none' : Platform.OS === 'ios' ? 'interactive' : 'on-drag'
                  }
                  ListEmptyComponent={
                    <View style={styles.empty}>
                      <AppListStateBlock
                        kind="empty"
                        layout="compact"
                        title={t('chat.empty.title')}
                        subtitle={t('chat.empty.hint')}
                      />
                    </View>
                  }
                />
              )}
              {peerIsTyping ? (
                <Animated.View
                  style={[{ pointerEvents: 'none' }, styles.typingPillOverPattern, { bottom: footerTypingReserve + 4 }]}
                  entering={FadeIn.duration(200)}
                  exiting={FadeOut.duration(160)}
                >
                  <PeerTypingPill darkMode={darkMode} />
                </Animated.View>
              ) : null}
            </View>

            {attachOrAccessoryOpen ? (
              <Animated.View
                entering={FadeIn.duration(220)}
                exiting={FadeOut.duration(160)}
                style={[styles.accessoryBackdrop, { bottom: footerTypingReserve }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    accessoryOpen && attachSheetOpen
                      ? 'Dismiss panels'
                      : accessoryOpen
                        ? 'Dismiss emoji and Eddie panel'
                        : 'Dismiss attachment options'
                  }
                  onPress={() => {
                    if (accessoryOpen) onAccessoryCloseOnly();
                    if (attachSheetOpen) setAttachSheetOpen(false);
                  }}
                  style={StyleSheet.absoluteFillObject}
                />
              </Animated.View>
            ) : null}

            <View
              style={[
                { pointerEvents: 'box-none' },
                styles.footerColumn,
                darkMode && styles.footerColumnDark,
                {
                  bottom: 0,
                  paddingBottom: composerBottomInset,
                },
              ]}
              onLayout={(e: LayoutChangeEvent) => {
                setFooterColumnHeight(e.nativeEvent.layout.height);
              }}
            >
              {attachSheetOpen ? (
                <Animated.View
                  entering={SlideInDown.springify().damping(17).stiffness(220)}
                  exiting={SlideOutDown.duration(200).springify().damping(18)}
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
                onSend={send}
                connected={connected && chatContextReady}
                mentionSessionUserId={userId}
                darkMode={darkMode}
                replyTarget={replyTarget}
                onClearReply={clearReplyTarget}
                accessoryOpen={accessoryOpen}
                attachSheetOpen={attachSheetOpen}
                onAttachSheetOpenChange={setAttachSheetOpen}
                onOpenSmileyPanel={openSmileyPanel}
                onOpenMediaPicker={() => {
                  if (!connected || !chatContextReady) return;
                  setComposerAccessory(null);
                  Keyboard.dismiss();
                  setMediaAttachOpen(true);
                }}
                onCollapseAccessory={collapseComposerAccessory}
                onVoicePressIn={voice.onMicPressIn}
                onVoicePressOut={voice.onMicPressOut}
                isRecordingVoice={voice.phase === 'recording' || voice.phase === 'paused'}
                voiceInline={voice}
                onOpenVoiceRooms={onOpenVoiceRooms}
              />
              {composerAccessory ? (
                <Animated.View
                  entering={SlideInDown.springify().damping(17).stiffness(220)}
                  exiting={SlideOutDown.duration(200).springify().damping(18)}
                  style={styles.accessoryPanelWrap}
                >
                  <ChatComposerAccessoryPanel
                    darkMode={darkMode}
                    connected={connected && chatContextReady}
                    activeTab={composerAccessory.tab}
                    onTabChange={onAccessoryTabChange}
                    onPickChar={appendDraftChar}
                    onClose={onAccessoryCloseOnly}
                    onSendFaceSticker={(id) => {
                      void sendChatFaceSticker(id);
                    }}
                    onEddieCoachAsk={chatContextReady ? askEddieCoach : undefined}
                    customStickerPacks={customStickerPacks}
                    onOpenStickerWorkshop={() => {
                      setStickerWorkshopOpen(true);
                      setComposerAccessory(null);
                    }}
                    onSendCustomSticker={(_packId, _stickerId, uri, w, h) => {
                      void sendChatCustomSticker(uri, w, h);
                    }}
                    favouriteStickerTiles={favouriteStickerTiles}
                    onSendFavouriteSticker={(t) => {
                      void sendFavouriteStickerResend(t);
                    }}
                  />
                </Animated.View>
              ) : null}
            </View>

            {showScrollToBottom ? (
              <Pressable
                onPress={scrollToBottom}
                accessibilityRole="button"
                accessibilityLabel="Scroll to newest messages"
                style={({ pressed }) => [
                  styles.scrollToBottomFab,
                  { bottom: Math.max(110, footerTypingReserve + 16) },
                  pressed && styles.scrollToBottomFabPressed,
                ]}
              >
                <ChevronDown size={20} color="#0f172a" strokeWidth={2.3} />
              </Pressable>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </View>
      </ScreenProfiler>

      <ChatMediaAttachModal
        visible={mediaAttachOpen}
        onClose={() => setMediaAttachOpen(false)}
        darkMode={darkMode}
        onPickImage={(uri, w, h) => {
          void sendChatImage(uri, w, h);
        }}
        onPickVideo={(picked) => {
          void sendChatVideo(picked);
        }}
      />
      <StickerWorkshopModal
        visible={stickerWorkshopOpen}
        onClose={() => setStickerWorkshopOpen(false)}
        darkMode={darkMode}
        onPacksChanged={() => void refreshCustomStickerPacks()}
      />
      <MessageActionsMenu
        visible={!!contextMenu}
        anchorX={contextMenu?.x ?? 0}
        anchorY={contextMenu?.y ?? 0}
        items={contextMenuItems}
        onClose={() => setContextMenu(null)}
      />
      <MessageReactionPickerModal
        visible={reactionPickerForMessageId != null}
        onClose={() => setReactionPickerForMessageId(null)}
        onPick={(emoji) => {
          if (reactionPickerForMessageId) {
            applyChatReaction(reactionPickerForMessageId, emoji);
          }
        }}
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
      <StickerQuickActionsModal
        visible={stickerQuickSheet != null}
        imageUrl={stickerQuickSheet?.imageUrl ?? ''}
        messageId={stickerQuickSheet?.messageId ?? ''}
        isStarred={
          stickerQuickSheet?.messageId ? starredIds.has(stickerQuickSheet.messageId) : false
        }
        isInLibrary={
          stickerQuickSheet?.imageUrl
            ? Boolean(findStickerBySourceUrl(customStickerPacks, stickerQuickSheet.imageUrl))
            : false
        }
        darkMode={darkMode}
        onClose={() => setStickerQuickSheet(null)}
        onAddToLibrary={addStickerFromViewer}
        onRemoveFromLibrary={removeStickerFromViewer}
        onToggleFavorite={(id) => {
          setStarredIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          });
        }}
      />
      <MediaViewer
        visible={imageViewer != null && !!imageViewer.imageUrl}
        imageUrl={imageViewer?.imageUrl ?? ''}
        thumbnailUrl={imageViewer?.thumbnailUrl}
        senderName={imageViewer?.senderName ?? ''}
        createdAt={imageViewer?.createdAt ?? 0}
        messageId={imageViewer?.messageId ?? ''}
        galleryItems={imageViewerGalleryItems}
        imageIndex={imageViewer?.galleryUrls?.length ? imageViewer.initialSlideIndex : undefined}
        imageTotal={imageViewer?.galleryUrls?.length}
        isSticker={imageViewer?.isSticker === true}
        isStarred={imageViewer ? starredIds.has(imageViewer.messageId) : false}
        onClose={() => setImageViewer(null)}
        onImageEdited={(messageId, publicUrl) => {
          setImageViewer((prev) => {
            if (!prev || prev.messageId !== messageId) return prev;
            return { ...prev, imageUrl: publicUrl, thumbnailUrl: undefined };
          });
        }}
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
          applyChatReaction(id, emoji);
        }}
        onStar={(id) => {
          setStarredIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          });
        }}
        onAddStickerToLibrary={addStickerFromViewer}
        onRemoveStickerFromLibrary={removeStickerFromViewer}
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
      <ChatCircleQuickMenuModal
        visible={circleQuickMenuVisible}
        onClose={() => setCircleQuickMenuVisible(false)}
        darkMode={darkMode}
        chatMode={chatMode}
        roomTitle={roomTitle}
        userId={userId}
        currentCircleSlug={chatMode === 'circle' ? routeTarget : undefined}
        onOpenTaggedPosts={() => {
          Alert.alert('Tagged posts', 'Tagged posts for this space are not wired up in the client yet.');
        }}
        onOpenCircleInfo={() => {
          if (Platform.OS === 'web' && onOpenCircleHub && chatMode === 'circle') {
            onOpenCircleHub(routeTarget);
            return;
          }
          setCircleInfoOpen(true);
        }}
        onOpenSettings={() => setSettingsVisible(true)}
      />
      {circleInfoOpen && chatMode === 'circle' ? (
        <CircleInfoScreen
          circleSlug={routeTarget}
          onClose={() => setCircleInfoOpen(false)}
          presentation="modal"
        />
      ) : null}
      {chatMode === 'group' ? (
        <GroupInfoModal
          visible={groupInfoOpen}
          onClose={() => setGroupInfoOpen(false)}
          userId={userId}
          groupChatId={chatId ?? routeTarget}
          initialTitle={roomTitle}
          onLeftGroup={handleGroupLeftFromInfo}
          onTitleChanged={handleGroupTitleRenamed}
          onMembersCountChanged={handleGroupMembersCountUpdated}
          onOpenUserProfile={handleGroupProfileOpenFromInfo}
        />
      ) : null}
      <ChatAvatarQuickActionsModal
        visible={dmHeaderAvatarMenuOpen}
        anchorRect={dmHeaderAvatarAnchor}
        title={roomTitle}
        avatarUrl={roomAvatarUrl}
        avatarGender={dmPeerGender || undefined}
        onClose={closeDmHeaderAvatarMenu}
        onMessage={onDmHeaderQuickMenuMessage}
        onReport={onDmHeaderQuickMenuReport}
        onInfo={onDmHeaderQuickMenuInfo}
        onBlock={userId && !isSupportDmChat ? onDmHeaderQuickMenuBlock : undefined}
      />
      <DmIncomingVoiceCallOverlay />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: CHAT_TILE_BASE_COLOR,
  },
  safeDark: {
    backgroundColor: '#000000',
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
    position: 'relative',
  },
  /** Covers the message list when emoji / Eddie panel is open; tap dismisses the panel. */
  accessoryBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    zIndex: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.06)',
  },
  accessoryPanelWrap: {
    width: '100%',
    overflow: 'hidden',
  },
  footerColumn: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
    zIndex: 8,
    paddingHorizontal: 4,
    backgroundColor: 'transparent',
    borderTopWidth: 0,
  },
  footerColumnDark: {
    backgroundColor: 'transparent',
    borderTopWidth: 0,
  },
  scrollToBottomFab: {
    position: 'absolute',
    right: 18,
    width: 38,
    height: 38,
    borderRadius: 10,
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
  /** Same ink as doodle SVG base rect — avoids thin side strips if SVG size lags layout by 1px. */
  listShellDark: {
    backgroundColor: CHAT_TILE_DARK_BASE_COLOR,
  },
  list: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  typingPillOverPattern: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 3,
    alignItems: 'center',
  },
  header: {
    minHeight: 64,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(15, 23, 42, 0.08)',
    backgroundColor: '#ffffff',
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
    backgroundColor: '#0b1220',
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
  headerAvatarOuter: {
    position: 'relative',
    marginHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerOnlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    backgroundColor: '#22c55e',
    zIndex: 1,
  },
  headerAvatarCountryFlag: {
    position: 'absolute',
    left: -4,
    top: -3,
    width: 20,
    height: 13,
    borderRadius: 3,
    borderWidth: 2,
    borderColor: '#ffffff',
    overflow: 'hidden',
    zIndex: 2,
    ...Platform.select({
      ios: {
        shadowColor: '#0f172a',
        shadowOpacity: 0.22,
        shadowRadius: 2,
        shadowOffset: { width: 0, height: 1 },
      },
      android: { elevation: 3 },
      default: {
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.28)',
      },
    }),
  },
  headerAvatarCountryFlagDark: {
    borderColor: '#0f172a',
  },
  avatarWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#facc15',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarWrapDark: {
    backgroundColor: '#1e293b',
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
    borderRadius: 7,
    paddingVertical: 2,
    alignItems: 'flex-start',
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
  headerSearchIconActive: {
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
  },
  headerSearchIconActiveDark: {
    backgroundColor: 'rgba(51, 65, 85, 0.55)',
  },
  messageSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    borderWidth: 0,
  },
  messageSearchRowDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderWidth: 0,
  },
  messageSearchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '500',
    color: '#0f172a',
    paddingVertical: Platform.OS === 'ios' ? 8 : 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 0,
  },
  messageSearchInputDark: {
    color: '#f1f5f9',
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderWidth: 0,
  },
  messageSearchCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    minWidth: 28,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  messageSearchCountDark: {
    color: '#94a3b8',
  },
  messageSearchNavBtn: {
    padding: 6,
    borderRadius: 8,
  },
  messageSearchNavBtnDisabled: {
    opacity: 0.35,
  },
  messageSearchHlMatch: {
    backgroundColor: 'rgba(253, 224, 71, 0.95)',
    color: '#0f172a',
    borderRadius: 3,
    overflow: 'hidden',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.4,
  },
  titleDark: {
    color: '#f8fafc',
  },
  headerSubtitle: {
    marginTop: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#7b8796',
  },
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
  dmHeaderTypingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    minWidth: 0,
    gap: 6,
  },
  dmHeaderTypingLabel: {
    flexShrink: 0,
  },
  headerSubtitleDark: {
    color: '#94a3b8',
  },
  headerSubtitleDmOnline: {
    color: '#15803d',
    fontWeight: '700',
  },
  headerSubtitleDmOnlineDark: {
    color: '#86efac',
    fontWeight: '700',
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
    flexGrow: 1,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageRowColumn: {
    width: '100%',
    marginBottom: 1,
  },
  messageRowDeleting: {
    opacity: 0.2,
    transform: [{ scaleY: 0.72 }, { scaleX: 0.97 }],
    maxHeight: 26,
    marginTop: 0,
    marginBottom: 0,
    overflow: 'hidden',
  },
  systemMsgWrap: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  systemMsgText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    textAlign: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  systemMsgTextDark: {
    color: '#94a3b8',
  },
  bubbleRow: {
    width: '100%',
    alignItems: 'flex-start',
  },
  bubbleRowOutgoing: {
    alignItems: 'flex-end',
  },
  outgoingRow: {
    width: '100%',
    alignItems: 'flex-end',
  },
  outgoingRowWithLead: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    gap: 8,
  },
  userGhostRevealEye: {
    paddingBottom: 4,
    paddingLeft: 2,
  },
  bubbleOuterOutgoingFlex: {
    flexShrink: 1,
    minWidth: 0,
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
    overflow: 'hidden',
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
  supportAdminTag: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 4,
    marginBottom: 3,
  },
  bubbleOuter: {
    marginBottom: 0,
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
  reactionCornerBadge: {
    position: 'absolute',
    minWidth: 34,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.62)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.78)',
    ...(Platform.OS === 'web'
      ? {
          boxShadow: 'none',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }
      : {
          shadowColor: '#0f172a',
          shadowOpacity: 0.16,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 3,
        }),
  },
  reactionCornerIncoming: {
    right: -6,
    bottom: -10,
  },
  reactionCornerOutgoing: {
    right: -6,
    bottom: -10,
  },
  reactionCornerBadgePressed: {
    opacity: 0.78,
    transform: [{ scale: 0.94 }],
  },
  reactionCornerEmoji: {
    fontSize: 16,
    lineHeight: 18,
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
    borderRadius: 18,
    paddingVertical: Math.max(8, CHAT_BUBBLE.padV - 1),
    paddingHorizontal: Math.max(9, CHAT_BUBBLE.padH - 1),
    borderWidth: StyleSheet.hairlineWidth,
    minWidth: 72,
    minHeight: 42,
    justifyContent: 'center',
  },
  bubbleIncoming: {
    backgroundColor: CHAT_BUBBLE.incomingBg,
    borderColor: CHAT_BUBBLE.incomingBorder,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomLeftRadius: 18,
  },
  bubbleOutgoing: {
    backgroundColor: CHAT_BUBBLE.outgoingBg,
    borderColor: CHAT_BUBBLE.outgoingBorder,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 6,
  },
  /** Sticker row: no filled bubble; GIF sits on chat background */
  bubbleSticker: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    paddingVertical: 0,
    paddingHorizontal: 0,
    overflow: 'visible',
    elevation: 0,
    boxShadow: 'none',
  },
  /** Video-only row: let the player use the full bubble width/height (controls sit on the picture). */
  bubbleMediaFlush: {
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  /** Slightly tighter corners on full-bleed media than on padded text bubbles. */
  bubbleMediaFlushRadius: {
    borderRadius: 18,
  },
  /** Voice note chrome is self-padded; shrink outer bubble so the row is not overly tall. */
  bubbleVoiceTight: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  /** Plain text + footer clock: bubble hugs short messages; time row spans bubble width. */
  bubblePlainWithMeta: {
    minWidth: 0,
  },
  /** Newline/whitespace-only body: no empty Text block; clock-only chip. */
  bubblePlainMetaOnly: {
    minWidth: 0,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  bubbleShadowWebIncoming: {
    boxShadow: 'none',
    elevation: 0,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
  },
  bubbleShadowWebOutgoing: {
    boxShadow: 'none',
    elevation: 0,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
  },
  /** Web: last-wins guard so no other layer reintroduces elevation. */
  bubbleWebFlat: {
    boxShadow: 'none',
    elevation: 0,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
  },
  bubbleShadowNativeIncoming: {
    ...resolveShadow({
      shadowColor: '#0b141a',
      shadowOpacity: 0.09,
      shadowRadius: 2,
      shadowOffset: { width: 0, height: 1 },
    }),
    elevation: 2,
  },
  bubbleShadowNativeOutgoing: {
    ...resolveShadow({
      shadowColor: '#1a3d24',
      shadowOpacity: 0.12,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 1 },
    }),
    elevation: 2,
  },
  bubbleText: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 20,
    letterSpacing: -0.15,
    maxWidth: '100%',
  },
  translatedCard: {
    marginTop: 1,
    borderRadius: 14,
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
  translatedCaptionIncoming: {
    textAlign: 'left',
    alignSelf: 'stretch',
  },
  translatedCaptionOutgoing: {
    textAlign: 'right',
    alignSelf: 'stretch',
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
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.15,
    fontVariant: ['tabular-nums'],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    width: '100%',
    gap: 5,
    marginTop: 4,
  },
  /** Incoming: clock + receipt hug the outer (left) edge of the bubble. */
  metaRowFootIncoming: {
    justifyContent: 'flex-start',
  },
  /** Outgoing: clock + receipt hug the outer (right) edge of the bubble. */
  metaRowFootOutgoing: {
    justifyContent: 'flex-end',
  },
  metaRowTight: {
    marginTop: 0,
  },
  dmReceiptDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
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
    textAlign: 'left',
  },
  deletedBubbleBodyOutgoing: {
    color: '#64748B',
    textAlign: 'right',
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
  agentCardLeadRow: {
    width: '100%',
    maxWidth: 2000,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  agentGhostToggleOutside: {
    paddingTop: 4,
    paddingLeft: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  agentMessageCard: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    width: '100%',
    maxWidth: 2000,
    borderRadius: 8,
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
  agentMessageHeadOuter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    gap: 4,
  },
  agentMessageHead: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minWidth: 0,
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
    borderRadius: 7,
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
    textAlign: 'left',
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
