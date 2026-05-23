import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';

export type NotePrivacy = 'public' | 'friends' | 'circle_members' | 'private' | 'custom';
export type NoteType = 'text' | 'photo' | 'video' | 'voice' | 'mood' | 'music' | 'location' | 'moment';

export type NoteMediaItem = {
  type: 'image' | 'video' | 'voice';
  url: string;
  thumbUrl?: string | null;
  durationMs?: number | null;
};

export type NoteMood = {
  emoji?: string;
  label?: string;
  activity?: string;
  energy?: 'low' | 'medium' | 'high';
  music?: string;
};

export type CircleNote = {
  id: string;
  targetUserId: string;
  authorUserId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  body: string;
  noteType: NoteType;
  privacy: NotePrivacy;
  mood: NoteMood;
  location: Record<string, unknown>;
  media: NoteMediaItem[];
  imageUrls: string[];
  isPinned: boolean;
  isArchived: boolean;
  commentsEnabled: boolean;
  scheduledAt: number | null;
  createdAt: number;
  updatedAt: number;
  commentCount: number;
  reactionCount: number;
  saveCount: number;
  viewerReacted: boolean;
  viewerSaved: boolean;
  reactionSummary: { emoji: string; count: number }[];
};

export type NoteComment = {
  id: string;
  noteId: string;
  authorUserId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  body: string;
  parentId: string | null;
  isPinned: boolean;
  createdAt: number;
  updatedAt: number;
};

export type NotesStats = {
  total: number;
  pinned: number;
  latestPreview: CircleNote | null;
};

export type NoteMoodIconKey = 'smile' | 'book' | 'plane' | 'code' | 'dumbbell' | 'moon' | 'coffee' | 'music';
export type NotePrivacyIconKey = 'globe' | 'users' | 'shield' | 'lock';

export const NOTE_MOODS = [
  { emoji: '😊', label: 'Happy', activity: 'Relaxing', iconKey: 'smile' as const },
  { emoji: '📚', label: 'Focused', activity: 'Studying', iconKey: 'book' as const },
  { emoji: '✈️', label: 'Away', activity: 'Traveling', iconKey: 'plane' as const },
  { emoji: '💻', label: 'Building', activity: 'Coding', iconKey: 'code' as const },
  { emoji: '💪', label: 'Active', activity: 'Gym', iconKey: 'dumbbell' as const },
  { emoji: '🌙', label: 'Quiet', activity: 'Late Night Thoughts', iconKey: 'moon' as const },
  { emoji: '☕', label: 'Calm', activity: 'Coffee break', iconKey: 'coffee' as const },
  { emoji: '🎵', label: 'Listening', activity: 'Music', iconKey: 'music' as const },
] as const;

export type NoteMoodPreset = (typeof NOTE_MOODS)[number];

export function getNoteMoodPresetByActivity(activity: string | undefined): NoteMoodPreset | undefined {
  if (!activity) return undefined;
  return NOTE_MOODS.find((m) => m.activity === activity);
}

export const NOTE_PRIVACY_OPTIONS: { id: NotePrivacy; labelKey: string; iconKey: NotePrivacyIconKey }[] = [
  { id: 'public', labelKey: 'notes.privacy.public', iconKey: 'globe' },
  { id: 'friends', labelKey: 'notes.privacy.friends', iconKey: 'users' },
  { id: 'circle_members', labelKey: 'notes.privacy.circle', iconKey: 'shield' },
  { id: 'private', labelKey: 'notes.privacy.private', iconKey: 'lock' },
];

export const NOTE_REACTIONS = ['❤️', '👍', '😊', '😂', '😮', '🙏', '✨', '🔥'] as const;

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

