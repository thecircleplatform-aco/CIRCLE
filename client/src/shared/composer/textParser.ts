import { segmentDraftWithEmojis } from '@/lib/emojiOnlyMessage';

/** Parsed token for chat bubbles / sent messages (delimiters stripped). */
export type TextToken =
  | { type: 'plain'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'strike'; text: string }
  | { type: 'code'; text: string }
  | { type: 'spoiler'; text: string }
  | { type: 'emoji'; emoji: string };

/** Composer overlay run — preserves delimiter code units for native caret alignment. */
export type ComposerOverlayToken =
  | { kind: 'plain'; text: string }
  | { kind: 'delim'; text: string }
  | { kind: 'styled'; text: string; bold?: boolean; italic?: boolean; strike?: boolean; mono?: boolean; spoiler?: boolean }
  | { kind: 'emoji'; emoji: string };

/**
 * Telegram-style inline markdown.
 * Order: **bold** before *bold*, ||spoiler|| before single pipes.
 */
const INLINE_MARKDOWN_RE =
  /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_|~[^~]+~|`[^`]+`|\|\|[^|]+\|\|)/g;

type DelimStyle = {
  open: string;
  close: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  mono?: boolean;
  spoiler?: boolean;
};

const STYLES: Record<string, DelimStyle> = {
  '**': { open: '**', close: '**', bold: true },
  '*': { open: '*', close: '*', bold: true },
  _: { open: '_', close: '_', italic: true },
  '~': { open: '~', close: '~', strike: true },
  '`': { open: '`', close: '`', mono: true },
  '||': { open: '||', close: '||', spoiler: true },
};

function styleForRaw(raw: string): DelimStyle | null {
  if (raw.startsWith('**') && raw.endsWith('**')) return STYLES['**'];
  if (raw.startsWith('||') && raw.endsWith('||')) return STYLES['||'];
  if (raw.startsWith('*') && raw.endsWith('*')) return STYLES['*'];
  if (raw.startsWith('_') && raw.endsWith('_')) return STYLES['_'];
  if (raw.startsWith('~') && raw.endsWith('~')) return STYLES['~'];
  if (raw.startsWith('`') && raw.endsWith('`')) return STYLES['`'];
  return null;
}

function pushPlainTokens(out: TextToken[], text: string): void {
  if (!text) return;
  const last = out[out.length - 1];
  if (last?.type === 'plain') last.text += text;
  else out.push({ type: 'plain', text });
}

function parseMarkdownSegment(text: string, out: TextToken[]): void {
  if (!text) return;
  let last = 0;
  let m: RegExpExecArray | null;
  INLINE_MARKDOWN_RE.lastIndex = 0;
  while ((m = INLINE_MARKDOWN_RE.exec(text)) !== null) {
    if (m.index > last) pushPlainTokens(out, text.slice(last, m.index));
    const raw = m[0];
    const style = styleForRaw(raw);
    if (!style) {
      pushPlainTokens(out, raw);
    } else {
      const inner = raw.slice(style.open.length, raw.length - style.close.length);
      if (style.bold) out.push({ type: 'bold', text: inner });
      else if (style.italic) out.push({ type: 'italic', text: inner });
      else if (style.strike) out.push({ type: 'strike', text: inner });
      else if (style.mono) out.push({ type: 'code', text: inner });
      else if (style.spoiler) out.push({ type: 'spoiler', text: inner });
      else pushPlainTokens(out, raw);
    }
    last = m.index + raw.length;
  }
  if (last < text.length) pushPlainTokens(out, text.slice(last));
}

/** Parse message text into display tokens (emoji graphemes + formatted runs). */
export function parseTextTokens(input: string): TextToken[] {
  const tokens: TextToken[] = [];
  for (const seg of segmentDraftWithEmojis(input)) {
    if (seg.kind === 'emoji') tokens.push({ type: 'emoji', emoji: seg.emoji });
    else parseMarkdownSegment(seg.text, tokens);
  }
  return tokens;
}

function pushPlainOverlay(out: ComposerOverlayToken[], text: string): void {
  if (!text) return;
  out.push({ kind: 'plain', text });
}

function parseMarkdownOverlaySegment(text: string, out: ComposerOverlayToken[]): void {
  if (!text) return;
  let last = 0;
  let m: RegExpExecArray | null;
  INLINE_MARKDOWN_RE.lastIndex = 0;
  while ((m = INLINE_MARKDOWN_RE.exec(text)) !== null) {
    if (m.index > last) pushPlainOverlay(out, text.slice(last, m.index));
    const raw = m[0];
    const style = styleForRaw(raw);
    if (!style) {
      pushPlainOverlay(out, raw);
    } else {
      const inner = raw.slice(style.open.length, raw.length - style.close.length);
      out.push({ kind: 'delim', text: style.open });
      out.push({
        kind: 'styled',
        text: inner,
        bold: style.bold,
        italic: style.italic,
        strike: style.strike,
        mono: style.mono,
        spoiler: style.spoiler,
      });
      out.push({ kind: 'delim', text: style.close });
    }
    last = m.index + raw.length;
  }
  if (last < text.length) pushPlainOverlay(out, text.slice(last));
}

/** Overlay tokens that preserve every UTF-16 unit for caret sync in the composer. */
export function parseComposerOverlayTokens(input: string): ComposerOverlayToken[] {
  const runs: ComposerOverlayToken[] = [];
  for (const seg of segmentDraftWithEmojis(input)) {
    if (seg.kind === 'emoji') runs.push({ kind: 'emoji', emoji: seg.emoji });
    else parseMarkdownOverlaySegment(seg.text, runs);
  }
  return runs;
}

export function hasFormattedMarkdown(input: string): boolean {
  INLINE_MARKDOWN_RE.lastIndex = 0;
  return INLINE_MARKDOWN_RE.test(input);
}

export function overlayHasEmoji(tokens: readonly ComposerOverlayToken[]): boolean {
  return tokens.some((t) => t.kind === 'emoji');
}

/** Legacy shape used by richText.ts consumers. */
export type RichTextSegment = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  mono?: boolean;
  spoiler?: boolean;
  link?: boolean;
};

export function parseInlineRichText(input: string): RichTextSegment[] {
  return parseTextTokens(input)
    .filter((t) => t.type !== 'emoji')
    .map((t) => {
      if (t.type === 'plain') return { text: t.text };
      if (t.type === 'bold') return { text: t.text, bold: true };
      if (t.type === 'italic') return { text: t.text, italic: true };
      if (t.type === 'strike') return { text: t.text, strike: true };
      if (t.type === 'code') return { text: t.text, mono: true };
      if (t.type === 'spoiler') return { text: t.text, spoiler: true };
      return { text: '' };
    })
    .filter((s) => s.text.length > 0);
}
