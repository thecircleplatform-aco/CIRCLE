import React, { useCallback } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import NoteCard from '../notes/NoteCard';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { CircleNote } from '../../lib/notesApi';
import { youPageBackground } from './youPageColors';
import ProfileFeedEmptyState from './ProfileFeedEmptyState';

type Props = {
  items: CircleNote[];
  sessionUserId: string;
  profileIsSelf: boolean;
  loading: boolean;
  error: string | null;
  contentPaddingBottom: number;
  ListHeaderComponent?: React.ReactElement | null;
  ListEmptyComponent?: React.ReactElement | null;
  onComments: (note: CircleNote) => void;
  onPin: (note: CircleNote) => void;
  onUpdated: (note: CircleNote) => void;
};

export default function ProfileNotesFeed({
  items,
  sessionUserId,
  profileIsSelf,
  loading,
  error,
  contentPaddingBottom,
  ListHeaderComponent,
  ListEmptyComponent,
  onComments,
  onPin,
  onUpdated,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const pageBg = youPageBackground(theme.mode);

  const renderItem = useCallback(
    ({ item, index }: { item: CircleNote; index: number }) => (
      <View style={styles.cardWrap}>
        <NoteCard
          note={item}
          sessionUserId={sessionUserId}
          isOwner={profileIsSelf}
          index={index}
          onComments={onComments}
          onPin={profileIsSelf ? onPin : undefined}
          onUpdated={onUpdated}
        />
      </View>
    ),
    [sessionUserId, profileIsSelf, onComments, onPin, onUpdated]
  );

  const defaultEmpty = (
    <View style={styles.empty}>
      {loading ? (
        <ActivityIndicator color={theme.accent} />
      ) : error ? (
        <Text style={{ color: theme.textMuted, textAlign: 'center' }}>{error}</Text>
      ) : (
        <ProfileFeedEmptyState
          message={profileIsSelf ? t('notes.profile.emptySelf') : t('notes.profile.emptyOther')}
        />
      )}
    </View>
  );

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      style={[styles.list, { backgroundColor: pageBg }]}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: contentPaddingBottom },
        items.length === 0 && styles.contentEmpty,
      ]}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={ListHeaderComponent ?? undefined}
      ListEmptyComponent={ListEmptyComponent ?? defaultEmpty}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingTop: 0 },
  contentEmpty: { flexGrow: 1 },
  cardWrap: { width: '100%' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, minHeight: 160 },
});
