import { hasFormattedMarkdown, parseTextTokens } from '@/src/shared/composer/textParser';
import { segmentDraftWithEmojis } from './emojiOnlyMessage';

export type InlineAtom =
  | { kind: 'emoji'; emoji: string }
  | {
      kind: 'text';
      text: string;
      bold?: boolean;
      italic?: boolean;
      strike?: boolean;
      mono?: boolean;
      spoiler?: boolean;
      link?: boolean;
    };

/** Split any message string into inline atoms for legacy consumers. */
export function buildInlineAtoms(text: string): InlineAtom[] {
  const atoms: InlineAtom[] = [];
  for (const token of parseTextTokens(text)) {
    if (token.type === 'emoji') atoms.push({ kind: 'emoji', emoji: token.emoji });
    else if (token.type === 'plain') atoms.push({ kind: 'text', text: token.text });
    else if (token.type === 'bold') atoms.push({ kind: 'text', text: token.text, bold: true });
    else if (token.type === 'italic') atoms.push({ kind: 'text', text: token.text, italic: true });
    else if (token.type === 'strike') atoms.push({ kind: 'text', text: token.text, strike: true });
    else if (token.type === 'code') atoms.push({ kind: 'text', text: token.text, mono: true });
    else if (token.type === 'spoiler') atoms.push({ kind: 'text', text: token.text, spoiler: true });
  }
  return atoms;
}

export function hasInlineEmoji(text: string): boolean {
  return segmentDraftWithEmojis(text).some((s) => s.kind === 'emoji');
}

export function hasInlineMarkdown(text: string): boolean {
  return hasFormattedMarkdown(text);
}
