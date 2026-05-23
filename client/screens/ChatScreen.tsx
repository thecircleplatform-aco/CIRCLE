import { StatusBar } from 'expo-status-bar';
import { Asset } from 'expo-asset';
import * as Crypto from 'expo-crypto';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import {
  Alert,
  AppState,
  BackHandler,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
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
  CircleHelp,
  Eye,
  EyeOff,
  Ghost,
  Info,
  Languages,
  Menu,
  Phone,
  Search,
  Video,
  X,
} from 'lucide-react-native';
import type { FlashList } from '@shopify/flash-list';
import { MessageList } from '../components/chat/MessageList';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { io } from 'socket.io-client';
import {
  CHAT_TILE_BASE_COLOR,
  CHAT_WALLPAPER_GRADIENT,
} from '../assets/screen-backgrounds/loadTileInner';
import {
  EDDIE_AGENT_DISPLAY_NAME,
  EDDIE_BUBBLE_RADIUS,
  EDDIE_MASCOT_IMAGE,
} from '../lib/eddieBrand';
import FadeOvalShadow, { fadeOvalGroundColor } from '../components/ui/FadeOvalShadow';
import {
  bubbleFontSizeFromScale,
  bubbleLineHeightFromScale,
  doodleOpacityFromStrength,
  useChatAppearancePrefs,
} from '../lib/chatAppearancePrefs';
import { uiImpactLight } from '../lib/haptics';
import {
  playChatMessageReceiveFeedback,
  playChatMessageSendFeedback,
} from '../lib/uiChatMessageFeedback';
import { ChatMediaAttachModal } from '../components/chats/ChatMediaAttachModal';
import { queueDmP2pOutgoing } from '../calls/dmP2pCallStore';
import { consumeDmComposerPrefill, requestDmDirectVoiceCall } from '../hooks/useNavigationStore';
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
import { VideoBubble } from '../components/chat/VideoBubble';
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
import { MessageReactionBubbleBar } from '../components/chat/MessageReactionBubbleBar';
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
import { ChatScrollToLatestFab } from '../components/chat/ChatScrollToLatestFab';
import { ChatCircleQuickMenuModal } from '../components/chat/ChatCircleQuickMenuModal';
import ChatAvatarQuickActionsModal, {
  type ChatAvatarQuickActionsAnchorRect,
} from '../components/chats/ChatAvatarQuickActionsModal';
import GroupInfoModal from '../components/chats/GroupInfoModal';
import SettingsScreen from './SettingsScreen';
import {
  CHAT_INCOMING_AVATAR_GAP,
  CHAT_MSG_GAP_NEW_BLOCK,
  CHAT_MSG_GAP_SAME_SENDER,
} from './chat/chatLayoutConstants';
import { ChatTranslationFooter } from './chat/ChatTranslationFooter';
import { ChatReactionBar } from './chat/ChatReactionBar';
import CircleInfoScreen from './CircleInfoScreen';
import { useMessageActions } from '../hooks/useMessageActions';
import { useReplyStore } from '../hooks/useReplyStore';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { chatKeyboardAvoidingBehavior, useChatFooterLift } from '../lib/chatComposerLayout';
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
import { humanizeCircleFetchError } from '../lib/circleNetworkError';
import { runWhenIdle } from '../lib/runWhenIdle';
import { androidFabricReanimatedSafe, nativeAndroidGpuSafe } from '../lib/webVisualSafe';

const ANDROID_REANIM_LAYOUT = androidFabricReanimatedSafe();
import { findUserForMentionToken, type MentionResolveRow } from '../lib/chatMentionUtils';
import {
  buildReplyTargetFromMessage,
  chatMessageAuthorLabel,
  replySnapshotFromTarget,
} from '../lib/replyPreviewFromMessage';
import {
  bubbleMaxLayoutWidth,
  CHAT_BUBBLE,
  chatBubbleFromTheme,
  formatBubbleTime,
  formatStickerCaptionTime,
  isOutgoingChatMessage,
} from '../lib/chatBubbleTheme';
import { chatAuthorColorForMessage } from '../lib/chatAuthorColor';
import {
  buildChatBubbleSkin,
  bubbleCornerRadii,
  chatBubbleFlatExtras,
} from '../lib/chatBubbleChrome';
import { CHAT_BUBBLE_WEB_FLAT, CHAT_BUBBLE_WEB_OVERFLOW } from '../lib/chatBubbleWebFlat';
import { getShellTheme } from '../lib/shellTheme';
import { countryFlagSourceFromStoredCountry } from '../lib/countries';
import {
  coerceDeletedTombstone,
  createPoll,
  deleteMessage,
  fetchMessages,
  fetchMessageReadSummary,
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
  type MessageReadSummaryReader,
} from '../lib/circleMessagesApi';
import { chatMessageSearchHaystack } from '../lib/chatMessageSearchHaystack';
import {
  messageHasGhostGuideMarker,
  parseAgentChartPayload,
  parseGhostGuidePayload,
} from '../lib/agentMessagePayload';
import { deletedMessageTombstoneText, fallbackGhostGuide } from '../lib/ghostModerationUi';
import {
  AgentMessageCommentsBar,
  AgentPostInlineMeta,
} from '../components/chat/AgentMessageCommentsBar';
import { useAgentPostViewTracking } from '../lib/useAgentPostViewTracking';
import { GhostAgentChatCard } from '../components/chat/GhostAgentChatCard';
import { notifyAccountTrustRefresh } from '../lib/accountTrustEvents';
import { ensureSession, setMemoryAccessToken } from '../lib/circleSession';
import { useNotificationStore } from '../hooks/useNotificationStore';
import {
  clipboardTextForCopy,
  messagePlainTextForTranslate,
} from '../lib/messageTranslatableText';
import { translateText } from '../lib/translateApi';
import { recordFeatureUsed } from '../lib/guide/guideStorage';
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
import { deleteVoiceTranscription, processVoiceTranscription } from '../lib/voiceTranscriptionApi';
import { transcribeExistingVoiceMessage } from '../lib/voiceTranscribeExisting';
import { SecureChatGate } from '../components/secureChat/SecureChatGate';
import {
  countThreadRepliesByParent,
  filterMainChatTimeline,
  isThreadChildMessage,
  threadCommentersForParent,
  threadReplyCount,
} from '../lib/messageThread';
import {
  secureListRowIdFromChat,
  secureRowKindFromChatMode,
} from '../lib/secureChat/types';

