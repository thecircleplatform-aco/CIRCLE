import {
  ArrowLeft,
  Camera,
  Globe,
  Heart,
  Image as ImageIcon,
  Link,
  MapPin,
  Palette,
  Save,
  Sparkles,
  Trash2,
  User,
  Briefcase,
  Users,
} from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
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
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground, youPageBackground } from '../../components/profile/youPageColors';
import type { UpdateAccountProfileBody } from '../../lib/accountCenterApi';
import type { ShellTheme } from '../../lib/shellTheme';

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
  age?: number | null;
  onBack: () => void;
  onSave: (next: UpdateAccountProfileBody) => Promise<void>;
  /** When true, hides top chrome (used inside You profile shell). */
  embedded?: boolean;
};

const PRESET_ACCENTS = ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#ef4444', '#14b8a6'];

const WEB_INPUT_NO_RING =
  Platform.OS === 'web' ? { outlineWidth: 0, outlineColor: 'transparent', boxShadow: 'none' } : {};

function youCardShadow(theme: ShellTheme) {
  if (theme.mode !== 'light') return {};
  return Platform.OS === 'web'
    ? { boxShadow: '0 1px 6px rgba(15, 23, 42, 0.06)' }
    : {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 2,
      };
}

function SectionCard({
  children,
  theme,
  delay = 0,
  embedded = false,
}: {
  children: React.ReactNode;
  theme: ShellTheme;
  delay?: number;
  embedded?: boolean;
}) {
  const cardStyle = embedded
    ? {
        backgroundColor: theme.mode === 'dark' ? theme.surface : '#ffffff',
        borderColor: theme.borderSubtle,
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: 16,
        padding: 16,
        ...youCardShadow(theme),
      }
    : {
        backgroundColor: theme.surface,
        borderColor: theme.border,
        borderWidth: 1,
        borderRadius: 16,
        padding: 20,
        ...Platform.select({
          web: { boxShadow: '0 2px 12px rgba(0,0,0,0.06)' },
          default: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.06,
            shadowRadius: 8,
            elevation: 3,
          },
        }),
      };

  const body = <View style={cardStyle}>{children}</View>;
  if (embedded) return body;
  return <Animated.View entering={FadeInUp.duration(400).delay(delay)}>{body}</Animated.View>;
}

function SectionTitle({
  icon: Icon,
  title,
  theme,
  embedded = false,
}: {
  icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  title: string;
  theme: ShellTheme;
  embedded?: boolean;
}) {
  return (
    <View style={[styles.sectionHeader, embedded && styles.sectionHeaderEmbedded]}>
      <View style={[styles.sectionIconWrap, embedded && styles.sectionIconWrapEmbedded, { backgroundColor: theme.accentSoft }]}>
        <Icon size={embedded ? 15 : 16} color={theme.accent} strokeWidth={2} />
      </View>
      <Text style={[styles.sectionTitle, embedded && styles.sectionTitleEmbedded, { color: theme.text }]}>{title}</Text>
    </View>
  );
}

