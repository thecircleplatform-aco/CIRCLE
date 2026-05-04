import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';

import type { DropImageCanvasTransform } from './dropImageEditTypes';
import { DROP_IMAGE_ASPECT_PORTRAIT, DROP_IMAGE_ASPECT_SQUARE } from './dropsMediaSpec';

async function resolveLocalUri(sourceUri: string): Promise<string> {
  const u = sourceUri.trim();
  if (u.startsWith('file://') || u.startsWith('content://') || u.startsWith('asset://') || u.startsWith('ph://')) {
    return u;
  }
  const base = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!base) {
    throw new Error('No writable cache directory');
  }
  const dest = `${base}drop-edit-${Date.now()}.jpg`;
  const dl = await FileSystem.downloadAsync(u, dest);
  return dl.uri;
}

/** Target width:height after crop for Drops media spec. */
function targetAspect(editsCrop: DropImageCanvasTransform['crop']): number | null {
  if (editsCrop === 'square') return DROP_IMAGE_ASPECT_SQUARE;
  if (editsCrop === 'portrait') return DROP_IMAGE_ASPECT_PORTRAIT;
  return null;
}

function centerCropRect(imgW: number, imgH: number, ratio: number): ImageManipulator.Action {
  const imgRatio = imgW / imgH;
  let cw: number;
  let ch: number;
  if (imgRatio > ratio) {
    ch = imgH;
    cw = Math.round(ch * ratio);
  } else {
    cw = imgW;
    ch = Math.round(cw / ratio);
  }
  const ox = Math.max(0, Math.round((imgW - cw) / 2));
  const oy = Math.max(0, Math.round((imgH - ch) / 2));
  return { crop: { originX: ox, originY: oy, width: cw, height: ch } };
}

/**
 * Applies rotation + Drops aspect crop from editor state (native).
 * Ignores strokes/text/zoom overlays — use `features="transformsOnly"` in UI for quick compose.
 */
export async function exportDropImageWithEdits(
  sourceUri: string,
  edits: DropImageCanvasTransform
): Promise<{ uri: string; width: number; height: number }> {
  let uri = await resolveLocalUri(sourceUri);
  const actions: ImageManipulator.Action[] = [];
  const rot = ((edits.rotation % 360) + 360) % 360;
  if (rot !== 0) {
    actions.push({ rotate: rot });
  }
  const chain1 = await ImageManipulator.manipulateAsync(uri, actions, { compress: 1, format: ImageManipulator.SaveFormat.JPEG });
  uri = chain1.uri;
  let w = chain1.width;
  let h = chain1.height;
  const aspect = targetAspect(edits.crop);
  if (aspect != null && w > 0 && h > 0) {
    const crop = centerCropRect(w, h, aspect);
    const chain2 = await ImageManipulator.manipulateAsync(uri, [crop], {
      compress: 0.9,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    uri = chain2.uri;
    w = chain2.width;
    h = chain2.height;
    return { uri, width: w, height: h };
  }

  const out = await ImageManipulator.manipulateAsync(uri, [], {
    compress: 0.9,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return { uri: out.uri, width: out.width, height: out.height };
}
