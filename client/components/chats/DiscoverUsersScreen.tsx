import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ArrowLeft, MessageCircle, Plus, Search, SlidersHorizontal } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  discoverUsersForDmApi,
  openDmApi,
  type DiscoverableDmUser,
} from '../../lib/circleSpacesApi';
import { avatarStyleForGender } from '../../lib/userGender';

type Props = {
  userId: string | null;
  onBack: () => void;
  onOpenedDm: (peerUserId: string) => void;
  /** Opens new chat by user ID (e.g. FindUserByIdModal); shown as + in the top bar. */
  onNewChat?: () => void;
};

export default function DiscoverUsersScreen({ userId, onBack, onOpenedDm, onNewChat }: Props) {
  const { theme } = useShellTheme();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [openingPeerId, setOpeningPeerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<DiscoverableDmUser[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'nameAsc' | 'nameDesc'>('default');
  const [requireCircleId, setRequireCircleId] = useState(false);
  const [requireAvatar, setRequireAvatar] = useState(false);

  const loadUsers = useCallback(
    async (searchRaw: string) => {
      if (!userId) return;
      setLoading(true);
      setError(null);
      try {
        const rows = await discoverUsersForDmApi(userId, { limit: 60, search: searchRaw.trim() });
        setUsers(rows);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    if (!userId) return;
    void loadUsers('');
  }, [userId, loadUsers]);

  const onStartDm = useCallback(
    async (peerUserId: string) => {
      if (!userId) return;
      setOpeningPeerId(peerUserId);
      setError(null);
      try {
        await openDmApi(userId, peerUserId);
        onOpenedDm(peerUserId);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setOpeningPeerId(null);
      }
    },
    [onOpenedDm, userId]
  );

  const canSearch = useMemo(() => !loading && Boolean(userId), [loading, userId]);

  const filteredUsers = useMemo(() => {
    let rows = [...users];
    if (requireCircleId) {
      rows = rows.filter((u) => Boolean(u.circleId?.trim()));
    }
    if (requireAvatar) {
      rows = rows.filter((u) => Boolean(u.avatarUrl?.trim()));
    }
    if (sortBy === 'nameAsc') {
      rows.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }));
    } else if (sortBy === 'nameDesc') {
      rows.sort((a, b) => b.displayName.localeCompare(a.displayName, undefined, { sensitivity: 'base' }));
    }
    return rows;
  }, [users, requireCircleId, requireAvatar, sortBy]);

  const filtersActive =
    sortBy !== 'default' || requireCircleId || requireAvatar;

  const clearFilters = useCallback(() => {
    setSortBy('default');
    setRequireCircleId(false);
    setRequireAvatar(false);
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border, backgroundColor: theme.surface }]}>
        <Pressable
          onPress={onBack}
          style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="Back to chats"
        >
          <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Find private circles</Text>
        {onNewChat ? (
          <Pressable
            onPress={onNewChat}
            style={({ pressed }) => [styles.headerEndBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel="New chat"
          >
            <Plus size={22} color={theme.accent} strokeWidth={2.4} />
          </Pressable>
        ) : (
          <View style={styles.spacer} />
        )}
      </View>

      <View style={styles.searchWrap}>
        <View style={styles.searchTopRow}>
          <View
            style={[
              styles.searchField,
              { borderColor: theme.inputBorder, backgroundColor: theme.inputBg },
            ]}
          >
            <Search size={16} color={theme.textMuted} strokeWidth={2.3} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => void loadUsers(query)}
              placeholder="Search by name, ID, or interests..."
              placeholderTextColor={theme.placeholder}
              autoCorrect={false}
              autoCapitalize="none"
              style={[styles.searchInput, { color: theme.text }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={filtersOpen ? 'Close filters' : 'Open filters'}
            accessibilityState={{ expanded: filtersOpen }}
            onPress={() => setFiltersOpen((o) => !o)}
            style={({ pressed }) => [
              styles.filterBtn,
              {
                borderColor: filtersActive ? theme.accent : theme.inputBorder,
                backgroundColor: filtersActive ? theme.accentSoft : theme.inputBg,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <SlidersHorizontal
              size={17}
              color={filtersActive ? theme.accent : theme.icon}
              strokeWidth={2.2}
            />
          </Pressable>
        </View>
        {filtersOpen ? (
          <View
            style={[
              styles.filtersPanel,
              { borderColor: theme.border, backgroundColor: theme.surface },
            ]}
          >
            <Text style={[styles.filtersSectionLabel, { color: theme.textMuted }]}>Sort</Text>
            <View style={styles.filterChipsRow}>
              {(
                [
                  { key: 'default' as const, label: 'Default' },
                  { key: 'nameAsc' as const, label: 'Name A–Z' },
                  { key: 'nameDesc' as const, label: 'Name Z–A' },
                ] as const
              ).map(({ key, label }) => {
                const on = sortBy === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setSortBy(key)}
                    style={[
                      styles.filterChip,
                      {
                        borderColor: on ? theme.accent : theme.inputBorder,
                        backgroundColor: on ? theme.accentSoft : theme.inputBg,
                      },
                    ]}
                  >
                    <Text style={[styles.filterChipText, { color: on ? theme.accent : theme.text }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.filtersSectionLabel, { color: theme.textMuted }]}>Show</Text>
            <View style={styles.filterChipsRow}>
              <Pressable
                onPress={() => setRequireCircleId((v) => !v)}
                style={[
                  styles.filterChip,
                  {
                    borderColor: requireCircleId ? theme.accent : theme.inputBorder,
                    backgroundColor: requireCircleId ? theme.accentSoft : theme.inputBg,
                  },
                ]}
              >
                <Text
                  style={[styles.filterChipText, { color: requireCircleId ? theme.accent : theme.text }]}
                >
                  Has circle ID
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setRequireAvatar((v) => !v)}
                style={[
                  styles.filterChip,
                  {
                    borderColor: requireAvatar ? theme.accent : theme.inputBorder,
                    backgroundColor: requireAvatar ? theme.accentSoft : theme.inputBg,
                  },
                ]}
              >
                <Text style={[styles.filterChipText, { color: requireAvatar ? theme.accent : theme.text }]}>
                  Has photo
                </Text>
              </Pressable>
            </View>
            {filtersActive ? (
              <Pressable onPress={clearFilters} style={styles.clearFiltersBtn}>
                <Text style={[styles.clearFiltersText, { color: theme.accent }]}>Clear filters</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <Pressable
          onPress={() => void loadUsers(query)}
          disabled={!canSearch}
          style={({ pressed }) => [
            styles.searchBtn,
            { backgroundColor: theme.accent, opacity: !canSearch || pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.searchBtnText, { color: theme.accentFg }]}>
            {loading ? 'Loading…' : 'Search'}
          </Text>
        </Pressable>
      </View>

      {error ? (
        <View style={[styles.errorBox, { backgroundColor: theme.errorBg, borderColor: theme.errorBorder }]}>
          <Text style={[styles.errorText, { color: theme.errorText }]}>{error}</Text>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={theme.accent} />
          </View>
        ) : null}

        {!loading && users.length === 0 ? (
          <View style={[styles.emptyBox, { borderColor: theme.emptyBorder, backgroundColor: theme.emptyBg }]}>
            <Text style={[styles.emptyText, { color: theme.emptyText }]}>No visible users found.</Text>
          </View>
        ) : null}

        {!loading && users.length > 0 && filteredUsers.length === 0 ? (
          <View style={[styles.emptyBox, { borderColor: theme.emptyBorder, backgroundColor: theme.emptyBg }]}>
            <Text style={[styles.emptyText, { color: theme.emptyText }]}>
              No users match these filters. Try clearing filters or run Search again.
            </Text>
          </View>
        ) : null}

        {filteredUsers.map((user) => {
          const userMeta = user as DiscoverableDmUser & {
            interests?: string[] | string;
            tags?: string[] | string;
            bio?: string;
            status?: string;
            headline?: string;
            isOnline?: boolean;
          };
          const initials = user.displayName
            .split(/\s+/)
            .map((w) => w[0] || '')
            .join('')
            .slice(0, 2)
            .toUpperCase();
          const fallbackAvatar = avatarStyleForGender(user.gender);
          const isOpening = openingPeerId === user.peerUserId;
          const rawInterests = userMeta.interests ?? userMeta.tags;
          const interests = (Array.isArray(rawInterests)
            ? rawInterests
            : String(rawInterests ?? '')
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean)
          )
            .slice(0, 6)
            .filter((value, index, arr) => arr.indexOf(value) === index);
          const displayInterests =
            interests.length > 0 ? interests : ['Robotics', 'AI', 'Mobile Dev'];
          const shortBio =
            userMeta.bio?.trim() ||
            userMeta.status?.trim() ||
            userMeta.headline?.trim() ||
            'Open to meeting people with shared interests.';
          return (
            <View
              key={user.peerUserId}
              style={[styles.row, { borderColor: theme.listRowBorder, backgroundColor: theme.listRowBg }]}
            >
              <View style={styles.rowTop}>
                <View style={styles.avatarWrap}>
                  {user.avatarUrl ? (
                    <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: fallbackAvatar.bg }]}>
                      <Text style={[styles.avatarText, { color: fallbackAvatar.fg }]}>
                        {fallbackAvatar.glyph || initials || '?'}
                      </Text>
                    </View>
                  )}
                  <View
                    style={[
                      styles.onlineDot,
                      {
                        backgroundColor: userMeta.isOnline === false ? theme.textMuted : '#22c55e',
                        borderColor: theme.listRowBg,
                      },
                    ]}
                  />
                </View>
                <View style={styles.meta}>
                  <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                    {user.displayName}
                  </Text>
                  <Text style={[styles.idLine, { color: theme.textMuted }]} numberOfLines={1}>
                    {user.circleId}
                  </Text>
                  <View style={styles.tagsWrap}>
                    {displayInterests.map((interest) => (
                      <View
                        key={`${user.peerUserId}-${interest}`}
                        style={[
                          styles.tagPill,
                          { backgroundColor: theme.accentSoft, borderColor: theme.borderSubtle },
                        ]}
                      >
                        <Text style={[styles.tagText, { color: theme.textSecondary }]} numberOfLines={1}>
                          {interest}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <Text style={[styles.bioText, { color: theme.textMuted }]} numberOfLines={1}>
                    {shortBio}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => void onStartDm(user.peerUserId)}
                disabled={Boolean(openingPeerId)}
                style={({ pressed }) => [
                  styles.messageBtn,
                  { backgroundColor: theme.accent, opacity: pressed || Boolean(openingPeerId) ? 0.85 : 1 },
                ]}
              >
                <MessageCircle size={16} color={theme.accentFg} strokeWidth={2.3} />
                <Text style={[styles.messageBtnText, { color: theme.accentFg }]}>
                  {isOpening ? 'Opening…' : 'Message'}
                </Text>
              </Pressable>
            </View>
          );
        })}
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
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  iconBtn: { padding: 10, borderRadius: 12 },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  headerEndBtn: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  spacer: { width: 42 },
  searchWrap: { paddingHorizontal: 14, paddingTop: 12, gap: 10 },
  searchTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchField: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    minHeight: 44,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filtersPanel: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 8,
  },
  filtersSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  filterChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  clearFiltersBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginTop: 4,
  },
  clearFiltersText: {
    fontSize: 14,
    fontWeight: '700',
  },
  searchInput: { flex: 1, fontSize: 14, fontWeight: '600' },
  searchBtn: {
    borderRadius: 12,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: { fontSize: 15, fontWeight: '700' },
  errorBox: {
    marginTop: 10,
    marginHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 10,
  },
  errorText: { fontSize: 13, fontWeight: '600' },
  listContent: { padding: 14, paddingBottom: 26, gap: 10 },
  loadingWrap: { paddingVertical: 10, alignItems: 'center' },
  emptyBox: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  emptyText: { fontSize: 14, fontWeight: '600' },
  row: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 10,
  },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  avatarWrap: { width: 48, height: 48 },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  onlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  avatarText: { fontSize: 16, fontWeight: '800' },
  meta: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '800' },
  idLine: { marginTop: 3, fontSize: 13, fontWeight: '600' },
  tagsWrap: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagPill: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  tagText: { fontSize: 11, fontWeight: '600' },
  bioText: { marginTop: 7, fontSize: 12, fontWeight: '500' },
  messageBtn: {
    minHeight: 40,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  messageBtnText: { fontSize: 14, fontWeight: '700' },
});
