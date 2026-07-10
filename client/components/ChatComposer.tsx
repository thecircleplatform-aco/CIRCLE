import {
  ImagePlus,
  Keyboard as KeyboardIcon,
  LayoutGrid,
  Lock,
  Maximize2,
  Mic,
  X,
  Paperclip,
  Pause,
  Play,
  Plus,
  Send,
  Smile,
  Square,
  Trash2,
} from 'lucide-react-native';
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Text,
  type PointerEvent,
  StyleSheet,
  TextInput,
  type ViewStyle,
  type TextStyle,
  type TextInputContentSizeChangeEventData,
  type TextInputKeyPressEventData,
  type TextInputSelectionChangeEventData,
  View,
} from 'react-native';

import { discoverUsersForDmApi, type DiscoverableDmUser } from '../lib/circleSpacesApi';
import { getActiveMention, mentionDisplayToken, type MentionRange } from '../lib/chatMentionUtils';
import { CHAT_TILE_BASE_COLOR } from '../assets/screen-backgrounds/loadTileInner';
import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';
import { getShellTheme } from '../lib/shellTheme';
import type { ReplyTarget } from '../lib/replyTypes';
import { avatarStyleForGender } from '../lib/userGender';
import type { VoiceRecorderControls } from '../hooks/useVoiceRecorder';
import { ReplyPreviewComposer } from './quickReply/ReplyPreviewComposer';
import { WaveformVisualizer } from './WaveformVisualizer';
import {
  COMPOSER_INLINE_EMOJI_PX,
  applyMaskedOverlayEdit,
  maskDraftForOverlayInput,
} from '../lib/emojiOnlyMessage';
import { hasInlineEmoji, hasInlineMarkdown } from '../lib/inlineMessageSegments';
import { ComposerDraftOverlay } from './chat/RichTextRenderer';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { chatKeyboardAvoidingBehavior } from '../lib/chatComposerLayout';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

/** Single-line composer height — kept compact for a denser, more “product” feel. */
const MIN_INPUT_H = 44;
/** ~5 lines in the dock before the expand affordance appears. */
const MAX_INLINE_INPUT_LINES = 5;
const EXPAND_INSET = 36;
const INPUT_PAD_V = 10;
const ICON = '#1a1a1a';
const BRAND_ACCENT = '#229ED9';

/** Floating composer capsule / action circles — lifts off chat wallpaper. */
const composerFloatShadow: ViewStyle =
  Platform.OS === 'web'
    ? ({ boxShadow: '0 6px 18px rgba(15, 23, 42, 0.18)' } as ViewStyle)
    : Platform.OS === 'ios'
      ? {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.18,
          shadowRadius: 12,
        }
      : { elevation: 8 };
const ICON_MUTED = '#8D959E';
const PLACEHOLDER = '#8696a0';
/** Cursor / selection tint — kept subtle so the bar feels less “messaging toy” blue. */
const COMPOSER_ACCENT_LIGHT = '#475569';
const COMPOSER_ACCENT_DARK = '#94a3b8';
const COMMAND_INSET = 44;

