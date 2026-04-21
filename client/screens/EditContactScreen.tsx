import { ChevronLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchUserPublicProfileApi, type PublicUserProfile } from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';
import { getContactNote, setContactNote } from '../lib/contactDmPrefs';

export type EditContactScreenProps = {
  targetUserId: string;
  darkMode?: boolean;
  onBack: () => void;
};

export default function EditContactScreen({ targetUserId, darkMode = false, onBack }: EditContactScreenProps) {
  const bg = darkMode ? '#0f172a' : '#f5f5f5';
  const card = darkMode ? '#1e293b' : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.25)' : 'rgba(0, 0, 0, 0.08)';
  const accent = darkMode ? '#38bdf8' : '#0284c7';

  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await ensureSession();
        const [p, n] = await Promise.all([
          fetchUserPublicProfileApi(s.userId, targetUserId),
          getContactNote(targetUserId),
        ]);
        if (!cancelled) {
          setProfile(p);
          setNote(n);
        }
      } catch {
        if (!cancelled) setProfile(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetUserId]);

  const onSave = useCallback(async () => {
    setSaving(true);
    try {
      await setContactNote(targetUserId, note);
      Alert.alert('Saved', 'Private note saved on this device.', [{ text: 'OK', onPress: onBack }]);
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [targetUserId, note, onBack]);

  const display = profile?.displayName?.trim() || 'Contact';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={8}
      >
        <View style={[styles.header, { borderBottomColor: border }]}>
          <Pressable onPress={onBack} hitSlop={12} style={({ pressed }) => [styles.back, pressed && { opacity: 0.7 }]}>
            <ChevronLeft color={text} size={28} strokeWidth={2.2} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: text }]} numberOfLines={1}>
            Edit contact
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={accent} />
          </View>
        ) : (
          <View style={styles.body}>
            <Text style={[styles.lead, { color: text }]}>
              Private note for <Text style={{ fontWeight: '900' }}>{display}</Text> (stored only on this device).
            </Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Nickname, reminders, how you met…"
              placeholderTextColor={muted}
              multiline
              textAlignVertical="top"
              style={[
                styles.input,
                { color: text, borderColor: border, backgroundColor: card },
              ]}
            />
            <Pressable
              onPress={() => void onSave()}
              disabled={saving}
              style={({ pressed }) => [
                styles.save,
                { backgroundColor: accent, opacity: saving ? 0.65 : pressed ? 0.9 : 1 },
              ]}
            >
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save</Text>}
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '800', textAlign: 'center', marginRight: 36 },
  headerSpacer: { width: 36 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, padding: 16 },
  lead: { fontSize: 15, lineHeight: 22, marginBottom: 16, fontWeight: '500' },
  input: {
    minHeight: 160,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
  save: { borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  saveText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
