import { StatusBar } from 'expo-status-bar';
import { Asset } from 'expo-asset';
import * as Crypto from 'expo-crypto';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextStyle,
  type ViewStyle,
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
  ChevronLeft,
  Eye,
  EyeOff,
  Ghost,
  Info,
  Languages,
  Menu,
  Pencil,
  Phone,
  Search,
  Video,
  X,
} from 'lucide-react-native';
import type { FlashList } from '@shopify/flash-list';
import { MessageList } from '@/components/chat/MessageList';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChatThreadSocket } from '@/src/chats/hooks/useChatThreadSocket';
import { useChatThreadMessages } from '@/src/chats/hooks/useChatThreadMessages';
import {
  CHAT_DOODLE_DARK_ASSET,
  CHAT_TILE_BASE_COLOR,
  CHAT_TILE_DARK_BASE_COLOR,
  CHAT_WALLPAPER_GRADIENT,
  CHAT_WALLPAPER_GRADIENT_DARK,
} from '@/assets/screen-backgrounds/loadTileInner';
import {
  EDDIE_AGENT_DISPLAY_NAME,
  EDDIE_BUBBLE_RADIUS,
  EDDIE_MASCOT_IMAGE,
  RIVENN_SLASH_COMMAND,
  RIVENN_SLASH_COMMAND_RE,
} from '@/lib/eddieBrand';
import FadeOvalShadow, { fadeOvalGroundColor } from '@/components/ui/FadeOvalShadow';
import { CircleOfficialAgentAvatar } from '@/components/CircleOfficialAgentAvatar';
import { MiniCircleRowAvatar } from '@/components/mart/MiniCircleRowAvatar';
import {
  miniCircleKindFromAiTarget,
  officialAgentAvatarVariantFromSenderId,
  officialAgentAvatarVariantFromTarget,
} from '@/lib/aiAssistantAvatars';
import {
  bubbleFontSizeFromScale,
  bubbleLineHeightFromScale,
  doodleOpacityFromStrength,
  useChatAppearancePrefs,
} from '@/lib/chatAppearancePrefs';
import { uiImpactLight } from '@/lib/haptics';
import {
  playChatMessageReceiveFeedback,
  playChatMessageSendFeedback,
  preloadChatMessageSounds,
} from '@/lib/uiChatMessageFeedback';
import { queueDmP2pOutgoing } from '@/calls/dmP2pCallStore';
import { consumeDmComposerPrefill, requestDmDirectVoiceCall } from '@/hooks/useNavigationStore';
import { hasRealtimeVoiceWorkerUrl, prefetchRealtimeVoiceWorkerUrl } from '@/lib/realtimeVoiceApi';
import DmIncomingVoiceCallOverlay from '@/components/DmIncomingVoiceCallOverlay';
import { type ChatComposerRef } from '@/components/ChatComposer';
import {
  type FavouriteStickerTile,
} from '@/components/ChatComposerAccessoryPanel';
import { StickerQuickActionsModal } from '@/components/stickers/StickerQuickActionsModal';
import { StickerWorkshopModal } from '@/components/stickers/StickerWorkshopModal';
import { AgentChartCard } from '@/components/AgentChartCard';
import { ImageBubble } from '@/components/chat/ImageBubble';
import { ComposerMediaAttachStrip } from '@/components/chat/ComposerMediaAttachStrip';
import { MediaMessageCaption } from '@/components/chat/MediaMessageCaption';
import { VideoBubble } from '@/components/chat/VideoBubble';
import { LocationMessageBubble } from '@/components/chat/LocationMessageBubble';
import { DocumentMessageBubble } from '@/components/chat/DocumentMessageBubble';
import { VideoMessageBubble } from '@/components/VideoMessageBubble';
import {
  MediaViewer,
  alertDownloadError,
  downloadChatImage,
  type WebGalleryItem,
} from '@/components/mediaViewer';
import { AppListStateBlock } from '@/components/ui/AppListStateBlock';
import { ScreenProfiler } from '@/components/dev/ScreenProfiler';
import { PeerTypingDotRow, PeerTypingPill } from '@/components/PeerTypingIndicator';
import { TiledChatPattern } from '@/components/TiledChatPattern';
import { MessageBubblePopover } from '@/components/chat/MessageBubblePopover';
import { MessageReactionPickerModal } from '@/components/MessageReactionPickerModal';
import {
  saveRemoteMediaItemsToDevice,
  type SaveRemoteMediaKind,
} from '@/lib/saveRemoteMediaToDevice';
import { resolveAbsoluteCircleMediaUrl } from '@/lib/circleApiEnv';
import { publicCircleHubShareLink } from '@/lib/circleShareLink';
import { MessagePopoverTargetGlow } from '@/components/chat/MessagePopoverTargetGlow';
import { MessageBubbleFooterBar } from '@/components/chat/MessageBubbleFooterBar';
import { SaveMessageFeedbackSheet } from '@/components/chat/SaveMessageFeedbackSheet';
import { MessageReactionsDetailModal } from '@/components/chat/MessageReactionsDetailModal';
import { normalizePlainMessageBody } from '@/components/MessageBubble';
import { TextBubble } from '@/components/chat/TextBubble';
import { EmojiStickerBubble } from '@/components/chat/EmojiStickerBubble';
import { isSingleEmojiStickerMessage } from '@/lib/emojiOnlyMessage';
import { MentionTextParts } from '@/components/MentionTextParts';
import { HighlightedPlainText } from '@/components/HighlightedPlainText';
import { PollMessageCard } from '@/components/PollMessageCard';
import { MessageInlineReply } from '@/components/quickReply/MessageInlineReply';
import { ChatMessageSearchBar, chatMessageSearchHighlightStyle } from '@/src/chats/components/ChatMessageSearchBar';
import {
  toggleMessageReaction,
  userReactionOnMessage,
  type ChatMessageReactions,
} from '@/lib/chatReactions';
import { loadChatMessageReactions, saveChatMessageReactions } from '@/lib/chatReactionsStorage';
import { ReadSummarySheet } from '@/src/chats/components/ReadSummarySheet';
import { useReadSummarySheet } from '@/src/chats/hooks/useReadSummarySheet';
import { SwipeableMessageBubble } from '@/components/quickReply/SwipeableMessageBubble';
import { TranslationLanguagePicker } from '@/components/TranslationLanguagePicker';
import { VoiceBubble } from '@/components/chat/VoiceBubble';
import { ComposerBar } from '@/components/chat/ComposerBar';
import ImageCanvasEditor, { type ImageCanvasEdits } from '@/components/drops/ImageCanvasEditor';
import { exportDropImageWithEdits } from '@/lib/dropImageEditExport';
import { tryRasterizeStudioEdit } from '@/lib/dropImageCanvasRasterize';
import { ComposerVideoEditorModal } from '@/components/chat/ComposerVideoEditorModal';
import {
  autoTrimVideoToMax,
  isVideoTrimNativeAvailable,
  openNativeComposerVideoStudio,
} from '@/lib/composerVideoEditor';
import { getCurrentSharedLocation, locationPayloadFromShared } from '@/lib/circleLocation';
import { documentPayloadFromUpload, pickAndUploadDocument } from '@/lib/fileSend';
import { postMessageResilient, QueuedChatMessageError } from '@/lib/sendChatMessage';
import { ChatSubKeyboardPanel } from '@/src/chat-kit/keyboard/ChatSubKeyboardPanel';
import { RivennCoachExpanded } from '@/components/chat/RivennCoachExpanded';
import { resolveMediaClip, resolveMediaClipBatch } from '@/src/chat-kit/keyboard/resolveMediaClip';
import type { MediaClipRef } from '@/src/chat-kit/keyboard/mediaClipTypes';
import { mergeMediaClipRefs, mediaClipIsVideo, mediaClipThumbUri } from '@/src/chat-kit/keyboard/mediaClipTypes';
import { ChatScrollToLatestFab } from '@/components/chat/ChatScrollToLatestFab';
import { ChatCircleQuickMenuModal } from '@/components/chat/ChatCircleQuickMenuModal';
import ChatAvatarQuickActionsModal, {
  type ChatAvatarQuickActionsAnchorRect,
} from '@/components/chats/ChatAvatarQuickActionsModal';
import GroupInfoModal from '@/components/chats/GroupInfoModal';
import SettingsScreen from '@/screens/SettingsScreen';
import {
  CHAT_INCOMING_AVATAR_GAP,
  CHAT_MSG_GAP_NEW_BLOCK,
  CHAT_MSG_GAP_SAME_SENDER,
} from '@chats/constants/chatLayoutConstants';
import CircleInfoScreen from '@/screens/CircleInfoScreen';
import { useMessageActions } from '@/hooks/useMessageActions';
import { useReplyStore } from '@/hooks/useReplyStore';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import { BRAND_CHAT_COMPOSER_COMPACT_DENSITY } from '@/lib/brandComposerKit';
import { chatKeyboardAvoidingBehavior } from '@/lib/chatComposerLayout';
import {
  ChatBubbleWithTail,
  KeyboardAccessorySlot,
  MessageBubbleHoverChrome,
  useChatComposerPanels,
  useChatFooterLift,
  chatComposerBottomInset,
} from '@/lib/chatKit';
import type { BubbleSide } from '@/src/chat-kit/popover/messagePopoverLayout';
import { shellPathForTab, type ChatMode } from '@/lib/chatRoute';
import { resolveCircleAvatarUrl } from '@/lib/circleAvatarUrl';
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
  ensureAiAssistantApi,
  ensureOfficialBroadcastApi,
  type DiscoverableDmUser,
  type ProfileActivity,
} from '@/lib/circleSpacesApi';
import { CIRCLE_OFFICIAL_USER_ID } from '@/lib/officialPublisher';
import { presenceFromActivity } from '@/lib/userPresence';
import { humanizeCircleFetchError } from '@/lib/circleNetworkError';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { androidFabricReanimatedSafe, nativeAndroidGpuSafe } from '@/lib/webVisualSafe';

const ANDROID_REANIM_LAYOUT = androidFabricReanimatedSafe();
import { findUserForMentionToken, type MentionResolveRow } from '@/lib/chatMentionUtils';
import {
  buildReplyTargetFromMessage,
  chatMessageAuthorLabel,
  replySnapshotFromTarget,
} from '@/lib/replyPreviewFromMessage';
import {
  checkMessagePinnedApi,
  ensureSaveMessagesInstalledWithRetry,
  fetchMyCircleInstallsApi,
  fetchSavedMessagesApi,
  pinMessageApi,
  saveMessageToCircleApi,
  unpinMessageApi,
  V1_MINI_CIRCLE_KIND,
} from '@/lib/circleCatalogApi';
import { apiUserFacingErrorMessage } from '@/lib/apiUserFacingError';
import {
  chatModeToSourceMode,
  messageSenderLabel,
  messageSnippet,
} from '@/lib/circleCatalogHelpers';
import {
  bubbleMaxLayoutWidth,
  CHAT_BUBBLE,
  chatBubbleFromTheme,
  formatBubbleTime,
  formatStickerCaptionTime,
  isOutgoingChatMessage,
} from '@/lib/chatBubbleTheme';
import { chatAuthorColorForMessage } from '@/lib/chatAuthorColor';
import { buildChatBubbleSkin, bubbleCornerRadii } from '@/lib/chatBubbleChrome';
import { CHAT_BUBBLE_WEB_FLAT, CHAT_BUBBLE_WEB_OVERFLOW } from '@/lib/chatBubbleWebFlat';
import {
  chatIncomingBubbleEntering,
  chatOutgoingBubbleEntering,
} from '@/src/chat-kit/feedback/chatMessageMotion';
import { hideMessageForMe, loadHiddenMessageIds, DELETE_FOR_ME_RECOVER_MS } from '@/lib/hiddenMessagesStorage';
import {
  loadChatRouteSnapshot,
  readChatRouteMemoryCache,
  resolveChatIdForRoute,
  writeChatRouteMemoryCache,
} from '@/lib/chatRouteStorage';
import { getAuthSnapshot } from '@/hooks/useAuthStore';
import { DeleteForMembersPanel } from '@/components/chat/DeleteForMembersPanel';
import type { MessageMenuItem } from '@/components/MessageContextMenu';
import {
  messagesInSameBubbleGroup,
  resolveBubbleGroupPosition,
  telegramBubbleCornerRadii,
  telegramBubbleShowsTail,
} from '@/lib/telegramBubbleLayout';
import { getShellTheme } from '@/lib/shellTheme';
import { countryFlagSourceFromStoredCountry } from '@/lib/countries';
import {
  coerceDeletedTombstone,
  createPoll,
  deleteMessage,
  hideMessageForUsersApi,
  editMessageText,
  fetchMessages,
  patchVoiceMessageTranscript,
  postEddieCoach,
  postMessage,
  recallMessage,
  setGhostMessagePublic,
  type ChatListMessage,
  messageUsesStickerImageLayout,
  imageMessageBubbleUri,
  type PendingImageMessage,
  type PendingVideoMessage,
  type PendingVoiceMessage,
  type ServerMessage,
  votePoll,
} from '@/lib/circleMessagesApi';
import { chatMessageSearchHaystack } from '@/lib/chatMessageSearchHaystack';
import {
  messageHasGhostGuideMarker,
  parseAgentChartPayload,
  parseGhostGuidePayload,
} from '@/lib/agentMessagePayload';
import { deletedMessageTombstoneText, fallbackGhostGuide } from '@/lib/ghostModerationUi';
import { DeleteForMeRecoverBubble } from '@/components/chat/DeleteForMeRecoverBubble';
import { DeletedMessageBubbleContent } from '@/components/chat/DeletedMessageBubbleContent';
import {
  AgentMessageCommentsBar,
  AgentPostInlineMeta,
} from '@/components/chat/AgentMessageCommentsBar';
import { useAgentPostViewTracking } from '@/lib/useAgentPostViewTracking';
import { GhostAgentChatCard } from '@/components/chat/GhostAgentChatCard';
import { notifyAccountTrustRefresh } from '@/lib/accountTrustEvents';
import { ensureSession, setMemoryAccessToken, withChatApiAuthRetry } from '@/lib/circleSession';
import { useNotificationStore } from '@/hooks/useNotificationStore';
import {
  clipboardTextForCopy,
  messagePlainTextForTranslate,
} from '@/lib/messageTranslatableText';
import { translateText, translateTextBatch } from '@/lib/translateApi';
import { recordFeatureUsed } from '@/lib/guide/guideStorage';
import { TRANSLATION_LANGUAGES } from '@/lib/translationLanguages';
import { useAppUiLocale } from '@/contexts/AppUiLocaleContext';
import { setActiveTab } from '@/hooks/useNavigationStore';
import { fetchTranslationPrefs, saveTranslationPrefs } from '@/lib/translationPrefsApi';
import { fetchPowerSavingEnabled, savePowerSavingEnabled } from '@/lib/powerSavingPrefsApi';
import { circleApiBaseUrl } from '@/lib/circleApiEnv';
import { sanitizePublicMediaUrl } from '@/lib/sanitizeMediaUrl';
import { getFaceStickerById, type FaceStickerId } from '@/lib/faceStickers';
import {
  findStickerBySourceUrl,
  importStickerFromChatImage,
  loadCustomStickerPacks,
  removeStickerBySourceUrl,
  type CustomStickerPack,
} from '@/lib/customStickerPacksStorage';
import { compressAndUploadPickedImage, uploadBundledGifFromModule } from '@/lib/imageSend';
import { uploadPickedVideo, type PickedVideo } from '@/lib/videoSend';
import { mediaCaptionText } from '@/lib/mediaMessageCaption';
import {
  captureToBase64Fallback,
  uploadVoiceToR2,
  type VoiceCapturePayload,
} from '@/lib/voiceSend';
import { transcribeVoicePayload } from '@/lib/voiceStt';
import { deleteVoiceTranscription, processVoiceTranscription } from '@/lib/voiceTranscriptionApi';
import { transcribeExistingVoiceMessage } from '@/lib/voiceTranscribeExisting';
import { SecureChatGate } from '@/components/secureChat/SecureChatGate';
import { useCircleLiveRoomContext } from '@/src/rooms';
import {
  countThreadRepliesByParent,
  extractThreadOpenFlag,
  filterMainChatTimeline,
  isThreadChildMessage,
  threadCommentersForParent,
  threadReplyCount,
} from '@/lib/messageThread';
import {
  secureListRowIdFromChat,
  secureRowKindFromChatMode,
} from '@/lib/secureChat/types';
import {
  buildOptimisticDeleteTombstone,
  buildImageViewerState,
  canDeleteForEveryone,
  canModerateDeleteForEveryone,
  canShowMessageDeleteMenu,
  isOptimisticTextMessageId,
  optimisticRestoredFromTombstone,
  outgoingReceiptStatus,
  formatMemberCount,
  isPendingChatMessage,
  isServerMessage,
  mergeFetchedSnapshotIntoMessages,
  mergeOutboundPostResponse,
  mergeServerMessage,
  messageSupportsLocalReaction,
  parseGhostPollCommand,
  replaceMessageAtId,
  resolveMessageIdForServerAction,
  stickerPrimaryUrlFromImageMessage,
  type ImageViewerOpen,
} from '../utils/chatMessageMerge';

const LIST_TAIL_PADDING = 16;
const PEER_TYPING_LIST_PAD = 36;
/** Extra list padding when the Telegram-style sub-keyboard panel is open (footer grows). */
const EDDIE_AGENT_ID = 'eddie-agent';
const GHOST_AGENT_ID = 'ghost-agent';
const SEND_ANIM_MS = 320;

type MessageAuthorKind = 'self' | 'ai' | 'other';

/** Distinguish own vs AI (Eddie/Ghost) vs another person's message for tailored toolboxes. */
function classifyMessageAuthor(
  m: ChatListMessage | null,
  me: string | null
): MessageAuthorKind {
  if (!m) return 'other';
  const sid = 'senderId' in m && typeof m.senderId === 'string' ? m.senderId.trim() : '';
  if (sid === EDDIE_AGENT_ID || sid === GHOST_AGENT_ID) return 'ai';
  if (me && sid && sid === me.trim()) return 'self';
  return 'other';
}

