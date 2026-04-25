import { Camera, ChevronRight, ImagePlus, Moon, Sun, UserRound } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { avatarStyleForGender } from '../lib/userGender';

const COVER_H = 108;
const AVATAR_D = 68;
/** Pull the avatar up over the cover. */
const AVATAR_OVERLAP = Math.round(AVATAR_D * 0.4);

type Props = {
  displayName: string;
  circleId?: string | null;
  email?: string | null;
  bio?: string;
  avatarUrl?: string | null;
  /** Wide cover behind the name row; set from Edit profile. */
  profileBannerUrl?: string | null;
  /** Optional #RRGGBB for empty-cover tint (matches profile “accent” field). */
  profileAccent?: string | null;
  gender?: string;
  onEditProfile: () => void;
  onChangeAvatar: () => void;
  /** Optional direct cover picker action; falls back to `onEditProfile` when omitted. */
  onChangeCover?: () => void;
  /** Puts light/dark toggle on the cover (top-right), like a header action. */
  showThemeOnCover?: boolean;
  themeToggleAccessibilityLabel?: string;
};

function coverPlaceholderColor(accent: string | null | undefined, dark: boolean) {
  const t = accent?.trim();
  if (t && /^#[0-9A-Fa-f]{6}$/.test(t)) {
    return `${t}40`;
  }
  return dark ? '#1e293b' : '#e2e8f0';
}

export default function ProfileHeader({
  displayName,
  circleId,
  email,
  bio,
  avatarUrl,
  profileBannerUrl,
  profileAccent,
  gender,
  onEditProfile,
  onChangeAvatar,
  onChangeCover,
  showThemeOnCover = false,
  themeToggleAccessibilityLabel = 'Toggle theme',
}: Props) {
  const { theme, mode, toggleTheme } = useShellTheme();
  const dark = mode === 'dark';
  const fallbackAvatar = avatarStyleForGender(gender);
  const coverTint = useMemo(
    () => coverPlaceholderColor(profileAccent, dark),
    [profileAccent, dark]
  );
  const banner = profileBannerUrl?.trim() || '';

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.profileHeaderCardBg, borderColor: theme.profileHeaderCardBorder },
      ]}
    >
      <View style={styles.coverWrap} accessibilityLabel="Profile cover" accessibilityRole="image">
        {banner ? (
          <Image source={{ uri: banner }} style={styles.coverImage} resizeMode="cover" />
        ) : (
          <View style={[styles.coverPlaceholder, { backgroundColor: coverTint }]} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change cover"
          onPress={onChangeCover ?? onEditProfile}
          style={({ pressed }) => [styles.coverEditBtn, pressed && { opacity: 0.86 }]}
          hitSlop={8}
        >
          <ImagePlus size={14} color="#f8fafc" strokeWidth={2.2} />
          <Text style={styles.coverEditText}>{banner ? 'Change cover' : 'Add cover'}</Text>
        </Pressable>
        {showThemeOnCover ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={themeToggleAccessibilityLabel}
            onPress={toggleTheme}
            style={({ pressed }) => [styles.coverThemeBtn, pressed && { opacity: 0.86 }]}
            hitSlop={8}
          >
            {mode === 'dark' ? (
              <Moon size={18} color="#f8fafc" strokeWidth={2} />
            ) : (
              <Sun size={18} color="#f59e0b" strokeWidth={2} />
            )}
          </Pressable>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.avatarMetaRow}>
          <Pressable
            style={[styles.avatarPress, { marginTop: -AVATAR_OVERLAP }]}
            onPress={onChangeAvatar}
            accessibilityLabel="Change profile photo"
            accessibilityRole="button"
          >
            {avatarUrl ? (
              <Image
                source={{ uri: avatarUrl }}
                style={[
                  styles.avatarImg,
                  { borderColor: theme.profileHeaderCardBg },
                ]}
              />
            ) : (
              <View
                style={[
                  styles.avatarImg,
                  styles.avatarFallback,
                  { borderColor: theme.profileHeaderCardBg, backgroundColor: fallbackAvatar.bg || theme.profileHeaderAvatarFallback },
                ]}
              >
                <Text style={[styles.avatarFallbackText, { color: fallbackAvatar.fg || theme.profileHeaderAvatarText }]}>
                  {fallbackAvatar.glyph}
                </Text>
              </View>
            )}
            <View style={[styles.cameraBadge, { backgroundColor: theme.accent, borderColor: theme.profileHeaderCardBorder }]}>
              <Camera size={12} color={theme.accentFg} />
            </View>
          </Pressable>
          <View style={styles.meta}>
            <Text style={[styles.name, { color: theme.profileHeaderName }]} numberOfLines={2}>
              {displayName || 'Circle user'}
            </Text>
            <Text style={[styles.circleId, { color: theme.profileHeaderMeta }]} numberOfLines={1}>
              {circleId || 'Circle ID unavailable'}
            </Text>
            {email ? (
              <Text style={[styles.email, { color: theme.profileHeaderEmail }]} numberOfLines={1}>
                {email}
              </Text>
            ) : null}
            {bio ? (
              <Text style={[styles.bio, { color: theme.profileHeaderBio }]} numberOfLines={2}>
                {bio}
              </Text>
            ) : null}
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
          <UserRound size={15} color={theme.profileHeaderEditIcon} />
          <Text style={[styles.editText, { color: theme.profileHeaderEditText }]}>Edit profile</Text>
          <ChevronRight size={16} color={theme.profileHeaderChevron} />
        </Pressable>
      </View>
    </View>
  );
}

