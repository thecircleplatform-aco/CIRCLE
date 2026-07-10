import { Image } from 'expo-image';
import { Maximize2, Send, Sparkles, Trash2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { EDDIE_MASCOT_IMAGE } from '../../lib/eddieBrand';
import {
  appendRivennTurns,
  clearRivennHistory,
  loadRivennHistory,
  loadRivennMode,
  makeRivennTurn,
  saveRivennHistory,
  saveRivennMode,
  type RivennMode,
  type RivennTurn,
} from '../../lib/rivennCoachStorage';

export type RivennCoachAsk = (
  query: string,
  opts?: { mode?: RivennMode; priorTurns?: { role: 'user' | 'assistant'; text: string }[] }
) => Promise<string>;

export type RivennCoachPanelProps = {
  darkMode?: boolean;
  connected?: boolean;
  /** Logged-in user id — history is bucketed per user. */
  userId?: string | null;
  /** Current chat id — private-mode history is bucketed per chat. */
  chatId?: string | null;
  onAsk?: RivennCoachAsk;
  /** Insert the given text into the chat composer. */
  onInsert?: (text: string) => void;
  /** 'embedded' = compact sub-widget; 'expanded' = full overlay/rail. */
  variant: 'embedded' | 'expanded';
  /** Sub-widget: request expand to full mode. */
  onExpand?: () => void;
  /** Expanded: request collapse back to sub-widget. */
  onClose?: () => void;
};

const SMART_PROMPTS: readonly { title: string; detail: string }[] = [
  { title: 'What should I say next?', detail: 'A natural reply for this conversation.' },
  { title: 'Give me 2 short reply options', detail: 'Quick choices with different tones.' },
  { title: 'Summarize this', detail: 'Turn the thread into a clean recap.' },
];

/** User can say "switch to global" / "use private mode" etc. */
function detectModeShiftIntent(text: string): RivennMode | null {
  const q = text.toLowerCase().trim();
  if (
    /\b(global|all chats?|everywhere|whole app)\b/.test(q) &&
    /\b(switch|use|go|change|set|shift|mode|memory)\b/.test(q)
  ) {
    return 'global';
  }
  if (
    /\b(private|this chat|just here|only here)\b/.test(q) &&
    /\b(switch|use|go|change|set|shift|mode|memory)\b/.test(q)
  ) {
    return 'private';
  }
  if (/^switch to global\b|^use global\b|^global mode\b/.test(q)) return 'global';
  if (/^switch to private\b|^use private\b|^private mode\b|^this chat only\b/.test(q)) return 'private';
  return null;
}

function usePalette(darkMode: boolean) {
  return useMemo(
    () => ({
      text: darkMode ? '#f1f5f9' : '#0f172a',
      muted: darkMode ? '#94a3b8' : '#64748b',
      surface: darkMode ? '#1c1c1e' : '#ffffff',
      panel: darkMode ? '#2c2c2e' : '#f8fafc',
      border: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(148, 163, 184, 0.25)',
      bubbleUser: darkMode ? '#0e7490' : '#0284c7',
      bubbleUserText: '#ffffff',
      bubbleAi: darkMode ? 'rgba(255,255,255,0.06)' : '#eef2f7',
      accent: darkMode ? '#38bdf8' : '#0284c7',
      inputBg: darkMode ? 'rgba(255,255,255,0.06)' : '#ffffff',
      pillActive: darkMode ? '#0e7490' : '#0284c7',
      pillIdle: darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(15, 23, 42, 0.06)',
    }),
    [darkMode]
  );
}

export function RivennCoachPanel({
  darkMode = false,
  connected = true,
  userId,
  chatId,
  onAsk,
  onInsert,
  variant,
  onExpand,
  onClose,
}: RivennCoachPanelProps) {
  const palette = usePalette(darkMode);
  const expanded = variant === 'expanded';

  const [mode, setMode] = useState<RivennMode>('private');
  const [history, setHistory] = useState<RivennTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inflight = useRef(false);
  const listRef = useRef<FlatList<RivennTurn>>(null);

  const uid = userId || '';
  const cid = chatId || 'main';

  useEffect(() => {
    let alive = true;
    if (!uid) return;
    void loadRivennMode(uid).then((m) => {
      if (alive) setMode(m);
    });
    return () => {
      alive = false;
    };
  }, [uid]);

  useEffect(() => {
    let alive = true;
    if (!uid) {
      setHistory([]);
      return;
    }
    void loadRivennHistory(uid, cid, mode).then((rows) => {
      if (alive) setHistory(rows);
    });
    return () => {
      alive = false;
    };
  }, [uid, cid, mode]);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const onToggleMode = useCallback(
    (next: RivennMode) => {
      if (next === mode) return;
      setMode(next);
      setErr(null);
      if (uid) void saveRivennMode(uid, next);
    },
    [mode, uid]
  );

  const send = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (!q) return;

      const modeShift = detectModeShiftIntent(q);
      if (modeShift && modeShift !== mode) {
        const userTurn = makeRivennTurn('user', q, modeShift);
        const ack = makeRivennTurn(
          'assistant',
          modeShift === 'global'
            ? 'Got it — global memory now. I can pull from all your chats.'
            : 'Got it — this chat only from here.',
          modeShift
        );
        setMode(modeShift);
        setDraft('');
        setErr(null);
        if (uid) void saveRivennMode(uid, modeShift);
        if (uid) {
          void (async () => {
            const existing = await loadRivennHistory(uid, cid, modeShift);
            const merged = [...existing, userTurn, ack];
            await saveRivennHistory(uid, cid, modeShift, merged);
            setHistory(merged);
            scrollToEnd();
          })();
        } else {
          setHistory([userTurn, ack]);
        }
        return;
      }

      if (!onAsk) return;
      if (!connected) {
        setErr('Connect to Circle to talk to Rivenn.');
        return;
      }
      if (inflight.current) return;
      inflight.current = true;
      setBusy(true);
      setErr(null);
      setDraft('');

      const userTurn = makeRivennTurn('user', q, mode);
      const optimistic = [...history, userTurn];
      setHistory(optimistic);
      scrollToEnd();
      if (uid) void appendRivennTurns(uid, cid, mode, [userTurn]);

      const priorTurns = history.slice(-8).map((t) => ({ role: t.role, text: t.text }));

      try {
        const text = await onAsk(q, { mode, priorTurns });
        const aiTurn = makeRivennTurn('assistant', text.trim() || '…', mode);
        setHistory((prev) => [...prev, aiTurn]);
        scrollToEnd();
        if (uid) void appendRivennTurns(uid, cid, mode, [aiTurn]);
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e));
      } finally {
        inflight.current = false;
        setBusy(false);
      }
    },
    [onAsk, connected, mode, history, uid, cid, scrollToEnd, onToggleMode]
  );

  const onClear = useCallback(() => {
    const doClear = () => {
      if (uid) void clearRivennHistory(uid, cid, mode);
      setHistory([]);
      setErr(null);
    };
    if (Platform.OS === 'web') {
      doClear();
      return;
    }
    Alert.alert(
      'Clear Rivenn history',
      mode === 'global'
        ? 'Remove your global Rivenn memory on this device?'
        : 'Remove Rivenn history for this chat on this device?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: doClear },
      ]
    );
  }, [uid, cid, mode]);

  const modeToggle = (
    <View style={[styles.modeToggle, { backgroundColor: palette.pillIdle }]}>
      {(['private', 'global'] as const).map((m) => {
        const active = mode === m;
        return (
          <Pressable
            key={m}
            onPress={() => onToggleMode(m)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.modePill, active && { backgroundColor: palette.pillActive }]}
          >
            <Text
              style={[
                styles.modePillText,
                { color: active ? '#ffffff' : palette.muted },
              ]}
            >
              {m === 'private' ? 'This chat' : 'All chats'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const renderTurn = useCallback(
    ({ item }: { item: RivennTurn }) => {
      const isUser = item.role === 'user';
      return (
        <View style={[styles.turnRow, isUser ? styles.turnRowUser : styles.turnRowAi]}>
          <View
            style={[
              styles.bubble,
              {
                backgroundColor: isUser ? palette.bubbleUser : palette.bubbleAi,
                borderColor: palette.border,
              },
              isUser ? styles.bubbleUser : styles.bubbleAi,
            ]}
          >
            <Text style={[styles.bubbleText, { color: isUser ? palette.bubbleUserText : palette.text }]} selectable>
              {item.text}
            </Text>
            {!isUser && onInsert ? (
              <Pressable
                onPress={() => onInsert(item.text.endsWith(' ') ? item.text : `${item.text} `)}
                style={({ pressed }) => [styles.insertBtn, { borderColor: palette.accent }, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
                accessibilityLabel="Insert into message"
              >
                <Text style={[styles.insertBtnText, { color: palette.accent }]}>Insert</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      );
    },
    [palette, onInsert]
  );

  const emptyState = (
    <View style={styles.empty}>
      <Image source={EDDIE_MASCOT_IMAGE} style={styles.emptyMascot} contentFit="contain" />
      <Text style={[styles.emptyTitle, { color: palette.text }]}>Talk to Rivenn</Text>
      <Text style={[styles.emptyText, { color: palette.muted }]}>
        {mode === 'global'
          ? 'Global memory: Rivenn draws on all your chats.'
          : 'This chat only: Rivenn stays focused on this conversation.'}
      </Text>
      <View style={styles.chipWrap}>
        {SMART_PROMPTS.map((p) => (
          <Pressable
            key={p.title}
            onPress={() => void send(p.title)}
            style={({ pressed }) => [
              styles.chip,
              { borderColor: palette.border, backgroundColor: palette.surface },
              pressed && { opacity: 0.78 },
            ]}
          >
            <Text style={[styles.chipText, { color: palette.text }]} numberOfLines={1}>
              {p.title}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: palette.surface }]}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <View style={styles.headerLeft}>
          <View style={[styles.gem, { backgroundColor: palette.accent }]}>
            <Sparkles size={13} color="#ffffff" strokeWidth={2.4} />
          </View>
          <Text style={[styles.headerTitle, { color: palette.text }]}>Rivenn</Text>
        </View>
        {modeToggle}
        <View style={styles.headerRight}>
          {history.length > 0 ? (
            <Pressable onPress={onClear} hitSlop={8} accessibilityLabel="Clear history" style={styles.iconBtn}>
              <Trash2 size={18} color={palette.muted} strokeWidth={2} />
            </Pressable>
          ) : null}
          {!expanded && onExpand ? (
            <Pressable onPress={onExpand} hitSlop={8} accessibilityLabel="Open full Rivenn" style={styles.iconBtn}>
              <Maximize2 size={18} color={palette.muted} strokeWidth={2} />
            </Pressable>
          ) : null}
          {expanded && onClose ? (
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={styles.iconBtn}>
              <X size={20} color={palette.muted} strokeWidth={2} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {history.length === 0 ? (
        emptyState
      ) : (
        <FlatList
          ref={listRef}
          data={history}
          keyExtractor={(t) => t.id}
          renderItem={renderTurn}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={scrollToEnd}
          keyboardShouldPersistTaps="handled"
        />
      )}

      {err ? (
        <View style={styles.errBar}>
          <Text style={styles.errText}>{err}</Text>
        </View>
      ) : null}

      <View style={[styles.composer, { borderTopColor: palette.border, backgroundColor: palette.surface }]}>
        <TextInput
          value={draft}
          onChangeText={(t) => {
            setDraft(t);
            setErr(null);
          }}
          placeholder={onAsk ? 'Message Rivenn…' : 'Rivenn is unavailable here.'}
          placeholderTextColor={palette.muted}
          editable={Boolean(onAsk) && connected && !busy}
          multiline={expanded}
          maxLength={1200}
          returnKeyType="send"
          blurOnSubmit={false}
          onSubmitEditing={() => void send(draft)}
          onKeyPress={
            Platform.OS === 'web'
              ? (e) => {
                  if (e.nativeEvent.key !== 'Enter') return;
                  const ne = e.nativeEvent as { shiftKey?: boolean };
                  if (ne.shiftKey) return;
                  e.preventDefault?.();
                  void send(draft);
                }
              : undefined
          }
          style={[
            styles.input,
            { color: palette.text, borderColor: palette.border, backgroundColor: palette.inputBg },
            expanded && styles.inputExpanded,
          ]}
        />
        <Pressable
          onPress={() => void send(draft)}
          disabled={!onAsk || !connected || busy || !draft.trim()}
          accessibilityLabel="Send to Rivenn"
          style={({ pressed }) => [
            styles.sendBtn,
            { backgroundColor: palette.accent },
            (!onAsk || !connected || !draft.trim()) && styles.sendBtnDisabled,
            pressed && draft.trim() && { opacity: 0.85 },
          ]}
        >
          {busy ? <ActivityIndicator color="#ffffff" size="small" /> : <Send color="#ffffff" size={19} strokeWidth={2.2} />}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gem: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 15, fontWeight: '700' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
  iconBtn: { padding: 4 },
  modeToggle: { flexDirection: 'row', borderRadius: 9, padding: 2, gap: 2 },
  modePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 7 },
  modePillText: { fontSize: 11.5, fontWeight: '600' },
  listContent: { padding: 12, gap: 8 },
  turnRow: { width: '100%', flexDirection: 'row' },
  turnRowUser: { justifyContent: 'flex-end' },
  turnRowAi: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '86%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  bubbleUser: { borderBottomRightRadius: 4 },
  bubbleAi: { borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  insertBtn: { alignSelf: 'flex-start', marginTop: 8, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  insertBtnText: { fontSize: 12, fontWeight: '700' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 8 },
  emptyMascot: { width: 64, height: 64, marginBottom: 4 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptyText: { fontSize: 13, textAlign: 'center', maxWidth: 280 },
  chipWrap: { marginTop: 10, width: '100%', gap: 8, maxWidth: 360, alignSelf: 'center' },
  chip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  chipText: { fontSize: 13.5, fontWeight: '600' },
  errBar: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: 'rgba(239,68,68,0.1)' },
  errText: { color: '#b91c1c', fontSize: 12.5 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 40,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'web' ? 10 : 8,
    fontSize: 14,
  },
  inputExpanded: { maxHeight: 120, borderRadius: 16 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sendBtnDisabled: { opacity: 0.45 },
});