function mergeServerMessage(
  prev: ChatListMessage[],
  msg: ServerMessage,
  opts?: { dropOptimisticId?: string }
): ChatListMessage[] {
  const msgNorm = msg.kind === 'deleted' ? coerceDeletedTombstone(msg) : msg;
  /** Always drop matching optimistic rows first — even when `id` already exists (e.g. socket beat HTTP). */
  let base = prev;
  const dropId = opts?.dropOptimisticId?.trim();
  if (dropId) {
    base = base.filter((m) => m.id !== dropId);
  }
  if (msgNorm.clientUploadId) {
    const cuid = msgNorm.clientUploadId;
    base = base.filter((m) => {
      if (m.clientUploadId !== cuid) return true;
      if (msgNorm.kind === 'deleted') return false;
      if (
        m.kind === 'image_pending' ||
        m.kind === 'video_pending' ||
        m.kind === 'voice_pending'
      ) {
        return false;
      }
      if ((m.kind === 'text' || m.kind == null) && m.status === 'sending') return false;
      return true;
    });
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
  /** Full-screen thread for a message (Eddie/Ghost comments, etc.). */
  onOpenMessageThread?: (payload: {
    messageId: string;
    rootMessage: ChatListMessage;
    chatId: string;
    seedMessages: ChatListMessage[];
  }) => void;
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
  onOpenMessageThread,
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
  const shellTheme = useMemo(() => getShellTheme(darkMode ? 'dark' : 'light'), [darkMode]);
  const bubbleTokens = useMemo(() => chatBubbleFromTheme(shellTheme), [shellTheme]);
  const { prefs: chatAppearance } = useChatAppearancePrefs();
  const chatBubbleRadius = chatAppearance.bubbleRadius;
  const bubbleSkinIncomingArr = useMemo(
    () => buildChatBubbleSkin('incoming', bubbleTokens, chatBubbleRadius),
    [bubbleTokens, chatBubbleRadius]
  );
  const bubbleSkinOutgoingArr = useMemo(
    () => buildChatBubbleSkin('outgoing', bubbleTokens, chatBubbleRadius),
    [bubbleTokens, chatBubbleRadius]
  );
  const bubbleBodyTextStyle = useMemo(
    (): TextStyle => ({
      fontSize: bubbleFontSizeFromScale(chatAppearance.textScale),
      lineHeight: bubbleLineHeightFromScale(chatAppearance.textScale),
    }),
    [chatAppearance.textScale]
  );
  const chatDoodleOpacity = useMemo(
    () => doodleOpacityFromStrength(chatAppearance.wallpaperStrength),
    [chatAppearance.wallpaperStrength]
  );
  const listAvatarBorder = shellTheme.listAvatarBorder;
  const footerLiftStyle = useChatFooterLift(insets.bottom);
  const composerBottomInset = useMemo(
    () =>
      typeof footerLiftStyle.paddingBottom === 'number'
        ? footerLiftStyle.paddingBottom
        : Math.max(insets.bottom, 6) + 8,
    [footerLiftStyle.paddingBottom, insets.bottom]
  );
  const [messages, setMessages] = useState<ChatListMessage[]>([]);
  const threadCounts = useMemo(() => countThreadRepliesByParent(messages), [messages]);
  const timelineMessages = useMemo(() => filterMainChatTimeline(messages), [messages]);
  const messagesRef = useRef<ChatListMessage[]>([]);
  messagesRef.current = messages;
  const [draft, setDraft] = useState('');
  const [connected, setConnected] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const { onViewableItemsChanged, viewabilityConfig, resolveViewCount } = useAgentPostViewTracking(
    userId ?? undefined,
    chatId ?? undefined,
    modeProp
  );
  /** 1:1 DMs: other person’s read cursor (from API + `dm_read_state` socket). */
  const [dmPeerLastReadAt, setDmPeerLastReadAt] = useState<number | null>(null);
  const socketRef = useRef<ReturnType<typeof io> | null>(null);
  const peerRemoteTypingClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localTypingIdleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localDraftNonEmptyRef = useRef(false);
  const localTypingPulseAtRef = useRef(0);
  const [peerIsTyping, setPeerIsTyping] = useState(false);
  const routeTargetRef = useRef((targetIdProp ?? 'main').trim() || 'main');
  const listRef = useRef<FlashList<ChatListMessage> | null>(null);
  /** Only auto-scroll on layout changes when the user is already near the newest messages. */
  const nearBottomRef = useRef(true);
  /**
   * Until this is true, ignore `onScroll` for pin-to-tail (avoids a race where the first scroll event
   * reports offset 0 at the top while `nearBottomRef` is still true, then `onContentSizeChange` never
   * runs the initial jump to newest). Reset when `chatId` changes.
   */
  const chatListTailAnchoredRef = useRef(false);
  /** Coalesce Android tail pins to one scroll per frame (stops send-burst bounce). */
  const androidTailPinRafRef = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);

  const pinChatTailToEnd = useCallback((animated = false) => {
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

  const scrollChatListAfterAppend = useCallback(() => {
    requestAnimationFrame(() => {
      pinChatTailToEnd(Platform.OS === 'ios' || Platform.OS === 'web');
    });
  }, [pinChatTailToEnd]);

  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [newMessagesBelowCount, setNewMessagesBelowCount] = useState(0);
  const notifyIncomingMessageRef = useRef<(senderId?: string | null) => void>(() => {});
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
  const [reactionBar, setReactionBar] = useState<{
    item: ChatListMessage;
    x: number;
    y: number;
  } | null>(null);
  const [readSummarySheet, setReadSummarySheet] = useState<null | {
    messageId: string;
    loading: boolean;
    readers: MessageReadSummaryReader[];
    error: string | null;
  }>(null);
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

  /** Prefer WebRTC P2P for 1:1; fall back to RealtimeKit SFU when worker is configured and P2P is unavailable. */
  const startDmCallFromHeader = useCallback(
    (kind: 'audio' | 'video') => {
      void (async () => {
        try {
          const peerEarly = String(dmPeerUserId ?? routeTarget ?? '').trim();
          const s = await ensureSession();
          setMemoryAccessToken(s.accessToken ?? null);
          const peer = peerEarly || String(dmPeerUserId ?? routeTarget ?? '').trim();

          if (chatMode === 'dm' && peer.length > 0 && !isSupportDmChat) {
            queueDmP2pOutgoing({
              userId: s.userId,
              accessToken: s.accessToken ?? null,
              chatId,
              peerDisplayName: roomTitle,
              peerUserId: peer,
              kind: kind === 'video' ? 'video' : 'audio',
              onP2pFailed: async () => {
                await prefetchRealtimeVoiceWorkerUrl();
                if (!hasRealtimeVoiceWorkerUrl()) {
                  Alert.alert(
                    kind === 'video' ? 'Video call' : 'Voice call',
                    'Could not connect peer-to-peer. Configure EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL for relay fallback.'
                  );
                  return;
                }
                if (onOpenVoiceRooms) onOpenVoiceRooms();
                else if (Platform.OS === 'web' && typeof window !== 'undefined') {
                  const path = shellPathForTab('rooms');
                  if (window.location.pathname !== path) window.history.pushState({}, '', path);
                }
                const displayName = (roomTitle || 'Circle member').trim().slice(0, 80) || 'Circle member';
                requestDmDirectVoiceCall({ peerUserId: peer, displayName });
              },
            });
            return;
          }

          Alert.alert(kind === 'video' ? 'Video call' : 'Voice call', 'Calls are only available in direct messages.');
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
    if (chatMode !== 'dm' || !chatId || isSupportDmChat) return;
    const peer = routeTarget.trim();
    if (!peer) return;
    const prefill = consumeDmComposerPrefill(peer);
    if (prefill) setDraft(prefill);
  }, [chatMode, chatId, routeTarget, isSupportDmChat]);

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
      pinChatTailToEnd(Platform.OS === 'ios' || Platform.OS === 'web');
      composerRef.current?.focusInput();
    });
  }, [closeDmHeaderAvatarMenu, pinChatTailToEnd]);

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
    setShowScrollToBottom(false);
    setNewMessagesBelowCount(0);
    if (androidTailPinRafRef.current != null) {
      cancelAnimationFrame(androidTailPinRafRef.current);
      androidTailPinRafRef.current = null;
    }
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
        const raw = e instanceof Error ? e.message : String(e);
        if (raw === 'invalid_group_context') {
          setSessionError(
            isZh
              ? '找不到这个群组，或你不在该群中。若在本地创建了群组，请确保手机连接的是同一台电脑的 API，而不是仅安装了发布版 APK。'
              : 'This group was not found or you are not a member. Groups created on your PC exist only on that API — use the dev app with dev:mobile, not the release APK pointed at Fly.'
          );
        } else if (raw === 'invalid_circle_context' || raw === 'invalid_dm_context') {
          setSessionError(raw);
        } else {
          setSessionError(humanizeCircleFetchError(e, t));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chatMode, routeTarget, isZh, t]);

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
        void recordFeatureUsed('translation');
        if (opts?.force) void recordFeatureUsed('tripleTapTranslate');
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
      const incoming = msg as ServerMessage;
      if (isThreadChildMessage(incoming)) {
        setMessages((prev) => mergeServerMessage(prev, incoming));
        return;
      }
      const senderId = typeof incoming.senderId === 'string' ? incoming.senderId : null;
      setMessages((prev) => mergeServerMessage(prev, incoming));
      if (senderId && senderId !== userId) {
        void playChatMessageReceiveFeedback();
      }
      notifyIncomingMessageRef.current(senderId);
    };

    const onMessageDeleted = (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const p = payload as Record<string, unknown>;
      if (typeof p.messageId !== 'string' || !p.message || !isServerMessage(p.message)) return;
      const tombstone = coerceDeletedTombstone(p.message as ServerMessage);
      setMessages((prev) => mergeServerMessage(prev, tombstone));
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
      scrollChatListAfterAppend();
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
    [userId, chatId, replyTarget, clearReplyTarget, scrollChatListAfterAppend]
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
      scrollChatListAfterAppend();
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
    [userId, chatId, replyTarget, clearReplyTarget, scrollChatListAfterAppend]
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
      scrollChatListAfterAppend();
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
    [userId, chatId, replyTarget, clearReplyTarget, scrollChatListAfterAppend]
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
      scrollChatListAfterAppend();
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
    [userId, chatId, replyTarget, clearReplyTarget, scrollChatListAfterAppend]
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
    scrollChatListAfterAppend();
    clearReplyTarget();
    void playChatMessageSendFeedback();
    try {
      const msg = ghostPoll
        ? await createPoll(uid, cid, ghostPoll.question, ghostPoll.options)
        : await postMessage(uid, cid, {
            type: 'text',
            text,
            clientUploadId,
            ...(replyTarget ? { replyToMessageId: replyTarget.messageId } : {}),
          });
      setMessages((prev) =>
        mergeServerMessage(prev, msg, {
          dropOptimisticId: ghostPoll ? undefined : optimisticId,
        })
      );
      const ghostMod = (msg as ServerMessage & { ghostModerationReply?: ServerMessage }).ghostModerationReply;
      if (ghostMod) {
        setMessages((prev) => mergeServerMessage(prev, ghostMod, ghostMod.id));
        notifyAccountTrustRefresh();
      }
    } catch (e) {
      if (!ghostPoll) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      }
      Alert.alert('Send failed', e instanceof Error ? e.message : String(e));
    }
  }, [draft, userId, chatId, replyTarget, clearReplyTarget, sendChatFaceSticker, scrollChatListAfterAppend]);

  const focusComposer = useCallback(() => {
    composerRef.current?.focusInput();
  }, []);

  const insertAgentCommandInComposer = useCallback(
    (command: string) => {
      const cmd = command.trim().toLowerCase();
      const normalized = cmd.startsWith('/') ? cmd : `/${cmd}`;
      const token = /\/(?:eddie|ghost|ghist)\b/i.test(normalized)
        ? normalized.match(/\/(?:eddie|ghost|ghist)\b/i)![0]!
        : '/eddie';
      setDraft(`${token} `);
      requestAnimationFrame(() => composerRef.current?.focusInput());
    },
    []
  );

  const applyQuickReply = useCallback(
    (item: ChatListMessage) => {
      if (!userId) return;
      setReplyTarget(buildReplyTargetFromMessage(item, userId));
    },
    [userId, setReplyTarget]
  );

  const openMessageThread = useCallback(
    (item: ChatListMessage) => {
      if (!chatId || !onOpenMessageThread) return;
      onOpenMessageThread({
        messageId: item.id,
        rootMessage: item,
        chatId,
        seedMessages: messages,
      });
    },
    [chatId, messages, onOpenMessageThread]
  );

  const openDiscussionSession = useCallback(
    (session: {
      rootMessageId: string;
      previewText: string;
      rootSenderName: string;
      rootSentAt: number;
    }) => {
      if (!chatId || !onOpenMessageThread) return;
      const found = messages.find((m) => m.id === session.rootMessageId);
      if (found) {
        openMessageThread(found);
        return;
      }
      const stub: ChatListMessage = {
        id: session.rootMessageId,
        sentAt: session.rootSentAt || Date.now(),
        kind: 'text',
        text: session.previewText || 'Earlier message',
        senderDisplayName: session.rootSenderName || 'Member',
      };
      onOpenMessageThread({
        messageId: session.rootMessageId,
        rootMessage: stub,
        chatId,
        seedMessages: messages,
      });
    },
    [chatId, messages, onOpenMessageThread, openMessageThread]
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
      const clientSttPromise = transcribeVoicePayload(payload).catch(() => null);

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
          clientUploadId,
          uploadStatus: 'uploading' as const,
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);

      const patchClientSttIfReady = async (messageId: string) => {
        const t = await clientSttPromise;
        if (!t?.trim()) return;
        try {
          const updated = await patchVoiceMessageTranscript(uid, cid, messageId, t.trim());
          setMessages((prev) => mergeServerMessage(prev, updated));
        } catch {
          /* server pipeline still runs */
        }
      };

      try {
        const { publicUrl } = await uploadVoiceToR2(payload);
        const msg = await postMessage(uid, cid, {
          type: 'voice',
          mediaUrl: publicUrl,
          mimeType: payload.mimeType,
          durationMs: payload.durationMs,
          clientUploadId,
          ...(replyTarget ? { replyToMessageId: replyTarget.messageId } : {}),
        });
        setMessages((prev) => mergeServerMessage(prev, msg));
        void patchClientSttIfReady(msg.id);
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
          clientUploadId,
          ...(replyTarget ? { replyToMessageId: replyTarget.messageId } : {}),
        });
        setMessages((prev) => mergeServerMessage(prev, msg));
        void patchClientSttIfReady(msg.id);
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
        const list = listRef.current;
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
      const list = listRef.current;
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
    if (nextNearBottom) {
      setNewMessagesBelowCount(0);
    }
    setShowScrollToBottom(!nextNearBottom);
  }, []);

  const scrollToBottom = useCallback(() => {
    chatListTailAnchoredRef.current = true;
    nearBottomRef.current = true;
    setShowScrollToBottom(false);
    setNewMessagesBelowCount(0);
    pinChatTailToEnd(Platform.OS === 'ios' || Platform.OS === 'web');
  }, [pinChatTailToEnd]);

  const notifyIncomingMessage = useCallback(
    (senderId?: string | null) => {
      const uid = userId;
      const isOwn = Boolean(uid && senderId && String(senderId) === uid);
      if (isOwn || nearBottomRef.current) {
        nearBottomRef.current = true;
        setShowScrollToBottom(false);
        setNewMessagesBelowCount(0);
        requestAnimationFrame(() => {
          pinChatTailToEnd(Platform.OS === 'ios' || Platform.OS === 'web');
        });
        return;
      }
      setNewMessagesBelowCount((n) => Math.min(99, n + 1));
      setShowScrollToBottom(true);
    },
    [userId, pinChatTailToEnd]
  );

  notifyIncomingMessageRef.current = notifyIncomingMessage;

  const onListContentSizeChange = useCallback(() => {
    if (!chatListTailAnchoredRef.current && messagesRef.current.length > 0) {
      chatListTailAnchoredRef.current = true;
      nearBottomRef.current = true;
      setShowScrollToBottom(false);
      pinChatTailToEnd(false);
      return;
    }
    if (!nearBottomRef.current) return;
    pinChatTailToEnd(false);
  }, [pinChatTailToEnd]);

  /** Keep latest messages in view when the keyboard opens (native; avoids composer covering tail). */
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const eventName = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const sub = Keyboard.addListener(eventName, () => {
      if (!nearBottomRef.current) return;
      pinChatTailToEnd(Platform.OS === 'ios');
    });
    return () => sub.remove();
  }, [pinChatTailToEnd]);

  const openMessageContextMenu = useCallback((item: ChatListMessage, pageX: number, pageY: number) => {
    setContextMenu({ item, x: pageX, y: pageY });
  }, []);

  const openNativeMessageContextMenu = useCallback(
    (item: ChatListMessage) => {
      setReactionBar(null);
      const x = Math.max(12, windowWidth / 2 - 96);
      const y = Math.max(48, Math.min(windowHeight * 0.22, windowHeight - 240));
      setContextMenu({ item, x, y });
    },
    [windowWidth, windowHeight]
  );

  const openSeenByForMessage = useCallback(
    (item: ChatListMessage) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      if (item.kind === 'deleted') return;
      if (isPendingChatMessage(item)) return;
      if (String(item.id || '').startsWith('pending-')) return;
      if ((item as { status?: string }).status === 'sending') return;
      if (String(item.senderId || '').trim() !== uid.trim()) return;
      setContextMenu(null);
      setReadSummarySheet({ messageId: item.id, loading: true, readers: [], error: null });
      void (async () => {
        const mid = item.id;
        try {
          const { readers, unavailable } = await fetchMessageReadSummary(uid, cid, mid);
          setReadSummarySheet((prev) =>
            prev?.messageId === mid
              ? {
                  messageId: mid,
                  loading: false,
                  readers,
                  error: unavailable
                    ? 'This message is not on the server yet. Try again after it finishes sending.'
                    : null,
                }
              : prev
          );
        } catch (e) {
          setReadSummarySheet((prev) =>
            prev?.messageId === mid
              ? {
                  messageId: mid,
                  loading: false,
                  readers: [],
                  error: e instanceof Error ? e.message : String(e),
                }
              : prev
          );
        }
      })();
    },
    [userId, chatId]
  );

  const openMessageReactionBar = useCallback(
    (item: ChatListMessage) => {
      uiImpactLight();
      const x = windowWidth / 2;
      const y = Math.max(72, Math.min(windowHeight * 0.32, windowHeight - 220));
      setReactionBar({ item, x, y });
    },
    [windowWidth, windowHeight]
  );

  const onMessageLongPress = useCallback(
    (item: ChatListMessage) => {
      if (userId && messageSupportsLocalReaction(item)) {
        openMessageReactionBar(item);
        return;
      }
      openNativeMessageContextMenu(item);
    },
    [userId, openMessageReactionBar, openNativeMessageContextMenu]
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
    if (!item || (item.kind !== 'voice' && item.kind !== 'video') || !uid || !cid) return;
    if ('noForward' in item && item.noForward) {
      Alert.alert('Transcribe', 'Transcription is not available for protected messages in this chat.');
      return;
    }
    void (async () => {
      try {
        let clientTranscript = item.voiceTranscript?.trim() || '';
        if (!clientTranscript && item.kind === 'voice') {
          const local = await transcribeExistingVoiceMessage({
            mimeType: item.mimeType,
            mediaUrl: item.mediaUrl,
            audioBase64: 'audioBase64' in item ? item.audioBase64 : undefined,
          });
          if (local?.trim()) clientTranscript = local.trim();
        }
        if (clientTranscript) {
          const updated = await patchVoiceMessageTranscript(uid, cid, item.id, clientTranscript);
          setMessages((prev) => mergeServerMessage(prev, updated));
          return;
        }
        const { meta, message: updatedMsg } = await processVoiceTranscription(uid, cid, item.id, {
          enhance: false,
          async: true,
        });
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== item.id || (m.kind !== 'voice' && m.kind !== 'video')) return m;
            return {
              ...m,
              voiceTranscriptMeta: meta,
              ...(updatedMsg?.voiceTranscript?.trim()
                ? { voiceTranscript: updatedMsg.voiceTranscript.trim() }
                : null),
            };
          })
        );
      } catch (e) {
        Alert.alert('Transcribe failed', e instanceof Error ? e.message : String(e));
      }
    })();
  }, [menuItem, userId, chatId]);

  const onMenuDeleteVoiceTranscript = useCallback(() => {
    const item = menuItem;
    const uid = userId;
    const cid = chatId;
    if (!item || (item.kind !== 'voice' && item.kind !== 'video') || !uid || !cid) return;
    void (async () => {
      try {
        await deleteVoiceTranscription(uid, cid, item.id);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === item.id && (m.kind === 'voice' || m.kind === 'video')
              ? { ...m, voiceTranscript: undefined, voiceTranscriptMeta: undefined }
              : m
          )
        );
      } catch (e) {
        Alert.alert('Delete transcript', e instanceof Error ? e.message : String(e));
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
      (menuItem.kind === 'voice' || menuItem.kind === 'video') &&
      !('noForward' in menuItem && menuItem.noForward)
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
            ...('voiceTranscript' in menuItem &&
            (menuItem.voiceTranscript?.trim() ||
              ('voiceTranscriptMeta' in menuItem && menuItem.voiceTranscriptMeta))
              ? [
                  {
                    key: 'delete_voice_transcript',
                    label: 'Delete transcript',
                    destructive: true,
                    onPress: onMenuDeleteVoiceTranscript,
                  },
                ]
              : []),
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
    const agentSid =
      menuItem.kind !== 'deleted' && 'senderId' in menuItem && typeof menuItem.senderId === 'string'
        ? menuItem.senderId
        : '';
    const isAgentThreadParent = agentSid === EDDIE_AGENT_ID || agentSid === GHOST_AGENT_ID;
    const threadCount =
      isAgentThreadParent ? threadReplyCount(threadCounts, menuItem.id) : 0;
    const threadMenuItem =
      onOpenMessageThread && isAgentThreadParent
        ? [
            {
              key: 'thread',
              label:
                threadCount > 0
                  ? threadCount === 1
                    ? '1 comment'
                    : `${threadCount} comments`
                  : 'Leave a comment',
              onPress: () => openMessageThread(menuItem),
            },
          ]
        : [];
    const seenByMenuItem =
      (chatMode === 'circle' || chatMode === 'group') &&
      userId &&
      typeof menuItem.senderId === 'string' &&
      menuItem.senderId.trim() === userId.trim() &&
      menuItem.kind !== 'deleted' &&
      !isPendingChatMessage(menuItem)
        ? [
            {
              key: 'seen_by',
              label: 'Seen by…',
              onPress: () => openSeenByForMessage(menuItem),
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
    return [
      ...profileItem,
      ...voiceTranscribeItem,
      ...reactMenuItem,
      ...seenByMenuItem,
      ...threadMenuItem,
      ...primaryMessageActions,
    ];
  }, [
    menuItem,
    primaryMessageActions,
    userId,
    localMessageReactions,
    onMenuViewProfile,
    onMenuReportMessage,
    onMenuTranscribeVoice,
    onMenuDeleteVoiceTranscript,
    onOpenMessageThread,
    openMessageThread,
    threadCounts,
    chatMode,
    openSeenByForMessage,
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
          const list = listRef.current;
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
      const isUserGhostSlashCommand =
        item.kind === 'text' && /^\s*\/(?:ghost|ghist)\b/i.test(String(item.text || ''));
      const showUserGhostRevealEye =
        isOutgoing && isUserGhostSlashCommand && Boolean(ghostTextMeta.ghostCanTogglePublic);
      const userGhostIsPublic = Boolean(ghostTextMeta.ghostPublic);
      const isRichMediaKind =
        item.kind === 'image' ||
        item.kind === 'image_pending' ||
        item.kind === 'video' ||
        item.kind === 'video_pending' ||
        item.kind === 'voice' ||
        item.kind === 'voice_pending';
      const bubbleOverflow =
        Platform.OS === 'web' && (isRichMediaKind || isStickerBubble)
          ? 'hidden'
          : CHAT_BUBBLE_WEB_OVERFLOW;
      const bubbleSkin = [
        ...(isOutgoing ? bubbleSkinOutgoingArr : bubbleSkinIncomingArr),
        styles.bubbleFlat,
        CHAT_BUBBLE_WEB_FLAT,
        chatBubbleFlatExtras,
        {
          position: 'relative' as const,
          overflow: bubbleOverflow,
        },
      ];
      const bubbleTextCombined = [styles.bubbleText, bubbleBodyTextStyle];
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
      const showOutgoingYouLabel =
        (chatMode === 'circle' || chatMode === 'group') && isOutgoing && item.kind !== 'deleted';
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
      const spacingTop = prevItem ? (sameSenderAsPrev ? CHAT_MSG_GAP_SAME_SENDER : CHAT_MSG_GAP_NEW_BLOCK) : 0;
      const isDeleting = Boolean(deletingMessageIds[item.id]);
      const rowReaction = localMessageReactions[item.id];
      const messageEntering =
        ANDROID_REANIM_LAYOUT || Platform.OS === 'web'
          ? undefined
          : isOutgoing
            ? FadeInRight.duration(170).springify().damping(19).stiffness(240)
            : FadeInLeft.duration(170).springify().damping(19).stiffness(240);
      const messageExiting =
        ANDROID_REANIM_LAYOUT || Platform.OS === 'web' ? undefined : FadeOutUp.duration(140);
      const messageLayout =
        ANDROID_REANIM_LAYOUT || Platform.OS === 'web'
          ? undefined
          : LinearTransition.springify().damping(18).stiffness(220);
      const MessageRowWrap = ANDROID_REANIM_LAYOUT ? View : Animated.View;
      /** Android Fabric: never pass Reanimated props to plain View (crashes ViewManager.updateProperties). */
      const rowMotionProps = (motion: {
        entering?: typeof FadeInDown | typeof FadeInLeft | typeof FadeInRight;
        exiting?: typeof FadeOutUp;
        layout?: ReturnType<typeof LinearTransition.springify>;
      }) => (ANDROID_REANIM_LAYOUT ? {} : motion);
      if (isSystemDmLine) {
        return (
          <MessageRowWrap
            {...rowMotionProps({
              entering: FadeInDown.duration(160),
              exiting: FadeOutUp.duration(120),
              layout: messageLayout,
            })}
            style={[styles.messageRowColumn, spacingTop ? { marginTop: spacingTop } : null]}
          >
            <View style={styles.systemMsgWrap}>
              <Text style={[styles.systemMsgText, darkMode && styles.systemMsgTextDark]}>
                {typeof item.text === 'string' ? item.text : ''}
              </Text>
            </View>
          </MessageRowWrap>
        );
      }
      const isEddieAgent = item.kind === 'text' && item.senderId === EDDIE_AGENT_ID && !isOutgoing;
      const isGhostAgent = item.kind === 'text' && item.senderId === GHOST_AGENT_ID && !isOutgoing;
      if (isGhostAgent || messageHasGhostGuideMarker(item.text || '')) {
        const ghostGuidePayload = parseGhostGuidePayload(item.text || '');
        if (ghostGuidePayload.guide || messageHasGhostGuideMarker(item.text || '')) {
          const guide = ghostGuidePayload.guide ?? fallbackGhostGuide(lang);
          const ghostIdx = timelineMessages.findIndex((m) => m.id === item.id);
          const priorMsg = ghostIdx > 0 ? timelineMessages[ghostIdx - 1] : null;
          const linkedAfterTombstone =
            priorMsg?.kind === 'deleted' &&
            'ghostModerated' in priorMsg &&
            Boolean(priorMsg.ghostModerated);
          const warnedUserName =
            linkedAfterTombstone && priorMsg
              ? chatMessageAuthorLabel(priorMsg, userId)
              : 'You';
          return (
            <MessageRowWrap
              {...rowMotionProps({
                entering: FadeInDown.duration(160),
                exiting: FadeOutUp.duration(120),
                layout: messageLayout,
              })}
              style={[
                styles.messageRowColumn,
                spacingTop ? { marginTop: spacingTop } : null,
                linkedAfterTombstone ? styles.ghostNoticeAfterTombstone : null,
              ]}
            >
              <GhostAgentChatCard
                guide={guide}
                darkMode={darkMode}
                lang={guide.lang || lang}
                trustSessionUserId={userId}
                warnedUserName={warnedUserName}
                linkedAfterTombstone={linkedAfterTombstone}
              />
            </MessageRowWrap>
          );
        }
      }
      if (isEddieAgent || isGhostAgent) {
        const AgentIcon = Ghost;
        const agentTitle = isGhostAgent ? 'Ghost' : EDDIE_AGENT_DISPLAY_NAME;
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
        const ghostCanToggle = Boolean(isGhostAgent && ghostMeta.ghostCanTogglePublic && userId);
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
        const agentPostViewCount = resolveViewCount(item, { isOutgoing: false });
        const agentNameColor = chatAuthorColorForMessage(item, userId, darkMode);
        const agentHasCommentStrip = Boolean(onOpenMessageThread);
        const agentBodyColor = darkMode ? '#FFFFFF' : bubbleTokens.incomingText;
        const agentBubbleRadius = isEddieAgent ? EDDIE_BUBBLE_RADIUS : chatBubbleRadius;
        const agentCardShell = [
          isEddieAgent
            ? { borderRadius: EDDIE_BUBBLE_RADIUS }
            : bubbleCornerRadii('incoming', chatBubbleRadius),
          {
            alignSelf: 'flex-start' as const,
            backgroundColor: bubbleTokens.incomingBg,
            maxWidth: incomingBubbleMax,
            overflow: 'hidden' as const,
          },
          styles.bubbleFlat,
          CHAT_BUBBLE_WEB_FLAT,
          chatBubbleFlatExtras,
        ];
        const agentBodyPad = {
          position: 'relative' as const,
          paddingVertical: Math.max(8, CHAT_BUBBLE.padV - 1),
          paddingHorizontal: Math.max(9, CHAT_BUBBLE.padH - 1),
        };
        const agentBubbleChildren = (
          <>
            <View
              {...(Platform.OS === 'web'
                ? {
                    dataSet: {
                      chatBubble: 'true',
                      bubbleTheme: darkMode ? 'dark' : 'light',
                      bubbleSide: 'incoming',
                    },
                  }
                : {})}
              style={agentBodyPad}
            >
              {isGhostAgent && ghostCanToggle ? (
                <Pressable
                  hitSlop={8}
                  onPress={() => void toggleGhostPublicForMessage(item.id, !ghostIsPublic)}
                  style={({ pressed }) => [
                    styles.agentGhostToggleInBubble,
                    pressed && { opacity: 0.65 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    ghostIsPublic
                      ? isGhostAgent
                        ? 'Hide Ghost reply from others in this chat'
                        : `Hide ${EDDIE_AGENT_DISPLAY_NAME} reply from others in this chat`
                      : isGhostAgent
                        ? 'Show Ghost reply to everyone in this chat'
                        : `Show ${EDDIE_AGENT_DISPLAY_NAME} reply to everyone in this chat`
                  }
                >
                  {ghostIsPublic ? (
                    <EyeOff size={18} color={ghostToggleColor} strokeWidth={2.4} />
                  ) : (
                    <Eye size={18} color={ghostToggleColor} strokeWidth={2.4} />
                  )}
                </Pressable>
              ) : null}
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
              {agentVisibleBody.trim().length > 0 ? (
                <Text
                  selectable={Platform.OS !== 'web'}
                  style={[bubbleTextCombined, { color: agentBodyColor }]}
                >
                  <MentionTextParts
                    text={agentVisibleBody.trim()}
                    isOutgoing={false}
                    plainStyle={[bubbleTextCombined, { color: agentBodyColor }]}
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
              {onOpenMessageThread ? (
                <AgentPostInlineMeta
                  viewCount={agentPostViewCount}
                  time={time}
                  darkMode={darkMode}
                />
              ) : null}
              {!agentHasCommentStrip ? (
                <View style={styles.bubbleMetaRow}>
                  <Text style={[styles.bubbleTime, { color: bubbleTokens.metaIncoming }]}>
                    {time}
                  </Text>
                </View>
              ) : null}
            </View>
            {agentHasCommentStrip ? (
              <AgentMessageCommentsBar
                count={threadReplyCount(threadCounts, item.id)}
                commenters={threadCommentersForParent(messages, item.id, 3)}
                tone={isGhostAgent ? 'ghost' : 'eddie'}
                darkMode={darkMode}
                bubbleBackgroundColor={bubbleTokens.incomingBg}
                bubbleCornerRadius={agentBubbleRadius}
                onPress={() => openMessageThread(item)}
              />
            ) : null}
          </>
        );
        return (
          <MessageRowWrap
            {...rowMotionProps({
              entering: FadeInDown.duration(160),
              exiting: FadeOutUp.duration(120),
              layout: messageLayout,
            })}
            style={[styles.messageRowColumn, spacingTop ? { marginTop: spacingTop } : null]}
          >
            <View
              style={[
                styles.incomingMessageRow,
                !isGhostAgent && styles.incomingMessageRowEddie,
              ]}
            >
              {isGhostAgent ? (
                <View
                  style={[
                    styles.rowAvatar,
                    styles.rowAvatarFallback,
                    darkMode ? styles.agentMessageIconWrapGhost : styles.agentMessageIconWrapGhostLight,
                    { borderWidth: 1, borderColor: listAvatarBorder },
                  ]}
                >
                  <AgentIcon
                    size={16}
                    color={darkMode ? '#fecaca' : '#7f1d1d'}
                    strokeWidth={2.3}
                  />
                </View>
              ) : (
                <View style={styles.eddieMascotStage} accessibilityLabel={EDDIE_AGENT_DISPLAY_NAME}>
                  <FadeOvalShadow
                    width={40}
                    height={11}
                    color={fadeOvalGroundColor({ mode: darkMode ? 'dark' : 'light' })}
                    style={styles.eddieMascotGroundShadow}
                  />
                  <Image
                    source={EDDIE_MASCOT_IMAGE}
                    style={styles.eddieMascotFree}
                    resizeMode="contain"
                  />
                </View>
              )}
              <View style={styles.incomingBubbleWrap}>
                <Text style={[styles.senderNameTop, { color: agentNameColor }]} numberOfLines={1}>
                  {agentTitle}
                </Text>
                <Pressable
                  {...(Platform.OS === 'web' ? { dataSet: { bubbleOuter: 'true' } } : {})}
                  style={({ pressed }) => [
                    { pointerEvents: Platform.OS === 'web' ? 'box-none' : 'auto' },
                    styles.bubbleOuter,
                    styles.bubbleOuterShrink,
                    { maxWidth: incomingBubbleMax },
                    pressed && styles.bubbleOuterPressed,
                  ]}
                  delayLongPress={Platform.OS === 'web' ? undefined : 220}
                  onLongPress={
                    Platform.OS === 'web' ? undefined : () => onMessageLongPress(item)
                  }
                  {...webContextMenuProps}
                >
                  <SwipeableMessageBubble
                    onQuickReply={() => applyQuickReply(item)}
                    doubleTapEnabled
                    swipeEnabled
                    disabled={false}
                    onTripleTapTranslate={agentTripleTranslate}
                  >
                    <View
                      style={[
                        agentCardShell,
                        ghostContentHidden ? { opacity: 0.9 } : null,
                      ]}
                    >
                      {agentBubbleChildren}
                    </View>
                  </SwipeableMessageBubble>
                </Pressable>
              </View>
            </View>
            {messageSupportsLocalReaction(item) && localMessageReactions[item.id] ? (
              <MessageReactionStrip
                emoji={localMessageReactions[item.id]}
                isOutgoing={false}
                onClear={() => applyChatReaction(item.id, localMessageReactions[item.id]!)}
              />
            ) : null}
          </MessageRowWrap>
        );
      }
      return (
        <MessageRowWrap
          {...rowMotionProps({
            entering: messageEntering,
            exiting: messageExiting,
            layout: messageLayout,
          })}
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
                    {...(Platform.OS === 'web' ? { dataSet: { bubbleOuter: 'true' } } : {})}
                    style={({ pressed }) => [
                      { pointerEvents: Platform.OS === 'web' ? 'box-none' : 'auto' },
                      styles.bubbleOuter,
                      styles.bubbleOuterShrink,
                      {
                        maxWidth: incomingBubbleMax,
                      },
                      pressed && styles.bubbleOuterPressed,
                    ]}
                    delayLongPress={Platform.OS === 'web' ? undefined : 220}
                    onLongPress={
                      Platform.OS === 'web' ? undefined : () => onMessageLongPress(item)
                    }
                    {...webContextMenuProps}
                  >
                    <SwipeableMessageBubble
                      onQuickReply={() => applyQuickReply(item)}
                      doubleTapEnabled={
                        Platform.OS === 'web'
                          ? item.kind !== 'deleted' && !isStickerBubble
                          : !isRichMediaKind
                      }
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
                        {...(Platform.OS === 'web'
                          ? {
                              dataSet: {
                                chatBubble: 'true',
                                bubbleTheme: darkMode ? 'dark' : 'light',
                                bubbleSide: isOutgoing ? 'outgoing' : 'incoming',
                              },
                            }
                          : {})}
                        style={[
                          isStickerBubble ? styles.bubbleSticker : bubbleSkin,
                          mediaFlushLayout && styles.bubbleMediaFlush,
                          mediaFlushLayout && styles.bubbleMediaFlushRadius,
                          isVoiceKind && styles.bubbleVoiceTight,
                          isPlainTextBody && showListMeta && styles.bubblePlainWithMeta,
                          plainBodyIsEmpty && showListMeta && styles.bubblePlainMetaOnly,
                          { maxWidth: incomingBubbleMax },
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
                            <HighlightedPlainText
                              text={deletedMessageTombstoneText(item, lang)}
                              highlightQuery={messageSearchActiveHighlight}
                              style={[
                                styles.deletedBubbleBody,
                                isOutgoing && styles.deletedBubbleBodyOutgoing,
                              ]}
                              matchStyle={styles.messageSearchHlMatch}
                            />
                          ) : item.kind === 'voice' ? (
                            <VoiceBubble
                              messageId={item.id}
                              mediaUrl={item.mediaUrl}
                              audioBase64={item.audioBase64}
                              mimeType={item.mimeType}
                              durationMs={item.durationMs}
                              voiceTranscript={item.voiceTranscript}
                              voiceTranscriptMeta={item.voiceTranscriptMeta}
                              transcriptionUserId={userId}
                              transcriptionChatId={chatId}
                              preferredLang={preferredLangCode}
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
                                transcriptionUserId={userId}
                                transcriptionChatId={chatId}
                                preferredLang={preferredLangCode}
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
                            <VideoBubble
                              messageId={item.id}
                              uri={item.mediaUrl}
                              width={item.width}
                              height={item.height}
                              maxWidth={videoMediaMaxW}
                              maxHeight={videoMediaMaxH}
                              timeOverlay={showTimeOnMedia ? time : undefined}
                              timeOverlayVariant={timeOverlayVariant}
                              voiceTranscript={item.voiceTranscript}
                              voiceTranscriptMeta={item.voiceTranscriptMeta}
                              transcriptionUserId={userId}
                              transcriptionChatId={chatId}
                              preferredLang={preferredLangCode}
                              outgoing={isOutgoing}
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
                              textStyle={[
                                ...bubbleTextCombined,
                                { color: bubbleTokens.textIncoming },
                              ]}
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
                    </SwipeableMessageBubble>
                  </Pressable>
                  {translatedText ? (
                    <ChatTranslationFooter
                      translatedText={translatedText}
                      originalText={messagePlainTextForTranslate(item) ?? undefined}
                      outgoing={false}
                    />
                  ) : null}
                  {messageSupportsLocalReaction(item) && rowReaction ? (
                    <ChatReactionBar
                      emoji={rowReaction}
                      align="incoming"
                      onPick={(e) => applyChatReaction(item.id, e)}
                      onClear={() => applyChatReaction(item.id, rowReaction)}
                    />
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
              <View style={styles.outgoingBubbleStack}>
              {showOutgoingYouLabel ? (
                <Text style={[styles.senderNameTop, styles.outgoingYouLabel]} numberOfLines={1}>
                  You
                </Text>
              ) : null}
              <Pressable
                {...(Platform.OS === 'web' ? { dataSet: { bubbleOuter: 'true' } } : {})}
                style={({ pressed }) => [
                  { pointerEvents: Platform.OS === 'web' ? 'box-none' : 'auto' },
                  styles.bubbleOuter,
                  isOutgoing && styles.bubbleOuterOutgoing,
                  showUserGhostRevealEye && styles.bubbleOuterOutgoingFlex,
                  styles.bubbleOuterShrink,
                  { maxWidth: bubbleLayoutMax },
                  pressed && styles.bubbleOuterPressed,
                ]}
                delayLongPress={Platform.OS === 'web' ? undefined : 220}
                onLongPress={
                  Platform.OS === 'web' ? undefined : () => onMessageLongPress(item)
                }
                {...webContextMenuProps}
              >
            <SwipeableMessageBubble
              onQuickReply={() => applyQuickReply(item)}
              doubleTapEnabled={
                Platform.OS === 'web'
                  ? item.kind !== 'deleted' && !isStickerBubble
                  : !isRichMediaKind
              }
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
                {...(Platform.OS === 'web'
                  ? {
                      dataSet: {
                        chatBubble: 'true',
                        bubbleTheme: darkMode ? 'dark' : 'light',
                        bubbleSide: isOutgoing ? 'outgoing' : 'incoming',
                      },
                    }
                  : {})}
                style={[
                  isStickerBubble ? styles.bubbleSticker : bubbleSkin,
                  isOutgoing && styles.bubbleAlignEnd,
                  mediaFlushLayout && styles.bubbleMediaFlush,
                  mediaFlushLayout && styles.bubbleMediaFlushRadius,
                  isVoiceKind && styles.bubbleVoiceTight,
                  isPlainTextBody && showListMeta && styles.bubblePlainWithMeta,
                  plainBodyIsEmpty && showListMeta && styles.bubblePlainMetaOnly,
                  { maxWidth: isOutgoing ? bubbleLayoutMax : incomingBubbleMax },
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
                <HighlightedPlainText
                  text={deletedMessageTombstoneText(item, lang)}
                  highlightQuery={messageSearchActiveHighlight}
                  style={[
                    styles.deletedBubbleBody,
                    isOutgoing && styles.deletedBubbleBodyOutgoing,
                  ]}
                  matchStyle={styles.messageSearchHlMatch}
                />
              ) : item.kind === 'voice' ? (
                <VoiceBubble
                  messageId={item.id}
                  mediaUrl={item.mediaUrl}
                  audioBase64={item.audioBase64}
                  mimeType={item.mimeType}
                  durationMs={item.durationMs}
                  voiceTranscript={item.voiceTranscript}
                  voiceTranscriptMeta={item.voiceTranscriptMeta}
                  transcriptionUserId={userId}
                  transcriptionChatId={chatId}
                  preferredLang={preferredLangCode}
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
                    transcriptionUserId={userId}
                    transcriptionChatId={chatId}
                    preferredLang={preferredLangCode}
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
                <VideoBubble
                  messageId={item.id}
                  uri={item.mediaUrl}
                  width={item.width}
                  height={item.height}
                  maxWidth={videoMediaMaxW}
                  maxHeight={videoMediaMaxH}
                  timeOverlay={showTimeOnMedia ? time : undefined}
                  timeOverlayVariant={timeOverlayVariant}
                  receiptDotColor={receiptColor ?? undefined}
                  voiceTranscript={item.voiceTranscript}
                  voiceTranscriptMeta={item.voiceTranscriptMeta}
                  transcriptionUserId={userId}
                  transcriptionChatId={chatId}
                  preferredLang={preferredLangCode}
                  outgoing={isOutgoing}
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
                      ...bubbleTextCombined,
                      {
                        color: isOutgoing ? bubbleTokens.textOutgoing : bubbleTokens.textIncoming,
                      },
                    ]}
                    metaIncomingColor={bubbleTokens.metaIncoming}
                    metaOutgoingColor={bubbleTokens.metaOutgoing}
                    onMentionPress={openProfileFromMention}
                    onAgentCommandPress={insertAgentCommandInComposer}
                    highlightQuery={messageSearchActiveHighlight}
                  />
                  {translatedText ? (
                    <ChatTranslationFooter
                      translatedText={translatedText}
                      originalText={messagePlainTextForTranslate(item) ?? undefined}
                      outgoing
                    />
                  ) : null}
                </>
              )}
              {showListMeta ? (
                (chatMode === 'circle' || chatMode === 'group') && isOutgoing ? (
                  <AgentPostInlineMeta
                    viewCount={resolveViewCount(item, { isOutgoing: true })}
                    time={time}
                    darkMode={darkMode}
                    alwaysShowViews
                  />
                ) : (
                  <View
                    style={[
                      styles.metaRow,
                      styles.metaRowFootOutgoing,
                      plainBodyIsEmpty && styles.metaRowTight,
                    ]}
                  >
                    {receiptColor ? (
                      <View style={[styles.dmReceiptDot, { backgroundColor: receiptColor }]} />
                    ) : null}
                    <Text style={[styles.meta, styles.metaOutgoing]}>{time}</Text>
                  </View>
                )
              ) : null}
              </View>
            </SwipeableMessageBubble>
              </Pressable>
              </View>
            {messageSupportsLocalReaction(item) && rowReaction ? (
              <ChatReactionBar
                emoji={rowReaction}
                align={isOutgoing ? 'outgoing' : 'incoming'}
                onPick={(e) => applyChatReaction(item.id, e)}
                onClear={() => applyChatReaction(item.id, rowReaction)}
              />
            ) : null}
            </View>
            )}
          </View>
        </MessageRowWrap>
      );
    },
    [
      userId,
      applyQuickReply,
      messages,
      applyChatReaction,
      localMessageReactions,
      toggleGhostPublicForMessage,
      darkMode,
      scrollToMessageId,
      bubbleLayoutMax,
      bubbleSkinIncomingArr,
      bubbleSkinOutgoingArr,
      bubbleTokens,
      bubbleBodyTextStyle,
      chatBubbleRadius,
      bubbleMediaMaxW,
      bubbleMediaMaxH,
      imageBubbleMaxForMessage,
      translations,
      openMessageContextMenu,
      openNativeMessageContextMenu,
      onMessageLongPress,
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
      timelineMessages,
      deletingMessageIds,
      threadCounts,
      roomMemberCount,
      onOpenMessageThread,
      openMessageThread,
      resolveViewCount,
      insertAgentCommandInComposer,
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
            {isZh
              ? `API：${circleApiBaseUrl()}。开发时在电脑上运行 npm run dev:mobile，然后 npm run android:refresh。`
              : `API: ${circleApiBaseUrl()}. For dev: run npm run dev:mobile on your PC, then npm run android:refresh.`}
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

  const secureListRowId = secureListRowIdFromChat(chatMode, routeTarget, chatId);
  const secureRowKind = secureRowKindFromChatMode(chatMode);

  return (
    <SecureChatGate
      kind={secureRowKind}
      listRowId={secureListRowId}
      title={roomTitle || routeTarget}
    >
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
                          { borderColor: darkMode ? '#000000' : '#ffffff' },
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
                        entering={ANDROID_REANIM_LAYOUT ? undefined : FadeIn.duration(200)}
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
          behavior={chatKeyboardAvoidingBehavior()}
          keyboardVerticalOffset={0}
        >
          <View style={styles.chatBody}>
            <TiledChatPattern
              baseColor={darkMode ? CHAT_TILE_DARK_BASE_COLOR : CHAT_TILE_BASE_COLOR}
              baseGradient={darkMode ? undefined : CHAT_WALLPAPER_GRADIENT}
              tileAssetModule={powerSavingEnabled ? undefined : darkMode ? CHAT_DOODLE_DARK_ASSET : undefined}
              doodleOpacity={powerSavingEnabled ? 0 : chatDoodleOpacity}
            />
            <View style={[styles.listShell, darkMode && styles.listShellDark]}>
              <MessageList
                ref={listRef}
                style={styles.list}
                data={timelineMessages}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                onViewableItemsChanged={onViewableItemsChanged}
                viewabilityConfig={viewabilityConfig}
                onScrollToIndexFailed={onScrollToIndexFailed}
                contentContainerStyle={listPadding}
                onScroll={onListScroll}
                onContentSizeChange={onListContentSizeChange}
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
              {peerIsTyping ? (
                <Animated.View
                  style={[{ pointerEvents: 'none' }, styles.typingPillOverPattern, { bottom: footerTypingReserve + 4 }]}
                  entering={ANDROID_REANIM_LAYOUT ? undefined : FadeIn.duration(200)}
                  exiting={ANDROID_REANIM_LAYOUT ? undefined : FadeOut.duration(160)}
                >
                  <PeerTypingPill darkMode={darkMode} />
                </Animated.View>
              ) : null}
            </View>

            {attachOrAccessoryOpen ? (
              <Animated.View
                entering={ANDROID_REANIM_LAYOUT ? undefined : FadeIn.duration(220)}
                exiting={ANDROID_REANIM_LAYOUT ? undefined : FadeOut.duration(160)}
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
                footerLiftStyle,
              ]}
              onLayout={(e: LayoutChangeEvent) => {
                setFooterColumnHeight(e.nativeEvent.layout.height);
              }}
            >
              {attachSheetOpen ? (
                <Animated.View
                  entering={
                    ANDROID_REANIM_LAYOUT
                      ? undefined
                      : SlideInDown.springify().damping(17).stiffness(220)
                  }
                  exiting={
                    ANDROID_REANIM_LAYOUT
                      ? undefined
                      : SlideOutDown.duration(200).springify().damping(18)
                  }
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
                floatingFooter
                compactDensity={Platform.OS === 'web'}
                inputPlaceholder={Platform.OS === 'web' ? undefined : 'Message'}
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
                  entering={
                    ANDROID_REANIM_LAYOUT
                      ? undefined
                      : SlideInDown.springify().damping(17).stiffness(220)
                  }
                  exiting={
                    ANDROID_REANIM_LAYOUT
                      ? undefined
                      : SlideOutDown.duration(200).springify().damping(18)
                  }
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

            <ChatScrollToLatestFab
              visible={showScrollToBottom}
              newCount={newMessagesBelowCount}
              bottom={Math.max(110, footerTypingReserve + 16)}
              onPress={scrollToBottom}
              darkMode={darkMode}
            />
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
      <MessageReactionBubbleBar
        visible={reactionBar != null}
        anchorX={reactionBar?.x ?? 0}
        anchorY={reactionBar?.y ?? 0}
        darkMode={darkMode}
        currentReaction={
          reactionBar ? localMessageReactions[reactionBar.item.id] ?? null : null
        }
        onPick={(emoji) => {
          if (reactionBar) applyChatReaction(reactionBar.item.id, emoji);
        }}
        onMore={() => {
          if (reactionBar) openNativeMessageContextMenu(reactionBar.item);
        }}
        onClose={() => setReactionBar(null)}
      />
      <Modal
        visible={readSummarySheet != null}
        transparent
        animationType="fade"
        onRequestClose={() => setReadSummarySheet(null)}
      >
        <Pressable style={styles.readSummaryBackdrop} onPress={() => setReadSummarySheet(null)}>
          <Pressable
            style={[styles.readSummaryCard, darkMode && styles.readSummaryCardDark]}
            onPress={(e) => e.stopPropagation()}
          >
            <ReadSummarySheetHeader darkMode={darkMode} />
            {readSummarySheet?.loading ? (
              <Text style={[styles.readSummaryBody, darkMode && styles.readSummaryBodyDark]}>Loading…</Text>
            ) : readSummarySheet?.error ? (
              <Text style={[styles.readSummaryError]}>{readSummarySheet.error}</Text>
            ) : readSummarySheet && readSummarySheet.readers.length === 0 ? (
              <Text style={[styles.readSummaryBody, darkMode && styles.readSummaryBodyDark]}>
                No other members yet, or nobody’s read cursor has reached this message.
              </Text>
            ) : (
              <ScrollView style={styles.readSummaryList} keyboardShouldPersistTaps="handled">
                {(readSummarySheet?.readers ?? []).map((r) => {
                  const uri = r.avatarUrl ? sanitizePublicMediaUrl(r.avatarUrl) : null;
                  return (
                    <View key={r.userId} style={styles.readSummaryRow}>
                      {uri ? (
                        <Image source={{ uri }} style={styles.readSummaryAvatar} />
                      ) : (
                        <View style={[styles.readSummaryAvatar, styles.readSummaryAvatarFallback]}>
                          <Text style={styles.readSummaryAvatarLetter}>
                            {(r.displayName || '?').trim().charAt(0).toUpperCase() || '?'}
                          </Text>
                        </View>
                      )}
                      <Text
                        style={[styles.readSummaryName, darkMode && styles.readSummaryNameDark]}
                        selectable={false}
                      >
                        {r.displayName}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            )}
            <Pressable
              onPress={() => setReadSummarySheet(null)}
              style={({ pressed }) => [
                styles.readSummaryCloseBtn,
                pressed && { opacity: 0.8 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Text style={styles.readSummaryCloseBtnText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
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
        chatId={chatId}
        onOpenDiscussion={
          onOpenMessageThread && (chatMode === 'circle' || chatMode === 'group')
            ? openDiscussionSession
            : undefined
        }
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
          onOpenCircle={() => setCircleInfoOpen(false)}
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
    </SecureChatGate>
  );
}

const READ_SUMMARY_HINT =
  'Based on each member’s read position in this chat — not a precise per-message receipt.';

function ReadSummarySheetHeader({ darkMode }: { darkMode: boolean }) {
  const [hintOpen, setHintOpen] = useState(false);
  const iconColor = darkMode ? '#94a3b8' : '#64748b';

  return (
    <View style={styles.readSummaryTitleRow}>
      <Pressable
        hitSlop={12}
        style={styles.readSummaryHelpHit}
        onPress={
          Platform.OS !== 'web'
            ? () => Alert.alert('Seen by (approx.)', READ_SUMMARY_HINT)
            : undefined
        }
        onHoverIn={Platform.OS === 'web' ? () => setHintOpen(true) : undefined}
        onHoverOut={Platform.OS === 'web' ? () => setHintOpen(false) : undefined}
        accessibilityRole="button"
        accessibilityLabel="What does Seen by mean?"
        accessibilityHint={READ_SUMMARY_HINT}
      >
        <CircleHelp size={18} color={iconColor} strokeWidth={2.2} />
      </Pressable>
      <Text
        style={[styles.readSummaryTitle, darkMode && styles.readSummaryTitleDark, styles.readSummaryTitleInRow]}
      >
        Seen by (approx.)
      </Text>
      {hintOpen && Platform.OS === 'web' ? (
        <View
          style={[styles.readSummaryTooltip, darkMode && styles.readSummaryTooltipDark]}
          pointerEvents="none"
        >
          <Text style={[styles.readSummaryTooltipText, darkMode && styles.readSummaryTooltipTextDark]}>
            {READ_SUMMARY_HINT}
          </Text>
        </View>
      ) : null}
    </View>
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
    flexDirection: 'column',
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
    bottom: 0,
    width: '100%',
    zIndex: 8,
    paddingHorizontal: Platform.OS === 'web' ? 8 : 6,
    paddingTop: 4,
    borderTopWidth: 0,
    backgroundColor: 'transparent',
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
    backgroundColor: 'transparent',
  },
  listShellDark: {
    backgroundColor: 'transparent',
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
    minHeight: 56,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(15, 23, 42, 0.06)',
    backgroundColor: '#ffffff',
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0px 1px 0px rgba(15, 23, 42, 0.03)',
        }
      : {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.04,
          shadowRadius: 4,
          elevation: 1,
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
    width: 40,
    height: 40,
    borderRadius: 20,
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
    borderRadius: 20,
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
    padding: 9,
    borderRadius: 20,
    marginHorizontal: 1,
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
    marginTop: 2,
    fontSize: 12,
    fontWeight: '500',
    color: '#7b8796',
    letterSpacing: 0.1,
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
    backgroundColor: 'transparent',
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
    backgroundColor: 'transparent',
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
  outgoingBubbleStack: {
    alignItems: 'flex-end',
    maxWidth: '100%',
    flexShrink: 1,
  },
  outgoingYouLabel: {
    alignSelf: 'flex-end',
    marginBottom: 2,
    marginRight: 2,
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
    gap: CHAT_INCOMING_AVATAR_GAP,
  },
  incomingMessageRowEddie: {
    gap: 4,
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
  eddieMascotStage: {
    width: 50,
    height: 54,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 2,
  },
  eddieMascotGroundShadow: {
    position: 'absolute',
    bottom: 4,
    alignSelf: 'center',
    zIndex: 0,
  },
  eddieMascotFree: {
    width: 50,
    height: 50,
    backgroundColor: 'transparent',
    zIndex: 1,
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
    backgroundColor: 'transparent',
    ...CHAT_BUBBLE_WEB_FLAT,
  },
  bubbleOuterOutgoing: {
    alignSelf: 'flex-end',
  },
  bubbleOuterShrink: {
    flexGrow: 0,
    flexShrink: 1,
    width: undefined,
    maxWidth: '100%',
  },
  bubbleOuterPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.985 }],
  },
  bubbleAlignEnd: {
    alignSelf: 'flex-end',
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
    borderRadius: 22,
  },
  /** Voice note chrome is self-padded; shrink outer bubble so the row is not overly tall. */
  bubbleVoiceTight: {
    paddingVertical: 9,
    paddingHorizontal: 11,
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
  /** Flat bubbles (Telegram-style): no drop shadow on web or native. */
  bubbleFlat: {
    elevation: 0,
    boxShadow: 'none',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    shadowColor: 'transparent',
  },
  bubbleText: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 22,
    letterSpacing: -0.12,
    maxWidth: '100%',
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
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.04,
    fontVariant: ['tabular-nums'],
    opacity: 0.72,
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
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.04,
    fontVariant: ['tabular-nums'],
    opacity: 0.72,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 5,
    maxWidth: '100%',
  },
  /** Incoming: clock + receipt hug the outer (left) edge of the bubble. */
  metaRowFootIncoming: {
    justifyContent: 'flex-start',
    alignSelf: 'flex-start',
  },
  /** Outgoing: clock + receipt hug the outer (right) edge of the bubble. */
  metaRowFootOutgoing: {
    justifyContent: 'flex-end',
    alignSelf: 'flex-end',
  },
  metaRowTight: {
    marginTop: 0,
  },
  dmReceiptDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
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
  ghostDeletedBubbleBody: {
    color: '#ef4444',
  },
  ghostDeletedBubbleBodyOutgoing: {
    color: '#fecaca',
  },
  deletedTombstoneMeta: {
    color: '#94A3B8',
    fontStyle: 'normal',
  },
  deletedTombstoneMetaOutgoing: {
    color: '#94A3B8',
    fontStyle: 'normal',
  },
  ghostDeletedTombstoneMeta: {
    color: '#f87171',
  },
  ghostDeletedTombstoneMetaOutgoing: {
    color: '#fca5a5',
  },
  ghostNoticeAfterTombstone: {
    marginTop: 2,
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
  agentGhostToggleInBubble: {
    alignSelf: 'flex-end',
    marginBottom: 4,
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
    overflow: 'hidden',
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
  readSummaryBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  readSummaryCard: {
    maxHeight: '70%',
    borderRadius: 16,
    backgroundColor: '#ffffff',
    padding: 18,
  },
  readSummaryCardDark: {
    backgroundColor: '#1e293b',
  },
  readSummaryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    position: 'relative',
    zIndex: 2,
  },
  readSummaryHelpHit: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  readSummaryTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
    flex: 1,
  },
  readSummaryTitleInRow: {
    marginBottom: 0,
  },
  readSummaryTitleDark: {
    color: '#f1f5f9',
  },
  readSummaryTooltip: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#cbd5e1',
    zIndex: 20,
    ...Platform.select({
      web: {
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
      },
      default: {
        shadowColor: '#0f172a',
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
      },
    }),
  },
  readSummaryTooltipDark: {
    backgroundColor: '#334155',
    borderColor: '#475569',
  },
  readSummaryTooltipText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#475569',
  },
  readSummaryTooltipTextDark: {
    color: '#e2e8f0',
  },
  readSummaryBody: {
    fontSize: 14,
    color: '#475569',
  },
  readSummaryBodyDark: {
    color: '#cbd5e1',
  },
  readSummaryError: {
    fontSize: 14,
    color: '#b91c1c',
    marginTop: 4,
  },
  readSummaryList: {
    maxHeight: 280,
  },
  readSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e2e8f0',
  },
  readSummaryAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  readSummaryAvatarFallback: {
    backgroundColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readSummaryAvatarLetter: {
    color: '#f8fafc',
    fontWeight: '800',
    fontSize: 14,
  },
  readSummaryName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
    flex: 1,
  },
  readSummaryNameDark: {
    color: '#e2e8f0',
  },
  readSummaryCloseBtn: {
    marginTop: 14,
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: '#0ea5e9',
  },
  readSummaryCloseBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
});
