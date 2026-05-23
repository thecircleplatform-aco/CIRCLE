import { Archive, Filter, Plus, Users } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  InteractionManager,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import NoteCard from '../notes/NoteCard';
import NoteCommentsSheet from '../notes/NoteCommentsSheet';
import { notesPalette } from '../notes/notesTheme';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  fetchNotesStatsApi,
  fetchProfileNotesApi,
  type CircleNote,
} from '../../lib/notesApi';
import NoteOptionsSheet from '../notes/NoteOptionsSheet';
import ProfileFeedEmptyState from './ProfileFeedEmptyState';
import { radius, spacing } from '../../src/shared/theme/tokens';

export type ProfileNotesTabProps = {
  sessionUserId: string;
  targetUserId: string;
  profileIsSelf: boolean;
  darkMode?: boolean;
  /** Match cinematic profile modal (dark glass panels). */
  cinematic?: boolean;
  onCreateNote?: () => void;
  onOpenFriendsFeed?: () => void;
};

function cinematicNotesPalette(isDark: boolean) {
  if (!isDark) {
    return {
      bg: 'transparent',
      card: '#ffffff',
      border: 'rgba(0, 0, 0, 0.08)',
      text: '#0f172a',
      muted: '#64748b',
      accent: '#6366f1',
      accentSoft: 'rgba(99, 102, 241, 0.12)',
    };
  }
  return {
    bg: 'transparent',
    card: 'rgba(15, 23, 42, 0.88)',
    border: 'rgba(148, 163, 184, 0.22)',
    text: '#f0f9ff',
    muted: '#94a3b8',
    accent: '#a78bfa',
    accentSoft: 'rgba(167, 139, 250, 0.22)',
  };
}

type FilterMode = 'all' | 'pinned' | 'archived';

