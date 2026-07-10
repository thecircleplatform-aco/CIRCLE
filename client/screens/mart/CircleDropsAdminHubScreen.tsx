import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ChevronRight } from 'lucide-react-native';

import CircleDropsHubScreen from './CircleDropsHubScreen';
import { MiniCircleOfficialShell } from './MiniCircleOfficialShell';
import type { CircleCatalogItem } from '../../lib/circleCatalogApi';
import { fetchMyStudioCircles, type CreatorStudioCircle } from '../../lib/creatorStudioApi';
import { prepareChatApiSession } from '../../lib/circleSession';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  onBack: () => void;
  catalogItem?: CircleCatalogItem | null;
  onOpenChat?: (slugOrId: string) => void;
};

export default function CircleDropsAdminHubScreen({ onBack, catalogItem, onOpenChat }: Props) {
  const { theme } = useShellTheme();
  const [loading, setLoading] = useState(true);
  const [circles, setCircles] = useState<CreatorStudioCircle[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<CreatorStudioCircle | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await prepareChatApiSession();
      const rows = await fetchMyStudioCircles(s.userId);
      setCircles(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your Circles.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(
    () => [...circles].sort((a, b) => String(a.title).localeCompare(String(b.title))),
    [circles]
  );

  if (selected) {
    return (
      <CircleDropsHubScreen
        circleId={selected.id}
        circleSlug={selected.slug}
        circleTitle={selected.title}
        viewerIsAdmin
        isMember
        onBack={() => setSelected(null)}
        onOpenChat={onOpenChat}
        catalogItem={catalogItem}
      />
    );
  }

  return (
    <MiniCircleOfficialShell kind="circle_manager" catalogItem={catalogItem} onBack={onBack}>
      <ScrollView contentContainerStyle={styles.pad}>
        <Text style={[styles.title, { color: theme.text }]}>Circle Drops</Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>
          Each Circle you admin gets its own Drops page. Share updates, media, and announcements — members can chat in the Circle too.
        </Text>
        {loading ? <ActivityIndicator color={theme.accent} style={styles.loader} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!loading && !sorted.length ? (
          <Text style={[styles.empty, { color: theme.textMuted }]}>
            No admin Circles yet. Publish a public Circle from Circle Studio to get a Drops hub.
          </Text>
        ) : null}
        {sorted.map((circle) => (
          <Pressable
            key={circle.id}
            onPress={() => setSelected(circle)}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: theme.surface, borderColor: theme.border },
              pressed && { opacity: 0.9 },
            ]}
          >
            <View style={styles.rowMeta}>
              <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                {circle.title}
              </Text>
              <Text style={[styles.rowSub, { color: theme.textMuted }]} numberOfLines={1}>
                @{circle.slug}.circle · Admin Drops
              </Text>
            </View>
            <ChevronRight size={18} color={theme.icon} strokeWidth={2.2} />
          </Pressable>
        ))}
      </ScrollView>
    </MiniCircleOfficialShell>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '900' },
  sub: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  loader: { marginTop: 24 },
  error: { color: '#e53935', fontSize: 13, fontWeight: '600' },
  empty: { fontSize: 14, lineHeight: 20, fontWeight: '500', marginTop: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowMeta: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '800' },
  rowSub: { fontSize: 12.5, fontWeight: '600' },
});
