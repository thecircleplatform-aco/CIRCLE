export type { RichTextSegment } from './textParser';
export { parseInlineRichText } from './textParser';

export function appendFormattingToken(value: string, action: string): string {
  const suffix = value.length && !value.endsWith('\n') ? '\n' : '';
  if (action === 'bold') return `${value}*bold*`;
  if (action === 'italic') return `${value}_italic_`;
  if (action === 'strike') return `${value}~strike~`;
  if (action === 'mono') return `${value}\`mono\``;
  if (action === 'spoiler') return `${value}||spoiler||`;
  if (action === 'bullet') return `${value}${suffix}- list item`;
  if (action === 'number') return `${value}${suffix}1. list item`;
  if (action === 'quote') return `${value}${suffix}> quote`;
  if (action === 'heading') return `${value}${suffix}# Heading`;
  if (action === 'divider') return `${value}${suffix}---`;
  return value;
}

export function applyFormattingAction(
  value: string,
  action: string,
  selection?: { start: number; end: number }
): { text: string; selection?: { start: number; end: number } } {
  const start = Math.max(0, Math.min(value.length, selection?.start ?? value.length));
  const end = Math.max(0, Math.min(value.length, selection?.end ?? start));
  const hasRange = end > start;
  const selected = hasRange ? value.slice(start, end) : '';

  const wrap = (left: string, right: string, placeholder: string) => {
    const inner = hasRange ? selected : placeholder;
    const out = `${value.slice(0, start)}${left}${inner}${right}${value.slice(end)}`;
    const caret = start + left.length + inner.length + right.length;
    return { text: out, selection: { start: caret, end: caret } };
  };

  if (action === 'bold') return wrap('*', '*', 'bold');
  if (action === 'italic') return wrap('_', '_', 'italic');
  if (action === 'strike') return wrap('~', '~', 'strike');
  if (action === 'mono') return wrap('`', '`', 'mono');
  if (action === 'spoiler') return wrap('||', '||', 'spoiler');

  const tokenized = appendFormattingToken(value, action);
  return { text: tokenized };
}
