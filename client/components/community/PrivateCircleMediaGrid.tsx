import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveAbsoluteCircleMediaUrl } from '../../lib/circleApiEnv';
import { listPrivateCircleMediaApi, type PrivateCircleMediaItem } from '../../lib/community/privateCirclesApi';
import { spacing } from '../../src/shared/theme/tokens';

type Props = {
  userId: string | null;
  privateCircleId: string;
  onOpenChat: (chatId: string) => void;
};

const COLS = 3;
const GAP = 4;
const cellSize = Math.floor((Dimensions.get('window').width - spacing.lg * 2 - GAP * (COLS - 1)) / COLS);

export default function PrivateCircleMediaGrid({ userId, privateCircleId, onOpenChat }: Props) {
  const { theme } = useShellTheme();
  const [items, setItems] = useState<PrivateCircleMediaItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      setItems(await listPrivateCircleMediaApi(userId, privateCircleId, { limit: 90 }));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [userId, privateCircleId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <ActivityIndicator color={theme.accent} style={{ marginTop: spacing.xl }} />;
  }

  if (!items.length) {
    return (
      <Text style={[styles.empty, { color: theme.textMuted }]}>
        Shared photos and videos from all channels will appear here.
      </Text>
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(i) => i.messageId}
      numColumns={COLS}
      columnWrapperStyle={styles.row}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 80 }}
      initialNumToRender={18}
      maxToRenderPerBatch={12}
      windowSize={8}
      removeClippedSubviews
      renderItem={({ item }) => {
        const uri = resolveAbsoluteCircleMediaUrl(item.thumbUrl || item.mediaUrl);
        return (
          <Pressable onPress={() => onOpenChat(item.chatId)} style={styles.cell}>
            {uri ? (
              <Image source={{ uri }} style={styles.img} resizeMode="cover" />
            ) : (
              <View style={[styles.img, { backgroundColor: theme.surface }]} />
            )}
            {item.type === 'video' ? (
              <View style={styles.videoBadge}>
                <Text style={styles.videoBadgeText}>▶</Text>
              </View>
            ) : null}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  empty: { textAlign: 'center', padding: spacing['2xl'], fontSize: 14, lineHeight: 20 },
  row: { gap: GAP, marginBottom: GAP },
  cell: { width: cellSize, height: cellSize, borderRadius: 8, overflow: 'hidden' },
  img: { width: '100%', height: '100%' },
  videoBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  videoBadgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
});
