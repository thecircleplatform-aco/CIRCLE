import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import type { AdminFaqItem } from '../../../lib/adminApi';
import { fetchAdminFaqItems, updateAdminFaqItems } from '../../../lib/adminApi';
import { webStyles as styles } from '../../../screens/admin/web/adminWebSharedStyles';

type Colors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  neutralBtn: string;
  danger: string;
};

type Props = {
  colors: Colors;
  sessionUserId: string | null;
  refreshTick: number | null;
  withRefresh: (fn: () => Promise<void>) => Promise<void>;
};

export default function AdminWebFaqScreen({ colors, sessionUserId, refreshTick, withRefresh }: Props) {
  const [items, setItems] = useState<AdminFaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    if (!sessionUserId) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const next = await fetchAdminFaqItems(sessionUserId);
      setItems(next);
      setDirty(false);
    } catch (e) {
      Alert.alert('Load failed', e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [sessionUserId]);

  useEffect(() => {
    void load();
  }, [load, refreshTick]);

  const patchAt = (index: number, patch: Partial<AdminFaqItem>) => {
    setItems((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setDirty(true);
  };

  const addRow = () => {
    setItems((prev) => [...prev, { id: `faq-${Date.now().toString(36)}`, question: '', answer: '' }]);
    setDirty(true);
  };

  const removeAt = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
    setDirty(true);
  };

  if (loading && !items.length) {
    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, padding: 24 }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.panelLabel, { color: colors.muted }]}>FAQ page (5173 /faq)</Text>
        <Text style={[styles.small, { color: colors.muted }]}>
          Questions and answers shown on the marketing FAQ. Empty list falls back to built-in defaults on the site.
        </Text>
        <View style={styles.actionsWrap}>
          <Pressable style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]} onPress={addRow}>
            <Plus size={14} color="#fff" />
            <Text style={styles.actionText}>Add item</Text>
          </Pressable>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.accent }]}
            onPress={() =>
              sessionUserId
                ? void withRefresh(async () => {
                    const payload = items
                      .map((row) => ({
                        id: String(row.id || '').trim(),
                        question: String(row.question || '').trim(),
                        answer: String(row.answer || '').trim(),
                      }))
                      .filter((row) => row.question && row.answer);
                    const next = await updateAdminFaqItems(sessionUserId, payload);
                    setItems(next);
                    setDirty(false);
                    Alert.alert('Saved', 'FAQ items updated.');
                  })
                : undefined
            }
          >
            <Text style={styles.actionText}>{dirty ? 'Save FAQ' : 'Saved'}</Text>
          </Pressable>
        </View>
      </View>

      {items.map((row, index) => (
        <View key={row.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TextInput
            placeholder="Question"
            placeholderTextColor={colors.muted}
            value={row.question}
            onChangeText={(v) => patchAt(index, { question: v })}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Answer"
            placeholderTextColor={colors.muted}
            value={row.answer}
            onChangeText={(v) => patchAt(index, { answer: v })}
            multiline
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 100, textAlignVertical: 'top' }]}
          />
          <Pressable style={[styles.smallAction, { backgroundColor: colors.danger }]} onPress={() => removeAt(index)}>
            <Text style={styles.actionText}>Remove</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
