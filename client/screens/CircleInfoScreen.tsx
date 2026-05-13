import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, Copy, Star, Users } from 'lucide-react-native';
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
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { useShellTheme } from '../contexts/ShellThemeContext';
import type { ShellTheme } from '../lib/shellTheme';
import {
  fetchCircleCommentsApi,
  fetchCircleContext,
  fetchCircleReviewsApi,
  submitCircleCommentApi,
  submitCircleReviewApi,
  type CircleComment,
  type CircleReview,
} from '../lib/circleSpacesApi';
import { fetchMyStorageSummaryInChat, type CircleChatStorageSummary } from '../lib/circleChatStorageApi';
import { resolveCircleAvatarUrl } from '../lib/circleAvatarUrl';
import { circleInviteLink } from '../lib/circleShareLink';
import { ensureSession } from '../lib/circleSession';

type BodyProps = {
  circleSlug: string;
  onClose: () => void;
};

export type CircleInfoPresentation = 'modal' | 'inline' | 'page';

type CircleInfoTab = 'about' | 'reviews' | 'comments' | 'media';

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
  const [rulesText, setRulesText] = useState<string | null>(null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [storage, setStorage] = useState<CircleChatStorageSummary | null>(null);
  const [storageErr, setStorageErr] = useState<string | null>(null);
  const [tab, setTab] = useState<CircleInfoTab>('about');
  const [reviews, setReviews] = useState<CircleReview[]>([]);
  const [comments, setComments] = useState<CircleComment[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [reviewsErr, setReviewsErr] = useState<string | null>(null);
  const [commentsErr, setCommentsErr] = useState<string | null>(null);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [commentBody, setCommentBody] = useState('');
  const [postingReview, setPostingReview] = useState(false);
  const [postingComment, setPostingComment] = useState(false);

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
      setRulesText(ctx.rulesText || null);
      setBannerUrl(ctx.bannerUrl || null);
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

  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    setReviewsErr(null);
    try {
      const s = await ensureSession();
      const rows = await fetchCircleReviewsApi(s.userId, circleSlug, { limit: 40 });
      setReviews(rows);
    } catch (e) {
      setReviewsErr(e instanceof Error ? e.message : String(e));
    } finally {
      setReviewsLoading(false);
    }
  }, [circleSlug]);

  const loadComments = useCallback(async () => {
    setCommentsLoading(true);
    setCommentsErr(null);
    try {
      const s = await ensureSession();
      const rows = await fetchCircleCommentsApi(s.userId, circleSlug, { limit: 80 });
      setComments(rows);
    } catch (e) {
      setCommentsErr(e instanceof Error ? e.message : String(e));
    } finally {
      setCommentsLoading(false);
    }
  }, [circleSlug]);

  useEffect(() => {
    if (tab === 'reviews') void loadReviews();
    if (tab === 'comments') void loadComments();
  }, [tab, loadReviews, loadComments]);

  const submitReview = useCallback(async () => {
    const body = reviewBody.trim();
    if (!body || postingReview) return;
    setPostingReview(true);
    try {
      const s = await ensureSession();
      await submitCircleReviewApi(s.userId, circleSlug, { rating: reviewRating, body });
      setReviewBody('');
      await loadReviews();
    } catch (e) {
      Alert.alert('Could not post review', e instanceof Error ? e.message : String(e));
    } finally {
      setPostingReview(false);
    }
  }, [circleSlug, loadReviews, postingReview, reviewBody, reviewRating]);

  const submitComment = useCallback(async () => {
    const body = commentBody.trim();
    if (!body || postingComment) return;
    setPostingComment(true);
    try {
      const s = await ensureSession();
      await submitCircleCommentApi(s.userId, circleSlug, { body });
      setCommentBody('');
      await loadComments();
    } catch (e) {
      Alert.alert('Could not post comment', e instanceof Error ? e.message : String(e));
    } finally {
      setPostingComment(false);
    }
  }, [circleSlug, commentBody, loadComments, postingComment]);

  const ratingCount = reviews.length;
  const ratingAvg =
    ratingCount > 0 ? reviews.reduce((sum, r) => sum + Math.max(1, Math.min(5, r.rating || 0)), 0) / ratingCount : 0;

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
                You are not a member yet — open the circle from Circles to join.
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

          <View style={styles.tabsRow}>
            {tabButton('about', 'About')}
            {tabButton('reviews', 'Reviews')}
            {tabButton('comments', 'Comments')}
            {tabButton('media', 'Media')}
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
                  <Image source={{ uri: bannerUrl }} style={styles.aboutBanner} contentFit="cover" />
                </>
              ) : null}
            </View>
          ) : null}

          {tab === 'reviews' ? (
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
              <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>Community reviews</Text>
              <View
                style={[
                  styles.reviewSummary,
                  { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
                ]}
              >
                <Star size={15} color={theme.accent} />
                <Text style={[styles.reviewSummaryText, { color: theme.text }]}>
                  {ratingCount ? `${ratingAvg.toFixed(1)} / 5 · ${ratingCount} review${ratingCount === 1 ? '' : 's'}` : 'No ratings yet'}
                </Text>
              </View>
              <View style={styles.composeWrap}>
                <View style={styles.ratingRow}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Pressable key={n} onPress={() => setReviewRating(n)} style={styles.ratingBtn}>
                      <Star size={16} color={n <= reviewRating ? theme.accent : theme.textMuted} />
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={reviewBody}
                  onChangeText={setReviewBody}
                  placeholder="Write your review..."
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.text },
                  ]}
                  multiline
                />
                <Pressable
                  onPress={() => void submitReview()}
                  disabled={!reviewBody.trim() || postingReview}
                  style={[
                    styles.submitBtn,
                    { backgroundColor: !reviewBody.trim() || postingReview ? theme.segmentTrack : theme.accent },
                  ]}
                >
                  <Text style={[styles.submitBtnText, { color: theme.accentFg }]}>
                    {postingReview ? 'Posting…' : 'Post review'}
                  </Text>
                </Pressable>
              </View>
              {reviewsLoading ? <ActivityIndicator color={theme.textMuted} style={{ marginVertical: 8 }} /> : null}
              {reviewsErr ? <Text style={[styles.storageHint, { color: theme.errorText }]}>{reviewsErr}</Text> : null}
              {reviews.map((r) => (
                <View key={r.id} style={[styles.reviewRow, { borderBottomColor: theme.listRowBorder }]}>
                  <Text style={[styles.reviewAuthor, { color: theme.text }]}>{r.author}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Star size={14} color={theme.accent} />
                    <Text style={{ color: theme.textMuted, fontWeight: '700' }}>{r.rating}/5</Text>
                  </View>
                  <Text style={[styles.storageHint, { color: theme.textMuted }]}>{r.body}</Text>
                </View>
              ))}
              {!reviewsLoading && !reviews.length && !reviewsErr ? (
                <Text style={[styles.storageHint, { color: theme.textMuted }]}>No reviews yet.</Text>
              ) : null}
            </View>
          ) : null}

          {tab === 'comments' ? (
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
              <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>Recent comments</Text>
              <View style={styles.composeWrap}>
                <TextInput
                  value={commentBody}
                  onChangeText={setCommentBody}
                  placeholder="Share a comment..."
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.text },
                  ]}
                  multiline
                />
                <Pressable
                  onPress={() => void submitComment()}
                  disabled={!commentBody.trim() || postingComment}
                  style={[
                    styles.submitBtn,
                    { backgroundColor: !commentBody.trim() || postingComment ? theme.segmentTrack : theme.accent },
                  ]}
                >
                  <Text style={[styles.submitBtnText, { color: theme.accentFg }]}>
                    {postingComment ? 'Posting…' : 'Post comment'}
                  </Text>
                </Pressable>
              </View>
              {commentsLoading ? <ActivityIndicator color={theme.textMuted} style={{ marginVertical: 8 }} /> : null}
              {commentsErr ? <Text style={[styles.storageHint, { color: theme.errorText }]}>{commentsErr}</Text> : null}
              {comments.map((c) => (
                <View key={c.id} style={[styles.reviewRow, { borderBottomColor: theme.listRowBorder }]}>
                  <Text style={[styles.reviewAuthor, { color: theme.text }]}>{c.author}</Text>
                  <Text style={[styles.storageHint, { color: theme.textMuted }]}>{c.body}</Text>
                </View>
              ))}
              {!commentsLoading && !comments.length && !commentsErr ? (
                <Text style={[styles.storageHint, { color: theme.textMuted }]}>No comments yet.</Text>
              ) : null}
            </View>
          ) : null}

          {tab === 'media' ? (
            <>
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
            </>
          ) : null}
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
  if (presentation === 'page') {
    return <CircleInfoBody circleSlug={circleSlug} onClose={onClose} />;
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
  reviewRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  reviewAuthor: { fontSize: 13, fontWeight: '800' },
  aboutBanner: { width: '100%', height: 120, borderRadius: 10, marginTop: 6 },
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
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingBtn: { padding: 4 },
  reviewSummary: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 36,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  reviewSummaryText: { fontSize: 13, fontWeight: '700' },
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
