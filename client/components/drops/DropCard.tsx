import { Audio, ResizeMode, Video } from 'expo-av';
import {
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Repeat2,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { DropPost } from '../../lib/dropsApi';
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
};

function timeAgoLong(ts: number) {
  const diff = Math.max(1, Date.now() - ts);
  const d = Math.floor(diff / 86_400_000);
  if (d >= 1) return `${d} day${d === 1 ? '' : 's'} ago`;
  const h = Math.floor(diff / 3_600_000);
  if (h >= 1) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const m = Math.floor(diff / 60_000);
  return `${Math.max(1, m)} min ago`;
}

function fmtCount(n: number) {
  return n.toLocaleString('en-US');
}

function initials(name: string) {
  return (name || 'C').trim().slice(0, 1).toUpperCase();
}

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
}: Props) {
  const { theme } = useShellTheme();
  const videoRef = useRef<Video | null>(null);
  const [muted, setMuted] = useState(true);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [anchor, setAnchor] = useState({ x: 20, y: 20 });
  const [followBusy, setFollowBusy] = useState(false);
  const [following, setFollowing] = useState(item.authorFollowedByMe);

  useEffect(() => {
    setFollowing(item.authorFollowedByMe);
  }, [item.authorFollowedByMe, item.id]);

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

  const overlayTitle = useMemo(() => {
    const t = item.text.trim();
    if (t && t !== 'Video drop') {
      return t.length > 96 ? `${t.slice(0, 96)}…` : t;
    }
    return item.circleTitle || 'Drop';
  }, [item.text, item.circleTitle]);

  const captionFull = item.originalText || item.text;
  const captionShortLen = 140;
  const captionNeedsMore = captionFull.length > captionShortLen;
  const captionShown =
    captionExpanded || !captionNeedsMore ? captionFull : `${captionFull.slice(0, captionShortLen)}…`;

  const maxMediaH = Math.min(Dimensions.get('window').height * 0.52, 520);

  const onShare = useCallback(async () => {
    const url = item.videoUrl || item.imageUrl || '';
    try {
      await Share.share({
        message: `${item.authorName}\n${item.text}${url ? `\n${url}` : ''}`,
        url: url || undefined,
      });
    } catch {
      /* user dismissed */
    }
  }, [item]);

  const isSelf = viewerUserId && viewerUserId === item.authorUserId;

  const toggleFollow = async () => {
    if (!item.authorUserId || isSelf || followBusy) return;
    setFollowBusy(true);
    try {
      const next = await onFollowRequest(item.authorUserId);
      setFollowing(next);
      onFollowChange(item.authorUserId, next);
    } finally {
      setFollowBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.titleBar}>
        <Text style={styles.titleBarText} numberOfLines={3}>
          {overlayTitle}
        </Text>
        <Pressable
          style={styles.menuHit}
          onPress={(e) => {
            setAnchor({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
            setMenuOpen(true);
          }}
        >
          <MoreHorizontal size={22} color="#f8fafc" />
        </Pressable>
      </View>

      <View style={[styles.mediaBox, { maxHeight: maxMediaH }]}>
        {item.videoUrl ? (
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
              style={styles.muteFab}
              onPress={() => setMuted((m) => !m)}
              accessibilityLabel={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? (
                <VolumeX size={20} color="#f8fafc" strokeWidth={2.2} />
              ) : (
                <Volume2 size={20} color="#f8fafc" strokeWidth={2.2} />
              )}
            </Pressable>
          </>
        ) : item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={[styles.video, { maxHeight: maxMediaH }]} />
        ) : (
          <View style={[styles.placeholder, { maxHeight: maxMediaH }]}>
            <Text style={styles.placeholderText}>Circle drop</Text>
            <Text style={styles.placeholderSub}>Add an R2 video URL when you create a drop</Text>
          </View>
        )}
      </View>

      <View style={styles.engageRow}>
        <Pressable style={styles.engageItem} onPress={() => onLike(item.id)}>
          <Heart
            size={22}
            color={item.likedByMe ? '#f43f5e' : '#f8fafc'}
            fill={item.likedByMe ? '#f43f5e' : 'none'}
          />
          <Text style={styles.engageNum}>{fmtCount(item.likeCount)}</Text>
        </Pressable>
        <Pressable style={styles.engageItem} onPress={() => setCommentsOpen(true)}>
          <MessageCircle size={22} color="#f8fafc" />
          <Text style={styles.engageNum}>{fmtCount(item.replyCount)}</Text>
        </Pressable>
        <Pressable style={styles.engageItem} onPress={() => onRedrop(item.id)}>
          <Repeat2 size={22} color="#f8fafc" />
          <Text style={styles.engageNum}>{fmtCount(item.redropCount)}</Text>
        </Pressable>
        <Pressable style={styles.engageItem} onPress={() => void onShare()}>
          <Send size={21} color="#f8fafc" />
        </Pressable>
        <View style={styles.engageSpacer} />
        <Pressable style={styles.engageItem} onPress={() => onSave(item.id)}>
          <Bookmark size={22} color={item.savedByMe ? theme.accent : '#f8fafc'} />
        </Pressable>
      </View>

      <View style={styles.metaBlock}>
        <Text style={styles.authorLine}>
          <Text style={styles.authorName}>{item.authorName}</Text>
          <Text style={styles.captionInline}> {captionShown}</Text>
          {captionNeedsMore && !captionExpanded ? (
            <Text style={styles.more} onPress={() => setCaptionExpanded(true)}>
              {' '}
              more
            </Text>
          ) : null}
        </Text>
        <Text style={styles.timeLong}>{timeAgoLong(item.createdAt)}</Text>
      </View>

      {!isSelf ? (
        <View style={styles.bottomBar}>
          {item.authorAvatarUrl ? (
            <Image source={{ uri: item.authorAvatarUrl }} style={styles.bottomAvatar} />
          ) : (
            <View style={styles.bottomAvatarPh}>
              <Text style={styles.bottomAvatarLetter}>{initials(item.authorName)}</Text>
            </View>
          )}
          <Text style={styles.bottomName} numberOfLines={1}>
            {item.authorName.replace(/\s+/g, '_').toLowerCase()}
          </Text>
          <Pressable
            style={[styles.followBtn, following && styles.followBtnOn]}
            disabled={followBusy}
            onPress={() => void toggleFollow()}
          >
            <Text style={[styles.followBtnText, following && styles.followBtnTextOn]}>
              {following ? 'Following' : 'Follow'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <MessageActionsMenu
        visible={menuOpen}
        anchorX={anchor.x}
        anchorY={anchor.y}
        items={[
          { key: 'translate', label: 'Translate…', onPress: () => onTranslate(item.id, item.text) },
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
        ]}
        onClose={() => setMenuOpen(false)}
      />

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
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#000000',
    marginBottom: 18,
  },
  titleBar: {
    backgroundColor: '#000000',
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  titleBarText: {
    flex: 1,
    color: '#f8fafc',
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 23,
  },
  menuHit: { padding: 4, marginTop: -2 },
  mediaBox: {
    width: '100%',
    backgroundColor: '#0a0a0a',
    position: 'relative',
  },
  video: {
    width: '100%',
    minHeight: 280,
    aspectRatio: 9 / 16,
    backgroundColor: '#0a0a0a',
  },
  muteFab: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholder: {
    width: '100%',
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#0a0a0a',
  },
  placeholderText: { color: '#e2e8f0', fontWeight: '800', fontSize: 16 },
  placeholderSub: { color: '#64748b', fontSize: 13, marginTop: 8, textAlign: 'center' },
  engageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    gap: 4,
  },
  engageItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  engageNum: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '600',
    minWidth: 8,
  },
  engageSpacer: { flex: 1 },
  metaBlock: {
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  authorLine: { flexWrap: 'wrap' },
  authorName: {
    color: '#f8fafc',
    fontWeight: '700',
    fontSize: 15,
  },
  captionInline: {
    color: '#e2e8f0',
    fontWeight: '400',
    fontSize: 15,
    lineHeight: 21,
  },
  more: {
    color: '#94a3b8',
    fontWeight: '600',
    fontSize: 15,
  },
  timeLong: {
    marginTop: 8,
    color: '#64748b',
    fontSize: 13,
    fontWeight: '500',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.25)',
    gap: 10,
  },
  bottomAvatar: { width: 40, height: 40, borderRadius: 20 },
  bottomAvatarPh: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomAvatarLetter: { color: '#e2e8f0', fontWeight: '800' },
  bottomName: {
    flex: 1,
    color: '#f8fafc',
    fontWeight: '700',
    fontSize: 15,
  },
  followBtn: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#f8fafc',
  },
  followBtnOn: {
    backgroundColor: 'transparent',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(248, 250, 252, 0.45)',
  },
  followBtnText: { color: '#020617', fontWeight: '800', fontSize: 13 },
  followBtnTextOn: { color: '#f8fafc' },
});
