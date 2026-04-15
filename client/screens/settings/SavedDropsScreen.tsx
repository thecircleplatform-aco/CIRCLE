import { ArrowLeft, Bookmark } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type SavedDrop = {
  id: string;
  title: string;
  subtitle: string | null;
  kind: 'post' | 'video';
  circleSlug: string;
  savedAt: number;
};

type Props = {
  onBack: () => void;
  loading: boolean;
  error: string | null;
  items: SavedDrop[];
};

export default function SavedDropsScreen({ onBack, loading, error, items }: Props) {
  const { mode, theme } = useShellTheme();
  const dark = mode === 'dark';
  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]} onPress={onBack}>
          <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Saved Drops</Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <Text style={[styles.note, { color: theme.textMuted }]}>Loading saved drops...</Text>
        ) : null}
        {error ? (
          <Text
            style={[
              styles.error,
              { color: theme.errorText, backgroundColor: theme.errorBg, borderColor: theme.errorBorder },
            ]}
          >
            {error}
          </Text>
        ) : null}
        {!loading && !error && items.length === 0 ? (
          <View style={[styles.empty, { borderColor: theme.emptyBorder, backgroundColor: theme.emptyBg }]}>
            <Bookmark size={18} color={theme.textMuted} />
            <Text style={[styles.emptyText, { color: theme.text }]}>No saved drops yet.</Text>
            <Text style={[styles.note, { color: theme.textMuted }]}>
              Save posts in feed and they will appear here.
            </Text>
          </View>
        ) : null}
        {items.map((item) => (
          <View
            key={item.id}
            style={[styles.card, { borderColor: theme.border, backgroundColor: theme.surface2 }]}
          >
            <Text style={[styles.cardTitle, { color: theme.text }]}>{item.title || 'Untitled drop'}</Text>
            {item.subtitle ? (
              <Text style={[styles.cardSub, { color: theme.textSecondary }]}>{item.subtitle}</Text>
            ) : null}
            <Text style={[styles.cardMeta, { color: theme.textMuted }]}>
              {item.kind === 'video' ? 'Video' : 'Post'} · {item.circleSlug}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  iconBtn: { padding: 10, borderRadius: 12 },
  title: { flex: 1, textAlign: 'center', fontWeight: '900', fontSize: 17 },
  spacer: { width: 42 },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  empty: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 6,
    alignItems: 'flex-start',
  },
  emptyText: { fontWeight: '800', fontSize: 15 },
  note: { fontWeight: '600' },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 5,
  },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  cardSub: { fontSize: 13, fontWeight: '500' },
  cardMeta: { fontSize: 12, fontWeight: '700' },
  error: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    fontWeight: '600',
  },
});
