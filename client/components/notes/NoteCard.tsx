import { Bookmark, Heart, MessageCircle, MoreHorizontal, Pin } from 'lucide-react-native';
import React, { useState } from 'react';
import { Dimensions, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  NOTE_REACTIONS,
  toggleNoteReactionApi,
  toggleNoteSaveApi,
  type CircleNote,
} from '../../lib/notesApi';
import { SETTINGS_CARD_RADIUS } from '../../lib/shellLayout';
import { radius, shadow, spacing } from '../../src/shared/theme/tokens';
import NoteMediaViewer from './NoteMediaViewer';
import NoteMoodPill from './NoteMoodPill';
import { formatNoteTime, notesPalette } from './notesTheme';

const SCREEN_W = Dimensions.get('window').width;

type Props = {
  note: CircleNote;
  sessionUserId: string;
  darkMode?: boolean;
  isOwner?: boolean;
  index?: number;
  onComments?: (note: CircleNote) => void;
  onDelete?: (note: CircleNote) => void;
  onPin?: (note: CircleNote) => void;
  onUpdated?: (note: CircleNote) => void;
};

export default function NoteCard({
  note,
  sessionUserId,
  darkMode = false,
  isOwner = false,
  index = 0,
  onComments,
  onDelete,
  onPin,
  onUpdated,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const c = notesPalette(theme, darkMode);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [local, setLocal] = useState(note);

  const media = local.media.length ? local.media : local.imageUrls.map((url) => ({ type: 'image' as const, url }));
  const moodLabel = local.mood?.activity || local.mood?.label;

  const toggleReaction = async (emoji: string) => {
    try {
      const out = await toggleNoteReactionApi(sessionUserId, local.id, emoji);
      const next = {
        ...local,
        viewerReacted: out.reacted,
        reactionCount: Math.max(0, local.reactionCount + (out.reacted ? 1 : -1)),
      };
      setLocal(next);
      onUpdated?.(next);
    } catch {
      /* ignore */
    }
  };

  const toggleSave = async () => {
    try {
      const out = await toggleNoteSaveApi(sessionUserId, local.id);
      const next = { ...local, viewerSaved: out.saved };
      setLocal(next);
      onUpdated?.(next);
    } catch {
      /* ignore */
    }
  };

  return (
    <Animated.View
      entering={FadeInDown.delay(index * 40)
        .duration(400)
        .springify()
        .damping(20)}
      style={[styles.card, { backgroundColor: c.card, borderColor: c.border }, shadow.sm]}
    >
      <View style={styles.topRow}>
        <View style={styles.author}>
          {local.authorAvatarUrl ? (
            <Image source={{ uri: local.authorAvatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: c.accentSoft }]}>
              <Text style={{ color: c.accent, fontWeight: '800' }}>{local.authorName.charAt(0)}</Text>
            </View>
          )}
          <View>
            <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
              {local.authorName}
            </Text>
            <Text style={[styles.time, { color: c.muted }]}>{formatNoteTime(local.createdAt)}</Text>
          </View>
        </View>
        <View style={styles.topActions}>
          {local.isPinned && <Pin size={14} color={c.accent} />}
          {isOwner && onPin && (
            <Pressable onPress={() => onPin(local)} hitSlop={8}>
              <MoreHorizontal size={18} color={c.muted} />
            </Pressable>
          )}
        </View>
      </View>

      {moodLabel ? (
        <NoteMoodPill
          activity={local.mood?.activity}
          label={local.mood?.label}
          emoji={local.mood?.emoji}
          darkMode={darkMode}
        />
      ) : null}

      {local.body.trim() ? (
        <Text style={[styles.body, { color: c.text }]}>{local.body.trim()}</Text>
      ) : null}

      {media.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.mediaRow}>
          {media.map((m, idx) => (
            <Pressable
              key={`${m.url}-${idx}`}
              onPress={() => {
                setViewerIndex(idx);
                setViewerOpen(true);
              }}
            >
              <Image
                source={{ uri: m.thumbUrl || m.url }}
                style={[
                  styles.mediaThumb,
                  { width: media.length === 1 ? SCREEN_W - 72 : 200 },
                ]}
                resizeMode="cover"
              />
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View style={styles.actions}>
        <Pressable
          onPress={() => toggleReaction(local.viewerReacted ? '❤️' : '❤️')}
          style={styles.actionBtn}
        >
          <Heart
            size={18}
            color={local.viewerReacted ? '#ef4444' : c.muted}
            fill={local.viewerReacted ? '#ef4444' : 'transparent'}
          />
          {local.reactionCount > 0 && (
            <Text style={[styles.actionCount, { color: c.muted }]}>{local.reactionCount}</Text>
          )}
        </Pressable>
        {local.commentsEnabled && (
          <Pressable onPress={() => onComments?.(local)} style={styles.actionBtn}>
            <MessageCircle size={18} color={c.muted} />
            {local.commentCount > 0 && (
              <Text style={[styles.actionCount, { color: c.muted }]}>{local.commentCount}</Text>
            )}
          </Pressable>
        )}
        <Pressable onPress={() => void toggleSave()} style={styles.actionBtn}>
          <Bookmark
            size={18}
            color={local.viewerSaved ? c.accent : c.muted}
            fill={local.viewerSaved ? c.accent : 'transparent'}
          />
        </Pressable>
        <View style={styles.reactionStrip}>
          {NOTE_REACTIONS.slice(0, 4).map((e) => (
            <Pressable key={e} onPress={() => void toggleReaction(e)} style={styles.emojiBtn}>
              <Text style={styles.emoji}>{e}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <NoteMediaViewer
        visible={viewerOpen}
        media={media.filter((m) => m.type === 'image' || m.type === 'video')}
        initialIndex={viewerIndex}
        onClose={() => setViewerOpen(false)}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: SETTINGS_CARD_RADIUS,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  author: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '800' },
  time: { fontSize: 11, marginTop: 2 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  body: { fontSize: 15, lineHeight: 22, marginBottom: spacing.sm },
  mediaRow: { marginBottom: spacing.sm },
  mediaThumb: { height: 200, borderRadius: radius.lg, marginRight: spacing.sm, backgroundColor: '#e2e8f0' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionCount: { fontSize: 12, fontWeight: '600' },
  reactionStrip: { flexDirection: 'row', marginLeft: 'auto', gap: 2 },
  emojiBtn: { padding: 4 },
  emoji: { fontSize: 16 },
});