function formatVoiceTimer(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

/** Logical line count for composer auto-height (newline breaks only). */
function composerLineCount(text: string): number {
  if (!text) return 1;
  return text.split('\n').length;
}

const SLASH_COMMANDS = [
  {
    key: 'rivenn',
    command: '/Rivenn',
    title: 'Rivenn',
    description: 'Open the smiley panel → Rivenn for chat-aware coaching; /Rivenn for live circle metrics',
    tint: '#0369a1',
  },
  {
    key: 'ghost',
    command: '/ghost',
    title: 'Ghost Security',
    description: 'Security reports, poll creation, and moderation actions',
    tint: '#b91c1c',
  },
] as const;

function mentionTokenForMessage(u: DiscoverableDmUser): string {
  const sid = String(u.circleId || '').trim();
  const name = mentionDisplayToken(u.displayName);
  if (name.length > 0) return name;
  if (sid.length > 0) return sid;
  return String(u.peerUserId || '').slice(0, 12);
}

export type ChatComposerRef = {
  focusInput: () => void;
  blurInput: () => void;
};

export type ChatComposerProps = {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  connected: boolean;
  /** @deprecated No longer shown; kept for call-site compatibility */
  identityInitials?: string;
  darkMode?: boolean;
  replyTarget?: ReplyTarget | null;
  onClearReply?: () => void;
  /** Opens the Telegram-style sub-keyboard (tools, gallery, emoji, stickers). */
  onOpenSubKeyboard?: () => void;
  /** Opens the in-app emoji / GIF / sticker panel (Telegram-style). */
  onOpenSmileyPanel?: () => void;
  /** Opens photo/video picker (gallery + camera preview). */
  onOpenMediaPicker?: () => void;
  /** Shown when the accessory panel is open; returns user to the OS keyboard. */
  accessoryOpen?: boolean;
  onCollapseAccessory?: () => void;
  /**
   * When set with `onAttachSheetOpenChange`, the + menu renders in the chat footer (ChatScreen) like the
   * emoji keyboard strip instead of a full-screen `Modal`.
   */
  attachSheetOpen?: boolean;
  onAttachSheetOpenChange?: (open: boolean) => void;
  /** Fires when the text field gains focus (e.g. close custom keyboard panel). */
  onInputFocus?: () => void;
  onVoicePressIn?: () => void;
  onVoicePressOut?: () => void;
  isRecordingVoice?: boolean;
  maxLength?: number;
  /** @deprecated Unused in slim bar */
  onOpenVoiceRooms?: () => void;
  /** When set, typing `@` opens people suggestions (search by name or Circle ID). */
  mentionSessionUserId?: string | null;
  /** Shorter bar with tighter chrome (e.g. AI Support floating dock). */
  compactDensity?: boolean;
  /** Brand-tint ring + glow while there is text; subtle scale pulse on each edit. */
  typingAccentGlow?: boolean;
  /** Mic button hint (e.g. AI Support dictate → clean text). */
  voiceAccessibilityHint?: string;
  /** Voice timer, waves, pause/stop inside the pill (no separate floating recording bar). */
  voiceInline?: VoiceRecorderControls | null;
  /** When false, Send replaces the mic when the draft is empty (e.g. drop replies — no voice capture). */
  voiceCaptureEnabled?: boolean;
  /** With `voiceCaptureEnabled={false}`, allow Send with only a pending attachment (no text). */
  mediaReadyToSend?: boolean;
  /** Empty-field hint in the composer pill (default: “Write a message…”). */
  inputPlaceholder?: string;
  /** No full-width footer sheet — only the floating input pill (thread / overlay chats). */
  floatingFooter?: boolean;
};

export const ChatComposer = forwardRef<ChatComposerRef, ChatComposerProps>(
  function ChatComposer(
    {
      value,
      onChangeText,
      onSend,
      connected,
      identityInitials: _identityInitials = 'ME',
      darkMode = false,
      replyTarget,
      onClearReply,
      onOpenSmileyPanel,
      onOpenSubKeyboard,
      onOpenMediaPicker,
      accessoryOpen = false,
      onCollapseAccessory,
      attachSheetOpen = false,
      onAttachSheetOpenChange,
      onInputFocus,
      onVoicePressIn,
      onVoicePressOut,
      isRecordingVoice = false,
      maxLength: maxMessageLength = 2000,
      onOpenVoiceRooms: _onOpenVoiceRooms,
      mentionSessionUserId = null,
      compactDensity = false,
      typingAccentGlow = false,
      voiceAccessibilityHint,
      voiceInline = null,
      voiceCaptureEnabled = true,
      mediaReadyToSend = false,
      inputPlaceholder,
      floatingFooter = false,
    },
    ref
  ) {
    const insets = useSafeAreaInsets();
    const shell = useMemo(() => getShellTheme(darkMode ? 'dark' : 'light'), [darkMode]);
    const inputRef = useRef<TextInput>(null);
    const fullScreenInputRef = useRef<TextInput>(null);
    const minBar = compactDensity ? 36 : MIN_INPUT_H;
    const inputPadV = compactDensity ? 6 : INPUT_PAD_V;
    const lineH = compactDensity ? 18 : 20;
    const maxInlineInputH = useMemo(
      () => Math.round(minBar + lineH * (MAX_INLINE_INPUT_LINES - 1)),
      [compactDensity, lineH, minBar]
    );
    const [inputHeight, setInputHeight] = useState(minBar);
    const [fullScreenComposerOpen, setFullScreenComposerOpen] = useState(false);
    const pulseScale = useRef(new Animated.Value(1)).current;
    const ringGlowOpacity = useRef(new Animated.Value(1)).current;
    const prevDraftRef = useRef<string>('');
    const [commandMenuOpen, setCommandMenuOpen] = useState(false);
    const [textSelection, setTextSelection] = useState<{ start: number; end: number }>({
      start: 0,
      end: 0,
    });
    const [mentionRows, setMentionRows] = useState<DiscoverableDmUser[]>([]);
    const [mentionBusy, setMentionBusy] = useState(false);
    const [mentionErr, setMentionErr] = useState<string | null>(null);
    const [internalAttachMenuOpen, setInternalAttachMenuOpen] = useState(false);
    const attachControlled = typeof onAttachSheetOpenChange === 'function';
    const attachOpen = attachControlled ? Boolean(attachSheetOpen) : internalAttachMenuOpen;
    const setAttachOpen = useCallback(
      (next: boolean) => {
        if (attachControlled) {
          onAttachSheetOpenChange(next);
        } else {
          setInternalAttachMenuOpen(next);
        }
      },
      [attachControlled, onAttachSheetOpenChange]
    );
    const mentionReqId = useRef(0);
    const activeMentionRef = useRef<MentionRange | null>(null);
    const hasTyped = value.trim().length > 0;
    const mediaAugmentsSend = !voiceCaptureEnabled && Boolean(mediaReadyToSend);
    const hasDraftEmojis = useMemo(() => hasInlineEmoji(value), [value]);
    const hasDraftMarkdown = useMemo(() => hasInlineMarkdown(value), [value]);
    /** Live overlay: formatted preview only (markers hidden). */
    const useLiveOverlay =
      value.length > 0 && (hasDraftEmojis || hasDraftMarkdown);
    const composerInputValue = useMemo(
      () => (useLiveOverlay ? maskDraftForOverlayInput(value) : value),
      [useLiveOverlay, value]
    );
    const showInlineSlashButton = false;
    const canSend = connected && (hasTyped || mediaAugmentsSend);
    const emptyFieldHint = (inputPlaceholder?.trim() || 'Write a message…').trim();
    const leadingValue = value.trimStart();
    const commandHead = leadingValue.split(/\s+/)[0]?.toLowerCase() || '';
    const commandMode = connected && commandHead.startsWith('/');
    const showSlashMenu = connected && (commandMenuOpen || commandMode);
    const filteredCommands = useMemo(() => {
      if (!commandMode) return SLASH_COMMANDS;
      return SLASH_COMMANDS.filter((item) => {
        const cmd = item.command.toLowerCase();
        if (cmd.startsWith(commandHead)) return true;
        if (item.key === 'rivenn' && '/eddie'.startsWith(commandHead)) return true;
        return false;
      });
    }, [commandMode, commandHead]);

    const cursorForMention = useMemo(() => {
      const s = textSelection.start;
      if (Number.isFinite(s) && s >= 0 && s <= value.length) return s;
      return value.length;
    }, [textSelection.start, value.length]);

    const activeMention = useMemo(
      () => getActiveMention(value, cursorForMention),
      [value, cursorForMention]
    );
    activeMentionRef.current = activeMention;

    const showMentionMenu = Boolean(
      connected &&
        mentionSessionUserId &&
        mentionSessionUserId.trim().length > 0 &&
        !showSlashMenu &&
        activeMention
    );

    useEffect(() => {
      const uid = mentionSessionUserId?.trim();
      const can = connected && Boolean(uid) && !showSlashMenu;
      if (!can) {
        setMentionRows([]);
        setMentionBusy(false);
        setMentionErr(null);
        return;
      }
      const m = getActiveMention(value, cursorForMention);
      if (!m) {
        setMentionRows([]);
        setMentionBusy(false);
        setMentionErr(null);
        return;
      }
      let cancelled = false;
      const q = m.query;
      const t = setTimeout(() => {
        const run = async () => {
          const myId = ++mentionReqId.current;
          setMentionBusy(true);
          setMentionErr(null);
          try {
            const rows = await discoverUsersForDmApi(uid!, { limit: 24, search: q });
            if (cancelled || myId !== mentionReqId.current) return;
            setMentionRows(rows);
          } catch (e) {
            if (cancelled || myId !== mentionReqId.current) return;
            setMentionErr(e instanceof Error ? e.message : String(e));
            setMentionRows([]);
          } finally {
            if (!cancelled && myId === mentionReqId.current) {
              setMentionBusy(false);
            }
          }
        };
        void run();
      }, 200);
      return () => {
        cancelled = true;
        clearTimeout(t);
      };
    }, [connected, mentionSessionUserId, showSlashMenu, value, cursorForMention]);

    useEffect(() => {
      setTextSelection((sel) => ({
        start: Math.min(sel.start, value.length),
        end: Math.min(sel.end, value.length),
      }));
    }, [value.length]);

    const onTextSelectionChange = useCallback(
      (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
        const s = e.nativeEvent.selection;
        setTextSelection({ start: s.start, end: s.end });
      },
      []
    );

    const placeCursorAfterInsert = useCallback((pos: number) => {
      setTextSelection({ start: pos, end: pos });
      requestAnimationFrame(() => {
        try {
          const node = inputRef.current as unknown as {
            setNativeProps?: (p: { selection: { start: number; end: number } }) => void;
          } | null;
          node?.setNativeProps?.({ selection: { start: pos, end: pos } });
        } catch {
          /* ignore */
        }
      });
    }, []);

    const insertFormattingWrapper = useCallback(
      (wrapper: string) => {
        if (!connected) return;
        const start = textSelection.start;
        const end = textSelection.end;
        const before = value.slice(0, start);
        const selected = value.slice(start, end);
        const after = value.slice(end);
        const inner = selected.length > 0 ? selected : 'text';
        const wrapped = `${wrapper}${inner}${wrapper}`;
        const next = `${before}${wrapped}${after}`;
        onChangeText(next);
        placeCursorAfterInsert(before.length + wrapped.length);
      },
      [connected, value, textSelection.start, textSelection.end, onChangeText, placeCursorAfterInsert]
    );

    const insertMentionUser = useCallback(
      (u: DiscoverableDmUser) => {
        const m = activeMentionRef.current;
        if (!m) return;
        const insert = `@${mentionTokenForMessage(u)} `;
        const newText = value.slice(0, m.start) + insert + value.slice(m.end);
        const newPos = m.start + insert.length;
        onChangeText(newText);
        placeCursorAfterInsert(newPos);
        setMentionRows([]);
        setMentionErr(null);
      },
      [value, onChangeText, placeCursorAfterInsert]
    );

    useImperativeHandle(
      ref,
      () => ({
        focusInput: () => {
          inputRef.current?.focus();
        },
        blurInput: () => {
          inputRef.current?.blur();
        },
      }),
      []
    );

    useEffect(() => {
      if (value === '') {
        setInputHeight(minBar);
        return;
      }
      if (Platform.OS === 'web' && composerLineCount(value) <= 1) {
        setInputHeight(minBar);
      }
    }, [value, minBar]);

    useEffect(() => {
      if (!typingAccentGlow) {
        pulseScale.setValue(1);
        ringGlowOpacity.setValue(1);
        prevDraftRef.current = value;
        return;
      }
      const has = value.trim().length > 0;
      if (!has) {
        pulseScale.setValue(1);
        ringGlowOpacity.setValue(1);
        prevDraftRef.current = value;
        return;
      }
      if (prevDraftRef.current !== value) {
        prevDraftRef.current = value;
        Animated.parallel([
          Animated.sequence([
            Animated.timing(pulseScale, { toValue: 1.014, duration: 55, useNativeDriver: true }),
            Animated.spring(pulseScale, {
              toValue: 1,
              friction: 9,
              tension: 320,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(ringGlowOpacity, { toValue: 0.42, duration: 70, useNativeDriver: true }),
            Animated.spring(ringGlowOpacity, {
              toValue: 1,
              friction: 8,
              tension: 280,
              useNativeDriver: true,
            }),
          ]),
        ]).start();
      }
    }, [value, typingAccentGlow, pulseScale, ringGlowOpacity]);

    const onContentSizeChange = useCallback(
      (e: NativeSyntheticEvent<TextInputContentSizeChangeEventData>) => {
        const contentH = e.nativeEvent.contentSize.height;
        const lines = composerLineCount(value);
        let padded = Math.ceil(contentH) + inputPadV * 2;
        if (Platform.OS === 'web') {
          // RN Web often reports the full textarea max height — trust line count instead.
          const lineBased = Math.round(minBar + Math.max(0, lines - 1) * lineH);
          if (lines <= 1) {
            padded = minBar;
          } else {
            padded = Math.min(maxInlineInputH, Math.max(minBar, lineBased));
          }
        }
        setInputHeight(Math.min(maxInlineInputH, Math.max(minBar, padded)));
      },
      [inputPadV, lineH, maxInlineInputH, minBar, value]
    );

    const openFullScreenComposer = useCallback(() => {
      setFullScreenComposerOpen(true);
    }, []);

    const closeFullScreenComposer = useCallback(() => {
      setFullScreenComposerOpen(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }, []);

    const trySendFromFullScreen = useCallback(() => {
      if (!connected) return;
      if (!value.trim() && !mediaAugmentsSend) return;
      onSend();
      setFullScreenComposerOpen(false);
    }, [connected, value, onSend, mediaAugmentsSend]);

    useEffect(() => {
      if (!fullScreenComposerOpen) return;
      const timer = setTimeout(() => fullScreenInputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }, [fullScreenComposerOpen]);

    const trySend = useCallback(() => {
      if (!connected) return;
      if (!value.trim() && !mediaAugmentsSend) return;
      onSend();
    }, [connected, value, onSend, mediaAugmentsSend]);

    const handleComposerChange = useCallback(
      (next: string) => {
        if (!useLiveOverlay) {
          onChangeText(next);
          return;
        }
        const prevMasked = maskDraftForOverlayInput(value);
        if (next === prevMasked) return;
        onChangeText(applyMaskedOverlayEdit(value, prevMasked, next));
      },
      [onChangeText, useLiveOverlay, value]
    );

    const onWebKeyPress = useCallback(
      (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
        if (Platform.OS !== 'web') return;
        if (e.nativeEvent.key !== 'Enter') return;
        const ne = e.nativeEvent as TextInputKeyPressEventData & {
          shiftKey?: boolean;
          isComposing?: boolean;
        };
        if (ne.shiftKey) return;
        if (ne.isComposing) return;
        if (!canSend) return;
        const domish = e as unknown as { preventDefault?: () => void; shiftKey?: boolean };
        if (domish.shiftKey) return;
        domish.preventDefault?.();
        trySend();
      },
      [canSend, trySend]
    );

    const insertCommand = useCallback(
      (command: string) => {
        onChangeText(`${command} `);
        setCommandMenuOpen(false);
        inputRef.current?.focus();
      },
      [onChangeText]
    );

    const onSlashPress = useCallback(() => {
      if (!connected) return;
      if (!value.trim()) {
        onChangeText('/');
        setCommandMenuOpen(true);
        inputRef.current?.focus();
        return;
      }
      setCommandMenuOpen((v) => !v);
      inputRef.current?.focus();
    }, [connected, value, onChangeText]);

    useEffect(() => {
      if (!connected) {
        setCommandMenuOpen(false);
      }
    }, [connected]);

    const handleInputFocus = useCallback(() => {
      onInputFocus?.();
    }, [onInputFocus]);

    const inputWeb = useMemo((): TextStyle | undefined => {
      if (Platform.OS !== 'web') return undefined;
      return {
        minHeight: 18,
        borderWidth: 0,
        outlineStyle: 'none',
        outlineWidth: 0,
        outlineColor: 'transparent',
        boxShadow: 'none',
        /** Must match `inputShell` + inner pill rounding so the field isn’t a sharp rectangle. */
        borderRadius: 16,
        // RN Web maps this to CSS `caret-color` so the I-beam is visible on dark UIs.
        caretColor: darkMode ? COMPOSER_ACCENT_DARK : COMPOSER_ACCENT_LIGHT,
      } as unknown as TextStyle;
    }, [darkMode]);

    const voiceWebHandlers =
      Platform.OS === 'web'
        ? {
            onPointerDown: (e: PointerEvent) => {
              if (!connected) return;
              const ne = e.nativeEvent;
              const pointerId = ne.pointerId;
              const target = e.currentTarget as unknown as HTMLElement | undefined;
              if (
                target != null &&
                typeof pointerId === 'number' &&
                typeof target.setPointerCapture === 'function'
              ) {
                try {
                  target.setPointerCapture(pointerId);
                } catch {
                  /* capture may fail */
                }
              }
              onVoicePressIn?.();
            },
            onPointerUp: (e: PointerEvent) => {
              const ne = e.nativeEvent;
              const pointerId = ne.pointerId;
              const target = e.currentTarget as unknown as HTMLElement | undefined;
              if (
                target != null &&
                typeof pointerId === 'number' &&
                typeof target.releasePointerCapture === 'function'
              ) {
                try {
                  target.releasePointerCapture(pointerId);
                } catch {
                  /* not captured */
                }
              }
              onVoicePressOut?.();
            },
            onPointerCancel: () => {
              onVoicePressOut?.();
            },
          }
        : {
            onPressIn: onVoicePressIn,
            onPressOut: onVoicePressOut,
          };

    const smileyColor = !connected ? '#94a3b8' : darkMode ? '#94a3b8' : ICON_MUTED;

    const openSubKeyboard = useCallback(() => {
      if (!connected) return;
      Keyboard.dismiss();
      onOpenSubKeyboard?.();
    }, [connected, onOpenSubKeyboard]);

    const openSmiley = useCallback(() => {
      if (!connected) return;
      Keyboard.dismiss();
      onOpenSmileyPanel?.();
    }, [connected, onOpenSmileyPanel]);

    const openMediaPicker = useCallback(() => {
      if (!connected) return;
      onOpenMediaPicker?.();
    }, [connected, onOpenMediaPicker]);

    const collapseAccessory = useCallback(() => {
      if (!connected) return;
      onCollapseAccessory?.();
    }, [connected, onCollapseAccessory]);

    const voiceShowChrome = Boolean(
      voiceInline &&
        (voiceInline.phase === 'recording' ||
          voiceInline.phase === 'paused' ||
          voiceInline.phase === 'preview')
    );
    const voiceRecordingUi = Boolean(
      voiceInline && (voiceInline.phase === 'recording' || voiceInline.phase === 'paused')
    );
    const voicePreviewPhase = Boolean(voiceInline && voiceInline.phase === 'preview');

    const draftLineCount = useMemo(() => composerLineCount(value), [value]);
    const atInlineCap =
      draftLineCount >= MAX_INLINE_INPUT_LINES || inputHeight >= maxInlineInputH - 2;
    const showExpandComposer =
      draftLineCount >= MAX_INLINE_INPUT_LINES &&
      value.length > 0 &&
      !voiceShowChrome &&
      connected;
    const inputRightPad = showExpandComposer ? EXPAND_INSET : 16;

    const voicePanGesture = useMemo(
      () =>
        Gesture.Pan()
          .enabled(
            Boolean(
              voiceInline &&
                (voiceInline.phase === 'recording' || voiceInline.phase === 'paused')
            )
          )
          .activeOffsetX([-8, 8])
          .activeOffsetY([-10, 10])
          .onUpdate((e) => {
            if (!voiceInline) return;
            const ph = voiceInline.phase;
            if (ph !== 'recording' && ph !== 'paused') return;
            voiceInline.setSlideCancel(e.translationX < -56);
            if (e.translationY < -52) voiceInline.setLocked(true);
          })
          .onEnd((e) => {
            if (!voiceInline) return;
            const ph = voiceInline.phase;
            if ((ph === 'recording' || ph === 'paused') && e.translationX < -56) {
              void voiceInline.discardSession();
            }
            voiceInline.setSlideCancel(false);
          }),
      [voiceInline, voiceInline?.phase]
    );

    const voiceWarnBorder = darkMode ? 'rgba(248, 113, 113, 0.5)' : 'rgba(220, 38, 38, 0.45)';
    const voiceWarnBg = darkMode ? 'rgba(127, 29, 29, 0.22)' : '#fffbeb';
    const voiceCancelBorder = darkMode ? 'rgba(248, 113, 113, 0.55)' : 'rgba(220, 38, 38, 0.65)';
    const voiceCancelBg = darkMode ? 'rgba(127, 29, 29, 0.28)' : '#fef2f2';
    const voiceAccent = darkMode ? '#38bdf8' : '#0ea5e9';
    const voiceAccentFg = '#f8fafc';
    const voiceTrashColor = darkMode ? '#fca5a5' : '#b91c1c';

    useEffect(() => {
      if (accessoryOpen || voiceShowChrome) setAttachOpen(false);
    }, [accessoryOpen, voiceShowChrome, setAttachOpen]);

    /** Shared PC + mobile floating dock (grid in pill, paperclip beside, mic/send). */
    const whatsappStyle = Boolean(floatingFooter);
    const useTallPillAlign = draftLineCount > 1 && inputHeight > minBar + 6;
    const useTypingRing = Boolean(typingAccentGlow && hasTyped && !whatsappStyle);
    const fieldHint = whatsappStyle ? 'Message' : emptyFieldHint;
    /** Floating dock — capsule + brand circles lift with shadow over transparent footer. */
    const pillSurfaceLayer = whatsappStyle ? null : styles.pillNoShadow;
    const webTypingRingGradient: ViewStyle | null =
      useTypingRing && Platform.OS === 'web'
        ? ({
            backgroundImage: 'linear-gradient(125deg, #22d3ee 0%, #818cf8 42%, #38bdf8 100%)',
          } as ViewStyle)
        : null;

    return (
      <View
        style={[
          styles.footer,
          (compactDensity || floatingFooter) && styles.footerCompact,
          {
            pointerEvents: 'box-none',
            ...(floatingFooter
              ? { backgroundColor: 'transparent', borderTopWidth: 0 }
              : {
                  backgroundColor: shell.surface,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: shell.border,
                }),
          },
        ]}
      >
        {showMentionMenu ? (
          <View
            style={[
              styles.mentionMenu,
              darkMode ? styles.mentionMenuDark : styles.mentionMenuLight,
            ]}
          >
            {mentionBusy && mentionRows.length === 0 ? (
              <View style={styles.mentionLoadingRow}>
                <ActivityIndicator size="small" color={darkMode ? '#94a3b8' : '#64748b'} />
                <Text style={[styles.mentionMeta, darkMode && styles.mentionMetaDark]}>Searching…</Text>
              </View>
            ) : null}
            {mentionErr ? (
              <View style={styles.mentionEmptyPad}>
                <Text style={[styles.mentionErr, darkMode && styles.mentionErrDark]}>{mentionErr}</Text>
              </View>
            ) : null}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              style={styles.mentionScroll}
              contentContainerStyle={styles.mentionScrollContent}
            >
              {mentionRows.map((u) => {
                const token = mentionTokenForMessage(u);
                const av = u.avatarUrl?.trim();
                const fallbackAvatar = avatarStyleForGender(u.gender);
                return (
                  <Pressable
                    key={u.peerUserId}
                    accessibilityRole="button"
                    accessibilityLabel={`Mention ${u.displayName}`}
                    onPress={() => insertMentionUser(u)}
                    style={({ pressed }) => [
                      styles.mentionRow,
                      darkMode ? styles.mentionRowDark : styles.mentionRowLight,
                      pressed && (darkMode ? styles.mentionRowPressedDark : styles.mentionRowPressedLight),
                    ]}
                  >
                    {av ? (
                      <Image source={{ uri: av }} style={styles.mentionAvatarImg} />
                    ) : (
                      <View style={[styles.mentionAvatarPh, { backgroundColor: fallbackAvatar.bg }]}>
                        <Text style={[styles.mentionAvatarPhText, { color: fallbackAvatar.fg }]}>
                          {(u.displayName.trim().slice(0, 1) || '?').toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View style={styles.mentionTextCol}>
                      <Text
                        style={[styles.mentionTitle, darkMode && styles.mentionTitleDark]}
                        numberOfLines={1}
                      >
                        {u.displayName}
                      </Text>
                      <Text
                        style={[styles.mentionSub, darkMode && styles.mentionSubDark]}
                        numberOfLines={1}
                      >
                        @{token}
                        {u.circleId ? ` · ${u.circleId}` : ''}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
            {!mentionBusy && mentionRows.length === 0 && !mentionErr ? (
              <View style={styles.mentionEmptyPad}>
                <Text style={[styles.mentionMeta, darkMode && styles.mentionMetaDark]}>
                  No matches. Try another name or Circle ID.
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {showSlashMenu ? (
          <View style={styles.commandMenu}>
            {filteredCommands.length > 0 ? (
              filteredCommands.map((item) => (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Insert command ${item.command}`}
                  onPress={() => insertCommand(item.command)}
                  style={({ pressed }) => [
                    styles.commandMenuItem,
                    pressed && styles.commandMenuItemPressed,
                  ]}
                >
                  <View style={[styles.commandMenuDot, { backgroundColor: item.tint }]} />
                  <View style={styles.commandMenuTextWrap}>
                    <Text style={styles.commandMenuTitle}>{item.title}</Text>
                    <Text style={styles.commandMenuDescription} numberOfLines={1}>
                      {item.description}
                    </Text>
                  </View>
                  <Text style={styles.commandMenuCmd}>{item.command}</Text>
                </Pressable>
              ))
            ) : (
              <View style={styles.commandMenuEmpty}>
                <Text style={styles.commandMenuEmptyText}>No commands matched.</Text>
              </View>
            )}
          </View>
        ) : null}
        {replyTarget ? (
          <View
            style={[
              styles.replyPad,
              floatingFooter && styles.replyPadFloating,
              {
                backgroundColor: floatingFooter
                  ? darkMode
                    ? 'rgba(26, 26, 26, 0.96)'
                    : 'rgba(255, 255, 255, 0.94)'
                  : shell.surface2,
                borderColor: shell.borderSubtle,
              },
            ]}
          >
            <ReplyPreviewComposer target={replyTarget} onClear={() => onClearReply?.()} />
          </View>
        ) : null}

        {voiceInline && voiceShowChrome && voiceInline.locked ? (
          <View style={styles.voiceLockBanner}>
            <Lock color={voiceAccent} size={13} strokeWidth={2.2} />
            <Text style={[styles.voiceLockText, { color: darkMode ? '#93c5fd' : '#1e40af' }]}>
              Hands-free — tap Stop or Send when finished
            </Text>
          </View>
        ) : null}
        {voiceInline && voiceRecordingUi && voiceInline.slideCancel ? (
          <Text style={[styles.voiceCancelHint, { color: darkMode ? '#fca5a5' : '#b91c1c' }]}>
            Release to cancel
          </Text>
        ) : null}

        <Animated.View style={{ alignSelf: 'stretch', width: '100%', transform: [{ scale: pulseScale }] }}>
          <Animated.View
            style={[
              {
                alignSelf: 'stretch',
                marginHorizontal:
                  compactDensity || floatingFooter ? 2 : Platform.OS === 'web' ? 4 : 6,
                marginTop: compactDensity || floatingFooter ? 0 : 4,
                marginBottom: compactDensity || floatingFooter ? 0 : Platform.OS === 'web' ? 4 : 8,
                borderRadius: (compactDensity ? 20 : 30) + (useTypingRing ? 2 : 0),
                padding: useTypingRing ? 2 : 0,
                backgroundColor: 'transparent',
                opacity: ringGlowOpacity,
              },
              webTypingRingGradient,
              useTypingRing && Platform.OS !== 'web' ? { backgroundColor: '#0ea5e9' } : null,
            ]}
            >
            <View style={whatsappStyle ? styles.waComposerRow : styles.composerRowWrap}>
            <GestureDetector gesture={voicePanGesture}>
            <View style={whatsappStyle ? [styles.waPillWrap, styles.waPillWrapShadow] : undefined}>
            <View
              style={[
                styles.pill,
                compactDensity && styles.pillCompact,
                floatingFooter && styles.pillFloating,
                whatsappStyle && styles.waPill,
                darkMode ? styles.pillDark : styles.pillLight,
                whatsappStyle && (darkMode ? styles.waPillDark : styles.waPillLight),
                inputHeight > minBar + 6 && useTallPillAlign && styles.pillTallAlign,
                {
                  backgroundColor: whatsappStyle
                    ? darkMode
                      ? '#1a1a1a'
                      : '#ffffff'
                    : shell.inputBg,
                  borderColor: whatsappStyle
                    ? darkMode
                      ? 'rgba(255,255,255,0.12)'
                      : 'rgba(15, 23, 42, 0.08)'
                    : shell.inputBorder,
                  ...(whatsappStyle || floatingFooter ? { borderWidth: 0 } : null),
                },
                pillSurfaceLayer,
                Platform.OS === 'web' && styles.pillWeb,
                Platform.OS === 'web' && compactDensity && styles.pillWebCompact,
                useTypingRing && { marginHorizontal: 0, marginTop: 0, marginBottom: 0 },
                voiceInline &&
                  voiceShowChrome &&
                  voiceInline.nearLimit && {
                    borderColor: voiceWarnBorder,
                    backgroundColor: voiceWarnBg,
                  },
                voiceInline &&
                  voiceShowChrome &&
                  voiceInline.slideCancel &&
                  voiceRecordingUi && {
                    borderColor: voiceCancelBorder,
                    backgroundColor: voiceCancelBg,
                  },
                voiceRecordingUi && (compactDensity ? { paddingRight: 2 } : { paddingRight: 4 }),
              ]}
            >
          {(onOpenSubKeyboard || (accessoryOpen && onCollapseAccessory)) &&
          (onOpenSubKeyboard || onCollapseAccessory) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                accessoryOpen ? 'Show text keyboard' : 'Open tools panel'
              }
              onPress={() => {
                if (!connected || voiceShowChrome) return;
                if (accessoryOpen) collapseAccessory();
                else openSubKeyboard();
              }}
              disabled={!connected || voiceShowChrome || (accessoryOpen && !onCollapseAccessory)}
              hitSlop={6}
              style={({ pressed }) => [
                whatsappStyle || floatingFooter ? styles.waIconBtn : styles.attachBtn,
                compactDensity && !whatsappStyle && !floatingFooter && styles.attachBtnCompact,
                !whatsappStyle && !floatingFooter && { backgroundColor: shell.accentSoft },
                (!connected || voiceShowChrome || (accessoryOpen && !onCollapseAccessory)) &&
                  styles.hitDisabled,
                pressed &&
                  connected &&
                  !voiceShowChrome &&
                  !(accessoryOpen && !onCollapseAccessory) &&
                  styles.hitPressed,
              ]}
            >
              {accessoryOpen ? (
                <KeyboardIcon
                  color={whatsappStyle || floatingFooter ? smileyColor : shell.accent}
                  size={whatsappStyle || floatingFooter ? 24 : compactDensity ? 18 : 20}
                  strokeWidth={2}
                />
              ) : (
                <LayoutGrid
                  color={whatsappStyle || floatingFooter ? smileyColor : shell.accent}
                  size={whatsappStyle || floatingFooter ? 24 : compactDensity ? 20 : 22}
                  strokeWidth={2.2}
                />
              )}
            </Pressable>
          ) : !accessoryOpen && !whatsappStyle && (onOpenSmileyPanel || onOpenMediaPicker) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                onOpenSmileyPanel && onOpenMediaPicker
                  ? 'Add stickers, GIFs, or media'
                  : onOpenSmileyPanel
                    ? 'Open emoji, GIF, and sticker picker'
                    : 'Add photo or video'
              }
              onPress={() => {
                if (!connected || voiceShowChrome) return;
                if (onOpenSmileyPanel && onOpenMediaPicker) {
                  setAttachOpen(!attachOpen);
                  return;
                }
                if (onOpenSmileyPanel) openSmiley();
                else openMediaPicker();
              }}
              disabled={!connected || voiceShowChrome}
              hitSlop={6}
              style={({ pressed }) => [
                styles.attachBtn,
                compactDensity && styles.attachBtnCompact,
                { backgroundColor: shell.accentSoft },
                (!connected || voiceShowChrome) && styles.hitDisabled,
                pressed && connected && !voiceShowChrome && styles.hitPressed,
              ]}
            >
              <Plus color={shell.accent} size={compactDensity ? 20 : 22} strokeWidth={2.4} />
            </Pressable>
          ) : null}

          <View
            style={[
              styles.inputShell,
              compactDensity && styles.inputShellCompact,
              {
                minHeight: minBar,
                maxHeight: maxInlineInputH,
                height: inputHeight,
              },
              draftLineCount <= 1 && styles.inputShellSingleLine,
              darkMode && styles.inputShellDark,
            ]}
          >
            {showExpandComposer ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Expand message editor"
                onPress={openFullScreenComposer}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.expandComposerBtn,
                  pressed && styles.hitPressed,
                ]}
              >
                <Maximize2
                  color={darkMode ? '#94a3b8' : ICON_MUTED}
                  size={compactDensity ? 16 : 18}
                  strokeWidth={2}
                />
              </Pressable>
            ) : null}
            {useLiveOverlay ? (
              <View
                style={[
                  styles.richOverlay,
                  {
                    paddingTop: inputPadV,
                    paddingBottom: inputPadV,
                    paddingRight: inputRightPad,
                    justifyContent: draftLineCount > 1 ? 'flex-start' : 'center',
                    pointerEvents: 'none',
                    opacity: voiceShowChrome ? 0 : 1,
                  },
                ]}
              >
                <ComposerDraftOverlay
                  text={value}
                  emojiSize={COMPOSER_INLINE_EMOJI_PX}
                  textStyle={[
                    styles.richOverlayText,
                    darkMode && styles.richOverlayDark,
                  ]}
                  multiline={draftLineCount > 1}
                />
              </View>
            ) : null}
            <TextInput
              ref={inputRef}
              style={[
                styles.textInput,
                {
                  paddingTop: inputPadV,
                  paddingBottom: inputPadV,
                  paddingRight: inputRightPad,
                  minHeight: minBar - inputPadV * 2,
                  maxHeight: maxInlineInputH - inputPadV * 2,
                },
                inputWeb,
                useLiveOverlay
                  ? styles.textInputTransparent
                  : [darkMode ? styles.textInputNativeDark : styles.textInputNativeLight],
                Platform.OS === 'android' && styles.textInputAndroid,
                voiceShowChrome && styles.textInputVoiceHidden,
              ]}
              pointerEvents={voiceShowChrome ? 'none' : 'auto'}
              underlineColorAndroid="transparent"
              value={composerInputValue}
              onChangeText={handleComposerChange}
              onSelectionChange={onTextSelectionChange}
              onFocus={handleInputFocus}
              placeholder={useLiveOverlay ? '' : fieldHint}
              placeholderTextColor={
                useLiveOverlay
                  ? 'transparent'
                  : darkMode
                    ? '#64748b'
                    : PLACEHOLDER
              }
              selectionColor={darkMode ? COMPOSER_ACCENT_DARK : COMPOSER_ACCENT_LIGHT}
              cursorColor={darkMode ? COMPOSER_ACCENT_DARK : COMPOSER_ACCENT_LIGHT}
              editable={connected && !voiceShowChrome}
              showSoftInputOnFocus={!accessoryOpen}
              multiline
              submitBehavior="submit"
              enterKeyHint="send"
              scrollEnabled={atInlineCap}
              maxLength={maxMessageLength}
              spellCheck={false}
              autoCorrect={false}
              autoComplete="off"
              onContentSizeChange={onContentSizeChange}
              onSubmitEditing={trySend}
              onKeyPress={onWebKeyPress}
              textAlignVertical={draftLineCount > 1 ? 'top' : 'center'}
            />
            {voiceShowChrome && voiceInline ? (
              <View style={styles.voiceInlineOverlay} pointerEvents="box-none">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Delete recording"
                  onPress={() => void voiceInline.discardSession()}
                  style={({ pressed }) => [
                    styles.voiceTrashBtn,
                    darkMode && styles.voiceTrashBtnDark,
                    pressed && styles.hitPressed,
                  ]}
                >
                  <Trash2 color={voiceTrashColor} size={compactDensity ? 17 : 18} strokeWidth={2} />
                </Pressable>
                <View style={styles.voiceCenterCluster}>
                  <View style={styles.voiceMeterRow}>
                    <Text
                      style={[
                        styles.voiceTimerText,
                        {
                          color: voiceInline.nearLimit
                            ? darkMode
                              ? '#fbbf24'
                              : '#b45309'
                            : CHAT_BUBBLE.metaOutgoing,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {formatVoiceTimer(voiceInline.durationMs)}
                      {voiceInline.nearLimit
                        ? ` · ${Math.ceil(Math.max(0, voiceInline.maxDurationMs - voiceInline.durationMs) / 1000)}s`
                        : ''}
                    </Text>
                    <View style={styles.voiceStickHost}>
                      <WaveformVisualizer
                        levels={voiceInline.waveformLevels}
                        barCount={compactDensity ? 32 : 40}
                        height={compactDensity ? 20 : 24}
                        presentation="sticks"
                        variant="outgoing"
                      />
                    </View>
                  </View>
                  {!voicePreviewPhase ? (
                    <View style={styles.voiceInlineActions}>
                      {voiceInline.canPause && voiceInline.phase === 'recording' ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Pause recording"
                          onPress={() => void voiceInline.pauseEngine()}
                          style={({ pressed }) => [
                            styles.voiceIconBtn,
                            darkMode && styles.voiceIconBtnDark,
                            pressed && styles.hitPressed,
                          ]}
                        >
                          <Pause color={darkMode ? '#f1f5f9' : ICON} size={compactDensity ? 18 : 20} strokeWidth={2} />
                        </Pressable>
                      ) : null}
                      {voiceInline.canPause && voiceInline.phase === 'paused' ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Resume recording"
                          onPress={() => void voiceInline.resumeEngine()}
                          style={({ pressed }) => [
                            styles.voiceIconBtn,
                            darkMode && styles.voiceIconBtnDark,
                            pressed && styles.hitPressed,
                          ]}
                        >
                          <Play color={darkMode ? '#f1f5f9' : ICON} size={compactDensity ? 18 : 20} strokeWidth={2} />
                        </Pressable>
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Stop and review"
                        onPress={() => void voiceInline.stopToPreview()}
                        style={({ pressed }) => [
                          styles.voiceStopBtn,
                          { backgroundColor: voiceAccent },
                          pressed && styles.hitPressed,
                        ]}
                      >
                        <Square color={voiceAccentFg} size={14} fill={voiceAccentFg} strokeWidth={0} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}
            {showInlineSlashButton ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Slash command menu"
                onPress={onSlashPress}
                disabled={!connected}
                style={({ pressed }) => [
                  styles.commandInside,
                  commandMode && styles.commandInsideActive,
                  !connected && styles.hitDisabled,
                  pressed && connected && styles.hitPressed,
                ]}
              >
                <Text
                  style={[
                    styles.commandSlashText,
                    commandMode && styles.commandSlashTextActive,
                    !connected && styles.commandSlashTextDisabled,
                  ]}
                >
                  /
                </Text>
              </Pressable>
            ) : null}
          </View>
          {whatsappStyle && !voiceRecordingUi && onOpenMediaPicker ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Photos and videos"
              onPress={openMediaPicker}
              disabled={!connected || voiceShowChrome}
              hitSlop={6}
              style={({ pressed }) => [
                styles.waIconBtn,
                styles.waIconBtnInsidePill,
                (!connected || voiceShowChrome) && styles.hitDisabled,
                pressed && connected && !voiceShowChrome && styles.hitPressed,
              ]}
            >
              <Paperclip color={smileyColor} size={22} strokeWidth={2} />
            </Pressable>
          ) : null}
            </View>
            </View>
            </GestureDetector>

          {!voiceRecordingUi ? (
            <View
              style={[
                styles.rightSlot,
                compactDensity && styles.rightSlotCompact,
                whatsappStyle && styles.waRightSlotInline,
              ]}
            >
              {voicePreviewPhase && voiceInline ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Send voice message"
                  onPress={() => void voiceInline.sendFromPreview()}
                  disabled={!connected}
                  style={({ pressed }) => [
                    styles.sendCircle,
                    compactDensity && styles.sendCircleCompact,
                    whatsappStyle && styles.waActionCircle,
                    whatsappStyle && connected && styles.sendCircleWa,
                    whatsappStyle && !connected && (darkMode ? styles.waActionCircleDark : styles.waActionCircleLight),
                    connected && !whatsappStyle && { backgroundColor: shell.accent, borderColor: 'transparent' },
                    !connected && !whatsappStyle && styles.sendCircleDisabled,
                    pressed && connected && styles.sendCirclePressed,
                  ]}
                >
                  <Send
                    color={
                      whatsappStyle
                        ? connected
                          ? '#ffffff'
                          : smileyColor
                        : !connected
                          ? '#64748b'
                          : shell.accentFg
                    }
                    size={whatsappStyle ? 22 : compactDensity ? 17 : 18}
                    strokeWidth={2}
                  />
                </Pressable>
              ) : hasTyped || mediaAugmentsSend || !voiceCaptureEnabled ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Send message"
                  onPress={trySend}
                  disabled={!canSend}
                  style={({ pressed }) => [
                    styles.sendCircle,
                    compactDensity && styles.sendCircleCompact,
                    whatsappStyle && styles.waActionCircle,
                    whatsappStyle && canSend && styles.sendCircleWa,
                    whatsappStyle && !canSend && (darkMode ? styles.waActionCircleDark : styles.waActionCircleLight),
                    canSend && !whatsappStyle && { backgroundColor: shell.accent, borderColor: 'transparent' },
                    !canSend && !whatsappStyle && styles.sendCircleDisabled,
                    pressed && canSend && styles.sendCirclePressed,
                  ]}
                >
                  <Send
                    color={
                      whatsappStyle
                        ? canSend
                          ? '#ffffff'
                          : smileyColor
                        : !canSend
                          ? '#64748b'
                          : shell.accentFg
                    }
                    size={whatsappStyle ? 22 : compactDensity ? 17 : 18}
                    strokeWidth={2}
                  />
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Voice message"
                  accessibilityHint={
                    voiceAccessibilityHint ?? 'Press and hold to record, release to send'
                  }
                  disabled={!connected}
                  {...voiceWebHandlers}
                  style={({ pressed }) => [
                    whatsappStyle && !isRecordingVoice ? styles.waActionCircle : styles.micCircle,
                    whatsappStyle &&
                      !isRecordingVoice &&
                      (darkMode ? styles.waActionCircleDark : styles.waActionCircleLight),
                    !whatsappStyle && compactDensity && styles.micCircleCompact,
                    !whatsappStyle && darkMode && styles.micCircleDark,
                    isRecordingVoice && connected && styles.micCircleRecording,
                    isRecordingVoice && connected && whatsappStyle && composerFloatShadow,
                    !connected && !whatsappStyle && styles.micCircleDisabled,
                    (pressed || isRecordingVoice) && connected && styles.micCirclePressed,
                  ]}
                  >
                  <Mic
                    color={
                      isRecordingVoice && connected
                        ? '#ffffff'
                        : whatsappStyle
                          ? connected
                            ? BRAND_ACCENT
                            : smileyColor
                          : !connected
                            ? '#94a3b8'
                            : darkMode
                              ? '#cbd5e1'
                              : '#475569'
                    }
                    size={whatsappStyle ? 22 : compactDensity ? 17 : 18}
                    strokeWidth={2}
                  />
                </Pressable>
              )}
            </View>
          ) : null}
            </View>
            {voiceShowChrome && voiceInline && !compactDensity ? (
              <Text style={[styles.voiceFooterHint, { color: darkMode ? '#94a3b8' : '#64748b' }]}>
                {Platform.OS === 'web'
                  ? 'Drag left on the bar to discard · drag up to lock hands-free'
                  : 'Slide left to discard · slide up to lock hands-free'}
              </Text>
            ) : null}
          </Animated.View>
        </Animated.View>

        {!attachControlled &&
        attachOpen &&
        Boolean(onOpenSmileyPanel && onOpenMediaPicker) ? (
          <Modal transparent animationType="fade" onRequestClose={() => setAttachOpen(false)}>
            <View style={styles.attachMenuRoot}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss"
                style={styles.attachMenuBackdrop}
                onPress={() => setAttachOpen(false)}
              />
              <View
                style={[
                  styles.attachMenuSheet,
                  darkMode && styles.attachMenuSheetDark,
                  {
                    marginBottom: Math.max(insets.bottom, 10) + (compactDensity ? 48 : 56),
                    ...(Platform.OS === 'web' ? { maxWidth: '100%' } : {}),
                  },
                ]}
              >
                <View style={styles.attachMenuGrabber} accessibilityRole="none">
                  <View style={[styles.attachMenuGrabberPill, darkMode && styles.attachMenuGrabberPillDark]} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open emoji, GIF, and sticker picker"
                  onPress={() => {
                    setAttachOpen(false);
                    openSmiley();
                  }}
                  style={({ pressed }) => [
                    styles.attachMenuRow,
                    pressed && (darkMode ? styles.attachMenuRowPressedDark : styles.attachMenuRowPressed),
                  ]}
                >
                  <Smile color={smileyColor} size={22} strokeWidth={2} />
                  <View style={styles.attachMenuTextCol}>
                    <Text style={[styles.attachMenuTitle, darkMode && styles.attachMenuTitleDark]}>
                      Stickers & emoji
                    </Text>
                    <Text style={[styles.attachMenuSub, darkMode && styles.attachMenuSubDark]}>
                      GIFs, stickers, Rivenn panel
                    </Text>
                  </View>
                </Pressable>
                <View style={[styles.attachMenuDivider, darkMode && styles.attachMenuDividerDark]} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add photo or video"
                  onPress={() => {
                    setAttachOpen(false);
                    openMediaPicker();
                  }}
                  style={({ pressed }) => [
                    styles.attachMenuRow,
                    pressed && (darkMode ? styles.attachMenuRowPressedDark : styles.attachMenuRowPressed),
                  ]}
                >
                  <ImagePlus color={smileyColor} size={22} strokeWidth={2} />
                  <View style={styles.attachMenuTextCol}>
                    <Text style={[styles.attachMenuTitle, darkMode && styles.attachMenuTitleDark]}>
                      Photos & videos
                    </Text>
                    <Text style={[styles.attachMenuSub, darkMode && styles.attachMenuSubDark]}>
                      Gallery or camera
                    </Text>
                  </View>
                </Pressable>
              </View>
            </View>
          </Modal>
        ) : null}

        <Modal
          visible={fullScreenComposerOpen}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={closeFullScreenComposer}
        >
          <SafeAreaView
            style={[
              styles.fullScreenRoot,
              { backgroundColor: darkMode ? '#000000' : CHAT_TILE_BASE_COLOR },
            ]}
            edges={['top', 'left', 'right', 'bottom']}
          >
            <KeyboardAvoidingView
              style={styles.fullScreenFlex}
              behavior={chatKeyboardAvoidingBehavior()}
              keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
            >
              <View
                style={[
                  styles.fullScreenHeader,
                  {
                    borderBottomColor: darkMode ? 'rgba(148, 163, 184, 0.2)' : 'rgba(15, 23, 42, 0.08)',
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close editor"
                  onPress={closeFullScreenComposer}
                  hitSlop={10}
                  style={({ pressed }) => [
                    styles.fullScreenHeaderBtn,
                    pressed && styles.hitPressed,
                  ]}
                >
                  <X color={darkMode ? '#e2e8f0' : '#334155'} size={22} strokeWidth={2.2} />
                </Pressable>
                <Text style={[styles.fullScreenTitle, { color: darkMode ? '#f1f5f9' : '#0f172a' }]}>
                  Message
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Send message"
                  onPress={trySendFromFullScreen}
                  disabled={!canSend}
                  style={({ pressed }) => [
                    styles.fullScreenSendBtn,
                    canSend && { backgroundColor: shell.accent },
                    !canSend && styles.sendCircleDisabled,
                    pressed && canSend && styles.sendCirclePressed,
                  ]}
                >
                  <Send color={canSend ? shell.accentFg : '#64748b'} size={18} strokeWidth={2} />
                </Pressable>
              </View>

              {replyTarget ? (
                <View
                  style={[
                    styles.fullScreenReplyPad,
                    {
                      backgroundColor: darkMode ? 'rgba(26, 26, 26, 0.96)' : 'rgba(255, 255, 255, 0.94)',
                      borderColor: shell.borderSubtle,
                    },
                  ]}
                >
                  <ReplyPreviewComposer target={replyTarget} onClear={() => onClearReply?.()} />
                </View>
              ) : null}

              <View style={styles.fullScreenInputWrap}>
                {useLiveOverlay ? (
                  <View
                    style={[
                      styles.fullScreenRichOverlay,
                      { pointerEvents: 'none' },
                    ]}
                  >
                    <ComposerDraftOverlay
                      text={value}
                      emojiSize={COMPOSER_INLINE_EMOJI_PX}
                      textStyle={[
                        styles.fullScreenOverlayText,
                        darkMode && styles.richOverlayDark,
                      ]}
                      multiline
                    />
                  </View>
                ) : null}
                <TextInput
                  ref={fullScreenInputRef}
                  style={[
                    styles.fullScreenInput,
                    useLiveOverlay
                      ? styles.textInputTransparent
                      : { color: darkMode ? '#f1f5f9' : ICON },
                    Platform.OS === 'web'
                      ? ({
                          outlineStyle: 'none',
                          outlineWidth: 0,
                        } as TextStyle)
                      : null,
                  ]}
                  value={composerInputValue}
                  onChangeText={handleComposerChange}
                  placeholder={useLiveOverlay ? '' : fieldHint}
                  placeholderTextColor={
                    useLiveOverlay
                      ? 'transparent'
                      : darkMode
                        ? '#64748b'
                        : PLACEHOLDER
                  }
                  selectionColor={darkMode ? COMPOSER_ACCENT_DARK : COMPOSER_ACCENT_LIGHT}
                  cursorColor={darkMode ? COMPOSER_ACCENT_DARK : COMPOSER_ACCENT_LIGHT}
                  editable={connected}
                  multiline
                  scrollEnabled
                  textAlignVertical="top"
                  maxLength={maxMessageLength}
                  onSubmitEditing={trySendFromFullScreen}
                />
              </View>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  footer: {
    paddingHorizontal: 0,
    paddingTop: 8,
    paddingBottom: 4,
    backgroundColor: 'transparent',
  },
  footerCompact: {
    paddingTop: 0,
    paddingBottom: 0,
  },
  replyPad: {
    marginHorizontal: 10,
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  replyPadFloating: {
    marginHorizontal: 4,
    borderWidth: 0,
  },
  commandMenu: {
    marginHorizontal: 12,
    marginBottom: 6,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.5)',
    backgroundColor: '#f8fafc',
  },
  commandMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.35)',
  },
  commandMenuItemPressed: {
    backgroundColor: 'rgba(226, 232, 240, 0.7)',
  },
  commandMenuDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  commandMenuTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  commandMenuTitle: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '800',
  },
  commandMenuDescription: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  commandMenuCmd: {
    color: '#1e293b',
    fontSize: 12,
    fontWeight: '800',
  },
  commandMenuEmpty: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  commandMenuEmptyText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  mentionMenu: {
    marginHorizontal: 12,
    marginBottom: 6,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    maxHeight: 240,
  },
  mentionMenuLight: {
    borderColor: 'rgba(148, 163, 184, 0.5)',
    backgroundColor: '#f8fafc',
  },
  mentionMenuDark: {
    borderColor: 'rgba(255, 255, 255, 0.1)',
    backgroundColor: 'rgba(26, 26, 26, 0.98)',
  },
  mentionScroll: {
    maxHeight: 200,
  },
  mentionScrollContent: {
    paddingBottom: 4,
  },
  mentionLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  mentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.35)',
  },
  mentionRowLight: {},
  mentionRowDark: {
    borderBottomColor: 'rgba(148, 163, 184, 0.22)',
  },
  mentionRowPressedLight: {
    backgroundColor: 'rgba(226, 232, 240, 0.7)',
  },
  mentionRowPressedDark: {
    backgroundColor: 'rgba(51, 65, 85, 0.55)',
  },
  mentionAvatarImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  mentionAvatarPh: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mentionAvatarPhText: {
    fontSize: 15,
    fontWeight: '800',
  },
  mentionTextCol: {
    flex: 1,
    minWidth: 0,
  },
  mentionTitle: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '700',
  },
  mentionTitleDark: {
    color: '#f1f5f9',
  },
  mentionSub: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  mentionSubDark: {
    color: '#94a3b8',
  },
  mentionMeta: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  mentionMetaDark: {
    color: '#94a3b8',
  },
  mentionErr: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '600',
  },
  mentionErrDark: {
    color: '#fca5a5',
  },
  mentionEmptyPad: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pill: {
    marginHorizontal: Platform.OS === 'web' ? 0 : 8,
    marginTop: 4,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    width: '100%',
    gap: 8,
    minHeight: 50,
    paddingLeft: 8,
    paddingRight: 8,
    paddingVertical: 6,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillCompact: {
    marginHorizontal: 2,
    marginTop: 0,
    marginBottom: 0,
    minHeight: 44,
    paddingLeft: 4,
    paddingRight: 4,
    paddingVertical: 2,
    borderRadius: 20,
    gap: 2,
  },
  pillFloating: {
    marginTop: 0,
    marginBottom: Platform.OS === 'web' ? 6 : 0,
    alignSelf: 'center',
    maxWidth: '100%',
    width: '100%',
  },
  composerRowWrap: {
    width: '100%',
  },
  waComposerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    width: '100%',
    gap: 6,
    paddingHorizontal: Platform.OS === 'web' ? 2 : 0,
    backgroundColor: 'transparent',
  },
  waPillWrap: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'transparent',
  },
  /**
   * iOS/web only: shadow lives on the wrapper because the pill uses overflow:hidden
   * (which clips its own iOS shadow). Android elevation on a transparent wrapper
   * paints a gray slab — so Android gets elevation on the pill itself instead.
   */
  waPillWrapShadow: {
    borderRadius: 9999,
    backgroundColor: 'transparent',
    ...(Platform.OS === 'android' ? {} : composerFloatShadow),
  },
  pillTallAlign: {
    alignItems: 'flex-end',
  },
  waPill: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    ...(Platform.OS === 'android' ? { elevation: 6, shadowColor: '#0f172a' } : {}),
    marginHorizontal: 0,
    marginTop: 0,
    marginBottom: 0,
    borderRadius: 9999,
    overflow: 'hidden',
    paddingLeft: 4,
    paddingRight: 6,
    gap: 0,
    alignSelf: 'stretch',
    width: undefined,
  },
  waPillLight: {
    backgroundColor: '#ffffff',
    borderWidth: 0,
  },
  waPillDark: {
    backgroundColor: '#1a1a1a',
    borderWidth: 0,
  },
  waIconBtn: {
    width: 42,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waIconBtnInsidePill: {
    width: 38,
    height: 42,
    marginRight: -2,
  },
  waRightSlotInline: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  waActionCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
    ...composerFloatShadow,
  },
  waActionCircleLight: {
    backgroundColor: '#ffffff',
  },
  waActionCircleDark: {
    backgroundColor: '#1a1a1a',
  },
  pillWeb: {
    /** Fill available footer width so it adapts across browser sizes. */
    width: '100%',
    marginHorizontal: 0,
    maxWidth: '100%',
  },
  pillWebCompact: {
    marginHorizontal: 0,
  },
  pillLight: {
    backgroundColor: '#ffffff',
    borderColor: 'rgba(15, 23, 42, 0.12)',
  },
  pillDark: {
    backgroundColor: 'rgba(30, 30, 32, 0.98)',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  pillNoShadow: {
    boxShadow: 'none',
    elevation: 0,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    shadowColor: 'transparent',
  },
  smileyBtn: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 0,
  },
  smileyBtnCompact: {
    width: 34,
    height: 38,
  },
  inlineEmojiBtn: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  attachBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  attachBtnCompact: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  hitDisabled: {
    opacity: 0.55,
  },
  hitPressed: {
    opacity: 0.65,
  },
  inputShell: {
    flex: 1,
    minWidth: 0,
    position: 'relative',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: 'transparent',
    borderWidth: 0,
    overflow: 'hidden',
  },
  inputShellCompact: {
    borderRadius: 16,
  },
  inputShellSingleLine: {
    justifyContent: 'center',
  },
  richOverlay: {
    ...StyleSheet.absoluteFillObject,
    paddingLeft: 12,
    justifyContent: 'center',
  },
  richOverlayText: {
    fontSize: 15,
    lineHeight: 20,
    color: ICON,
  },
  richOverlayDark: {
    color: '#f1f5f9',
  },
  emojiDraftRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 0,
    minHeight: 20,
  },
  richPlaceholder: {
    color: PLACEHOLDER,
  },
  richPlaceholderDark: {
    color: '#64748b',
  },
  richBold: { fontWeight: '800' },
  richItalic: { fontStyle: 'italic' },
  richStrike: { textDecorationLine: 'line-through' },
  richMono: { fontFamily: 'monospace' },
  inputShellDark: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  expandComposerBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 5,
    padding: 4,
  },
  fullScreenRoot: {
    flex: 1,
  },
  fullScreenFlex: {
    flex: 1,
  },
  fullScreenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fullScreenHeaderBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullScreenTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
  },
  fullScreenSendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullScreenReplyPad: {
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fullScreenInputWrap: {
    flex: 1,
    position: 'relative',
  },
  fullScreenRichOverlay: {
    ...StyleSheet.absoluteFillObject,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
  },
  fullScreenOverlayText: {
    fontSize: 17,
    lineHeight: 24,
    color: ICON,
  },
  fullScreenInput: {
    flex: 1,
    fontSize: 17,
    lineHeight: 24,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    color: ICON,
    paddingLeft: 12,
    margin: 0,
    backgroundColor: 'transparent',
  },
  textInputTransparent: {
    color: 'transparent',
    ...(Platform.OS === 'android'
      ? ({
          textShadowColor: 'rgba(0,0,0,0)',
          textShadowOffset: { width: 0, height: 0 },
          textShadowRadius: 0,
          // Prevent Android from painting raw markdown through the field.
          backgroundColor: 'transparent',
        } as TextStyle)
      : null),
  },
  textInputNativeLight: {
    color: ICON,
  },
  textInputNativeDark: {
    color: '#f1f5f9',
  },
  textInputAndroid: {
    includeFontPadding: false,
  },
  commandInside: {
    position: 'absolute',
    right: 8,
    top: 0,
    bottom: 0,
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  commandInsideActive: {
    backgroundColor: 'rgba(51, 144, 236, 0.14)',
  },
  commandSlashText: {
    color: '#475569',
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 20,
    marginTop: -1,
  },
  commandSlashTextActive: {
    color: '#0f62c9',
  },
  commandSlashTextDisabled: {
    color: '#94a3b8',
  },
  rightSlot: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightSlotCompact: {
    width: 40,
    height: 40,
  },
  micCircleCompact: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  micCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(241, 245, 249, 0.95)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCircleDark: {
    backgroundColor: 'rgba(51, 65, 85, 0.45)',
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  micCircleRecording: {
    backgroundColor: '#b91c1c',
    borderColor: 'transparent',
  },
  micCircleDisabled: {
    backgroundColor: '#e2e8f0',
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  micCirclePressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
  },
  sendCircleCompact: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  sendCircleWa: {
    backgroundColor: BRAND_ACCENT,
  },
  sendCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#229ED9',
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleDark: {
    backgroundColor: '#f1f5f9',
    borderColor: 'rgba(241, 245, 249, 0.35)',
  },
  sendCircleDisabled: {
    backgroundColor: '#cbd5e1',
    borderColor: 'rgba(148, 163, 184, 0.4)',
  },
  sendCirclePressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
  textInputVoiceHidden: {
    opacity: 0,
  },
  voiceLockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginBottom: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(14, 165, 233, 0.08)',
  },
  voiceLockText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  voiceCancelHint: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 4,
    marginHorizontal: 12,
  },
  voiceInlineOverlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    width: '100%',
    paddingLeft: 4,
    paddingRight: 6,
    gap: 6,
  },
  /** Fills space right of trash; timer + sticks + controls are centered as a group. */
  voiceCenterCluster: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 2,
  },
  /** Timer + stick waveform (compact strip, sticks align after timer). */
  voiceMeterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '78%',
  },
  voiceStickHost: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 52,
    maxWidth: 200,
    alignSelf: 'stretch',
    justifyContent: 'flex-start',
  },
  voiceTimerText: {
    flexShrink: 0,
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  voiceInlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 4,
  },
  voiceTrashBtn: {
    flexShrink: 0,
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
  },
  voiceTrashBtnDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  voiceIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
  },
  voiceIconBtnDark: {
    backgroundColor: 'rgba(51, 65, 85, 0.55)',
  },
  voiceStopBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceFooterHint: {
    marginTop: 2,
    marginBottom: 2,
    marginHorizontal: 12,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 14,
  },
  attachMenuRoot: {
    flex: 1,
    flexDirection: 'column',
    justifyContent: 'flex-end',
    alignItems: 'stretch',
    width: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
  attachMenuBackdrop: {
    flex: 1,
    width: '100%',
  },
  /** Full-width bottom sheet (Telegram-like); no floating side gutters. */
  attachMenuSheet: {
    alignSelf: 'stretch',
    width: '100%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.28)',
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0 -8px 36px rgba(15, 23, 42, 0.12)',
        }
      : {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.1,
          shadowRadius: 16,
          elevation: 14,
        }),
  },
  attachMenuSheetDark: {
    backgroundColor: '#1a1a1a',
    borderColor: 'rgba(255, 255, 255, 0.1)',
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0 -8px 40px rgba(0, 0, 0, 0.35)',
        }
      : {}),
  },
  attachMenuGrabber: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  attachMenuGrabberPill: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(148, 163, 184, 0.45)',
  },
  attachMenuGrabberPillDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
  },
  attachMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    backgroundColor: 'transparent',
  },
  attachMenuRowPressed: {
    backgroundColor: 'rgba(226, 232, 240, 0.65)',
  },
  attachMenuRowPressedDark: {
    backgroundColor: 'rgba(51, 65, 85, 0.55)',
  },
  attachMenuTextCol: {
    flex: 1,
    minWidth: 0,
  },
  attachMenuTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  attachMenuTitleDark: {
    color: '#f1f5f9',
  },
  attachMenuSub: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  attachMenuSubDark: {
    color: '#94a3b8',
  },
  attachMenuDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
    marginHorizontal: 0,
  },
  attachMenuDividerDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.22)',
  },
});