function InputField({
  label,
  value,
  onChangeText,
  placeholder,
  theme,
  multiline = false,
  numberOfLines = 1,
  maxLength,
  editable = true,
  autoCapitalize = 'sentences',
  icon: Icon,
  embedded = false,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  theme: ShellTheme;
  multiline?: boolean;
  numberOfLines?: number;
  maxLength?: number;
  editable?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  icon?: React.ComponentType<{ size?: number; color?: string }>;
  embedded?: boolean;
}) {
  return (
    <View style={[styles.fieldWrap, embedded && styles.fieldWrapEmbedded]}>
      <Text style={[styles.label, embedded && styles.labelEmbedded, { color: theme.textSecondary }]}>{label}</Text>
      <View style={[styles.inputContainer, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}>
        {Icon && (
          <View style={styles.inputIcon}>
            <Icon size={18} color={theme.placeholder} />
          </View>
        )}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          style={[
            styles.input,
            { color: theme.text },
            multiline && styles.inputMultiline,
            Icon && { paddingLeft: 8 },
            WEB_INPUT_NO_RING,
          ]}
          placeholder={placeholder}
          placeholderTextColor={theme.placeholder}
          multiline={multiline}
          numberOfLines={numberOfLines}
          maxLength={maxLength}
          editable={editable}
          autoCapitalize={autoCapitalize}
          textAlignVertical={multiline ? 'top' : 'center'}
        />
      </View>
    </View>
  );
}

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
  age = null,
  onBack,
  onSave,
  embedded = false,
}: Props) {
  const { mode, theme } = useShellTheme();
  const insets = useSafeAreaInsets();
  const dark = mode === 'dark';
  const pageBg = embedded ? youPageBackground(mode) : settingsPageBackground(mode);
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
  const [ageText, setAgeText] = useState(age != null ? String(age) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);

  const accentValid = useMemo(() => {
    const t = accent.trim();
    return !t || /^#[0-9A-Fa-f]{6}$/.test(t);
  }, [accent]);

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
    setAgeText(age != null ? String(age) : '');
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
    age,
  ]);

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    const accentTrim = accent.trim();
    if (accentTrim && !/^#[0-9A-Fa-f]{6}$/.test(accentTrim)) {
      setError('Accent must be a hex color like #6366f1 (or leave blank).');
      return;
    }
    setSaving(true);
    try {
      const ageNum = ageText.trim() ? Number(ageText.trim()) : null;
      const normalizedAge =
        ageNum != null && Number.isFinite(ageNum) && ageNum >= 13 && ageNum <= 120 ? Math.round(ageNum) : null;
      await onSave({
        displayName: name.trim(),
        bio: bioText.trim(),
        avatarUrl,
        age: normalizedAge,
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
      if (!embedded) onBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: pageBg }]}>
      {!embedded ? <StatusBar style={dark ? 'light' : 'dark'} /> : null}

      {!embedded ? (
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Pressable style={({ pressed }) => [styles.headerBtn, pressed && { opacity: 0.7 }]} onPress={onBack}>
            <ArrowLeft size={22} color={theme.icon} strokeWidth={2} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Edit Profile</Text>
          <Pressable
            style={({ pressed }) => [
              styles.saveHeaderBtn,
              { backgroundColor: theme.accent },
              (pressed || saving) && { opacity: 0.85 },
            ]}
            onPress={() => void submit()}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={theme.accentFg} size="small" />
            ) : (
              <Save size={18} color={theme.accentFg} strokeWidth={2} />
            )}
          </Pressable>
        </View>
      ) : (
        <View style={styles.embeddedToolbar}>
          <Text style={[styles.embeddedToolbarTitle, { color: theme.text }]}>Edit profile</Text>
          <Pressable
            style={({ pressed }) => [
              styles.embeddedSaveChip,
              { backgroundColor: theme.accent },
              (pressed || saving) && { opacity: 0.85 },
            ]}
            onPress={() => void submit()}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Save profile"
          >
            {saving ? (
              <ActivityIndicator color={theme.accentFg} size="small" />
            ) : (
              <>
                <Save size={16} color={theme.accentFg} strokeWidth={2.2} />
                <Text style={[styles.embeddedSaveChipText, { color: theme.accentFg }]}>Save</Text>
              </>
            )}
          </Pressable>
        </View>
      )}

      <ScrollView
        style={embedded ? { flex: 1, backgroundColor: pageBg } : undefined}
        contentContainerStyle={[
          styles.content,
          embedded && styles.contentEmbedded,
          { paddingBottom: insets.bottom + (embedded ? 20 : 40) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Error Banner */}
        {error ? (
          <Animated.View entering={FadeIn} style={[styles.errorBanner, { backgroundColor: theme.errorBg, borderColor: theme.errorBorder }]}>
            <Text style={[styles.errorText, { color: theme.errorText }]}>{error}</Text>
          </Animated.View>
        ) : null}

        {/* Visual Identity Section */}
        <SectionCard theme={theme} delay={0} embedded={embedded}>
          <SectionTitle icon={Sparkles} title="Visual Identity" theme={theme} embedded={embedded} />
          
          {/* Avatar Preview */}
          <View style={styles.avatarSection}>
            <View style={styles.avatarWrap}>
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
              ) : (
                <View style={[styles.avatarPlaceholder, { backgroundColor: theme.accentSoft }]}>
                  <User size={32} color={theme.accent} />
                </View>
              )}
              <View style={[styles.avatarBadge, { backgroundColor: theme.accent, borderColor: theme.surface }]}>
                <Camera size={12} color={theme.accentFg} />
              </View>
            </View>
            <Text style={[styles.avatarHint, { color: theme.textMuted }]}>
              Avatar can be changed from your profile page
            </Text>
          </View>

          {/* Cover Image */}
          <View style={styles.fieldWrap}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Cover Image</Text>
            <View style={[styles.coverWrap, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}>
              {banner.trim() ? (
                <Image source={{ uri: banner.trim() }} style={styles.coverImg} resizeMode="cover" />
              ) : (
                <View style={[styles.coverEmpty, { backgroundColor: accent ? `${accent}30` : theme.bg }]}>
                  <ImageIcon size={28} color={theme.placeholder} />
                  <Text style={[styles.coverEmptyText, { color: theme.textMuted }]}>Add a cover photo</Text>
                </View>
              )}
              {coverUploading ? (
                <View style={styles.coverOverlay}>
                  <ActivityIndicator color={theme.accent} size="large" />
                </View>
              ) : null}
            </View>
            
            <View style={styles.coverActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.coverBtn,
                  { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
                  (pressed || saving || coverUploading) && { opacity: 0.75 },
                ]}
                disabled={saving || coverUploading}
                onPress={async () => {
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
                    const { compressAndUploadPickedImage } = await import('../../lib/imageSend');
                    const uploaded = await compressAndUploadPickedImage(a.uri, a.width || 1600, a.height || 900);
                    setBanner(uploaded.publicUrl);
                  } catch (e) {
                    Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
                  } finally {
                    setCoverUploading(false);
                  }
                }}
              >
                <ImageIcon size={16} color={theme.icon} />
                <Text style={[styles.coverBtnText, { color: theme.text }]}>Gallery</Text>
              </Pressable>
              
              {Platform.OS !== 'web' ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.coverBtn,
                    { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
                    (pressed || saving || coverUploading) && { opacity: 0.75 },
                  ]}
                  disabled={saving || coverUploading}
                  onPress={async () => {
                    const perm = await ImagePicker.requestCameraPermissionsAsync();
                    if (!perm.granted) {
                      Alert.alert('Camera', 'Allow camera access to take a photo.');
                      return;
                    }
                    const result = await ImagePicker.launchCameraAsync({
                      mediaTypes: ['images'],
                      quality: 0.9,
                    });
                    if (result.canceled || !result.assets[0]) return;
                    const a = result.assets[0];
                    setCoverUploading(true);
                    try {
                      const { compressAndUploadPickedImage } = await import('../../lib/imageSend');
                      const uploaded = await compressAndUploadPickedImage(a.uri, a.width || 1600, a.height || 900);
                      setBanner(uploaded.publicUrl);
                    } catch (e) {
                      Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
                    } finally {
                      setCoverUploading(false);
                    }
                  }}
                >
                  <Camera size={16} color={theme.icon} />
                  <Text style={[styles.coverBtnText, { color: theme.text }]}>Camera</Text>
                </Pressable>
              ) : null}
              
              {banner.trim() ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.coverBtn,
                    styles.coverBtnDanger,
                    { borderColor: theme.errorBorder },
                    pressed && { opacity: 0.75 },
                  ]}
                  onPress={() => setBanner('')}
                >
                  <Trash2 size={16} color={theme.errorText} />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Accent Color */}
          <View style={[styles.fieldWrap, { marginBottom: 0 }]}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Profile Accent</Text>
            <View style={styles.accentRow}>
              {PRESET_ACCENTS.map((c) => (
                <Pressable
                  key={c}
                  style={[
                    styles.accentSwatch,
                    { backgroundColor: c },
                    accent === c && styles.accentSwatchActive,
                    accent === c && { borderColor: theme.text },
                  ]}
                  onPress={() => setAccent(c)}
                />
              ))}
              <View style={[styles.accentInputWrap, { borderColor: accentValid ? theme.inputBorder : theme.errorBorder }]}>
                <Palette size={16} color={theme.placeholder} />
                <TextInput
                  value={accent}
                  onChangeText={setAccent}
                  placeholder="#6366f1"
                  placeholderTextColor={theme.placeholder}
                  style={[styles.accentInput, { color: theme.text }]}
                  maxLength={7}
                  autoCapitalize="characters"
                />
              </View>
            </View>
          </View>
        </SectionCard>

        {/* Basic Info Section */}
        <SectionCard theme={theme} delay={100} embedded={embedded}>
          <SectionTitle icon={User} title="Basic Information" theme={theme} embedded={embedded} />
          <InputField
            label="Display Name"
            value={name}
            onChangeText={setName}
            placeholder="How people see you"
            theme={theme}
            embedded={embedded}
            icon={User}
            editable={!saving}
          />
          <InputField
            label="Bio"
            value={bioText}
            onChangeText={setBioText}
            placeholder="Tell people about yourself"
            theme={theme}
            embedded={embedded}
            multiline
            numberOfLines={3}
            maxLength={480}
            editable={!saving}
          />
          <Text style={[styles.counter, { color: theme.textMuted }]}>{bioText.length}/480</Text>
        </SectionCard>

        {/* Personal Details */}
        <SectionCard theme={theme} delay={200} embedded={embedded}>
          <SectionTitle icon={Briefcase} title="Personal Details" theme={theme} embedded={embedded} />
          <InputField
            label="Age"
            value={ageText}
            onChangeText={setAgeText}
            placeholder="13–120"
            theme={theme}
            embedded={embedded}
            editable={!saving}
          />
          <InputField
            label="Occupation"
            value={occ}
            onChangeText={setOcc}
            placeholder="What do you do?"
            theme={theme}
            embedded={embedded}
            icon={Briefcase}
            editable={!saving}
          />
          <InputField
            label="Location"
            value={loc}
            onChangeText={setLoc}
            placeholder="City, Country"
            theme={theme}
            embedded={embedded}
            icon={MapPin}
            editable={!saving}
          />
          <InputField
            label="Languages"
            value={langs}
            onChangeText={setLangs}
            placeholder="e.g. English, Spanish"
            theme={theme}
            embedded={embedded}
            icon={Globe}
            editable={!saving}
          />
          <InputField
            label="Relationship Status"
            value={rel}
            onChangeText={setRel}
            placeholder="e.g. Single, Married"
            theme={theme}
            embedded={embedded}
            icon={Heart}
            editable={!saving}
          />
        </SectionCard>

        {/* Interests & More */}
        <SectionCard theme={theme} delay={300} embedded={embedded}>
          <SectionTitle icon={Users} title="Interests & Purpose" theme={theme} embedded={embedded} />
          <InputField
            label="Interests"
            value={interests}
            onChangeText={setInterests}
            placeholder="What are you passionate about?"
            theme={theme}
            embedded={embedded}
            multiline
            numberOfLines={2}
            editable={!saving}
          />
          <InputField
            label="Purpose"
            value={purpose}
            onChangeText={setPurpose}
            placeholder="Why are you here?"
            theme={theme}
            embedded={embedded}
            multiline
            numberOfLines={2}
            editable={!saving}
          />
          <InputField
            label="Website"
            value={web}
            onChangeText={setWeb}
            placeholder="https://yourwebsite.com"
            theme={theme}
            embedded={embedded}
            icon={Link}
            autoCapitalize="none"
            editable={!saving}
          />
        </SectionCard>

        {/* Save Button Footer */}
        {embedded ? (
          <View
            style={[
              styles.footerEmbedded,
              {
                backgroundColor: theme.mode === 'dark' ? theme.surface : '#ffffff',
                borderColor: theme.borderSubtle,
              },
              youCardShadow(theme),
            ]}
          >
            <Pressable
              style={({ pressed }) => [
                styles.saveBtnEmbedded,
                { backgroundColor: theme.accent },
                (pressed || saving) && { opacity: 0.9 },
              ]}
              onPress={() => void submit()}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={theme.accentFg} size="small" />
              ) : (
                <>
                  <Save size={18} color={theme.accentFg} strokeWidth={2.5} />
                  <Text style={[styles.saveBtnText, { color: theme.accentFg }]}>Save changes</Text>
                </>
              )}
            </Pressable>
          </View>
        ) : (
          <Animated.View entering={FadeInUp.duration(400).delay(400)} style={styles.footer}>
            <Pressable
              style={({ pressed }) => [
                styles.saveBtn,
                { backgroundColor: theme.accent },
                (pressed || saving) && { opacity: 0.9 },
              ]}
              onPress={() => void submit()}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={theme.accentFg} size="small" />
              ) : (
                <>
                  <Save size={18} color={theme.accentFg} strokeWidth={2.5} />
                  <Text style={[styles.saveBtnText, { color: theme.accentFg }]}>Save Changes</Text>
                </>
              )}
            </Pressable>
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBtn: { padding: 8, borderRadius: 10 },
  embeddedToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 10,
    gap: 12,
  },
  embeddedToolbarTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2, flex: 1 },
  embeddedSaveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  embeddedSaveChipText: { fontSize: 14, fontWeight: '700' },
  headerTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  contentEmbedded: { paddingHorizontal: 12, paddingTop: 4, gap: 12 },
  sectionHeaderEmbedded: { marginBottom: 14 },
  sectionIconWrapEmbedded: { width: 32, height: 32, borderRadius: 10 },
  sectionTitleEmbedded: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  saveHeaderBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 16, gap: 16 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    ...Platform.select({
      web: { boxShadow: '0 2px 12px rgba(0,0,0,0.06)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
        elevation: 3,
      },
    }),
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
  },
  sectionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
  fieldWrap: { marginBottom: 16 },
  fieldWrapEmbedded: { marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 8 },
  labelEmbedded: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 50,
  },
  inputIcon: { marginRight: 10 },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    paddingVertical: 12,
  },
  inputMultiline: {
    minHeight: 80,
    textAlignVertical: 'top',
    paddingTop: 12,
  },
  counter: { fontSize: 12, fontWeight: '500', marginTop: 6, textAlign: 'right' },
  errorBanner: {
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
  },
  errorText: { fontSize: 14, fontWeight: '600' },
  avatarSection: { alignItems: 'center', marginBottom: 20 },
  avatarWrap: { position: 'relative' },
  avatarImg: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
  },
  avatarHint: { fontSize: 12, fontWeight: '500', marginTop: 10 },
  coverWrap: {
    height: 140,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  coverImg: { width: '100%', height: '100%' },
  coverEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  coverEmptyText: { fontSize: 14, fontWeight: '500' },
  coverOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  coverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  coverBtnDanger: { paddingHorizontal: 12 },
  coverBtnText: { fontSize: 14, fontWeight: '600' },
  accentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  accentSwatch: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  accentSwatchActive: { borderColor: '#fff', borderWidth: 3 },
  accentInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  accentInput: { fontSize: 14, fontWeight: '600', minWidth: 80 },
  footer: { marginTop: 8, marginBottom: 20 },
  footerEmbedded: {
    marginTop: 4,
    marginBottom: 8,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  saveBtnEmbedded: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: 12,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
    borderRadius: 14,
  },
  saveBtnText: { fontSize: 16, fontWeight: '800' },
});
