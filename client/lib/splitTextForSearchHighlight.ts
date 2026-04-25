export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export type SearchHighlightChunk = { text: string; match: boolean };

/** Split `text` into alternating non-match / match runs for `query` (case-insensitive). */
export function splitTextForSearchHighlight(text: string, query: string): SearchHighlightChunk[] {
  const q = query.trim();
  const s = String(text ?? '');
  if (!q) return [{ text: s, match: false }];
  let re: RegExp;
  try {
    re = new RegExp(escapeRegExp(q), 'gi');
  } catch {
    return [{ text: s, match: false }];
  }
  const out: SearchHighlightChunk[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    const start = m.index ?? 0;
    if (start > last) {
      out.push({ text: s.slice(last, start), match: false });
    }
    const matched = m[0] ?? '';
    if (matched.length === 0) {
      re.lastIndex = start + 1;
      continue;
    }
    out.push({ text: matched, match: true });
    last = start + matched.length;
  }
  if (last < s.length) {
    out.push({ text: s.slice(last), match: false });
  }
  return out.length > 0 ? out : [{ text: s, match: false }];
}
