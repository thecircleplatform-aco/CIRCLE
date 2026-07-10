import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Phone, UserRound } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { loadDevicePhoneContacts, type PhoneContactRow } from '../../lib/circleContacts';
import SettingsScreenShell from '../../components/settings/SettingsScreenShell';

type Props = {
  onBack: () => void;
};

export default function PhoneContactsScreen({ onBack }: Props) {
  const { theme } = useShellTheme();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<PhoneContactRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await loadDevicePhoneContacts(400);
      setRows(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SettingsScreenShell title="Phone contacts" onBack={onBack}>
      <Text style={[styles.lead, { color: theme.textMuted }]}>
        Find people you know on Circle. Matching by phone number will be enabled when your friends sign up with the same number.
      </Text>
      {loading ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={theme.accent} />
      ) : error ? (
        <Text style={[styles.error, { color: '#ef4444' }]}>{error}</Text>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 40 }}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: theme.textMuted }]}>No contacts with phone numbers found.</Text>
          }
          renderItem={({ item }) => (
            <View style={[styles.row, { borderBottomColor: theme.border }]}>
              <View style={[styles.avatar, { backgroundColor: theme.surface }]}>
                <UserRound size={18} color={theme.textMuted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: theme.text }]}>{item.name}</Text>
                <Text style={[styles.phone, { color: theme.textMuted }]}>{item.phone}</Text>
              </View>
              <Phone size={16} color={theme.textMuted} />
            </View>
          )}
        />
      )}
      <Pressable onPress={() => void load()} style={[styles.refresh, { borderColor: theme.border }]}>
        <Text style={{ color: theme.accent, fontWeight: '600' }}>Refresh contacts</Text>
      </Pressable>
    </SettingsScreenShell>
  );
}

const styles = StyleSheet.create({
  lead: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  error: {
    marginTop: 16,
    fontSize: 14,
  },
  empty: {
    marginTop: 24,
    textAlign: 'center',
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
  },
  phone: {
    marginTop: 2,
    fontSize: 13,
  },
  refresh: {
    marginTop: 16,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
  },
});
