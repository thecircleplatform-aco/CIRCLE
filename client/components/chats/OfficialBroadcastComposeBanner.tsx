import React, { useCallback, useEffect, useState } from 'react';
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
import { Search, X } from 'lucide-react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import { discoverUsersForDmApi, type DiscoverableDmUser } from '../../lib/circleSpacesApi';

export type BroadcastAudience = 'all' | 'specific';

type Props = {
  sessionUserId: string;
  audience: BroadcastAudience;
  onAudienceChange: (mode: BroadcastAudience) => void;
  selectedUsers: DiscoverableDmUser[];
  onSelectedUsersChange: (users: DiscoverableDmUser[]) => void;
};

export function OfficialBroadcastComposeBanner({
  sessionUserId,
  audience,
  onAudienceChange,
  selectedUsers,
  onSelectedUsersChange,
}: Props) {
  const { theme } = useShellTheme();
  const { lang } = useAppUiLocale();
  const isZh = lang === 'zh';
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<DiscoverableDmUser[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (audience !== 'specific') {
      setSearch('');
      setResults([]);
      return undefined;
    }
    const q = search.trim();
    if (q.length < 2) {
      setResults([]);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      void discoverUsersForDmApi(sessionUserId, { limit: 24, search: q })
        .then((rows) => {
          if (!cancelled) setResults(rows);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [audience, search, sessionUserId]);

  const addUser = useCallback(
    (user: DiscoverableDmUser) => {
      if (selectedUsers.some((u) => u.peerUserId === user.peerUserId)) return;
      onSelectedUsersChange([...selectedUsers, user]);
      setSearch('');
      setResults([]);
    },
    [onSelectedUsersChange, selectedUsers]
  );

  const removeUser = useCallback(
    (peerUserId: string) => {
      onSelectedUsersChange(selectedUsers.filter((u) => u.peerUserId !== peerUserId));
    },
    [onSelectedUsersChange, selectedUsers]
  );

  return (
    <View style={[styles.wrap, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
      <View style={styles.segmentRow}>
        {(['all', 'specific'] as const).map((mode) => {
          const active = audience === mode;
          return (
            <Pressable
              key={mode}
              onPress={() => onAudienceChange(mode)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? theme.accent : theme.inputBg,
                  borderColor: active ? theme.accent : theme.border,
                },
              ]}
            >
              <Text style={[styles.segmentText, { color: active ? theme.accentFg : theme.text }]}>
                {mode === 'all' ? (isZh ? '所有用户' : 'All users') : isZh ? '指定用户' : 'Specific users'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {audience === 'specific' ? (
        <View style={styles.specificBlock}>
          {selectedUsers.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {selectedUsers.map((user) => (
                <View
                  key={user.peerUserId}
                  style={[styles.chip, { backgroundColor: theme.accentSoft, borderColor: theme.border }]}
                >
                  <Text style={[styles.chipText, { color: theme.text }]} numberOfLines={1}>
                    {user.displayName}
                  </Text>
                  <Pressable
                    onPress={() => removeUser(user.peerUserId)}
                    hitSlop={8}
                    accessibilityLabel={isZh ? '移除' : 'Remove'}
                  >
                    <X size={14} color={theme.textMuted} strokeWidth={2.4} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}

          <View style={[styles.searchRow, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
            <Search size={18} color={theme.textMuted} strokeWidth={2.2} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={isZh ? '按姓名或 Circle ID 搜索' : 'Search by name or Circle ID'}
              placeholderTextColor={theme.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.searchInput, { color: theme.text }]}
            />
            {searching ? <ActivityIndicator size="small" color={theme.accent} /> : null}
          </View>

          {results.length > 0 ? (
            <View style={[styles.results, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              {results.map((user) => {
                const picked = selectedUsers.some((u) => u.peerUserId === user.peerUserId);
                const avatar = user.avatarUrl?.trim()
                  ? user.avatarUrl.trim()
                  : resolveCircleAvatarUrl({
                      iconUrl: user.avatarUrl,
                      title: user.displayName,
                      slug: user.circleId || user.peerUserId,
                    });
                return (
                  <Pressable
                    key={user.peerUserId}
                    disabled={picked}
                    onPress={() => addUser(user)}
                    style={({ pressed }) => [
                      styles.resultRow,
                      { borderBottomColor: theme.border, opacity: picked ? 0.45 : pressed ? 0.75 : 1 },
                    ]}
                  >
                    {avatar ? (
                      <Image source={{ uri: avatar }} style={styles.resultAvatar} />
                    ) : (
                      <View style={[styles.resultAvatar, { backgroundColor: theme.accentSoft }]} />
                    )}
                    <View style={styles.resultText}>
                      <Text style={[styles.resultName, { color: theme.text }]} numberOfLines={1}>
                        {user.displayName}
                      </Text>
                      {user.circleId ? (
                        <Text style={[styles.resultMeta, { color: theme.textMuted }]} numberOfLines={1}>
                          @{user.circleId}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 10,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '800',
  },
  specificBlock: {
    gap: 8,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    maxWidth: 180,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    paddingVertical: 8,
  },
  results: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    maxHeight: 220,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  resultAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  resultText: {
    flex: 1,
    minWidth: 0,
  },
  resultName: {
    fontSize: 15,
    fontWeight: '700',
  },
  resultMeta: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
});
