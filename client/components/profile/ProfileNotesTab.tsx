import {
  ImagePlus,
  MessageCircle,
  Pin,
  Send,
  Trash2,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  fetchProfileNotesApi,
  fetchNoteCommentsApi,
  createNoteCommentApi,
  deleteProfileNoteApi,
  type ProfileNote,
  type NoteComment,
} from '../../lib/profileNotesApi';
import { useShellTheme } from '../../contexts/ShellThemeContext';

const SCREEN_W = Dimensions.get('window').width;

export type ProfileNotesTabProps = {
  sessionUserId: string;
  targetUserId: string;
  profileIsSelf: boolean;
  darkMode?: boolean;
  onOpenNoteComposer?: (targetUserId: string) => void;
  onOpenProfile?: (userId: string) => void;
};

function timeAgo(ts: number): string {
  const sec = Math.floor((Date.now() - ts) / 1000);
  if (sec < 60) return 'now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}d`;
  return new Date(ts).toLocaleDateString();
}

function autoLinkAndMentions(text: string, onMention?: (id: string) => void): (React.ReactNode | string)[] {
  const parts: (React.ReactNode | string)[] = [];
  const regex = /(@[\w.]+)|((?:https?:\/\/|www\.)[^\s]+)/g;
  let last = 0;
  let match;
  let key = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const m = match[0];
    if (m.startsWith('@')) {
      parts.push(
        <Text key={`m${key++}`} style={{ color: '#0284c7', fontWeight: '700' }} onPress={() => onMention?.(m.slice(1))}>
          {m}
        </Text>
      );
    } else {
      const url = m.startsWith('www.') ? `https://${m}` : m;
      parts.push(
        <Text key={`u${key++}`} style={{ color: '#0284c7' }} onPress={() => {}}>
          {m}
        </Text>
      );
    }
    last = regex.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export default function ProfileNotesTab({
  sessionUserId,
  targetUserId,
  profileIsSelf,
  darkMode = false,
  onOpenNoteComposer,
  onOpenProfile,
}: ProfileNotesTabProps) {
  const { theme } = useShellTheme();

  const bg = darkMode ? theme.bg : '#f5f5f5';
  const surface = darkMode ? theme.surface2 : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.22)' : 'rgba(0, 0, 0, 0.06)';
  const accentSoft = darkMode ? 'rgba(56, 189, 248, 0.22)' : '#e0f2fe';
  const accentText = darkMode ? '#7dd3fc' : '#0369a1';

  const [notes, setNotes] = useState<ProfileNote[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, NoteComment[]>>({});
  const [commentsLoading, setCommentsLoading] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [commentSending, setCommentSending] = useState<Record<string, boolean>>({});

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const out = await fetchProfileNotesApi(sessionUserId, targetUserId, { limit: 30 });
      setNotes(out.notes);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [sessionUserId, targetUserId]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const toggleComments = async (noteId: string) => {
    if (expandedNoteId === noteId) {
      setExpandedNoteId(null);
      return;
    }
    setExpandedNoteId(noteId);
    if (!commentsMap[noteId]) {
      setCommentsLoading((p) => ({ ...p, [noteId]: true }));
      try {
        const out = await fetchNoteCommentsApi(sessionUserId, noteId, { limit: 30 });
        setCommentsMap((p) => ({ ...p, [noteId]: out.comments }));
      } catch (e) {
        /* silently fail */
      } finally {
        setCommentsLoading((p) => ({ ...p, [noteId]: false }));
      }
    }
  };

  const sendComment = async (noteId: string) => {
    const body = (commentInputs[noteId] || '').trim();
    if (!body) return;
    setCommentSending((p) => ({ ...p, [noteId]: true }));
    try {
      await createNoteCommentApi(sessionUserId, noteId, { body });
      setCommentInputs((p) => ({ ...p, [noteId]: '' }));
      const out = await fetchNoteCommentsApi(sessionUserId, noteId, { limit: 30 });
      setCommentsMap((p) => ({ ...p, [noteId]: out.comments }));
      setNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, commentCount: n.commentCount + 1 } : n))
      );
    } catch (e) {
      Alert.alert('Comment', e instanceof Error ? e.message : String(e));
    } finally {
      setCommentSending((p) => ({ ...p, [noteId]: false }));
    }
  };

  const onDeleteNote = (note: ProfileNote) => {
    Alert.alert('Delete note?', 'This will remove the note and its comments.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteProfileNoteApi(sessionUserId, note.id);
            setNotes((prev) => prev.filter((n) => n.id !== note.id));
          } catch (e) {
            Alert.alert('Delete', e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  const renderNoteCard = ({ item }: { item: ProfileNote }) => {
    const isExpanded = expandedNoteId === item.id;
    const comments = commentsMap[item.id] || [];
    const commentLoading = commentsLoading[item.id];
    const commentInput = commentInputs[item.id] || '';
    const sending = commentSending[item.id];
    const canDelete = item.authorUserId === sessionUserId || item.targetUserId === sessionUserId;

    return (
      <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
        <View style={styles.cardHeader}>
          <View style={styles.cardAuthor}>
            {item.authorAvatarUrl ? (
              <Image source={{ uri: item.authorAvatarUrl }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatarPlaceholder, { backgroundColor: accentSoft }]}>
                <Text style={[styles.avatarInitial, { color: accentText }]}>
                  {item.authorName?.charAt(0)?.toUpperCase() || '?'}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.authorName, { color: text }]} numberOfLines={1}>
                {item.authorName}
              </Text>
              <Text style={[styles.meta, { color: muted }]}>{timeAgo(item.createdAt)}</Text>
            </View>
            {item.isPinned && <Pin size={14} color={muted} style={{ marginRight: 4 }} />}
            {canDelete && (
              <Pressable onPress={() => onDeleteNote(item)} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
                <Trash2 size={16} color={muted} />
              </Pressable>
            )}
          </View>
        </View>

        <Text style={[styles.noteBody, { color: text }]}>{autoLinkAndMentions(item.body)}</Text>

        {item.imageUrls.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesScroll}>
            {item.imageUrls.map((uri, idx) => (
              <Pressable key={`img-${idx}`} onPress={() => {}}>
                <Image
                  source={{ uri }}
                  style={[
                    styles.noteImage,
                    {
                      width: item.imageUrls.length === 1 ? SCREEN_W - 72 : 220,
                      marginRight: idx < item.imageUrls.length - 1 ? 8 : 0,
                    },
                  ]}
                  resizeMode="cover"
                />
              </Pressable>
            ))}
          </ScrollView>
        )}

        <Pressable onPress={() => toggleComments(item.id)} style={styles.commentBar}>
          <MessageCircle size={16} color={muted} />
          <Text style={[styles.commentCount, { color: muted }]}>{item.commentCount}</Text>
        </Pressable>

        {isExpanded && (
          <View style={[styles.commentsPanel, { borderTopColor: border }]}>
            {commentLoading ? (
              <ActivityIndicator size="small" color={theme.accent} style={{ marginVertical: 12 }} />
            ) : (
              <>
                {comments.length === 0 && (
                  <Text style={[styles.emptyText, { color: muted }]}>No comments yet.</Text>
                )}
                {comments.map((c) => (
                  <View key={c.id} style={styles.commentRow}>
                    {c.authorAvatarUrl ? (
                      <Image source={{ uri: c.authorAvatarUrl }} style={styles.commentAvatar} />
                    ) : (
                      <View style={[styles.commentAvatar, { backgroundColor: accentSoft, justifyContent: 'center', alignItems: 'center' }]}>
                        <Text style={{ color: accentText, fontSize: 10, fontWeight: '700' }}>
                          {c.authorName?.charAt(0)?.toUpperCase() || '?'}
                        </Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <View style={styles.commentBubble}>
                        <Text style={[styles.commentAuthor, { color: text }]}>{c.authorName}</Text>
                        <Text style={[styles.commentBody, { color: text }]}>{c.body}</Text>
                      </View>
                      <Text style={[styles.commentTime, { color: muted }]}>{timeAgo(c.createdAt)}</Text>
                    </View>
                  </View>
                ))}
                <View style={[styles.commentInputRow, { borderTopColor: border }]}>
                  <TextInput
                    value={commentInput}
                    onChangeText={(t) => setCommentInputs((p) => ({ ...p, [item.id]: t }))}
                    placeholder="Write a comment…"
                    placeholderTextColor={muted}
                    style={[styles.commentInput, { color: text, borderColor: border, backgroundColor: bg }]}
                    multiline
                    maxLength={500}
                    returnKeyType="send"
                    onSubmitEditing={() => sendComment(item.id)}
                  />
                  <Pressable
                    onPress={() => sendComment(item.id)}
                    disabled={!commentInput.trim() || sending}
                    style={({ pressed }) => [styles.sendBtn, { opacity: pressed || !commentInput.trim() ? 0.6 : 1 }]}
                  >
                    <Send size={18} color={theme.accent} />
                  </Pressable>
                </View>
              </>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      {!profileIsSelf && onOpenNoteComposer && (
        <Pressable
          onPress={() => onOpenNoteComposer(targetUserId)}
          style={({ pressed }) => [
            styles.composeBtn,
            { backgroundColor: surface, borderColor: border, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.composeText, { color: muted }]}>Write a note…</Text>
          <ImagePlus size={18} color={muted} />
        </Pressable>
      )}

      {loading && notes.length === 0 ? (
        <ActivityIndicator size="small" color={theme.accent} style={{ marginTop: 24 }} />
      ) : error ? (
        <Text style={[styles.emptyText, { color: muted, marginTop: 24 }]}>{error}</Text>
      ) : notes.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyText, { color: muted }]}>
            {profileIsSelf ? 'Notes from others will appear here.' : 'No notes yet. Be the first to write one!'}
          </Text>
        </View>
      ) : (
        <View style={{ paddingBottom: 16 }}>
          {notes.map((item: ProfileNote) => (
            <React.Fragment key={item.id}>{renderNoteCard({ item })}</React.Fragment>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 12, paddingTop: 12 },
  composeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  composeText: { fontSize: 14, fontWeight: '500' },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  cardHeader: { marginBottom: 8 },
  cardAuthor: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 32, height: 32, borderRadius: 16 },
  avatarPlaceholder: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  avatarInitial: { fontSize: 13, fontWeight: '800' },
  authorName: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 11, marginTop: 1 },
  noteBody: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  imagesScroll: { marginTop: 10 },
  noteImage: { height: 180, borderRadius: 12, backgroundColor: '#e2e8f0' },
  commentBar: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 6 },
  commentCount: { fontSize: 12, fontWeight: '600' },
  commentsPanel: { marginTop: 10, paddingTop: 10, borderTopWidth: 1 },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10, gap: 8 },
  commentAvatar: { width: 26, height: 26, borderRadius: 13 },
  commentBubble: { backgroundColor: 'rgba(0,0,0,0.03)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  commentAuthor: { fontSize: 12, fontWeight: '700', marginBottom: 1 },
  commentBody: { fontSize: 13 },
  commentTime: { fontSize: 10, marginTop: 2, marginLeft: 4 },
  commentInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  commentInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 13,
    maxHeight: 80,
  },
  sendBtn: { padding: 6 },
  emptyWrap: { paddingVertical: 40, alignItems: 'center' },
  emptyText: { fontSize: 14, textAlign: 'center' },
});
