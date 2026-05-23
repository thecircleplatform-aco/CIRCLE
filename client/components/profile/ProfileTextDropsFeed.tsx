import React, { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import DropCard from '../drops/DropCard';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { DropPost } from '../../lib/dropsApi';
import ProfileFeedEmptyState from './ProfileFeedEmptyState';

type Props = {
  items: DropPost[];
  userId: string | null;
  viewerDisplayName: string;
  viewerAvatarUrl: string | null;
  onOpenFeedPreview: (item: DropPost) => void;
  onDeleteDrop: (postId: string) => void;
  contentPaddingBottom: number;
  emptyMessage: string;
  ListHeaderComponent?: React.ReactElement | null;
  ListEmptyComponent?: React.ReactElement | null;
};

/** Text drops in the You library — same DropCard layout as the main Drops tab. */
export default function ProfileTextDropsFeed({
  items,
  userId,
  viewerDisplayName,
  viewerAvatarUrl,
  onOpenFeedPreview,
  onDeleteDrop,
  contentPaddingBottom,
  emptyMessage,
  ListHeaderComponent,
  ListEmptyComponent,
}: Props) {
  const pageBg = useShellTheme().theme.bg;

  const renderItem = useCallback(
    ({ item }: { item: DropPost }) => (
      <Pressable
        onPress={() => onOpenFeedPreview(item)}
        accessibilityRole="button"
        accessibilityLabel="Open drop in feed preview"
        style={({ pressed }) => [styles.cardPress, pressed && styles.cardPressActive]}
      >
        <DropCard
          item={item}
          viewerUserId={userId}
          viewerDisplayName={viewerDisplayName}
          viewerAvatarUrl={viewerAvatarUrl}
          isMediaActive={false}
          onLike={() => {}}
          onSave={() => {}}
          onEdit={() => {}}
          onDelete={onDeleteDrop}
          onJoinCircle={async () => {}}
          onTranslate={() => {}}
          onFollowChange={() => {}}
          onFollowRequest={async () => false}
          onCommentPosted={() => {}}
          onOpenFeedPreview={() => onOpenFeedPreview(item)}
          feedSpacing="default"
        />
      </Pressable>
    ),
    [userId, viewerDisplayName, viewerAvatarUrl, onOpenFeedPreview, onDeleteDrop]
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
      ListEmptyComponent={
        ListEmptyComponent ?? <ProfileFeedEmptyState message={emptyMessage} />
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingTop: 0 },
  contentEmpty: { flexGrow: 1 },
  cardPress: { width: '100%' },
  cardPressActive: { opacity: 0.94 },
});
