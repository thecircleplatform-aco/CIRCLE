import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart } from 'lucide-react-native';
import { Image } from 'expo-image';
import type { DropReply } from '../../lib/dropsApi';
import { fetchDropReplies, replyDropApi } from '../../lib/dropsApi';

const QUICK_EMOJIS = ['❤️', '👏', '🔥', '😂', '😮', '👍', '🙌'];

function timeAgoShort(ts: number) {
  const diff = Math.max(1, Date.now() - ts);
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
  visible: boolean;
  postId: string;
  targetUsername: string;
  userId: string;
  viewerAvatarUrl: string | null;
  viewerDisplayName: string;
  onClose: () => void;
  onReplied: () => void;
};

export default function DropCommentsSheet({
  visible,
  postId,
  targetUsername,
  userId,
  viewerAvatarUrl,
  viewerDisplayName,
  onClose,
  onReplied,
}: Props) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<DropReply[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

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
    if (visible) {
      setDraft('');
      void load();
    }
  }, [visible, load]);

  const placeholder = useMemo(
    () => `Add a comment for ${targetUsername || 'this drop'}…`,
    [targetUsername]
  );

  const send = async () => {
    const body = draft.trim();
    if (!body || !userId || sending) return;
    setSending(true);
    try {
      await replyDropApi(userId, postId, body);
      setDraft('');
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
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <View style={styles.grab} />
          <Text style={styles.headerTitle}>Comments</Text>

          {loading ? (
            <View style={styles.centerPad}>
              <ActivityIndicator color="#64748b" />
            </View>
          ) : error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(r) => r.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={<Text style={styles.empty}>No comments yet.</Text>}
              renderItem={({ item }) => (
                <View style={styles.row}>
                  <View style={styles.avatarWrap}>
                    {item.authorAvatarUrl ? (
                      <Image source={{ uri: item.authorAvatarUrl }} style={styles.avatarImg} />
                    ) : (
                      <View style={styles.avatarFallback}>
                        <Text style={styles.avatarLetter}>{initials(item.authorName)}</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.rowBody}>
                    <Text style={styles.userLine}>
                      <Text style={styles.userName}>{item.authorName}</Text>
                      <Text style={styles.dot}> </Text>
                      <Text style={styles.time}>{timeAgoShort(item.createdAt)}</Text>
                    </Text>
                    <Text style={styles.commentBody}>{item.body}</Text>
                    <Pressable hitSlop={8}>
                      <Text style={styles.replyLink}>Reply</Text>
                    </Pressable>
                  </View>
                  <View style={styles.likeCol}>
                    <Heart size={16} color="#94a3b8" strokeWidth={2} />
                    <Text style={styles.likeNum}> </Text>
                  </View>
                </View>
              )}
            />
          )}

          <View style={styles.emojiRow}>
            {QUICK_EMOJIS.map((em) => (
              <Pressable key={em} style={styles.emojiHit} onPress={() => appendEmoji(em)}>
                <Text style={styles.emoji}>{em}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.composerRow}>
            {viewerAvatarUrl ? (
              <Image source={{ uri: viewerAvatarUrl }} style={styles.meAvatar} />
            ) : (
              <View style={styles.meAvatarFallback}>
                <Text style={styles.meAvatarLetter}>{initials(viewerDisplayName)}</Text>
              </View>
            )}
            <View style={styles.inputShell}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={placeholder}
                placeholderTextColor="#94a3b8"
                style={styles.input}
                multiline
                maxLength={240}
              />
              <Pressable
                style={styles.gifBtn}
                onPress={() => {
                  /* reserved — short clips ship as R2 video URLs on the drop */
                }}
              >
                <Text style={styles.gifLabel}>GIF</Text>
              </Pressable>
              <Pressable
                style={[styles.inlinePost, (!draft.trim() || sending) && styles.inlinePostOff]}
                disabled={!draft.trim() || sending}
                onPress={() => void send()}
              >
                <Text style={styles.inlinePostText}>{sending ? '…' : 'Post'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '88%',
    paddingTop: 8,
  },
  grab: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#e2e8f0',
    marginBottom: 10,
  },
  headerTitle: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  centerPad: { paddingVertical: 32 },
  errorText: { color: '#b91c1c', paddingHorizontal: 16, marginBottom: 8 },
  list: { maxHeight: 340 },
  listContent: { paddingHorizontal: 14, paddingBottom: 8 },
  empty: { color: '#64748b', textAlign: 'center', paddingVertical: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f1f5f9',
  },
  avatarWrap: { marginRight: 10 },
  avatarImg: { width: 36, height: 36, borderRadius: 18 },
  avatarFallback: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontWeight: '800', color: '#475569' },
  rowBody: { flex: 1, minWidth: 0 },
  userLine: { flexWrap: 'wrap' },
  userName: { fontWeight: '700', fontSize: 14, color: '#0f172a' },
  dot: { fontSize: 14 },
  time: { fontWeight: '500', fontSize: 13, color: '#94a3b8' },
  commentBody: { fontSize: 14, color: '#1e293b', marginTop: 4, lineHeight: 20 },
  replyLink: { marginTop: 6, fontSize: 13, fontWeight: '600', color: '#94a3b8' },
  likeCol: { alignItems: 'center', paddingLeft: 6, width: 28 },
  likeNum: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  emojiRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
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
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meAvatarLetter: { fontWeight: '800', color: '#475569' },
  inputShell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    paddingLeft: 14,
    paddingRight: 6,
    minHeight: 44,
  },
  input: {
    flex: 1,
    maxHeight: 88,
    paddingVertical: 10,
    fontSize: 15,
    color: '#0f172a',
  },
  gifBtn: { paddingHorizontal: 4, paddingVertical: 6 },
  gifLabel: { fontWeight: '800', fontSize: 12, color: '#64748b' },
  inlinePost: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#6366f1',
    marginRight: 4,
  },
  inlinePostOff: { opacity: 0.35 },
  inlinePostText: { color: '#fff', fontWeight: '800', fontSize: 12 },
});
