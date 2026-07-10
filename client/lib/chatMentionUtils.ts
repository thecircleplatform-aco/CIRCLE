import { formatAgentCommandForDisplay } from './eddieBrand';

export type MentionRange = { start: number; end: number; query: string };

export type MessageTextSegment = { type: 'text' | 'mention' | 'agentCommand'; value: string };

const AGENT_COMMAND_RE = /\/(?:rivenn|eddie|ghost|ghist)\b/gi;

/** Circle Studio / mini-circle commands: `#newcircle`, `#help`, etc. */
const HASH_COMMAND_RE = /#(?:[A-Za-z][A-Za-z0-9_-]*)/g;

/** Matches @CircleId (BG…) or @Name tokens produced by the composer (underscores, etc.). */
const MESSAGE_MENTION_RE = /@(?:[Bb][Gg]\d{9}|[A-Za-z0-9][A-Za-z0-9._-]*)/g;

/**
 * Split plain message text into runs; `@mentions` only when `@` is at start or after whitespace/bracket
 * (avoids painting `user@host.com` as a mention).
 */
export function splitMessageTextWithMentions(raw: string): MessageTextSegment[] {
  const text = raw ?? '';
  if (!text) return [{ type: 'text', value: '' }];

  const out: MessageTextSegment[] = [];
  let last = 0;
  const re = new RegExp(MESSAGE_MENTION_RE.source, MESSAGE_MENTION_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const at = m.index ?? 0;
    const prev = at > 0 ? text[at - 1]! : '\n';
    const prevOk = at === 0 || /[\s([{,:;>\n]/.test(prev);
    const full = m[0]!;
    if (at > last) {
      out.push({ type: 'text', value: text.slice(last, at) });
    }
    if (prevOk) {
      out.push({ type: 'mention', value: full });
    } else {
      out.push({ type: 'text', value: full });
    }
    last = at + full.length;
  }
  if (last < text.length) {
    out.push({ type: 'text', value: text.slice(last) });
  }
  return out.length > 0 ? out : [{ type: 'text', value: text }];
}

function splitTextSegmentForAgentCommands(segment: string): MessageTextSegment[] {
  if (!segment) return [{ type: 'text', value: '' }];
  const out: MessageTextSegment[] = [];
  let last = 0;
  const re = new RegExp(AGENT_COMMAND_RE.source, AGENT_COMMAND_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(segment)) !== null) {
    const at = m.index ?? 0;
    const full = m[0]!;
    if (at > last) {
      out.push({ type: 'text', value: segment.slice(last, at) });
    }
    out.push({ type: 'agentCommand', value: formatAgentCommandForDisplay(full) });
    last = at + full.length;
  }
  if (last < segment.length) {
    out.push({ type: 'text', value: segment.slice(last) });
  }
  return out.length > 0 ? out : [{ type: 'text', value: segment }];
}

function splitTextSegmentForHashCommands(segment: string): MessageTextSegment[] {
  if (!segment) return [{ type: 'text', value: '' }];
  const out: MessageTextSegment[] = [];
  let last = 0;
  const re = new RegExp(HASH_COMMAND_RE.source, HASH_COMMAND_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(segment)) !== null) {
    const at = m.index ?? 0;
    const prev = at > 0 ? segment[at - 1]! : '\n';
    const prevOk = at === 0 || /[\s([{,:;>\n]/.test(prev);
    const full = m[0]!;
    if (at > last) {
      out.push({ type: 'text', value: segment.slice(last, at) });
    }
    if (prevOk) {
      out.push({ type: 'agentCommand', value: full });
    } else {
      out.push({ type: 'text', value: full });
    }
    last = at + full.length;
  }
  if (last < segment.length) {
    out.push({ type: 'text', value: segment.slice(last) });
  }
  return out.length > 0 ? out : [{ type: 'text', value: segment }];
}

function splitTextSegmentForCommands(segment: string): MessageTextSegment[] {
  const slashParts = splitTextSegmentForAgentCommands(segment);
  const out: MessageTextSegment[] = [];
  for (const part of slashParts) {
    if (part.type !== 'text') {
      out.push(part);
      continue;
    }
    out.push(...splitTextSegmentForHashCommands(part.value));
  }
  return out.length > 0 ? out : [{ type: 'text', value: segment }];
}

/** Mentions + tappable `/Rivenn` agent tokens + `#studio` hash commands. */
export function splitMessageTextWithMentionsAndCommands(raw: string): MessageTextSegment[] {
  const mentionParts = splitMessageTextWithMentions(raw);
  const out: MessageTextSegment[] = [];
  for (const part of mentionParts) {
    if (part.type === 'mention') {
      out.push(part);
      continue;
    }
    out.push(...splitTextSegmentForCommands(part.value));
  }
  return out.length > 0 ? out : [{ type: 'text', value: raw ?? '' }];
}

/**
 * Returns the @mention being edited when the cursor is immediately after it
 * (query spans from `@` through the cursor). `@` must be preceded by start-of-string or whitespace.
 */
export function getActiveMention(text: string, cursor: number): MentionRange | null {
  const pos = Math.max(0, Math.min(cursor, text.length));
  for (let i = pos - 1; i >= 0; i -= 1) {
    const ch = text[i]!;
    if (ch === '@') {
      if (i > 0 && !/\s/.test(text[i - 1]!)) {
        return null;
      }
      const query = text.slice(i + 1, pos);
      if (query.includes('\n')) return null;
      if (/\s/.test(query)) return null;
      return { start: i, end: pos, query };
    }
    if (/\s/.test(ch)) {
      return null;
    }
  }
  return null;
}

/** Same display-name → token rule as the chat composer (`Kalana Smith` → `Kalana_Smith`). */
export function mentionDisplayToken(displayName: string): string {
  return String(displayName || '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '');
}

export type MentionResolveRow = {
  peerUserId: string;
  displayName: string;
  circleId: string;
};

/**
 * Match a sent message @token (without `@`) to a discover row or circle-id list entry.
 */
export function findUserForMentionToken(
  tokenWithoutAt: string,
  candidates: MentionResolveRow[]
): MentionResolveRow | null {
  const token = tokenWithoutAt.trim();
  if (!token) return null;
  const tLower = token.toLowerCase();
  if (/^bg\d{9}$/i.test(token)) {
    for (const c of candidates) {
      const cid = String(c.circleId || '').trim();
      if (cid && cid.toLowerCase() === tLower) return c;
    }
    return null;
  }
  for (const c of candidates) {
    const m = mentionDisplayToken(c.displayName);
    if (m && m.toLowerCase() === tLower) return c;
  }
  return null;
}
