import type { ImageSourcePropType } from 'react-native';

export type FaceStickerId = 'face-1' | 'face-2' | 'face-3' | 'face-4' | 'face-5' | 'face-6' | 'face-7' | 'face-8';

export type FaceStickerDef = {
  id: FaceStickerId;
  /** Primary display / match character */
  emoji: string;
  /** Metro asset module (use with uploadBundledGifFromModule) */
  module: number;
  source: ImageSourcePropType;
};

function stripEmojiVs(s: string): string {
  return s.replace(/\uFE0F/g, '');
}

const face01 = require('../assets/stickers/face/face-01.gif');
const face02 = require('../assets/stickers/face/face-02.gif');
const face03 = require('../assets/stickers/face/face-03.gif');
const face04 = require('../assets/stickers/face/face-04.gif');
const face05 = require('../assets/stickers/face/face-05.gif');
const face06 = require('../assets/stickers/face/face-06.gif');
const face07 = require('../assets/stickers/face/face-07.gif');
const face08 = require('../assets/stickers/face/face-08.gif');

export const FACE_STICKER_DEFS: ReadonlyArray<FaceStickerDef> = [
  { id: 'face-1', emoji: '😄', module: face01, source: face01 },
  { id: 'face-2', emoji: '😂', module: face02, source: face02 },
  { id: 'face-3', emoji: '😋', module: face03, source: face03 },
  { id: 'face-4', emoji: '😉', module: face04, source: face04 },
  { id: 'face-5', emoji: '🥺', module: face05, source: face05 },
  { id: 'face-6', emoji: '😒', module: face06, source: face06 },
  { id: 'face-7', emoji: '☹️', module: face07, source: face07 },
  { id: 'face-8', emoji: '🎉', module: face08, source: face08 },
];

const byId: Record<FaceStickerId, FaceStickerDef> = FACE_STICKER_DEFS.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<FaceStickerId, FaceStickerDef>
);

export function getFaceStickerById(id: FaceStickerId): FaceStickerDef {
  return byId[id];
}

function acceptedEmojiForms(emoji: string): string[] {
  const n = emoji.normalize('NFC');
  const s = stripEmojiVs(n);
  return [n, n + '\uFE0F', s, s + '\uFE0F'];
}

/**
 * If `text` is a lone message that should be sent as a face sticker GIF, returns its id; otherwise null.
 * Trims, applies NFC, and matches with/without U+FE0F (emoji presentation).
 */
export function normalizeFaceStickerKey(text: string): FaceStickerId | null {
  const t = text.trim().normalize('NFC');
  if (!t) return null;
  for (const def of FACE_STICKER_DEFS) {
    const forms = acceptedEmojiForms(def.emoji);
    if (forms.includes(t)) return def.id;
  }
  return null;
}
