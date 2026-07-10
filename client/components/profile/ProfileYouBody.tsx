import { Bookmark, Plus, Users } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  InteractionManager,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { ShellTheme } from '../../lib/shellTheme';
import { fetchUserProfileDropsApi } from '../../lib/circleSpacesApi';
import { promptDeleteDrop } from '../../lib/confirmDeleteDrop';
import {
  isDropMediaPost,
  mapDropPost,
  type DropPost,
} from '../../lib/dropsApi';
import {
  fetchProfileNotesApi,
  type CircleNote,
} from '../../lib/notesApi';
import { requestOpenDropsNewCompose } from '../../hooks/useNavigationStore';
import type { YouProfileSection } from './ProfileYouFooter';
import ProfileDropsKindTabs, { type ProfileDropsKind } from './ProfileDropsKindTabs';
import ProfileDropGridOptionsSheet from './ProfileDropGridOptionsSheet';
import ProfileDropsLibraryGrid from './ProfileDropsLibraryGrid';
import ProfileFeedEmptyState from './ProfileFeedEmptyState';
import ProfileTextDropsFeed from './ProfileTextDropsFeed';
import ProfileNotesFeed from './ProfileNotesFeed';
import ProfileNotesKindTabs, { type ProfileNotesFilter } from './ProfileNotesKindTabs';
import ProfileSecondaryHeader, { type ProfileSecondaryHeaderProps } from './ProfileSecondaryHeader';
import ProfileYouTopBar from './ProfileYouTopBar';
import UserDropsFeedPreview from './UserDropsFeedPreview';
import { PROFILE_YOU_FOOTER_HEIGHT } from './ProfileYouFooter';
import { youPageBackground, YOU_PAGE_CONTENT_INSET } from './youPageColors';
import { CircleAccountStatusSection } from '../CircleAccountStatusSection';
import NoteCommentsSheet from '../notes/NoteCommentsSheet';
import NoteOptionsSheet from '../notes/NoteOptionsSheet';
import EditProfileScreen from '../../screens/settings/EditProfileScreen';
import SavedDropsScreen from '../../screens/settings/SavedDropsScreen';
import type { UpdateAccountProfileBody } from '../../lib/accountCenterApi';

const PROFILE_DROPS_PAGE_SIZE = 30;
const PROFILE_NOTES_PAGE_SIZE = 40;

