import { ArrowLeft, ChevronRight } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import {
  fetchMyBlockedUsersApi,
  fetchUserProfileFollowsApi,
  unblockUserApi,
  type ProfileFollowUser,
} from '../../lib/circleSpacesApi';
import { avatarStyleForGender } from '../../lib/userGender';

export type ProfileConnectionsSegment = 'following' | 'followers' | 'blocked';

type Props = {
  userId: string;
  initialSegment: ProfileConnectionsSegment;
  onBack: () => void;
  onOpenUserProfile: (peerUserId: string) => void;
};

export default function ProfileConnectionsScreen({
  userId,
  initialSegment,
  onBack,
  onOpenUserProfile,
}: Props) {
  const { t } = useAppUiLocale();
  const { mode, theme } = useShellTheme();
  const dark = mode === 'dark';
  const [segment, setSegment] = useState<ProfileConnectionsSegment>(initialSegment);
  const [rows, setRows] = useState<ProfileFollowUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      if (segment === 'blocked') {
        setRows(await fetchMyBlockedUsersApi(userId));
      } else {
        setRows(
          await fetchUserProfileFollowsApi(userId, userId, {
            mode: segment === 'followers' ? 'followers' : 'following',
            limit: 80,
          })
        );
      }
    } catch (e) {
      setRows([]);
      setErr(humanizeCircleFetchError(e, t));
    } finally {
      setLoading(false);
    }
  }, [segment, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const title =
    segment === 'blocked' ? 'Blocked' : segment === 'followers' ? 'Circled by' : 'Circling';

  const emptyCopy =
    segment === 'blocked'
      ? 'No blocked accounts.'
      : segment === 'followers'
        ? 'Nobody has circled you yet.'
        : 'You are not circling anyone yet.';

  const renderItem = useCallback(
    ({ item }: { item: ProfileFollowUser }) => {
      const fb = avatarStyleForGender(item.gender);
      const openProfile = () => onOpenUserProfile(item.peerUserId);

      const runUnblock = () => {
        void (async () => {
          try {
            await unblockUserApi(userId, item.peerUserId);
            await load();
          } catch (e) {
            Alert.alert(t('connections.unblock'), humanizeCircleFetchError(e, t));
          }
        })();
      };

      const askUnblock = () => {
        if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
          if (window.confirm(`${t('connections.unblockConfirmTitle')}\n\n${t('connections.unblockConfirmBody')}`)) {
            runUnblock();
          }
          return;
        }
        Alert.alert(t('connections.unblockConfirmTitle'), t('connections.unblockConfirmBody'), [
          { text: t('auth.cancel'), style: 'cancel' },
          { text: t('connections.unblock'), style: 'destructive', onPress: runUnblock },
        ]);
      };

      const avatarBlock = item.avatarUrl?.trim() ? (
        <Image source={{ uri: item.avatarUrl.trim() }} style={styles.avatarImg} />
      ) : (
        <View style={[styles.avatarFallback, { backgroundColor: fb.bg || theme.borderSubtle }]}>
          <Text style={[styles.avatarGlyph, { color: fb.fg || theme.text }]}>{fb.glyph}</Text>
        </View>
      );
      const textBlock = (
        <View style={styles.rowBody}>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
            {item.displayName || 'Circle user'}
          </Text>
          <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={1}>
            {item.circleId?.trim() || '—'}
          </Text>
        </View>
      );

      if (segment === 'blocked') {
        return (
          <View
            style={[
              styles.row,
              { borderBottomColor: theme.borderSubtle, backgroundColor: theme.surface },
            ]}
          >
            <Pressable
              onPress={openProfile}
              accessibilityRole="button"
              accessibilityLabel={`${item.displayName} profile`}
              style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.88 }]}
            >
              {avatarBlock}
              {textBlock}
            </Pressable>
            <Pressable
              onPress={askUnblock}
              style={({ pressed }) => [styles.unblockBtn, pressed && { opacity: 0.75 }]}
              accessibilityRole="button"
              accessibilityLabel={t('connections.unblock')}
            >
              <Text style={[styles.unblockBtnText, { color: theme.accent }]}>{t('connections.unblock')}</Text>
            </Pressable>
          </View>
        );
      }

      return (
        <Pressable
          onPress={openProfile}
          accessibilityRole="button"
          accessibilityLabel={`${item.displayName} profile`}
          style={({ pressed }) => [
            styles.row,
            { borderBottomColor: theme.borderSubtle, backgroundColor: theme.surface },
            pressed && { opacity: 0.88 },
          ]}
        >
          {avatarBlock}
          {textBlock}
          <ChevronRight size={20} color={theme.textMuted} strokeWidth={2} />
        </Pressable>
      );
    },
    [load, onOpenUserProfile, segment, t, theme, userId]
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]} onPress={onBack}>
          <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>People</Text>
        <View style={styles.spacer} />
      </View>

      <View style={[styles.tabs, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        {(
          [
            { id: 'following' as const, label: 'Circling' },
            { id: 'followers' as const, label: 'Circled by' },
            { id: 'blocked' as const, label: 'Blocked' },
          ] as const
        ).map((tab) => (
          <Pressable
            key={tab.id}
            onPress={() => setSegment(tab.id)}
            style={({ pressed }) => [
              styles.tab,
              {
                backgroundColor: segment === tab.id ? theme.accentSoft : 'transparent',
                borderColor: segment === tab.id ? theme.accent : theme.borderSubtle,
              },
              pressed && { opacity: 0.9 },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                { color: segment === tab.id ? theme.accent : theme.textMuted },
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={[styles.sectionHint, { color: theme.textMuted }]}>{title}</Text>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="small" color={theme.accent} />
        </View>
      ) : err ? (
        <Text style={[styles.err, { color: theme.errorText }]}>{err}</Text>
      ) : rows.length === 0 ? (
        <View style={[styles.empty, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
          <Text style={[styles.emptyText, { color: theme.text }]}>{emptyCopy}</Text>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(u) => `${u.peerUserId}-${u.sinceAt}`}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          style={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0, paddingVertical: 10 },
  unblockBtn: { justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10 },
  unblockBtnText: { fontSize: 14, fontWeight: '700' },
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    ...Platform.select({ web: { userSelect: 'none' as const } }),
  },
  iconBtn: { padding: 8 },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  spacer: { width: 38 },
  tabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tabText: { fontSize: 12, fontWeight: '700' },
  sectionHint: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  list: { flex: 1 },
  listContent: { paddingBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatarImg: { width: 44, height: 44, borderRadius: 22 },
  avatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarGlyph: { fontSize: 18, fontWeight: '800' },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 13, fontWeight: '500' },
  centered: { paddingTop: 48, alignItems: 'center' },
  err: { paddingHorizontal: 16, paddingTop: 16, fontSize: 14 },
  empty: {
    marginHorizontal: 14,
    marginTop: 12,
    padding: 20,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  emptyText: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
