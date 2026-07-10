import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  adminFetchCircleCatalog,
  adminSeedCircleCatalogDefaults,
  adminUpsertCircleCatalogItem,
  adminSetCircleCatalogStatus,
  type AdminCircleCatalogItem,
} from '../../lib/adminApi';

const SAVE_MESSAGES_TITLE = 'Saved Messages Circle';

type Props = {
  sessionUserId: string;
};

export default function AdminCircleCatalogPanel({ sessionUserId }: Props) {
  const { theme } = useShellTheme();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<AdminCircleCatalogItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    title: SAVE_MESSAGES_TITLE,
    description:
      'Save messages from any chat into one personal feed. Tap a saved item to jump back to the original message.',
    bannerUrl: 'mart:save-messages-cover',
    iconUrl: 'mart:save-messages-cover',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await adminFetchCircleCatalog(sessionUserId);
      const saveOnly = rows.filter((r) => r.kind === 'save_messages');
      setItems(saveOnly);
    } catch (e) {
      setItems([]);
      setLoadError(e instanceof Error ? e.message : 'Could not load catalog');
    } finally {
      setLoading(false);
    }
  }, [sessionUserId]);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = useCallback(
    async (id: string, status: string) => {
      setBusyId(id);
      try {
        await adminSetCircleCatalogStatus(sessionUserId, id, status);
        await load();
      } catch (e) {
        Alert.alert('Update failed', e instanceof Error ? e.message : String(e));
      } finally {
        setBusyId(null);
      }
    },
    [sessionUserId, load]
  );

  const publishSaveMessages = useCallback(async () => {
    setBusyId('publish');
    try {
      const existing = items.find((i) => i.kind === 'save_messages');
      if (existing) {
        await adminUpsertCircleCatalogItem(sessionUserId, {
          id: existing.id,
          title: draft.title.trim() || SAVE_MESSAGES_TITLE,
          kind: 'save_messages',
          description: draft.description.trim(),
          bannerUrl: draft.bannerUrl.trim() || null,
          iconUrl: draft.iconUrl.trim() || null,
          status: 'published',
          sortOrder: 10,
        });
      } else {
        await adminUpsertCircleCatalogItem(sessionUserId, {
          title: draft.title.trim() || SAVE_MESSAGES_TITLE,
          kind: 'save_messages',
          description: draft.description.trim(),
          bannerUrl: draft.bannerUrl.trim() || null,
          iconUrl: draft.iconUrl.trim() || null,
          status: 'published',
          sortOrder: 10,
        });
      }
      await load();
      Alert.alert('Published', 'Saved Messages Circle is live on Mart.');
    } catch (e) {
      Alert.alert('Publish failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  }, [draft, items, sessionUserId, load]);

  const seedDefaults = useCallback(async () => {
    setBusyId('seed');
    try {
      await adminSeedCircleCatalogDefaults(sessionUserId);
      await load();
      Alert.alert('Ready', 'Saved Messages Circle seeded and published to Mart.');
    } catch (e) {
      Alert.alert('Seed failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  }, [sessionUserId, load]);

  const saveItem = items.find((i) => i.kind === 'save_messages');

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: theme.text }]}>Saved Messages Circle</Text>
      <Text style={{ color: theme.textMuted, marginBottom: 10 }}>
        v1 Mart mini-circle — publish this so users can install it from the Mart tab.
      </Text>
      {loadError ? (
        <Text style={{ color: theme.securityNegative, marginBottom: 8, fontSize: 13 }}>{loadError}</Text>
      ) : null}
      <Pressable
        onPress={() => void seedDefaults()}
        disabled={busyId === 'seed'}
        style={[styles.seedBtn, { borderColor: theme.border, backgroundColor: theme.surface }]}
      >
        <Text style={{ color: theme.accent, fontWeight: '700' }}>Seed & publish Saved Messages</Text>
      </Pressable>
      <View style={[styles.form, { borderColor: theme.border, backgroundColor: theme.surface }]}>
        <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 8 }}>Catalog copy</Text>
        <TextInput
          value={draft.title}
          onChangeText={(t) => setDraft((d) => ({ ...d, title: t }))}
          placeholder="Title"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { color: theme.text, borderColor: theme.border }]}
        />
        <TextInput
          value={draft.description}
          onChangeText={(t) => setDraft((d) => ({ ...d, description: t }))}
          placeholder="Description"
          placeholderTextColor={theme.textMuted}
          multiline
          style={[styles.input, styles.inputMulti, { color: theme.text, borderColor: theme.border }]}
        />
        <TextInput
          value={draft.bannerUrl}
          onChangeText={(t) => setDraft((d) => ({ ...d, bannerUrl: t }))}
          placeholder="Banner URL or mart:save-messages-cover"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { color: theme.text, borderColor: theme.border }]}
        />
        <TextInput
          value={draft.iconUrl}
          onChangeText={(t) => setDraft((d) => ({ ...d, iconUrl: t }))}
          placeholder="Icon URL (optional)"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { color: theme.text, borderColor: theme.border }]}
        />
        <Pressable
          onPress={() => void publishSaveMessages()}
          disabled={busyId === 'publish'}
          style={[styles.createBtn, { backgroundColor: theme.accent }]}
        >
          <Text style={{ color: theme.accentFg, fontWeight: '800' }}>
            {saveItem?.status === 'published' ? 'Update & keep published' : 'Publish to Mart'}
          </Text>
        </Pressable>
      </View>
      {loading ? (
        <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} />
      ) : (
        <ScrollView style={{ maxHeight: 320 }}>
          {items.length === 0 ? (
            <Text style={{ color: theme.textMuted, fontSize: 13 }}>
              No Saved Messages catalog row yet — tap Seed & publish above.
            </Text>
          ) : (
            items.map((item) => (
              <View key={item.id} style={[styles.row, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                    {item.status}
                  </Text>
                </View>
                <View style={styles.actions}>
                  {item.status !== 'published' ? (
                    <Pressable
                      disabled={busyId === item.id}
                      onPress={() => void setStatus(item.id, 'published')}
                      style={[styles.actBtn, { backgroundColor: theme.securityPositive }]}
                    >
                      <Text style={styles.actText}>Publish</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      disabled={busyId === item.id}
                      onPress={() => void setStatus(item.id, 'archived')}
                      style={[styles.actBtn, { backgroundColor: theme.textMuted }]}
                    >
                      <Text style={styles.actText}>Archive</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 4 },
  title: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  seedBtn: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  form: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    fontSize: 14,
  },
  inputMulti: { minHeight: 64, textAlignVertical: 'top' },
  createBtn: {
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  actions: { flexDirection: 'row', gap: 6 },
  actBtn: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  actText: { color: '#fff', fontWeight: '700', fontSize: 12 },
});
