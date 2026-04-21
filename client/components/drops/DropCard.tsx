import { Audio, ResizeMode, Video } from '../../lib/expoAv';
import {
  Bookmark,
  Heart,
  Link2,
  MessageCircle,
  MoreHorizontal,
  UserRoundPlus,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Dimensions,
  FlatList,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { uiImpactLight } from '../../lib/haptics';
import type { DropPost } from '../../lib/dropsApi';
import { reportDropApi, voteDropPollApi } from '../../lib/dropsApi';
import { MessageActionsMenu } from '../MessageActionsMenu';
import DropCommentsSheet from './DropCommentsSheet';

type Props = {
  item: DropPost;
  viewerUserId: string | null;
  viewerDisplayName: string;
  viewerAvatarUrl: string | null;
  isMediaActive: boolean;
  onLike: (postId: string) => void;
  onSave: (postId: string) => void;
  onRedrop: (postId: string) => void;
  onJoinCircle: (postId: string, circleId: string) => void;
  onTranslate: (postId: string, text: string) => void;
  onFollowChange: (authorUserId: string, following: boolean) => void;
  onFollowRequest: (authorUserId: string) => Promise<boolean>;
  onCommentPosted: (postId: string) => void;
  /** When set, the reply affordance opens full-screen replies instead of the bottom sheet. */
  onOpenReplies?: (post: DropPost) => void;
};

function timeAgoShort(ts: number) {
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 45_000) return 'Just now';
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(diff / 3_600_000);
  if (h < 48) return `${h}h`;
  const d = Math.floor(diff / 86_400_000);
  return `${d}d`;
}

function fmtCount(n: number) {
  return n.toLocaleString('en-US');
}

function initials(name: string) {
  return (name || 'C').trim().slice(0, 1).toUpperCase();
}

function carouselUrls(item: DropPost): string[] {
  const p = item.payload || {};
  const fromPayload = Array.isArray(p.images) ? p.images.map((u) => String(u)) : [];
  if (fromPayload.length) return fromPayload;
  if (item.imageUrl) return [item.imageUrl];
  return [];
}

const REPORT_REASONS: { code: string; label: string }[] = [
  { code: 'spam', label: 'Spam' },
  { code: 'scam', label: 'Scam' },
  { code: 'harassment', label: 'Harassment' },
  { code: 'explicit', label: 'Explicit' },
  { code: 'violence', label: 'Violence' },
  { code: 'misinformation', label: 'Misinformation' },
  { code: 'copyright', label: 'Copyright' },
  { code: 'other', label: 'Other' },
];

