import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppScreenHeader } from '../components/AppScreenHeader';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { fetchCallHistoryApi, type CallHistoryItem } from '../lib/callHistoryApi';
import { ensureSession } from '../lib/circleSession';

type Props = {
  onBack: () => void;
};

function outcomeLabel(outcome: string, t: (k: string) => string): string {
  switch (outcome) {
    case 'missed':
      return t('voice.history.missed');
    case 'declined':
      return t('voice.history.declined');
    case 'failed':
      return t('voice.history.failed');
    default:
      return t('voice.history.completed');
  }
}

export default function CallHistoryScreen({ onBack }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const [items, setItems] = useState<CallHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await ensureSession();
      const rows = await fetchCallHistoryApi(s.userId, 60);
      setItems(rows);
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
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <AppScreenHeader title={t('voice.history.title')} onBack={onBack} />
      {loading ? (
        <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} />
      ) : error ? (
        <Text style={[styles.error, { color: theme.errorText }]}>{error}</Text>
      ) : items.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textMuted }]}>{t('voice.history.empty')}</Text>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {items.map((item) => (
            <View
              key={item.id}
              style={[styles.row, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}
            >
              <Text style={[styles.kind, { color: theme.text }]}>{item.kind}</Text>
              <Text style={[styles.meta, { color: theme.textMuted }]}>
                {outcomeLabel(item.outcome, t)}
                {item.durationSeconds > 0 ? ` · ${Math.floor(item.durationSeconds / 60)}m` : ''}
              </Text>
              <Text style={[styles.time, { color: theme.textSecondary }]}>
                {new Date(item.startedAt).toLocaleString()}
              </Text>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { padding: 16, gap: 10 },
  row: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 4 },
  kind: { fontSize: 16, fontWeight: '800', textTransform: 'capitalize' },
  meta: { fontSize: 13, fontWeight: '600' },
  time: { fontSize: 12 },
  empty: { textAlign: 'center', marginTop: 32, fontSize: 14 },
  error: { textAlign: 'center', marginTop: 24, paddingHorizontal: 20 },
});
