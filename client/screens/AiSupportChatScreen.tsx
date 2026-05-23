import * as Crypto from 'expo-crypto';
import { ChevronLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComposerBar } from '../components/chat/ComposerBar';
import { TextBubble } from '../components/chat/TextBubble';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { aiCompanionGeminiStreamRequest, type AiGeminiHistoryTurn } from '../lib/aiCompanionApi';
import { requestAiSupportVoiceComposer } from '../lib/aiSupportVoiceComposerApi';
import { encodeImageUriForGemini } from '../lib/aiCompanionImageEncode';
import {
  loadAiMessages,
  saveAiMessages,
  upsertAiSessionSummary,
  type AiStoredMessage,
} from '../lib/aiCompanionStorage';
import { bubbleMaxLayoutWidth, CHAT_BUBBLE, formatBubbleTime } from '../lib/chatBubbleTheme';
import { ensureSession } from '../lib/circleSession';
import { pickImageAsset } from '../lib/imageSend';
import { resolveShadow } from '../lib/platformShadow';
import { transcribeVoicePayload } from '../lib/voiceStt';
import { captureToBase64Fallback, type VoiceCapturePayload } from '../lib/voiceSend';

export type AiSupportChatScreenProps = {
  sessionId: string;
  onBack: () => void;
};

function StreamCaret({ color }: { color: string }) {
  const op = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(op, { toValue: 0.12, duration: 500, useNativeDriver: true }),
        Animated.timing(op, { toValue: 1, duration: 500, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [op]);
  return (
    <Animated.Text
      style={{ opacity: op, color, fontWeight: '200', fontSize: 18, lineHeight: 22, marginLeft: 1 }}
      accessible={false}
    >
      ▍
    </Animated.Text>
  );
}

/** Light pulse while waiting for the first token (no artificial typing delay). */
function AnimatedWritingRow({ mutedColor }: { mutedColor: string }) {
  const pulse = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 380, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.35, duration: 380, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 26 }}>
      <Animated.Text
        style={{
          fontSize: 16,
          fontWeight: '600',
          fontStyle: 'italic',
          letterSpacing: -0.2,
          lineHeight: 24,
          color: mutedColor,
          opacity: pulse,
        }}
      >
        Writing…
      </Animated.Text>
    </View>
  );
}

function summarizeTitleFromMessages(msgs: AiStoredMessage[]): string {
  for (const m of msgs) {
    if (m.role === 'user') {
      if (m.kind === 'text') {
        const t = m.text.trim();
        if (t) return t.length > 48 ? `${t.slice(0, 45)}…` : t;
      }
      const c = m.kind === 'image' ? (m.caption || '').trim() : '';
      if (c) return c.length > 48 ? `${c.slice(0, 45)}…` : c;
      return 'Photo message';
    }
  }
  return 'AI Support';
}

function buildHistoryBefore(msgs: AiStoredMessage[], endExclusive: number): AiGeminiHistoryTurn[] {
  const slice = msgs.slice(0, endExclusive);
  const out: AiGeminiHistoryTurn[] = [];
  for (const m of slice) {
    if (m.role === 'assistant' && m.kind === 'text') {
      out.push({ role: 'assistant', text: m.text });
    } else if (m.role === 'user' && m.kind === 'text') {
      out.push({ role: 'user', text: m.text });
    } else if (m.role === 'user' && m.kind === 'image') {
      const c = (m.caption || '').trim();
      out.push({ role: 'user', text: c || '[User shared a photo]' });
    }
  }
  return out;
}

