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
import { ChevronDown, ChevronLeft, ChevronRight, Heart, ImagePlus, SendHorizontal, X } from 'lucide-react-native';
import { Image } from 'expo-image';
import type { DropReply } from '../lib/dropsApi';
import { fetchDropReplies, replyDropApi } from '../lib/dropsApi';
import { composeDropReplyBody } from '../lib/dropReplyCompose';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { compressAndUploadPickedImage, pickImageAsset } from '../lib/imageSend';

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
  const [pickedReplyImageUrl, setPickedReplyImageUrl] = useState<string | null>(null);
  const [attachingImage, setAttachingImage] = useState(false);
  const [replyTo, setReplyTo] = useState<DropReply | null>(null);
  const [collapsedThreads, setCollapsedThreads] = useState<Record<string, boolean>>({});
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

  const threadedRows = useMemo(() => {
    type ThreadRow = {
      item: DropReply;
      depth: 0 | 1;
      parentId: string | null;
      childCount: number;
      hidden: boolean;
    };
    const authorLastMessage = new Map<string, string>();
    const withParent = items.map((item) => {
      const m = /^@([^\s]+)\s+/u.exec(item.body || '');
      let parentId: string | null = null;
      if (m?.[1]) {
        const target = m[1].replace(/_/g, ' ').trim().toLowerCase();
        parentId = authorLastMessage.get(target) || null;
      }
      authorLastMessage.set(item.authorName.trim().toLowerCase(), item.id);
      return { item, parentId };
    });
    const childCountMap = withParent.reduce<Record<string, number>>((acc, row) => {
      if (row.parentId) acc[row.parentId] = (acc[row.parentId] || 0) + 1;
      return acc;
    }, {});
    return withParent.map<ThreadRow>((row) => ({
      item: row.item,
      depth: row.parentId ? 1 : 0,
      parentId: row.parentId,
      childCount: childCountMap[row.item.id] || 0,
      hidden: row.parentId ? Boolean(collapsedThreads[row.parentId]) : false,
    }));
  }, [items, collapsedThreads]);

  const send = async () => {
    const bodyRaw = draft.trim();
    if ((!bodyRaw && !pickedReplyImageUrl) || !userId || sending) return;
    const body = replyTo ? composeDropReplyBody(replyTo, bodyRaw || '[image]') : bodyRaw || '[image]';
    setSending(true);
    try {
      await replyDropApi(userId, postId, body, pickedReplyImageUrl);
      setDraft('');
      setPickedReplyImageUrl(null);
      setReplyTo(null);
      onReplied();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const pickReplyImage = useCallback(async () => {
    if (attachingImage || sending) return;
    setAttachingImage(true);
    try {
      const picked = await pickImageAsset('library');
      if (!picked) return;
      const uploaded = await compressAndUploadPickedImage(picked.uri, picked.width, picked.height);
      setPickedReplyImageUrl(uploaded.publicUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAttachingImage(false);
    }
  }, [attachingImage, sending]);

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
            data={threadedRows.filter((r) => !r.hidden)}
            keyExtractor={(r) => r.item.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text style={[styles.empty, { color: theme.textMuted }]}>No replies yet.</Text>
            }
            renderItem={({ item: row }) => (
              <View
                style={[
                  styles.row,
                  row.depth === 1 ? styles.rowChild : null,
                  { borderBottomColor: theme.borderSubtle },
                ]}
              >
                <View style={styles.avatarWrap}>
                  {row.item.authorAvatarUrl ? (
                    <Image source={{ uri: row.item.authorAvatarUrl }} style={styles.avatarImg} />
                  ) : (
                    <View style={[styles.avatarFallback, { backgroundColor: theme.avatarFallbackBg }]}>
                      <Text style={[styles.avatarLetter, { color: theme.avatarFallbackText }]}>
                        {initials(row.item.authorName)}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.userLine}>
                    <Text style={[styles.userName, { color: theme.text }]}>{row.item.authorName}</Text>
                    <Text style={[styles.time, { color: theme.textMuted }]}> · {timeAgoShort(row.item.createdAt)}</Text>
                  </Text>
                  <Text style={[styles.commentBody, { color: theme.textSecondary }]}>{row.item.body}</Text>
                  {row.item.imageUrl ? (
                    <Image source={{ uri: row.item.imageUrl }} style={styles.replyInlineImage} contentFit="cover" />
                  ) : null}
                  {row.childCount > 0 ? (
                    <Pressable
                      hitSlop={8}
                      onPress={() =>
                        setCollapsedThreads((prev) => ({
                          ...prev,
                          [row.item.id]: !prev[row.item.id],
                        }))
                      }
                      style={styles.threadToggle}
                    >
                      {collapsedThreads[row.item.id] ? (
                        <ChevronRight size={14} color={theme.textMuted} strokeWidth={2.4} />
                      ) : (
                        <ChevronDown size={14} color={theme.textMuted} strokeWidth={2.4} />
                      )}
                      <Text style={[styles.threadToggleText, { color: theme.textMuted }]}>
                        {collapsedThreads[row.item.id] ? `Show ${row.childCount} repl${row.childCount > 1 ? 'ies' : 'y'}` : 'Hide replies'}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      setReplyTo(row.item);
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
          <View style={styles.composerInner}>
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
              <Pressable
                onPress={() => void pickReplyImage()}
                style={({ pressed }) => [styles.inlineIconBtn, pressed && { opacity: 0.75 }]}
                accessibilityRole="button"
                accessibilityLabel="Attach image"
              >
                {attachingImage ? (
                  <ActivityIndicator size="small" color={theme.accent} />
                ) : (
                  <ImagePlus size={17} color={theme.textMuted} strokeWidth={2.2} />
                )}
              </Pressable>
              <TextInput
                ref={inputRef}
                value={draft}
                onChangeText={setDraft}
                placeholder={placeholder}
                placeholderTextColor={theme.placeholder}
                style={[styles.input, styles.inputWebNoFocusRing, { color: theme.text }]}
                multiline
                maxLength={240}
                onKeyPress={(e) => {
                  if (Platform.OS !== 'web') return;
                  const evt = e as unknown as { nativeEvent?: { key?: string; shiftKey?: boolean }; preventDefault?: () => void };
                  const key = evt.nativeEvent?.key;
                  const shift = Boolean(evt.nativeEvent?.shiftKey);
                  if (key === 'Enter' && !shift) {
                    evt.preventDefault?.();
                    void send();
                  }
                }}
              />
              <Pressable
                style={[
                  styles.inlinePost,
                  { backgroundColor: theme.accent },
                  (!draft.trim() && !pickedReplyImageUrl) || sending ? styles.inlinePostOff : null,
                ]}
                disabled={(!draft.trim() && !pickedReplyImageUrl) || sending}
                onPress={() => void send()}
              >
                <SendHorizontal size={14} color={theme.accentFg} strokeWidth={2.6} />
              </Pressable>
            </View>
          </View>
        </View>
        {pickedReplyImageUrl ? (
          <View style={styles.replyImageRow}>
            <View style={[styles.replyImageCard, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}>
              <Image source={{ uri: pickedReplyImageUrl }} style={styles.replyImagePreview} contentFit="cover" />
              <Pressable
                onPress={() => setPickedReplyImageUrl(null)}
                style={[styles.replyImageRemove, { backgroundColor: theme.bg }]}
                accessibilityRole="button"
                accessibilityLabel="Remove attached image"
              >
                <X size={14} color={theme.text} strokeWidth={2.6} />
              </Pressable>
            </View>
          </View>
        ) : null}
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
  rowChild: {
    marginLeft: 28,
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
  threadToggle: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  threadToggleText: { fontSize: 12, fontWeight: '600' },
  replyInlineImage: {
    marginTop: 8,
    width: 132,
    height: 132,
    borderRadius: 10,
  },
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
    alignItems: 'center',
    paddingHorizontal: 12,
    marginTop: 4,
  },
  composerInner: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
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
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 8,
    paddingRight: 6,
    minHeight: 42,
  },
  input: {
    flex: 1,
    maxHeight: 88,
    paddingVertical: 8,
    fontSize: 14,
  },
  inputWebNoFocusRing: Platform.select({
    web: {
      borderWidth: 0,
      outlineWidth: 0,
      outlineColor: 'transparent',
      boxShadow: 'none',
    },
    default: {},
  }),
  inlineIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlinePost: {
    width: 30,
    height: 30,
    borderRadius: 9,
    marginRight: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlinePostOff: { opacity: 0.35 },
  inlinePostText: { fontWeight: '800', fontSize: 12 },
  replyImageRow: {
    paddingHorizontal: 58,
    paddingBottom: 6,
  },
  replyImageCard: {
    width: 92,
    height: 92,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  replyImagePreview: {
    width: '100%',
    height: '100%',
  },
  replyImageRemove: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
