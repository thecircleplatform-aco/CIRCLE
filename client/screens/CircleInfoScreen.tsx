import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, Copy, Users } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { useShellTheme } from '../contexts/ShellThemeContext';
import type { ShellTheme } from '../lib/shellTheme';
import { fetchCircleContext } from '../lib/circleSpacesApi';
import { fetchMyStorageSummaryInChat, type CircleChatStorageSummary } from '../lib/circleChatStorageApi';
import { resolveCircleAvatarUrl } from '../lib/circleAvatarUrl';
import { circleInviteLink } from '../lib/circleShareLink';
import { ensureSession } from '../lib/circleSession';

type BodyProps = {
  circleSlug: string;
  onClose: () => void;
};

export type CircleInfoPresentation = 'modal' | 'inline';

type Props = BodyProps & {
  presentation?: CircleInfoPresentation;
};

function formatMemberCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace(/\.0M$/, 'M');
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`.replace(/\.0K$/, 'K');
  return String(Math.round(n));
}

function StorageRow({
  label,
  value,
  sub,
  theme,
}: {
  label: string;
  value: number | string;
  sub?: string;
  theme: ShellTheme;
}) {
  return (
    <View style={[styles.storageRow, { borderBottomColor: theme.listRowBorder }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.storageLabel, { color: theme.text }]}>{label}</Text>
        {sub ? (
          <Text style={[styles.storageSub, { color: theme.textMuted }]} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.storageValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
}

function CircleInfoBody({ circleSlug, onClose }: BodyProps) {
  const { theme, mode } = useShellTheme();
  const dark = mode === 'dark';
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [title, setTitle] = useState('Circle');
  const [memberCount, setMemberCount] = useState(0);
  const [iconUrl, setIconUrl] = useState<string | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [slug, setSlug] = useState(circleSlug);
  const [storage, setStorage] = useState<CircleChatStorageSummary | null>(null);
  const [storageErr, setStorageErr] = useState<string | null>(null);

  const inviteLink = circleInviteLink(slug || circleSlug);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    setStorageErr(null);
    try {
      const s = await ensureSession();
      const ctx = await fetchCircleContext(s.userId, circleSlug);
      setTitle(ctx.title || 'Circle');
      setMemberCount(ctx.memberCount);
      setIconUrl(
        resolveCircleAvatarUrl({
          iconUrl: ctx.iconUrl,
          bannerUrl: ctx.bannerUrl,
          title: ctx.title,
          slug: ctx.slug,
          rulesText: ctx.rulesText,
        })
      );
      setIsMember(ctx.isMember);
      setSlug(ctx.slug || circleSlug);
      if (ctx.isMember && ctx.chatId) {
        try {
          const sum = await fetchMyStorageSummaryInChat(s.userId, ctx.chatId);
          setStorage(sum);
        } catch (e) {
          const code = (e as { code?: string })?.code;
          if (code === 'FORBIDDEN') {
            setStorage(null);
            setStorageErr('Join this circle to see your storage breakdown.');
          } else {
            setStorage(null);
            setStorageErr(e instanceof Error ? e.message : String(e));
          }
        }
      } else {
        setStorage(null);
        setStorageErr('Join this circle to see how much you have shared here.');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [circleSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  const onCopyLink = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(inviteLink);
      if (Platform.OS !== 'web') {
        Alert.alert('Copied', 'Invite link copied to clipboard.');
      }
    } catch {
      Alert.alert('Copy failed', 'Could not copy the link.');
    }
  }, [inviteLink]);

  const initials = (title || 'C')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[styles.topBar, { borderBottomColor: theme.listRowBorder }]}>
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <ChevronLeft size={28} color={theme.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.text }]} numberOfLines={1}>
          Circle info
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.textMuted} />
        </View>
      ) : err ? (
        <View style={styles.centerPad}>
          <Text style={[styles.errText, { color: theme.errorText }]}>{err}</Text>
          <Pressable onPress={() => void load()} style={[styles.retry, { backgroundColor: theme.accent }]}>
            <Text style={[styles.retryText, { color: theme.accentFg }]}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={[styles.hero, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
            {iconUrl ? (
              <Image source={{ uri: iconUrl }} style={styles.avatar} contentFit="cover" />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: theme.segmentTrack }]}>
                <Text style={[styles.avatarFallbackText, { color: theme.text }]}>{initials || 'C'}</Text>
              </View>
            )}
            <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
              {title}
            </Text>
            <View style={styles.followRow}>
              <Users size={18} color={theme.textMuted} strokeWidth={2.2} />
              <Text style={[styles.followers, { color: theme.textMuted }]}>
                {formatMemberCount(memberCount)} subscribers
              </Text>
            </View>
            {!isMember ? (
              <Text style={[styles.hint, { color: theme.textMuted }]}>
                You are not a member yet — open the circle from Explore to join.
              </Text>
            ) : null}
          </View>

          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>Invite</Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
            <Text style={[styles.linkText, { color: theme.text }]} selectable>
              {inviteLink}
            </Text>
            <Pressable
              onPress={() => void onCopyLink()}
              style={({ pressed }) => [
                styles.copyRow,
                { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
                pressed && { opacity: 0.88 },
              ]}
            >
              <Copy size={18} color={theme.icon} strokeWidth={2.2} />
              <Text style={[styles.copyLabel, { color: theme.text }]}>Copy link</Text>
            </Pressable>
            <View style={styles.qrWrap}>
              <QRCode
                value={inviteLink}
                size={168}
                color={dark ? '#f8fafc' : '#0f172a'}
                backgroundColor={theme.surface}
              />
            </View>
            <Text style={[styles.qrHint, { color: theme.textMuted }]}>Scan to open this circle</Text>
          </View>

          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>Your storage in this circle</Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
            {storageErr ? (
              <Text style={[styles.storageHint, { color: theme.textMuted }]}>{storageErr}</Text>
            ) : null}
            {storage ? (
              <>
                <StorageRow
                  label="Media"
                  value={storage.mediaTotal}
                  sub={
                    storage.mediaImages || storage.mediaVideos
                      ? `${storage.mediaImages} photos · ${storage.mediaVideos} videos`
                      : undefined
                  }
                  theme={theme}
                />
                <StorageRow
                  label="Files"
                  value={storage.files}
                  sub="Links to docs, archives, cloud files"
                  theme={theme}
                />
                <StorageRow label="Music" value={storage.music} sub="Spotify, Apple Music, SoundCloud…" theme={theme} />
                <StorageRow label="Voice" value={storage.voice} sub="Voice messages you sent" theme={theme} />
                <StorageRow
                  label="Links"
                  value={storage.links}
                  sub="Other messages containing a URL"
                  theme={theme}
                />
              </>
            ) : !storageErr ? (
              <Text style={[styles.storageHint, { color: theme.textMuted }]}>No data yet.</Text>
            ) : null}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

export default function CircleInfoScreen({ circleSlug, onClose, presentation = 'inline' }: Props) {
  const { theme } = useShellTheme();
  if (presentation === 'modal') {
    return (
      <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
        <View style={{ flex: 1, backgroundColor: theme.bg }}>
          <CircleInfoBody circleSlug={circleSlug} onClose={onClose} />
        </View>
      </Modal>
    );
  }
  return (
    <View style={styles.overlayRoot}>
      <Pressable style={styles.overlayBackdrop} onPress={onClose} accessibilityLabel="Dismiss" />
      <View style={[styles.overlayCard, { backgroundColor: theme.bg }]}>
        <CircleInfoBody circleSlug={circleSlug} onClose={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    zIndex: 100,
  },
  overlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.5)',
  },
  overlayCard: {
    maxHeight: '92%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 8, width: 44 },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  centerPad: { flex: 1, padding: 24, justifyContent: 'center', alignItems: 'center', gap: 16 },
  errText: { textAlign: 'center', fontWeight: '600', fontSize: 15 },
  retry: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
  retryText: { fontWeight: '800', fontSize: 15 },
  scroll: { padding: 20, paddingBottom: 40 },
  hero: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 20,
  },
  avatar: { width: 96, height: 96, borderRadius: 48, marginBottom: 14 },
  avatarFallback: {
    width: 96,
    height: 96,
    borderRadius: 48,
    marginBottom: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: { fontSize: 36, fontWeight: '800' },
  name: { fontSize: 24, fontWeight: '800', textAlign: 'center', letterSpacing: -0.3 },
  followRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  followers: { fontSize: 15, fontWeight: '600' },
  hint: { marginTop: 10, textAlign: 'center', fontSize: 13, fontWeight: '500', paddingHorizontal: 8 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 10,
    marginTop: 4,
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 8,
  },
  linkText: { fontSize: 13, fontWeight: '600', lineHeight: 19 },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  copyLabel: { fontSize: 15, fontWeight: '700' },
  qrWrap: { alignItems: 'center', marginTop: 20 },
  qrHint: { textAlign: 'center', marginTop: 12, fontSize: 13, fontWeight: '500' },
  storageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  storageLabel: { fontSize: 16, fontWeight: '700' },
  storageSub: { fontSize: 12, fontWeight: '500', marginTop: 3 },
  storageValue: { fontSize: 18, fontWeight: '800', minWidth: 36, textAlign: 'right' },
  storageHint: { fontSize: 14, fontWeight: '500', lineHeight: 20 },
});
