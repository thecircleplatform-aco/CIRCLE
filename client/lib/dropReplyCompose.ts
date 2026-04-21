import type { DropReply } from './dropsApi';

const MAX_BODY = 240;

/** Prefix mention for flat reply threads (no parent id in API). Fits server `body` limit. */
export function composeDropReplyBody(reply: DropReply, userText: string): string {
  const raw = userText.trim();
  const name = reply.authorName.replace(/\s+/g, ' ').trim().replace(/^@+/u, '').slice(0, 36);
  if (!name) return raw.slice(0, MAX_BODY);
  const prefix = `@${name} `;
  const budget = MAX_BODY - prefix.length;
  const tail = raw.slice(0, Math.max(0, budget));
  return `${prefix}${tail}`.trim();
}