const cardShadow = Platform.OS === 'web'
  ? { boxShadow: '0 1px 6px rgba(15, 23, 42, 0.06)' }
  : {
      shadowColor: '#0f172a',
      shadowOpacity: 0.06,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 1 },
      elevation: 2,
    };

const styles = StyleSheet.create({
  card: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    ...cardShadow,
  },
  coverWrap: {
    height: COVER_H,
    width: '100%',
    backgroundColor: '#0f172a',
    position: 'relative',
  },
  coverEditBtn: {
    position: 'absolute',
    left: 10,
    bottom: 8,
    zIndex: 4,
    height: 28,
    borderRadius: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  coverEditText: {
    color: '#f8fafc',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  coverThemeBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 4,
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    ...Platform.select({
      web: { boxShadow: '0 2px 10px rgba(2, 6, 23, 0.28)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.24,
        shadowRadius: 4,
        elevation: 2,
      },
    }),
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    flex: 1,
    width: '100%',
  },
  body: {
    paddingHorizontal: 12,
    paddingTop: 0,
    paddingBottom: 12,
    gap: 8,
  },
  avatarMetaRow: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
  },
  avatarPress: {
    width: AVATAR_D,
    height: AVATAR_D,
    zIndex: 2,
  },
  avatarImg: {
    width: AVATAR_D,
    height: AVATAR_D,
    borderRadius: AVATAR_D / 2,
    borderWidth: 3,
    ...Platform.select({
      web: { boxShadow: '0 2px 10px rgba(15, 23, 42, 0.16)' },
      default: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.16,
        shadowRadius: 5,
        elevation: 3,
      },
    }),
  },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarFallbackText: { fontWeight: '700', fontSize: 24 },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  meta: { width: '100%', minWidth: 0, gap: 3, paddingBottom: 1, alignItems: 'center' },
  name: { fontSize: 20, fontWeight: '700', letterSpacing: -0.25, textAlign: 'center' },
  circleId: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  email: { fontSize: 12, fontWeight: '500', textAlign: 'center' },
  bio: { fontSize: 13, lineHeight: 18, marginTop: 2, textAlign: 'center' },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 9,
    paddingHorizontal: 11,
    gap: 8,
  },
  editText: { fontWeight: '600', fontSize: 14, flex: 1 },
});
