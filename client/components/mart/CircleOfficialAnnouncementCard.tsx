import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MoreVertical } from 'lucide-react-native';

import { ChannelVerifiedBadge } from '../circle/ChannelVerifiedBadge';
import { ImageBubble } from '../chat/ImageBubble';
import { VideoBubble } from '../chat/VideoBubble';
import type { ChatListMessage } from '@/lib/circleMessagesApi';
import { formatBubbleTime } from '@/lib/chatBubbleTheme';
import { CIRCLE_OFFICIAL_DISPLAY } from '@/lib/officialPublisher';
import {
  fetchOfficialAnnouncementFeedbackApi,
  saveOfficialAnnouncementFeedbackApi,
} from '@/lib/circleSpacesApi';
import {
  AgentMessageCommentsBar,
  AgentPostInlineMeta,
} from '../chat/AgentMessageCommentsBar';
import { CircleOfficialAvatarDisk } from './CircleOfficialAvatarDisk';
import type { ThreadCommenter } from '@/lib/messageThread';

type Props = {
  message: ChatListMessage;
  darkMode: boolean;
  userId: string | null;
  canModerate?: boolean;
  commentCount: number;
  commenters: ThreadCommenter[];
  onOpenComments: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  maxWidth: number;
};

export function CircleOfficialAnnouncementCard({
  message,
  darkMode,
  userId,
  canModerate = false,
  commentCount,
  commenters,
  onOpenComments,
  onEdit,
  onDelete,
  maxWidth,
}: Props) {
  const shellBg = darkMode ? '#111111' : '#ffffff';
  const shellBorder = darkMode ? '#2a2a2a' : '#e5e7eb';
  const titleColor = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const bodyColor = darkMode ? '#e2e8f0' : '#1e293b';
  const mediaBg = darkMode ? '#0a0a0a' : '#f8fafc';
  const time = formatBubbleTime(new Date(message.sentAt));
  const mediaMaxW = Math.min(maxWidth, 520);

  const [rating, setRating] = useState<'useful' | 'useless' | null>(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const canEditText = message.kind === 'text' && Boolean((message.text || '').trim());

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setLoaded(true);
      return;
    }
    void (async () => {
      try {
        const row = await fetchOfficialAnnouncementFeedbackApi(userId, message.id);
        if (cancelled) return;
        setRating(row.rating);
        setFeedbackText(row.feedbackText || '');
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, message.id]);

  const persistFeedback = useCallback(
    async (nextRating: 'useful' | 'useless', text?: string) => {
      if (!userId || saving) return;
      setSaving(true);
      try {
        const out = await saveOfficialAnnouncementFeedbackApi(userId, {
          messageId: message.id,
          rating: nextRating,
          feedbackText: text ?? feedbackText,
        });
        setRating(out.rating);
        if (out.feedbackText != null) setFeedbackText(out.feedbackText);
      } catch {
        // ignore
      } finally {
        setSaving(false);
      }
    },
    [userId, message.id, feedbackText, saving]
  );

  const onPickRating = useCallback(
    (next: 'useful' | 'useless') => {
      setRating(next);
      void persistFeedback(next);
    },
    [persistFeedback]
  );

  const hasMedia =
    message.kind === 'image' ||
    message.kind === 'image_pending' ||
    message.kind === 'video' ||
    message.kind === 'video_pending';
  const caption = (message.text || '').trim();

  const mediaBlock = (() => {
    if (message.kind === 'image' || message.kind === 'image_pending') {
      return (
        <ImageBubble
          uri={message.mediaUrl || message.localPreviewUri || ''}
          width={message.width}
          height={message.height}
          maxWidth={mediaMaxW}
          maxHeight={360}
          outgoing={false}
        />
      );
    }
    if (message.kind === 'video' || message.kind === 'video_pending') {
      return (
        <VideoBubble
          messageId={message.id}
          uri={message.mediaUrl || message.localPreviewUri || ''}
          width={message.width}
          height={message.height}
          maxWidth={mediaMaxW}
          maxHeight={360}
          outgoing={false}
        />
      );
    }
    return null;
  })();

  const textBody =
    !hasMedia && caption ? (
      <Text style={[styles.bodyText, { color: bodyColor }]} selectable>
        {caption}
      </Text>
    ) : hasMedia && caption ? (
      <Text style={[styles.captionText, { color: bodyColor }]} selectable>
        {caption}
      </Text>
    ) : null;

  return (
    <View style={[styles.card, { backgroundColor: shellBg, borderColor: shellBorder, maxWidth }]}>
      <View style={styles.headerRow}>
        <CircleOfficialAvatarDisk size={36} darkMode={darkMode} />
        <View style={styles.headerMeta}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: titleColor }]} numberOfLines={1}>
              {CIRCLE_OFFICIAL_DISPLAY}
            </Text>
            <ChannelVerifiedBadge size={16} variant="company" />
          </View>
          <Text style={[styles.poweredBy, { color: muted }]}>Powered by ACO Network</Text>
        </View>
        {canModerate ? (
          <Pressable
            onPress={() => setMenuOpen((v) => !v)}
            style={styles.moreBtn}
            accessibilityRole="button"
            accessibilityLabel="Post options"
            hitSlop={8}
          >
            <MoreVertical size={20} color={muted} strokeWidth={2.2} />
          </Pressable>
        ) : null}
      </View>

      {canModerate && menuOpen ? (
        <View style={[styles.adminMenu, { borderColor: shellBorder, backgroundColor: darkMode ? '#0a0a0a' : '#f8fafc' }]}>
          {canEditText && onEdit ? (
            <Pressable
              onPress={() => {
                setMenuOpen(false);
                onEdit();
              }}
              style={({ pressed }) => [styles.adminMenuItem, pressed && { opacity: 0.7 }]}
            >
              <Text style={[styles.adminMenuText, { color: titleColor }]}>Edit</Text>
            </Pressable>
          ) : null}
          {onDelete ? (
            <Pressable
              onPress={() => {
                setMenuOpen(false);
                onDelete();
              }}
              style={({ pressed }) => [styles.adminMenuItem, pressed && { opacity: 0.7 }]}
            >
              <Text style={[styles.adminMenuText, styles.adminMenuDanger]}>Delete</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {hasMedia ? (
        <View style={[styles.mediaHolder, { backgroundColor: mediaBg }]}>{mediaBlock}</View>
      ) : null}

      {textBody ? <View style={styles.textSection}>{textBody}</View> : null}

      <View style={styles.metaRow}>
        <AgentPostInlineMeta viewCount={0} time={time} darkMode={darkMode} />
      </View>

      <AgentMessageCommentsBar
        count={commentCount}
        commenters={commenters}
        tone="eddie"
        darkMode={darkMode}
        bubbleBackgroundColor={shellBg}
        bubbleCornerRadius={14}
        onPress={onOpenComments}
      />

      <View style={[styles.feedbackSection, { borderTopColor: shellBorder }]}>
        <Text style={[styles.feedbackLabel, { color: muted }]}>Was this helpful?</Text>
        <View style={styles.ratingRow}>
          <Pressable
            onPress={() => onPickRating('useful')}
            disabled={!userId || saving}
            style={[
              styles.ratingBtn,
              {
                backgroundColor: rating === 'useful' ? (darkMode ? '#14532d' : '#dcfce7') : darkMode ? '#1a1a1a' : '#f1f5f9',
                borderColor: rating === 'useful' ? (darkMode ? '#22c55e' : '#16a34a') : shellBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.ratingBtnText,
                { color: rating === 'useful' ? (darkMode ? '#86efac' : '#15803d') : titleColor },
              ]}
            >
              Useful
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onPickRating('useless')}
            disabled={!userId || saving}
            style={[
              styles.ratingBtn,
              {
                backgroundColor: rating === 'useless' ? (darkMode ? '#450a0a' : '#fee2e2') : darkMode ? '#1a1a1a' : '#f1f5f9',
                borderColor: rating === 'useless' ? (darkMode ? '#ef4444' : '#dc2626') : shellBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.ratingBtnText,
                { color: rating === 'useless' ? (darkMode ? '#fca5a5' : '#b91c1c') : titleColor },
              ]}
            >
              Useless
            </Text>
          </Pressable>
          {saving ? <ActivityIndicator size="small" color={muted} style={{ marginLeft: 8 }} /> : null}
        </View>

        {rating === 'useless' ? (
          <View style={styles.feedbackInputWrap}>
            <TextInput
              value={feedbackText}
              onChangeText={setFeedbackText}
              placeholder="Tell us what we need to improve"
              placeholderTextColor={muted}
              multiline
              maxLength={2000}
              editable={Boolean(userId) && !saving}
              onBlur={() => {
                if (rating === 'useless' && feedbackText.trim()) {
                  void persistFeedback('useless', feedbackText);
                }
              }}
              style={[
                styles.feedbackInput,
                {
                  color: bodyColor,
                  borderColor: shellBorder,
                  backgroundColor: darkMode ? '#0a0a0a' : '#f8fafc',
                },
              ]}
            />
          </View>
        ) : null}
        {!loaded && userId ? (
          <ActivityIndicator size="small" color={muted} style={{ marginTop: 8 }} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignSelf: 'stretch',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  moreBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminMenu: {
    marginHorizontal: 14,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  adminMenuItem: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  adminMenuText: {
    fontSize: 14,
    fontWeight: '800',
  },
  adminMenuDanger: {
    color: '#dc2626',
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '900',
    flexShrink: 1,
  },
  poweredBy: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  mediaHolder: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
  },
  textSection: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  bodyText: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
  },
  captionText: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '500',
  },
  metaRow: {
    paddingHorizontal: 14,
    paddingBottom: 4,
  },
  feedbackSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 10,
  },
  feedbackLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ratingBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  feedbackInputWrap: {
    marginTop: 2,
  },
  feedbackInput: {
    minHeight: 72,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
});