function mapNote(r: Record<string, unknown>): CircleNote {
  return {
    id: String(r.id ?? ''),
    targetUserId: String(r.targetUserId ?? ''),
    authorUserId: String(r.authorUserId ?? ''),
    authorName: String(r.authorName ?? 'Circle user'),
    authorAvatarUrl: r.authorAvatarUrl != null ? String(r.authorAvatarUrl) : null,
    body: String(r.body ?? ''),
    noteType: (String(r.noteType ?? 'text') as NoteType) || 'text',
    privacy: (String(r.privacy ?? 'public') as NotePrivacy) || 'public',
    mood: asObj(r.mood) as NoteMood,
    location: asObj(r.location),
    media: Array.isArray(r.media)
      ? (r.media as unknown[]).map((m) => {
          const x = asObj(m);
          return {
            type: (String(x.type ?? 'image') as NoteMediaItem['type']) || 'image',
            url: String(x.url ?? ''),
            thumbUrl: x.thumbUrl != null ? String(x.thumbUrl) : null,
            durationMs: x.durationMs != null ? Number(x.durationMs) : null,
          };
        })
      : [],
    imageUrls: Array.isArray(r.imageUrls) ? r.imageUrls.filter((u): u is string => typeof u === 'string') : [],
    isPinned: Boolean(r.isPinned),
    isArchived: Boolean(r.isArchived),
    commentsEnabled: r.commentsEnabled !== false,
    scheduledAt: r.scheduledAt != null ? Number(r.scheduledAt) : null,
    createdAt: Number(r.createdAt ?? 0),
    updatedAt: Number(r.updatedAt ?? 0),
    commentCount: Number(r.commentCount ?? 0),
    reactionCount: Number(r.reactionCount ?? 0),
    saveCount: Number(r.saveCount ?? 0),
    viewerReacted: Boolean(r.viewerReacted),
    viewerSaved: Boolean(r.viewerSaved),
    reactionSummary: Array.isArray(r.reactionSummary)
      ? (r.reactionSummary as unknown[]).map((x) => {
          const row = asObj(x);
          return { emoji: String(row.emoji ?? '❤️'), count: Number(row.count ?? 0) };
        })
      : [],
  };
}

function mapComment(r: Record<string, unknown>): NoteComment {
  return {
    id: String(r.id ?? ''),
    noteId: String(r.noteId ?? ''),
    authorUserId: String(r.authorUserId ?? ''),
    authorName: String(r.authorName ?? 'Circle user'),
    authorAvatarUrl: r.authorAvatarUrl != null ? String(r.authorAvatarUrl) : null,
    body: String(r.body ?? ''),
    parentId: r.parentId != null ? String(r.parentId) : null,
    isPinned: Boolean(r.isPinned),
    createdAt: Number(r.createdAt ?? 0),
    updatedAt: Number(r.updatedAt ?? 0),
  };
}

async function parseJson(res: Response): Promise<Record<string, unknown>> {
  return asObj(await res.json().catch(() => ({})));
}

export async function fetchProfileNotesApi(
  sessionUserId: string,
  targetUserId: string,
  opts?: { limit?: number; offset?: number; includeArchived?: boolean; privacy?: string }
): Promise<{ notes: CircleNote[]; limit: number; offset: number }> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.offset) params.set('offset', String(opts.offset));
  if (opts?.includeArchived) params.set('includeArchived', '1');
  if (opts?.privacy) params.set('privacy', opts.privacy);
  const qs = params.toString();
  const res = await fetch(
    `${api}/api/users/${encodeURIComponent(targetUserId)}/notes${qs ? `?${qs}` : ''}`,
    { headers: sessionHeaders(sessionUserId) }
  );
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `notes HTTP ${res.status}`));
  const rows = Array.isArray(data.notes) ? data.notes : [];
  return {
    notes: rows.map((row) => mapNote(asObj(row))),
    limit: Number(data.limit ?? 20),
    offset: Number(data.offset ?? 0),
  };
}

