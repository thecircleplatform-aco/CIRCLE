import { CHAT_EMOJI_PACKS } from './chatEmojiPacks';

export type BundledStickerDef = {
  id: string;
  emoji: string;
  /** Use Noto animated GIF preview in the picker grid */
  animated?: boolean;
};

export type BundledStickerPack = {
  id: string;
  label: string;
  coverEmoji: string;
  stickers: readonly BundledStickerDef[];
};

function packStickers(packId: string, emojis: readonly string[], animated = true): BundledStickerDef[] {
  return emojis.map((emoji, i) => ({
    id: `${packId}-${i + 1}`,
    emoji,
    animated,
  }));
}

function take(packIndex: number, count: number): string[] {
  const pack = CHAT_EMOJI_PACKS[packIndex];
  return pack ? [...pack.emojis.slice(0, count)] : [];
}

/** Built-in Telegram-style sticker packs (Noto previews; tap sends emoji as a message). */
export const BUNDLED_STICKER_PACKS: readonly BundledStickerPack[] = [
  {
    id: 'love',
    label: 'Love',
    coverEmoji: '❤️',
    stickers: packStickers('love', ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💋', '😍', '🥰']),
  },
  {
    id: 'party',
    label: 'Party',
    coverEmoji: '🎉',
    stickers: packStickers('party', ['🎉', '🎊', '🥳', '🎈', '🎁', '🎂', '🍾', '🥂', '🪩', '✨', '🎆', '🎇', '🎵', '🎶', '💃', '🕺', '🎤', '🎸']),
  },
  {
    id: 'mood',
    label: 'Mood',
    coverEmoji: '😂',
    stickers: packStickers('mood', take(0, 20)),
  },
  {
    id: 'cute',
    label: 'Cute',
    coverEmoji: '🥺',
    stickers: packStickers('cute', ['🥺', '😊', '😇', '🥰', '😍', '🤗', '😚', '😙', '😗', '😘', '🤭', '🫶', '💗', '🌸', '🐣', '🐥', '🐰', '🧸']),
  },
  {
    id: 'cats',
    label: 'Cats',
    coverEmoji: '🐱',
    stickers: packStickers('cats', ['🐱', '🐈', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾', '🐾', '🐟', '🥛', '🧶', '💤', '😴', '🫠']),
  },
  {
    id: 'dogs',
    label: 'Dogs',
    coverEmoji: '🐶',
    stickers: packStickers('dogs', ['🐶', '🐕', '🦮', '🐕‍🦺', '🐩', '🦴', '🎾', '🐾', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🦁', '🐯', '🐮', '🐷']),
  },
  {
    id: 'food',
    label: 'Food',
    coverEmoji: '🍕',
    stickers: packStickers('food', take(5, 24)),
  },
  {
    id: 'drinks',
    label: 'Drinks',
    coverEmoji: '🍹',
    stickers: packStickers('drinks', take(6, 18)),
  },
  {
    id: 'fruits',
    label: 'Fruits',
    coverEmoji: '🍓',
    stickers: packStickers('fruits', ['🍇', '🍈', '🍉', '🍊', '🍋', '🍌', '🍍', '🥭', '🍎', '🍏', '🍐', '🍑', '🍒', '🍓', '🫐', '🥝', '🍅', '🥥']),
  },
  {
    id: 'sports',
    label: 'Sports',
    coverEmoji: '⚽',
    stickers: packStickers('sports', take(7, 20)),
  },
  {
    id: 'travel',
    label: 'Travel',
    coverEmoji: '✈️',
    stickers: packStickers('travel', take(8, 20)),
  },
  {
    id: 'weather',
    label: 'Weather',
    coverEmoji: '☀️',
    stickers: packStickers('weather', ['☀️', '🌤', '⛅', '🌥', '☁️', '🌦', '🌧', '⛈', '🌩', '🌨', '❄️', '☃️', '🌬', '💨', '🌪', '🌫', '🌈', '☔']),
  },
  {
    id: 'nature',
    label: 'Nature',
    coverEmoji: '🌿',
    stickers: packStickers('nature', take(4, 20)),
  },
  {
    id: 'gestures',
    label: 'Gestures',
    coverEmoji: '👋',
    stickers: packStickers('gestures', take(1, 24)),
  },
  {
    id: 'work',
    label: 'Work',
    coverEmoji: '💼',
    stickers: packStickers('work', ['💼', '📎', '📌', '📁', '📂', '🗂', '📅', '📆', '📝', '✏️', '🖊', '📊', '📈', '💻', '🖥', '⌨️', '🖱', '📧']),
  },
  {
    id: 'tech',
    label: 'Tech',
    coverEmoji: '📱',
    stickers: packStickers('tech', take(9, 20)),
  },
  {
    id: 'symbols',
    label: 'Symbols',
    coverEmoji: '✨',
    stickers: packStickers('symbols', ['✨', '⭐', '🌟', '💫', '🔥', '💯', '✅', '❌', '❗', '❓', '‼️', '⁉️', '💬', '👀', '🙏', '🤷', '🤦', '👌']),
  },
  {
    id: 'celebrate',
    label: 'Celebrate',
    coverEmoji: '🏆',
    stickers: packStickers('celebrate', ['🏆', '🥇', '🥈', '🥉', '🏅', '🎖', '🎯', '🎪', '🎭', '🎨', '🎬', '📸', '🎁', '🎉', '🎊', '🥳', '👏', '🙌']),
  },
];

export const BUNDLED_STICKER_PACK_BY_ID = Object.fromEntries(
  BUNDLED_STICKER_PACKS.map((p) => [p.id, p])
) as Record<string, BundledStickerPack>;