function asDropRow(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function labelFor(t: (key: string) => string, key: string, fallback: string): string {
  const v = t(key);
  return v !== key ? v : fallback;
}

type EditProps = {
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  age?: number | null;
  profileBannerUrl?: string;
  profileAccent?: string;
  profileLocation?: string;
  profileLanguages?: string;
  profileInterests?: string;
  profilePurpose?: string;
  profileOccupation?: string;
  profileRelationship?: string;
  profileWebsite?: string;
  onSave: (next: UpdateAccountProfileBody) => Promise<void>;
};

type SavedDropsProps = {
  loading: boolean;
  error: string | null;
  items: DropPost[];
  userId: string | null;
  viewerDisplayName: string;
  viewerAvatarUrl: string | null;
  onToggleSave: (postId: string) => Promise<void> | void;
};

type TopBarProps = React.ComponentProps<typeof ProfileYouTopBar>;

type Props = {
  section: YouProfileSection;
  userId: string | null;
  theme: ShellTheme;
  topBar: TopBarProps;
  secondaryHeader: ProfileSecondaryHeaderProps;
  statusAccountSeed?: string | null;
  edit: EditProps;
  savedDrops: SavedDropsProps;
  onOpenNoteComposer?: () => void;
  onOpenFriendsNotesFeed?: () => void;
  onPressCircling?: () => void;
  onPressCircledBy?: () => void;
  onRequestSavedDrops?: () => void;
};

function ProfileYouBody({
  section,
  userId,
  theme: shellTheme,
  topBar,
  secondaryHeader,
  statusAccountSeed,
  edit,
  savedDrops,
  onOpenNoteComposer,
  onOpenFriendsNotesFeed,
  onRequestSavedDrops,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const pageBg = youPageBackground(theme.mode);
  const [drops, setDrops] = useState<DropPost[]>([]);
  const [dropsLoading, setDropsLoading] = useState(false);
  const [dropsError, setDropsError] = useState<string | null>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [dropsKind, setDropsKind] = useState<ProfileDropsKind>('media');
  const [focusedDropId, setFocusedDropId] = useState<string | null>(null);
  const [gridOptionsDrop, setGridOptionsDrop] = useState<DropPost | null>(null);

  const [notes, setNotes] = useState<CircleNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [notesFilter, setNotesFilter] = useState<ProfileNotesFilter>('all');
  const [commentsNote, setCommentsNote] = useState<CircleNote | null>(null);
  const [optionsNote, setOptionsNote] = useState<CircleNote | null>(null);

  const fabGapAboveNav = 8;
  const fabStackHeight = 52 + 10 + 52;
  const fabBottom = fabGapAboveNav;
  const notesFabStackHeight = 52 + (onOpenFriendsNotesFeed ? 10 + 52 : 0);
  const notesContentPadBottom = fabBottom + notesFabStackHeight + 12;

  const pageHeader = (
    <View style={styles.headerEdgeToEdge}>
      <ProfileYouTopBar {...topBar} />
      <ProfileSecondaryHeader {...secondaryHeader} />
    </View>
  );

  const openDropPreview = useCallback((dropId: string) => {
    setFocusedDropId(dropId);
  }, []);

  const removeDropFromLibrary = useCallback((postId: string) => {
    setDrops((prev) => prev.filter((p) => p.id !== postId));
    setFocusedDropId((cur) => (cur === postId ? null : cur));
    setGridOptionsDrop((cur) => (cur?.id === postId ? null : cur));
  }, []);

  const deleteDropCopy = useMemo(
    () => ({
      title: labelFor(t, 'drops.delete.title', 'Delete post?'),
      message: labelFor(t, 'drops.delete.message', 'This post will be removed permanently. This cannot be undone.'),
      cancel: t('notes.cancel'),
      confirm: labelFor(t, 'drops.delete.action', 'Delete'),
      failed: labelFor(t, 'drops.delete.failed', 'Delete failed'),
    }),
    [t]
  );

  const promptDeleteDropFromLibrary = useCallback(
    (postId: string) => {
      if (!userId) return;
      promptDeleteDrop(userId, postId, deleteDropCopy, () => removeDropFromLibrary(postId));
    },
    [userId, deleteDropCopy, removeDropFromLibrary]
  );

  const openGridDropOptions = useCallback((item: DropPost) => {
    setGridOptionsDrop(item);
  }, []);

  const dropsSectionHeader = (
    <>
      {pageHeader}
      <ProfileDropsKindTabs active={dropsKind} onChange={setDropsKind} />
    </>
  );

  const previewListPadBottom = PROFILE_YOU_FOOTER_HEIGHT + 16;

  const notesSectionHeader = (
    <>
      {pageHeader}
      <ProfileNotesKindTabs active={notesFilter} onChange={setNotesFilter} />
    </>
  );

  const { textDrops, mediaDrops } = useMemo(() => {
    const text: DropPost[] = [];
    const media: DropPost[] = [];
    for (const item of drops) {
      if (isDropMediaPost(item)) media.push(item);
      else text.push(item);
    }
    return { textDrops: text, mediaDrops: media };
  }, [drops]);

  const emptyMediaHint = labelFor(t, 'profile.dropsEmptyMedia', 'No photos or videos yet');
  const emptyTextHint = labelFor(t, 'profile.dropsEmptyText', 'No text drops yet');
  const contentPadBottom = fabBottom + fabStackHeight + 12;

  useEffect(() => {
    if (section !== 'drops') {
      setFocusedDropId(null);
    }
  }, [section]);

  useEffect(() => {
    if (section !== 'drops' || !userId) {
      return undefined;
    }
    let cancelled = false;
    setDropsLoading(true);
    setDropsError(null);
    const task = InteractionManager.runAfterInteractions(() => {
      void (async () => {
        try {
          const items = await fetchUserProfileDropsApi(userId, userId, PROFILE_DROPS_PAGE_SIZE);
          if (cancelled) return;
          setDrops(
            items.map((raw) => mapDropPost(asDropRow(raw))).filter((p) => Boolean(p.id))
          );
        } catch {
          if (!cancelled) {
            setDrops([]);
            setDropsError('Could not load drops.');
          }
        } finally {
          if (!cancelled) setDropsLoading(false);
        }
      })();
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [section, userId]);

  const loadNotes = useCallback(async () => {
    if (!userId) return;
    setNotesLoading(true);
    setNotesError(null);
    try {
      const includeArchived = notesFilter === 'archived';
      const out = await fetchProfileNotesApi(userId, userId, {
        limit: PROFILE_NOTES_PAGE_SIZE,
        includeArchived,
      });
      let list = out.notes;
      if (notesFilter === 'pinned') list = list.filter((n) => n.isPinned);
      if (notesFilter === 'archived') list = list.filter((n) => n.isArchived);
      setNotes(list);
    } catch (e) {
      setNotes([]);
      setNotesError(e instanceof Error ? e.message : String(e));
    } finally {
      setNotesLoading(false);
    }
  }, [userId, notesFilter]);

  useEffect(() => {
    if (section !== 'notes' || !userId) {
      return undefined;
    }
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      void loadNotes();
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [section, userId, loadNotes]);

  const openNoteOptions = useCallback((note: CircleNote) => {
    setOptionsNote(note);
  }, []);

  const openSavedDrops = useCallback(() => {
    onRequestSavedDrops?.();
    setSavedOpen(true);
  }, [onRequestSavedDrops]);

  if (section === 'notes' && userId) {
    return (
      <View style={[styles.panel, { backgroundColor: pageBg }]}>
        <ProfileNotesFeed
          items={notes}
          sessionUserId={userId}
          profileIsSelf
          loading={notesLoading}
          error={notesError}
          contentPaddingBottom={notesContentPadBottom}
          ListHeaderComponent={notesSectionHeader}
          onComments={setCommentsNote}
          onPin={openNoteOptions}
          onUpdated={(n) => setNotes((prev) => prev.map((x) => (x.id === n.id ? n : x)))}
        />
        <NoteOptionsSheet
          visible={Boolean(optionsNote)}
          note={optionsNote}
          sessionUserId={userId}
          onClose={() => setOptionsNote(null)}
          onChanged={() => void loadNotes()}
        />
        <View style={[styles.fabStack, { bottom: fabBottom }]} pointerEvents="box-none">
          <Pressable
            onPress={onOpenNoteComposer}
            accessibilityRole="button"
            accessibilityLabel={t('notes.create')}
            style={({ pressed }) => [
              styles.fab,
              { backgroundColor: theme.accent },
              pressed && { opacity: 0.88 },
            ]}
          >
            <Plus size={22} color={theme.accentFg} strokeWidth={2.4} />
          </Pressable>
          {onOpenFriendsNotesFeed ? (
            <Pressable
              onPress={onOpenFriendsNotesFeed}
              accessibilityRole="button"
              accessibilityLabel={t('notes.feed.friends')}
              style={({ pressed }) => [
                styles.fab,
                styles.fabSecondary,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && { opacity: 0.88 },
              ]}
            >
              <Users size={20} color={theme.accent} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>
        <NoteCommentsSheet
          visible={Boolean(commentsNote)}
          note={commentsNote}
          sessionUserId={userId}
          onClose={() => setCommentsNote(null)}
          onCommentCountChange={(id, count) => {
            setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, commentCount: count } : n)));
          }}
        />
      </View>
    );
  }

  if (section === 'status' && userId) {
    return (
      <ScrollView
        style={[styles.panel, { backgroundColor: pageBg }]}
        contentContainerStyle={styles.statusScroll}
        showsVerticalScrollIndicator={false}
      >
        {pageHeader}
        <View style={styles.statusBody}>
          <CircleAccountStatusSection
            theme={shellTheme}
            accountSeed={statusAccountSeed ?? userId}
            trustSessionUserId={userId}
          />
        </View>
      </ScrollView>
    );
  }

  if (section === 'drops' && focusedDropId && userId) {
    return (
      <View style={[styles.panel, { backgroundColor: pageBg }]}>
        <UserDropsFeedPreview
          userId={userId}
          items={drops}
          initialDropId={focusedDropId}
          viewerDisplayName={savedDrops.viewerDisplayName}
          viewerAvatarUrl={savedDrops.viewerAvatarUrl}
          listPaddingBottom={previewListPadBottom}
          topChrome={pageHeader}
          onClose={() => setFocusedDropId(null)}
          onItemsChange={setDrops}
          onDeleteDrop={promptDeleteDropFromLibrary}
        />
      </View>
    );
  }

  if (section === 'edit') {
    return (
      <ScrollView
        style={[styles.panel, { backgroundColor: pageBg }]}
        contentContainerStyle={styles.editScroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {pageHeader}
        <EditProfileScreen
          displayName={edit.displayName}
          bio={edit.bio}
          avatarUrl={edit.avatarUrl}
          age={edit.age ?? null}
          profileBannerUrl={edit.profileBannerUrl}
          profileAccent={edit.profileAccent}
          profileLocation={edit.profileLocation}
          profileLanguages={edit.profileLanguages}
          profileInterests={edit.profileInterests}
          profilePurpose={edit.profilePurpose}
          profileOccupation={edit.profileOccupation}
          profileRelationship={edit.profileRelationship}
          profileWebsite={edit.profileWebsite}
          onBack={() => {}}
          onSave={edit.onSave}
          embedded
        />
      </ScrollView>
    );
  }

  const loadingBody = (
    <View style={styles.center}>
      <ActivityIndicator color={theme.accent} />
    </View>
  );
  const errorBody = (
    <View style={styles.center}>
      <Text style={{ color: theme.textMuted, textAlign: 'center' }}>{dropsError}</Text>
    </View>
  );

  return (
    <View style={[styles.panel, { backgroundColor: pageBg }]}>
      {dropsLoading ? (
        <ScrollView
          style={[styles.dropsScroll, { backgroundColor: pageBg }]}
          contentContainerStyle={[styles.scrollBody, { paddingBottom: contentPadBottom }]}
          showsVerticalScrollIndicator={false}
        >
          {dropsSectionHeader}
          {loadingBody}
        </ScrollView>
      ) : dropsError ? (
        <ScrollView
          style={[styles.dropsScroll, { backgroundColor: pageBg }]}
          contentContainerStyle={[styles.scrollBody, { paddingBottom: contentPadBottom }]}
          showsVerticalScrollIndicator={false}
        >
          {dropsSectionHeader}
          {errorBody}
        </ScrollView>
      ) : dropsKind === 'text' ? (
        <ProfileTextDropsFeed
          items={textDrops}
          userId={userId}
          viewerDisplayName={savedDrops.viewerDisplayName}
          viewerAvatarUrl={savedDrops.viewerAvatarUrl}
          onOpenFeedPreview={(item) => openDropPreview(item.id)}
          onDeleteDrop={promptDeleteDropFromLibrary}
          contentPaddingBottom={contentPadBottom}
          ListHeaderComponent={dropsSectionHeader}
          emptyMessage={drops.length === 0 ? labelFor(t, 'drops.empty.title', 'Nothing here yet') : emptyTextHint}
        />
      ) : (
        <ScrollView
          style={[styles.dropsScroll, { backgroundColor: pageBg }]}
          contentContainerStyle={[
            styles.gridContent,
            mediaDrops.length === 0 && styles.gridContentEmpty,
            { paddingBottom: contentPadBottom },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {dropsSectionHeader}
          <View style={styles.gridBody}>
            {mediaDrops.length > 0 ? (
              <ProfileDropsLibraryGrid
                items={mediaDrops}
                onItemPress={(item) => openDropPreview(item.id)}
                onItemLongPress={openGridDropOptions}
              />
            ) : (
              <ProfileFeedEmptyState
                message={drops.length === 0 ? labelFor(t, 'drops.empty.title', 'Nothing here yet') : emptyMediaHint}
              />
            )}
          </View>
        </ScrollView>
      )}

      <View style={[styles.fabStack, { bottom: fabBottom }]} pointerEvents="box-none">
        <Pressable
          onPress={() => requestOpenDropsNewCompose()}
          accessibilityRole="button"
          accessibilityLabel="Create new drop"
          style={({ pressed }) => [
            styles.fab,
            { backgroundColor: theme.accent },
            pressed && { opacity: 0.88 },
          ]}
        >
          <Plus size={22} color={theme.accentFg} strokeWidth={2.4} />
        </Pressable>
        <Pressable
          onPress={openSavedDrops}
          accessibilityRole="button"
          accessibilityLabel="Saved drops"
          style={({ pressed }) => [
            styles.fab,
            styles.fabSecondary,
            { backgroundColor: theme.surface, borderColor: theme.border },
            pressed && { opacity: 0.88 },
          ]}
        >
          <Bookmark size={20} color={theme.accent} strokeWidth={2.2} />
        </Pressable>
      </View>

      <Modal visible={savedOpen} animationType="slide" onRequestClose={() => setSavedOpen(false)}>
        <SavedDropsScreen
          onBack={() => setSavedOpen(false)}
          loading={savedDrops.loading}
          error={savedDrops.error}
          items={savedDrops.items}
          userId={savedDrops.userId}
          viewerDisplayName={savedDrops.viewerDisplayName}
          viewerAvatarUrl={savedDrops.viewerAvatarUrl}
          onToggleSave={savedDrops.onToggleSave}
        />
      </Modal>

      <ProfileDropGridOptionsSheet
        visible={Boolean(gridOptionsDrop)}
        item={gridOptionsDrop}
        onClose={() => setGridOptionsDrop(null)}
        onPreview={(item) => openDropPreview(item.id)}
        onDelete={(item) => promptDeleteDropFromLibrary(item.id)}
      />
    </View>
  );
}

export default memo(ProfileYouBody);

const styles = StyleSheet.create({
  /** Cover + profile card flush to screen edges on every You section. */
  headerEdgeToEdge: {
    width: '100%',
    alignSelf: 'stretch',
    marginHorizontal: 0,
    overflow: 'hidden',
  },
  panel: { flex: 1, minHeight: 0 },
  statusScroll: { flexGrow: 1, paddingTop: 0, paddingBottom: 20 },
  statusBody: { paddingHorizontal: YOU_PAGE_CONTENT_INSET },
  editScroll: { flexGrow: 1, paddingBottom: 24 },
  scrollBody: { flexGrow: 1 },
  dropsScroll: { flex: 1 },
  gridContent: { paddingTop: 2 },
  gridBody: { paddingHorizontal: YOU_PAGE_CONTENT_INSET },
  gridContentEmpty: { flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, minHeight: 160 },
  fabStack: {
    position: 'absolute',
    right: 16,
    gap: 10,
    alignItems: 'center',
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  fabSecondary: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
