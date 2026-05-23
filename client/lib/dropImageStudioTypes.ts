import type { DropImageCropMode } from './dropImageEditTypes';

export type PaintTool = 'pen' | 'blur' | 'highlight';

/** One continuous stroke in editor frame coordinates (matches preview overlay). */
export type PaintStroke = {
  points: { x: number; y: number }[];
  color: string;
  size: number;
  tool: PaintTool;
};

/** Relative tone tweaks in percent-ish units (-40 … +40 typical). Applied on raster export / web preview. */
export type ToneAdjustments = {
  brightness: number;
  contrast: number;
  saturation: number;
  /** Warm (+) / cool (−) via sepia & hue-rotate on web export. */
  warmth?: number;
  /** Global hue shift in degrees. */
  hue?: number;
};

export function toneAdjustmentsFilter(tone: ToneAdjustments): string {
  const warm = tone.warmth ?? 0;
  const sepia = warm > 0 ? Math.min(40, warm) : 0;
  const coolRotate = warm < 0 ? warm * 0.8 : 0;
  const hue = tone.hue ?? 0;
  return [
    `brightness(${100 + tone.brightness}%)`,
    `contrast(${100 + tone.contrast}%)`,
    `saturate(${100 + tone.saturation}%)`,
    sepia > 0 ? `sepia(${sepia}%)` : '',
    coolRotate !== 0 ? `hue-rotate(${coolRotate}deg)` : '',
    hue !== 0 ? `hue-rotate(${hue}deg)` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Full Circle studio payload (persist + raster pipe). Legacy `stroke.d` SVG paths removed. */
export type ImageStudioEdits = {
  crop: DropImageCropMode;
  rotation: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  strokes: PaintStroke[];
  textOverlay: string;
  textX: number;
  textY: number;
  emoji: string;
  emojiX: number;
  emojiY: number;
  tone: ToneAdjustments;
  /** Preview frame size when strokes were authored (maps to export pixels). */
  frameWidth: number;
  frameHeight: number;
  /** Used for text overlay color on export. */
  textColor: string;
};

export const DEFAULT_TONE: ToneAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  hue: 0,
};
