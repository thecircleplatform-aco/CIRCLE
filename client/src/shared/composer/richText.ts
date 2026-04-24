export type RichTextSegment = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  mono?: boolean;
  link?: boolean;
};

export function parseInlineRichText(input: string): RichTextSegment[] {
  const out: RichTextSegment[] = [];
  const re = /(\*[^*]+\*|_[^_]+_|~[^~]+~|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    if (m.index > last) out.push({ text: input.slice(last, m.index) });
    const raw = m[0];
    if (raw.startsWith('*') && raw.endsWith('*')) out.push({ text: raw.slice(1, -1), bold: true });
    else if (raw.startsWith('_') && raw.endsWith('_')) out.push({ text: raw.slice(1, -1), italic: true });
    else if (raw.startsWith('~') && raw.endsWith('~')) out.push({ text: raw.slice(1, -1), strike: true });
    else if (raw.startsWith('`') && raw.endsWith('`')) out.push({ text: raw.slice(1, -1), mono: true });
    else if (raw.startsWith('[') && raw.includes('](') && raw.endsWith(')')) {
      out.push({ text: raw.slice(1, raw.indexOf('](')), link: true });
    } else out.push({ text: raw });
    last = m.index + raw.length;
  }
  if (last < input.length) out.push({ text: input.slice(last) });
  return out;
}

export function appendFormattingToken(value: string, action: string): string {
  const suffix = value.length && !value.endsWith('\n') ? '\n' : '';
  if (action === 'bold') return `${value}*bold*`;
  if (action === 'italic') return `${value}_italic_`;
  if (action === 'strike') return `${value}~strike~`;
  if (action === 'mono') return `${value}\`mono\``;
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
    const caret = hasRange ? start + left.length + inner.length + right.length : start + left.length + inner.length + right.length;
    return { text: out, selection: { start: caret, end: caret } };
  };

  if (action === 'bold') return wrap('*', '*', 'bold');
  if (action === 'italic') return wrap('_', '_', 'italic');
  if (action === 'strike') return wrap('~', '~', 'strike');
  if (action === 'mono') return wrap('`', '`', 'mono');

  const tokenized = appendFormattingToken(value, action);
  return { text: tokenized };
}
