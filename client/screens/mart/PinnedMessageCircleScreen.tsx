import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChannelVerifiedBadge } from '../../components/circle/ChannelVerifiedBadge';
import { MiniCircleRowAvatar } from '../../components/mart/MiniCircleRowAvatar';
import { MiniCirclePublisherRow } from '../../components/mart/MiniCirclePublisherRow';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { ChatScreenProps } from '../ChatScreen';
import {
  fetchPinnedMessagesApi,
  type CircleCatalogItem,
  type PinnedMessageRef,
} from '../../lib/circleCatalogApi';
import { sourceModeToChatMode } from '../../lib/circleCatalogHelpers';
import { OFFICIAL_PUBLISHER_FALLBACK } from '../../lib/officialPublisher';
import { ensureSession } from '../../lib/circleSession';
import type { VerificationStarVariant } from '../../lib/verificationStarTypes';

type Props = {
  onBack: () => void;
  onOpenMessageThread?: ChatScreenProps['onOpenMessageThread'];
  catalogItem?: CircleCatalogItem | null;
};

export default function PinnedMessageCircleScreen({ onBack, onOpenMessageThread, catalogItem }: Props) {
  const { theme } = useShellTheme();
  const verificationVariant = (catalogItem?.verificationVariant ||
    OFFICIAL_PUBLISHER_FALLBACK.verificationVariant) as VerificationStarVariant;
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<PinnedMessageRef[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await ensureSession();
      setItems(await fetchPinnedMessagesApi(s.userId));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openItem = useCallback(
    (item: PinnedMessageRef) => {
      if (!onOpenMessageThread) return;
      onOpenMessageThread({
        messageId: item.messageId,
        chatId: item.chatId,
        chatRoute: {
          mode: sourceModeToChatMode(item.sourceMode),
          targetId: item.sourceTargetId,
        },
      });
    },
    [onOpenMessageThread]
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: theme.border, backgroundColor: theme.surface }]}>
        <Pressable onPress={onBack} style={styles.backBtn} accessibilityRole="button">
          <ChevronLeft color={theme.icon} size={24} strokeWidth={2.2} />
        </Pressable>
        <MiniCircleRowAvatar kind="pinned_messages" size={40} borderColor={theme.listAvatarBorder} />
        <View style={styles.headerText}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {catalogItem?.title || 'Pinned Messages'}
            </Text>
            <ChannelVerifiedBadge size={18} variant={verificationVariant} />
          </View>
          <MiniCirclePublisherRow
            displayName={catalogItem?.publisherDisplayName || OFFICIAL_PUBLISHER_FALLBACK.publisherDisplayName}
            verificationVariant={verificationVariant}
            compact
          />
        </View>
      </View>
      {loading ? (
        <ActivityIndicator color={theme.accent} style={{ marginTop: 32 }} />
      ) : items.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textMuted }]}>
          No pinned messages yet. Pin a message from any chat to see it here.
        </Text>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => openItem(item)}
              style={[styles.row, { borderColor: theme.border, backgroundColor: theme.card }]}
            >
              <Text style={[styles.source, { color: theme.accent }]} numberOfLines={1}>
                {item.sourceChatTitle || 'Chat'}
              </Text>
              <Text style={[styles.snippet, { color: theme.text }]} numberOfLines={3}>
                {item.snippet}
              </Text>
              <Text style={[styles.meta, { color: theme.textMuted }]}>
                {item.senderLabel} · pinned {new Date(item.pinnedAt).toLocaleDateString()}
              </Text>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { flexShrink: 1, fontSize: 17, fontWeight: '900' },
  list: { padding: 16, gap: 10 },
  row: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  source: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  snippet: { fontSize: 15, lineHeight: 20 },
  meta: { fontSize: 12, marginTop: 6 },
  empty: { textAlign: 'center', marginTop: 40, paddingHorizontal: 24, lineHeight: 20 },
});