export async function fetchNotesStatsApi(
  sessionUserId: string,
  targetUserId: string
): Promise<NotesStats> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/users/${encodeURIComponent(targetUserId)}/notes/stats`, {
    headers: sessionHeaders(sessionUserId),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `notes_stats HTTP ${res.status}`));
  const s = asObj(data.stats);
  return {
    total: Number(s.total ?? 0),
    pinned: Number(s.pinned ?? 0),
    latestPreview: s.latestPreview ? mapNote(asObj(s.latestPreview)) : null,
  };
}

export async function fetchFriendsNotesFeedApi(
  sessionUserId: string,
  opts?: { limit?: number; offset?: number }
): Promise<{ notes: CircleNote[]; limit: number; offset: number }> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.offset) params.set('offset', String(opts.offset));
  const qs = params.toString();
  const res = await fetch(`${api}/api/notes/feed/friends${qs ? `?${qs}` : ''}`, {
    headers: sessionHeaders(sessionUserId),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `friends_notes HTTP ${res.status}`));
  const rows = Array.isArray(data.notes) ? data.notes : [];
  return {
    notes: rows.map((row) => mapNote(asObj(row))),
    limit: Number(data.limit ?? 15),
    offset: Number(data.offset ?? 0),
  };
}

export type CreateNotePayload = {
  body: string;
  imageUrls?: string[];
  media?: NoteMediaItem[];
  noteType?: NoteType;
  privacy?: NotePrivacy;
  mood?: NoteMood;
  location?: Record<string, unknown>;
  commentsEnabled?: boolean;
  scheduledAt?: number | null;
};

export async function createProfileNoteApi(
  sessionUserId: string,
  targetUserId: string,
  payload: CreateNotePayload
): Promise<{ noteId: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/users/${encodeURIComponent(targetUserId)}/notes`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify(payload),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `note_create HTTP ${res.status}`));
  return { noteId: String(data.noteId ?? '') };
}

export async function patchNoteApi(
  sessionUserId: string,
  noteId: string,
  patch: { isPinned?: boolean; isArchived?: boolean; privacy?: NotePrivacy; commentsEnabled?: boolean }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/notes/${encodeURIComponent(noteId)}`, {
    method: 'PATCH',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify(patch),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `note_patch HTTP ${res.status}`));
}

export async function deleteProfileNoteApi(sessionUserId: string, noteId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/notes/${encodeURIComponent(noteId)}`, {
    method: 'DELETE',
    headers: sessionHeaders(sessionUserId),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `note_delete HTTP ${res.status}`));
}

export async function toggleNoteReactionApi(
  sessionUserId: string,
  noteId: string,
  emoji = '❤️'
): Promise<{ reacted: boolean; emoji: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/notes/${encodeURIComponent(noteId)}/reactions`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify({ emoji }),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `note_reaction HTTP ${res.status}`));
  return { reacted: Boolean(data.reacted), emoji: String(data.emoji ?? emoji) };
}

export async function toggleNoteSaveApi(
  sessionUserId: string,
  noteId: string
): Promise<{ saved: boolean }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/notes/${encodeURIComponent(noteId)}/save`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `note_save HTTP ${res.status}`));
  return { saved: Boolean(data.saved) };
}

export async function fetchNoteCommentsApi(
  sessionUserId: string,
  noteId: string,
  opts?: { limit?: number; offset?: number }
): Promise<{ comments: NoteComment[]; limit: number; offset: number }> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.offset) params.set('offset', String(opts.offset));
  const qs = params.toString();
  const res = await fetch(
    `${api}/api/notes/${encodeURIComponent(noteId)}/comments${qs ? `?${qs}` : ''}`,
    { headers: sessionHeaders(sessionUserId) }
  );
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `note_comments HTTP ${res.status}`));
  const rows = Array.isArray(data.comments) ? data.comments : [];
  return {
    comments: rows.map((row) => mapComment(asObj(row))),
    limit: Number(data.limit ?? 30),
    offset: Number(data.offset ?? 0),
  };
}

export async function createNoteCommentApi(
  sessionUserId: string,
  noteId: string,
  payload: { body: string; parentId?: string | null }
): Promise<{ commentId: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/notes/${encodeURIComponent(noteId)}/comments`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify(payload),
  });
  const data = await parseJson(res);
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(String(data.error || ''), `comment_create HTTP ${res.status}`));
  return { commentId: String(data.commentId ?? '') };
}
