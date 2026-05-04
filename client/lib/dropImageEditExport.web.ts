import type { DropImageCanvasTransform } from './dropImageEditTypes';
import { DROP_IMAGE_ASPECT_PORTRAIT, DROP_IMAGE_ASPECT_SQUARE } from './dropsMediaSpec';

function targetAspect(editsCrop: DropImageCanvasTransform['crop']): number | null {
  if (editsCrop === 'square') return DROP_IMAGE_ASPECT_SQUARE;
  if (editsCrop === 'portrait') return DROP_IMAGE_ASPECT_PORTRAIT;
  return null;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function centerCropSize(nw: number, nh: number, ratio: number): { sx: number; sy: number; sw: number; sh: number } {
  const ir = nw / nh;
  let sw: number;
  let sh: number;
  if (ir > ratio) {
    sh = nh;
    sw = sh * ratio;
  } else {
    sw = nw;
    sh = sw / ratio;
  }
  const sx = Math.max(0, (nw - sw) / 2);
  const sy = Math.max(0, (nh - sh) / 2);
  return { sx, sy, sw, sh };
}

/**
 * Applies rotation + aspect crop using Canvas (web / PWA).
 */
export async function exportDropImageWithEdits(
  sourceUri: string,
  edits: DropImageCanvasTransform
): Promise<{ uri: string; width: number; height: number }> {
  const img = await loadHtmlImage(sourceUri);
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const rot = ((edits.rotation % 360) + 360) % 360;
  if (rot === 0 || rot === 180) {
    canvas.width = w;
    canvas.height = h;
  } else if (rot === 90 || rot === 270) {
    canvas.width = h;
    canvas.height = w;
  } else {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2);

  let outW = canvas.width;
  let outH = canvas.height;
  const aspect = targetAspect(edits.crop);
  let outCanvas = canvas;
  if (aspect != null && outW > 0 && outH > 0) {
    const { sx, sy, sw, sh } = centerCropSize(outW, outH, aspect);
    const c2 = document.createElement('canvas');
    c2.width = Math.round(sw);
    c2.height = Math.round(sh);
    const c2x = c2.getContext('2d');
    if (!c2x) throw new Error('Canvas unavailable');
    c2x.drawImage(canvas, sx, sy, sw, sh, 0, 0, c2.width, c2.height);
    outCanvas = c2;
    outW = c2.width;
    outH = c2.height;
  }

  const dataUrl = outCanvas.toDataURL('image/jpeg', 0.9);
  return { uri: dataUrl, width: outW, height: outH };
}
