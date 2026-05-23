import { ArrowLeft, Bookmark, Heart, Upload } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SegmentTabs } from '../../components/SegmentTabs';
import PremiumSurface from '../../components/premium/PremiumSurface';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import type { DropPost } from '../../lib/dropsApi';
import { profileRadius, profileSpace } from '../../lib/premium/profileTokens';
import DropCard from '../../components/drops/DropCard';

type SourceTab = 'saved' | 'uploads' | 'liked';
type MediaFilter = 'all' | 'images' | 'videos' | 'voice';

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

function startOfMonthMs(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

function monthLabel(ms: number) {
  return new Date(ms).toLocaleString(undefined, { month: 'long', year: 'numeric' });
}

function matchesFilter(item: DropPost, filter: MediaFilter) {
  if (filter === 'all') return true;
  if (filter === 'images') return item.postType === 'image' || item.postType === 'carousel';
  if (filter === 'videos') return item.postType === 'video' || Boolean(item.videoUrl);
  return false;
}

function DropGridTile({
  item,
  onPress,
}: {
  item: DropPost;
  onPress?: () => void;
}) {
  const uri = item.imageUrl || item.videoUrl;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.gridTile, pressed && { opacity: 0.9 }]}>
      {uri ? (
        <Image source={{ uri }} style={styles.gridImg} resizeMode="cover" />
      ) : (
        <View style={[styles.gridImg, styles.gridFallback]}>
          <Text style={styles.gridFallbackText} numberOfLines={3}>
            {item.text || 'Drop'}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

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
  const [sourceTab, setSourceTab] = useState<SourceTab>('saved');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');

  const sourceItems = useMemo(() => {
    if (sourceTab === 'saved') return items;
    return [] as DropPost[];
  }, [items, sourceTab]);

  const filtered = useMemo(
    () => sourceItems.filter((it) => matchesFilter(it, mediaFilter)),
    [sourceItems, mediaFilter]
  );

  const monthStart = startOfMonthMs();
  const recent = useMemo(() => filtered.filter((it) => it.createdAt >= monthStart), [filtered, monthStart]);
  const olderGroups = useMemo(() => {
    const map = new Map<string, DropPost[]>();
    for (const it of filtered) {
      if (it.createdAt >= monthStart) continue;
      const key = monthLabel(it.createdAt);
      const arr = map.get(key) ?? [];
      arr.push(it);
      map.set(key, arr);
    }
    return [...map.entries()];
  }, [filtered, monthStart]);

  const filterChips: { key: MediaFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'images', label: 'Images' },
    { key: 'videos', label: 'Videos' },
    { key: 'voice', label: 'Voice' },
  ];

  const emptyCopy =
    sourceTab === 'saved'
      ? 'No saved drops yet.'
      : sourceTab === 'uploads'
        ? 'My uploads will appear here when the uploads API is available.'
        : 'Liked drops will appear here when likes are synced to this view.';

  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(mode) }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]} onPress={onBack}>
          <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>My Drops</Text>
        <View style={styles.spacer} />
      </View>

      <View style={styles.tabsWrap}>
        <SegmentTabs<SourceTab>
          variant="brand"
          compact
          value={sourceTab}
          onChange={setSourceTab}
          options={[
            { key: 'saved', label: 'Saved' },
            { key: 'uploads', label: 'My uploads' },
            { key: 'liked', label: 'Liked' },
          ]}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        {filterChips.map((chip) => {
          const on = mediaFilter === chip.key;
          return (
            <Pressable
              key={chip.key}
              onPress={() => setMediaFilter(chip.key)}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: on ? theme.accentSoft : theme.surface2,
                  borderColor: on ? theme.accent : theme.borderSubtle,
                },
                pressed && { opacity: 0.88 },
              ]}
            >
              <Text style={[styles.chipLabel, { color: on ? theme.accent : theme.textSecondary }]}>{chip.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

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

        {!loading && !error && filtered.length === 0 ? (
          <PremiumSurface style={styles.empty} padded>
            {sourceTab === 'saved' ? (
              <Bookmark size={20} color={theme.textMuted} />
            ) : sourceTab === 'uploads' ? (
              <Upload size={20} color={theme.textMuted} />
            ) : (
              <Heart size={20} color={theme.textMuted} />
            )}
            <Text style={[styles.emptyText, { color: theme.text }]}>{emptyCopy}</Text>
            {sourceTab === 'saved' ? (
              <Text style={[styles.note, { color: theme.textMuted }]}>
                Save posts in feed and they will appear here.
              </Text>
            ) : null}
          </PremiumSurface>
        ) : null}

        {recent.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.accent }]}>This month</Text>
            <View style={styles.grid}>
              {recent.map((item) => (
                <DropGridTile key={item.id} item={item} />
              ))}
            </View>
          </View>
        ) : null}

        {olderGroups.map(([label, group]) => (
          <View key={label} style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>{label}</Text>
            {group.map((item) => (
              <View key={item.id} style={styles.card}>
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
  tabsWrap: { paddingHorizontal: profileSpace.lg, paddingVertical: profileSpace.sm },
  chipsRow: {
    flexDirection: 'row',
    gap: profileSpace.sm,
    paddingHorizontal: profileSpace.lg,
    paddingBottom: profileSpace.sm,
  },
  chip: {
    paddingHorizontal: profileSpace.md,
    paddingVertical: profileSpace.sm,
    borderRadius: profileRadius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipLabel: { fontSize: 13, fontWeight: '700' },
  content: { paddingHorizontal: profileSpace.lg, paddingTop: profileSpace.sm, gap: profileSpace.lg, paddingBottom: 40 },
  section: { gap: profileSpace.sm },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: profileSpace.sm,
  },
  gridTile: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: profileRadius.sm,
    overflow: 'hidden',
  },
  gridImg: { width: '100%', height: '100%', backgroundColor: '#1e293b' },
  gridFallback: { alignItems: 'center', justifyContent: 'center', padding: 6 },
  gridFallbackText: { fontSize: 10, fontWeight: '600', color: '#94a3b8', textAlign: 'center' },
  empty: { gap: 8, alignItems: 'flex-start' },
  emptyText: { fontWeight: '800', fontSize: 15 },
  note: { fontWeight: '600' },
  card: {},
  error: {
    borderWidth: 1,
    borderRadius: 7,
    padding: 10,
    fontWeight: '600',
  },
});