/** Resolve a saveable/shareable media URL + kind for a message, or null when it has none. */
function mediaInfoForMessage(
  m: ChatListMessage | null
): { url: string; kind: SaveRemoteMediaKind } | null {
  if (!m) return null;
  if ('noForward' in m && (m as { noForward?: boolean }).noForward) return null;
  if ((m.kind === 'image' || m.kind === 'video' || m.kind === 'voice')) {
    const url = 'mediaUrl' in m && typeof m.mediaUrl === 'string' ? m.mediaUrl.trim() : '';
    if (!url) return null;
    return { url, kind: m.kind };
  }
  return null;
}

const MAX_COMPOSER_MEDIA = 12;

function deletedTombstoneTextStyles(
  item: ChatListMessage,
  isOutgoing: boolean,
  styles: {
    deletedBubbleBody: object;
    deletedBubbleBodyOutgoing: object;
    ghostDeletedBubbleBody: object;
    ghostDeletedBubbleBodyOutgoing: object;
  }
) {
  const moderated =
    item.kind === 'deleted' &&
    (('ghostModerated' in item && Boolean(item.ghostModerated)) ||
      ('adminModerated' in item && Boolean(item.adminModerated)));
  return [
    styles.deletedBubbleBody,
    isOutgoing ? styles.deletedBubbleBodyOutgoing : null,
    moderated ? styles.ghostDeletedBubbleBody : null,
    moderated && isOutgoing ? styles.ghostDeletedBubbleBodyOutgoing : null,
  ];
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
    chatRoute?: { mode: ChatMode; targetId: string };
  }) => void;
  /** Desktop split layout: hide back affordance; list column selects the active chat. */
  embeddedInDesktopSplit?: boolean;
  /** Jump to and highlight a message after the thread loads (e.g. from Saved Messages). */
  focusMessageId?: string | null;
  onFocusMessageHandled?: () => void;
  /** Mart Saved Messages circle (mini:save_messages). */
  onOpenSavedMessagesCircle?: () => void;
  onOpenMart?: () => void;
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
  embeddedInDesktopSplit = false,
  focusMessageId = null,
  onFocusMessageHandled,
  onOpenSavedMessagesCircle,
  onOpenMart,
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
    () => buildChatBubbleSkin('incoming', bubbleTokens, chatBubbleRadius, { darkMode }),
    [bubbleTokens, chatBubbleRadius, darkMode]
  );
  const bubbleSkinOutgoingArr = useMemo(
    () => buildChatBubbleSkin('outgoing', bubbleTokens, chatBubbleRadius, { darkMode }),
    [bubbleTokens, chatBubbleRadius, darkMode]
  );
  const bubbleBodyTextStyle = useMemo(
    (): TextStyle => ({
      fontSize: bubbleFontSizeFromScale(chatAppearance.textScale),
      lineHeight: bubbleLineHeightFromScale(chatAppearance.textScale),
    }),
    [chatAppearance.textScale]
  );
  const chatDoodleOpacity = useMemo(
    () => doodleOpacityFromStrength(chatAppearance.wallpaperStrength, darkMode),
    [chatAppearance.wallpaperStrength, darkMode]
  );
  const listAvatarBorder = shellTheme.listAvatarBorder;
  const [draft, setDraft] = useState('');
  const [pendingComposerClips, setPendingComposerClips] = useState<MediaClipRef[]>([]);
  const [composerMediaEdit, setComposerMediaEdit] = useState<{ clipId: string; uri: string } | null>(
    null
  );
  const [composerVideoEdit, setComposerVideoEdit] = useState<{
    clipId: string;
    picked: PickedVideo;
  } | null>(null);
  const [connected, setConnected] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const chatMode: ChatMode = modeProp;
  const isAiAssistantChat = chatMode === 'ai';
  const routeTarget = (targetIdProp ?? 'main').trim() || 'main';
  const aiOfficialAvatarVariant = useMemo(
    () => (isAiAssistantChat ? officialAgentAvatarVariantFromTarget(routeTarget) : null),
    [isAiAssistantChat, routeTarget]
  );
  const aiMiniCircleKind = useMemo(
    () => (isAiAssistantChat ? miniCircleKindFromAiTarget(routeTarget) : null),
    [isAiAssistantChat, routeTarget]
  );
  const routeTargetRef = useRef(routeTarget);
  routeTargetRef.current = routeTarget;
  const bootAuth = getAuthSnapshot().session;
  const [userId, setUserId] = useState<string | null>(() => bootAuth?.userId?.trim() || null);
  const [myDisplayName, setMyDisplayName] = useState(() => bootAuth?.displayName?.trim() || 'You');
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(() => bootAuth?.avatarUrl ?? null);
  const [chatId, setChatId] = useState<string | null>(() =>
    resolveChatIdForRoute(bootAuth?.userId ?? null, chatMode, routeTarget)
  );
  const {
    messages,
    setMessages,
    dmPeerLastReadAt,
    setDmPeerLastReadAt,
    refresh: refreshThreadMessages,
    offlineFromCache,
  } = useChatThreadMessages({
    userId,
    chatId,
    chatMode,
    routeTarget,
    enabled: Boolean(userId && chatId),
  });
  const threadCounts = useMemo(() => countThreadRepliesByParent(messages), [messages]);
  const timelineMessages = useMemo(() => filterMainChatTimeline(messages), [messages]);

  useEffect(() => {
    prevTimelineCountRef.current = timelineMessages.length;
  }, [timelineMessages.length]);
  const messagesRef = useRef<ChatListMessage[]>([]);
  messagesRef.current = messages;
  /** Track list length so edit/recall row resizes don't auto-scroll to bottom. */
  const prevTimelineCountRef = useRef(0);
  const { onViewableItemsChanged, viewabilityConfig, resolveViewCount } = useAgentPostViewTracking(
    userId ?? undefined,
    chatId ?? undefined,
    modeProp
  );
  const localTypingIdleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localDraftNonEmptyRef = useRef(false);
  const localTypingPulseAtRef = useRef(0);
  const [peerIsTyping, setPeerIsTyping] = useState(false);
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
  const composerRef = useRef<ChatComposerRef>(null);
  const {
    composerAccessory,
    setComposerAccessory,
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
  const [stickerWorkshopOpen, setStickerWorkshopOpen] = useState(false);
  const [stickerWorkshopBootstrap, setStickerWorkshopBootstrap] = useState<{
    uri: string;
    kind: 'image' | 'video';
  } | null>(null);
  const [rivennExpanded, setRivennExpanded] = useState(false);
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
    bubbleRect?: { x: number; y: number; width: number; height: number };
    side?: BubbleSide;
  } | null>(null);
  const [pendingSendAnimIds, setPendingSendAnimIds] = useState<Set<string>>(() => new Set());
  const [messageReactions, setMessageReactions] = useState<ChatMessageReactions>({});
  const [reactionDetailForMessageId, setReactionDetailForMessageId] = useState<string | null>(null);
  const [hiddenMessageIds, setHiddenMessageIds] = useState<Set<string>>(() => new Set());
  const [pendingDeleteForMeUntil, setPendingDeleteForMeUntil] = useState<Record<string, number>>({});
  const deleteForMeTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const [toolboxDeletePhase, setToolboxDeletePhase] = useState<'main' | 'delete' | 'members'>('main');
  /** Inline edit inside the recall bubble row (same position as the deleted message). */
  const [inlineRecallEdit, setInlineRecallEdit] = useState<{ messageId: string; draft: string } | null>(
    null
  );
  const recallInFlightRef = useRef<Set<string>>(new Set());
  const [reactionPickerForMessageId, setReactionPickerForMessageId] = useState<string | null>(null);
  const [reactionBar, setReactionBar] = useState<{
    item: ChatListMessage;
    x: number;
    y: number;
  } | null>(null);
  const [messagePopoverAnchor, setMessagePopoverAnchor] = useState<{
    item: ChatListMessage;
    rect: { x: number; y: number; width: number; height: number };
    side: BubbleSide;
  } | null>(null);
  const bubbleMeasureRefs = useRef<Record<string, View | null>>({});
  const bubbleWindowRects = useRef<
    Record<string, { x: number; y: number; width: number; height: number }>
  >({});
  const popoverHostRef = useRef<View | null>(null);
  const popoverHostOriginRef = useRef({ x: 0, y: 0 });
  const [popoverHostLayout, setPopoverHostLayout] = useState({ width: 0, height: 0 });
  const windowRectToPopoverLocal = useCallback(
    (rect: { x: number; y: number; width: number; height: number }) => {
      const o = popoverHostOriginRef.current;
      return {
        x: rect.x - o.x,
        y: rect.y - o.y,
        width: rect.width,
        height: rect.height,
      };
    },
    []
  );
  const syncPopoverHostOrigin = useCallback(() => {
    popoverHostRef.current?.measureInWindow((hx, hy) => {
      popoverHostOriginRef.current = { x: hx, y: hy };
    });
  }, []);
  const messagePopoverOpenRef = useRef(false);
  const popoverScrollOffsetRef = useRef<number | null>(null);
  const popoverDismissGenRef = useRef(0);
  const popoverDismissActiveGenRef = useRef(0);
  const [popoverDismissing, setPopoverDismissing] = useState(false);
  const closeMessagePopover = useCallback(() => {
    if (!messagePopoverOpenRef.current || popoverDismissing) return;
    popoverDismissActiveGenRef.current = popoverDismissGenRef.current + 1;
    popoverDismissGenRef.current = popoverDismissActiveGenRef.current;
    setPopoverDismissing(true);
  }, [popoverDismissing]);
  const handlePopoverDismissed = useCallback(() => {
    if (popoverDismissActiveGenRef.current !== popoverDismissGenRef.current) return;
    setContextMenu(null);
    setReactionBar(null);
    setMessagePopoverAnchor(null);
    setToolboxDeletePhase('main');
    setPopoverDismissing(false);
  }, []);
  const readSummary = useReadSummarySheet({
    userId,
    chatId,
    onOpen: closeMessagePopover,
  });
  const [translatePrefsPickerOpen, setTranslatePrefsPickerOpen] = useState(false);
  const [translateMessagePickerTarget, setTranslateMessagePickerTarget] =
    useState<ChatListMessage | null>(null);
  const [translations, setTranslations] = useState<Record<string, { text: string; lang: string }>>(
    () => ({})
  );
  const translationsRef = useRef(translations);
  translationsRef.current = translations;

  useEffect(() => {
    if (!userId || !chatId) return;
    void loadHiddenMessageIds(userId, chatId).then(setHiddenMessageIds);
  }, [userId, chatId]);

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
  const { replyTarget, setReplyTarget, clearReplyTarget } = useReplyStore();
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [circleQuickMenuVisible, setCircleQuickMenuVisible] = useState(false);
  const [circleInfoOpen, setCircleInfoOpen] = useState(false);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [roomTitle, setRoomTitle] = useState('Circle');
  const [resolvedCircleId, setResolvedCircleId] = useState<string | null>(null);
  const [resolvedGroupId, setResolvedGroupId] = useState<string | null>(null);
  /** Circle admin or group creator — may delete others' messages for everyone. */
  const [canModerateChatDeletes, setCanModerateChatDeletes] = useState(false);
  const { beginVoiceRoom, beginVideoRoom } = useCircleLiveRoomContext();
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

  const preferredLangLabel = useMemo(() => {
    const hit = TRANSLATION_LANGUAGES.find((l) => l.code.toLowerCase() === preferredLangCode.toLowerCase());
    return hit?.label || preferredLangCode.toUpperCase();
  }, [preferredLangCode]);

  routeTargetRef.current = routeTarget;

  /** DM route `support:…` is the member↔staff help thread — never treat as a normal peer profile. */
  const isSupportDmChat = useMemo(
    () => chatMode === 'dm' && routeTarget.trim().toLowerCase().startsWith('support:'),
    [chatMode, routeTarget]
  );

  const [isOfficialBroadcastChannel, setIsOfficialBroadcastChannel] = useState(false);
  const [officialBroadcastCanPost, setOfficialBroadcastCanPost] = useState(false);

  const isOfficialBroadcastRecipient = useMemo(
    () => isOfficialBroadcastChannel && !officialBroadcastCanPost,
    [isOfficialBroadcastChannel, officialBroadcastCanPost]
  );

  useEffect(() => {
    setGroupInfoOpen(false);
  }, [chatMode, routeTarget]);

  useEffect(() => {
    if (!userId || !chatId) {
      setIsOfficialBroadcastChannel(false);
      setOfficialBroadcastCanPost(false);
      return;
    }
    let cancelled = false;
    void ensureOfficialBroadcastApi(userId)
      .then((row) => {
        if (cancelled) return;
        const isOfficial = row.chatId === chatId;
        setIsOfficialBroadcastChannel(isOfficial);
        setOfficialBroadcastCanPost(isOfficial && userId.trim() === CIRCLE_OFFICIAL_USER_ID);
        if (isOfficial) {
          setRoomTitle(row.peerDisplayName || row.title || 'Circle Official');
          setRoomAvatarUrl('mart:circle-official-logo');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsOfficialBroadcastChannel(false);
          setOfficialBroadcastCanPost(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, chatId]);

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
          if (chatMode === 'circle') {
            const cid = (resolvedCircleId || routeTarget).trim();
            if (!cid) return;
            if (kind === 'video') await beginVideoRoom(cid, roomTitle);
            else await beginVoiceRoom(cid, roomTitle);
            return;
          }
          if (chatMode === 'group') {
            const gid = (resolvedGroupId || routeTarget).trim();
            if (!gid) return;
            if (kind === 'video') await beginVideoRoom(gid, roomTitle);
            else await beginVoiceRoom(gid, roomTitle);
            return;
          }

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
    [
      chatMode,
      routeTarget,
      resolvedCircleId,
      resolvedGroupId,
      dmPeerUserId,
      isSupportDmChat,
      roomTitle,
      chatId,
      onOpenVoiceRooms,
      beginVoiceRoom,
      beginVideoRoom,
    ]
  );

  useEffect(() => {
    setDmPeerLastReadAt(null);
  }, [chatId]);

  useEffect(() => {
    if (!userId || !chatId) {
      setMessageReactions({});
      return;
    }
    void loadChatMessageReactions(userId, chatId).then(setMessageReactions);
  }, [userId, chatId]);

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
  /** Native chat header: fewer icons so title/name stays readable. */
  const nativeCompactHeader = Platform.OS !== 'web';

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

  const headerAvatarNode = useMemo(() => {
    if (aiOfficialAvatarVariant) {
      return (
        <CircleOfficialAgentAvatar
          variant={aiOfficialAvatarVariant}
          size={40}
          borderColor={listAvatarBorder}
        />
      );
    }
    if (aiMiniCircleKind) {
      return (
        <MiniCircleRowAvatar kind={aiMiniCircleKind} size={40} borderColor={listAvatarBorder} />
      );
    }
    if (roomAvatarUrl) {
      return <Image source={{ uri: roomAvatarUrl }} style={styles.headerAvatarImage} />;
    }
    return (
      <Text style={[styles.avatarText, darkMode && styles.avatarTextDark]}>{headerAvatarLabel}</Text>
    );
  }, [aiOfficialAvatarVariant, aiMiniCircleKind, roomAvatarUrl, headerAvatarLabel, darkMode, listAvatarBorder]);

  const dmPeerFlagSource = useMemo(
    () => countryFlagSourceFromStoredCountry(dmPeerCountry),
    [dmPeerCountry]
  );

  const chatContextReady = Boolean(userId && chatId);

  useLayoutEffect(() => {
    if (!userId) {
      setChatId(null);
      return;
    }
    const nextChatId = resolveChatIdForRoute(userId, chatMode, routeTarget);
    setChatId(nextChatId);
  }, [userId, chatMode, routeTarget]);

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
      setRoomTitle('Circle');
      setResolvedCircleId(null);
      setResolvedGroupId(null);
      setCanModerateChatDeletes(false);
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

        const routeCached = readChatRouteMemoryCache(s.userId, chatMode, routeTarget);
        if (routeCached?.chatId) {
          setChatId(routeCached.chatId);
        } else {
          const diskRoute = await loadChatRouteSnapshot(s.userId, chatMode, routeTarget);
          if (!cancelled && diskRoute?.chatId) {
            setChatId(diskRoute.chatId);
          }
        }

        setMyDisplayName(s.displayName?.trim() || 'You');
        setMyAvatarUrl(s.avatarUrl ?? null);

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
          writeChatRouteMemoryCache(s.userId, chatMode, routeTarget, ctx.chatId);
          setResolvedCircleId(ctx.circleId || routeTarget);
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
          const uid = s.userId.trim();
          setCanModerateChatDeletes(
            Boolean(
              ctx.owner?.userId?.trim() === uid ||
                ctx.admins.some((a) => a.userId.trim() === uid)
            )
          );
        } else if (chatMode === 'group') {
          const gc = await fetchUserGroupContextApi(s.userId, routeTarget);
          if (cancelled) return;
          if (!gc.chatId) {
            throw new Error('invalid_group_context');
          }
          setChatId(gc.chatId);
          writeChatRouteMemoryCache(s.userId, chatMode, routeTarget, gc.chatId);
          setResolvedGroupId(gc.groupId || routeTarget);
          setRoomTitle(gc.title || 'Group');
          setRoomMemberCount(gc.memberCount);
          setRoomAvatarUrl(null);
          setCanModerateChatDeletes(Boolean(gc.isCreator));
        } else if (chatMode === 'ai') {
          const ai = await ensureAiAssistantApi(s.userId, routeTarget);
          if (cancelled) return;
          if (!ai.chatId) {
            throw new Error('invalid_ai_context');
          }
          setChatId(ai.chatId);
          writeChatRouteMemoryCache(s.userId, chatMode, routeTarget, ai.chatId);
          setDmPeerUserId(String(ai.peerUserId || '').trim() || null);
          setRoomTitle(ai.peerDisplayName || ai.title || 'AI');
          setDmUiSecret(false);
          setRoomMemberCount(null);
          setCanModerateChatDeletes(false);
          setRoomAvatarUrl(null);
          setDmPeerCountry(null);
        } else if (routeTarget.trim() === CIRCLE_OFFICIAL_USER_ID) {
          const official = await ensureOfficialBroadcastApi(s.userId);
          if (cancelled) return;
          if (!official.chatId) {
            throw new Error('invalid_dm_context');
          }
          setChatId(official.chatId);
          writeChatRouteMemoryCache(s.userId, chatMode, routeTarget, official.chatId);
          setDmPeerUserId(CIRCLE_OFFICIAL_USER_ID);
          setRoomTitle(official.peerDisplayName || official.title || 'Circle Official');
          setDmUiSecret(false);
          setRoomMemberCount(null);
          setCanModerateChatDeletes(false);
          setRoomAvatarUrl('mart:circle-official-logo');
          setDmPeerCountry(null);
        } else {
          const dm = await openDmApi(s.userId, routeTarget);
          if (cancelled) return;
          if (!dm.chatId) {
            throw new Error('invalid_dm_context');
          }
          setChatId(dm.chatId);
          writeChatRouteMemoryCache(s.userId, chatMode, routeTarget, dm.chatId);
          setDmPeerUserId(String(dm.peerUserId || routeTarget).trim() || null);
          setRoomTitle(dm.peerDisplayName || 'Chat');
          setDmUiSecret(Boolean(dm.isSecret));
          setRoomMemberCount(null);
          setCanModerateChatDeletes(false);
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
        } else if (raw === 'invalid_circle_context' || raw === 'invalid_dm_context' || raw === 'invalid_ai_context') {
          setSessionError(raw);
        } else if (raw.includes("couldn't find that resource") || raw === 'not_found') {
          setSessionError(
            isZh
              ? '找不到这个聊天或圈子。正在返回主页…'
              : "This chat or circle wasn't found. Going back to home…"
          );
          setTimeout(() => onGoHome?.(), 1200);
        } else {
          setSessionError(humanizeCircleFetchError(e, t));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chatMode, routeTarget, isZh, t, onGoHome]);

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
        const out = await translateText(uid, src, targetCode, { autoBulk: !opts?.force });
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

  /** Manual translate (context menu or triple-tap) — inline bubble swap, preferred language. */
  const triggerInlineTranslation = useCallback(
    (row: ChatListMessage) => {
      if (!userId || powerSavingEnabled) return;
      if (!messagePlainTextForTranslate(row)) return;
      void translateMessageIntoPreferredLang(row, { force: true });
    },
    [userId, powerSavingEnabled, translateMessageIntoPreferredLang]
  );

  /** While chat translation is on, batch-translate recent messages (parallel on server). */
  useEffect(() => {
    if (!userId || !autoTranslateEnabled || powerSavingEnabled) return;

    const sweepToken = ++autoTranslateSweepTokenRef.current;
    let cancelled = false;
    const START_DELAY_MS = 120;

    const timer = setTimeout(() => {
      void (async () => {
        const uid = userId;
        const targetCode = (preferredLangCode || 'en').trim();
        const targetLabel = preferredLangLabel;
        if (!uid || !targetCode) return;

        const list = messagesRef.current;
        const pending = list
          .filter((m) => {
            if (!messagePlainTextForTranslate(m)) return false;
            if (translationsRef.current[m.id]) return false;
            if (autoTranslateInflightRef.current.has(m.id)) return false;
            return true;
          })
          .slice(-20);

        if (!pending.length) return;

        for (const m of pending) autoTranslateInflightRef.current.add(m.id);
        try {
          if (cancelled || autoTranslateSweepTokenRef.current !== sweepToken) return;
          const batch = await translateTextBatch(
            uid,
            pending.map((m) => ({
              id: m.id,
              text: messagePlainTextForTranslate(m) || '',
            })),
            targetCode
          );
          if (cancelled || autoTranslateSweepTokenRef.current !== sweepToken) return;
          const targetLower = targetCode.toLowerCase();
          setTranslations((prev) => {
            const next = { ...prev };
            for (const row of batch.results) {
              const detected = (row.detectedSourceLanguage || '').toLowerCase();
              if (detected && detected === targetLower) continue;
              if (row.translatedText?.trim()) {
                next[row.id] = { text: row.translatedText, lang: targetLabel };
              }
            }
            return next;
          });
          void recordFeatureUsed('translation');
        } catch (e) {
          console.warn('[translate auto batch]', e);
        } finally {
          for (const m of pending) autoTranslateInflightRef.current.delete(m.id);
        }
      })();
    }, START_DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [messages, userId, autoTranslateEnabled, powerSavingEnabled, preferredLangCode, preferredLangLabel]);

  const handleSocketReceive = useCallback(
    (msg: ServerMessage) => {
      if (!isServerMessage(msg)) return;
      const m = msg as Record<string, unknown>;
      if (m.kind === 'deleted') {
        setMessages((prev) => mergeServerMessage(prev, msg));
        return;
      }
      if (m.kind === 'text' && typeof m.text !== 'string') return;
      if (m.kind === 'voice') {
        if (typeof m.mimeType !== 'string') return;
        if (!m.mediaUrl && !m.audioBase64) return;
      }
      if (m.kind === 'image' && typeof m.mediaUrl !== 'string') return;
      const incoming = msg;
      if (isThreadChildMessage(incoming)) {
        setMessages((prev) => mergeServerMessage(prev, incoming));
        return;
      }
      const senderId = typeof incoming.senderId === 'string' ? incoming.senderId : null;
      setMessages((prev) => {
        const isNew = !prev.some((m) => m.id === incoming.id);
        const next = isNew ? mergeServerMessage(prev, incoming) : replaceMessageAtId(prev, incoming);
        if (isNew) {
          queueMicrotask(() => {
            if (senderId && senderId !== userId) {
              void playChatMessageReceiveFeedback();
            }
            notifyIncomingMessageRef.current(senderId);
          });
        }
        return next;
      });
    },
    [userId]
  );

  const handleSocketMessageDeleted = useCallback((_messageId: string, message: ServerMessage) => {
    if (!isServerMessage(message)) return;
    const tombstone = coerceDeletedTombstone(message);
    setMessages((prev) => {
      /** Socket broadcast is sanitized (no recall fields) — keep our own recall-able tombstone. */
      const existing = prev.find((m) => m.id === tombstone.id);
      if (
        existing &&
        existing.kind === 'deleted' &&
        (existing as { canRecall?: boolean }).canRecall
      ) {
        return prev;
      }
      return mergeServerMessage(prev, tombstone);
    });
  }, []);

  const handleSocketMessageHiddenForUsers = useCallback(
    (payload: { chatId: string; messageId: string; hiddenUserIds: string[] }) => {
      if (!userId || payload.chatId !== chatId) return;
      if (!payload.hiddenUserIds.includes(userId)) return;
      setMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
      void hideMessageForMe(userId, payload.chatId, payload.messageId, hiddenMessageIds).then(
        setHiddenMessageIds
      );
    },
    [chatId, hiddenMessageIds, userId]
  );

  useEffect(() => {
    if (!userId || !chatId) return;
    preloadChatMessageSounds();
  }, [userId, chatId]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const id = 'circle-chat-send-pop-keyframes';
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = `
      @keyframes circle-chat-send-pop {
        0% { opacity: 0.01; transform: translate3d(34px, 8px, 0) scale(0.96); }
        62% { opacity: 1; transform: translate3d(-3px, 0, 0) scale(1.012); }
        100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
      }
    `;
    document.head.appendChild(style);
  }, []);

  const { socketRef, emitTyping } = useChatThreadSocket({
    userId,
    chatId,
    chatMode,
    routeTargetUserId: routeTargetRef.current,
    localDraftNonEmptyRef,
    onConnected: () => {
      setConnected(true);
      setConnectError(null);
    },
    onDisconnected: () => setConnected(false),
    onConnectError: setConnectError,
    onReceiveMessage: handleSocketReceive,
    onMessageDeleted: handleSocketMessageDeleted,
    onMessageHiddenForUsers: handleSocketMessageHiddenForUsers,
    onDmReadState: setDmPeerLastReadAt,
    onPeerTyping: setPeerIsTyping,
  });

  /** Catch up after socket reconnect — missed `receive_message` while disconnected. */
  const socketConnectCountRef = useRef(0);
  useEffect(() => {
    socketConnectCountRef.current = 0;
  }, [chatId]);
  useEffect(() => {
    if (!connected || !userId || !chatId) return;
    socketConnectCountRef.current += 1;
    if (socketConnectCountRef.current > 1) {
      void refreshThreadMessages().catch(() => {});
    }
  }, [connected, userId, chatId, refreshThreadMessages]);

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
        emitTyping(false);
      }
      localDraftNonEmptyRef.current = false;
      return;
    }
    localDraftNonEmptyRef.current = true;
    const now = Date.now();
    if (now - localTypingPulseAtRef.current >= 1100) {
      localTypingPulseAtRef.current = now;
      emitTyping(true);
    }
    localTypingIdleRef.current = setTimeout(() => {
      emitTyping(false);
      localTypingIdleRef.current = null;
    }, 2700);
    return () => {
      if (localTypingIdleRef.current) {
        clearTimeout(localTypingIdleRef.current);
        localTypingIdleRef.current = null;
      }
    };
  }, [draft, userId, chatId, connected, emitTyping, socketRef]);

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
          if (cancelled) return;
          await refreshThreadMessages();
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
    async (
      localUri: string,
      width: number,
      height: number,
      keepPanelsOpen = false,
      caption = ''
    ) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      if (!keepPanelsOpen) {
        setComposerAccessory(null);
        Keyboard.dismiss();
      }
      const trimmedCaption = caption.trim();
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
          ...(trimmedCaption ? { text: trimmedCaption } : {}),
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
      scrollChatListAfterAppend();
      void playChatMessageSendFeedback();
      try {
        const uploaded = await compressAndUploadPickedImage(localUri, width, height);
        const body = {
          type: 'image',
          mediaUrl: uploaded.publicUrl,
          width: uploaded.width,
          height: uploaded.height,
          mimeType: uploaded.contentType,
          clientUploadId,
          ...(trimmedCaption ? { text: trimmedCaption } : {}),
          ...(replyToMessageId ? { replyToMessageId: replyToMessageId } : {}),
        };
        const msg = await postMessage(uid, cid, body);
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
    async (picked: PickedVideo, keepPanelsOpen = false, caption = '') => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      if (!keepPanelsOpen) {
        setComposerAccessory(null);
        Keyboard.dismiss();
      }
      const trimmedCaption = caption.trim();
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
          ...(trimmedCaption ? { text: trimmedCaption } : {}),
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
      scrollChatListAfterAppend();
      void playChatMessageSendFeedback();
      try {
        const { publicUrl } = await uploadPickedVideo(picked);
        const body = {
          type: 'video',
          mediaUrl: publicUrl,
          mimeType: picked.mimeType,
          width: picked.width,
          height: picked.height,
          durationMs: picked.durationMs,
          clientUploadId,
          ...(trimmedCaption ? { text: trimmedCaption } : {}),
          ...(replyToMessageId ? { replyToMessageId: replyToMessageId } : {}),
        };
        const msg = await postMessage(uid, cid, body);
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

  const sendChatImageAlbum = useCallback(
    async (
      images: Array<{ uri: string; width: number; height: number }>,
      keepPanelsOpen = false,
      caption = ''
    ) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid || images.length < 2) return;
      if (!keepPanelsOpen) {
        setComposerAccessory(null);
        Keyboard.dismiss();
      }
      const trimmedCaption = caption.trim();
      const clientUploadId = Crypto.randomUUID();
      const tempId = `pending-image-${clientUploadId}`;
      const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;
      const replyToMessageId = replyTarget?.messageId;
      const first = images[0]!;
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          sentAt: Date.now(),
          kind: 'image_pending' as const,
          localPreviewUri: first.uri,
          width: first.width,
          height: first.height,
          clientUploadId,
          uploadStatus: 'uploading' as const,
          ...(trimmedCaption ? { text: trimmedCaption } : {}),
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
      scrollChatListAfterAppend();
      void playChatMessageSendFeedback();
      try {
        const uploaded = await Promise.all(
          images.map((img) => compressAndUploadPickedImage(img.uri, img.width, img.height))
        );
        const albumUrls = uploaded.map((u) => u.publicUrl);
        const body = {
          type: 'image',
          mediaUrl: albumUrls[0],
          imageAlbum: albumUrls,
          width: uploaded[0]!.width,
          height: uploaded[0]!.height,
          mimeType: uploaded[0]!.contentType,
          clientUploadId,
          ...(trimmedCaption ? { text: trimmedCaption } : {}),
          ...(replyToMessageId ? { replyToMessageId } : {}),
        };
        const msg = await postMessage(uid, cid, body);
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
        Alert.alert('Photos', e instanceof Error ? e.message : String(e));
      }
    },
    [userId, chatId, replyTarget, clearReplyTarget, scrollChatListAfterAppend]
  );

  const onSendMediaBatch = useCallback((items: MediaClipRef[]) => {
    if (!items.length) return;
    setPendingComposerClips((prev) => mergeMediaClipRefs(prev, items).slice(0, MAX_COMPOSER_MEDIA));
    setComposerAccessory(null);
    requestAnimationFrame(() => composerRef.current?.focusInput());
  }, []);

  const stageComposerClip = useCallback((clip: MediaClipRef) => {
    setPendingComposerClips((prev) => mergeMediaClipRefs(prev, [clip]).slice(0, MAX_COMPOSER_MEDIA));
    setComposerAccessory(null);
    requestAnimationFrame(() => composerRef.current?.focusInput());
  }, []);

  const removeComposerClip = useCallback((id: string) => {
    setPendingComposerClips((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const openComposerClipEditor = useCallback((item: MediaClipRef) => {
    if (mediaClipIsVideo(item)) {
      void (async () => {
        const resolved = await resolveMediaClip(item);
        if (!resolved || resolved.kind !== 'video') return;
        if (Platform.OS !== 'web' && isVideoTrimNativeAvailable()) {
          try {
            const edited = await openNativeComposerVideoStudio(resolved.picked);
            if (edited) {
              setPendingComposerClips((prev) =>
                prev.map((c) =>
                  c.id === item.id
                    ? { type: 'picked_video', id: item.id, picked: edited }
                    : c
                )
              );
            }
            return;
          } catch {
            /* fall through to in-app editor */
          }
        }
        setComposerVideoEdit({ clipId: item.id, picked: resolved.picked });
      })();
      return;
    }
    setComposerMediaEdit({ clipId: item.id, uri: mediaClipThumbUri(item) });
  }, []);

  const applyComposerVideoEdit = useCallback((picked: PickedVideo) => {
    if (!composerVideoEdit) return;
    setPendingComposerClips((prev) =>
      prev.map((c) =>
        c.id === composerVideoEdit.clipId
          ? { type: 'picked_video', id: composerVideoEdit.clipId, picked }
          : c
      )
    );
    setComposerVideoEdit(null);
  }, [composerVideoEdit]);

  const applyComposerClipEdits = useCallback(
    async (edits: ImageCanvasEdits) => {
      if (!composerMediaEdit) return;
      const { clipId, uri } = composerMediaEdit;
      try {
        const flat = await tryRasterizeStudioEdit(uri, edits);
        const exported =
          flat ??
          (await exportDropImageWithEdits(uri, {
            crop: edits.crop,
            rotation: edits.rotation,
          }));
        setPendingComposerClips((prev) =>
          prev.map((c) =>
            c.id === clipId
              ? {
                  type: 'camera',
                  id: clipId,
                  uri: exported.uri,
                  width: exported.width,
                  height: exported.height,
                }
              : c
          )
        );
        setComposerMediaEdit(null);
      } catch (e) {
        Alert.alert('Edit photo', e instanceof Error ? e.message : String(e));
      }
    },
    [composerMediaEdit]
  );

  const sendChatFaceSticker = useCallback(
    async (stickerId: FaceStickerId) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      const def = getFaceStickerById(stickerId);
      setComposerAccessory(null);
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
      void playChatMessageSendFeedback();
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
      void playChatMessageSendFeedback();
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

  const sendChatLocation = useCallback(async () => {
    const uid = userId;
    const cid = chatId;
    if (!uid || !cid) return;
    setComposerAccessory(null);
    Keyboard.dismiss();
    const loc = await getCurrentSharedLocation();
    if (!loc) return;
    const replyToMessageId = replyTarget?.messageId;
    try {
      const msg = await postMessageResilient(uid, cid, {
        ...locationPayloadFromShared(loc),
        ...(replyToMessageId ? { replyToMessageId } : {}),
      });
      setMessages((prev) => mergeServerMessage(prev, msg));
      clearReplyTarget();
      void playChatMessageSendFeedback();
    } catch (e) {
      if (e instanceof QueuedChatMessageError) {
        Alert.alert('Offline', e.message);
      } else {
        Alert.alert('Location', e instanceof Error ? e.message : String(e));
      }
    }
  }, [userId, chatId, replyTarget, clearReplyTarget, scrollChatListAfterAppend]);

  const sendChatDocument = useCallback(async () => {
    const uid = userId;
    const cid = chatId;
    if (!uid || !cid) return;
    setComposerAccessory(null);
    Keyboard.dismiss();
    const replyToMessageId = replyTarget?.messageId;
    try {
      const uploaded = await pickAndUploadDocument();
      if (!uploaded) return;
      const msg = await postMessageResilient(uid, cid, {
        ...documentPayloadFromUpload(uploaded),
        ...(replyToMessageId ? { replyToMessageId } : {}),
      });
      setMessages((prev) => mergeServerMessage(prev, msg));
      clearReplyTarget();
      void playChatMessageSendFeedback();
    } catch (e) {
      if (e instanceof QueuedChatMessageError) {
        Alert.alert('Offline', e.message);
      } else {
        Alert.alert('File', e instanceof Error ? e.message : String(e));
      }
    }
  }, [userId, chatId, replyTarget, clearReplyTarget, scrollChatListAfterAppend]);

  const send = useCallback(() => {
    const uid = userId;
    const cid = chatId;
    if (!uid || !cid) return;

    if (pendingComposerClips.length > 0) {
      const caption = draft.trim();
      const clips = pendingComposerClips;
      setPendingComposerClips([]);
      setDraft('');
      clearReplyTarget();
      void (async () => {
        const resolved = await resolveMediaClipBatch(clips);
        if (!resolved.length) return;
        const allImages = resolved.every((r) => r.kind === 'image');
        if (allImages && resolved.length >= 2) {
          void sendChatImageAlbum(
            resolved.map((r) => ({
              uri: r.uri,
              width: r.width,
              height: r.height,
            })),
            false,
            caption
          );
          return;
        }
        if (resolved.length === 1) {
          const r = resolved[0]!;
          if (r.kind === 'image') {
            void sendChatImage(r.uri, r.width, r.height, false, caption);
          } else {
            void (async () => {
              const prepared = await autoTrimVideoToMax(r.picked);
              void sendChatVideo(prepared, false, caption);
            })();
          }
          return;
        }
        for (let i = 0; i < resolved.length; i += 1) {
          const keepOpen = i < resolved.length - 1;
          const r = resolved[i]!;
          const cap = i === 0 ? caption : '';
          if (r.kind === 'image') {
            await sendChatImage(r.uri, r.width, r.height, keepOpen, cap);
          } else {
            const prepared = await autoTrimVideoToMax(r.picked);
            await sendChatVideo(prepared, keepOpen, cap);
          }
        }
      })();
      return;
    }

    const rawDraft = draft.trim();
    if (!rawDraft) return;
    setComposerAccessory(null);
    const { cleanText: text, wantsThread } = extractThreadOpenFlag(rawDraft);
    if (!text) return;
    const ghostPoll = parseGhostPollCommand(text);
    const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;
    const clientUploadId = Crypto.randomUUID();
    const optimisticId = `pending-text-${clientUploadId}`;
    const replyTargetSnapshot = replyTarget;
    const rivennSlash = RIVENN_SLASH_COMMAND_RE.test(text);
    if (!ghostPoll) {
      setPendingSendAnimIds((prev) => new Set(prev).add(optimisticId));
      setTimeout(() => {
        setPendingSendAnimIds((prev) => {
          const next = new Set(prev);
          next.delete(optimisticId);
          return next;
        });
      }, SEND_ANIM_MS);
      setMessages((prev) => [
        ...prev,
        {
          id: optimisticId,
          sentAt: Date.now(),
          kind: 'text',
          text,
          senderId: uid,
          senderDisplayName: 'You',
          status: 'sent',
          clientUploadId,
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
    }
    setDraft('');
    scrollChatListAfterAppend();
    clearReplyTarget();
    void playChatMessageSendFeedback();
    void (async () => {
      try {
        const msg = ghostPoll
          ? await createPoll(uid, cid, ghostPoll.question, ghostPoll.options)
          : await postMessage(uid, cid, {
              type: 'text',
              text,
              clientUploadId,
              ...(replyTargetSnapshot ? { replyToMessageId: replyTargetSnapshot.messageId } : {}),
            });
        const agentReply = (msg as ServerMessage & { agentReply?: ServerMessage }).agentReply;
        const ghostMod = (msg as ServerMessage & { ghostModerationReply?: ServerMessage }).ghostModerationReply;
        setMessages((prev) => {
          const next = mergeOutboundPostResponse(prev, msg, {
            dropOptimisticId: ghostPoll ? undefined : optimisticId,
          });
          const openThread =
            onOpenMessageThread &&
            (wantsThread || rivennSlash) &&
            (chatMode === 'circle' || chatMode === 'group');
          if (openThread) {
            const threadRoot =
              agentReply && agentReply.senderId === EDDIE_AGENT_ID
                ? (agentReply as ChatListMessage)
                : (msg as ChatListMessage);
            queueMicrotask(() => {
              onOpenMessageThread({
                messageId: threadRoot.id,
                rootMessage: threadRoot,
                chatId: cid,
                seedMessages: next,
                chatRoute: { mode: chatMode, targetId: routeTarget },
              });
            });
          }
          return next;
        });
        if (ghostMod) {
          notifyAccountTrustRefresh();
        }
      } catch (e) {
        if (!ghostPoll) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === optimisticId && (m.kind === 'text' || m.kind == null)
                ? { ...m, status: 'failed' as const }
                : m
            )
          );
        }
        Alert.alert('Send failed', e instanceof Error ? e.message : String(e));
      }
    })();
  }, [
    draft,
    pendingComposerClips,
    userId,
    chatId,
    chatMode,
    replyTarget,
    clearReplyTarget,
    scrollChatListAfterAppend,
    onOpenMessageThread,
    sendChatImage,
    sendChatVideo,
    sendChatImageAlbum,
  ]);

  const sendEmojiMessage = useCallback(
    (emoji: string) => {
      const text = emoji.trim();
      const uid = userId;
      const cid = chatId;
      if (!text || !uid || !cid) return;
      setComposerAccessory(null);
      const clientUploadId = Crypto.randomUUID();
      const optimisticId = `pending-text-${clientUploadId}`;
      const pendingReply = replyTarget ? replySnapshotFromTarget(replyTarget) : undefined;
      const replyTargetSnapshot = replyTarget;
      setMessages((prev) => [
        ...prev,
        {
          id: optimisticId,
          sentAt: Date.now(),
          kind: 'text',
          text,
          senderId: uid,
          senderDisplayName: 'You',
          status: 'sent',
          clientUploadId,
          ...(pendingReply ? { replyTo: pendingReply } : {}),
        },
      ]);
      scrollChatListAfterAppend();
      clearReplyTarget();
      void playChatMessageSendFeedback();
      void (async () => {
        try {
          const msg = await postMessage(uid, cid, {
            type: 'text',
            text,
            clientUploadId,
            ...(replyTargetSnapshot ? { replyToMessageId: replyTargetSnapshot.messageId } : {}),
          });
          setMessages((prev) => mergeServerMessage(prev, msg, { dropOptimisticId: optimisticId }));
        } catch (e) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === optimisticId && (m.kind === 'text' || m.kind == null)
                ? { ...m, status: 'failed' as const }
                : m
            )
          );
          Alert.alert('Send failed', e instanceof Error ? e.message : String(e));
        }
      })();
    },
    [userId, chatId, replyTarget, clearReplyTarget, scrollChatListAfterAppend]
  );

  const focusComposer = useCallback(() => {
    composerRef.current?.focusInput();
  }, []);

  const insertAgentCommandInComposer = useCallback(
    (command: string) => {
      const cmd = command.trim().toLowerCase();
      const normalized = cmd.startsWith('/') ? cmd : `/${cmd}`;
      const token = /\/(?:rivenn|eddie|ghost|ghist)\b/i.test(normalized)
        ? (() => {
            const m = normalized.match(/\/(?:rivenn|eddie|ghost|ghist)\b/i)![0]!;
            if (/^\/(?:rivenn|eddie)\b/i.test(m)) return RIVENN_SLASH_COMMAND;
            return m.toLowerCase() === '/ghist' ? '/ghost' : m;
          })()
        : RIVENN_SLASH_COMMAND;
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
        chatRoute: { mode: chatMode, targetId: routeTarget },
      });
    },
    [chatId, chatMode, routeTarget, messages, onOpenMessageThread]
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
        chatRoute: { mode: chatMode, targetId: routeTarget },
      });
    },
    [chatId, chatMode, routeTarget, messages, onOpenMessageThread, openMessageThread]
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

      scrollChatListAfterAppend();
      void playChatMessageSendFeedback();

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
      if (translatePrefsPickerOpen || translateMessagePickerTarget) {
        setTranslatePrefsPickerOpen(false);
        setTranslateMessagePickerTarget(null);
        return true;
      }
      if (messagePopoverOpenRef.current) {
        if (toolboxDeletePhase === 'members') {
          setToolboxDeletePhase('delete');
          return true;
        }
        if (toolboxDeletePhase === 'delete') {
          setToolboxDeletePhase('main');
          return true;
        }
        closeMessagePopover();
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
    translatePrefsPickerOpen,
    translateMessagePickerTarget,
    closeMessagePopover,
    toolboxDeletePhase,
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

  const focusMessageHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusMessageId) focusMessageHandledRef.current = null;
  }, [focusMessageId]);
  useEffect(() => {
    const id = typeof focusMessageId === 'string' ? focusMessageId.trim() : '';
    if (!id || !chatId || !chatContextReady) return;
    if (focusMessageHandledRef.current === id) return;
    focusMessageHandledRef.current = id;
    void scrollToMessageId(id).finally(() => onFocusMessageHandled?.());
  }, [focusMessageId, chatId, chatContextReady, scrollToMessageId, onFocusMessageHandled]);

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
    if (messagePopoverOpenRef.current) {
      const y = e.nativeEvent.contentOffset.y;
      if (
        popoverScrollOffsetRef.current != null &&
        Math.abs(y - popoverScrollOffsetRef.current) > 8
      ) {
        closeMessagePopover();
      }
      popoverScrollOffsetRef.current = y;
    }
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
  }, [closeMessagePopover]);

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
      /** Own sends/edits/recalls already scroll via composer — never jump on socket echo. */
      if (isOwn) return;
      if (nearBottomRef.current) {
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
    /** Only pin when a new row was appended — not when an existing row resized (edit/recall). */
    const timelineLen = filterMainChatTimeline(messagesRef.current).length;
    if (timelineLen <= prevTimelineCountRef.current) return;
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

  const setBubbleMeasureRef = useCallback(
    (id: string) => (node: View | null) => {
      if (node) {
        bubbleMeasureRefs.current[id] = node;
        requestAnimationFrame(() => {
          node.measureInWindow((x, y, width, height) => {
            bubbleWindowRects.current[id] = { x, y, width, height };
          });
        });
      } else {
        delete bubbleMeasureRefs.current[id];
        delete bubbleWindowRects.current[id];
      }
    },
    []
  );

  const openMessageContextMenu = useCallback(
    (
      item: ChatListMessage,
      pageX: number,
      pageY: number,
      opts?: {
        bubbleRect?: { x: number; y: number; width: number; height: number };
        side?: BubbleSide;
      }
    ) => {
      if (userId && messageSupportsLocalReaction(item) && opts?.bubbleRect) {
        const local = windowRectToPopoverLocal(opts.bubbleRect);
        setContextMenu(null);
        setMessagePopoverAnchor({
          item,
          rect: local,
          side: opts?.side ?? 'incoming',
        });
        setReactionBar({
          item,
          x: pageX,
          y: pageY,
        });
        return;
      }
      const applyContextMenu = (bubbleRect?: { x: number; y: number; width: number; height: number }) => {
        setReactionBar(null);
        setMessagePopoverAnchor(
          bubbleRect
            ? { item, rect: bubbleRect, side: opts?.side ?? 'incoming' }
            : null
        );
        setContextMenu({
          item,
          x: pageX,
          y: pageY,
          bubbleRect,
          side: opts?.side,
        });
      };
      if (opts?.bubbleRect) {
        applyContextMenu(windowRectToPopoverLocal(opts.bubbleRect));
        return;
      }
      applyContextMenu(undefined);
    },
    [userId, messageSupportsLocalReaction, windowRectToPopoverLocal]
  );

  const openNativeMessageContextMenu = useCallback(
    (
      item: ChatListMessage,
      opts?: {
        bubbleRect?: { x: number; y: number; width: number; height: number };
        side?: BubbleSide;
      }
    ) => {
      setReactionBar(null);
      setMessagePopoverAnchor(null);
      const x = Math.max(12, windowWidth / 2 - 96);
      const y = Math.max(48, Math.min(windowHeight * 0.22, windowHeight - 240));
      setContextMenu({
        item,
        x,
        y,
        bubbleRect: opts?.bubbleRect,
        side: opts?.side,
      });
    },
    [windowWidth, windowHeight]
  );

  const openMessagePopoverForItem = useCallback(
    (item: ChatListMessage, side: BubbleSide) => {
      popoverDismissGenRef.current += 1;
      setPopoverDismissing(false);
      uiImpactLight();
      const applyOpen = (
        rect: { x: number; y: number; width: number; height: number },
        localSide: BubbleSide
      ) => {
        const o = popoverHostOriginRef.current;
        const local = {
          x: rect.x - o.x,
          y: rect.y - o.y,
          width: rect.width,
          height: rect.height,
        };
        setContextMenu(null);
        setMessagePopoverAnchor({ item, rect: local, side: localSide });
        setReactionBar({
          item,
          x: local.x + local.width / 2,
          y: local.y,
        });
      };

      const cached = bubbleWindowRects.current[item.id];
      if (cached) {
        applyOpen(cached, side);
      }

      const node = bubbleMeasureRefs.current[item.id];
      if (node) {
        node.measureInWindow((x, y, width, height) => {
          const fresh = { x, y, width, height };
          bubbleWindowRects.current[item.id] = fresh;
          applyOpen(fresh, side);
        });
        return;
      }
      if (!cached) {
        applyOpen(
          {
            x: Math.max(16, windowWidth / 2 - 90),
            y: Math.max(72, windowHeight * 0.32),
            width: 180,
            height: 52,
          },
          side
        );
      }
    },
    [windowWidth, windowHeight]
  );

  const onMessageActivate = useCallback(
    (item: ChatListMessage, side: BubbleSide) => {
      if (item.kind === 'deleted') return;
      if (userId && messageSupportsLocalReaction(item)) {
        openMessagePopoverForItem(item, side);
        return;
      }
      const node = bubbleMeasureRefs.current[item.id];
      if (node) {
        node.measureInWindow((x, y, width, height) => {
          setReactionBar(null);
          setMessagePopoverAnchor(null);
          syncPopoverHostOrigin();
          openMessageContextMenu(item, x, y, {
            bubbleRect: { x, y, width, height },
            side,
          });
        });
        return;
      }
      openNativeMessageContextMenu(item, { side });
    },
    [userId, openMessagePopoverForItem, openNativeMessageContextMenu, openMessageContextMenu, syncPopoverHostOrigin]
  );

  const onMessageLongPress = useCallback(
    (item: ChatListMessage, side: BubbleSide) => {
      onMessageActivate(item, side);
    },
    [onMessageActivate]
  );

  const dismissReactionBarOnBubbleGesture = useCallback(() => {
    closeMessagePopover();
  }, [closeMessagePopover]);

  const menuItem = contextMenu?.item ?? reactionBar?.item ?? null;

  const handleComposerInputFocus = useCallback(() => {
    closeMessagePopover();
    onComposerInputFocus();
  }, [closeMessagePopover, onComposerInputFocus]);

  useEffect(() => {
    messagePopoverOpenRef.current = menuItem != null && !popoverDismissing;
    popoverScrollOffsetRef.current = null;
  }, [menuItem?.id, popoverDismissing]);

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

  const saveMenuMedia = useCallback(
    (mirrorToGallery: boolean) => {
      const item = menuItem;
      if (!item) return;
      const info = mediaInfoForMessage(item);
      if (!info) return;
      void (async () => {
        try {
          const { saved } = await saveRemoteMediaItemsToDevice(
            [{ url: info.url, messageId: item.id, kind: info.kind }],
            userId,
            { mirrorToGallery }
          );
          if (saved > 0) {
            uiImpactLight();
          } else {
            Alert.alert('Save', 'Could not save this media.');
          }
        } catch {
          Alert.alert('Save', 'Could not save this media.');
        }
      })();
    },
    [menuItem, userId]
  );
  const onMenuSaveToGallery = useCallback(() => saveMenuMedia(true), [saveMenuMedia]);
  const onMenuSaveToDownloads = useCallback(() => saveMenuMedia(false), [saveMenuMedia]);
  const onMenuShareMedia = useCallback(() => {
    const item = menuItem;
    if (!item) return;
    const info = mediaInfoForMessage(item);
    if (!info) return;
    const abs = resolveAbsoluteCircleMediaUrl(info.url) ?? info.url;
    void Share.share(
      Platform.OS === 'ios' ? { url: abs } : { message: abs }
    ).catch(() => {});
  }, [menuItem]);
  const onMenuCopyLink = useCallback(() => {
    const item = menuItem;
    if (!item || chatMode !== 'circle') return;
    const base = publicCircleHubShareLink(routeTarget);
    const link = `${base}?m=${encodeURIComponent(item.id)}`;
    void Clipboard.setStringAsync(link).then(
      () => uiImpactLight(),
      () => Alert.alert('Copy link', 'Could not copy the link.')
    );
  }, [menuItem, chatMode, routeTarget]);
  const onMenuTranslate = useCallback(() => {
    if (!menuItem) return;
    setContextMenu(null);
    triggerInlineTranslation(menuItem);
  }, [menuItem, triggerInlineTranslation]);
  const onMenuChooseTranslateLanguage = useCallback(() => {
    if (!menuItem) return;
    setContextMenu(null);
    setTranslateMessagePickerTarget(menuItem);
  }, [menuItem]);
  const onMenuDeleteEveryone = useCallback(() => {
    if (!menuItem || !userId || !chatId) return;
    closeMessagePopover();
    const targetMessage = menuItem;
    const messageId = targetMessage.id;
    const clientUploadId =
      typeof targetMessage.clientUploadId === 'string' ? targetMessage.clientUploadId.trim() : '';
    const uid = userId;
    const cid = chatId;

    /** Show recall card instantly — API runs in the background. */
    const optimisticTombstone = buildOptimisticDeleteTombstone(targetMessage, uid, messageId);
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? optimisticTombstone : m))
    );
    setInlineRecallEdit((prev) => (prev?.messageId === messageId ? null : prev));

    void (async () => {
      try {
        let serverMessageId = messageId;
        if (isOptimisticTextMessageId(messageId)) {
          for (let attempt = 0; attempt < 50; attempt += 1) {
            const resolved = resolveMessageIdForServerAction(messagesRef.current, targetMessage);
            if (resolved) {
              serverMessageId = resolved;
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 200));
          }
          if (isOptimisticTextMessageId(serverMessageId)) {
            setMessages((prev) =>
              prev.filter(
                (m) =>
                  m.id !== messageId &&
                  !(clientUploadId && m.clientUploadId === clientUploadId)
              )
            );
            return;
          }
          if (serverMessageId !== messageId) {
            const resolvedTombstone = buildOptimisticDeleteTombstone(
              targetMessage,
              uid,
              serverMessageId
            );
            setMessages((prev) =>
              prev.map((m) => (m.id === messageId ? resolvedTombstone : m))
            );
            setDustDeleteSnapshots((prev) => {
              if (!(messageId in prev)) return prev;
              const next = { ...prev };
              next[serverMessageId] = next[messageId]!;
              delete next[messageId];
              return next;
            });
          }
        }

        const tombstone = await deleteMessage(uid, cid, serverMessageId);
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== messageId && m.id !== serverMessageId) return m;
            const prior = m.kind === 'deleted' ? m : null;
            if (
              prior &&
              prior.canRecall &&
              typeof prior.recallableUntil === 'number' &&
              !tombstone.canRecall
            ) {
              return {
                ...tombstone,
                canRecall: true,
                recallableUntil: prior.recallableUntil,
                ...(prior.recallText ? { recallText: prior.recallText } : {}),
              };
            }
            return tombstone;
          })
        );
      } catch (e) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? targetMessage : m))
        );
        const msg = e instanceof Error ? e.message : String(e);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.alert(`Delete failed\n\n${msg}`);
        } else {
          Alert.alert('Delete failed', msg);
        }
      }
    })();
  }, [chatId, closeMessagePopover, menuItem, userId]);

  const commitDeleteForMe = useCallback(
    (messageId: string) => {
      if (!userId || !chatId) return;
      const mid = messageId.trim();
      if (!mid) return;

      let commit = false;
      setPendingDeleteForMeUntil((prev) => {
        if (!(mid in prev)) return prev;
        commit = true;
        const next = { ...prev };
        delete next[mid];
        return next;
      });
      if (!commit) return;

      deleteForMeTimersRef.current.delete(mid);
      setHiddenMessageIds((prev) => {
        if (prev.has(mid)) return prev;
        const next = new Set(prev);
        next.add(mid);
        void hideMessageForMe(userId, chatId, mid, prev);
        return next;
      });
    },
    [chatId, userId]
  );

  const onMenuDeleteForMe = useCallback(() => {
    if (!menuItem || !userId || !chatId) return;
    const messageId = menuItem.id;
    closeMessagePopover();
    const until = Date.now() + DELETE_FOR_ME_RECOVER_MS;
    setPendingDeleteForMeUntil((prev) => ({ ...prev, [messageId]: until }));
    const existing = deleteForMeTimersRef.current.get(messageId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      commitDeleteForMe(messageId);
    }, DELETE_FOR_ME_RECOVER_MS);
    deleteForMeTimersRef.current.set(messageId, timer);
  }, [chatId, closeMessagePopover, commitDeleteForMe, menuItem, userId]);

  const onRecoverDeleteForMe = useCallback((messageId: string) => {
    const timer = deleteForMeTimersRef.current.get(messageId);
    if (timer) clearTimeout(timer);
    deleteForMeTimersRef.current.delete(messageId);
    setPendingDeleteForMeUntil((prev) => {
      if (!(messageId in prev)) return prev;
      const next = { ...prev };
      delete next[messageId];
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      deleteForMeTimersRef.current.forEach((timer) => clearTimeout(timer));
      deleteForMeTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    deleteForMeTimersRef.current.forEach((timer) => clearTimeout(timer));
    deleteForMeTimersRef.current.clear();
    setPendingDeleteForMeUntil({});
  }, [chatId]);

  const onMenuDeletePress = useCallback(() => {
    if (!menuItem || !userId) return;
    setToolboxDeletePhase('delete');
  }, [menuItem, userId]);

  const onConfirmDeleteForMembers = useCallback(
    (targetUserIds: string[]) => {
      if (!userId || !chatId || !menuItem || targetUserIds.length === 0) return;
      const messageId = menuItem.id;
      closeMessagePopover();
      void (async () => {
        try {
          await hideMessageForUsersApi(userId, chatId, messageId, targetUserIds);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          Alert.alert('Delete failed', msg);
        }
      })();
    },
    [chatId, closeMessagePopover, menuItem, userId]
  );

  const deleteToolboxItems = useMemo((): MessageMenuItem[] => {
    if (!menuItem || !userId) return [];
    const forEveryoneOwn = canDeleteForEveryone(menuItem, userId);
    const forEveryoneMod =
      chatMode !== 'dm' && canModerateDeleteForEveryone(menuItem, userId, canModerateChatDeletes);
    const canForEveryone = forEveryoneOwn || forEveryoneMod;
    const canForSpecific =
      chatMode !== 'dm' && canModerateChatDeletes && !isPendingChatMessage(menuItem);
    const everyoneLabel =
      forEveryoneMod && !forEveryoneOwn ? 'Delete for all members' : 'Delete for everyone';
    const items: MessageMenuItem[] = [
      {
        key: 'delete_for_me',
        label: 'Delete for me',
        destructive: true,
        onPress: onMenuDeleteForMe,
      },
    ];
    if (canForSpecific) {
      items.push({
        key: 'delete_for_specific',
        label: 'Delete for specific members…',
        destructive: true,
        keepPopoverOpen: true,
        onPress: () => setToolboxDeletePhase('members'),
      });
    }
    if (canForEveryone) {
      items.push({
        key: 'delete_everyone',
        label: everyoneLabel,
        destructive: true,
        onPress: onMenuDeleteEveryone,
      });
    }
    return items;
  }, [
    canModerateChatDeletes,
    chatMode,
    menuItem,
    onMenuDeleteEveryone,
    onMenuDeleteForMe,
    userId,
  ]);

  const messagePopoverActionsPanel = useMemo(() => {
    if (toolboxDeletePhase === 'delete') {
      return {
        title: 'Delete message',
        onBack: () => setToolboxDeletePhase('main'),
        items: deleteToolboxItems,
      };
    }
    if (toolboxDeletePhase === 'members') {
      return {
        title: 'Choose members',
        onBack: () => setToolboxDeletePhase('delete'),
        bodyHeight: 320,
        content: (
          <DeleteForMembersPanel
            active
            userId={userId}
            chatId={chatId}
            chatMode={chatMode}
            excludeUserId={userId}
            darkMode={darkMode}
            onConfirm={onConfirmDeleteForMembers}
          />
        ),
      };
    }
    return null;
  }, [
    chatId,
    chatMode,
    darkMode,
    deleteToolboxItems,
    onConfirmDeleteForMembers,
    toolboxDeletePhase,
    userId,
  ]);

  const performRecall = useCallback(
    async (item: ChatListMessage): Promise<ServerMessage | null> => {
      if (!userId || !chatId) return null;
      if (recallInFlightRef.current.has(item.id)) return null;
      recallInFlightRef.current.add(item.id);
      const tombstoneSnapshot = item;
      const optimistic = optimisticRestoredFromTombstone(item);
      if (optimistic) {
        setMessages((prev) => replaceMessageAtId(prev, optimistic));
      }
      try {
        const restored = await recallMessage(userId, chatId, item.id);
        setMessages((prev) => replaceMessageAtId(prev, restored));
        return restored;
      } catch (e) {
        if (tombstoneSnapshot.kind === 'deleted') {
          setMessages((prev) => replaceMessageAtId(prev, tombstoneSnapshot as ServerMessage));
        }
        const msg = e instanceof Error ? e.message : String(e);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.alert(`Recall failed\n\n${msg}`);
        } else {
          Alert.alert('Recall failed', msg);
        }
        return null;
      } finally {
        recallInFlightRef.current.delete(item.id);
      }
    },
    [chatId, userId]
  );

  const onRecallDeletedMessage = useCallback(
    (item: ChatListMessage) => {
      void performRecall(item);
    },
    [performRecall]
  );

  /** Open inline edit in the recall bubble row (same chat position). */
  const onStartInlineRecallEdit = useCallback((item: ChatListMessage) => {
    const text = typeof item.recallText === 'string' ? item.recallText.trim() : '';
    if (!text) return;
    setInlineRecallEdit({ messageId: item.id, draft: text });
  }, []);

  const onSaveInlineRecallEdit = useCallback(
    (item: ChatListMessage) => {
      if (!userId || !chatId || !inlineRecallEdit || inlineRecallEdit.messageId !== item.id) return;
      const newText = inlineRecallEdit.draft.trim();
      if (!newText) return;
      if (recallInFlightRef.current.has(item.id)) return;
      recallInFlightRef.current.add(item.id);
      const tombstoneSnapshot = item;
      const restored = optimisticRestoredFromTombstone(item);
      if (restored) {
        setMessages((prev) =>
          replaceMessageAtId(prev, { ...restored, text: newText, editedAt: Date.now() })
        );
      }
      setInlineRecallEdit(null);
      void (async () => {
        try {
          await recallMessage(userId, chatId, item.id);
          const edited = await editMessageText(userId, chatId, item.id, newText);
          setMessages((prev) => replaceMessageAtId(prev, edited));
        } catch (e) {
          if (tombstoneSnapshot.kind === 'deleted') {
            setMessages((prev) => replaceMessageAtId(prev, tombstoneSnapshot as ServerMessage));
          }
          const msg = e instanceof Error ? e.message : String(e);
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.alert(`Edit failed\n\n${msg}`);
          } else {
            Alert.alert('Edit failed', msg);
          }
        } finally {
          recallInFlightRef.current.delete(item.id);
        }
      })();
    },
    [chatId, inlineRecallEdit, userId]
  );

  const onCancelInlineRecallEdit = useCallback(() => {
    setInlineRecallEdit(null);
  }, []);

  const deleteForMeRecoverBubblePropsFor = useCallback(
    (item: ChatListMessage, isOutgoingRow: boolean) => ({
      recoverableUntil: pendingDeleteForMeUntil[item.id] ?? Date.now(),
      tombstoneText: 'You deleted this message',
      tombstoneTextStyle: deletedTombstoneTextStyles(item, isOutgoingRow, styles),
      onRecover: () => onRecoverDeleteForMe(item.id),
      darkMode,
    }),
    [darkMode, onRecoverDeleteForMe, pendingDeleteForMeUntil]
  );

  const recallBubblePropsFor = useCallback(
    (item: ChatListMessage, isOutgoingRow: boolean) => {
      const isEditing = inlineRecallEdit?.messageId === item.id;
      return {
        recallableUntil: (item as { recallableUntil: number }).recallableUntil,
        tombstoneText: deletedMessageTombstoneText(item, lang),
        tombstoneTextStyle: deletedTombstoneTextStyles(item, isOutgoingRow, styles),
        onRecall: () => onRecallDeletedMessage(item),
        onEdit:
          typeof item.recallText === 'string' && item.recallText.trim()
            ? () => onStartInlineRecallEdit(item)
            : undefined,
        editing: isEditing,
        editDraft: isEditing ? inlineRecallEdit!.draft : '',
        onEditDraftChange: (text: string) =>
          setInlineRecallEdit((prev) =>
            prev?.messageId === item.id ? { ...prev, draft: text } : prev
          ),
        onEditSave: () => onSaveInlineRecallEdit(item),
        onEditCancel: onCancelInlineRecallEdit,
        darkMode,
      };
    },
    [
      darkMode,
      inlineRecallEdit,
      lang,
      onCancelInlineRecallEdit,
      onRecallDeletedMessage,
      onSaveInlineRecallEdit,
      onStartInlineRecallEdit,
    ]
  );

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

  const applyChatReaction = useCallback(
    (messageId: string, emoji: string) => {
      if (!userId || !chatId) return;
      setMessageReactions((prev) => {
        const next = toggleMessageReaction(
          prev,
          messageId,
          userId,
          myDisplayName,
          emoji,
          myAvatarUrl
        );
        void saveChatMessageReactions(userId, chatId, next);
        return next;
      });
    },
    [userId, chatId, myDisplayName, myAvatarUrl]
  );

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

  const menuAuthorKind = useMemo(
    () => classifyMessageAuthor(menuItem, userId),
    [menuItem, userId]
  );

  const [menuItemPinned, setMenuItemPinned] = useState(false);
  const [savedMessageIds, setSavedMessageIds] = useState<Set<string>>(() => new Set());
  const [saveFeedback, setSaveFeedback] = useState<{
    variant: 'saved' | 'needs_install';
    pendingMessage?: ChatListMessage;
  } | null>(null);
  const [saveFeedbackLoading, setSaveFeedbackLoading] = useState(false);

  useEffect(() => {
    if (!userId || !chatId) {
      setSavedMessageIds(new Set());
      return undefined;
    }
    let cancelled = false;
    void fetchSavedMessagesApi(userId)
      .then((items) => {
        if (cancelled) return;
        const ids = new Set(
          items.filter((row) => row.sourceChatId === chatId).map((row) => row.sourceMessageId)
        );
        setSavedMessageIds(ids);
      })
      .catch(() => {
        if (!cancelled) setSavedMessageIds(new Set());
      });
    return () => {
      cancelled = true;
    };
  }, [userId, chatId]);

  useEffect(() => {
    if (!menuItem || !userId || !chatId || menuItem.kind === 'deleted') {
      setMenuItemPinned(false);
      return;
    }
    let cancelled = false;
    void checkMessagePinnedApi(userId, chatId, menuItem.id)
      .then((pinned) => {
        if (!cancelled) setMenuItemPinned(pinned);
      })
      .catch(() => {
        if (!cancelled) setMenuItemPinned(false);
      });
    return () => {
      cancelled = true;
    };
  }, [menuItem, userId, chatId]);

  const performSaveToCircle = useCallback(
    async (msg: ChatListMessage) => {
      if (!userId || !chatId || msg.kind === 'deleted') {
        throw new Error('chat_not_ready');
      }
      const messageId = resolveMessageIdForServerAction(messagesRef.current, msg);
      if (!messageId) {
        throw new Error('message_not_ready');
      }
      await ensureSaveMessagesInstalledWithRetry(userId);
      await withChatApiAuthRetry(() =>
        saveMessageToCircleApi(userId, {
          sourceChatId: chatId,
          sourceMessageId: messageId,
          sourceMode: chatModeToSourceMode(chatMode),
          sourceTargetId: routeTarget,
          sourceChatTitle: roomTitle || routeTarget,
          snippet: messageSnippet(msg, userId),
          senderLabel: messageSenderLabel(msg, userId),
        })
      );
      setSavedMessageIds((prev) => {
        const next = new Set(prev);
        next.add(messageId);
        return next;
      });
      return messageId;
    },
    [userId, chatId, chatMode, routeTarget, roomTitle]
  );

  const saveMessageToCircle = useCallback(
    async (msg: typeof menuItem) => {
      if (!msg || !userId || msg.kind === 'deleted') return;
      if (!chatId) {
        Alert.alert('Save Message', 'Chat is still loading. Try again in a moment.');
        return;
      }
      const messageId = resolveMessageIdForServerAction(messagesRef.current, msg);
      if (!messageId) {
        Alert.alert('Save Message', 'Wait until the message finishes sending, then try again.');
        return;
      }
      closeMessagePopover();
      try {
        const installs = await withChatApiAuthRetry(() => fetchMyCircleInstallsApi(userId)).catch(
          () => []
        );
        const installed = installs.some((i) => i.kind === V1_MINI_CIRCLE_KIND);
        if (!installed) {
          setSaveFeedback({ variant: 'needs_install', pendingMessage: msg });
          return;
        }
        await performSaveToCircle(msg);
        setSaveFeedback({ variant: 'saved' });
      } catch (e) {
        const raw = e instanceof Error ? e.message : String(e);
        Alert.alert('Save failed', apiUserFacingErrorMessage(raw) ?? raw);
      }
    },
    [userId, chatId, closeMessagePopover, performSaveToCircle]
  );

  const onSaveFeedbackGetCircle = useCallback(async () => {
    if (saveFeedback?.variant !== 'needs_install' || !saveFeedback.pendingMessage || !userId) return;
    setSaveFeedbackLoading(true);
    try {
      await performSaveToCircle(saveFeedback.pendingMessage);
      setSaveFeedback({ variant: 'saved' });
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      Alert.alert('Save failed', apiUserFacingErrorMessage(raw) ?? raw);
      setSaveFeedback(null);
    } finally {
      setSaveFeedbackLoading(false);
    }
  }, [saveFeedback, performSaveToCircle, userId]);

  const onSaveFeedbackViewSaved = useCallback(() => {
    setSaveFeedback(null);
    onOpenSavedMessagesCircle?.();
  }, [onOpenSavedMessagesCircle]);

  const onSaveFeedbackExploreMart = useCallback(() => {
    setSaveFeedback(null);
    onOpenMart?.();
  }, [onOpenMart]);

  const togglePinMessage = useCallback(
    async (msg: typeof menuItem, pin: boolean) => {
      if (!msg || !userId || msg.kind === 'deleted') return;
      if (!chatId) {
        Alert.alert('Pin message', 'Chat is still loading. Try again in a moment.');
        return;
      }
      const messageId = resolveMessageIdForServerAction(messagesRef.current, msg);
      if (!messageId) {
        Alert.alert('Pin message', 'Wait until the message finishes sending, then try again.');
        return;
      }
      try {
        if (pin) {
          await withChatApiAuthRetry(() =>
            pinMessageApi(userId, {
              chatId,
              messageId,
              sourceMode: chatModeToSourceMode(chatMode),
              sourceTargetId: routeTarget,
              sourceChatTitle: roomTitle || routeTarget,
              snippet: messageSnippet(msg, userId),
              senderLabel: messageSenderLabel(msg, userId),
            })
          );
          setMenuItemPinned(true);
          Alert.alert('Pinned', 'Message pinned in this chat.');
        } else {
          await withChatApiAuthRetry(() => unpinMessageApi(userId, chatId, messageId));
          setMenuItemPinned(false);
        }
      } catch (e) {
        const raw = e instanceof Error ? e.message : String(e);
        Alert.alert('Pin failed', apiUserFacingErrorMessage(raw) ?? raw);
      }
    },
    [userId, chatId, chatMode, routeTarget, roomTitle]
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
    onChooseTranslateLanguage: onMenuChooseTranslateLanguage,
    /** AI (Eddie/Ghost) messages can't be deleted from chat — only your own / others' (moderator). */
    onDeleteMenu:
      menuAuthorKind !== 'ai' && menuItem && canShowMessageDeleteMenu(menuItem, userId)
        ? onMenuDeletePress
        : undefined,
    /** Report only applies to other real people — not yourself, not the AI. */
    onReport:
      menuAuthorKind === 'other' &&
      menuItem &&
      !isPendingChatMessage(menuItem) &&
      onOpenReportFromChat &&
      chatId &&
      typeof menuItem.senderId === 'string' &&
      menuItem.senderId.trim()
        ? onMenuReportMessage
        : undefined,
  });

  const onRegenerateAiReply = useCallback(() => {
    const item = menuItem;
    if (!isAiAssistantChat || menuAuthorKind !== 'ai' || !item || !userId || !chatId) return;
    const list = messagesRef.current;
    const idx = list.findIndex((m) => m.id === item.id);
    if (idx <= 0) return;
    let prompt = '';
    for (let i = idx - 1; i >= 0; i -= 1) {
      const prev = list[i];
      if (
        prev &&
        (prev.kind === 'text' || prev.kind == null) &&
        typeof prev.senderId === 'string' &&
        prev.senderId.trim() === userId.trim()
      ) {
        prompt = String(prev.text || '').trim();
        break;
      }
    }
    if (!prompt) {
      Alert.alert('Regenerate', 'Could not find the prompt for this reply.');
      return;
    }
    closeMessagePopover();
    void (async () => {
      try {
        const msg = await postMessage(userId, chatId, {
          type: 'text',
          text: prompt,
          clientUploadId: Crypto.randomUUID(),
        });
        setMessages((prev) => mergeOutboundPostResponse(prev, msg));
        scrollChatListAfterAppend();
      } catch (e) {
        Alert.alert('Regenerate failed', e instanceof Error ? e.message : String(e));
      }
    })();
  }, [
    chatId,
    closeMessagePopover,
    isAiAssistantChat,
    menuAuthorKind,
    menuItem,
    scrollChatListAfterAppend,
    userId,
  ]);

  const contextMenuItems = useMemo(() => {
    if (!menuItem) return [];
    const sid = menuItem.senderId;
    /** AI (Eddie/Ghost) has no profile page; skip the profile row for it. */
    const profileItem =
      menuAuthorKind !== 'ai' && typeof sid === 'string' && sid.trim().length > 0
        ? [
            {
              key: 'profile',
              label: menuAuthorKind === 'self' ? 'Your profile' : 'View profile',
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
              label: userReactionOnMessage(messageReactions[menuItem.id], userId)
                ? 'Change reaction…'
                : 'React…',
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
    const regenerateMenuItem =
      isAiAssistantChat && agentSid === EDDIE_AGENT_ID
        ? [
            {
              key: 'regenerate',
              label: 'Regenerate',
              onPress: onRegenerateAiReply,
            },
          ]
        : [];
    const isAgentThreadParent = agentSid === EDDIE_AGENT_ID || agentSid === GHOST_AGENT_ID;
    const menuSenderId =
      typeof menuItem.senderId === 'string' ? menuItem.senderId.trim() : '';
    const isOfficialBroadcastThreadParent =
      isOfficialBroadcastChannel &&
      menuSenderId === CIRCLE_OFFICIAL_USER_ID &&
      menuItem.kind !== 'deleted';
    const isThreadParent = isAgentThreadParent || isOfficialBroadcastThreadParent;
    const threadCount = isThreadParent ? threadReplyCount(threadCounts, menuItem.id) : 0;
    const threadMenuItem =
      !isAiAssistantChat && onOpenMessageThread && isThreadParent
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
              onPress: () => readSummary.openForMessage(menuItem),
            },
          ]
        : [];
    const martMenuItems =
      userId &&
      menuItem.kind !== 'deleted' &&
      !isPendingChatMessage(menuItem) &&
      chatMode !== 'ai'
        ? [
            {
              key: 'save_to_circle',
              label: savedMessageIds.has(menuItem.id) ? 'Saved to Messages' : 'Save to Messages circle',
              onPress: () => void saveMessageToCircle(menuItem),
            },
            {
              key: menuItemPinned ? 'unpin_message' : 'pin_message',
              label: menuItemPinned ? 'Unpin message' : 'Pin message',
              onPress: () => void togglePinMessage(menuItem, !menuItemPinned),
            },
          ]
        : [];
    const mediaInfo = mediaInfoForMessage(menuItem);
    const mediaMenuItems =
      mediaInfo && !isPendingChatMessage(menuItem)
        ? [
            ...(chatMode === 'circle'
              ? [
                  {
                    key: 'copy_link',
                    label: 'Copy link',
                    onPress: onMenuCopyLink,
                  },
                ]
              : []),
            ...(mediaInfo.kind === 'image' || mediaInfo.kind === 'video'
              ? [
                  {
                    key: 'save_to_gallery',
                    label: 'Save to Gallery',
                    onPress: onMenuSaveToGallery,
                  },
                ]
              : []),
            {
              key: 'save_to_downloads',
              label: 'Save to Downloads',
              onPress: onMenuSaveToDownloads,
            },
            {
              key: 'share',
              label: 'Share…',
              onPress: onMenuShareMedia,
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
      ...martMenuItems,
      ...voiceTranscribeItem,
      ...reactMenuItem,
      ...seenByMenuItem,
      ...regenerateMenuItem,
      ...threadMenuItem,
      ...primaryMessageActions,
      ...mediaMenuItems,
    ];
  }, [
    menuItem,
    menuAuthorKind,
    primaryMessageActions,
    userId,
    chatId,
    menuItemPinned,
    savedMessageIds,
    saveMessageToCircle,
    togglePinMessage,
    messageReactions,
    onMenuViewProfile,
    onMenuReportMessage,
    onMenuTranscribeVoice,
    onRegenerateAiReply,
    onMenuDeleteVoiceTranscript,
    onOpenMessageThread,
    openMessageThread,
    threadCounts,
    chatMode,
    routeTarget,
    onMenuCopyLink,
    onMenuSaveToGallery,
    onMenuSaveToDownloads,
    onMenuShareMedia,
    isAiAssistantChat,
    isOfficialBroadcastChannel,
    readSummary.openForMessage,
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
    setTranslatePrefsPickerOpen(true);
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
      if (hiddenMessageIds.has(item.id)) {
        return <View style={styles.hiddenMessageRow} />;
      }
      const t = new Date(item.sentAt);
      const time = formatBubbleTime(t);
      const imBubble = imageBubbleMaxForMessage(item);
      const isStickerBubble = messageUsesStickerImageLayout(item);
      const mediaCaption = mediaCaptionText(item);
      const hasMediaCaption = Boolean(mediaCaption);
      const isEmojiStickerBubble =
        (item.kind === 'text' || item.kind == null) &&
        isSingleEmojiStickerMessage(String(item.text ?? ''));
      const isStickerLike = isStickerBubble || isEmojiStickerBubble;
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
        isRichMediaKind || isStickerLike ? ('hidden' as const) : ('visible' as const);
      const bubbleSkin = [
        ...(isOutgoing ? bubbleSkinOutgoingArr : bubbleSkinIncomingArr),
        styles.bubbleFlat,
        CHAT_BUBBLE_WEB_FLAT,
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
      const senderBadgeLabel =
        'senderBadgeLabel' in item &&
        typeof (item as { senderBadgeLabel?: string }).senderBadgeLabel === 'string'
          ? String((item as { senderBadgeLabel?: string }).senderBadgeLabel).trim()
          : '';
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
      const officialAgentAvatarVariant = officialAgentAvatarVariantFromSenderId(item.senderId);
      const postSenderId = typeof item.senderId === 'string' ? item.senderId.trim() : '';
      const isOfficialBroadcastPost =
        isOfficialBroadcastChannel &&
        !isOutgoing &&
        postSenderId === CIRCLE_OFFICIAL_USER_ID &&
        item.kind !== 'deleted' &&
        !isThreadChildMessage(item);
      const showOfficialCommentStrip =
        isOfficialBroadcastPost && Boolean(onOpenMessageThread);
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
      const translationLanguageLabel = translations[item.id]?.lang;
      const incomingBubbleMax = isStickerLike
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
        hasMediaCaption
          ? undefined
          : item.kind === 'image'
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
        !isStickerBubble &&
        !hasMediaCaption;
      /** Standalone photo: no inner bubble padding so the image fills the bubble (like video). */
      const imageFlushLayout =
        (item.kind === 'image' || item.kind === 'image_pending') &&
        !quoted &&
        !isStickerBubble &&
        !hasMediaCaption;
      const mediaFlushLayout = videoFlushLayout || imageFlushLayout;
      const videoMediaMaxW = videoFlushLayout
        ? Math.max(96, incomingBubbleMax)
        : bubbleMediaMaxW;
      const videoMediaMaxH = videoFlushLayout ? bubbleVideoFlushMaxH : bubbleMediaMaxH;
      const imageBubbleMaxW = imageFlushLayout ? Math.max(96, incomingBubbleMax) : imBubble.w;
      const imageBubbleMaxH = imageFlushLayout ? bubbleVideoFlushMaxH : imBubble.h;
      const isPlainTextBody = item.kind === 'text' || item.kind == null;
      const messageReactionEntries = messageReactions[item.id];
      const hasMessageReactions = Boolean(messageReactionEntries?.length);
      const popoverActive = menuItem?.id === item.id && !popoverDismissing;
      const showDeleteForMeRecover =
        pendingDeleteForMeUntil[item.id] != null && !hiddenMessageIds.has(item.id);
      /** Footer row handles time / views / ticks / reactions (Telegram-style). */
      const showInlineTextMeta = false;
      const showBubbleFooter =
        item.kind !== 'deleted' &&
        !isVoiceKind &&
        item.kind !== 'voice_pending' &&
        (isPlainTextBody || isEmojiStickerBubble || item.kind === 'poll' || hasMediaCaption);
      const mediaCaptionBlock = hasMediaCaption ? (
        <MediaMessageCaption
          text={mediaCaption!}
          isOutgoing={isOutgoing}
          textColor={isOutgoing ? bubbleTokens.textOutgoing : bubbleTokens.textIncoming}
          onMentionPress={openProfileFromMention}
          highlightQuery={messageSearchActiveHighlight}
        />
      ) : null;
      const receiptStatus = isOutgoing
        ? outgoingReceiptStatus(item, userId, chatMode, dmPeerLastReadAt)
        : null;
      const showReceiptTicks = chatMode === 'dm' && isOutgoing;
      const bubbleReceiptStatus = showReceiptTicks ? receiptStatus : null;
      const showBubbleFooterMeta = false;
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
      const nextItem = index < messages.length - 1 ? messages[index + 1] : null;
      const sameSenderAsPrev =
        !!prevItem &&
        isOutgoingChatMessage(prevItem, userId) === isOutgoing &&
        messagesInSameBubbleGroup(prevItem, item, true);
      const sameSenderAsNext =
        !!nextItem &&
        isOutgoingChatMessage(nextItem, userId) === isOutgoing &&
        messagesInSameBubbleGroup(item, nextItem, true);
      const bubbleGroupPos = resolveBubbleGroupPosition(sameSenderAsPrev, sameSenderAsNext);
      const bubbleShowTail = telegramBubbleShowsTail(bubbleGroupPos) && !isStickerLike;
      const bubbleCornerStyle = telegramBubbleCornerRadii(
        isOutgoing ? 'outgoing' : 'incoming',
        bubbleGroupPos,
        bubbleShowTail
      );
      const showIncomingRowAvatar = !isOutgoing && bubbleShowTail;
      const reserveIncomingAvatarSlot =
        !isOutgoing &&
        (showIncomingRowAvatar || sameSenderAsPrev || sameSenderAsNext);
      const incomingRowAvatar = reserveIncomingAvatarSlot ? (
        showIncomingRowAvatar ? (
          <Pressable
            onPress={() => {
              if (incomingProfileUserId) onOpenUserProfile?.(incomingProfileUserId);
            }}
            disabled={!incomingProfileUserId}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="View profile"
            style={styles.incomingRowAvatarHit}
          >
            {officialAgentAvatarVariant ? (
              <CircleOfficialAgentAvatar
                variant={officialAgentAvatarVariant}
                size={32}
                borderColor={listAvatarBorder}
              />
            ) : isAiAssistantChat && aiMiniCircleKind ? (
              <MiniCircleRowAvatar
                kind={aiMiniCircleKind}
                size={32}
                borderColor={listAvatarBorder}
              />
            ) : senderAvatarUrl ? (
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
        ) : (
          <View style={styles.rowAvatarSpacer} />
        )
      ) : null;
      const spacingTop = prevItem ? (sameSenderAsPrev ? CHAT_MSG_GAP_SAME_SENDER : CHAT_MSG_GAP_NEW_BLOCK) : 0;
      const textReactionMetaViewCount =
        (chatMode === 'circle' || chatMode === 'group') && isOutgoing
          ? resolveViewCount(item, { isOutgoing: true })
          : undefined;
      const showTextReactionMetaViews =
        textReactionMetaViewCount != null &&
        ((chatMode === 'circle' || chatMode === 'group') && isOutgoing);
      const bubbleFooterTime = isEmojiStickerBubble ? formatStickerCaptionTime(t) : time;
      const messageIsSaved = savedMessageIds.has(item.id);
      const messageBubbleFooter = showBubbleFooter ? (
        <MessageBubbleFooterBar
          time={bubbleFooterTime}
          isOutgoing={isOutgoing}
          darkMode={darkMode}
          metaIncomingColor={bubbleTokens.metaIncoming}
          metaOutgoingColor={bubbleTokens.metaOutgoing}
          edited={isEdited}
          viewCount={textReactionMetaViewCount}
          showViews={showTextReactionMetaViews}
          receiptStatus={bubbleReceiptStatus}
          showReceiptTicks={showReceiptTicks}
          isSaved={messageIsSaved}
          adminBadgeLabel={chatMode === 'circle' && senderBadgeLabel ? senderBadgeLabel : undefined}
          reactionEntries={messageReactionEntries}
          forceAnimatedReactions={popoverActive}
          onReact={(emoji) => applyChatReaction(item.id, emoji)}
          onOpenReactionDetails={() => setReactionDetailForMessageId(item.id)}
        />
      ) : null;
      const isOutgoingPending =
        isOutgoing &&
        (pendingSendAnimIds.has(item.id) ||
          isPendingChatMessage(item) ||
          (item as { status?: string }).status === 'sending');
      const messageEntering = ANDROID_REANIM_LAYOUT || Platform.OS === 'web'
        ? undefined
        : isOutgoingPending
          ? chatOutgoingBubbleEntering
          : !isOutgoing
            ? chatIncomingBubbleEntering
            : undefined;
      const messageExiting = ANDROID_REANIM_LAYOUT || Platform.OS === 'web' ? undefined : FadeOutUp.duration(140);
      const messageLayout = ANDROID_REANIM_LAYOUT || Platform.OS === 'web'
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
        const agentTripleTranslate = messagePlainTextForTranslate(item)
          ? () => triggerInlineTranslation(item)
          : undefined;
        const parsedPlain =
          typeof chartPayload.plainText === 'string' ? chartPayload.plainText.trim() : '';
        const agentVisibleBody =
          parsedPlain.length > 0
            ? String(chartPayload.plainText ?? '')
            : typeof item.text === 'string'
              ? item.text
              : '';
        const agentPostViewCount = isAiAssistantChat
          ? undefined
          : resolveViewCount(item, { isOutgoing: false });
        const agentNameColor = chatAuthorColorForMessage(item, userId, darkMode);
        const agentHasCommentStrip = !isAiAssistantChat && Boolean(onOpenMessageThread);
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
              ) : !agentHasCommentStrip ? (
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
              <View style={styles.incomingBubbleWrap}>
                <Text
                  style={[
                    styles.senderNameTop,
                    { color: agentNameColor },
                    styles.senderNameTopIndented,
                  ]}
                  numberOfLines={1}
                >
                  {agentTitle}
                </Text>
                <View style={styles.incomingBubbleAvatarRow}>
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
                <View style={styles.incomingBubbleMain}>
                <Pressable
                  {...(Platform.OS === 'web' ? { dataSet: { bubbleOuter: 'true' } } : {})}
                  style={({ pressed }) => [
                    styles.bubbleOuter,
                    styles.bubbleOuterShrink,
                    { maxWidth: incomingBubbleMax },
                    hasMessageReactions && styles.bubbleOuterWithReaction,
                    pressed && styles.bubbleOuterPressed,
                  ]}
                  delayLongPress={Platform.OS === 'web' ? undefined : 220}
                  onLongPress={
                    Platform.OS === 'web' ? undefined : () => onMessageLongPress(item, 'incoming')
                  }
                  {...webContextMenuProps}
                >
                  <MessagePopoverTargetGlow
                    active={popoverActive}
                    darkMode={darkMode}
                    outgoing={false}
                  >
                  <SwipeableMessageBubble
                    onQuickReply={() => applyQuickReply(item)}
                    isOutgoing={false}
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
                  </MessagePopoverTargetGlow>
                </Pressable>
                </View>
                </View>
              </View>
            </View>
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
            isOutgoingPending && styles.outgoingPendingSendAnim,
            popoverActive && styles.messageRowPopoverLift,
            spacingTop ? { marginTop: spacingTop } : null,
          ]}
        >
          <View style={[styles.bubbleRow, isOutgoing && styles.bubbleRowOutgoing]}>
            {!isOutgoing ? (
              <View style={styles.incomingMessageRow}>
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
                    <View
                      style={[
                        styles.senderNameRow,
                        reserveIncomingAvatarSlot && styles.senderNameTopIndented,
                      ]}
                    >
                      {senderBadgeLabel ? (
                        <Text style={[styles.senderAdminBadge, { color: shellTheme.accent }]} numberOfLines={1}>
                          {senderBadgeLabel}
                        </Text>
                      ) : null}
                      <Text style={styles.senderNameTop} numberOfLines={1}>
                        {senderName}
                      </Text>
                    </View>
                  </Pressable>
                  {senderName === 'Support' && supportAdminDisplayName ? (
                    <Text
                      style={[
                        styles.supportAdminTag,
                        reserveIncomingAvatarSlot && styles.senderNameTopIndented,
                      ]}
                      numberOfLines={1}
                    >
                      {`Admin: ${supportAdminDisplayName}`}
                    </Text>
                  ) : null}
                  <View style={styles.incomingBubbleAvatarRow}>
                    {incomingRowAvatar}
                  <View style={styles.incomingBubbleMain}>
                  <MessageBubbleHoverChrome
                    side="incoming"
                    darkMode={darkMode}
                    showReact={messageSupportsLocalReaction(item) && !!userId}
                    onReactPress={() => onMessageActivate(item, 'incoming')}
                    onGestureStart={dismissReactionBarOnBubbleGesture}
                  >
                  <Pressable
                    {...(Platform.OS === 'web' ? { dataSet: { bubbleOuter: 'true' } } : {})}
                    style={({ pressed }) => [
                      styles.bubbleOuter,
                      styles.bubbleOuterShrink,
                      {
                        maxWidth: incomingBubbleMax,
                      },
                      hasMessageReactions && styles.bubbleOuterWithReaction,
                      pressed && styles.bubbleOuterPressed,
                    ]}
                    delayLongPress={Platform.OS === 'web' ? undefined : 220}
                    disabled={showDeleteForMeRecover}
                    onPress={
                      showDeleteForMeRecover
                        ? undefined
                        : () => onMessageActivate(item, 'incoming')
                    }
                    onLongPress={
                      showDeleteForMeRecover || Platform.OS === 'web'
                        ? undefined
                        : () => onMessageLongPress(item, 'incoming')
                    }
                    {...webContextMenuProps}
                  >
                    <MessagePopoverTargetGlow
                      active={popoverActive}
                      darkMode={darkMode}
                      outgoing={false}
                    >
                    <SwipeableMessageBubble
                      onQuickReply={() => applyQuickReply(item)}
                      isOutgoing={false}
                      doubleTapEnabled={
                        Platform.OS === 'web'
                          ? item.kind !== 'deleted' && !isStickerBubble && !isEmojiStickerBubble
                          : !isRichMediaKind && !isEmojiStickerBubble
                      }
                      /** Pan + inner play/seek fight on native; bubble can look like it vanishes under clip. */
                      swipeEnabled={
                        !showDeleteForMeRecover && !isVoiceKind && !isEmojiStickerBubble
                      }
                      disabled={item.kind === 'deleted' || showDeleteForMeRecover}
                      onTripleTapTranslate={
                        messagePlainTextForTranslate(item)
                          ? () => triggerInlineTranslation(item)
                          : undefined
                      }
                    >
                      <ChatBubbleWithTail
                        ref={setBubbleMeasureRef(item.id)}
                        side="incoming"
                        backgroundColor={bubbleTokens.incomingBg}
                        borderColor={bubbleTokens.incomingBorder}
                        darkMode={darkMode}
                        maxWidth={incomingBubbleMax}
                        cornerRadii={bubbleCornerStyle}
                        showTail={bubbleShowTail}
                        flush={mediaFlushLayout && !isStickerLike}
                        sticker={isStickerLike}
                        style={[
                          styles.bubbleFlat,
                          CHAT_BUBBLE_WEB_FLAT,
                          isVoiceKind && styles.bubbleVoiceTight,
                          { overflow: bubbleOverflow },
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
                          {showDeleteForMeRecover ? (
                            <DeleteForMeRecoverBubble
                              {...deleteForMeRecoverBubblePropsFor(item, isOutgoing)}
                            />
                          ) : item.kind === 'deleted' ? (
                            <DeletedMessageBubbleContent
                              item={item}
                              isOutgoing={isOutgoing}
                              tombstoneText={deletedMessageTombstoneText(item, lang)}
                              tombstoneTextStyle={deletedTombstoneTextStyles(item, isOutgoing, styles)}
                              highlightQuery={messageSearchActiveHighlight}
                              matchStyle={chatMessageSearchHighlightStyle}
                              recall={
                                isOutgoing &&
                                item.canRecall &&
                                typeof item.recallableUntil === 'number'
                                  ? recallBubblePropsFor(item, isOutgoing)
                                  : null
                              }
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
                              {mediaCaptionBlock}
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
                                timeOverlay={showTimeOnMedia && !hasMediaCaption ? time : undefined}
                                timeOverlayVariant={timeOverlayVariant}
                                sendingOverlay={item.uploadStatus === 'uploading'}
                              />
                              {mediaCaptionBlock}
                              {item.uploadStatus === 'failed' ? (
                                <Text style={styles.imageFail}>Could not send video — tap the media button to try again.</Text>
                              ) : null}
                            </View>
                          ) : item.kind === 'video' ? (
                            <>
                              <VideoBubble
                                messageId={item.id}
                                uri={item.mediaUrl}
                                width={item.width}
                                height={item.height}
                                maxWidth={videoMediaMaxW}
                                maxHeight={videoMediaMaxH}
                                timeOverlay={showTimeOnMedia && !hasMediaCaption ? time : undefined}
                                timeOverlayVariant={timeOverlayVariant}
                                voiceTranscript={item.voiceTranscript}
                                voiceTranscriptMeta={item.voiceTranscriptMeta}
                                transcriptionUserId={userId}
                                transcriptionChatId={chatId}
                                preferredLang={preferredLangCode}
                                outgoing={isOutgoing}
                              />
                              {mediaCaptionBlock}
                            </>
                          ) : item.kind === 'image' ? (
                            <>
                              <ImageBubble
                                uri={
                                  Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2
                                    ? item.mediaUrls[0]
                                    : imageMessageBubbleUri(item)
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
                              {mediaCaptionBlock}
                            </>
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
                          ) : isEmojiStickerBubble ? (
                            <EmojiStickerBubble
                              emoji={String(item.text ?? '').trim()}
                              time={formatStickerCaptionTime(t)}
                              isOutgoing={false}
                              receiptStatus={null}
                              darkMode={darkMode}
                              showMeta={false}
                            />
                          ) : (
                            <TextBubble
                              text={item.text}
                              time={time}
                              isOutgoing={false}
                              edited={isEdited}
                              showInlineMeta={showInlineTextMeta}
                              translatedText={translatedText || undefined}
                              translationLanguageLabel={translationLanguageLabel}
                              textStyle={[
                                ...bubbleTextCombined,
                                { color: bubbleTokens.textIncoming },
                              ]}
                              metaIncomingColor={bubbleTokens.metaIncoming}
                              metaOutgoingColor={bubbleTokens.metaOutgoing}
                              onMentionPress={openProfileFromMention}
                              highlightQuery={messageSearchActiveHighlight}
                            />
                          )}
                          {messageBubbleFooter}
                      </ChatBubbleWithTail>
                    </SwipeableMessageBubble>
                    </MessagePopoverTargetGlow>
                  </Pressable>
                  </MessageBubbleHoverChrome>
                  {showOfficialCommentStrip ? (
                    <AgentMessageCommentsBar
                      count={threadReplyCount(threadCounts, item.id)}
                      commenters={threadCommentersForParent(messages, item.id, 3)}
                      tone="eddie"
                      darkMode={darkMode}
                      bubbleBackgroundColor={bubbleTokens.incomingBg}
                      bubbleCornerRadius={chatBubbleRadius}
                      onPress={() => openMessageThread(item)}
                    />
                  ) : null}
                  </View>
                  </View>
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
                <View style={styles.senderNameRow}>
                  {senderBadgeLabel ? (
                    <Text style={[styles.senderAdminBadge, { color: shellTheme.accent }]} numberOfLines={1}>
                      {senderBadgeLabel}
                    </Text>
                  ) : null}
                  <Text style={[styles.senderNameTop, styles.outgoingYouLabel]} numberOfLines={1}>
                    You
                  </Text>
                </View>
              ) : null}
              <MessageBubbleHoverChrome
                side="outgoing"
                darkMode={darkMode}
                showReact={messageSupportsLocalReaction(item) && !!userId}
                onReactPress={() => onMessageActivate(item, 'outgoing')}
                onGestureStart={dismissReactionBarOnBubbleGesture}
              >
              <Pressable
                {...(Platform.OS === 'web' ? { dataSet: { bubbleOuter: 'true' } } : {})}
                style={({ pressed }) => [
                  styles.bubbleOuter,
                  isOutgoing && styles.bubbleOuterOutgoing,
                  showUserGhostRevealEye && styles.bubbleOuterOutgoingFlex,
                  styles.bubbleOuterShrink,
                  { maxWidth: bubbleLayoutMax },
                  hasMessageReactions && styles.bubbleOuterWithReaction,
                  pressed && styles.bubbleOuterPressed,
                ]}
                delayLongPress={Platform.OS === 'web' ? undefined : 220}
                disabled={showDeleteForMeRecover}
                onPress={
                  showDeleteForMeRecover ? undefined : () => onMessageActivate(item, 'outgoing')
                }
                onLongPress={
                  showDeleteForMeRecover || Platform.OS === 'web'
                    ? undefined
                    : () => onMessageLongPress(item, 'outgoing')
                }
                {...webContextMenuProps}
              >
            <MessagePopoverTargetGlow
              active={popoverActive}
              darkMode={darkMode}
              outgoing
            >
            <SwipeableMessageBubble
              onQuickReply={() => applyQuickReply(item)}
              isOutgoing
              doubleTapEnabled={
                Platform.OS === 'web'
                  ? item.kind !== 'deleted' && !isStickerBubble && !isEmojiStickerBubble
                  : !isRichMediaKind && !isEmojiStickerBubble
              }
              /** Pan + inner play/seek fight on native; bubble can look like it vanishes under clip. */
              swipeEnabled={
                !showDeleteForMeRecover && !isVoiceKind && !isEmojiStickerBubble
              }
              disabled={item.kind === 'deleted' || showDeleteForMeRecover}
              onTripleTapTranslate={
                messagePlainTextForTranslate(item)
                  ? () => triggerInlineTranslation(item)
                  : undefined
              }
            >
              <ChatBubbleWithTail
                ref={setBubbleMeasureRef(item.id)}
                side="outgoing"
                backgroundColor={bubbleTokens.outgoingBg}
                borderColor={bubbleTokens.outgoingBorder}
                darkMode={darkMode}
                maxWidth={bubbleLayoutMax}
                cornerRadii={bubbleCornerStyle}
                showTail={bubbleShowTail}
                flush={mediaFlushLayout && !isStickerLike}
                sticker={isStickerLike}
                style={[
                  styles.bubbleFlat,
                  CHAT_BUBBLE_WEB_FLAT,
                  isVoiceKind && styles.bubbleVoiceTight,
                  { overflow: bubbleOverflow },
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
              {showDeleteForMeRecover ? (
                <DeleteForMeRecoverBubble
                  {...deleteForMeRecoverBubblePropsFor(item, isOutgoing)}
                />
              ) : item.kind === 'deleted' ? (
                <DeletedMessageBubbleContent
                  item={item}
                  isOutgoing={isOutgoing}
                  tombstoneText={deletedMessageTombstoneText(item, lang)}
                  tombstoneTextStyle={deletedTombstoneTextStyles(item, isOutgoing, styles)}
                  highlightQuery={messageSearchActiveHighlight}
                  matchStyle={chatMessageSearchHighlightStyle}
                  recall={
                    isOutgoing && item.canRecall && typeof item.recallableUntil === 'number'
                      ? recallBubblePropsFor(item, isOutgoing)
                      : null
                  }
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
                  receiptStatus={bubbleReceiptStatus ?? undefined}
                  darkMode={darkMode}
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
                    receiptStatus={bubbleReceiptStatus ?? undefined}
                  darkMode={darkMode}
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
                    receiptStatus={bubbleReceiptStatus ?? undefined}
                  darkMode={darkMode}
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
                  {mediaCaptionBlock}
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
                    timeOverlay={showTimeOnMedia && !hasMediaCaption ? time : undefined}
                    timeOverlayVariant={timeOverlayVariant}
                    receiptStatus={bubbleReceiptStatus ?? undefined}
                  darkMode={darkMode}
                    sendingOverlay={item.uploadStatus === 'uploading'}
                  />
                  {mediaCaptionBlock}
                  {item.uploadStatus === 'failed' ? (
                    <Text style={styles.imageFail}>Could not send video — tap the media button to try again.</Text>
                  ) : null}
                </View>
              ) : item.kind === 'video' ? (
                <>
                  <VideoBubble
                    messageId={item.id}
                    uri={item.mediaUrl}
                    width={item.width}
                    height={item.height}
                    maxWidth={videoMediaMaxW}
                    maxHeight={videoMediaMaxH}
                    timeOverlay={showTimeOnMedia && !hasMediaCaption ? time : undefined}
                    timeOverlayVariant={timeOverlayVariant}
                    receiptStatus={bubbleReceiptStatus ?? undefined}
                    darkMode={darkMode}
                    voiceTranscript={item.voiceTranscript}
                    voiceTranscriptMeta={item.voiceTranscriptMeta}
                    transcriptionUserId={userId}
                    transcriptionChatId={chatId}
                    preferredLang={preferredLangCode}
                    outgoing={isOutgoing}
                  />
                  {mediaCaptionBlock}
                </>
              ) : item.kind === 'location' ? (
                <LocationMessageBubble
                  location={{
                    latitude: item.latitude,
                    longitude: item.longitude,
                    label: item.label,
                  }}
                  darkMode={darkMode}
                />
              ) : item.kind === 'document' ? (
                <DocumentMessageBubble
                  doc={{
                    mediaUrl: item.mediaUrl,
                    fileName: item.fileName,
                    mimeType: item.mimeType,
                    sizeBytes: item.sizeBytes,
                  }}
                  darkMode={darkMode}
                />
              ) : item.kind === 'image' ? (
                <>
                  <ImageBubble
                    uri={
                      Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2
                        ? item.mediaUrls[0]
                        : imageMessageBubbleUri(item)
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
                    receiptStatus={bubbleReceiptStatus ?? undefined}
                    darkMode={darkMode}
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
                  {mediaCaptionBlock}
                </>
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
              ) : isEmojiStickerBubble ? (
                <EmojiStickerBubble
                  emoji={String(item.text ?? '').trim()}
                  time={formatStickerCaptionTime(t)}
                  isOutgoing={isOutgoing}
                  receiptStatus={bubbleReceiptStatus}
                  darkMode={darkMode}
                  showMeta={false}
                />
              ) : (
                <>
                  <TextBubble
                    text={item.text}
                    time={time}
                    isOutgoing={isOutgoing}
                    edited={isEdited}
                    showInlineMeta={showInlineTextMeta}
                    translatedText={translatedText || undefined}
                    translationLanguageLabel={translationLanguageLabel}
                    viewCount={
                      (chatMode === 'circle' || chatMode === 'group') && isOutgoing
                        ? textReactionMetaViewCount
                        : undefined
                    }
                    receiptStatus={bubbleReceiptStatus ?? undefined}
                    darkMode={darkMode}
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
                </>
              )}
              {messageBubbleFooter}
              </ChatBubbleWithTail>
            </SwipeableMessageBubble>
            </MessagePopoverTargetGlow>
              </Pressable>
              </MessageBubbleHoverChrome>
              </View>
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
      messageReactions,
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
      onMessageActivate,
      setBubbleMeasureRef,
      messageSupportsLocalReaction,
      autoTranslateEnabled,
      powerSavingEnabled,
      triggerInlineTranslation,
      listAvatarBorder,
      onOpenUserProfile,
      openProfileFromMention,
      chatMode,
      routeTarget,
      dmPeerLastReadAt,
      messageSearchActiveHighlight,
      messages,
      timelineMessages,
      pendingSendAnimIds,
      hiddenMessageIds,
      pendingDeleteForMeUntil,
      deleteForMeRecoverBubblePropsFor,
      recallBubblePropsFor,
      onRecallDeletedMessage,
      threadCounts,
      roomMemberCount,
      onOpenMessageThread,
      openMessageThread,
      isOfficialBroadcastChannel,
      menuItem?.id,
      popoverDismissing,
      savedMessageIds,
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
        LIST_TAIL_PADDING + footerTypingReserve + (peerIsTyping ? PEER_TYPING_LIST_PAD : 0),
    }),
    [peerIsTyping, footerTypingReserve]
  );

  const attachOrAccessoryOpen = accessoryOpen;

  const askEddieCoach = useCallback(
    async (query: string, opts?: { mode?: 'private' | 'global'; priorTurns?: { role: 'user' | 'assistant'; text: string }[] }) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) {
        throw new Error('Chat is not ready yet.');
      }
      const { text } = await postEddieCoach(uid, cid, query, opts);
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
          {onGoHome ? (
            <Pressable
              style={({ pressed }) => [styles.sessionErrBtn, pressed && { opacity: 0.88 }]}
              onPress={() => onGoHome()}
            >
              <Text style={styles.sessionErrBtnText}>{isZh ? '返回主页' : 'Go home'}</Text>
            </Pressable>
          ) : null}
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
          setTranslatePrefsPickerOpen(true);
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
    <SafeAreaView
      style={[styles.safe, darkMode ? styles.safeDark : { backgroundColor: shellTheme.surface }]}
      edges={['top']}
    >
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <ScreenProfiler id="Chat">
      <View style={styles.flex}>
        <View
          style={[
            styles.header,
            { backgroundColor: shellTheme.surface },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              {!embeddedInDesktopSplit && onGoHome ? (
                <Pressable
                  style={({ pressed }) => [styles.headerLeadingBtn, pressed && { opacity: 0.65 }]}
                  onPress={() => {
                    onGoHome();
                  }}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Leave chat"
                >
                  <ChevronLeft size={26} color={darkMode ? '#cbd5e1' : '#546274'} strokeWidth={2.2} />
                </Pressable>
              ) : null}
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
                  {isAiAssistantChat ? (
                    headerAvatarNode
                  ) : (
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
                  )}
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
                      {connected ? (isAiAssistantChat ? 'Circle AI' : 'online') : connectError || ' '}
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>
            <View style={styles.headerActions}>
              {(chatMode === 'dm' || chatMode === 'circle' || chatMode === 'group') && chatId && userId ? (
                <>
                  <Pressable
                    style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.65 }]}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={chatMode === 'dm' ? 'Voice call' : 'Start or join voice room'}
                    onPress={() => startDmCallFromHeader('audio')}
                  >
                    <Phone size={20} color={darkMode ? '#cbd5e1' : '#7a8697'} strokeWidth={2.2} />
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.65 }]}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={chatMode === 'dm' ? 'Video call' : 'Start or join video room'}
                    onPress={() => startDmCallFromHeader('video')}
                  >
                    <Video size={20} color={darkMode ? '#cbd5e1' : '#7a8697'} strokeWidth={2.2} />
                  </Pressable>
                </>
              ) : null}
              {!nativeCompactHeader ? (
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
                    ? 'Chat translation on. Tap to turn off. Long-press or right-click to choose language.'
                    : 'Chat translation off. Tap to turn on. Long-press or right-click to choose language.'
                }
                onPress={toggleChatTranslation}
                onLongPress={openTranslationLanguageFromHeader}
                delayLongPress={380}
                {...(Platform.OS === 'web'
                  ? {
                      onContextMenu: (e: { preventDefault?: () => void }) => {
                        e.preventDefault?.();
                        openTranslationLanguageFromHeader();
                      },
                    }
                  : {})}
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
              {nativeCompactHeader && chatMode === 'dm' ? (
                <Pressable
                  style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.65 }]}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Chat options"
                  onPress={() => setSettingsVisible(true)}
                >
                  <Menu size={20} color={darkMode ? '#cbd5e1' : '#7a8697'} strokeWidth={2.2} />
                </Pressable>
              ) : null}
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
            <ChatMessageSearchBar
              darkMode={darkMode}
              inputRef={messageSearchInputRef}
              query={messageSearchQuery}
              onChangeQuery={setMessageSearchQuery}
              matchIndex={messageSearchMatchIndex}
              matchingCount={messageSearchMatchingIndices.length}
              hasNormalizedQuery={!!messageSearchNormalized}
              onPrevMatch={() => jumpMessageSearchMatch(-1)}
              onNextMatch={() => jumpMessageSearchMatch(1)}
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
              tileAssetModule={powerSavingEnabled ? undefined : darkMode ? CHAT_DOODLE_DARK_ASSET : undefined}
              doodleOpacity={powerSavingEnabled ? 0 : chatDoodleOpacity}
            />
            <View style={[styles.listShell, darkMode && styles.listShellDark]}>
              {offlineFromCache ? (
                <View
                  style={[
                    styles.offlineCacheBanner,
                    { backgroundColor: darkMode ? 'rgba(30,41,59,0.92)' : 'rgba(255,255,255,0.94)' },
                  ]}
                >
                  <Text style={[styles.offlineCacheBannerText, { color: shellTheme.textMuted }]}>
                    {t('chats.offlineBanner')}
                  </Text>
                </View>
              ) : null}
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

            <View
              ref={popoverHostRef}
              style={styles.popoverHost}
              pointerEvents={menuItem ? 'box-none' : 'none'}
              onLayout={(e) => {
                const { width, height } = e.nativeEvent.layout;
                setPopoverHostLayout((prev) =>
                  prev.width === width && prev.height === height ? prev : { width, height }
                );
                syncPopoverHostOrigin();
              }}
            >
              {menuItem ? (
                <MessageBubblePopover
                  visible={!popoverDismissing}
                  layoutWidth={popoverHostLayout.width}
                  layoutHeight={popoverHostLayout.height}
                  bottomInset={footerTypingReserve}
                  anchorX={contextMenu?.x ?? reactionBar?.x ?? 0}
                  anchorY={contextMenu?.y ?? reactionBar?.y ?? 0}
                  bubbleRect={messagePopoverAnchor?.rect ?? contextMenu?.bubbleRect}
                  bubbleSide={messagePopoverAnchor?.side ?? contextMenu?.side}
                  darkMode={darkMode}
                  menuItems={contextMenuItems}
                  actionsPanel={messagePopoverActionsPanel}
                  currentReaction={
                    userId ? userReactionOnMessage(messageReactions[menuItem.id], userId) : null
                  }
                  messageReactionEntries={messageReactions[menuItem.id]}
                  viewCount={
                    isAiAssistantChat
                      ? undefined
                      : resolveViewCount(menuItem, {
                          isOutgoing: isOutgoingChatMessage(menuItem, userId),
                        })
                  }
                  viewsLabel={
                    !isAiAssistantChat &&
                    (chatMode === 'circle' || chatMode === 'group') &&
                    isOutgoingChatMessage(menuItem, userId)
                      ? 'Who has seen this message'
                      : undefined
                  }
                  showViewsTab={
                    Boolean(
                      !isAiAssistantChat &&
                        (chatMode === 'circle' || chatMode === 'group') &&
                        isOutgoingChatMessage(menuItem, userId) &&
                        menuItem.kind !== 'deleted'
                    )
                  }
                  reactionsEnabled={Boolean(userId && messageSupportsLocalReaction(menuItem))}
                  showReactionsTab={(messageReactions[menuItem.id]?.length ?? 0) > 0}
                  onPickReaction={(emoji) => {
                    applyChatReaction(menuItem.id, emoji);
                  }}
                  onMoreReactions={() => {
                    setReactionPickerForMessageId(menuItem.id);
                    closeMessagePopover();
                  }}
                  onOpenReactionDetails={() => setReactionDetailForMessageId(menuItem.id)}
                  onOpenViews={() => {
                    readSummary.openForMessage(menuItem);
                  }}
                  onClose={closeMessagePopover}
                  onDismissed={handlePopoverDismissed}
                />
              ) : null}
            </View>

            {attachOrAccessoryOpen ? (
              <Animated.View
                entering={ANDROID_REANIM_LAYOUT ? undefined : FadeIn.duration(220)}
                exiting={ANDROID_REANIM_LAYOUT ? undefined : FadeOut.duration(160)}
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
              style={[
                styles.footerColumn,
                styles.footerColumnFloat,
                footerLiftStyle,
              ]}
              onLayout={(e: LayoutChangeEvent) => {
                setFooterColumnHeight(e.nativeEvent.layout.height);
              }}
            >
              {isOfficialBroadcastRecipient ? null : (
                <>
              {pendingComposerClips.length > 0 ? (
                <ComposerMediaAttachStrip
                  items={pendingComposerClips}
                  darkMode={darkMode}
                  borderColor={shellTheme.inputBorder}
                  addTileBg={shellTheme.inputBg}
                  iconColor={shellTheme.textMuted}
                  maxItems={MAX_COMPOSER_MEDIA}
                  onRemove={removeComposerClip}
                  onPressItem={openComposerClipEditor}
                  onAddMore={() => {
                    if (!connected || !chatContextReady) return;
                    openSubKeyboard('media');
                  }}
                />
              ) : null}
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
                  mediaReadyToSend={pendingComposerClips.length > 0}
                  inputPlaceholder={
                    pendingComposerClips.length > 0
                      ? 'Add a caption…'
                      : isAiAssistantChat
                        ? 'Message'
                        : Platform.OS === 'web'
                          ? undefined
                          : 'Message'
                  }
                  replyTarget={replyTarget}
                  onClearReply={clearReplyTarget}
                  accessoryOpen={accessoryOpen}
                  {...(isAiAssistantChat
                    ? {}
                    : {
                        onOpenSubKeyboard: () => {
                          closeMessagePopover();
                          openSubKeyboard('emoji');
                        },
                        onOpenSmileyPanel: () => {
                          closeMessagePopover();
                          openSmileyPanel();
                        },
                        onOpenMediaPicker: () => {
                          closeMessagePopover();
                          if (!connected || !chatContextReady) return;
                          openSubKeyboard('media');
                        },
                        onVoicePressIn: voice.onMicPressIn,
                        onVoicePressOut: voice.onMicPressOut,
                        isRecordingVoice: voice.phase === 'recording' || voice.phase === 'paused',
                        voiceInline: voice,
                      })}
                  onCollapseAccessory={collapseComposerAccessory}
                  onInputFocus={handleComposerInputFocus}
                  onOpenVoiceRooms={onOpenVoiceRooms}
                />
              </View>
              {showAccessoryPanel && !isAiAssistantChat ? (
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
                      onPickImage={(uri, w, h) => {
                        stageComposerClip({
                          type: 'camera',
                          id: `camera-${Crypto.randomUUID()}`,
                          uri,
                          width: w,
                          height: h,
                        });
                      }}
                      onPickVideo={(picked) => {
                        stageComposerClip({
                          type: 'picked_video',
                          id: `video-${Crypto.randomUUID()}`,
                          picked,
                        });
                      }}
                      onSendMediaBatch={onSendMediaBatch}
                      onAfterMediaPick={onAccessoryCloseOnly}
                      onPickLocation={() => void sendChatLocation()}
                      onPickDocument={() => void sendChatDocument()}
                      onSendFaceSticker={(id) => {
                        void sendChatFaceSticker(id);
                      }}
                      onEddieCoachAsk={chatContextReady ? askEddieCoach : undefined}
                      userId={userId}
                      chatId={chatId}
                      onExpandRivenn={() => setRivennExpanded(true)}
                      customStickerPacks={customStickerPacks}
                      onOpenStickerWorkshop={() => {
                        setStickerWorkshopBootstrap(null);
                        setStickerWorkshopOpen(true);
                        setComposerAccessory(null);
                      }}
                      onBootstrapStickerWorkshop={(uri, kind) => {
                        setStickerWorkshopBootstrap({ uri, kind });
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
                      onSendEmojiSticker={(emoji) => sendEmojiMessage(emoji)}
                    />
                  </View>
                </KeyboardAccessorySlot>
              ) : null}
                </>
              )}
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

      <ComposerVideoEditorModal
        visible={composerVideoEdit != null}
        picked={composerVideoEdit?.picked ?? null}
        darkMode={darkMode}
        onClose={() => setComposerVideoEdit(null)}
        onSave={applyComposerVideoEdit}
      />
      <ImageCanvasEditor
        visible={composerMediaEdit != null}
        imageUrl={composerMediaEdit?.uri ?? null}
        features="studio"
        onClose={() => setComposerMediaEdit(null)}
        onSave={applyComposerClipEdits}
      />
      <StickerWorkshopModal
        visible={stickerWorkshopOpen}
        onClose={() => {
          setStickerWorkshopOpen(false);
          setStickerWorkshopBootstrap(null);
        }}
        darkMode={darkMode}
        bootstrap={stickerWorkshopBootstrap}
        onPacksChanged={() => void refreshCustomStickerPacks()}
      />
      <RivennCoachExpanded
        visible={rivennExpanded}
        darkMode={darkMode}
        connected={connected && chatContextReady}
        userId={userId}
        chatId={chatId}
        onAsk={chatContextReady ? askEddieCoach : undefined}
        onInsert={appendDraftChar}
        onClose={() => setRivennExpanded(false)}
      />
      <ReadSummarySheet
        visible={readSummary.visible}
        sheet={readSummary.sheet}
        darkMode={darkMode}
        onClose={readSummary.close}
      />
      <MessageReactionsDetailModal
        visible={reactionDetailForMessageId != null}
        darkMode={darkMode}
        entries={
          reactionDetailForMessageId ? messageReactions[reactionDetailForMessageId] : undefined
        }
        onClose={() => setReactionDetailForMessageId(null)}
      />
      <MessageReactionPickerModal
        visible={reactionPickerForMessageId != null}
        darkMode={darkMode}
        onClose={() => setReactionPickerForMessageId(null)}
        onPick={(emoji) => {
          if (reactionPickerForMessageId) {
            applyChatReaction(reactionPickerForMessageId, emoji);
          }
        }}
      />
      <TranslationLanguagePicker
        visible={translatePrefsPickerOpen || translateMessagePickerTarget != null}
        onClose={() => {
          setTranslatePrefsPickerOpen(false);
          setTranslateMessagePickerTarget(null);
        }}
        onSelect={(code, label) => {
          const row = translateMessagePickerTarget;
          if (row) {
            void translateMessageIntoPreferredLang(row, {
              force: true,
              langCode: code,
              langLabel: label,
            });
            setTranslateMessagePickerTarget(null);
            return;
          }
          setPreferredLangCode(code);
          void persistTranslationPrefs({
            targetLang: code,
            autoTranslateEnabled,
          });
          setTranslatePrefsPickerOpen(false);
        }}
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
        onPin={(id) => {
          const hit = messages.find((m) => m.id === id);
          if (hit) void togglePinMessage(hit, true);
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
      <SaveMessageFeedbackSheet
        visible={saveFeedback != null}
        variant={saveFeedback?.variant ?? 'saved'}
        loading={saveFeedbackLoading}
        onDismiss={() => {
          if (saveFeedbackLoading) return;
          setSaveFeedback(null);
        }}
        onViewSaved={onSaveFeedbackViewSaved}
        onGetCircle={
          saveFeedback?.variant === 'needs_install' ? () => void onSaveFeedbackGetCircle() : undefined
        }
        onExploreMart={
          saveFeedback?.variant === 'needs_install' ? onSaveFeedbackExploreMart : undefined
        }
      />
    </SafeAreaView>
    </SecureChatGate>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  safeDark: {
    backgroundColor: CHAT_TILE_DARK_BASE_COLOR,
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
  popoverHost: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
  },
  /**
   * Dims the chat when emoji / Eddie panel is open; tap dismisses the panel.
   * Extends to the screen bottom so the docked footer sheet (zIndex 8) sits on
   * top of it with no visible seam above the composer.
   */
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
  /** Transparent floating composer — messages scroll underneath; no wallpaper slab. */
  footerColumnFloat: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  readOnlyBroadcastBar: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  readOnlyBroadcastText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  /**
   * When the accessory panel is open, the footer becomes one continuous docked
   * sheet: shared surface behind composer + panel, full-bleed sides, rounded
   * top edge. Surface color is set inline (dark-mode aware).
   */
  footerColumnDocked: {
    paddingTop: 6,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  /** Side insets for the input pill (the panel below stays full-bleed). */
  composerInset: {
    width: '100%',
    paddingHorizontal: Platform.OS === 'web' ? 8 : 6,
    paddingBottom: 0,
  },
  pendingMediaRow: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
  },
  pendingMediaCard: {
    alignSelf: 'flex-start',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  pendingMediaPreview: {
    width: 72,
    height: 72,
    borderRadius: 10,
  },
  pendingMediaRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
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
    marginBottom: 16,
  },
  sessionErrBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#229ed9',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sessionErrBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  listShell: {
    flex: 1,
    position: 'relative',
    backgroundColor: 'transparent',
    zIndex: 1,
  },
  listShellDark: {
    backgroundColor: 'transparent',
  },
  offlineCacheBanner: {
    marginHorizontal: 12,
    marginTop: 6,
    marginBottom: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  offlineCacheBannerText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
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
    borderBottomWidth: 0,
  },
  headerDark: {},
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
    borderColor: '#121212',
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
    backgroundColor: '#1a1a1a',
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
    marginLeft: 4,
    flexShrink: 0,
  },
  headerIconBtn: {
    padding: Platform.OS === 'web' ? 9 : 7,
    borderRadius: 20,
    marginHorizontal: 0,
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
    marginBottom: 0,
    backgroundColor: 'transparent',
    overflow: 'visible',
  },
  messageRowPopoverLift: {
    zIndex: 12,
    elevation: 12,
    transform: [{ scale: 1.05 }],
  },
  outgoingPendingSendAnim: {
    ...(Platform.OS === 'web'
      ? ({
          animationName: 'circle-chat-send-pop',
          animationDuration: '260ms',
          animationTimingFunction: 'cubic-bezier(0.18, 0.9, 0.2, 1)',
          animationFillMode: 'both',
        } as ViewStyle)
      : null),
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
    color: '#64748b',
    alignSelf: 'flex-end',
    marginRight: 2,
    marginBottom: 2,
  },
  bubbleBelowFoot: {
    marginTop: 3,
    gap: 2,
    maxWidth: '100%',
  },
  bubbleBelowFootIncoming: {
    alignSelf: 'flex-start',
  },
  bubbleBelowFootOutgoing: {
    alignSelf: 'flex-end',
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
  },
  incomingMessageRowEddie: {
    gap: 0,
  },
  incomingBubbleWrap: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
    alignSelf: 'flex-start',
  },
  incomingBubbleAvatarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: CHAT_INCOMING_AVATAR_GAP,
    maxWidth: '100%',
    flexShrink: 1,
  },
  incomingBubbleMain: {
    flexShrink: 1,
    minWidth: 0,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  incomingRowAvatarHit: {
    flexShrink: 0,
    zIndex: 2,
    marginRight: -2,
  },
  rowAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#cbd5e1',
    marginBottom: 1,
    overflow: 'hidden',
    zIndex: 2,
  },
  rowAvatarSpacer: {
    width: 32,
    height: 32,
    flexShrink: 0,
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
  senderNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 1,
    maxWidth: '100%',
  },
  senderAdminBadge: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginLeft: 4,
  },
  senderNameTopIndented: {
    marginLeft: 32 + CHAT_INCOMING_AVATAR_GAP + 4,
  },
  bubbleMetaHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 2,
    marginBottom: 4,
    maxWidth: '100%',
  },
  bubbleMetaHeaderIncoming: {
    alignSelf: 'flex-start',
    marginLeft: 4,
  },
  bubbleMetaHeaderOutgoing: {
    alignSelf: 'flex-end',
    marginRight: 2,
    justifyContent: 'flex-end',
  },
  bubbleMetaHeaderNamePress: {
    flexShrink: 1,
    maxWidth: '72%',
  },
  bubbleMetaHeaderName: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  bubbleMetaHeaderTime: {
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.02,
    opacity: 0.88,
    flexShrink: 0,
  },
  supportAdminTag: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 4,
    marginBottom: 3,
  },
  bubbleReactionShell: {
    position: 'relative',
  },
  reactionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    alignSelf: 'flex-end',
    marginTop: 6,
    minHeight: 15,
  },
  reactionMetaRowIncoming: {
    justifyContent: 'flex-start',
    alignSelf: 'flex-start',
  },
  reactionMetaText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
    opacity: 0.85,
  },
  reactionEditedMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  reactionEditedLabel: {
    fontStyle: 'italic',
    fontWeight: '500',
  },
  bubbleOuter: {
    marginBottom: 0,
    alignSelf: 'flex-start',
    flexShrink: 1,
    backgroundColor: 'transparent',
    overflow: 'visible',
    position: 'relative',
    ...CHAT_BUBBLE_WEB_FLAT,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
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
  bubbleOuterWithReaction: {
    marginBottom: 8,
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
  /** Web-only: RN-web must not paint halos; native depth comes from bubble skin. */
  bubbleFlat: Platform.OS === 'web'
    ? {
        elevation: 0,
        boxShadow: 'none',
        shadowOpacity: 0,
        shadowRadius: 0,
        shadowOffset: { width: 0, height: 0 },
        shadowColor: 'transparent',
      }
    : {},
  bubbleText: {
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 20,
    letterSpacing: 0.02,
    maxWidth: '100%',
  },
  hiddenMessageRow: {
    height: 0,
    overflow: 'hidden',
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
    gap: 5,
    marginTop: 2,
    marginBottom: 1,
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
    color: '#FFFFFF',
  },
  ghostDeletedBubbleBodyOutgoing: {
    color: '#FFFFFF',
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
    color: '#FFFFFF',
  },
  ghostDeletedTombstoneMetaOutgoing: {
    color: '#FFFFFF',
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
});
