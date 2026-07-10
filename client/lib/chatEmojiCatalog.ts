import raw from './chatEmojiCatalog.json';

export type ChatEmojiEntry = { readonly ch: string; readonly k: string; readonly g: string };

type JsonRow = [string, string, string];

const rows = raw as JsonRow[];

/** Dedupe by emoji grapheme — the source JSON can repeat a glyph across groups. */
export const CHAT_EMOJI_CATALOG: readonly ChatEmojiEntry[] = (() => {
  const seen = new Set<string>();
  const out: ChatEmojiEntry[] = [];
  for (const [ch, k, g] of rows) {
    if (!ch || seen.has(ch)) continue;
    seen.add(ch);
    out.push({ ch, k, g });
  }
  return out;
})();

/** Keyword search: space-separated tokens are ANDed; matches emoji keywords (English). */
export function filterChatEmojis(
  catalog: readonly ChatEmojiEntry[],
  query: string
): string[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return catalog.map((e) => e.ch);
  const tokens = q.split(' ').filter(Boolean);
  const hits: string[] = [];
  for (const { ch, k } of catalog) {
    const hay = `${k} ${ch}`.toLowerCase();
    if (tokens.every((tok) => hay.includes(tok))) hits.push(ch);
  }
  return hits;
}
