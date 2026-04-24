import { ImagePlus, Keyboard as KeyboardIcon, Mic, Send, Smile } from 'lucide-react-native';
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
  Image,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Text,
  type PointerEvent,
  StyleSheet,
  TextInput,
  type TextInputContentSizeChangeEventData,
  type TextInputKeyPressEventData,
  type TextInputSelectionChangeEventData,
  View,
} from 'react-native';

import { discoverUsersForDmApi, type DiscoverableDmUser } from '../lib/circleSpacesApi';
import { getActiveMention, mentionDisplayToken, type MentionRange } from '../lib/chatMentionUtils';
import type { ReplyTarget } from '../lib/replyTypes';
import { avatarStyleForGender } from '../lib/userGender';
import { ReplyPreviewComposer } from './quickReply/ReplyPreviewComposer';
import { parseInlineRichText } from '../src/shared/composer/richText';

const MIN_INPUT_H = 44;
const MAX_INPUT_H = 44;
const INPUT_PAD_V = 10;
const ICON = '#1a1a1a';
const ICON_MUTED = '#8D959E';
const PLACEHOLDER = '#8696a0';
const TELEGRAM_BLUE = '#3390EC';
const COMMAND_INSET = 44;

const SLASH_COMMANDS = [
  {
    key: 'eddie',
    command: '/eddie',
    title: 'Eddie Companion',
    description: 'Open the smiley panel → Eddie for chat-aware coaching; /eddie for live circle metrics',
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
  /** Opens the in-app emoji / GIF / sticker panel (Telegram-style). */
  onOpenSmileyPanel?: () => void;
  /** Opens photo/video picker (gallery + camera preview). */
  onOpenMediaPicker?: () => void;
  /** Shown when the accessory panel is open; returns user to the OS keyboard. */
  accessoryOpen?: boolean;
  onCollapseAccessory?: () => void;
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
      onOpenMediaPicker,
      accessoryOpen = false,
      onCollapseAccessory,
      onInputFocus,
      onVoicePressIn,
      onVoicePressOut,
      isRecordingVoice = false,
      maxLength: maxMessageLength = 2000,
      onOpenVoiceRooms: _onOpenVoiceRooms,
      mentionSessionUserId = null,
    },
    ref
  ) {
    const inputRef = useRef<TextInput>(null);
    const [inputHeight, setInputHeight] = useState(MIN_INPUT_H);
    const [commandMenuOpen, setCommandMenuOpen] = useState(false);
    const [textSelection, setTextSelection] = useState<{ start: number; end: number }>({
      start: 0,
      end: 0,
    });
    const [mentionRows, setMentionRows] = useState<DiscoverableDmUser[]>([]);
    const [mentionBusy, setMentionBusy] = useState(false);
    const [mentionErr, setMentionErr] = useState<string | null>(null);
    const mentionReqId = useRef(0);
    const activeMentionRef = useRef<MentionRange | null>(null);
    const hasTyped = value.trim().length > 0;
    const richSegments = useMemo(() => parseInlineRichText(value), [value]);
    const showInlineSlashButton = false;
    const canSend = connected && hasTyped;
    const leadingValue = value.trimStart();
    const commandHead = leadingValue.split(/\s+/)[0]?.toLowerCase() || '';
    const commandMode = connected && commandHead.startsWith('/');
    const showSlashMenu = connected && (commandMenuOpen || commandMode);
    const filteredCommands = useMemo(() => {
      if (!commandMode) return SLASH_COMMANDS;
      return SLASH_COMMANDS.filter((item) => item.command.startsWith(commandHead));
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
      }),
      []
    );

    useEffect(() => {
      if (value === '') setInputHeight(MIN_INPUT_H);
    }, [value]);

    const onContentSizeChange = useCallback(
      (_e: NativeSyntheticEvent<TextInputContentSizeChangeEventData>) => {
        // Keep composer height stable and professional across platforms.
        setInputHeight(MIN_INPUT_H);
      },
      []
    );

    const trySend = useCallback(() => {
      if (!connected || !value.trim()) return;
      onSend();
    }, [connected, value, onSend]);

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

    const inputWeb = useMemo(
      () =>
        Platform.OS === 'web'
          ? ({
              minHeight: 20,
              borderWidth: 0,
              outlineStyle: 'none',
              outlineWidth: 0,
              outlineColor: 'transparent',
              boxShadow: 'none',
            } as const)
          : undefined,
      []
    );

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

    const openSmiley = useCallback(() => {
      if (!connected) return;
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

    return (
      <View style={styles.footer} pointerEvents="box-none">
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
          <View style={styles.replyPad}>
            <ReplyPreviewComposer target={replyTarget} onClear={() => onClearReply?.()} />
          </View>
        ) : null}

        <View
          style={[
            styles.pill,
            darkMode ? styles.pillDark : styles.pillLight,
            Platform.OS === 'web' ? styles.pillShadowWeb : styles.pillShadowNative,
          ]}
        >
          {onOpenSmileyPanel ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                accessoryOpen
                  ? 'Show text keyboard'
                  : 'Open emoji, GIF, and sticker picker'
              }
              onPress={accessoryOpen ? collapseAccessory : openSmiley}
              disabled={!connected}
              hitSlop={6}
              style={({ pressed }) => [
                styles.smileyBtn,
                !connected && styles.hitDisabled,
                pressed && connected && styles.hitPressed,
              ]}
            >
              {accessoryOpen ? (
                <KeyboardIcon color={smileyColor} size={24} strokeWidth={2.2} />
              ) : (
                <Smile color={smileyColor} size={24} strokeWidth={2.2} />
              )}
            </Pressable>
          ) : null}

          {onOpenMediaPicker ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add photo or video"
              onPress={openMediaPicker}
              disabled={!connected}
              hitSlop={6}
              style={({ pressed }) => [
                styles.smileyBtn,
                !connected && styles.hitDisabled,
                pressed && connected && styles.hitPressed,
              ]}
            >
              <ImagePlus color={smileyColor} size={24} strokeWidth={2.2} />
            </Pressable>
          ) : null}

          <View
            style={[
              styles.inputShell,
              {
                minHeight: MIN_INPUT_H,
                maxHeight: MIN_INPUT_H,
                height: MIN_INPUT_H,
              },
              darkMode && styles.inputShellDark,
            ]}
          >
            <Text
              style={[
                styles.richOverlay,
                darkMode && styles.richOverlayDark,
                { paddingRight: showInlineSlashButton ? COMMAND_INSET : 16 },
              ]}
              pointerEvents="none"
            >
              {richSegments.length ? (
                richSegments.map((part, idx) => (
                  <Text
                    key={`${part.text}-${idx}`}
                    style={[
                      part.bold ? styles.richBold : null,
                      part.italic ? styles.richItalic : null,
                      part.strike ? styles.richStrike : null,
                      part.mono ? styles.richMono : null,
                    ]}
                  >
                    {part.text}
                  </Text>
                ))
              ) : (
                <Text style={[styles.richPlaceholder, darkMode && styles.richPlaceholderDark]}>Message...</Text>
              )}
            </Text>
            <TextInput
              ref={inputRef}
              style={[
                styles.textInput,
                { paddingRight: showInlineSlashButton ? COMMAND_INSET : 16 },
                inputWeb,
                styles.textInputTransparent,
              ]}
              underlineColorAndroid="transparent"
              value={value}
              onChangeText={onChangeText}
              onSelectionChange={onTextSelectionChange}
              onFocus={onInputFocus}
              placeholder=""
              placeholderTextColor="transparent"
              selectionColor={TELEGRAM_BLUE}
              cursorColor={TELEGRAM_BLUE}
              editable={connected}
              multiline
              submitBehavior="submit"
              enterKeyHint="send"
              scrollEnabled={false}
              maxLength={maxMessageLength}
              onContentSizeChange={onContentSizeChange}
              onSubmitEditing={trySend}
              onKeyPress={onWebKeyPress}
              textAlignVertical="top"
            />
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

          <View style={styles.rightSlot}>
            {hasTyped ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send message"
                onPress={trySend}
                disabled={!canSend}
                style={({ pressed }) => [
                  styles.sendCircle,
                  !canSend && styles.sendCircleDisabled,
                  pressed && canSend && styles.sendCirclePressed,
                ]}
              >
                <Send color="#ffffff" size={20} strokeWidth={2.2} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Voice message"
                accessibilityHint="Press and hold to record, release to send"
                disabled={!connected}
                {...voiceWebHandlers}
                style={({ pressed }) => [
                  styles.micCircle,
                  isRecordingVoice && connected && styles.micCircleRecording,
                  !connected && styles.micCircleDisabled,
                  (pressed || isRecordingVoice) && connected && styles.micCirclePressed,
                ]}
              >
                <Mic color="#ffffff" size={20} strokeWidth={2.2} />
              </Pressable>
            )}
          </View>
        </View>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  footer: {
    paddingHorizontal: 0,
    paddingTop: 6,
    paddingBottom: 2,
    backgroundColor: 'transparent',
  },
  replyPad: {
    marginHorizontal: 12,
    marginBottom: 2,
    paddingHorizontal: 2,
    paddingTop: 2,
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
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(30, 41, 59, 0.96)',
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
    marginHorizontal: 12,
    marginTop: 0,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    paddingLeft: 6,
    paddingRight: 6,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderColor: 'rgba(15, 23, 42, 0.1)',
  },
  pillDark: {
    backgroundColor: 'rgba(36, 36, 38, 0.94)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  pillShadowWeb: {
    boxShadow: '0 10px 36px rgba(15, 23, 42, 0.16), 0 2px 10px rgba(15, 23, 42, 0.08)',
  },
  pillShadowNative: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 14,
  },
  smileyBtn: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 0,
    marginBottom: 2,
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
    borderRadius: 10,
    backgroundColor: 'transparent',
    borderWidth: 0,
    overflow: 'hidden',
  },
  richOverlay: {
    ...StyleSheet.absoluteFillObject,
    paddingTop: INPUT_PAD_V,
    paddingBottom: INPUT_PAD_V,
    paddingLeft: 18,
    fontSize: 16,
    lineHeight: 22,
    color: ICON,
  },
  richOverlayDark: {
    color: '#f1f5f9',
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
  textInput: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    color: ICON,
    paddingTop: INPUT_PAD_V,
    paddingBottom: INPUT_PAD_V,
    paddingLeft: 18,
    margin: 0,
    backgroundColor: 'transparent',
    minHeight: MIN_INPUT_H - 2,
  },
  textInputTransparent: {
    color: 'transparent',
  },
  commandInside: {
    position: 'absolute',
    right: 8,
    top: 0,
    bottom: 0,
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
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
    marginBottom: 2,
  },
  micCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: TELEGRAM_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCircleRecording: {
    backgroundColor: '#dc2626',
  },
  micCircleDisabled: {
    backgroundColor: '#94a3b8',
  },
  micCirclePressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
  },
  sendCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: TELEGRAM_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleDisabled: {
    backgroundColor: '#9ca3af',
  },
  sendCirclePressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
  },
});
