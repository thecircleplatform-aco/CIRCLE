import { Camera, ChevronRight, UserRound } from 'lucide-react-native';
import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { avatarStyleForGender } from '../lib/userGender';

type Props = {
  displayName: string;
  circleId?: string | null;
  email?: string | null;
  bio?: string;
  avatarUrl?: string | null;
  gender?: string;
  onEditProfile: () => void;
  onChangeAvatar: () => void;
};

export default function ProfileHeader({
  displayName,
  circleId,
  email,
  bio,
  avatarUrl,
  gender,
  onEditProfile,
  onChangeAvatar,
}: Props) {
  const { theme } = useShellTheme();
  const fallbackAvatar = avatarStyleForGender(gender);
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.profileHeaderCardBg, borderColor: theme.profileHeaderCardBorder },
      ]}
    >
      <View style={styles.row}>
        <Pressable style={styles.avatarWrap} onPress={onChangeAvatar}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View
              style={[
                styles.avatar,
                styles.avatarFallback,
                { backgroundColor: fallbackAvatar.bg || theme.profileHeaderAvatarFallback },
              ]}
            >
              <Text style={[styles.avatarFallbackText, { color: fallbackAvatar.fg || theme.profileHeaderAvatarText }]}>
                {fallbackAvatar.glyph}
              </Text>
            </View>
          )}
          <View style={[styles.cameraBadge, { backgroundColor: theme.accent, borderColor: theme.border }]}>
            <Camera size={14} color={theme.accentFg} />
          </View>
        </Pressable>
        <View style={styles.meta}>
          <Text style={[styles.name, { color: theme.profileHeaderName }]}>{displayName || 'Circle user'}</Text>
          <Text style={[styles.circleId, { color: theme.profileHeaderMeta }]}>
            {circleId || 'Circle ID unavailable'}
          </Text>
          {email ? <Text style={[styles.email, { color: theme.profileHeaderEmail }]}>{email}</Text> : null}
          {bio ? <Text style={[styles.bio, { color: theme.profileHeaderBio }]}>{bio}</Text> : null}
        </View>
      </View>
      <Pressable
        style={({ pressed }) => [
          styles.editBtn,
          {
            backgroundColor: theme.profileHeaderEditBg,
            borderColor: theme.profileHeaderEditBorder,
          },
          pressed && { opacity: 0.85 },
        ]}
        onPress={onEditProfile}
      >
        <UserRound size={16} color={theme.profileHeaderEditIcon} />
        <Text style={[styles.editText, { color: theme.profileHeaderEditText }]}>Edit profile</Text>
        <ChevronRight size={17} color={theme.profileHeaderChevron} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 2px 18px rgba(15, 23, 42, 0.07)' }
      : {
          shadowColor: '#0f172a',
          shadowOpacity: 0.08,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 3 },
          elevation: 3,
        }),
  },
  row: { flexDirection: 'row', gap: 12 },
  avatarWrap: { width: 72, height: 72 },
  avatar: { width: 72, height: 72, borderRadius: 20 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarFallbackText: { fontWeight: '900', fontSize: 25 },
  cameraBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  meta: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontSize: 20, fontWeight: '900', letterSpacing: -0.4 },
  circleId: { fontSize: 13, fontWeight: '700' },
  email: { fontSize: 12, fontWeight: '600' },
  bio: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  editText: { fontWeight: '700', fontSize: 14, flex: 1 },
});
