import { ArrowLeft, Camera, Image as ImageIcon, Save, Trash2 } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { UpdateAccountProfileBody } from '../../lib/accountCenterApi';
import { compressAndUploadPickedImage } from '../../lib/imageSend';

type Props = {
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  profileBannerUrl?: string;
  profileAccent?: string;
  profileLocation?: string;
  profileLanguages?: string;
  profileInterests?: string;
  profilePurpose?: string;
  profileOccupation?: string;
  profileRelationship?: string;
  profileWebsite?: string;
  onBack: () => void;
  onSave: (next: UpdateAccountProfileBody) => Promise<void>;
};

const WEB_INPUT_NO_RING =
  Platform.OS === 'web' ? { outlineWidth: 0, outlineColor: 'transparent', boxShadow: 'none' } : {};

export default function EditProfileScreen({
  displayName,
  bio,
  avatarUrl,
  profileBannerUrl = '',
  profileAccent = '',
  profileLocation = '',
  profileLanguages = '',
  profileInterests = '',
  profilePurpose = '',
  profileOccupation = '',
  profileRelationship = '',
  profileWebsite = '',
  onBack,
  onSave,
}: Props) {
  const { mode, theme } = useShellTheme();
  const dark = mode === 'dark';
  const [name, setName] = useState(displayName);
  const [bioText, setBioText] = useState(bio);
  const [banner, setBanner] = useState(profileBannerUrl);
  const [accent, setAccent] = useState(profileAccent);
  const [loc, setLoc] = useState(profileLocation);
  const [langs, setLangs] = useState(profileLanguages);
  const [interests, setInterests] = useState(profileInterests);
  const [purpose, setPurpose] = useState(profilePurpose);
  const [occ, setOcc] = useState(profileOccupation);
  const [rel, setRel] = useState(profileRelationship);
  const [web, setWeb] = useState(profileWebsite);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);

  useEffect(() => {
    setName(displayName);
    setBioText(bio);
    setBanner(profileBannerUrl);
    setAccent(profileAccent);
    setLoc(profileLocation);
    setLangs(profileLanguages);
    setInterests(profileInterests);
    setPurpose(profilePurpose);
    setOcc(profileOccupation);
    setRel(profileRelationship);
    setWeb(profileWebsite);
  }, [
    displayName,
    bio,
    profileBannerUrl,
    profileAccent,
    profileLocation,
    profileLanguages,
    profileInterests,
    profilePurpose,
    profileOccupation,
    profileRelationship,
    profileWebsite,
  ]);

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    const accentTrim = accent.trim();
    if (accentTrim && !/^#[0-9A-Fa-f]{6}$/.test(accentTrim)) {
      setError('Accent must be a hex color like #22a6dd (or leave blank).');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        displayName: name.trim(),
        bio: bioText.trim(),
        avatarUrl,
        profileBannerUrl: banner.trim() || null,
        profileAccent: accentTrim || null,
        profileLocation: loc.trim(),
        profileLanguages: langs.trim(),
        profileInterests: interests.trim(),
        profilePurpose: purpose.trim(),
        profileOccupation: occ.trim(),
        profileRelationship: rel.trim(),
        profileWebsite: web.trim(),
      });
      onBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const inp = [
    styles.input,
    {
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      color: theme.text,
    },
    WEB_INPUT_NO_RING,
  ];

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
              {
                color: theme.errorText,
                backgroundColor: theme.errorBg,
                borderColor: theme.errorBorder,
              },
            ]}
          >
            {error}
          </Text>
        ) : null}
        <Text style={[styles.section, { color: theme.text }]}>Basics</Text>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Display name</Text>
        <TextInput value={name} onChangeText={setName} style={inp} placeholder="Your name" placeholderTextColor={theme.placeholder} editable={!saving} />

        <Text style={[styles.label, { color: theme.textSecondary }]}>Bio</Text>
        <TextInput
          value={bioText}
          onChangeText={setBioText}
          style={[...inp, styles.bioInput]}
          placeholder="Short intro"
          placeholderTextColor={theme.placeholder}
          multiline
          numberOfLines={4}
          maxLength={480}
          editable={!saving}
        />
        <Text style={[styles.counter, { color: theme.textMuted }]}>{bioText.length}/480</Text>

        <Text style={[styles.section, { color: theme.text }]}>Look</Text>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Cover image</Text>
        <View
          style={[
            styles.coverPreviewWrap,
            { borderColor: theme.inputBorder, backgroundColor: theme.inputBg },
          ]}
        >
          {banner.trim() ? (
            <Image source={{ uri: banner.trim() }} style={styles.coverPreviewImg} resizeMode="cover" />
          ) : (
            <Text style={[styles.coverPreviewEmpty, { color: theme.textMuted }]}>No cover yet</Text>
          )}
          {coverUploading ? (
            <View style={styles.coverUploadOverlay}>
              <ActivityIndicator color={theme.accent} size="large" />
            </View>
          ) : null}
        </View>
        <View style={styles.coverActions}>
          <Pressable
            style={({ pressed }) => [
              styles.coverBtn,
              { borderColor: theme.inputBorder, backgroundColor: theme.surface },
              (pressed || saving || coverUploading) && { opacity: 0.75 },
            ]}
            disabled={saving || coverUploading}
            onPress={() => {
              void (async () => {
                const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                if (!perm.granted) {
                  Alert.alert('Photos', 'Allow photo library access to pick a cover image.');
                  return;
                }
                const result = await ImagePicker.launchImageLibraryAsync({
                  mediaTypes: ['images'],
                  quality: 0.9,
                });
                if (result.canceled || !result.assets[0]) return;
                const a = result.assets[0];
                setCoverUploading(true);
                try {
                  const uploaded = await compressAndUploadPickedImage(
                    a.uri,
                    a.width || 1600,
                    a.height || 900
                  );
                  setBanner(uploaded.publicUrl);
                } catch (e) {
                  Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
                } finally {
                  setCoverUploading(false);
                }
              })();
            }}
          >
            <ImageIcon size={18} color={theme.icon} strokeWidth={2} />
            <Text style={[styles.coverBtnText, { color: theme.text }]}>From gallery</Text>
          </Pressable>
          {Platform.OS !== 'web' ? (
            <Pressable
              style={({ pressed }) => [
                styles.coverBtn,
                { borderColor: theme.inputBorder, backgroundColor: theme.surface },
                (pressed || saving || coverUploading) && { opacity: 0.75 },
              ]}
              disabled={saving || coverUploading}
              onPress={() => {
                void (async () => {
                  const perm = await ImagePicker.requestCameraPermissionsAsync();
                  if (!perm.granted) {
                    Alert.alert('Camera', 'Allow camera access to take a cover photo.');
                    return;
                  }
                  const result = await ImagePicker.launchCameraAsync({ quality: 0.9 });
                  if (result.canceled || !result.assets[0]) return;
                  const a = result.assets[0];
                  setCoverUploading(true);
                  try {
                    const uploaded = await compressAndUploadPickedImage(
                      a.uri,
                      a.width || 1600,
                      a.height || 900
                    );
                    setBanner(uploaded.publicUrl);
                  } catch (e) {
                    Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
                  } finally {
                    setCoverUploading(false);
                  }
                })();
              }}
            >
              <Camera size={18} color={theme.icon} strokeWidth={2} />
              <Text style={[styles.coverBtnText, { color: theme.text }]}>Camera</Text>
            </Pressable>
          ) : null}
          <Pressable
            style={({ pressed }) => [
              styles.coverBtn,
              { borderColor: theme.inputBorder, backgroundColor: theme.surface },
              (pressed || saving || coverUploading || !banner.trim()) && { opacity: !banner.trim() ? 0.4 : 0.75 },
            ]}
            disabled={saving || coverUploading || !banner.trim()}
            onPress={() => setBanner('')}
          >
            <Trash2 size={18} color={theme.icon} strokeWidth={2} />
            <Text style={[styles.coverBtnText, { color: theme.text }]}>Clear</Text>
          </Pressable>
        </View>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Cover image URL (optional)</Text>
        <TextInput
          value={banner}
          onChangeText={setBanner}
          style={inp}
          placeholder="https://… or upload above"
          placeholderTextColor={theme.placeholder}
          editable={!saving && !coverUploading}
          autoCapitalize="none"
        />
        <Text style={[styles.label, { color: theme.textSecondary }]}>Accent color (#RRGGBB)</Text>
        <TextInput
          value={accent}
          onChangeText={setAccent}
          style={inp}
          placeholder="#22a6dd"
          placeholderTextColor={theme.placeholder}
          editable={!saving}
          autoCapitalize="characters"
        />

        <Text style={[styles.section, { color: theme.text }]}>About</Text>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Location (city / country)</Text>
        <TextInput value={loc} onChangeText={setLoc} style={inp} placeholder="Colombo, Sri Lanka" placeholderTextColor={theme.placeholder} editable={!saving} />
        <Text style={[styles.label, { color: theme.textSecondary }]}>Languages</Text>
        <TextInput value={langs} onChangeText={setLangs} style={inp} placeholder="English, Sinhala" placeholderTextColor={theme.placeholder} editable={!saving} />
        <Text style={[styles.label, { color: theme.textSecondary }]}>Interests</Text>
        <TextInput value={interests} onChangeText={setInterests} style={inp} placeholder="Tech, music…" placeholderTextColor={theme.placeholder} editable={!saving} />
        <Text style={[styles.label, { color: theme.textSecondary }]}>Purpose on Circle</Text>
        <TextInput value={purpose} onChangeText={setPurpose} style={inp} placeholder="Meet people, build…" placeholderTextColor={theme.placeholder} editable={!saving} />
        <Text style={[styles.label, { color: theme.textSecondary }]}>Occupation / student</Text>
        <TextInput value={occ} onChangeText={setOcc} style={inp} placeholder="Optional" placeholderTextColor={theme.placeholder} editable={!saving} />
        <Text style={[styles.label, { color: theme.textSecondary }]}>Relationship (optional)</Text>
        <TextInput value={rel} onChangeText={setRel} style={inp} placeholder="Optional" placeholderTextColor={theme.placeholder} editable={!saving} />
        <Text style={[styles.label, { color: theme.textSecondary }]}>Website or social URL</Text>
        <TextInput
          value={web}
          onChangeText={setWeb}
          style={inp}
          placeholder="https://…"
          placeholderTextColor={theme.placeholder}
          editable={!saving}
          autoCapitalize="none"
        />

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
  content: { padding: 16, gap: 8, paddingBottom: 40 },
  section: { fontSize: 16, fontWeight: '900', marginTop: 12, marginBottom: 4 },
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
  coverPreviewWrap: {
    marginTop: 4,
    borderRadius: 14,
    borderWidth: 1,
    height: 132,
    overflow: 'hidden',
    position: 'relative',
  },
  coverPreviewImg: { width: '100%', height: '100%' },
  coverPreviewEmpty: {
    flex: 1,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontWeight: '600',
    fontSize: 14,
    paddingTop: 52,
  },
  coverUploadOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.35)',
  },
  coverActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
    marginBottom: 4,
  },
  coverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  coverBtnText: { fontWeight: '700', fontSize: 13 },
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
