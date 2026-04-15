import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowLeft, MessageCircle, Search } from 'lucide-react-native';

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
};

export default function DiscoverUsersScreen({ userId, onBack, onOpenedDm }: Props) {
  const { theme } = useShellTheme();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [openingPeerId, setOpeningPeerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<DiscoverableDmUser[]>([]);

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
        <View style={styles.spacer} />
      </View>

      <View style={styles.searchWrap}>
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
            placeholder="Search by name or user ID"
            placeholderTextColor={theme.placeholder}
            autoCorrect={false}
            autoCapitalize="none"
            style={[styles.searchInput, { color: theme.text }]}
          />
        </View>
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

        {users.map((user) => {
          const initials = user.displayName
            .split(/\s+/)
            .map((w) => w[0] || '')
            .join('')
            .slice(0, 2)
            .toUpperCase();
          const fallbackAvatar = avatarStyleForGender(user.gender);
          const isOpening = openingPeerId === user.peerUserId;
          return (
            <View
              key={user.peerUserId}
              style={[styles.row, { borderColor: theme.listRowBorder, backgroundColor: theme.listRowBg }]}
            >
              <View style={styles.rowTop}>
                {user.avatarUrl ? (
                  <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, { backgroundColor: fallbackAvatar.bg }]}>
                    <Text style={[styles.avatarText, { color: fallbackAvatar.fg }]}>
                      {fallbackAvatar.glyph || initials || '?'}
                    </Text>
                  </View>
                )}
                <View style={styles.meta}>
                  <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                    {user.displayName}
                  </Text>
                  <Text style={[styles.idLine, { color: theme.textMuted }]} numberOfLines={1}>
                    {user.circleId}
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
  spacer: { width: 42 },
  searchWrap: { paddingHorizontal: 14, paddingTop: 12, gap: 10 },
  searchField: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    minHeight: 44,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  avatarText: { fontSize: 16, fontWeight: '800' },
  meta: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '800' },
  idLine: { marginTop: 3, fontSize: 13, fontWeight: '600' },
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
