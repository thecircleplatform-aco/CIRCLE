const EMOJI_BASE = String.raw`\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\p{Emoji_Modifier})?`;
const EMOJI_SEQUENCE_RE = new RegExp(String.raw`^(?:${EMOJI_BASE})(?:\u200D(?:${EMOJI_BASE}))*$`, 'u');
const FLAG_SEQUENCE_RE = /^[\u{1F1E6}-\u{1F1FF}]{2}$/u;
const KEYCAP_SEQUENCE_RE = /^[0-9#*]\uFE0F?\u20E3$/u;

/** Inline animated emoji size in the composer — slightly larger than text for visual impact. */
export const COMPOSER_INLINE_EMOJI_PX = 22;

/** Inline animated emoji in chat bubbles — slightly larger than body text. */
export const BUBBLE_INLINE_EMOJI_PX = 24;

export type DraftSegment =
  | { kind: 'text'; text: string }
  | { kind: 'emoji'; emoji: string };

export function isEmojiGrapheme(segment: string): boolean {
  return (
    EMOJI_SEQUENCE_RE.test(segment) ||
    FLAG_SEQUENCE_RE.test(segment) ||
    KEYCAP_SEQUENCE_RE.test(segment)
  );
}

/** True when every grapheme in the draft is an emoji (no plain text). */
export function isEmojiOnlyDraft(text: string): boolean {
  const segments = segmentDraftWithEmojis(text);
  return segments.length > 0 && segments.every((seg) => seg.kind === 'emoji');
}

/**
 * Hide emoji glyphs in a native TextInput while keeping UTF-16 length stable for the caret.
 * Each emoji grapheme becomes spaces of equal code-unit length.
 */
export function maskEmojiGraphemesForInput(text: string): string {
  return segmentDraftWithEmojis(text)
    .map((seg) => (seg.kind === 'emoji' ? ' '.repeat(seg.emoji.length) : seg.text))
    .join('');
}

/**
 * Hide all draft glyphs in the native TextInput while keeping UTF-16 length stable.
 * The rich overlay draws the visible formatted text; the field only holds the caret.
 */
export function maskDraftForOverlayInput(text: string): string {
  if (!text) return '';
  return ' '.repeat(text.length);
}

/**
 * Apply a TextInput edit made on a fully-masked overlay draft back to the real string.
 */
export function applyMaskedOverlayEdit(prevReal: string, prevMasked: string, nextMasked: string): string {
  if (prevMasked === nextMasked) return prevReal;
  if (!nextMasked) return '';

  let prefixLen = 0;
  const maxPrefix = Math.min(prevMasked.length, nextMasked.length);
  while (prefixLen < maxPrefix && prevMasked[prefixLen] === nextMasked[prefixLen]) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  const prevMid = prevMasked.length - prefixLen;
  const nextMid = nextMasked.length - prefixLen;
  while (
    suffixLen < prevMid &&
    suffixLen < nextMid &&
    prevMasked[prevMasked.length - 1 - suffixLen] === nextMasked[nextMasked.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  const inserted = nextMasked.slice(prefixLen, nextMasked.length - suffixLen);
  const deletedCount = prevMasked.length - prefixLen - suffixLen;
  return prevReal.slice(0, prefixLen) + inserted + prevReal.slice(prefixLen + deletedCount);
}

/** Map a masked emoji-only edit (backspace) back to the real emoji draft. */
export function restoreEmojiOnlyFromMaskedEdit(prevReal: string, nextMasked: string): string {
  return applyMaskedOverlayEdit(prevReal, maskEmojiGraphemesForInput(prevReal), nextMasked);
}

/** Split draft into text runs and emoji graphemes for live Noto previews in the composer. */
export function segmentDraftWithEmojis(text: string): DraftSegment[] {
  const t = text.replace(/[\u200B\u200C\uFEFF]/g, '');
  if (!t) return [];

  const segments: DraftSegment[] = [];
  const pushText = (chunk: string) => {
    if (!chunk) return;
    const last = segments[segments.length - 1];
    if (last?.kind === 'text') last.text += chunk;
    else segments.push({ kind: 'text', text: chunk });
  };

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    for (const { segment } of seg.segment(t)) {
      if (isEmojiGrapheme(segment)) segments.push({ kind: 'emoji', emoji: segment });
      else pushText(segment);
    }
    return segments;
  }

  for (const ch of [...t]) {
    if (isEmojiGrapheme(ch)) segments.push({ kind: 'emoji', emoji: ch });
    else pushText(ch);
  }
  return segments;
}

function stripInvisible(raw: string): string {
  return raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
}

/** Count user-perceived emoji graphemes (ZWJ sequences = 1). */
export function countEmojiGraphemes(text: string): number {
  const t = stripInvisible(text);
  if (!t) return 0;
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    let n = 0;
    for (const _ of seg.segment(t)) n += 1;
    return n;
  }
  return [...t].length;
}

export type EmojiOnlyLayout = {
  isEmojiOnly: true;
  count: number;
  fontSize: number;
  lineHeight: number;
  /** Lone emoji — render like a sticker (no bubble chrome). */
  stickerStyle: boolean;
};

export const EMOJI_STICKER_DISPLAY_PX = 64;

/** Split a string into user-perceived grapheme clusters. */
export function splitEmojiGraphemes(text: string): string[] {
  const t = stripInvisible(text);
  if (!t) return [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return [...seg.segment(t)].map((s) => s.segment);
  }
  return [...t];
}

/** Telegram-style: 1–3 lone emojis render larger; single emoji uses sticker chrome. */
export function analyzeEmojiOnlyMessage(text: string | undefined): EmojiOnlyLayout | null {
  const t = stripInvisible(text ?? '');
  if (!t || !isAllEmojiMessage(t)) return null;
  const count = countEmojiGraphemes(t);
  if (count < 1 || count > 3) return null;
  if (count === 1) {
    return {
      isEmojiOnly: true,
      count,
      fontSize: EMOJI_STICKER_DISPLAY_PX,
      lineHeight: EMOJI_STICKER_DISPLAY_PX + 4,
      stickerStyle: true,
    };
  }
  if (count === 2) {
    return { isEmojiOnly: true, count, fontSize: 44, lineHeight: 52, stickerStyle: false };
  }
  return { isEmojiOnly: true, count, fontSize: 36, lineHeight: 42, stickerStyle: false };
}

export function isSingleEmojiStickerMessage(text: string | undefined): boolean {
  return analyzeEmojiOnlyMessage(text)?.stickerStyle === true;
}

/** True when every grapheme is emoji (any count). */
export function isAllEmojiMessage(text: string | undefined): boolean {
  const t = stripInvisible(text ?? '');
  if (!t) return false;
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    for (const { segment } of seg.segment(t)) {
      if (!isEmojiGrapheme(segment)) return false;
    }
    return true;
  }
  return [...t].every(isEmojiGrapheme);
}
