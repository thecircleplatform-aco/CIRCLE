import { Audio, ResizeMode, Video } from '../../lib/expoAv';
import {
  Bookmark,
  Heart,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Share2,
  Shield,
  UserRoundPlus,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { Image as ExpoImage } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Dimensions,
  FlatList,
  Image,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { isMobileWeb } from '../../lib/webVisualSafe';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { uiImpactLight } from '../../lib/haptics';
import type { DropPost } from '../../lib/dropsApi';
import { reportDropApi, voteDropPollApi } from '../../lib/dropsApi';
import { MessageActionsMenu } from '../MessageActionsMenu';
import DropCommentsSheet from './DropCommentsSheet';
import { parseInlineRichText } from '../../src/shared/composer/richText';
import { MediaViewer } from '../mediaViewer/MediaViewer';
import type { WebGalleryItem } from '../mediaViewer/types';
import { registerExpoVideo, unregisterExpoVideo } from '../../lib/safeExpoAudio';

type Props = {
  item: DropPost;
  viewerUserId: string | null;
  viewerDisplayName: string;
  viewerAvatarUrl: string | null;
  isMediaActive: boolean;
  onLike: (postId: string) => void;
  onSave: (postId: string) => void;
  onEdit: (postId: string, currentText: string) => void;
  onDelete: (postId: string) => void;
  onJoinCircle: (postId: string, circleId: string) => void;
  onTranslate: (postId: string, text: string) => void;
  onFollowChange: (authorUserId: string, following: boolean) => void;
  onFollowRequest: (authorUserId: string) => Promise<boolean>;
  onCommentPosted: (postId: string) => void;
  /** When set, the reply affordance opens full-screen replies instead of the bottom sheet. */
  onOpenReplies?: (post: DropPost) => void;
  onOpenCreator?: (authorUserId: string) => void;
  /** Profile text feed: no gap between cards — hairline divider only. */
  feedSpacing?: 'default' | 'flush';
  /** Main Drops tab uses Instagram-style media-first layout. */
  feedVariant?: 'instagram' | 'classic';
  /** Owner previewing their posts as a visitor would see them (no edit/delete, no self follow pill). */
  publicProfilePreview?: boolean;
  /** Profile library → open full feed preview focused on this post. */
  onOpenFeedPreview?: () => void;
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

/** expo-image in vertical feed scroll tears on mobile web; native keeps expo-image. */
function DropFeedImage({ uri, style }: { uri: string; style: StyleProp<ImageStyle> }) {
  if (isMobileWeb()) {
    return <Image source={{ uri }} style={style} resizeMode="cover" />;
  }
  return <ExpoImage source={{ uri }} style={style} contentFit="cover" />;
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
  onEdit,
  onDelete,
  onJoinCircle,
  onTranslate,
  onFollowChange,
  onFollowRequest,
  onCommentPosted,
  onOpenReplies,
  onOpenCreator,
  feedSpacing = 'default',
  feedVariant = 'classic',
  publicProfilePreview = false,
  onOpenFeedPreview,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const isDark = theme.mode === 'dark';
  const feedPreviewLabel =
    t('profile.previewDropsFeedMenu') !== 'profile.previewDropsFeedMenu'
      ? t('profile.previewDropsFeedMenu')
      : 'View in feed preview';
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
  const [mediaViewerOpen, setMediaViewerOpen] = useState(false);
  const [mediaViewerIndex, setMediaViewerIndex] = useState(0);
  const pollThanksTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const screenW = Dimensions.get('window').width;
  /** Feed is full-bleed; each slide is one viewport width for paging. */
  const carouselSlideW = Math.max(260, screenW);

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

  useEffect(() => {
    if (!item.videoUrl || Platform.OS === 'web') return;
    const video = videoRef.current;
    if (!video) return;
    registerExpoVideo(video);
    return () => {
      unregisterExpoVideo(video);
    };
  }, [item.videoUrl]);

  const slides = useMemo(() => carouselUrls(item), [item]);
  const isCarousel = item.postType === 'carousel' && slides.length > 1;
  const imageGallery = useMemo<WebGalleryItem[]>(() => {
    if (slides.length > 0) {
      return slides.map((uri, idx) => ({
        messageId: `${item.id}:${idx}`,
        imageUrl: uri,
        thumbnailUrl: uri,
      }));
    }
    if (item.imageUrl) {
      return [{ messageId: `${item.id}:0`, imageUrl: item.imageUrl, thumbnailUrl: item.imageUrl }];
    }
    return [];
  }, [slides, item.id, item.imageUrl]);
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
  const hasRenderableMedia =
    Boolean(item.videoUrl) ||
    isCarousel ||
    Boolean(item.imageUrl || slides[0]) ||
    (item.postType === 'link' && Boolean(linkHref)) ||
    (item.postType === 'poll' && pollOptions.length >= 2);

  const captionFull = (item.originalText || item.text || '').trim();
  const advancedTitle = String((item.payload as { title?: string } | undefined)?.title || '').trim();
  const captionShortLen = 160;
  const captionNeedsMore = captionFull.length > captionShortLen;
  const captionShown =
    captionExpanded || !captionNeedsMore ? captionFull : `${captionFull.slice(0, captionShortLen)}…`;
  const captionTokens = useMemo(() => parseInlineRichText(captionShown), [captionShown]);

  const isIg = feedVariant === 'instagram';
  const feedMediaAspect = isIg ? 4 / 5 : 9 / 16;
  const likesLabel =
    item.likeCount === 1
      ? t('drops.feed.likesOne').replace('{{count}}', fmtCount(item.likeCount))
      : t('drops.feed.likes').replace('{{count}}', fmtCount(item.likeCount));
  const viewCommentsLabel = t('drops.feed.viewComments').replace('{{count}}', fmtCount(item.replyCount));

  const maxMediaH = Math.min(Dimensions.get('window').height * 0.62, 640);
  const dropPermalink = useMemo(() => {
    const postPath = `/drops?post=${encodeURIComponent(item.id)}`;
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}${postPath}`;
    }
    return `https://home.thecircleplatform.org${postPath}`;
  }, [item.id]);

  const onShare = useCallback(async () => {
    const mediaUrl = item.videoUrl || item.imageUrl || linkHref || '';
    const text = (item.originalText || item.text || '').trim();
    const payload = `${item.authorName}\n${text}${dropPermalink ? `\n${dropPermalink}` : ''}${
      mediaUrl ? `\n${mediaUrl}` : ''
    }`;
    const fallbackPrompt = () => {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.prompt === 'function') {
        window.prompt('Copy and share this drop:', payload);
      } else {
        Alert.alert('Share', payload);
      }
    };
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
        if (typeof navigator.share === 'function') {
          try {
            await navigator.share({
              title: `${item.authorName} on Circle`,
              text,
              url: dropPermalink || mediaUrl || undefined,
            });
            return;
          } catch {
            // user cancel or unsupported payload shape, continue to clipboard fallback
          }
        }
        if (navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(payload);
            Alert.alert('Share', 'Post link copied to clipboard.');
            return;
          } catch {
            // clipboard can fail on insecure origins; fall through to prompt fallback
          }
        }
        fallbackPrompt();
        return;
      }
      await Share.share({ message: payload, url: dropPermalink || mediaUrl || undefined });
    } catch (e) {
      fallbackPrompt();
      if (!(e instanceof Error)) return;
    }
  }, [item.authorName, item.originalText, item.text, item.videoUrl, item.imageUrl, linkHref, dropPermalink]);

  const isSelf =
    Boolean(viewerUserId && viewerUserId === item.authorUserId) && !publicProfilePreview;
  const adminBadgeLabel =
    item.payload?.adminShared === true
      ? String(item.payload?.adminBadge || 'Admin').trim() || 'Admin'
      : null;
  const creatorStatsParts = [
    item.authorTotalViews > 0 ? `${fmtCount(item.authorTotalViews)} total views` : null,
    item.authorTotalLikes > 0 ? `${fmtCount(item.authorTotalLikes)} total likes` : null,
    item.authorCirclesGained > 0 ? `${fmtCount(item.authorCirclesGained)} total circled` : null,
    item.authorWeeklyGrowth > 0 ? `+${fmtCount(item.authorWeeklyGrowth)} new this week` : null,
  ].filter(Boolean);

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
            style={[styles.video, { maxHeight: maxMediaH, aspectRatio: feedMediaAspect }]}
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
              <Pressable
                onPress={() => {
                  const idx = slides.findIndex((s) => s === uri);
                  setMediaViewerIndex(idx >= 0 ? idx : 0);
                  setMediaViewerOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Open image viewer"
              >
                <DropFeedImage
                  uri={uri}
                  style={[styles.carouselSlide, { width: carouselSlideW, maxHeight: maxMediaH, aspectRatio: feedMediaAspect }]}
                />
              </Pressable>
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
      return (
        <Pressable
          onPress={() => {
            setMediaViewerIndex(0);
            setMediaViewerOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Open image viewer"
        >
          <DropFeedImage uri={uri} style={[styles.video, { maxHeight: maxMediaH, aspectRatio: feedMediaAspect }]} />
        </Pressable>
      );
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

  const headerRow = (
    <View style={[styles.topRow, isIg && styles.topRowIg]}>
      <Pressable
        onPress={() => item.authorUserId && onOpenCreator?.(item.authorUserId)}
        style={styles.authorTap}
        accessibilityRole="button"
        accessibilityLabel={`Open ${item.authorName} profile`}
      >
        {item.authorAvatarUrl ? (
          <DropFeedImage uri={item.authorAvatarUrl} style={[styles.avatar, isIg && styles.avatarIg]} />
        ) : (
          <View style={[styles.avatarPh, isIg && styles.avatarIg, { backgroundColor: theme.dropCardAvatarBg }]}>
            <Text style={[styles.avatarLetter, { color: theme.dropCardAvatarText }]}>{initials(item.authorName)}</Text>
          </View>
        )}
      </Pressable>
      <Pressable
        style={styles.topMeta}
        onPress={() => item.authorUserId && onOpenCreator?.(item.authorUserId)}
        accessibilityRole="button"
        accessibilityLabel={`Open ${item.authorName} profile`}
      >
        {isIg ? (
          <View style={styles.nameRow}>
            <Text style={[styles.authorTitle, { color: theme.dropCardName }]} numberOfLines={1}>
              {item.authorName}
            </Text>
            {adminBadgeLabel ? (
              <View style={[styles.adminBadge, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
                <Shield size={10} color={theme.accent} strokeWidth={2.4} />
                <Text style={[styles.adminBadgeText, { color: theme.accent }]} numberOfLines={1}>
                  {adminBadgeLabel}
                </Text>
              </View>
            ) : null}
          </View>
        ) : (
          <>
            <View style={styles.nameRow}>
              <Text style={[styles.authorTitle, { color: theme.dropCardName }]} numberOfLines={1}>
                {item.authorName}
              </Text>
              {adminBadgeLabel ? (
                <View style={[styles.adminBadge, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
                  <Shield size={10} color={theme.accent} strokeWidth={2.4} />
                  <Text style={[styles.adminBadgeText, { color: theme.accent }]} numberOfLines={1}>
                    {adminBadgeLabel}
                  </Text>
                </View>
              ) : null}
              <Text style={[styles.metaDot, { color: theme.dropCardSub }]}> · </Text>
              <Text style={[styles.timeShort, { color: theme.dropCardSub }]}>{timeAgoShort(item.createdAt)}</Text>
            </View>
            <Text style={[styles.circleLine, { color: theme.dropCardSub }]} numberOfLines={1}>
              {item.circleTitle}
              {item.viewCount > 0 ? ` · ${fmtCount(item.viewCount)} views` : ''}
            </Text>
            {creatorStatsParts.length ? (
              <Text style={[styles.creatorLine, { color: theme.accent }]} numberOfLines={1}>
                Creator stats · {creatorStatsParts.join(' · ')}
              </Text>
            ) : null}
          </>
        )}
      </Pressable>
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
  );

  const limitedBanner = item.reachState === 'limited' ? (
    <Text style={[styles.limitedBanner, isIg && styles.limitedBannerIg, { color: theme.textMuted, backgroundColor: theme.accentSoft }]}>
      Reach on this drop is limited while it is reviewed.
    </Text>
  ) : null;

  const mediaBlock = hasRenderableMedia ? (
    <View
      style={[
        styles.mediaBox,
        { maxHeight: maxMediaH, backgroundColor: isDark ? '#0a0a0a' : theme.surface2 },
      ]}
    >
      {renderMedia()}
    </View>
  ) : null;

  const classicCaptionBlock = captionFull ? (
    <View style={styles.captionBlock}>
      {advancedTitle ? (
        <Text style={[styles.advancedTitle, { color: theme.dropCardName }]} numberOfLines={2}>
          {advancedTitle}
        </Text>
      ) : null}
      <Text style={[styles.caption, { color: theme.dropCardBody }]}>
        {captionTokens.map((tok, idx) => (
          <Text
            key={`${tok.text}-${idx}`}
            style={[
              tok.bold ? styles.captionBold : null,
              tok.italic ? styles.captionItalic : null,
              tok.strike ? styles.captionStrike : null,
              tok.mono ? styles.captionMono : null,
              tok.link ? [styles.captionLink, { color: theme.accent }] : null,
            ]}
          >
            {tok.text}
          </Text>
        ))}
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
  ) : null;

  const igCaptionBlock = captionFull ? (
    <View style={styles.igCaptionBlock}>
      <Text style={[styles.caption, { color: theme.dropCardBody }]}>
        <Text style={[styles.igCaptionUser, { color: theme.dropCardName }]}>{item.authorName} </Text>
        {captionTokens.map((tok, idx) => (
          <Text
            key={`ig-${tok.text}-${idx}`}
            style={[
              tok.bold ? styles.captionBold : null,
              tok.italic ? styles.captionItalic : null,
              tok.strike ? styles.captionStrike : null,
              tok.mono ? styles.captionMono : null,
              tok.link ? [styles.captionLink, { color: theme.accent }] : null,
            ]}
          >
            {tok.text}
          </Text>
        ))}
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
            <Text style={[styles.more, { color: theme.textMuted }]}> more</Text>
          </Pressable>
        ) : null}
      </Text>
    </View>
  ) : null;

  const classicEngageRow = (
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
        accessibilityLabel="Share drop"
        onPress={() => {
          uiImpactLight();
          void onShare();
        }}
        hitSlop={6}
      >
        <Share2 size={21} color={theme.dropCardActionIcon} />
      </Pressable>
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
  );

  const igEngageRow = (
    <View style={styles.igEngageRow}>
      <Pressable
        style={styles.igEngageIcon}
        accessibilityRole="button"
        accessibilityLabel={item.likedByMe ? 'Unlike' : 'Like'}
        onPress={() => {
          uiImpactLight();
          onLike(item.id);
        }}
        hitSlop={8}
      >
        <Heart
          size={24}
          color={item.likedByMe ? '#f43f5e' : theme.dropCardActionIcon}
          fill={item.likedByMe ? '#f43f5e' : 'none'}
        />
      </Pressable>
      <Pressable
        style={styles.igEngageIcon}
        accessibilityRole="button"
        accessibilityLabel="Open replies"
        onPress={() => {
          uiImpactLight();
          if (onOpenReplies) onOpenReplies(item);
          else setCommentsOpen(true);
        }}
        hitSlop={8}
      >
        <MessageCircle size={24} color={theme.dropCardActionIcon} />
      </Pressable>
      <Pressable
        style={styles.igEngageIcon}
        accessibilityRole="button"
        accessibilityLabel="Share drop"
        onPress={() => {
          uiImpactLight();
          void onShare();
        }}
        hitSlop={8}
      >
        <Share2 size={23} color={theme.dropCardActionIcon} />
      </Pressable>
      <View style={{ flex: 1 }} />
      <Pressable
        style={styles.igEngageIcon}
        accessibilityRole="button"
        accessibilityLabel={item.savedByMe ? 'Remove from saved' : 'Save drop'}
        onPress={() => {
          uiImpactLight();
          onSave(item.id);
        }}
        hitSlop={8}
      >
        <Bookmark size={24} color={item.savedByMe ? theme.accent : theme.dropCardActionIcon} />
      </Pressable>
    </View>
  );

  return (
    <View
      style={[
        styles.card,
        feedSpacing === 'flush' && styles.cardFlush,
        isIg && styles.cardIg,
        { backgroundColor: theme.dropCardBg, borderColor: theme.dropCardBorder },
      ]}
    >
      {isIg ? (
        <>
          {headerRow}
          {limitedBanner}
          {mediaBlock}
          {igEngageRow}
          {item.likeCount > 0 ? (
            <Text style={[styles.igLikesLine, { color: theme.dropCardName }]}>{likesLabel}</Text>
          ) : null}
          {igCaptionBlock}
          {item.replyCount > 0 ? (
            <Pressable
              onPress={() => {
                uiImpactLight();
                if (onOpenReplies) onOpenReplies(item);
                else setCommentsOpen(true);
              }}
              style={styles.igCommentsLink}
              accessibilityRole="button"
            >
              <Text style={[styles.igCommentsText, { color: theme.textMuted }]}>{viewCommentsLabel}</Text>
            </Pressable>
          ) : null}
          <Text style={[styles.igTimeLine, { color: theme.textMuted }]}>{timeAgoShort(item.createdAt)}</Text>
        </>
      ) : (
        <>
          {headerRow}
          {limitedBanner}
          {classicCaptionBlock}
          {mediaBlock}
          {classicEngageRow}
        </>
      )}

      <MessageActionsMenu
        visible={menuOpen}
        anchorX={anchor.x}
        anchorY={anchor.y}
        items={[
          { key: 'translate', label: 'Translate…', onPress: () => onTranslate(item.id, item.text) },
          { key: 'share', label: 'Share', onPress: () => void onShare() },
          { key: 'save', label: item.savedByMe ? 'Unsave' : 'Save', onPress: () => onSave(item.id) },
          ...(isSelf
            ? [
                ...(onOpenFeedPreview
                  ? [{ key: 'feedPreview', label: feedPreviewLabel, onPress: () => onOpenFeedPreview() }]
                  : []),
                { key: 'edit', label: 'Edit post', onPress: () => onEdit(item.id, item.originalText || item.text) },
                { key: 'delete', label: 'Delete post', destructive: true, onPress: () => onDelete(item.id) },
              ]
            : []),
          ...(item.circleId
            ? [
                {
                  key: 'join',
                  label: 'Circle',
                  onPress: () => onJoinCircle(item.id, item.circleId!),
                },
              ]
            : []),
          ...(isSelf ? [] : [{ key: 'report', label: 'Report…', destructive: true, onPress: () => openReportReasons() }]),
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
      {imageGallery.length ? (
        <MediaViewer
          visible={mediaViewerOpen}
          imageUrl={imageGallery[Math.min(mediaViewerIndex, imageGallery.length - 1)]?.imageUrl || imageGallery[0].imageUrl}
          thumbnailUrl={imageGallery[Math.min(mediaViewerIndex, imageGallery.length - 1)]?.thumbnailUrl}
          senderName={item.authorName}
          createdAt={item.createdAt}
          messageId={imageGallery[Math.min(mediaViewerIndex, imageGallery.length - 1)]?.messageId || `${item.id}:0`}
          galleryItems={imageGallery}
          imageIndex={mediaViewerIndex + 1}
          imageTotal={imageGallery.length}
          onClose={() => setMediaViewerOpen(false)}
          onGoToMessage={() => setMediaViewerOpen(false)}
          onReply={() => {
            setMediaViewerOpen(false);
            if (onOpenReplies) onOpenReplies(item);
            else setCommentsOpen(true);
          }}
          onReact={() => {}}
          onStar={() => {}}
          onPin={() => {}}
          onForward={() => {}}
          onDownload={async (_messageId, imageUrl) => {
            try {
              await Linking.openURL(imageUrl);
            } catch {
              Alert.alert('Download', 'Could not open media URL.');
            }
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    alignSelf: 'stretch',
    marginBottom: 12,
    borderRadius: 0,
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cardFlush: {
    marginBottom: 0,
  },
  cardIg: {
    marginBottom: 0,
    paddingBottom: 10,
  },
  topRowIg: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
  },
  avatarIg: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  authorTap: { borderRadius: 999 },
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
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'nowrap', gap: 6 },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    maxWidth: 120,
  },
  adminBadgeText: { fontSize: 10, fontWeight: '800' },
  authorTitle: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  metaDot: { fontSize: 14 },
  timeShort: { fontSize: 13, fontWeight: '600' },
  circleLine: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  creatorLine: { fontSize: 11, marginTop: 2, fontWeight: '700' },
  menuHit: { padding: 4 },
  limitedBanner: {
    marginHorizontal: 14,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 7,
    fontSize: 12,
    fontWeight: '600',
  },
  limitedBannerIg: {
    marginHorizontal: 12,
  },
  captionBlock: { paddingHorizontal: 14, paddingBottom: 8 },
  caption: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  advancedTitle: { fontSize: 18, lineHeight: 23, fontWeight: '900', marginBottom: 6 },
  captionBold: { fontWeight: '800' },
  captionItalic: { fontStyle: 'italic' },
  captionStrike: { textDecorationLine: 'line-through' },
  captionMono: { fontFamily: 'monospace' },
  captionLink: { textDecorationLine: 'underline' },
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
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  linkHost: { fontSize: 15, fontWeight: '600' },
  linkTap: { fontSize: 13, fontWeight: '700' },
  pollBox: {
    marginHorizontal: 14,
    marginVertical: 12,
    padding: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  pollOption: {
    borderRadius: 7,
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
  igEngageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingTop: 4,
    paddingBottom: 2,
  },
  igEngageIcon: {
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  igLikesLine: {
    paddingHorizontal: 14,
    paddingTop: 2,
    paddingBottom: 4,
    fontSize: 14,
    fontWeight: '700',
  },
  igCaptionBlock: {
    paddingHorizontal: 14,
    paddingBottom: 4,
  },
  igCaptionUser: {
    fontWeight: '700',
    fontSize: 14,
  },
  igCommentsLink: {
    paddingHorizontal: 14,
    paddingBottom: 4,
  },
  igCommentsText: {
    fontSize: 14,
    fontWeight: '400',
  },
  igTimeLine: {
    paddingHorizontal: 14,
    paddingBottom: 2,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
});
