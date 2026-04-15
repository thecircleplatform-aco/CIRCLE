import { ArrowLeft, Save } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  displayName: string;
  bio: string;
  onBack: () => void;
  onSave: (next: { displayName: string; bio: string }) => Promise<void>;
};

export default function EditProfileScreen({ displayName, bio, onBack, onSave }: Props) {
  const { mode, theme } = useShellTheme();
  const dark = mode === 'dark';
  const [name, setName] = useState(displayName);
  const [bioText, setBioText] = useState(bio);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(displayName);
    setBioText(bio);
  }, [displayName, bio]);

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await onSave({ displayName: name.trim(), bio: bioText.trim() });
      onBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]} onPress={onBack}>
          <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Edit Profile</Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {error ? (
          <Text
            style={[
              styles.error,
              { color: theme.errorText, backgroundColor: theme.errorBg, borderColor: theme.errorBorder },
            ]}
          >
            {error}
          </Text>
        ) : null}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Display name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          style={[
            styles.input,
            {
              borderColor: theme.inputBorder,
              backgroundColor: theme.inputBg,
              color: theme.text,
            },
          ]}
          placeholder="Your name"
          placeholderTextColor={theme.placeholder}
          editable={!saving}
        />

        <Text style={[styles.label, { color: theme.textSecondary }]}>Bio</Text>
        <TextInput
          value={bioText}
          onChangeText={setBioText}
          style={[
            styles.input,
            styles.bioInput,
            {
              borderColor: theme.inputBorder,
              backgroundColor: theme.inputBg,
              color: theme.text,
            },
          ]}
          placeholder="Tell people something about you"
          placeholderTextColor={theme.placeholder}
          multiline
          numberOfLines={4}
          maxLength={240}
          editable={!saving}
        />
        <Text style={[styles.counter, { color: theme.textMuted }]}>{bioText.length}/240</Text>

        <Pressable
          style={({ pressed }) => [
            styles.saveBtn,
            { backgroundColor: theme.accent },
            (pressed || saving) && { opacity: 0.85 },
          ]}
          onPress={submit}
        >
          <Save size={16} color={theme.accentFg} />
          <Text style={[styles.saveText, { color: theme.accentFg }]}>{saving ? 'Saving...' : 'Save changes'}</Text>
        </Pressable>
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
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  iconBtn: { padding: 10, borderRadius: 12 },
  title: { flex: 1, textAlign: 'center', fontWeight: '900', fontSize: 17 },
  spacer: { width: 42 },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  label: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    fontWeight: '600',
  },
  bioInput: { minHeight: 110, textAlignVertical: 'top' },
  counter: { alignSelf: 'flex-end', fontSize: 12, fontWeight: '600' },
  saveBtn: {
    marginTop: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 14,
  },
  saveText: { fontWeight: '800', fontSize: 15 },
  error: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    fontWeight: '600',
  },
});
