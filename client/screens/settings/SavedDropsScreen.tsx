import { ArrowLeft, Bookmark } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { DropPost } from '../../lib/dropsApi';
import DropCard from '../../components/drops/DropCard';

type Props = {
  onBack: () => void;
  loading: boolean;
  error: string | null;
  items: DropPost[];
  userId: string | null;
  viewerDisplayName: string;
  viewerAvatarUrl: string | null;
  onToggleSave: (postId: string) => Promise<void> | void;
};

export default function SavedDropsScreen({
  onBack,
  loading,
  error,
  items,
  userId,
  viewerDisplayName,
  viewerAvatarUrl,
  onToggleSave,
}: Props) {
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
            style={styles.card}
          >
            <DropCard
              item={item}
              viewerUserId={userId}
              viewerDisplayName={viewerDisplayName}
              viewerAvatarUrl={viewerAvatarUrl}
              isMediaActive
              onLike={() => {}}
              onSave={(postId) => void onToggleSave(postId)}
              onEdit={() => {}}
              onDelete={() => {}}
              onJoinCircle={() => {}}
              onTranslate={() => {}}
              onFollowChange={() => {}}
              onFollowRequest={async () => false}
              onCommentPosted={() => {}}
            />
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
  iconBtn: { padding: 10, borderRadius: 8 },
  title: { flex: 1, textAlign: 'center', fontWeight: '900', fontSize: 17 },
  spacer: { width: 42 },
  content: { paddingHorizontal: 0, paddingTop: 8, gap: 0, paddingBottom: 40 },
  empty: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    gap: 6,
    alignItems: 'flex-start',
    marginHorizontal: 16,
  },
  emptyText: { fontWeight: '800', fontSize: 15 },
  note: { fontWeight: '600' },
  card: {},
  error: {
    borderWidth: 1,
    borderRadius: 7,
    padding: 10,
    fontWeight: '600',
    marginHorizontal: 16,
  },
});
