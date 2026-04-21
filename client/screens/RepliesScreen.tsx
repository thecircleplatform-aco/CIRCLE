import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Heart, X } from 'lucide-react-native';
import { Image } from 'expo-image';
import type { DropReply } from '../lib/dropsApi';
import { fetchDropReplies, replyDropApi } from '../lib/dropsApi';
import { composeDropReplyBody } from '../lib/dropReplyCompose';
import { useShellTheme } from '../contexts/ShellThemeContext';

const QUICK_EMOJIS = ['❤️', '👏', '🔥', '😂', '😮', '👍', '🙌'];

function timeAgoShort(ts: number) {
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 45_000) return 'Just now';
  const m = Math.floor(diff / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function initials(name: string) {
  return (name || 'C').trim().slice(0, 1).toUpperCase();
}

type Props = {
  postId: string;
  targetUsername: string;
  userId: string;
  viewerAvatarUrl: string | null;
  viewerDisplayName: string;
  onClose: () => void;
  onReplied: () => void;
};

export default function RepliesScreen({
  postId,
  targetUsername,
  userId,
  viewerAvatarUrl,
  viewerDisplayName,
  onClose,
  onReplied,
}: Props) {
  const insets = useSafeAreaInsets();
  const { theme } = useShellTheme();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<DropReply[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<DropReply | null>(null);
  const inputRef = useRef<TextInput>(null);

  const load = useCallback(async () => {
    if (!postId || !userId) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchDropReplies(userId, postId);
      setItems(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [postId, userId]);

  useEffect(() => {
    setDraft('');
    setReplyTo(null);
    void load();
  }, [load]);

  const placeholder = useMemo(
    () => `Reply to ${targetUsername || 'this drop'}…`,
    [targetUsername]
  );

  const send = async () => {
    const bodyRaw = draft.trim();
    if (!bodyRaw || !userId || sending) return;
    const body = replyTo ? composeDropReplyBody(replyTo, bodyRaw) : bodyRaw;
    setSending(true);
    try {
      await replyDropApi(userId, postId, body);
      setDraft('');
      setReplyTo(null);
      onReplied();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const appendEmoji = (emoji: string) => {
    setDraft((d) => `${d}${emoji}`);
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable onPress={onClose} style={styles.backHit} hitSlop={12}>
          <ChevronLeft size={26} color={theme.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.text }]}>Replies</Text>
        <View style={styles.backHit} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        {loading ? (
          <View style={styles.centerPad}>
            <ActivityIndicator color={theme.textMuted} />
          </View>
        ) : error ? (
          <Text style={[styles.errorText, { color: theme.errorText }]}>{error}</Text>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(r) => r.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text style={[styles.empty, { color: theme.textMuted }]}>No replies yet.</Text>
            }
            renderItem={({ item }) => (
              <View style={[styles.row, { borderBottomColor: theme.borderSubtle }]}>
                <View style={styles.avatarWrap}>
                  {item.authorAvatarUrl ? (
                    <Image source={{ uri: item.authorAvatarUrl }} style={styles.avatarImg} />
                  ) : (
                    <View style={[styles.avatarFallback, { backgroundColor: theme.avatarFallbackBg }]}>
                      <Text style={[styles.avatarLetter, { color: theme.avatarFallbackText }]}>
                        {initials(item.authorName)}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.userLine}>
                    <Text style={[styles.userName, { color: theme.text }]}>{item.authorName}</Text>
                    <Text style={[styles.time, { color: theme.textMuted }]}> · {timeAgoShort(item.createdAt)}</Text>
                  </Text>
                  <Text style={[styles.commentBody, { color: theme.textSecondary }]}>{item.body}</Text>
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      setReplyTo(item);
                      requestAnimationFrame(() => inputRef.current?.focus());
                    }}
                  >
                    <Text style={[styles.replyLink, { color: theme.accent }]}>Reply</Text>
                  </Pressable>
                </View>
                <View style={styles.likeCol}>
                  <Heart size={16} color={theme.textMuted} strokeWidth={2} />
                </View>
              </View>
            )}
          />
        )}

        <View style={[styles.emojiRow, { borderTopColor: theme.border }]}>
          {QUICK_EMOJIS.map((em) => (
            <Pressable key={em} style={styles.emojiHit} onPress={() => appendEmoji(em)}>
              <Text style={styles.emoji}>{em}</Text>
            </Pressable>
          ))}
        </View>

        <View style={[styles.composerRow, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {viewerAvatarUrl ? (
            <Image source={{ uri: viewerAvatarUrl }} style={styles.meAvatar} />
          ) : (
            <View style={[styles.meAvatarFallback, { backgroundColor: theme.avatarFallbackBg }]}>
              <Text style={[styles.meAvatarLetter, { color: theme.avatarFallbackText }]}>
                {initials(viewerDisplayName)}
              </Text>
            </View>
          )}
          <View
            style={[
              styles.inputShell,
              { borderColor: theme.inputBorder, backgroundColor: theme.inputBg },
            ]}
          >
            <TextInput
              ref={inputRef}
              value={draft}
              onChangeText={setDraft}
              placeholder={placeholder}
              placeholderTextColor={theme.placeholder}
              style={[styles.input, { color: theme.text }]}
              multiline
              maxLength={240}
            />
            <Pressable
              style={[
                styles.inlinePost,
                { backgroundColor: theme.accent },
                (!draft.trim() || sending) && styles.inlinePostOff,
              ]}
              disabled={!draft.trim() || sending}
              onPress={() => void send()}
            >
              <Text style={[styles.inlinePostText, { color: theme.accentFg }]}>{sending ? '…' : 'Post'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backHit: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  centerPad: { paddingVertical: 32 },
  errorText: { paddingHorizontal: 16, marginBottom: 8 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 14, paddingBottom: 8 },
  empty: { textAlign: 'center', paddingVertical: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatarWrap: { marginRight: 10 },
  avatarImg: { width: 36, height: 36, borderRadius: 18 },
  avatarFallback: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontWeight: '800' },
  rowBody: { flex: 1, minWidth: 0 },
  userLine: { flexWrap: 'wrap' },
  userName: { fontWeight: '700', fontSize: 14 },
  time: { fontWeight: '500', fontSize: 13 },
  commentBody: { fontSize: 14, marginTop: 4, lineHeight: 20 },
  replyLink: { marginTop: 6, fontSize: 13, fontWeight: '700' },
  replyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  replyStripMain: { flex: 1, minWidth: 0 },
  replyStripLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  replyStripSnippet: { marginTop: 4, fontSize: 13, lineHeight: 18, fontWeight: '500' },
  replyStripClose: { padding: 6 },
  likeCol: { alignItems: 'center', paddingLeft: 6, width: 28 },
  emojiRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  emojiHit: { paddingHorizontal: 6, paddingVertical: 4 },
  emoji: { fontSize: 22 },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    gap: 10,
    marginTop: 4,
  },
  meAvatar: { width: 36, height: 36, borderRadius: 18 },
  meAvatarFallback: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meAvatarLetter: { fontWeight: '800' },
  inputShell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 14,
    paddingRight: 6,
    minHeight: 44,
  },
  input: {
    flex: 1,
    maxHeight: 88,
    paddingVertical: 10,
    fontSize: 15,
  },
  inlinePost: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 4,
  },
  inlinePostOff: { opacity: 0.35 },
  inlinePostText: { fontWeight: '800', fontSize: 12 },
});
