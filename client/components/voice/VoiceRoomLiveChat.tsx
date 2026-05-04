import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useAuthStore } from '../../hooks/useAuthStore';
import { ensureSession, setMemoryAccessToken } from '../../lib/circleSession';
import {
  joinVoiceSignalingRoom,
  sendVoiceRoomChat,
  subscribeVoiceRoomChat,
  type VoiceRoomChatMessage,
} from '../../lib/voiceRoomSignaling';

type Props = {
  signalingRoomId: string;
  inviteLocaleZh?: boolean;
};

function shortParticipantLabel(userId: string): string {
  const u = String(userId || '').trim();
  if (!u) return '?';
  return u.length <= 20 ? u : `${u.slice(0, 18)}`;
}

export default function VoiceRoomLiveChat({ signalingRoomId, inviteLocaleZh }: Props) {
  const { theme, mode } = useShellTheme();
  const { session } = useAuthStore();
  const selfId = session?.userId ?? '';
  const scrollRef = useRef<ScrollView>(null);
  const [messages, setMessages] = useState<VoiceRoomChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendHint, setSendHint] = useState<string | null>(null);

  const listSurfaceStyle = React.useMemo(
    () => ({
      backgroundColor: theme.surfaceAlt,
      borderColor: theme.borderSubtle,
    }),
    [theme.surfaceAlt, theme.borderSubtle]
  );

  const labels = inviteLocaleZh
    ? { title: '实时聊天', placeholder: '说点什么…', send: '发送' }
    : { title: 'Live chat', placeholder: 'Message the room…', send: 'Send' };

  useEffect(() => {
    if (!selfId || !signalingRoomId) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    void (async () => {
      const s = await ensureSession();
      if (cancelled) return;
      setMemoryAccessToken(s.accessToken ?? null);

      try {
        await joinVoiceSignalingRoom(selfId, signalingRoomId, s.accessToken);
      } catch (e) {
        console.warn('[voice-room-chat] signaling join', e);
      }

      if (cancelled) return;

      unsubscribe = subscribeVoiceRoomChat(
        selfId,
        (msg) => {
          if (msg.roomId !== signalingRoomId) return;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        },
        s.accessToken
      );
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [selfId, signalingRoomId]);

  useEffect(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  }, [messages.length]);

  useEffect(() => {
    if (!sendHint) return;
    const id = setTimeout(() => setSendHint(null), 4000);
    return () => clearTimeout(id);
  }, [sendHint]);

  const onSend = useCallback(async () => {
    const t = draft.trim();
    if (!t || !selfId || sending) return;
    setSending(true);
    setSendHint(null);
    try {
      const s = await ensureSession();
      setMemoryAccessToken(s.accessToken ?? null);
      await joinVoiceSignalingRoom(selfId, signalingRoomId, s.accessToken);
      const posted = await sendVoiceRoomChat(selfId, signalingRoomId, t, s.accessToken);
      setDraft('');
      setMessages((prev) => (prev.some((m) => m.id === posted.id) ? prev : [...prev, posted]));
    } catch (e) {
      console.warn('[voice-room-chat] send', e);
      const code = e instanceof Error ? e.message : 'chat_send_failed';
      const human =
        code === 'not_in_room'
          ? inviteLocaleZh
            ? '未加入房间，请稍后重试。'
            : 'Not connected to the room yet. Try again.'
          : code === 'chat_ack_timeout'
            ? inviteLocaleZh
              ? '发送超时，请检查网络。'
              : 'Send timed out. Check your connection.'
            : code === 'voice_socket_connect_timeout'
              ? inviteLocaleZh
                ? '实时连接超时。'
                : 'Could not reach live server.'
              : inviteLocaleZh
                ? '发送失败，请重试。'
                : 'Could not send. Try again.';
      setSendHint(human);
    } finally {
      setSending(false);
    }
  }, [draft, selfId, sending, signalingRoomId, inviteLocaleZh]);

  if (!selfId) return null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.outer, { borderTopColor: theme.borderSubtle }]}
    >
      <Text style={[styles.title, { color: theme.roomsTitle }]}>{labels.title}</Text>
      {sendHint ? (
        <Text style={[styles.hintBanner, { color: theme.errorText }]}>{sendHint}</Text>
      ) : null}
      <View style={[styles.listWrap, listSurfaceStyle]}>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
        >
          {messages.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textSecondary }]}>
              {inviteLocaleZh ? '暂无消息。开始对话吧。' : 'No messages yet. Say hello.'}
            </Text>
          ) : (
            messages.map((m) => {
              const mine = m.userId === selfId;
              return (
                <View
                  key={m.id}
                  style={[
                    styles.row,
                    mine ? styles.rowMine : styles.rowOther,
                  ]}
                >
                  {!mine ? (
                    <Text style={[styles.meta, { color: theme.accent }]} numberOfLines={1}>
                      {shortParticipantLabel(m.userId)}
                    </Text>
                  ) : null}
                  <View
                    style={[
                      styles.bubble,
                      mine
                        ? { backgroundColor: theme.accent, alignSelf: 'flex-end' }
                        : {
                            backgroundColor:
                              mode === 'dark'
                                ? 'rgba(255, 255, 255, 0.12)'
                                : 'rgba(15, 23, 42, 0.1)',
                            alignSelf: 'flex-start',
                          },
                    ]}
                  >
                    <Text style={[styles.bubbleText, { color: mine ? theme.accentFg : theme.text }]}>{m.text}</Text>
                  </View>
                </View>
              );
            })
          )
          }
        </ScrollView>
      </View>
      <View style={styles.composerRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={labels.placeholder}
          placeholderTextColor={theme.textSecondary}
          editable={!sending}
          onSubmitEditing={() => void onSend()}
          returnKeyType="send"
          style={[
            styles.input,
            {
              color: theme.text,
              borderColor: mode === 'dark' ? 'rgba(255,255,255,0.16)' : theme.border,
              backgroundColor: mode === 'dark' ? 'rgba(255,255,255,0.08)' : theme.surfaceAlt,
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          disabled={sending || !draft.trim()}
          style={({ pressed }) => [
            styles.sendBtn,
            { backgroundColor: theme.accent, opacity: sending || !draft.trim() ? 0.45 : pressed ? 0.88 : 1 },
          ]}
          onPress={() => void onSend()}
        >
          <Text style={[styles.sendBtnText, { color: theme.accentFg }]}>
            {sending ? '…' : labels.send}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    minHeight: 160,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxHeight: Platform.OS === 'web' ? 320 : undefined,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
    marginBottom: 8,
  },
  hintBanner: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    paddingVertical: 4,
  },
  listWrap: {
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    minHeight: 120,
    maxHeight: Platform.OS === 'web' ? 240 : 260,
  },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 12, paddingVertical: 12, paddingBottom: 16 },
  empty: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
    paddingHorizontal: 8,
  },
  row: { marginBottom: 10 },
  rowMine: { alignItems: 'flex-end' },
  rowOther: { alignItems: 'flex-start' },
  meta: { fontSize: 11, fontWeight: '700', marginBottom: 4, maxWidth: '92%' },
  bubble: {
    maxWidth: '92%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  input: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'web' ? 10 : 8,
    fontSize: 14,
    minHeight: 42,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  sendBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    minWidth: 72,
    alignItems: 'center',
  },
  sendBtnText: { fontWeight: '800', fontSize: 13 },
});
