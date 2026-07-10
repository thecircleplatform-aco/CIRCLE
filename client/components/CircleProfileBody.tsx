import { Image as ExpoImage } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  Check,
  Copy,
  MessageCircle,
  UserPlus,
  Users,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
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
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';

import CircleCertificatePanel from './circle/CircleCertificatePanel';
import { CircleDropsPanel } from './circle/CircleDropsPanel';
import CircleInfoDossier from './circle/CircleInfoDossier';
import { CircleVerifiedBadge } from './circle/CircleVerifiedBadge';
import { isCircleVerified } from '../lib/circleVerified';
import { BlurChrome } from './ui/BlurChrome';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { getProfileCinematicUi } from '../lib/profileModalTheme';
import { resolveCircleAvatarUrl } from '../lib/circleAvatarUrl';
import { circleInviteLink } from '../lib/circleShareLink';
import { joinCircleApi, leaveCircleApi } from '../lib/circleSpacesApi';
import CircleReviewsSection from './circle/CircleReviewsSection';
import type { CircleInfoPreview } from '../lib/circleInfoPreview';
import { fetchCircleContextCached } from '../lib/circleInfoPreview';
import type { CircleCertificateInfo, CircleContext, CircleDossierAdmin, CircleDossierPerson, CircleGrowthMetrics } from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';
import {
  feedScrollRemoveClippedSubviews,
  mobileWebCompositorSafe,
  mobileWebScrollContain,
  webBackdropBlurCss,
} from '../lib/webVisualSafe';
import { useAuthStore } from '../hooks/useAuthStore';

const COVER_HEIGHT_RATIO = 0.36;
const COVER_HEIGHT_MIN = 200;
const COVER_HEIGHT_MAX = 280;
const AVATAR_SIZE = 68;

function CircleHeroImage({ uri, style }: { uri: string; style: object }) {
  if (Platform.OS === 'web' || Platform.OS === 'android') {
    return <Image source={{ uri }} style={style} resizeMode="cover" />;
  }
  return <ExpoImage source={{ uri }} style={style} contentFit="cover" />;
}

function formatMemberCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace(/\.0M$/, 'M');
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`.replace(/\.0K$/, 'K');
  return String(Math.round(n));
}

function applyPreview(preview: CircleInfoPreview | null | undefined) {
  if (!preview?.title?.trim()) return null;
  return {
    circleId: (preview.circleId || '').trim(),
    title: preview.title.trim(),
    memberCount: Math.max(0, Number(preview.memberCount ?? 0)),
    iconUrl: preview.iconUrl ?? null,
    isMember: Boolean(preview.isMember),
    slug: (preview.slug || preview.circleId || '').trim(),
    rulesText: preview.rulesText?.trim() || null,
    bannerUrl: preview.bannerUrl ?? null,
    chatId: (preview.chatId || '').trim(),
  };
}

type Tab = 'about' | 'drops' | 'certificate' | 'comments';

type Props = {
  circleSlug: string;
  initialPreview?: CircleInfoPreview | null;
  onClose: () => void;
  onOpenCircle?: (circleIdOrSlug: string) => void;
};

/** Full-screen circle preview — layout aligned with {@link UserProfileBody} modal variant. */
export function CircleProfileBody({ circleSlug, initialPreview, onClose, onOpenCircle }: Props) {
  const { theme, mode } = useShellTheme();
  const { session } = useAuthStore();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const dark = mode === 'dark';
  const cinematicUi = useMemo(() => getProfileCinematicUi(dark), [dark]);
  const coverGradId = useId().replace(/:/g, '');
  const coverHeight = Math.min(
    COVER_HEIGHT_MAX,
    Math.max(COVER_HEIGHT_MIN, Math.round(windowWidth * COVER_HEIGHT_RATIO))
  );

  const seeded = useMemo(() => applyPreview(initialPreview), [initialPreview]);
  const [loading, setLoading] = useState(!seeded);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [circleId, setCircleId] = useState(seeded?.circleId ?? '');
  const [title, setTitle] = useState(seeded?.title ?? 'Circle');
  const [memberCount, setMemberCount] = useState(seeded?.memberCount ?? 0);
  const [iconUrl, setIconUrl] = useState<string | null>(seeded?.iconUrl ?? null);
  const [isMember, setIsMember] = useState(seeded?.isMember ?? false);
  const [slug, setSlug] = useState(seeded?.slug || circleSlug);
  const [rulesText, setRulesText] = useState<string | null>(seeded?.rulesText ?? null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(seeded?.bannerUrl ?? null);
  const [chatId, setChatId] = useState(seeded?.chatId ?? '');
  const [circleBusy, setCircleBusy] = useState(false);
  const [sayHiBusy, setSayHiBusy] = useState(false);
  const [slugCopied, setSlugCopied] = useState(false);
  const [tab, setTab] = useState<Tab>('about');
  const [owner, setOwner] = useState<CircleDossierPerson | null>(null);
  const [admins, setAdmins] = useState<CircleDossierAdmin[]>([]);
  const [foundedAt, setFoundedAt] = useState<number | undefined>(undefined);
  const [ageRestriction, setAgeRestriction] = useState<string>('none');
  const [securityLevel, setSecurityLevel] = useState<string>('standard');
  const [growth, setGrowth] = useState<CircleGrowthMetrics | undefined>(undefined);
  const [certificate, setCertificate] = useState<CircleCertificateInfo | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [viewerIsAdmin, setViewerIsAdmin] = useState(false);
  const { t } = useAppUiLocale();

  const inviteLink = circleInviteLink(slug || circleSlug);
  const avatarUri = resolveCircleAvatarUrl({
    iconUrl,
    bannerUrl,
    title,
    slug,
    rulesText,
  });
  const coverUri = bannerUrl?.trim() || iconUrl?.trim() || '';
  const handle = slug ? (slug.startsWith('@') ? slug : `@${slug}`) : '';

  const applyDossierFromContext = useCallback((ctx: CircleContext) => {
    setOwner(ctx.owner ?? null);
    setAdmins(ctx.admins ?? []);
    setFoundedAt(ctx.foundedAt);
    setAgeRestriction(ctx.ageRestriction || 'none');
    setSecurityLevel(ctx.securityLevel || 'standard');
    setGrowth(ctx.growth);
    setCertificate(ctx.certificate ?? null);
    setIsVerified(Boolean(ctx.isVerified ?? ctx.certificate?.status === 'approved'));
    setViewerIsAdmin(Boolean(ctx.viewerIsAdmin));
  }, []);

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
      if (!userId) throw new Error('Sign in to view this circle.');
      const ctx = await fetchCircleContextCached(userId, circleSlug);
      setCircleId(ctx.circleId);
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
      setRulesText(ctx.rulesText || null);
      setBannerUrl(ctx.bannerUrl || null);
      setChatId(ctx.chatId || '');
      applyDossierFromContext(ctx);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [applyDossierFromContext, circleSlug, seeded, session?.userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const copySlug = useCallback(async () => {
    if (!handle) return;
    try {
      await Clipboard.setStringAsync(handle);
      setSlugCopied(true);
      setTimeout(() => setSlugCopied(false), 1400);
    } catch {
      Alert.alert('Copy failed', 'Could not copy circle ID.');
    }
  }, [handle]);

  const onToggleCircle = useCallback(async () => {
    if (circleBusy) return;
    setCircleBusy(true);
    try {
      const s = await ensureSession();
      const id = circleId || circleSlug;
      if (isMember) {
        await leaveCircleApi(s.userId, id);
        setIsMember(false);
        setMemberCount((n) => Math.max(0, n - 1));
      } else {
        await joinCircleApi(s.userId, id);
        setIsMember(true);
        setMemberCount((n) => n + 1);
      }
    } catch (e) {
      Alert.alert(isMember ? 'Could not leave' : 'Could not join', e instanceof Error ? e.message : String(e));
    } finally {
      setCircleBusy(false);
    }
  }, [circleBusy, circleId, circleSlug, isMember]);

  const onSayHi = useCallback(async () => {
    if (sayHiBusy || !onOpenCircle) return;
    setSayHiBusy(true);
    try {
      const s = await ensureSession();
      const routeId = slug || circleSlug;
      if (!isMember) {
        await joinCircleApi(s.userId, circleId || circleSlug);
        setIsMember(true);
        setMemberCount((n) => n + 1);
      }
      onOpenCircle(routeId);
      onClose();
    } catch (e) {
      Alert.alert('Could not open chat', e instanceof Error ? e.message : String(e));
    } finally {
      setSayHiBusy(false);
    }
  }, [circleId, circleSlug, isMember, onClose, onOpenCircle, sayHiBusy, slug]);

  const onCopyInvite = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(inviteLink);
      if (Platform.OS !== 'web') Alert.alert('Copied', 'Invite link copied.');
    } catch {
      Alert.alert('Copy failed', 'Could not copy the link.');
    }
  }, [inviteLink]);

  const brandCtaWeb = {
    backgroundImage: `linear-gradient(120deg, ${theme.accent} 0%, #38bdf8 55%, #0ea5e9 100%)`,
    borderColor: 'transparent',
  } as const;

  const renderActionRow = () => (
    <View style={styles.actionRow}>
      <Pressable
        onPress={() => void onToggleCircle()}
        disabled={circleBusy}
        accessibilityRole="button"
        accessibilityLabel={isMember ? 'Leave circle' : 'Circle'}
        style={({ pressed }) => [
          styles.primaryCta,
          styles.primaryCtaHalf,
          Platform.OS === 'web' ? brandCtaWeb : { backgroundColor: theme.accent, borderColor: 'transparent' },
          { opacity: circleBusy ? 0.65 : pressed ? 0.9 : 1 },
        ]}
      >
        {circleBusy ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <>
            <UserPlus size={18} color="#fff" strokeWidth={2.2} />
            <Text style={styles.primaryCtaText}>{isMember ? 'Circled' : 'Circle'}</Text>
          </>
        )}
      </Pressable>
      <Pressable
        onPress={() => void onSayHi()}
        disabled={sayHiBusy || !onOpenCircle}
        accessibilityRole="button"
        accessibilityLabel={`Say hi in ${title}`}
        style={({ pressed }) => [
          styles.primaryCta,
          styles.primaryCtaHalf,
          {
            backgroundColor: cinematicUi.sayHiBg,
            borderColor: cinematicUi.sayHiBorder,
            opacity: sayHiBusy ? 0.65 : pressed ? 0.9 : !onOpenCircle ? 0.45 : 1,
          },
        ]}
      >
        {sayHiBusy ? (
          <ActivityIndicator size="small" color={cinematicUi.sayHiSpinner} />
        ) : (
          <>
            <MessageCircle size={18} color={cinematicUi.sayHiText} strokeWidth={2.2} />
            <Text style={[styles.primaryCtaText, { color: cinematicUi.sayHiText }]}>Say hi</Text>
          </>
        )}
      </Pressable>
    </View>
  );

  const tabButton = (id: Tab, label: string) => {
    const active = tab === id;
    return (
      <Pressable
        key={id}
        onPress={() => setTab(id)}
        style={({ pressed }) => [styles.tabItem, pressed && { opacity: 0.86 }]}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
      >
        <Text
          style={[
            styles.tabLabel,
            { color: cinematicUi.tabLabel },
            active && { color: cinematicUi.tabLabelActive, fontWeight: '700' },
          ]}
        >
          {label}
        </Text>
        {active ? (
          <View style={[styles.tabUnderline, { backgroundColor: cinematicUi.tabUnderline }]} />
        ) : (
          <View style={styles.tabUnderlineSpacer} />
        )}
      </Pressable>
    );
  };

  if (loading && !seeded) {
    return (
      <View style={[styles.center, { backgroundColor: cinematicUi.pageBg }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  if (err && !seeded) {
    return (
      <View style={[styles.centerPad, { backgroundColor: cinematicUi.pageBg }]}>
        <Text style={[styles.errText, { color: theme.errorText }]}>{err}</Text>
        <Pressable onPress={() => void load()} style={[styles.retry, { backgroundColor: theme.accent }]}>
          <Text style={[styles.retryText, { color: theme.accentFg }]}>Retry</Text>
        </Pressable>
        <Pressable onPress={onClose} style={({ pressed }) => [pressed && { opacity: 0.8 }]}>
          <Text style={{ color: theme.textMuted, fontWeight: '600' }}>Close</Text>
        </Pressable>
      </View>
    );
  }

  const initials = (title || 'C')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <View
      style={[styles.root, { backgroundColor: cinematicUi.pageBg }]}
      {...(Platform.OS === 'web' && mobileWebCompositorSafe()
        ? ({ dataSet: { mobileSafeShell: 'true' } } as object)
        : {})}
    >
      <StatusBar style={dark ? 'light' : 'dark'} />
      <ScrollView
        style={[{ flex: 1 }, mobileWebScrollContain()]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={feedScrollRemoveClippedSubviews()}
        keyboardShouldPersistTaps="handled"
      >
        {refreshing ? (
          <View style={styles.refreshRow}>
            <ActivityIndicator size="small" color={theme.textMuted} />
            <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600' }}>Updating…</Text>
          </View>
        ) : null}
        {err && seeded ? (
          <Text style={[styles.inlineErr, { color: theme.errorText }]}>{err}</Text>
        ) : null}

        <View style={styles.hero}>
          <View style={[styles.cover, { height: coverHeight, width: windowWidth }]}>
            {coverUri ? (
              <CircleHeroImage uri={coverUri} style={styles.coverImg} />
            ) : (
              <View style={[styles.coverImg, { backgroundColor: cinematicUi.coverPlaceholder }]} />
            )}
            <View style={styles.coverScrim} pointerEvents="none">
              <Svg width="100%" height="100%" style={StyleSheet.absoluteFillObject} preserveAspectRatio="none">
                <Defs>
                  <SvgLinearGradient id={coverGradId} x1="0" y1="0" x2="0" y2="1">
                    {cinematicUi.scrimStops.map(([color, opacity], i) => (
                      <Stop
                        key={`${color}-${i}`}
                        offset={i / (cinematicUi.scrimStops.length - 1)}
                        stopColor={color}
                        stopOpacity={opacity}
                      />
                    ))}
                  </SvgLinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${coverGradId})`} />
              </Svg>
            </View>
            <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 8) }]}>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Back"
                style={({ pressed }) => [
                  styles.topBtn,
                  { backgroundColor: cinematicUi.topBtnBg, borderColor: cinematicUi.topBtnBorder },
                  pressed && { opacity: 0.86 },
                ]}
              >
                <ArrowLeft size={20} color={cinematicUi.topIcon} strokeWidth={2.4} />
              </Pressable>
              <View style={[styles.grabber, { backgroundColor: cinematicUi.grabber }]} />
              <View style={styles.topBtnSpacer} />
            </View>
          </View>

          <BlurChrome
            intensity={dark ? 72 : 48}
            tint={cinematicUi.blurTint}
            style={[
              styles.glass,
              { backgroundColor: cinematicUi.glassBg, borderColor: cinematicUi.glassBorder },
            ]}
          >
            <View style={styles.identityRow}>
              <View style={styles.identityMain}>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { color: cinematicUi.name }]} numberOfLines={2}>
                    {title}
                  </Text>
                  {isCircleVerified({ isVerified, certificate }) ? (
                    <CircleVerifiedBadge size={20} color={theme.accent} />
                  ) : null}
                </View>
                {handle ? (
                  <Pressable
                    onPress={() => void copySlug()}
                    style={({ pressed }) => [styles.handleRow, pressed && { opacity: 0.82 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Copy circle ID"
                  >
                    <Text style={[styles.handle, { color: cinematicUi.handle }]} numberOfLines={1}>
                      {handle}
                    </Text>
                    {slugCopied ? (
                      <Check size={14} color={cinematicUi.copyDone} strokeWidth={2.5} />
                    ) : (
                      <Copy size={14} color={cinematicUi.copyIdle} strokeWidth={2} />
                    )}
                  </Pressable>
                ) : null}
                <View style={styles.memberRow}>
                  <Users size={16} color={cinematicUi.followLabel} strokeWidth={2.2} />
                  <Text style={[styles.memberText, { color: cinematicUi.followLabel }]}>
                    {formatMemberCount(memberCount)} members
                  </Text>
                </View>
              </View>
              <View style={[styles.avatarRing, { borderColor: theme.accent }]}>
                {avatarUri ? (
                  <CircleHeroImage uri={avatarUri} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: theme.accentSoft }]}>
                    <Text style={[styles.avatarLetter, { color: theme.accent }]}>{initials || 'C'}</Text>
                  </View>
                )}
              </View>
            </View>
            {renderActionRow()}
          </BlurChrome>

          {rulesText?.trim() ? (
            <View style={styles.aboutBlurb}>
              <Text style={[styles.aboutTitle, { color: cinematicUi.aboutTitle }]}>About</Text>
              <Text style={[styles.aboutBody, { color: cinematicUi.aboutBody }]}>{rulesText.trim()}</Text>
            </View>
          ) : null}

          <View style={[styles.tabBar, { borderBottomColor: cinematicUi.tabBarBorder }]}>
            {tabButton('about', 'Info')}
            {tabButton('drops', 'Drops')}
            {tabButton('certificate', t('explore.circles.tabs.certificate'))}
            {tabButton('comments', 'Reviews')}
          </View>
        </View>

        <View style={styles.panelPad}>
          {tab === 'about' ? (
            <>
              <CircleInfoDossier
                dossier={{
                  owner,
                  admins,
                  foundedAt,
                  ageRestriction,
                  securityLevel,
                  growth,
                  memberCount,
                }}
              />
              {rulesText?.trim() ? (
                <View style={[panelStyles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
                  <Text style={[panelStyles.sectionKicker, { color: theme.textSecondary }]}>About</Text>
                  <Text style={{ color: theme.text, fontSize: 14, lineHeight: 20, fontWeight: '500' }}>
                    {rulesText.trim()}
                  </Text>
                </View>
              ) : null}
              <View style={[panelStyles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
                <Text style={[panelStyles.sectionKicker, { color: theme.textSecondary }]}>Invite</Text>
                <Text style={[panelStyles.link, { color: theme.text }]} selectable>
                  {inviteLink}
                </Text>
                <Pressable
                  onPress={() => void onCopyInvite()}
                  style={({ pressed }) => [
                    panelStyles.copyRow,
                    { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
                    pressed && { opacity: 0.88 },
                  ]}
                >
                  <Copy size={18} color={theme.icon} strokeWidth={2.2} />
                  <Text style={{ color: theme.text, fontWeight: '700' }}>Copy link</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {tab === 'drops' && circleId ? (
            <CircleDropsPanel
              circleId={circleId}
              circleSlug={slug || circleSlug}
              circleTitle={title}
              isMember={isMember}
              viewerIsAdmin={viewerIsAdmin}
              onOpenChat={onOpenCircle ? () => onOpenCircle(slug || circleSlug) : undefined}
            />
          ) : null}

          {tab === 'certificate' ? (
            <CircleCertificatePanel
              circleTitle={title}
              certificate={certificate}
              ageRestriction={ageRestriction}
              securityLevel={securityLevel}
            />
          ) : null}

          {tab === 'comments' ? <CircleReviewsSection circleSlug={circleSlug} variant="cinematic" /> : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingBottom: 40 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  centerPad: { flex: 1, padding: 24, justifyContent: 'center', alignItems: 'center', gap: 16 },
  errText: { textAlign: 'center', fontWeight: '600', fontSize: 15 },
  retry: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  retryText: { fontWeight: '800', fontSize: 15 },
  refreshRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 8 },
  inlineErr: { textAlign: 'center', fontSize: 13, fontWeight: '600', paddingHorizontal: 16, paddingTop: 8 },
  hero: { width: '100%', marginBottom: 8 },
  cover: { overflow: 'hidden', alignSelf: 'center' },
  coverImg: {
    width: '100%',
    height: '100%',
    ...Platform.select({ web: { objectFit: 'cover' } as object, default: {} }),
  },
  coverScrim: { ...StyleSheet.absoluteFillObject, zIndex: 1 },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  topBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  topBtnSpacer: { width: 40 },
  grabber: { width: 40, height: 5, borderRadius: 3 },
  glass: {
    marginTop: -88,
    zIndex: 2,
    marginHorizontal: 12,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 12,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
    ...Platform.select({ web: webBackdropBlurCss(22) as object, default: {} }),
  },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identityMain: { flex: 1, minWidth: 0, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
  name: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4, flexShrink: 1 },
  handleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  handle: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  memberText: { fontSize: 13, fontWeight: '600' },
  avatarRing: {
    flexShrink: 0,
    borderWidth: 2.5,
    borderRadius: AVATAR_SIZE / 2 + 4,
    padding: 2,
  },
  avatar: { width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontSize: 24, fontWeight: '800' },
  actionRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8, width: '100%' },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  primaryCtaHalf: { flex: 1, minWidth: 0 },
  primaryCtaText: { fontSize: 14, fontWeight: '700', color: '#fff', letterSpacing: 0.12 },
  aboutBlurb: { marginHorizontal: 16, marginTop: 10, gap: 4 },
  aboutTitle: { fontSize: 13, fontWeight: '800', letterSpacing: 0.3 },
  aboutBody: { fontSize: 14, fontWeight: '500', lineHeight: 20 },
  tabBar: {
    flexDirection: 'row',
    marginTop: 14,
    marginHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  tabLabel: { fontSize: 13, fontWeight: '600' },
  tabUnderline: { marginTop: 8, height: 2, width: '72%', borderRadius: 1 },
  tabUnderlineSpacer: { marginTop: 8, height: 2 },
  panelPad: { paddingHorizontal: 16, paddingTop: 12 },
});

const panelStyles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 12,
    gap: 8,
  },
  sectionKicker: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  link: { fontSize: 13, fontWeight: '600', lineHeight: 19 },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  banner: { width: '100%', height: 120, borderRadius: 10, marginTop: 6 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  submitBtn: {
    borderRadius: 10,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
});
