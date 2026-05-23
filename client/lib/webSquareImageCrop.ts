/** Square crop math + canvas export for web admin uploads (crew avatars, etc.). */

export const SQUARE_CROP_ZOOM_MIN = 1;
export const SQUARE_CROP_ZOOM_MAX = 2.5;
export const SQUARE_CROP_PREVIEW_BOX = 280;

export function computeSquareCrop(
  iw: number,
  ih: number,
  zoom: number,
  focusX: number,
  focusY: number
): { originX: number; originY: number; side: number; scale: number } {
  const short = Math.min(iw, ih);
  const z = Math.min(SQUARE_CROP_ZOOM_MAX, Math.max(SQUARE_CROP_ZOOM_MIN, zoom));
  const side = Math.max(64, Math.min(short, short / z));
  const maxOx = Math.max(0, iw - side);
  const maxOy = Math.max(0, ih - side);
  const originX = maxOx * focusX;
  const originY = maxOy * focusY;
  const scale = SQUARE_CROP_PREVIEW_BOX / side;
  return { originX, originY, side, scale };
}

export function safeSquareCropForExport(
  iw: number,
  ih: number,
  zoom: number,
  focusX: number,
  focusY: number
): { originX: number; originY: number; side: number } {
  const { originX: ox0, originY: oy0, side: side0 } = computeSquareCrop(iw, ih, zoom, focusX, focusY);
  const maxDim = Math.min(iw, ih);
  let side = Math.max(64, Math.min(maxDim, side0));
  let originX = Math.min(Math.max(0, ox0), Math.max(0, iw - side));
  let originY = Math.min(Math.max(0, oy0), Math.max(0, ih - side));
  side = Math.min(side, iw - originX, ih - originY);
  side = Math.max(64, Math.min(side, maxDim));
  originX = Math.min(originX, Math.max(0, iw - side));
  originY = Math.min(originY, Math.max(0, ih - side));
  return { originX, originY, side };
}

export function loadWebImageSize(src: string): Promise<{ width: number; height: number }> {
  if (typeof Image === 'undefined') {
    return Promise.reject(new Error('Image loader unavailable'));
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for crop'));
    img.src = src;
  });
}

/** Renders a square JPEG blob from source URL + crop parameters. */
export async function exportSquareCroppedBlob(
  imageSrc: string,
  iw: number,
  ih: number,
  zoom: number,
  focusX: number,
  focusY: number,
  outputSize = 512
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('Crop export is only available on web');
  }
  const { originX, originY, side } = safeSquareCropForExport(iw, ih, zoom, focusX, focusY);
  const img = await loadImageElement(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, originX, originY, side, side, 0, 0, outputSize, outputSize);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Failed to export image'))),
      'image/jpeg',
      0.9
    );
  });
}

export function squareCropBlobToFile(blob: Blob, filename: string): File {
  return new File([blob], filename, { type: blob.type || 'image/jpeg' });
}