function ProfileNotesTab({
  sessionUserId,
  targetUserId,
  profileIsSelf,
  darkMode = false,
  cinematic = false,
  onCreateNote,
  onOpenFriendsFeed,
}: ProfileNotesTabProps) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const c = cinematic ? cinematicNotesPalette(darkMode) : notesPalette(theme, darkMode);

  const [notes, setNotes] = useState<CircleNote[]>([]);
  const [stats, setStats] = useState({ total: 0, pinned: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [commentsNote, setCommentsNote] = useState<CircleNote | null>(null);
  const [optionsNote, setOptionsNote] = useState<CircleNote | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const includeArchived = filter === 'archived';
      const out = await fetchProfileNotesApi(sessionUserId, targetUserId, {
        limit: 40,
        includeArchived: profileIsSelf && includeArchived,
      });
      let list = out.notes;
      if (filter === 'pinned') list = list.filter((n) => n.isPinned);
      if (filter === 'archived') list = list.filter((n) => n.isArchived);
      setNotes(list);
      const st = await fetchNotesStatsApi(sessionUserId, targetUserId);
      setStats({ total: st.total, pinned: st.pinned });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [sessionUserId, targetUserId, filter, profileIsSelf]);

  useEffect(() => {
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [load]);

  const openNoteOptions = (note: CircleNote) => {
    if (!profileIsSelf) return;
    setOptionsNote(note);
  };

  const preview = stats.total > 0 && notes[0];

  return (
    <View style={[styles.container, cinematic && styles.containerCinematic, { backgroundColor: c.bg }]}>
      <View
        style={[
          styles.previewCard,
          cinematic && styles.previewCardCinematic,
          {
            backgroundColor: c.card,
            borderColor: c.border,
            ...(cinematic ? { borderLeftColor: c.accent } : null),
          },
        ]}
      >
        <Text style={[styles.previewTitle, { color: c.text }]}>{t('notes.profile.title')}</Text>
        <Text style={[styles.previewSub, { color: c.muted }]}>
          {t('notes.profile.count').replace('{n}', String(stats.total))}
          {stats.pinned > 0 ? ` · ${t('notes.profile.pinned').replace('{n}', String(stats.pinned))}` : ''}
        </Text>
        {preview ? (
          <Text style={[styles.previewSnippet, { color: c.text }]} numberOfLines={2}>
            {preview.body.trim() || t('notes.profile.mediaOnly')}
          </Text>
        ) : (
          <Text style={[styles.previewSnippet, { color: c.muted }]}>{t('notes.profile.emptyHint')}</Text>
        )}
      </View>

      {profileIsSelf && (
        <View style={styles.toolbar}>
          <Pressable
            onPress={onCreateNote}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: c.accent, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Plus size={18} color="#fff" />
            <Text style={styles.primaryBtnTxt}>{t('notes.create')}</Text>
          </Pressable>
          {onOpenFriendsFeed && (
            <Pressable
              onPress={onOpenFriendsFeed}
              style={({ pressed }) => [
                styles.secondaryBtn,
                { borderColor: c.border, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Users size={16} color={c.accent} />
              <Text style={[styles.secondaryBtnTxt, { color: c.accent }]}>{t('notes.feed.friends')}</Text>
            </Pressable>
          )}
        </View>
      )}

      {profileIsSelf && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
          {(['all', 'pinned', 'archived'] as FilterMode[]).map((f) => (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: filter === f ? c.accentSoft : c.card,
                  borderColor: filter === f ? c.accent : c.border,
                },
              ]}
            >
              {f === 'archived' ? <Archive size={12} color={c.accent} /> : <Filter size={12} color={c.accent} />}
              <Text style={[styles.filterTxt, { color: filter === f ? c.accent : c.muted }]}>
                {t(`notes.filter.${f}`)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {loading && notes.length === 0 ? (
        <ActivityIndicator color={c.accent} style={{ marginTop: 32 }} />
      ) : error ? (
        <Text style={[styles.empty, { color: c.muted }]}>{error}</Text>
      ) : notes.length === 0 ? (
        <ProfileFeedEmptyState
          message={profileIsSelf ? t('notes.profile.emptySelf') : t('notes.profile.emptyOther')}
        />
      ) : (
        <View style={styles.list}>
          {notes.map((note, index) => (
            <NoteCard
              key={note.id}
              note={note}
              sessionUserId={sessionUserId}
              darkMode={darkMode}
              isOwner={profileIsSelf}
              index={index}
              onComments={setCommentsNote}
              onPin={openNoteOptions}
              onUpdated={(n) => setNotes((prev) => prev.map((x) => (x.id === n.id ? n : x)))}
            />
          ))}
        </View>
      )}

      <NoteOptionsSheet
        visible={Boolean(optionsNote)}
        note={optionsNote}
        sessionUserId={sessionUserId}
        onClose={() => setOptionsNote(null)}
        onChanged={() => void load()}
      />

      <NoteCommentsSheet
        visible={Boolean(commentsNote)}
        note={commentsNote}
        sessionUserId={sessionUserId}
        darkMode={cinematic || darkMode}
        onClose={() => setCommentsNote(null)}
        onCommentCountChange={(id, count) => {
          setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, commentCount: count } : n)));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.md, paddingTop: spacing.md },
  containerCinematic: {
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  previewCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  previewCardCinematic: {
    borderRadius: 16,
    borderLeftWidth: 3,
    padding: 14,
  },
  previewTitle: { fontSize: 16, fontWeight: '800' },
  previewSub: { fontSize: 12, marginTop: 4, fontWeight: '600' },
  previewSnippet: { fontSize: 14, lineHeight: 20, marginTop: spacing.sm },
  toolbar: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: radius.lg,
  },
  primaryBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 14 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  secondaryBtnTxt: { fontSize: 13, fontWeight: '700' },
  filters: { marginBottom: spacing.md, maxHeight: 40 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    marginRight: spacing.sm,
  },
  filterTxt: { fontSize: 12, fontWeight: '700' },
  list: { paddingBottom: spacing['3xl'] },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14, paddingHorizontal: spacing.lg },
});

export default memo(ProfileNotesTab);
