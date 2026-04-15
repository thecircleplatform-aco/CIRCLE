import { Mic, Plus, Send } from 'lucide-react-native';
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
  Keyboard,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  Text,
  type PointerEvent,
  StyleSheet,
  TextInput,
  type TextInputContentSizeChangeEventData,
  type TextInputKeyPressEventData,
  View,
} from 'react-native';

import type { ReplyTarget } from '../lib/replyTypes';
import { ReplyPreviewComposer } from './quickReply/ReplyPreviewComposer';

const MIN_INPUT_H = 44;
const MAX_INPUT_H = 120;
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
    description: 'Live circle updates, analytics, and chart-style summaries',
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

const pillShadowWeb = {
  boxShadow:
    '0 8px 28px rgba(15, 23, 42, 0.08), 0 2px 10px rgba(15, 23, 42, 0.06), 0 0 0 1px rgba(15, 23, 42, 0.06) inset',
} as const;

const pillShadowNative = {
  shadowColor: '#0f172a',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.08,
  shadowRadius: 12,
  elevation: 4,
} as const;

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
  onOpenTools?: () => void;
  onStickerPress?: () => void;
  onVoicePressIn?: () => void;
  onVoicePressOut?: () => void;
  isRecordingVoice?: boolean;
  maxLength?: number;
  /** @deprecated Unused in slim bar */
  onOpenVoiceRooms?: () => void;
  /** Long-press the + button */
  onCommunityContextPress?: () => void;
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
      onOpenTools,
      onStickerPress,
      onVoicePressIn,
      onVoicePressOut,
      isRecordingVoice = false,
      maxLength: maxMessageLength = 2000,
      onOpenVoiceRooms: _onOpenVoiceRooms,
      onCommunityContextPress,
    },
    ref
  ) {
    const inputRef = useRef<TextInput>(null);
    const [inputHeight, setInputHeight] = useState(MIN_INPUT_H);
    const [commandMenuOpen, setCommandMenuOpen] = useState(false);
    const hasTyped = value.trim().length > 0;
    const canSend = connected && hasTyped;
    const leadingValue = value.trimStart();
    const commandHead = leadingValue.split(/\s+/)[0]?.toLowerCase() || '';
    const commandMode = connected && commandHead.startsWith('/');
    const showSlashMenu = connected && (commandMenuOpen || commandMode);
    const filteredCommands = useMemo(() => {
      if (!commandMode) return SLASH_COMMANDS;
      return SLASH_COMMANDS.filter((item) => item.command.startsWith(commandHead));
    }, [commandMode, commandHead]);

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
      (e: NativeSyntheticEvent<TextInputContentSizeChangeEventData>) => {
        const h = e.nativeEvent.contentSize.height;
        const padded = Math.ceil(h + INPUT_PAD_V * 2);
        setInputHeight(Math.min(MAX_INPUT_H, Math.max(MIN_INPUT_H, padded)));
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

    const openTools = useCallback(() => {
      onOpenTools?.();
    }, [onOpenTools]);

    const openCommunityFromPlus = useCallback(() => {
      Keyboard.dismiss();
      inputRef.current?.blur();
      onCommunityContextPress?.();
    }, [onCommunityContextPress]);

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
          ? ({ minHeight: 20 } as const)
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

    const plusColor = !connected ? '#94a3b8' : darkMode ? '#94a3b8' : ICON_MUTED;
    const emojiColor = !connected ? '#94a3b8' : darkMode ? '#94a3b8' : ICON_MUTED;

    return (
      <View style={styles.footer} pointerEvents="box-none">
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
            darkMode ? styles.pillSolidDark : styles.pillSolid,
            Platform.OS === 'web' ? pillShadowWeb : pillShadowNative,
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Attachments"
            accessibilityHint={
              onCommunityContextPress
                ? 'Opens attachments. Long press for community dashboard.'
                : 'Opens attachments'
            }
            onPress={openTools}
            onLongPress={onCommunityContextPress ? openCommunityFromPlus : undefined}
            delayLongPress={400}
            disabled={!connected}
            hitSlop={6}
            style={({ pressed }) => [
              styles.plusBtn,
              !connected && styles.hitDisabled,
              pressed && connected && styles.hitPressed,
            ]}
          >
            <Plus color={plusColor} size={26} strokeWidth={2.2} />
          </Pressable>

          <View
            style={[
              styles.inputShell,
              {
                minHeight: MIN_INPUT_H,
                maxHeight: MAX_INPUT_H,
                height: inputHeight,
              },
              darkMode && styles.inputShellDark,
            ]}
          >
            <TextInput
              ref={inputRef}
              style={[
                styles.textInput,
                { paddingRight: COMMAND_INSET },
                inputWeb,
                darkMode && styles.textInputDark,
              ]}
              value={value}
              onChangeText={onChangeText}
              placeholder="Message..."
              placeholderTextColor={darkMode ? '#64748b' : PLACEHOLDER}
              selectionColor={TELEGRAM_BLUE}
              cursorColor={TELEGRAM_BLUE}
              editable={connected}
              multiline
              submitBehavior="submit"
              enterKeyHint="send"
              scrollEnabled={inputHeight >= MAX_INPUT_H - 2}
              maxLength={maxMessageLength}
              onContentSizeChange={onContentSizeChange}
              onSubmitEditing={trySend}
              onKeyPress={onWebKeyPress}
              textAlignVertical="top"
            />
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
    paddingTop: 0,
    paddingBottom: 0,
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
    borderRadius: 14,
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
  pill: {
    marginHorizontal: 10,
    marginTop: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 24,
    paddingLeft: 6,
    paddingRight: 6,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e8ecf0',
  },
  pillSolid: {
    backgroundColor: '#ffffff',
  },
  pillSolidDark: {
    backgroundColor: '#2c2c2e',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  plusBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 0,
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
    borderRadius: 20,
    backgroundColor: 'rgba(248, 250, 252, 0.95)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  inputShellDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.65)',
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    color: ICON,
    paddingTop: INPUT_PAD_V,
    paddingBottom: INPUT_PAD_V,
    paddingLeft: 16,
    margin: 0,
    backgroundColor: 'transparent',
    minHeight: MIN_INPUT_H - 2,
  },
  textInputDark: {
    color: '#f1f5f9',
  },
  commandInside: {
    position: 'absolute',
    right: 4,
    top: 0,
    bottom: 0,
    width: COMMAND_INSET,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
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
    marginBottom: 0,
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
