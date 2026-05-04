import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowRight,
  ChevronLeft,
  Copy,
  Hash,
  MessageCircle,
  Sparkles,
  Users,
  UserPlus,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { fetchCircleContext, joinCircleApi } from '../lib/circleSpacesApi';
import { resolveCircleAvatarUrl } from '../lib/circleAvatarUrl';
import { circleInviteLink } from '../lib/circleShareLink';
import { chatPathForRoute, circleHubPath } from '../lib/chatRoute';
import { ensureSession } from '../lib/circleSession';

export type Props = {
  circleSlug: string;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  onBack: () => void;
  /** Navigate into the `/slug` messenger view. */
  onOpenChat: (slug: string) => void;
};

function formatSubs(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace(/\.0M$/, 'M');
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`.replace(/\.0K$/, 'K');
  return String(Math.round(n));
}

export default function CircleLandingScreen({
  circleSlug,
  onBack,
  onOpenChat,
}: Props) {
  const { theme, mode } = useShellTheme();
  const dark = mode === 'dark';
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [title, setTitle] = useState('Circle');
  const [slug, setSlug] = useState(circleSlug.trim());
  const [memberCount, setMemberCount] = useState(0);
  const [iconUrl, setIconUrl] = useState<string | null>(null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [rulesText, setRulesText] = useState<string | null>(null);
  const [canonicalCircleId, setCanonicalCircleId] = useState<string | null>(null);

  const chatPath = chatPathForRoute({ mode: 'circle', targetId: slug || circleSlug });
  const browsePath = circleHubPath(slug || circleSlug);
  const absoluteBrowse =
    Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${browsePath}`
      : browsePath;

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const s = await ensureSession();
      const ctx = await fetchCircleContext(s.userId, circleSlug);
      setTitle(ctx.title || 'Circle');
      setCanonicalCircleId(ctx.circleId ? String(ctx.circleId) : null);
      setMemberCount(ctx.memberCount);
      setSlug(ctx.slug || circleSlug.trim());
      setIsMember(Boolean(ctx.isMember));
      setRulesText(ctx.rulesText != null ? String(ctx.rulesText) : null);
      setBannerUrl(ctx.bannerUrl ?? null);
      setIconUrl(
        resolveCircleAvatarUrl({
          iconUrl: ctx.iconUrl,
          bannerUrl: ctx.bannerUrl,
          title: ctx.title,
          slug: ctx.slug,
          rulesText: ctx.rulesText,
        })
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [circleSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  const onCopyBrowse = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(absoluteBrowse);
      if (Platform.OS !== 'web') Alert.alert('Copied', 'Dedicated page link copied.');
    } catch {
      Alert.alert('Copy failed');
    }
  }, [absoluteBrowse]);

  const onJoin = useCallback(async () => {
    setJoining(true);
    try {
      const s = await ensureSession();
      const id = canonicalCircleId || slug || circleSlug;
      await joinCircleApi(s.userId, id);
      await load();
      onOpenChat(slug || circleSlug);
    } catch (e) {
      Alert.alert('Could not join', e instanceof Error ? e.message : String(e));
    } finally {
      setJoining(false);
    }
  }, [canonicalCircleId, circleSlug, load, onOpenChat, slug]);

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
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollInner}>
        <View style={[styles.heroWrap, { backgroundColor: theme.surface }]}>
          {bannerUrl ? (
            <>
              <Image source={{ uri: bannerUrl }} style={styles.heroImage} contentFit="cover" />
              <View style={[styles.heroScrim, dark ? styles.heroScrimDark : styles.heroScrimLight]} />
            </>
          ) : (
            <View style={[styles.heroFallback, { backgroundColor: theme.segmentTrack }]}>
              <Sparkles size={56} color={theme.textMuted} strokeWidth={1.8} />
            </View>
          )}
          <View style={[styles.heroTopBar]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={onBack}
              style={({ pressed }) => [
                styles.backFab,
                { backgroundColor: dark ? 'rgba(2,6,23,0.55)' : 'rgba(255,255,255,0.9)' },
                pressed && { opacity: 0.82 },
              ]}
              hitSlop={10}
            >
              <ChevronLeft size={26} color={dark ? '#e2e8f0' : '#0f172a'} strokeWidth={2} />
            </Pressable>
            <Text style={[styles.heroKicker, { color: bannerUrl ? 'rgba(248,250,252,0.92)' : theme.textMuted }]}>
              Dedicated space
            </Text>
          </View>
        </View>

        <View style={[styles.sheet, { marginTop: -28, backgroundColor: theme.bg }]}>
          <View style={[styles.cardTop, { borderColor: theme.borderSubtle }]}>
            <View style={styles.avatarPulse}>
              {iconUrl ? (
                <Image source={{ uri: iconUrl }} style={styles.avatarLarge} contentFit="cover" />
              ) : (
                <View style={[styles.avatarLargeFallback, { backgroundColor: theme.segmentTrack }]}>
                  <Text style={[styles.avatarLargeText, { color: theme.text }]}>{initials || '●'}</Text>
                </View>
              )}
            </View>

            <Text style={[styles.h1, { color: theme.text }]} numberOfLines={3}>
              {title}
            </Text>
            <View style={[styles.slugRow]}>
              <Hash size={15} color={theme.textMuted} strokeWidth={2.2} />
              <Text style={[styles.slugText, { color: theme.textSecondary }]} numberOfLines={1}>
                {slug}
              </Text>
            </View>
            <View style={[styles.statPills]}>
              <View style={[styles.pill, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
                <Users size={16} color={theme.textMuted} strokeWidth={2} />
                <Text style={[styles.pillTxt, { color: theme.text }]}>{formatSubs(memberCount)} subscribers</Text>
              </View>
              <View style={[styles.pill, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
                <MessageCircle size={16} color={theme.textMuted} strokeWidth={2} />
                <Text style={[styles.pillTxtMuted, { color: theme.textSecondary }]} selectable>
                  {chatPath}
                </Text>
              </View>
            </View>
          </View>

          {loading ? (
            <View style={styles.centerPad}>
              <ActivityIndicator color={theme.textMuted} />
            </View>
          ) : err ? (
            <View style={styles.centerPad}>
              <Text style={[styles.err, { color: theme.errorText }]}>{err}</Text>
              <Pressable style={[styles.primaryBtn, { backgroundColor: theme.accent }]} onPress={() => void load()}>
                <Text style={[styles.primaryBtnTxt, { color: theme.accentFg }]}>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <SectionLabel theme={theme}>About & guidelines</SectionLabel>
              <View style={[styles.proseCard, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
                <Text style={[styles.prose, { color: theme.textMuted }]}>
                  {rulesText?.trim()
                    ? rulesText.trim()
                    : 'This Circle lives on Circle. Join to read pinned rules and moderator notes—the live conversation uses the messenger view.'}
                </Text>
              </View>

              <SectionLabel theme={theme}>Messaging</SectionLabel>
              <Text style={[styles.lede, { color: theme.textSecondary }]}>
                Chats stream in{' '}
                <Text style={{ fontWeight: '700', color: theme.text }}>real time</Text>. This hub is stable for invites and
                sharing; keep daily chat in{' '}
                <Text selectable style={[styles.mono, { color: theme.text }]}>
                  {chatPath}
                </Text>
                .
              </Text>

              <PrimaryCta theme={theme} disabled={joining}>
                {joining ? (
                  <View style={styles.primaryInner}>
                    <ActivityIndicator color={theme.accentFg} />
                  </View>
                ) : !isMember ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Join circle and open chat"
                    onPress={() => void onJoin()}
                    style={({ pressed }) => [styles.primaryInner, pressed && { opacity: 0.92 }]}
                  >
                    <UserPlus size={20} color={theme.accentFg} strokeWidth={2.2} />
                    <Text style={[styles.primaryLabel, { color: theme.accentFg }]}>Join & open messenger</Text>
                    <ArrowRight size={18} color={theme.accentFg} strokeWidth={2.4} />
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open messenger"
                    onPress={() => onOpenChat(slug || circleSlug)}
                    style={({ pressed }) => [styles.primaryInner, pressed && { opacity: 0.92 }]}
                  >
                    <MessageCircle size={20} color={theme.accentFg} strokeWidth={2.2} />
                    <Text style={[styles.primaryLabel, { color: theme.accentFg }]}>Open messenger</Text>
                    <ArrowRight size={18} color={theme.accentFg} strokeWidth={2.4} />
                  </Pressable>
                )}
              </PrimaryCta>

              <SectionLabel theme={theme}>Share dedicated page</SectionLabel>
              <View style={[styles.shareCard, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
                <Text selectable style={[styles.shareUrlText, { color: theme.text }]} numberOfLines={4}>
                  {absoluteBrowse}
                </Text>
                <Text style={[styles.shareHint, { color: theme.textMuted }]}>
                  Canonical hub URL for this Circle—bookmark or post it where your audience gathers.
                </Text>
                <Pressable
                  onPress={() => void onCopyBrowse()}
                  style={({ pressed }) => [
                    styles.copyStripe,
                    { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
                    pressed && { opacity: 0.88 },
                  ]}
                >
                  <Copy size={18} color={theme.icon} strokeWidth={2} />
                  <Text style={[styles.copyStripeTxt, { color: theme.text }]}>Copy hub link</Text>
                </Pressable>
              </View>

              <SectionLabel theme={theme}>Also share chat deep link</SectionLabel>
              <View style={[styles.secondaryCard, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
                <Text selectable style={[styles.monoSmall, { color: theme.textSecondary }]}>
                  {circleInviteLink(slug || circleSlug)}
                </Text>
                <Text style={[styles.shareHint2, { color: theme.textMuted }]}>
                  Opens the messenger directly—the same slug you see in the sidebar.
                </Text>
              </View>

              <View style={[styles.qrCard, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
                <QRCode
                  value={circleInviteLink(slug || circleSlug)}
                  size={Math.min(200, Platform.OS === 'web' ? 188 : 200)}
                  color={dark ? '#f8fafc' : '#0f172a'}
                  backgroundColor={theme.surface}
                />
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionLabel({ children, theme }: { children: string; theme: ShellTheme }) {
  return (
    <Text style={[styles.sectionLbl, { color: theme.textSecondary }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

function PrimaryCta({
  theme,
  children,
  disabled,
}: {
  theme: ShellTheme;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.primaryWrap, { backgroundColor: theme.accent }, disabled ? { opacity: 0.7 } : null]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollInner: { paddingBottom: 48 },
  heroWrap: { height: Platform.OS === 'web' ? 220 : 200, width: '100%', overflow: 'hidden' },
  heroImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  heroScrimLight: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  heroScrimDark: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.62)',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  heroFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  heroTopBar: {
    position: 'absolute',
    left: 8,
    right: 8,
    top: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 3,
    pointerEvents: 'box-none',
  },
  backFab: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? { boxShadow: '0 12px 32px rgba(2, 6, 23, 0.18)' } : {}),
  },
  heroKicker: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginRight: 8,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 4,
    minHeight: 400,
  },
  cardTop: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingTop: 48,
    paddingBottom: 20,
    marginBottom: 12,
    alignItems: 'center',
  },
  avatarPulse: {
    marginBottom: 10,
    borderRadius: 22,
    padding: 3,
    backgroundColor: 'rgba(148,163,184,0.25)',
    marginTop: -56,
    alignSelf: 'center',
  },
  avatarLarge: { width: 96, height: 96, borderRadius: 19 },
  avatarLargeFallback: {
    width: 96,
    height: 96,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLargeText: { fontSize: 38, fontWeight: '900' },
  h1: { fontSize: 28, fontWeight: '900', letterSpacing: -0.6, textAlign: 'center', lineHeight: 32 },
  slugRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, maxWidth: '100%', paddingHorizontal: 8 },
  slugText: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  statPills: { marginTop: 16, gap: 8, width: '100%' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillTxt: { fontSize: 14, fontWeight: '700' },
  pillTxtMuted: {
    flex: 1,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    ...(Platform.OS === 'web'
      ? { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' }
      : {}),
  } as Record<string, unknown>,
  mono: {
    ...(Platform.OS === 'web'
      ? { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontWeight: '600', fontSize: 13 }
      : {}),
    fontWeight: '600',
  },
  monoSmall: {
    fontSize: 12,
    ...(Platform.OS === 'web'
      ? { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: 18 }
      : {}),
    lineHeight: 18,
  },
  sectionLbl: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.05,
    textTransform: 'uppercase',
    marginTop: 20,
    marginBottom: 8,
    marginHorizontal: 2,
  },
  proseCard: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  prose: {
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  lede: { fontSize: 14, fontWeight: '500', lineHeight: 21, marginHorizontal: 2 },
  primaryWrap: { borderRadius: 16, marginTop: 18, overflow: 'hidden', minHeight: 54 },
  primaryInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 17 },
  primaryLabel: { fontSize: 16, fontWeight: '900', letterSpacing: -0.2 },
  shareCard: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  shareUrlText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
    ...(Platform.OS === 'web' ? { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' } : {}),
  },
  shareHint: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  shareHint2: { marginTop: 8, fontSize: 12, lineHeight: 17 },
  copyStripe: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  copyStripeTxt: { fontWeight: '800', fontSize: 14 },
  secondaryCard: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  qrCard: { marginTop: 12, alignItems: 'center', paddingVertical: 18, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  centerPad: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 16,
    gap: 14,
  },
  err: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  primaryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 11,
    marginTop: 6,
  },
  primaryBtnTxt: {
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
});
