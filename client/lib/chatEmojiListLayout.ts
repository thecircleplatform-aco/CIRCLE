import { CHAT_EMOJI_PACKS, type ChatEmojiPack } from './chatEmojiPacks';

export type EmojiListRowItem =
  | { kind: 'header'; id: string; packId: string; label: string }
  | { kind: 'row'; id: string; emojis: readonly string[] };

/** Build one scrollable list: category header + emoji rows for every pack. */
export function buildCategorizedEmojiList(
  cols: number,
  packs: readonly ChatEmojiPack[] = CHAT_EMOJI_PACKS
): EmojiListRowItem[] {
  const safeCols = Math.max(4, cols);
  const out: EmojiListRowItem[] = [];
  for (const pack of packs) {
    if (pack.emojis.length === 0) continue;
    out.push({ kind: 'header', id: `h-${pack.id}`, packId: pack.id, label: pack.label });
    for (let i = 0; i < pack.emojis.length; i += safeCols) {
      out.push({
        kind: 'row',
        id: `r-${pack.id}-${i}`,
        emojis: pack.emojis.slice(i, i + safeCols),
      });
    }
  }
  return out;
}

export function buildSearchEmojiRows(emojis: readonly string[], cols: number): EmojiListRowItem[] {
  const safeCols = Math.max(4, cols);
  if (emojis.length === 0) return [];
  const out: EmojiListRowItem[] = [
    { kind: 'header', id: 'h-search', packId: 'search', label: 'Search results' },
  ];
  for (let i = 0; i < emojis.length; i += safeCols) {
    out.push({ kind: 'row', id: `r-search-${i}`, emojis: emojis.slice(i, i + safeCols) });
  }
  return out;
}

export function packHeaderIndexMap(items: readonly EmojiListRowItem[]): Map<string, number> {
  const map = new Map<string, number>();
  items.forEach((item, index) => {
    if (item.kind === 'header') map.set(item.packId, index);
  });
  return map;
}

export function emojisFromListItem(item: EmojiListRowItem): readonly string[] {
  return item.kind === 'row' ? item.emojis : [];
}
