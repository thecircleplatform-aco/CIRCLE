export type DropImageCropMode = 'free' | 'square' | 'portrait';

/** Subset persisted with posts / used by export pipeline. */
export type DropImageCanvasTransform = {
  crop: DropImageCropMode;
  rotation: number;
};
