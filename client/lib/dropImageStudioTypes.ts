import type { DropImageCropMode } from './dropImageEditTypes';

export type PaintTool = 'pen' | 'blur' | 'highlight';

/** One continuous stroke in editor frame coordinates (matches preview overlay). */
export type PaintStroke = {
  points: { x: number; y: number }[];
  color: string;
  size: number;
  tool: PaintTool;
};

/** Relative tone tweaks in percent-ish units (-40 … +40 typical). Applied on raster export / web preview.T */
export type ToneAdjustments = {
  brightness: number;
  contrast: number;
  saturation: number;
};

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

export const DEFAULT_TONE: ToneAdjustments = { brightness: 0, contrast: 0, saturation: 0 };
