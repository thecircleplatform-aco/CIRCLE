import * as Clipboard from 'expo-clipboard';
import { ChevronLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChannelVerifiedBadge } from '../../components/circle/ChannelVerifiedBadge';
import { MiniCircleRowAvatar } from '../../components/mart/MiniCircleRowAvatar';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { aiCompanionGeminiStreamRequest } from '../../lib/aiCompanionApi';
import type { CircleCatalogItem } from '../../lib/circleCatalogApi';
import { postEddieCoach } from '../../lib/circleMessagesApi';
import { ensureSession } from '../../lib/circleSession';
import { RIVENN_MINI_CIRCLE_CHAT_ID } from '../../lib/miniCircleRoutes';
import {
  appendRivennTurns,
  loadRivennHistory,
  makeRivennTurn,
  saveRivennHistory,
  type RivennTurn,
} from '../../lib/rivennCoachStorage';

type Props = {
  onBack: () => void;
  catalogItem?: CircleCatalogItem | null;
};

function useTypewriterLength(active: boolean, fullText: string, pace = 2): number {
  const [len, setLen] = useState(0);

  useEffect(() => {
    if (!active) {
      setLen(fullText.length);
      return;
    }
    setLen((n) => Math.min(n, fullText.length));
    const id = setInterval(() => {
      setLen((n) => {
        if (n >= fullText.length) return n;
        return Math.min(fullText.length, n + pace);
      });
    }, 14);
    return () => clearInterval(id);
  }, [active, fullText, pace]);

  return active ? Math.min(len, fullText.length) : fullText.length;
}

