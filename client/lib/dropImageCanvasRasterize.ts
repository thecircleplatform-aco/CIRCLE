import type { ImageStudioEdits } from './dropImageStudioTypes';

/** Native: full paint+raster pipeline not wired (needs SkGL / capture). Crop+rotate fallback used instead. */
export async function tryRasterizeStudioEdit(
  _sourceUri: string,
  _edits: ImageStudioEdits
): Promise<{ uri: string; width: number; height: number } | null> {
  return null;
}