export default function AiSupportChatScreen({ sessionId, onBack }: AiSupportChatScreenProps) {
  const insets = useSafeAreaInsets();
  const { mode, theme } = useShellTheme();
  const darkMode = mode === 'dark';
  const { width: windowWidth } = useWindowDimensions();
  const bubbleMax = useMemo(() => bubbleMaxLayoutWidth(windowWidth), [windowWidth]);
  /** Space for floating composer + disclaimer so messages clear the dock. */
  const listBottomReserve = useMemo(() => Math.max(128, 112 + insets.bottom), [insets.bottom]);
  const listRef = useRef<FlatList<AiStoredMessage>>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiStoredMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [voicePolishBusy, setVoicePolishBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Live assistant text while the model streams (null = idle). */
  const [streamCanvas, setStreamCanvas] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const s = await ensureSession();
        if (!alive) return;
        setUserId(s.userId || null);
        const loaded = await loadAiMessages(sessionId);
        if (!alive) return;
        setMessages(loaded);
      } catch {
        if (alive) setError('Could not restore this chat.');
      }
    })();
    return () => {
      alive = false;
    };
  }, [sessionId]);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: false });
    });
  }, []);

  useEffect(() => {
    if (streamCanvas != null) scrollToBottom();
  }, [streamCanvas, scrollToBottom]);

  const persist = useCallback(
    async (next: AiStoredMessage[]) => {
      setMessages(next);
      await saveAiMessages(sessionId, next);
      await upsertAiSessionSummary({
        id: sessionId,
        title: summarizeTitleFromMessages(next),
        updatedAt: Date.now(),
      });
    },
    [sessionId]
  );

  const sendWithOptionalImage = useCallback(
    async (opts: { caption: string; image?: { uri: string; width: number; height: number } | null }) => {
      const uid = userId;
      if (!uid || busy) return;
      const cap = opts.caption.trim();
      const hasImg = Boolean(opts.image);
      if (!cap && !hasImg) return;

      setBusy(true);
      setError(null);
      setStreamCanvas('');

      const userMsg: AiStoredMessage = hasImg
        ? {
            id: Crypto.randomUUID(),
            role: 'user',
            kind: 'image',
            localUri: opts.image!.uri,
            ...(cap ? { caption: cap } : {}),
            createdAt: Date.now(),
          }
        : {
            id: Crypto.randomUUID(),
            role: 'user',
            kind: 'text',
            text: cap,
            createdAt: Date.now(),
          };

      const provisional = [...messages, userMsg];
      await persist(provisional);

      try {
        const history = buildHistoryBefore(provisional, provisional.length - 1);
        let imageBase64: string | undefined;
        let imageMimeType: string | undefined;
        if (hasImg) {
          const enc = await encodeImageUriForGemini(opts.image!.uri, opts.image!.width, opts.image!.height);
          imageBase64 = enc.base64;
          imageMimeType = enc.mimeType;
        }
        const reply = await aiCompanionGeminiStreamRequest({
          userId: uid,
          history,
          message: cap,
          imageBase64,
          imageMimeType,
          intent: 'support',
          onDelta: (t) => setStreamCanvas(t),
        });
        const aiMsg: AiStoredMessage = {
          id: Crypto.randomUUID(),
          role: 'assistant',
          kind: 'text',
          text: reply,
          createdAt: Date.now(),
        };
        await persist([...provisional, aiMsg]);
        setDraft('');
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        await persist(provisional.slice(0, -1));
      } finally {
        setStreamCanvas(null);
        setBusy(false);
      }
    },
    [busy, messages, persist, userId]
  );

  const onSend = useCallback(async () => {
    const cap = draft.trim();
    if (!cap) return;
    await sendWithOptionalImage({ caption: cap, image: null });
  }, [draft, sendWithOptionalImage]);

  const polishVoiceToDraft = useCallback(
    async (payload: VoiceCapturePayload) => {
      const uid = userId;
      if (!uid) return;
      setVoicePolishBusy(true);
      setError(null);
      try {
        let transcript = (await transcribeVoicePayload(payload))?.trim() ?? '';
        let audioBase64: string | undefined;
        let audioMimeType: string | undefined;
        if (!transcript && Platform.OS === 'web') {
          audioBase64 = await captureToBase64Fallback(payload);
          audioMimeType = payload.mimeType;
        }
        if (!transcript && !audioBase64) {
          Alert.alert(
            'No speech detected',
            'Hold the microphone a little longer, speak clearly, or type your question instead.'
          );
          return;
        }
        const cleaned = await requestAiSupportVoiceComposer(uid, {
          transcript: transcript || undefined,
          audioBase64: transcript ? undefined : audioBase64,
          audioMimeType: transcript ? undefined : audioMimeType,
        });
        setDraft((prev) => {
          const p = prev.trim();
          if (!p) return cleaned;
          return `${p} ${cleaned}`;
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setVoicePolishBusy(false);
      }
    },
    [userId]
  );

  const voice = useVoiceRecorder({
    connected: Boolean(userId) && !busy && !voicePolishBusy,
    holdReleaseBehavior: 'send',
    onSendRequested: (p) => void polishVoiceToDraft(p),
  });

  const renderItem = useCallback(
    ({ item }: { item: AiStoredMessage }) => {
      const t = formatBubbleTime(new Date(item.createdAt));
      const outgoing = item.role === 'user';
      const bubbleSkin = outgoing ? styles.bubbleOutgoing : styles.bubbleIncoming;

      if (outgoing && item.kind === 'image') {
        return (
          <View style={styles.outgoingRow}>
            <View style={[styles.bubbleShell, styles.bubbleShellOutgoing]}>
              <View
                style={[
                  styles.bubble,
                  bubbleSkin,
                  bubbleMax ? { maxWidth: bubbleMax } : null,
                  styles.bubbleFlat,
                ]}
              >
                <Image
                  source={{ uri: item.localUri }}
                  style={{
                    width: Math.min(220, bubbleMax - CHAT_BUBBLE.padH * 2),
                    height: 180,
                    borderRadius: 12,
                    backgroundColor: theme.surface,
                  }}
                  resizeMode="cover"
                />
                {item.caption ? (
                  <TextBubble
                    text={item.caption}
                    time={t}
                    isOutgoing
                    edited={false}
                    showInlineMeta={false}
                    textStyle={[styles.bubbleText, styles.bubbleTextOutgoing]}
                    metaIncomingColor={CHAT_BUBBLE.metaIncoming}
                    metaOutgoingColor={CHAT_BUBBLE.metaOutgoing}
                  />
                ) : null}
              </View>
              <View style={[styles.metaRow, styles.metaRowFootOutgoing]}>
                <Text style={[styles.meta, styles.metaOutgoing]}>{t}</Text>
              </View>
            </View>
          </View>
        );
      }

      const body = item.kind === 'text' ? item.text : '';

      if (outgoing) {
        return (
          <View style={styles.outgoingRow}>
            <View style={[styles.bubbleShell, styles.bubbleShellOutgoing]}>
              <View
                style={[
                  styles.bubble,
                  bubbleSkin,
                  bubbleMax ? { maxWidth: bubbleMax } : null,
                  styles.bubbleFlat,
                ]}
              >
                <TextBubble
                  text={body}
                  time={t}
                  isOutgoing
                  edited={false}
                  showInlineMeta={false}
                  textStyle={[styles.bubbleText, styles.bubbleTextOutgoing]}
                  metaIncomingColor={CHAT_BUBBLE.metaIncoming}
                  metaOutgoingColor={CHAT_BUBBLE.metaOutgoing}
                />
              </View>
              <View style={[styles.metaRow, styles.metaRowFootOutgoing]}>
                <Text style={[styles.meta, styles.metaOutgoing]}>{t}</Text>
              </View>
            </View>
          </View>
        );
      }

      return (
        <View style={styles.canvasBlock}>
          <View style={styles.canvasBlockHeader}>
            <View
              style={[
                styles.canvasGem,
                Platform.OS === 'web'
                  ? darkMode
                    ? styles.canvasGemRingWebDark
                    : styles.canvasGemRingWebLight
                  : darkMode
                    ? styles.canvasGemRingNativeDark
                    : styles.canvasGemRingNativeLight,
                { backgroundColor: theme.accent },
              ]}
            >
              <Text style={[styles.canvasGemText, { color: theme.accentFg }]}>✦</Text>
            </View>
            <Text style={[styles.canvasLabel, { color: theme.textSecondary }]}>Circle AI</Text>
          </View>
          <View style={styles.assistantReplyBlock}>
            <Text style={[styles.canvasBody, { color: theme.text }]} selectable>
              {body}
            </Text>
            <Text style={[styles.canvasMeta, { color: theme.textSecondary }]}>{t}</Text>
          </View>
        </View>
      );
    },
    [bubbleMax, darkMode, theme.accent, theme.accentFg, theme.text, theme.textSecondary]
  );

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
    >
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 6),
            borderBottomColor: theme.borderSubtle,
            backgroundColor: theme.surface,
          },
        ]}
      >
        <Pressable onPress={onBack} style={styles.backBtn} accessibilityRole="button">
          <ChevronLeft size={26} color={darkMode ? '#cbd5e1' : '#546274'} strokeWidth={2.2} />
        </Pressable>
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
            AI Support
          </Text>
          <Text style={[styles.headerSub, { color: theme.textSecondary }]} numberOfLines={2}>
            Private help chat · you can type or send a photo
          </Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      {error ? (
        <View style={[styles.errBox, { borderColor: theme.errorBorder, backgroundColor: theme.errorBg }]}>
          <Text style={[styles.errText, { color: theme.errorText }]}>{error}</Text>
          <Pressable onPress={() => setError(null)} hitSlop={10}>
            <Text style={[styles.dismiss, { color: theme.accent }]}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}

      <FlatList
        ref={listRef}
        style={{ flex: 1 }}
        extraData={{ streamCanvas, busy, voicePolishBusy }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: 10,
          paddingBottom: listBottomReserve,
          paddingHorizontal: 4,
          justifyContent: messages.length === 0 ? 'center' : 'flex-end',
        }}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={renderItem}
        onContentSizeChange={messages.length || streamCanvas != null ? scrollToBottom : undefined}
        onLayout={messages.length || streamCanvas != null ? scrollToBottom : undefined}
        ListFooterComponent={
          streamCanvas !== null ? (
            <View style={styles.streamFooterWrap}>
              <View style={styles.canvasBlock}>
                <View style={styles.canvasBlockHeader}>
                  <View
                    style={[
                      styles.canvasGem,
                      Platform.OS === 'web'
                        ? darkMode
                          ? styles.canvasGemRingWebDark
                          : styles.canvasGemRingWebLight
                        : darkMode
                          ? styles.canvasGemRingNativeDark
                          : styles.canvasGemRingNativeLight,
                      { backgroundColor: theme.accent },
                    ]}
                  >
                    <Text style={[styles.canvasGemText, { color: theme.accentFg }]}>✦</Text>
                  </View>
                  <Text style={[styles.canvasLabel, { color: theme.textSecondary }]}>Circle AI</Text>
                </View>
                <View style={styles.assistantReplyBlock}>
                  {streamCanvas.length === 0 ? (
                    <AnimatedWritingRow mutedColor={theme.textSecondary} />
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', width: '100%', gap: 2 }}>
                      <Text
                        style={[styles.canvasBody, { color: theme.text, flexShrink: 1 }]}
                        selectable
                      >
                        {streamCanvas}
                      </Text>
                      {busy ? <StreamCaret color={theme.textSecondary} /> : null}
                    </View>
                  )}
                </View>
              </View>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              No messages yet. Ask anything about Circle — we personalize answers for your account.
            </Text>
          </View>
        }
      />

      <View
        style={[
          styles.footerDock,
          {
            paddingBottom: Math.max(insets.bottom, 10),
          },
        ]}
        pointerEvents="box-none"
      >
        <View
          style={[
            styles.floatingComposerCard,
            {
              backgroundColor: darkMode ? 'rgba(30, 41, 59, 0.94)' : theme.surface,
              borderColor: darkMode ? 'rgba(148, 163, 184, 0.22)' : theme.borderSubtle,
            },
            Platform.OS === 'web'
              ? darkMode
                ? styles.floatingComposerShadowWebDark
                : styles.floatingComposerShadowWebLight
              : darkMode
                ? styles.floatingComposerShadowNativeDark
                : styles.floatingComposerShadowNativeLight,
          ]}
        >
          {voicePolishBusy ? (
            <View style={styles.thinking}>
              <ActivityIndicator color={theme.accent} />
              <Text style={{ color: theme.textSecondary, fontWeight: '700', fontSize: 12 }}>
                Transcribing voice…
              </Text>
            </View>
          ) : busy && streamCanvas === null ? (
            <View style={styles.thinking}>
              <ActivityIndicator color={theme.accent} />
              <Text style={{ color: theme.textSecondary, fontWeight: '700', fontSize: 13 }}>Thinking…</Text>
            </View>
          ) : null}
          <ComposerBar
            value={draft}
            onChangeText={setDraft}
            onSend={() => void onSend()}
            connected={Boolean(userId) && !busy && !voicePolishBusy}
            darkMode={darkMode}
            compactDensity
            typingAccentGlow
            voiceAccessibilityHint="Hold to speak, release to transcribe and clean up with AI."
            accessoryOpen={false}
            onOpenMediaPicker={() => {
              Keyboard.dismiss();
              void (async () => {
                try {
                  const picked = await pickImageAsset('library');
                  if (!picked) return;
                  await sendWithOptionalImage({ caption: draft.trim(), image: picked });
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                }
              })();
            }}
            onVoicePressIn={voice.onMicPressIn}
            onVoicePressOut={voice.onMicPressOut}
            isRecordingVoice={voice.phase === 'recording' || voice.phase === 'paused'}
            voiceInline={voice}
            maxLength={4000}
            mentionSessionUserId={null}
          />
        </View>
        <Text style={[styles.aiDisclaimer, { color: theme.textMuted }]}>
          Circle AI can make mistakes. Double-check important steps in the app.
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 8,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 8 },
  headerBody: { flex: 1, minWidth: 0, paddingHorizontal: 4 },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  headerSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  headerSpacer: { width: 34 },
  empty: { paddingHorizontal: 28, paddingTop: 56, alignItems: 'center' },
  emptyText: { fontSize: 14, fontWeight: '600', lineHeight: 21, textAlign: 'center' },
  errBox: {
    marginHorizontal: 12,
    marginTop: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  errText: { fontWeight: '700', fontSize: 13 },
  dismiss: { fontWeight: '800', fontSize: 13 },
  footerDock: {
    paddingHorizontal: 12,
    paddingTop: 8,
    backgroundColor: 'transparent',
    borderTopWidth: 0,
  },
  floatingComposerCard: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  floatingComposerShadowWebLight: {
    boxShadow: '0 12px 40px rgba(15, 23, 42, 0.12), 0 4px 14px rgba(15, 23, 42, 0.08)',
  },
  floatingComposerShadowWebDark: {
    boxShadow: '0 16px 48px rgba(0, 0, 0, 0.55), 0 6px 20px rgba(0, 0, 0, 0.35)',
  },
  floatingComposerShadowNativeLight: {
    ...resolveShadow({
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
    }),
    elevation: 8,
  },
  floatingComposerShadowNativeDark: {
    ...resolveShadow({
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.45,
      shadowRadius: 20,
    }),
    elevation: 12,
  },
  thinking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 2,
  },
  streamFooterWrap: { paddingHorizontal: 12, paddingBottom: 10, paddingTop: 4 },
  canvasBlock: { width: '100%', marginBottom: 12 },
  canvasBlockHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, paddingLeft: 2 },
  canvasGem: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.38)',
  },
  canvasGemRingWebLight: {
    boxShadow: '0 0 0 1px rgba(14, 165, 233, 0.28), 0 3px 14px rgba(14, 165, 233, 0.28)',
  },
  canvasGemRingWebDark: {
    boxShadow: '0 0 0 1px rgba(56, 189, 248, 0.22), 0 4px 16px rgba(34, 158, 217, 0.32)',
  },
  canvasGemRingNativeLight: {
    ...resolveShadow({
      shadowColor: '#0ea5e9',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.32,
      shadowRadius: 7,
    }),
    elevation: 4,
  },
  canvasGemRingNativeDark: {
    ...resolveShadow({
      shadowColor: '#38bdf8',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.38,
      shadowRadius: 8,
    }),
    elevation: 5,
  },
  canvasGemText: { fontSize: 15, fontWeight: '800' },
  canvasLabel: { fontSize: 13, fontWeight: '700' },
  /** Assistant text sits on the screen bg — no bubble/card chrome. */
  assistantReplyBlock: {
    width: '100%',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  canvasBody: { fontSize: 16, fontWeight: '500', lineHeight: 24, letterSpacing: -0.2 },
  canvasMeta: { fontSize: 11, fontWeight: '600', marginTop: 8, fontVariant: ['tabular-nums'] },
  aiDisclaimer: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 12,
    paddingTop: 5,
    lineHeight: 13,
    opacity: 0.78,
  },
  incomingMessageRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 7,
    marginBottom: 2,
  },
  incomingBubbleWrap: { flexShrink: 1, minWidth: 0 },
  outgoingRow: {
    width: '100%',
    alignItems: 'flex-end',
    marginBottom: 2,
  },
  rowAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginBottom: 22,
    overflow: 'hidden',
  },
  rowAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#6366f1',
  },
  rowAvatarFallbackText: {
    color: '#eef2ff',
    fontSize: 11,
    fontWeight: '900',
  },
  bubbleShell: { alignSelf: 'flex-start', maxWidth: '100%' },
  bubbleShellOutgoing: { alignSelf: 'flex-end' },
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
  bubbleText: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 20,
    letterSpacing: -0.15,
    maxWidth: '100%',
  },
  bubbleTextIncoming: { color: CHAT_BUBBLE.textIncoming },
  bubbleTextOutgoing: { color: CHAT_BUBBLE.textOutgoing },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    width: '100%',
    gap: 5,
    marginTop: 4,
  },
  metaRowFootIncoming: { justifyContent: 'flex-start' },
  metaRowFootOutgoing: { justifyContent: 'flex-end' },
  meta: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.15,
    fontVariant: ['tabular-nums'],
  },
  metaIncoming: { color: CHAT_BUBBLE.metaIncoming },
  metaOutgoing: { color: CHAT_BUBBLE.metaOutgoing },
  bubbleFlat: {
    elevation: 0,
    boxShadow: 'none',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    shadowColor: 'transparent',
  },
});
