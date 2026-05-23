import { Send, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import {
  createNoteCommentApi,
  fetchNoteCommentsApi,
  type CircleNote,
  type NoteComment,
} from '../../lib/notesApi';
import { formatNoteTime, notesPalette } from './notesTheme';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { radius, spacing } from '../../src/shared/theme/tokens';

type Props = {
  visible: boolean;
  note: CircleNote | null;
  sessionUserId: string;
  darkMode?: boolean;
  onClose: () => void;
  onCommentCountChange?: (noteId: string, count: number) => void;
};

export default function NoteCommentsSheet({
  visible,
  note,
  sessionUserId,
  darkMode = false,
  onClose,
  onCommentCountChange,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const c = notesPalette(theme, darkMode);

  const [comments, setComments] = useState<NoteComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<NoteComment | null>(null);

  const load = useCallback(async () => {
    if (!note) return;
    setLoading(true);
    try {
      const out = await fetchNoteCommentsApi(sessionUserId, note.id, { limit: 60 });
      setComments(out.comments);
    } finally {
      setLoading(false);
    }
  }, [note, sessionUserId]);

  useEffect(() => {
    if (visible && note) {
      setReplyTo(null);
      setBody('');
      void load();
    }
  }, [visible, note, load]);

  const send = async () => {
    if (!note) return;
    const text = body.trim();
    if (!text) return;
    setSending(true);
    try {
      await createNoteCommentApi(sessionUserId, note.id, {
        body: text,
        parentId: replyTo?.id ?? null,
      });
      setBody('');
      setReplyTo(null);
      const out = await fetchNoteCommentsApi(sessionUserId, note.id, { limit: 60 });
      setComments(out.comments);
      onCommentCountChange?.(note.id, out.comments.length);
    } finally {
      setSending(false);
    }
  };

  const roots = comments.filter((x) => !x.parentId);
  const childrenOf = (parentId: string) => comments.filter((c) => c.parentId === parentId);

  const renderComment = (item: NoteComment, depth = 0) => (
    <View key={item.id} style={[styles.row, depth > 0 && { marginLeft: 28 }]}>
      {item.authorAvatarUrl ? (
        <Image source={{ uri: item.authorAvatarUrl }} style={styles.avatar} />
      ) : (
        <View style={[styles.avatar, { backgroundColor: c.accentSoft }]}>
          <Text style={{ color: c.accent, fontWeight: '800', fontSize: 11 }}>
            {item.authorName.charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <View style={[styles.bubble, { backgroundColor: c.accentSoft }]}>
          <Text style={[styles.author, { color: c.text }]}>{item.authorName}</Text>
          <Text style={[styles.body, { color: c.text }]}>{item.body}</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={[styles.time, { color: c.muted }]}>{formatNoteTime(item.createdAt)}</Text>
          <Pressable onPress={() => setReplyTo(item)} hitSlop={6}>
            <Text style={[styles.reply, { color: c.accent }]}>{t('notes.comments.reply')}</Text>
          </Pressable>
        </View>
        {childrenOf(item.id).map((child) => renderComment(child, depth + 1))}
      </View>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: c.card }]} onPress={(e) => e.stopPropagation()}>
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: c.text }]}>{t('notes.comments.title')}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={22} color={c.muted} />
            </Pressable>
          </View>
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {loading ? (
              <ActivityIndicator color={c.accent} style={{ marginVertical: 24 }} />
            ) : roots.length === 0 ? (
              <Text style={[styles.empty, { color: c.muted }]}>{t('notes.comments.empty')}</Text>
            ) : (
              roots.map((r) => renderComment(r))
            )}
          </ScrollView>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {replyTo && (
              <View style={[styles.replyBanner, { borderColor: c.border }]}>
                <Text style={[styles.replyBannerTxt, { color: c.muted }]} numberOfLines={1}>
                  {t('notes.comments.replyingTo')} {replyTo.authorName}
                </Text>
                <Pressable onPress={() => setReplyTo(null)}>
                  <X size={14} color={c.muted} />
                </Pressable>
              </View>
            )}
            <View style={[styles.inputRow, { borderTopColor: c.border }]}>
              <TextInput
                value={body}
                onChangeText={setBody}
                placeholder={t('notes.comments.placeholder')}
                placeholderTextColor={c.muted}
                style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.bg }]}
                multiline
                maxLength={500}
              />
              <Pressable onPress={() => void send()} disabled={!body.trim() || sending} style={styles.send}>
                <Send size={20} color={c.accent} />
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '78%',
    borderTopLeftRadius: radius['2xl'],
    borderTopRightRadius: radius['2xl'],
    paddingBottom: spacing.lg,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  title: { fontSize: 17, fontWeight: '800' },
  list: { paddingHorizontal: spacing.lg, maxHeight: 360 },
  empty: { textAlign: 'center', paddingVertical: 32, fontSize: 14 },
  row: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bubble: { borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  author: { fontSize: 12, fontWeight: '800', marginBottom: 2 },
  body: { fontSize: 14, lineHeight: 20 },
  metaRow: { flexDirection: 'row', gap: spacing.md, marginTop: 4, marginLeft: 4 },
  time: { fontSize: 11 },
  reply: { fontSize: 11, fontWeight: '700' },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: spacing.lg,
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    marginBottom: spacing.xs,
  },
  replyBannerTxt: { flex: 1, fontSize: 12 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 14,
    maxHeight: 88,
  },
  send: { padding: spacing.sm },
});
