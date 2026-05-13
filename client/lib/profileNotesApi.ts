import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';

export type ProfileNote = {
  id: string;
  targetUserId: string;
  authorUserId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  body: string;
  imageUrls: string[];
  isPinned: boolean;
  createdAt: number;
  updatedAt: number;
  commentCount: number;
};

export type NoteComment = {
  id: string;
  noteId: string;
  authorUserId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  body: string;
  createdAt: number;
  updatedAt: number;
};

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

export async function fetchProfileNotesApi(
  sessionUserId: string,
  targetUserId: string,
  opts?: { limit?: number; offset?: number }
): Promise<{ notes: ProfileNote[]; limit: number; offset: number }> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.offset) params.set('offset', String(opts.offset));
  const qs = params.toString();
  const res = await fetch(
    `${api}/api/users/${encodeURIComponent(targetUserId)}/notes${qs ? `?${qs}` : ''}`,
    { headers: sessionHeaders(sessionUserId) }
  );
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `notes HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.notes) ? data.notes : [];
  return {
    notes: rows.map((row: unknown) => {
      const r = asObj(row);
      return {
        id: String(r.id ?? ''),
        targetUserId: String(r.targetUserId ?? ''),
        authorUserId: String(r.authorUserId ?? ''),
        authorName: String(r.authorName ?? 'Circle user'),
        authorAvatarUrl: r.authorAvatarUrl != null ? String(r.authorAvatarUrl) : null,
        body: String(r.body ?? ''),
        imageUrls: Array.isArray(r.imageUrls) ? r.imageUrls.filter((u: unknown) => typeof u === 'string') : [],
        isPinned: Boolean(r.isPinned),
        createdAt: Number(r.createdAt ?? 0),
        updatedAt: Number(r.updatedAt ?? 0),
        commentCount: Number(r.commentCount ?? 0),
      };
    }),
    limit: Number(data.limit ?? 20),
    offset: Number(data.offset ?? 0),
  };
}

export async function createProfileNoteApi(
  sessionUserId: string,
  targetUserId: string,
  payload: { body: string; imageUrls?: string[] }
): Promise<{ noteId: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/users/${encodeURIComponent(targetUserId)}/notes`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify(payload),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `note_create HTTP ${res.status}`)
    );
  }
  return { noteId: String(data.noteId ?? '') };
}

export async function deleteProfileNoteApi(sessionUserId: string, noteId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/notes/${encodeURIComponent(noteId)}`, {
    method: 'DELETE',
    headers: sessionHeaders(sessionUserId),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `note_delete HTTP ${res.status}`)
    );
  }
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
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `note_comments HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.comments) ? data.comments : [];
  return {
    comments: rows.map((row: unknown) => {
      const r = asObj(row);
      return {
        id: String(r.id ?? ''),
        noteId: String(r.noteId ?? ''),
        authorUserId: String(r.authorUserId ?? ''),
        authorName: String(r.authorName ?? 'Circle user'),
        authorAvatarUrl: r.authorAvatarUrl != null ? String(r.authorAvatarUrl) : null,
        body: String(r.body ?? ''),
        createdAt: Number(r.createdAt ?? 0),
        updatedAt: Number(r.updatedAt ?? 0),
      };
    }),
    limit: Number(data.limit ?? 30),
    offset: Number(data.offset ?? 0),
  };
}

export async function createNoteCommentApi(
  sessionUserId: string,
  noteId: string,
  payload: { body: string }
): Promise<{ commentId: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/notes/${encodeURIComponent(noteId)}/comments`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify(payload),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `comment_create HTTP ${res.status}`)
    );
  }
  return { commentId: String(data.commentId ?? '') };
}
