import * as Crypto from 'expo-crypto';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { ArrowLeft, ImagePlus, Send } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { TextBubble } from '../components/chat/TextBubble';
import { ChatBubbleWithTail } from '../src/chat-kit/bubbles/ChatBubbleWithTail';
import { bubbleMaxLayoutWidth, chatBubbleFromTheme, CHAT_BUBBLE, formatBubbleTime } from '../lib/chatBubbleTheme';
import { aiCompanionGeminiStreamRequest, type AiGeminiHistoryTurn } from '../lib/aiCompanionApi';
import { encodeImageUriForGemini } from '../lib/aiCompanionImageEncode';
import {
  loadAiMessages,
  saveAiMessages,
  upsertAiSessionSummary,
  type AiStoredMessage,
} from '../lib/aiCompanionStorage';
import { ensureSession } from '../lib/circleSession';
import { pickImageAsset } from '../lib/imageSend';

export type AiCompanionChatScreenProps = {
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
  return 'New chat';
}

function buildGeminiHistoryBefore(msgs: AiStoredMessage[], endExclusive: number): AiGeminiHistoryTurn[] {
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

export default function AiCompanionChatScreen({ sessionId, onBack }: AiCompanionChatScreenProps) {
  const insets = useSafeAreaInsets();
  const { theme } = useShellTheme();
  const { width: windowWidth } = useWindowDimensions();
  const bubbleMax = useMemo(() => bubbleMaxLayoutWidth(windowWidth), [windowWidth]);
  const bubbleTokens = useMemo(() => chatBubbleFromTheme(theme), [theme]);

  const [userId, setUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiStoredMessage[]>([]);
  const messagesRef = useRef<AiStoredMessage[]>([]);
  messagesRef.current = messages;
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Live assistant text while the model streams (null = idle). */
  const [streamCanvas, setStreamCanvas] = useState<string | null>(null);
  const listRef = useRef<FlatList<AiStoredMessage>>(null);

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
    async (opts: {
      caption: string;
      image?: { uri: string; width: number; height: number } | null;
    }) => {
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
        const history = buildGeminiHistoryBefore(provisional, provisional.length - 1);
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
          intent: 'companion',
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

  const onSendText = useCallback(async () => {
    const cap = draft.trim();
    await sendWithOptionalImage({ caption: cap, image: null });
  }, [draft, sendWithOptionalImage]);

  const onAttachImage = useCallback(async () => {
    try {
      const picked = await pickImageAsset('library');
      if (!picked) return;
      await sendWithOptionalImage({
        caption: draft.trim(),
        image: picked,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [draft, sendWithOptionalImage]);

  const renderItem = useCallback(
    ({ item }: { item: AiStoredMessage }) => {
      const outgoing = item.role === 'user';
      const time = formatBubbleTime(new Date(item.createdAt));

      if (item.role === 'assistant' && item.kind === 'text') {
        return (
          <View style={[styles.row, styles.rowIncoming, { paddingHorizontal: 12 }]}>
            <ChatBubbleWithTail
              side="incoming"
              backgroundColor={bubbleTokens.incomingBg}
              borderColor={bubbleTokens.incomingBorder}
              maxWidth={bubbleMax}
            >
              <TextBubble
                text={item.text}
                time={time}
                isOutgoing={false}
                showInlineMeta
                textStyle={{ color: bubbleTokens.textIncoming, fontSize: 15, lineHeight: 21 }}
                metaIncomingColor={bubbleTokens.metaIncoming}
                metaOutgoingColor={bubbleTokens.metaOutgoing}
              />
            </ChatBubbleWithTail>
          </View>
        );
      }

      const caption =
        item.role === 'user' && item.kind === 'text'
          ? item.text
          : item.role === 'user' && item.kind === 'image' && item.caption
            ? item.caption
            : '';

      return (
        <View
          style={[
            styles.row,
            outgoing ? styles.rowOutgoing : styles.rowIncoming,
            { paddingHorizontal: 12 },
          ]}
        >
          <ChatBubbleWithTail
            side="outgoing"
            backgroundColor={bubbleTokens.outgoingBg}
            borderColor={bubbleTokens.outgoingBorder}
            maxWidth={bubbleMax}
            flush={item.kind === 'image'}
          >
            {item.kind === 'image' ? (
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
            ) : null}
            {caption ? (
              <TextBubble
                text={caption}
                time={time}
                isOutgoing
                showInlineMeta={item.kind === 'text'}
                textStyle={{
                  color: bubbleTokens.textOutgoing,
                  fontSize: 15,
                  fontWeight: '600',
                  lineHeight: 21,
                }}
                metaIncomingColor={bubbleTokens.metaIncoming}
                metaOutgoingColor={bubbleTokens.metaOutgoing}
              />
            ) : null}
          </ChatBubbleWithTail>
        </View>
      );
    },
    [bubbleMax, bubbleTokens, theme.surface]
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
    >
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 8),
            paddingBottom: 10,
            borderBottomColor: theme.borderSubtle,
            backgroundColor: theme.bg,
          },
        ]}
      >
        <Pressable onPress={onBack} accessibilityRole="button" style={styles.backBtn}>
          <ArrowLeft color={theme.text} size={22} strokeWidth={2.4} />
        </Pressable>
        <View style={{ flex: 1, paddingHorizontal: 8 }}>
          <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
            Circle AI
          </Text>
          <Text style={[styles.headerSub, { color: theme.textSecondary }]} numberOfLines={1}>
            Gemini · text and images stay on this device until you send.
          </Text>
        </View>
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
        extraData={{ streamCanvas, busy }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: 8,
          paddingBottom: 12,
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
                  <View style={[styles.canvasGem, { backgroundColor: theme.accent }]}>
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
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Circle AI assistant</Text>
            <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
              Message like any private Circle chat — type a question or attach a photo. Gemini reads images you send.
            </Text>
          </View>
        }
      />

      <View style={{ paddingHorizontal: 12, paddingBottom: Math.max(insets.bottom, 12) }}>
        {busy && streamCanvas === null ? (
          <View style={styles.thinking}>
            <ActivityIndicator color={theme.accent} />
            <Text style={{ color: theme.textSecondary, fontWeight: '700', fontSize: 13 }}>Thinking…</Text>
          </View>
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 8,
            borderWidth: StyleSheet.hairlineWidth,
            borderRadius: 16,
            borderColor: theme.inputBorder,
            backgroundColor: theme.inputBg,
            paddingHorizontal: 8,
            paddingVertical: Platform.OS === 'ios' ? 8 : 4,
          }}
        >
          <Pressable
            accessibilityLabel="Attach image"
            onPress={() => void onAttachImage()}
            disabled={busy}
            style={[styles.iconBtn, { opacity: busy ? 0.5 : 1 }]}
          >
            <ImagePlus color={theme.accent} size={22} strokeWidth={2.2} />
          </Pressable>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            placeholder="Message Circle AI…"
            placeholderTextColor={theme.placeholder}
            value={draft}
            multiline
            maxLength={4000}
            editable={!busy}
            onChangeText={setDraft}
          />
          <Pressable
            accessibilityLabel="Send"
            disabled={busy || draft.trim().length === 0}
            onPress={() => void onSendText()}
            style={[
              styles.sendBtn,
              { backgroundColor: theme.accent, opacity: draft.trim().length === 0 || busy ? 0.45 : 1 },
            ]}
          >
            <Send color={theme.accentFg} size={18} strokeWidth={2.4} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 10 },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  headerSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  row: { marginVertical: 4 },
  rowOutgoing: { alignItems: 'flex-end' },
  rowIncoming: { alignItems: 'flex-start' },
  streamFooterWrap: { paddingHorizontal: 12, paddingBottom: 10, paddingTop: 4 },
  canvasBlock: { width: '100%', marginBottom: 8 },
  canvasBlockHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, paddingLeft: 2 },
  canvasGem: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasGemText: { fontSize: 14, fontWeight: '700' },
  canvasLabel: { fontSize: 13, fontWeight: '700' },
  assistantReplyBlock: {
    width: '100%',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  canvasBody: { fontSize: 16, fontWeight: '500', lineHeight: 24, letterSpacing: -0.2 },
  empty: { paddingHorizontal: 22, paddingTop: 52, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: '800' },
  emptyBody: { fontSize: 14, fontWeight: '600', lineHeight: 21 },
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
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
  iconBtn: { paddingHorizontal: 4, paddingVertical: 10 },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    maxHeight: 112,
    minHeight: 40,
    paddingVertical: Platform.OS === 'ios' ? 8 : 4,
    lineHeight: 20,
  },
  sendBtn: {
    marginBottom: 4,
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
