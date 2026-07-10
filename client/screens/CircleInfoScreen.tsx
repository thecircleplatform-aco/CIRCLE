import { Image as ExpoImage } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, Copy, Users } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { fetchCircleContext, type CircleCertificateInfo } from '../lib/circleSpacesApi';
import CircleCertificatePanel from '../components/circle/CircleCertificatePanel';
import CircleReviewsSection from '../components/circle/CircleReviewsSection';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { resolveCircleAvatarUrl } from '../lib/circleAvatarUrl';
import { circleInviteLink } from '../lib/circleShareLink';
import { CircleProfileBody } from '../components/CircleProfileBody';
import { useAuthStore } from '../hooks/useAuthStore';
import { CircleLiveRoomPanel } from '../src/rooms';
import type { CircleInfoPreview } from '../lib/circleInfoPreview';
import { fetchCircleContextCached } from '../lib/circleInfoPreview';
import { ensureSession } from '../lib/circleSession';
import {
  feedScrollRemoveClippedSubviews,
  isMobileWeb,
  mobileWebCompositorSafe,
  mobileWebScrollContain,
} from '../lib/webVisualSafe';

function CircleHeroImage({ uri, style }: { uri: string; style: object }) {
  if (Platform.OS === 'web' || Platform.OS === 'android') {
    return <Image source={{ uri }} style={style} resizeMode="cover" />;
  }
  return <ExpoImage source={{ uri }} style={style} contentFit="cover" />;
}

export type { CircleInfoPreview } from '../lib/circleInfoPreview';

type BodyProps = {
  circleSlug: string;
  initialPreview?: CircleInfoPreview | null;
  onClose: () => void;
  onOpenCircle?: (circleIdOrSlug: string) => void;
};

export type CircleInfoPresentation = 'modal' | 'inline' | 'page';

type CircleInfoTab = 'about' | 'certificate' | 'comments';

function formatMemberCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace(/\.0M$/, 'M');
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`.replace(/\.0K$/, 'K');
  return String(Math.round(n));
}

function applyPreview(preview: CircleInfoPreview | null | undefined) {
  if (!preview?.title?.trim()) return null;
  return {
    title: preview.title.trim(),
    memberCount: Math.max(0, Number(preview.memberCount ?? 0)),
    iconUrl: preview.iconUrl ?? null,
    isMember: Boolean(preview.isMember),
    slug: (preview.slug || preview.circleId || '').trim(),
    rulesText: preview.rulesText?.trim() || null,
    bannerUrl: preview.bannerUrl ?? null,
  };
}

function CircleInfoBody({ circleSlug, initialPreview, onClose }: BodyProps) {
  const { theme, mode } = useShellTheme();
  const { session } = useAuthStore();
  const dark = mode === 'dark';
  const seeded = useMemo(() => applyPreview(initialPreview), [initialPreview]);
  const [loading, setLoading] = useState(!seeded);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [title, setTitle] = useState(seeded?.title ?? 'Circle');
  const [memberCount, setMemberCount] = useState(seeded?.memberCount ?? 0);
  const [iconUrl, setIconUrl] = useState<string | null>(seeded?.iconUrl ?? null);
  const [isMember, setIsMember] = useState(seeded?.isMember ?? false);
  const [slug, setSlug] = useState(seeded?.slug || circleSlug);
  const [circleId, setCircleId] = useState('');
  const [rulesText, setRulesText] = useState<string | null>(seeded?.rulesText ?? null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(seeded?.bannerUrl ?? null);
  const [tab, setTab] = useState<CircleInfoTab>('about');
  const [certificate, setCertificate] = useState<CircleCertificateInfo | null>(null);
  const [ageRestriction, setAgeRestriction] = useState('none');
  const [securityLevel, setSecurityLevel] = useState('standard');
  const { t } = useAppUiLocale();
  const inviteLink = circleInviteLink(slug || circleSlug);

  const load = useCallback(async () => {
    if (!seeded) setLoading(true);
    else setRefreshing(true);
    setErr(null);
    try {
      let userId = session?.userId?.trim() || '';
      if (!userId) {
        const s = await ensureSession();
        userId = s.userId?.trim() || '';
      }
      if (!userId) throw new Error('Sign in to view circle info.');
      const ctx = await fetchCircleContextCached(userId, circleSlug);
      setTitle(ctx.title || 'Circle');
      setCircleId(ctx.circleId || circleSlug);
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
      setRulesText(ctx.rulesText || null);
      setBannerUrl(ctx.bannerUrl || null);
      setCertificate(ctx.certificate ?? null);
      setAgeRestriction(ctx.ageRestriction || 'none');
      setSecurityLevel(ctx.securityLevel || 'standard');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [circleSlug, seeded, session?.userId]);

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

  const tabButton = (id: CircleInfoTab, label: string) => {
    const active = tab === id;
    return (
      <Pressable
        key={id}
        onPress={() => setTab(id)}
        style={[
          styles.tabBtn,
          {
            borderColor: active ? theme.accent : theme.borderSubtle,
            backgroundColor: active ? theme.accentSoft : theme.inputBg,
          },
        ]}
      >
        <Text style={[styles.tabBtnText, { color: active ? theme.accent : theme.textMuted }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.bg }, mobileWebCompositorSafe() && styles.safeMobile]}
      edges={['top', 'left', 'right']}
      {...(Platform.OS === 'web' && mobileWebCompositorSafe()
        ? ({ dataSet: { mobileSafeShell: 'true' } } as object)
        : {})}
    >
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
      ) : err && !seeded ? (
        <View style={styles.centerPad}>
          <Text style={[styles.errText, { color: theme.errorText }]}>{err}</Text>
          <Pressable onPress={() => void load()} style={[styles.retry, { backgroundColor: theme.accent }]}>
            <Text style={[styles.retryText, { color: theme.accentFg }]}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled={false}
          removeClippedSubviews={feedScrollRemoveClippedSubviews()}
          style={[{ flex: 1, backgroundColor: theme.bg }, mobileWebScrollContain()]}
          {...(Platform.OS === 'web'
            ? ({ dataSet: { exploreScrollFeed: 'true' } } as object)
            : {})}
        >
          {refreshing ? (
            <View style={styles.refreshRow}>
              <ActivityIndicator size="small" color={theme.textMuted} />
              <Text style={[styles.refreshText, { color: theme.textMuted }]}>Updating…</Text>
            </View>
          ) : null}
          {err && seeded ? (
            <Text style={[styles.inlineErr, { color: theme.errorText }]}>{err}</Text>
          ) : null}
          <View style={[styles.hero, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
            {iconUrl ? (
              <CircleHeroImage uri={iconUrl} style={styles.avatar} />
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
                You are not a member yet — open the circle from Circles to join.
              </Text>
            ) : null}
          </View>

          <CircleLiveRoomPanel circleId={circleId || slug || circleSlug} circleTitle={title} isMember={isMember} />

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
            {isMobileWeb() ? null : (
              <View style={styles.qrWrap}>
                <QRCode
                  value={inviteLink}
                  size={168}
                  color={dark ? '#f8fafc' : '#0f172a'}
                  backgroundColor={theme.surface}
                />
              </View>
            )}
            <Text style={[styles.qrHint, { color: theme.textMuted }]}>
              {isMobileWeb() ? 'Share the link above to invite others' : 'Scan to open this circle'}
            </Text>
          </View>

          <View style={styles.tabsRow}>
            {tabButton('about', 'About')}
            {tabButton('certificate', t('explore.circles.tabs.certificate'))}
            {tabButton('comments', 'Reviews')}
          </View>

          {tab === 'about' ? (
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
              <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>About this circle</Text>
              <Text style={[styles.storageHint, { color: theme.text }]}>
                {rulesText?.trim() || 'No description added yet.'}
              </Text>
              {bannerUrl ? (
                <>
                  <Text style={[styles.sectionTitle, { color: theme.textSecondary, marginTop: 12 }]}>Cover</Text>
                  <CircleHeroImage uri={bannerUrl} style={styles.aboutBanner} />
                </>
              ) : null}
            </View>
          ) : null}

          {tab === 'certificate' ? (
            <CircleCertificatePanel
              circleTitle={title}
              certificate={certificate}
              ageRestriction={ageRestriction}
              securityLevel={securityLevel}
            />
          ) : null}

          {tab === 'comments' ? <CircleReviewsSection circleSlug={circleSlug} variant="light" /> : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

type ScreenProps = BodyProps & {
  presentation?: CircleInfoPresentation;
};

export default function CircleInfoScreen({
  circleSlug,
  initialPreview,
  onClose,
  onOpenCircle,
  presentation = 'inline',
}: ScreenProps) {
  const { theme } = useShellTheme();
  const usePreviewLayout = presentation === 'page' || presentation === 'modal';
  const body = usePreviewLayout ? (
    <CircleProfileBody
      circleSlug={circleSlug}
      initialPreview={initialPreview}
      onClose={onClose}
      onOpenCircle={onOpenCircle}
    />
  ) : (
    <CircleInfoBody circleSlug={circleSlug} initialPreview={initialPreview} onClose={onClose} />
  );
  if (presentation === 'modal') {
    return (
      <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
        <View style={{ flex: 1, backgroundColor: theme.bg }}>{body}</View>
      </Modal>
    );
  }
  if (presentation === 'page') {
    return body;
  }
  return (
    <View style={styles.overlayRoot}>
      <Pressable style={styles.overlayBackdrop} onPress={onClose} accessibilityLabel="Dismiss" />
      <View style={[styles.overlayCard, { backgroundColor: theme.bg }]}>{body}</View>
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
  safe: { flex: 1, overflow: 'hidden' },
  safeMobile: {
    overflow: 'hidden',
    maxWidth: '100%',
    ...Platform.select({
      web: { contain: 'layout style', overflowX: 'hidden' } as object,
      default: {},
    }),
  },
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
  retry: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 8 },
  retryText: { fontWeight: '800', fontSize: 15 },
  scroll: { padding: 20, paddingBottom: 40 },
  hero: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 20,
  },
  avatar: { width: 96, height: 96, borderRadius: 12, marginBottom: 14 },
  avatarFallback: {
    width: 96,
    height: 96,
    borderRadius: 12,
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
    borderRadius: 10,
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
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  copyLabel: { fontSize: 15, fontWeight: '700' },
  qrWrap: { alignItems: 'center', marginTop: 20 },
  qrHint: { textAlign: 'center', marginTop: 12, fontSize: 13, fontWeight: '500' },
  tabsRow: { flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 10 },
  tabBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  tabBtnText: { fontSize: 12, fontWeight: '800' },
  aboutBanner: { width: '100%', height: 120, borderRadius: 10, marginTop: 6 },
  commentRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  commentAuthor: { fontSize: 13, fontWeight: '800' },
  composeWrap: { gap: 8, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '500',
  },
  submitBtn: {
    borderRadius: 10,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  submitBtnText: { fontSize: 13, fontWeight: '800' },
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
  refreshRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  refreshText: { fontSize: 13, fontWeight: '600' },
  inlineErr: { textAlign: 'center', fontSize: 13, fontWeight: '600', marginBottom: 10 },
});
