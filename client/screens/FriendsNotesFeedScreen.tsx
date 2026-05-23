import { ChevronLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import NoteCard from '../components/notes/NoteCard';
import NoteCommentsSheet from '../components/notes/NoteCommentsSheet';
import { notesPalette } from '../components/notes/notesTheme';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { fetchFriendsNotesFeedApi, type CircleNote } from '../lib/notesApi';
import { spacing } from '../src/shared/theme/tokens';

export type FriendsNotesFeedScreenProps = {
  sessionUserId: string;
  darkMode?: boolean;
  onBack: () => void;
};

export default function FriendsNotesFeedScreen({
  sessionUserId,
  darkMode = false,
  onBack,
}: FriendsNotesFeedScreenProps) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const c = notesPalette(theme, darkMode);

  const [notes, setNotes] = useState<CircleNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [commentsNote, setCommentsNote] = useState<CircleNote | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const out = await fetchFriendsNotesFeedApi(sessionUserId, { limit: 25 });
      setNotes(out.notes);
    } finally {
      setLoading(false);
    }
  }, [sessionUserId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]} edges={['top', 'left', 'right']}>
      <View style={[styles.header, { borderBottomColor: c.border }]}>
        <Pressable onPress={onBack} hitSlop={12}>
          <ChevronLeft size={28} color={c.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: c.text }]}>{t('notes.feed.friendsTitle')}</Text>
          <Text style={[styles.sub, { color: c.muted }]}>{t('notes.feed.friendsSub')}</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator color={c.accent} style={{ marginTop: 48 }} />
        ) : notes.length === 0 ? (
          <Text style={[styles.empty, { color: c.muted }]}>{t('notes.feed.empty')}</Text>
        ) : (
          notes.map((note, index) => (
            <NoteCard
              key={note.id}
              note={note}
              sessionUserId={sessionUserId}
              darkMode={darkMode}
              index={index}
              onComments={setCommentsNote}
              onUpdated={(n) => setNotes((prev) => prev.map((x) => (x.id === n.id ? n : x)))}
            />
          ))
        )}
      </ScrollView>
      <NoteCommentsSheet
        visible={Boolean(commentsNote)}
        note={commentsNote}
        sessionUserId={sessionUserId}
        darkMode={darkMode}
        onClose={() => setCommentsNote(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '800' },
  sub: { fontSize: 12, marginTop: 2 },
  scroll: { padding: spacing.md, paddingBottom: spacing['4xl'] },
  empty: { textAlign: 'center', marginTop: 64, fontSize: 15, lineHeight: 22 },
});
