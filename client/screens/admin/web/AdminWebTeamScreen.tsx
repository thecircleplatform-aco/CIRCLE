import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ImagePlus, Plus } from 'lucide-react-native';
import { WebSquareImageCropModal } from '../../../components/admin/WebSquareImageCropModal';
import type { AdminTeamMember } from '../../../lib/adminApi';
import { fetchAdminTeamMembers, updateAdminTeamMembers } from '../../../lib/adminApi';
import { pickWebImageFile, uploadWebImageFileToR2 } from '../../../lib/cmsImageUpload';
import { resolveTeamMemberAvatarUrl } from '../../../lib/publicTeamApi';
import { loadWebImageSize, squareCropBlobToFile } from '../../../lib/webSquareImageCrop';
import { CREW_ROSTER_EXCLUDED_IDS, mergeCrewWithDefaults } from '../../../lib/circleCrewDefaults';
import { DEFAULT_WEB_TEAM_MEMBERS } from './adminWebDefaults';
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

type CropSession = {
  uri: string;
  width: number;
  height: number;
  memberIndex: number;
};

export default function AdminWebTeamScreen({ colors, sessionUserId, refreshTick, withRefresh }: Props) {
  const [members, setMembers] = useState<AdminTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [cropSession, setCropSession] = useState<CropSession | null>(null);
  const [photoUploadIndex, setPhotoUploadIndex] = useState<number | null>(null);

  const closeCrop = useCallback(() => {
    setCropSession((prev) => {
      if (prev?.uri) URL.revokeObjectURL(prev.uri);
      return null;
    });
  }, []);

  const load = useCallback(async () => {
    if (!sessionUserId) {
      setMembers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const next = await fetchAdminTeamMembers(sessionUserId);
      setMembers(mergeCrewWithDefaults(next));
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

  useEffect(() => () => closeCrop(), [closeCrop]);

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

  const startPhotoUpload = useCallback(async (index: number) => {
    if (Platform.OS !== 'web') {
      Alert.alert(
        'Web only',
        'Upload and crop photos from the browser admin, or paste an image URL below.'
      );
      return;
    }
    let file: File | null = null;
    try {
      file = await pickWebImageFile();
    } catch {
      return;
    }
    if (!file) return;
    const uri = URL.createObjectURL(file);
    try {
      const { width, height } = await loadWebImageSize(uri);
      setCropSession({ uri, width, height, memberIndex: index });
    } catch (e) {
      URL.revokeObjectURL(uri);
      Alert.alert('Image error', e instanceof Error ? e.message : String(e));
    }
  }, []);

  const applyCroppedPhoto = useCallback(
    async (blob: Blob) => {
      if (!cropSession) return;
      const { memberIndex } = cropSession;
      const member = members[memberIndex];
      if (!member) return;
      setPhotoUploadIndex(memberIndex);
      try {
        const file = squareCropBlobToFile(blob, `crew-${member.id || 'avatar'}.jpg`);
        const publicUrl = await uploadWebImageFileToR2(file);
        patchAt(memberIndex, { imageUrl: publicUrl, imageSeed: '' });
        closeCrop();
      } catch (e) {
        Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
      } finally {
        setPhotoUploadIndex(null);
      }
    },
    [cropSession, members, closeCrop]
  );

  if (loading && !members.length) {
    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, padding: 24 }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <WebSquareImageCropModal
        visible={!!cropSession}
        imageUri={cropSession?.uri ?? null}
        imageWidth={cropSession?.width ?? 0}
        imageHeight={cropSession?.height ?? 0}
        title="Crop crew photo"
        applyLabel="Upload photo"
        palette={{
          bg: '#ffffff',
          panel: colors.card,
          text: colors.text,
          muted: colors.muted,
          border: colors.border,
          accent: colors.accent,
        }}
        onClose={closeCrop}
        onApply={applyCroppedPhoto}
      />

      <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.panelLabel, { color: colors.muted }]}>Crew (in-app Help → Crew)</Text>
        <Text style={[styles.small, { color: colors.muted }]}>
          Member cards shown in the Circle app under You → Help → Crew. Upload a local photo (square crop) or paste an
          image URL. Saved entries publish immediately via public CMS.
        </Text>
        <View style={styles.actionsWrap}>
          <Pressable
            style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]}
            onPress={() => {
              setMembers(DEFAULT_WEB_TEAM_MEMBERS);
              setDirty(true);
            }}
          >
            <Text style={styles.actionText}>Restore defaults</Text>
          </Pressable>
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
                      .filter((m) => !CREW_ROSTER_EXCLUDED_IDS.has(String(m.id || '').trim()))
                      .map((m) => {
                        const badge = String(m.badge || '').trim().toLowerCase();
                        const row: AdminTeamMember = {
                          id: String(m.id || '').trim(),
                          name: String(m.name || '').trim(),
                          role: String(m.role || '').trim(),
                          bio: String(m.bio || '').trim(),
                          focus: String(m.focus || '').trim(),
                          imageSeed: String(m.imageSeed || '').trim(),
                          imageUrl: String(m.imageUrl || '').trim(),
                        };
                        if (badge) row.badge = badge;
                        return row;
                      })
                      .filter((m) => m.id && m.name);
                    const next = await updateAdminTeamMembers(sessionUserId, payload);
                    setMembers(mergeCrewWithDefaults(next));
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

      {members.map((m, index) => {
        const avatarUrl = resolveTeamMemberAvatarUrl(m);
        const photoBusy = photoUploadIndex === index;
        return (
          <View key={m.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.small, { color: colors.muted }]}>ID: {m.id}</Text>

            <View style={memberStyles.photoRow}>
              <Image source={{ uri: avatarUrl }} style={memberStyles.avatar} accessibilityIgnoresInvertColors />
              <View style={memberStyles.photoActions}>
                <Pressable
                  style={[
                    styles.smallAction,
                    {
                      backgroundColor: colors.accent,
                      opacity: photoBusy ? 0.6 : 1,
                    },
                  ]}
                  disabled={photoBusy}
                  onPress={() => void startPhotoUpload(index)}
                >
                  {photoBusy ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <ImagePlus size={14} color="#fff" />
                      <Text style={styles.actionText}>Upload & crop</Text>
                    </>
                  )}
                </Pressable>
                {m.imageUrl ? (
                  <Pressable
                    style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]}
                    onPress={() => patchAt(index, { imageUrl: '', imageSeed: m.id })}
                  >
                    <Text style={styles.actionText}>Clear photo</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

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
            placeholder="Badge (founder or cofounder — golden profile)"
            placeholderTextColor={colors.muted}
            value={m.badge || ''}
            onChangeText={(v) => patchAt(index, { badge: v })}
            autoCapitalize="none"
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
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.cardSoft,
                  borderColor: colors.border,
                  minHeight: 80,
                  textAlignVertical: 'top',
                },
              ]}
            />
            <TextInput
              placeholder="Image URL (optional — used if set)"
              placeholderTextColor={colors.muted}
              value={m.imageUrl || ''}
              onChangeText={(v) => patchAt(index, { imageUrl: v, ...(v.trim() ? { imageSeed: '' } : {}) })}
              autoCapitalize="none"
              style={[styles.input, { color: colors.text, backgroundColor: colors.cardSoft, borderColor: colors.border }]}
            />
            <TextInput
              placeholder="Image seed (picsum placeholder if no upload/URL)"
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
        );
      })}
    </View>
  );
}

const memberStyles = StyleSheet.create({
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 10,
    marginTop: 4,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#e2e8f0',
  },
  photoActions: {
    flex: 1,
    gap: 8,
    minWidth: 0,
  },
});