export default function RivennMiniCircleScreen({ onBack, catalogItem }: Props) {
  const { theme: shellTheme, mode } = useShellTheme();
  const darkMode = mode === 'dark';
  const listAvatarBorder = shellTheme.listAvatarBorder;

  const [userId, setUserId] = useState('');
  const [turns, setTurns] = useState<RivennTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const inflight = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);

  const title = catalogItem?.title?.trim() || 'Rivenn AI';
  const canvasBg = darkMode ? '#0a0a0b' : '#fcfcfa';
  const palette = useMemo(
    () => ({
      text: darkMode ? '#eceff4' : '#111827',
      muted: darkMode ? '#8b95a5' : '#6b7280',
      cursor: darkMode ? '#38bdf8' : '#0369a1',
      accent: shellTheme.accent,
    }),
    [darkMode, shellTheme.accent]
  );

  const streamingTurn = useMemo(
    () => (streamingId ? turns.find((t) => t.id === streamingId) ?? null : null),
    [streamingId, turns]
  );
  const typewriterLen = useTypewriterLength(Boolean(streamingId), streamingTurn?.text ?? '', 2);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const s = await ensureSession();
        if (!alive) return;
        setUserId(s.userId);
        const rows = await loadRivennHistory(s.userId, RIVENN_MINI_CIRCLE_CHAT_ID, 'global');
        if (alive) setTurns(rows);
      } catch {
        /* optional */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 280);
    return () => clearTimeout(t);
  }, []);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const persistTurns = useCallback(
    async (next: RivennTurn[]) => {
      if (!userId) return;
      await saveRivennHistory(userId, RIVENN_MINI_CIRCLE_CHAT_ID, 'global', next);
    },
    [userId]
  );

  const runAssistant = useCallback(
    async (query: string, priorTurns: RivennTurn[], replaceAssistantId?: string) => {
      if (!userId || inflight.current) return;
      inflight.current = true;
      setBusy(true);
      setErr(null);
      Keyboard.dismiss();

      const assistantShell = makeRivennTurn('assistant', '', 'global');
      if (replaceAssistantId) assistantShell.id = replaceAssistantId;

      let base: RivennTurn[];
      if (replaceAssistantId) {
        base = priorTurns;
        setTurns([...base, assistantShell]);
      } else {
        const userTurn = makeRivennTurn('user', query, 'global');
        base = [...priorTurns, userTurn];
        setTurns([...base, assistantShell]);
        if (userId) void appendRivennTurns(userId, RIVENN_MINI_CIRCLE_CHAT_ID, 'global', [userTurn]);
      }

      setStreamingId(assistantShell.id);
      scrollToEnd();

      const history = base.map((t) => ({ role: t.role, text: t.text }));

      const applyDelta = (accumulated: string) => {
        setTurns((prev) =>
          prev.map((t) => (t.id === assistantShell.id ? { ...t, text: accumulated } : t))
        );
        scrollToEnd();
      };

      try {
        let finalText = '';
        try {
          finalText = await aiCompanionGeminiStreamRequest({
            userId,
            history,
            message: query,
            intent: 'companion',
            onDelta: applyDelta,
          });
        } catch {
          const s = await ensureSession();
          const out = await postEddieCoach(s.userId, s.chatId, query, {
            mode: 'global',
            priorTurns: history.slice(-8),
          });
          finalText = out.text;
          applyDelta(finalText);
        }

        const aiTurn = { ...assistantShell, text: finalText.trim() || '…' };
        setTurns((prev) => {
          const next = prev.map((t) => (t.id === assistantShell.id ? aiTurn : t));
          void persistTurns(next);
          return next;
        });
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e));
        if (replaceAssistantId) {
          setTurns((prev) => prev.map((t) => (t.id === assistantShell.id ? { ...t, text: '…' } : t)));
        } else {
          setTurns((prev) => prev.filter((t) => t.id !== assistantShell.id));
        }
      } finally {
        setStreamingId(null);
        inflight.current = false;
        setBusy(false);
        scrollToEnd();
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    },
    [userId, persistTurns, scrollToEnd]
  );

  const send = useCallback(() => {
    const q = draft.trim();
    if (!q || busy) return;
    setDraft('');
    void runAssistant(q, turns);
  }, [draft, busy, runAssistant, turns]);

  const retryAssistant = useCallback(
    (assistantId: string) => {
      const idx = turns.findIndex((t) => t.id === assistantId);
      if (idx <= 0) return;
      const userTurn = turns[idx - 1];
      if (userTurn?.role !== 'user') return;
      const prior = turns.slice(0, idx - 1);
      void runAssistant(userTurn.text, [...prior, userTurn], assistantId);
    },
    [runAssistant, turns]
  );

  const copyText = useCallback((text: string) => {
    void Clipboard.setStringAsync(text).catch(() => {});
  }, []);

  const reportReply = useCallback(() => {
    if (Platform.OS === 'web') {
      window.alert('Thanks — your report was recorded.');
      return;
    }
    Alert.alert('Report', 'Thanks — your report was recorded.');
  }, []);

  const completedPairs = useMemo(() => {
    const blocks: { user?: RivennTurn; assistant: RivennTurn }[] = [];
    for (let i = 0; i < turns.length; i++) {
      const t = turns[i];
      if (t.role === 'user') {
        const next = turns[i + 1];
        if (next?.role === 'assistant' && next.id !== streamingId) {
          blocks.push({ user: t, assistant: next });
          i++;
        }
      } else if (t.role === 'assistant' && t.id !== streamingId) {
        blocks.push({ assistant: t });
      }
    }
    return blocks;
  }, [turns, streamingId]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: canvasBg }]} edges={['top', 'bottom']}>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { borderBottomColor: shellTheme.border }]}>
        <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft size={26} color={darkMode ? '#cbd5e1' : '#546274'} strokeWidth={2.2} />
        </Pressable>
        <MiniCircleRowAvatar kind="rivenn_ai" size={40} borderColor={listAvatarBorder} />
        <View style={styles.headerMeta}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: shellTheme.text }]} numberOfLines={1}>
              {title}
            </Text>
            <ChannelVerifiedBadge size={18} variant="company" />
          </View>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.canvasScroll}
        contentContainerStyle={styles.canvasContent}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToEnd}
      >
        {completedPairs.map(({ user, assistant }) => {
          const showActions = Platform.OS === 'web' && hoveredId === assistant.id;
          return (
            <Pressable
              key={assistant.id}
              style={styles.block}
              onHoverIn={Platform.OS === 'web' ? () => setHoveredId(assistant.id) : undefined}
              onHoverOut={Platform.OS === 'web' ? () => setHoveredId((id) => (id === assistant.id ? null : id)) : undefined}
            >
              {user ? (
                <Text style={[styles.promptEcho, { color: palette.muted }]} selectable>
                  {user.text}
                </Text>
              ) : null}
              <Text style={[styles.canvasText, { color: palette.text }]} selectable>
                {assistant.text}
              </Text>
              {showActions ? (
                <View style={styles.actionRow}>
                  <Pressable onPress={() => copyText(assistant.text)} hitSlop={6}>
                    <Text style={[styles.actionText, { color: palette.accent }]}>Copy</Text>
                  </Pressable>
                  <Text style={[styles.actionDot, { color: palette.muted }]}>·</Text>
                  <Pressable onPress={() => retryAssistant(assistant.id)} hitSlop={6}>
                    <Text style={[styles.actionText, { color: palette.accent }]}>Regenerate</Text>
                  </Pressable>
                  <Text style={[styles.actionDot, { color: palette.muted }]}>·</Text>
                  <Pressable onPress={reportReply} hitSlop={6}>
                    <Text style={[styles.actionText, { color: palette.muted }]}>Report</Text>
                  </Pressable>
                </View>
              ) : null}
            </Pressable>
          );
        })}

        {streamingTurn ? (
          <View style={styles.block}>
            {(() => {
              const idx = turns.findIndex((t) => t.id === streamingId);
              const userBefore =
                idx > 0 && turns[idx - 1]?.role === 'user' ? turns[idx - 1] : null;
              return userBefore ? (
                <Text style={[styles.promptEcho, { color: palette.muted }]} selectable>
                  {userBefore.text}
                </Text>
              ) : null;
            })()}
            <Text style={[styles.canvasText, { color: palette.text }]}>
              {streamingTurn.text.slice(0, typewriterLen)}
              <Text style={{ color: palette.cursor }}>▍</Text>
            </Text>
          </View>
        ) : null}

        {!busy ? (
          <TextInput
            ref={inputRef}
            value={draft}
            onChangeText={setDraft}
            placeholder={turns.length === 0 ? 'Type here…' : 'Type to continue…'}
            placeholderTextColor={palette.muted}
            multiline
            maxLength={2000}
            blurOnSubmit={false}
            returnKeyType="send"
            onSubmitEditing={send}
            onKeyPress={
              Platform.OS === 'web'
                ? (e) => {
                    if (e.nativeEvent.key !== 'Enter') return;
                    const ne = e.nativeEvent as { shiftKey?: boolean };
                    if (ne.shiftKey) return;
                    e.preventDefault?.();
                    send();
                  }
                : undefined
            }
            style={[styles.canvasInput, { color: palette.text }]}
          />
        ) : null}
      </ScrollView>

      {err ? (
        <View style={styles.errBar}>
          <Text style={styles.errText}>{err}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerMeta: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { fontSize: 17, fontWeight: '800', flexShrink: 1 },
  canvasScroll: { flex: 1 },
  canvasContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
    gap: 28,
  },
  block: { gap: 10 },
  promptEcho: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
    fontStyle: 'italic',
  },
  canvasText: {
    fontSize: 17,
    lineHeight: 28,
    letterSpacing: 0.1,
  },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  actionText: { fontSize: 12.5, fontWeight: '700' },
  actionDot: { fontSize: 12 },
  canvasInput: {
    minHeight: 32,
    maxHeight: 200,
    fontSize: 17,
    lineHeight: 28,
    padding: 0,
    marginTop: 4,
  },
  errBar: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: 'rgba(239,68,68,0.1)' },
  errText: { color: '#b91c1c', fontSize: 12.5 },
});
