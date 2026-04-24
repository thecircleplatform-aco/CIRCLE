import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import type { AdminTeamMember } from '../../../lib/adminApi';
import { fetchAdminTeamMembers, updateAdminTeamMembers } from '../../../lib/adminApi';
import { webStyles as styles } from './adminWebSharedStyles';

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

export default function AdminWebTeamScreen({ colors, sessionUserId, refreshTick, withRefresh }: Props) {
  const [members, setMembers] = useState<AdminTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    if (!sessionUserId) {
      setMembers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const next = await fetchAdminTeamMembers(sessionUserId);
      setMembers(next);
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

  const patchAt = (index: number, patch: Partial<AdminTeamMember>) => {
    setMembers((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setDirty(true);
  };

  const addMember = () => {
    setMembers((prev) => [
      ...prev,
      {
        id: `member-${Date.now().toString(36)}`,
        name: '',
        role: '',
        bio: '',
        focus: '',
        imageSeed: '',
        imageUrl: '',
      },
    ]);
    setDirty(true);
  };

  const removeAt = (index: number) => {
    setMembers((prev) => prev.filter((_, i) => i !== index));
    setDirty(true);
  };

  if (loading && !members.length) {
    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, padding: 24 }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.panelLabel, { color: colors.muted }]}>Team page (5173 /team)</Text>
        <Text style={[styles.small, { color: colors.muted }]}>
          Grid cards for the main team page. Use image URL (R2 or HTTPS) or leave blank and set image seed for picsum placeholders.
        </Text>
        <View style={styles.actionsWrap}>
          <Pressable style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]} onPress={addMember}>
            <Plus size={14} color="#fff" />
            <Text style={styles.actionText}>Add member</Text>
          </Pressable>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.accent }]}
            onPress={() =>
              sessionUserId
                ? void withRefresh(async () => {
                    const payload = members
                      .map((m) => ({
                        id: String(m.id || '').trim(),
                        name: String(m.name || '').trim(),
                        role: String(m.role || '').trim(),
                        bio: String(m.bio || '').trim(),
                        focus: String(m.focus || '').trim(),
                        imageSeed: String(m.imageSeed || '').trim(),
                        imageUrl: String(m.imageUrl || '').trim(),
                      }))
                      .filter((m) => m.id && m.name);
                    const next = await updateAdminTeamMembers(sessionUserId, payload);
                    setMembers(next);
                    setDirty(false);
                    Alert.alert('Saved', 'Team members updated.');
                  })
                : undefined
            }
          >
            <Text style={styles.actionText}>{dirty ? 'Save team' : 'Saved'}</Text>
          </Pressable>
        </View>
      </View>

      {members.map((m, index) => (
        <View key={m.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.small, { color: colors.muted }]}>ID: {m.id}</Text>
          <TextInput
            placeholder="Name"
            placeholderTextColor={colors.muted}
            value={m.name}
            onChangeText={(v) => patchAt(index, { name: v })}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Role"
            placeholderTextColor={colors.muted}
            value={m.role}
            onChangeText={(v) => patchAt(index, { role: v })}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Focus"
            placeholderTextColor={colors.muted}
            value={m.focus}
            onChangeText={(v) => patchAt(index, { focus: v })}
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Bio"
            placeholderTextColor={colors.muted}
            value={m.bio}
            onChangeText={(v) => patchAt(index, { bio: v })}
            multiline
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border, minHeight: 80, textAlignVertical: 'top' }]}
          />
          <TextInput
            placeholder="Image URL (optional)"
            placeholderTextColor={colors.muted}
            value={m.imageUrl || ''}
            onChangeText={(v) => patchAt(index, { imageUrl: v })}
            autoCapitalize="none"
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <TextInput
            placeholder="Image seed (optional, picsum)"
            placeholderTextColor={colors.muted}
            value={m.imageSeed || ''}
            onChangeText={(v) => patchAt(index, { imageSeed: v })}
            autoCapitalize="none"
            style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
          />
          <Pressable style={[styles.smallAction, { backgroundColor: colors.danger }]} onPress={() => removeAt(index)}>
            <Text style={styles.actionText}>Remove</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