export default function DropCard({
  item,
  viewerUserId,
  viewerDisplayName,
  viewerAvatarUrl,
  isMediaActive,
  onLike,
  onSave,
  onRedrop,
  onJoinCircle,
  onTranslate,
  onFollowChange,
  onFollowRequest,
  onCommentPosted,
  onOpenReplies,
}: Props) {
  const { theme } = useShellTheme();
  const isDark = theme.mode === 'dark';
  const videoRef = useRef<Video | null>(null);
  const [muted, setMuted] = useState(true);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [anchor, setAnchor] = useState({ x: 20, y: 20 });
  const [followBusy, setFollowBusy] = useState(false);
  const [following, setFollowing] = useState(item.authorCircledByMe ?? item.authorFollowedByMe);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [pollBusy, setPollBusy] = useState(false);
  const [pollVoteThanks, setPollVoteThanks] = useState(false);
  const pollThanksTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const screenW = Dimensions.get('window').width;
  const carouselSlideW = Math.max(260, screenW - 32);

  useEffect(() => {
    setFollowing(item.authorCircledByMe ?? item.authorFollowedByMe);
  }, [item.authorCircledByMe, item.authorFollowedByMe, item.id]);

  useEffect(() => {
    setCarouselIndex(0);
    setPollVoteThanks(false);
  }, [item.id]);

  useEffect(() => {
    return () => {
      if (pollThanksTimerRef.current) clearTimeout(pollThanksTimerRef.current);
    };
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          allowsRecordingIOS: false,
          staysActiveInBackground: false,
        });
      } catch {
        /* ignore */
      }
    })();
  }, []);

  useEffect(() => {
    if (!item.videoUrl) return;
    void videoRef.current?.setIsMutedAsync(muted);
  }, [muted, item.videoUrl]);

  const slides = useMemo(() => carouselUrls(item), [item]);
  const isCarousel = item.postType === 'carousel' && slides.length > 1;
  const pollOptions = useMemo(() => {
    if (item.postType !== 'poll') return [];
    const p = item.payload || {};
    return Array.isArray(p.options) ? p.options.map((o) => String(o)) : [];
  }, [item.postType, item.payload]);
  const linkHref = useMemo(() => {
    if (item.postType !== 'link') return '';
    const u = String((item.payload as { url?: string })?.url || '').trim();
    return u;
  }, [item.postType, item.payload]);

  const captionFull = (item.originalText || item.text || '').trim();
  const captionShortLen = 160;
  const captionNeedsMore = captionFull.length > captionShortLen;
  const captionShown =
    captionExpanded || !captionNeedsMore ? captionFull : `${captionFull.slice(0, captionShortLen)}…`;

  const maxMediaH = Math.min(Dimensions.get('window').height * 0.52, 520);

  const onShare = useCallback(async () => {
    const url = item.videoUrl || item.imageUrl || linkHref || '';
    try {
      await Share.share({
        message: `${item.authorName}\n${item.text}${url ? `\n${url}` : ''}`,
        url: url || undefined,
      });
    } catch {
      /* user dismissed */
    }
  }, [item.authorName, item.text, item.videoUrl, item.imageUrl, linkHref]);

  const isSelf = Boolean(viewerUserId && viewerUserId === item.authorUserId);

  const toggleCircle = async () => {
    if (!item.authorUserId || isSelf || followBusy) return;
    uiImpactLight();
    setFollowBusy(true);
    try {
      const next = await onFollowRequest(item.authorUserId);
      setFollowing(next);
      onFollowChange(item.authorUserId, next);
    } finally {
      setFollowBusy(false);
    }
  };

  const submitReport = async (code: string) => {
    if (!viewerUserId) {
      Alert.alert('Sign in', 'You need to be signed in to report a drop.');
      return;
    }
    try {
      await reportDropApi(viewerUserId, item.id, code);
      Alert.alert('Report sent', 'Thanks for helping keep Circle safe.');
    } catch (e) {
      Alert.alert('Report failed', e instanceof Error ? e.message : String(e));
    }
  };

  const openReportReasons = () => {
    Alert.alert(
      'Report this drop',
      'What best describes the issue?',
      [
        ...REPORT_REASONS.map((r) => ({
          text: r.label,
          onPress: () => void submitReport(r.code),
        })),
        { text: 'Cancel', style: 'cancel' },
      ],
      { cancelable: true }
    );
  };

  const onVotePoll = async (idx: number) => {
    if (!viewerUserId || pollBusy) return;
    uiImpactLight();
    setPollBusy(true);
    try {
      await voteDropPollApi(viewerUserId, item.id, `opt_${idx}`);
      if (pollThanksTimerRef.current) clearTimeout(pollThanksTimerRef.current);
      setPollVoteThanks(true);
      pollThanksTimerRef.current = setTimeout(() => setPollVoteThanks(false), 2400);
    } catch (e) {
      Alert.alert('Vote failed', e instanceof Error ? e.message : String(e));
    } finally {
      setPollBusy(false);
    }
  };

  const openLink = () => {
    const u = linkHref;
    if (!u) return;
    const href = /^https?:\/\//i.test(u) ? u : `https://${u}`;
    void Linking.openURL(href).catch(() => Alert.alert('Link', 'Could not open this link.'));
  };

  const renderMedia = () => {
    if (item.videoUrl) {
      return (
        <>
          <Video
            ref={videoRef}
            style={[styles.video, { maxHeight: maxMediaH }]}
            source={{ uri: item.videoUrl }}
            resizeMode={ResizeMode.COVER}
            isLooping
            shouldPlay={isMediaActive}
            isMuted={muted}
            useNativeControls={false}
          />
          <Pressable
            style={[styles.muteFab, { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.55)' : 'rgba(15, 23, 42, 0.42)' }]}
            onPress={() => {
              uiImpactLight();
              setMuted((m) => !m);
            }}
            accessibilityLabel={muted ? 'Unmute video' : 'Mute video'}
          >
            {muted ? (
              <VolumeX size={20} color="#f8fafc" strokeWidth={2.2} />
            ) : (
              <Volume2 size={20} color="#f8fafc" strokeWidth={2.2} />
            )}
          </Pressable>
        </>
      );
    }
    if (isCarousel) {
      return (
        <View>
          <FlatList
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            data={slides}
            keyExtractor={(uri, i) => `${uri}-${i}`}
            style={{ width: '100%' }}
            snapToInterval={carouselSlideW}
            decelerationRate="fast"
            onMomentumScrollEnd={(ev) => {
              const x = ev.nativeEvent.contentOffset.x;
              const i = Math.round(x / Math.max(1, carouselSlideW));
              setCarouselIndex(Math.max(0, Math.min(slides.length - 1, i)));
            }}
            renderItem={({ item: uri }) => (
              <Image
                source={{ uri }}
                style={[styles.carouselSlide, { width: carouselSlideW, maxHeight: maxMediaH }]}
                contentFit="cover"
              />
            )}
          />
          <View
            style={styles.carouselDots}
            accessibilityLabel={`Image ${carouselIndex + 1} of ${slides.length}`}
          >
            {slides.map((_, i) => (
              <View
                key={String(i)}
                style={[
                  styles.dot,
                  { backgroundColor: i === carouselIndex ? theme.accent : theme.dropCardSub },
                ]}
              />
            ))}
          </View>
        </View>
      );
    }
    if (item.imageUrl || slides[0]) {
      const uri = item.imageUrl || slides[0];
      return <Image source={{ uri }} style={[styles.video, { maxHeight: maxMediaH }]} contentFit="cover" />;
    }
    if (item.postType === 'link' && linkHref) {
      return (
        <Pressable
          onPress={() => {
            uiImpactLight();
            openLink();
          }}
          accessibilityRole="link"
          accessibilityLabel={`Open link ${linkHref.replace(/^https?:\/\//i, '')}`}
          style={[
            styles.linkCard,
            { backgroundColor: isDark ? '#0a0a0a' : theme.surface2, borderColor: theme.dropCardBorder },
          ]}
        >
          <Link2 size={22} color={theme.accent} />
          <Text style={[styles.linkHost, { color: theme.dropCardName }]} numberOfLines={2}>
            {linkHref.replace(/^https?:\/\//i, '')}
          </Text>
          <Text style={[styles.linkTap, { color: theme.accent }]}>Open link</Text>
        </Pressable>
      );
    }
    if (item.postType === 'poll' && pollOptions.length >= 2) {
      return (
        <View style={[styles.pollBox, { borderColor: theme.dropCardBorder, backgroundColor: isDark ? '#0a0a0a' : theme.surface2 }]}>
          {pollVoteThanks ? (
            <Text style={[styles.pollThanks, { color: theme.dropCardSub }]} accessibilityLiveRegion="polite">
              Vote saved — thanks for participating.
            </Text>
          ) : null}
          {pollOptions.map((label, idx) => (
            <Pressable
              key={`${label}-${idx}`}
              style={[styles.pollOption, { borderColor: theme.border }]}
              accessibilityRole="button"
              accessibilityLabel={`Vote: ${label}`}
              onPress={() => void onVotePoll(idx)}
              disabled={pollBusy}
            >
              <Text style={[styles.pollOptionText, { color: theme.dropCardBody }]} numberOfLines={2}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      );
    }
    return (
      <View
        style={[
          styles.placeholder,
          { maxHeight: maxMediaH, backgroundColor: isDark ? '#0a0a0a' : theme.surface2 },
        ]}
      >
        <Text style={[styles.placeholderText, { color: theme.dropCardName }]}>Text drop</Text>
        <Text style={[styles.placeholderSub, { color: theme.dropCardSub }]}>Share a thought with your Circle</Text>
      </View>
    );
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.dropCardBg, borderColor: theme.dropCardBorder },
      ]}
    >
      <View style={styles.topRow}>
        {item.authorAvatarUrl ? (
          <Image source={{ uri: item.authorAvatarUrl }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatarPh, { backgroundColor: theme.dropCardAvatarBg }]}>
            <Text style={[styles.avatarLetter, { color: theme.dropCardAvatarText }]}>{initials(item.authorName)}</Text>
          </View>
        )}
        <View style={styles.topMeta}>
          <View style={styles.nameRow}>
            <Text style={[styles.authorTitle, { color: theme.dropCardName }]} numberOfLines={1}>
              {item.authorName}
            </Text>
            <Text style={[styles.metaDot, { color: theme.dropCardSub }]}> · </Text>
            <Text style={[styles.timeShort, { color: theme.dropCardSub }]}>{timeAgoShort(item.createdAt)}</Text>
          </View>
          <Text style={[styles.circleLine, { color: theme.dropCardSub }]} numberOfLines={1}>
            {item.circleTitle}
            {item.viewCount > 0 ? ` · ${fmtCount(item.viewCount)} views` : ''}
          </Text>
        </View>
        <Pressable
          style={styles.menuHit}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Drop menu"
          onPress={(e) => {
            uiImpactLight();
            setAnchor({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
            setMenuOpen(true);
          }}
        >
          <MoreHorizontal size={22} color={theme.dropCardActionIcon} />
        </Pressable>
      </View>

      {item.reachState === 'limited' ? (
        <Text style={[styles.limitedBanner, { color: theme.textMuted, backgroundColor: theme.accentSoft }]}>
          Reach on this drop is limited while it is reviewed.
        </Text>
      ) : null}

      {captionFull ? (
        <View style={styles.captionBlock}>
          <Text style={[styles.caption, { color: theme.dropCardBody }]}>
            {captionShown}
            {captionNeedsMore && !captionExpanded ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Show full caption"
                onPress={() => {
                  uiImpactLight();
                  setCaptionExpanded(true);
                }}
                hitSlop={8}
              >
                <Text style={[styles.more, { color: theme.accent }]}> more</Text>
              </Pressable>
            ) : null}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.mediaBox,
          { maxHeight: maxMediaH, backgroundColor: isDark ? '#0a0a0a' : theme.surface2 },
        ]}
      >
        {renderMedia()}
      </View>

      <View style={styles.engageRow}>
        <Pressable
          style={styles.engageItem}
          accessibilityRole="button"
          accessibilityLabel={item.likedByMe ? 'Unlike' : 'Like'}
          accessibilityHint={`${fmtCount(item.likeCount)} likes`}
          onPress={() => {
            uiImpactLight();
            onLike(item.id);
          }}
          hitSlop={6}
        >
          <Heart
            size={22}
            color={item.likedByMe ? '#f43f5e' : theme.dropCardActionIcon}
            fill={item.likedByMe ? '#f43f5e' : 'none'}
          />
          <Text style={[styles.engageNum, { color: theme.dropCardActionText }]}>{fmtCount(item.likeCount)}</Text>
        </Pressable>
        <Pressable
          style={styles.engageItem}
          accessibilityRole="button"
          accessibilityLabel="Open replies"
          accessibilityHint={`${fmtCount(item.replyCount)} replies`}
          onPress={() => {
            uiImpactLight();
            if (onOpenReplies) onOpenReplies(item);
            else setCommentsOpen(true);
          }}
          hitSlop={6}
        >
          <MessageCircle size={22} color={theme.dropCardActionIcon} />
          <Text style={[styles.engageNum, { color: theme.dropCardActionText }]}>{fmtCount(item.replyCount)}</Text>
        </Pressable>
        {!isSelf && item.authorUserId ? (
          <Pressable
            style={[
              styles.circlePill,
              {
                borderColor: following ? theme.accent : theme.border,
                backgroundColor: following ? theme.accentSoft : theme.surface2,
              },
            ]}
            disabled={followBusy}
            accessibilityRole="button"
            accessibilityLabel={following ? 'Uncircle creator' : 'Circle creator'}
            accessibilityState={{ busy: followBusy, selected: following }}
            onPress={() => void toggleCircle()}
            hitSlop={6}
          >
            <UserRoundPlus size={18} color={following ? theme.accent : theme.dropCardActionIcon} />
            <Text style={[styles.circlePillText, { color: following ? theme.accent : theme.dropCardActionText }]}>
              {following ? 'Circled' : 'Circle'}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.engageSpacer} />
        )}
        <View style={{ flex: 1 }} />
        <Pressable
          style={styles.engageItem}
          accessibilityRole="button"
          accessibilityLabel={item.savedByMe ? 'Remove from saved' : 'Save drop'}
          onPress={() => {
            uiImpactLight();
            onSave(item.id);
          }}
          hitSlop={6}
        >
          <Bookmark size={22} color={item.savedByMe ? theme.accent : theme.dropCardActionIcon} />
        </Pressable>
      </View>

      <MessageActionsMenu
        visible={menuOpen}
        anchorX={anchor.x}
        anchorY={anchor.y}
        items={[
          { key: 'translate', label: 'Translate…', onPress: () => onTranslate(item.id, item.text) },
          { key: 'share', label: 'Share…', onPress: () => void onShare() },
          { key: 'redrop', label: 'Redrop', onPress: () => onRedrop(item.id) },
          { key: 'save', label: item.savedByMe ? 'Unsave' : 'Save', onPress: () => onSave(item.id) },
          ...(item.circleId
            ? [
                {
                  key: 'join',
                  label: 'Join circle',
                  onPress: () => onJoinCircle(item.id, item.circleId!),
                },
              ]
            : []),
          ...(isSelf
            ? []
            : [{ key: 'report', label: 'Report…', destructive: true, onPress: () => openReportReasons() }]),
        ]}
        onClose={() => setMenuOpen(false)}
      />

      {!onOpenReplies ? (
        <DropCommentsSheet
          visible={commentsOpen}
          postId={item.id}
          targetUsername={item.authorName.replace(/\s+/g, '_').toLowerCase()}
          userId={viewerUserId || ''}
          viewerAvatarUrl={viewerAvatarUrl}
          viewerDisplayName={viewerDisplayName}
          onClose={() => setCommentsOpen(false)}
          onReplied={() => onCommentPosted(item.id)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarPh: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontWeight: '800', fontSize: 16 },
  topMeta: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'nowrap' },
  authorTitle: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  metaDot: { fontSize: 14 },
  timeShort: { fontSize: 13, fontWeight: '600' },
  circleLine: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  menuHit: { padding: 4 },
  limitedBanner: {
    marginHorizontal: 14,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    fontSize: 12,
    fontWeight: '600',
  },
  captionBlock: { paddingHorizontal: 14, paddingBottom: 8 },
  caption: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  more: { fontWeight: '700', fontSize: 15 },
  mediaBox: {
    width: '100%',
    position: 'relative',
  },
  video: {
    width: '100%',
    minHeight: 280,
    aspectRatio: 9 / 16,
    backgroundColor: '#0a0a0a',
  },
  carouselSlide: {
    minHeight: 280,
    aspectRatio: 9 / 16,
    backgroundColor: '#0a0a0a',
  },
  carouselDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  dot: { width: 6, height: 6, borderRadius: 3, opacity: 0.9 },
  muteFab: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkCard: {
    minHeight: 120,
    marginHorizontal: 14,
    marginVertical: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  linkHost: { fontSize: 15, fontWeight: '600' },
  linkTap: { fontSize: 13, fontWeight: '700' },
  pollBox: {
    marginHorizontal: 14,
    marginVertical: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  pollOption: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  pollOptionText: { fontSize: 15, fontWeight: '600' },
  pollThanks: { fontSize: 13, fontWeight: '600', textAlign: 'center', marginBottom: 4 },
  placeholder: {
    width: '100%',
    minHeight: 200,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  placeholderText: { fontWeight: '800', fontSize: 16 },
  placeholderSub: { fontSize: 13, marginTop: 8, textAlign: 'center' },
  engageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
    gap: 2,
  },
  engageItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  engageNum: {
    fontSize: 13,
    fontWeight: '600',
    minWidth: 8,
  },
  engageSpacer: { width: 8 },
  circlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginLeft: 4,
  },
  circlePillText: { fontWeight: '800', fontSize: 12 },
});
