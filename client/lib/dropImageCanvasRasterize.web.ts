import type { ImageStudioEdits, PaintStroke } from './dropImageStudioTypes';
import { exportDropImageWithEdits } from './dropImageEditExport.web';

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function toneFilter(tone: ImageStudioEdits['tone']): string {
  const { brightness, contrast, saturation } = tone;
  return `brightness(${100 + brightness}%) contrast(${100 + contrast}%) saturate(${100 + saturation}%)`;
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: PaintStroke, sx: number, sy: number) {
  const pts = stroke.points;
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x * sx, pts[0]!.y * sy);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i]!.x * sx, pts[i]!.y * sy);
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.globalAlpha = 1;
  if (stroke.tool === 'pen') {
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(1, stroke.size * Math.min(sx, sy));
    ctx.shadowBlur = 0;
    ctx.stroke();
  } else if (stroke.tool === 'highlight') {
    ctx.strokeStyle = 'rgba(252, 211, 77, 0.42)';
    ctx.lineWidth = Math.max(6, stroke.size * 4 * Math.min(sx, sy));
    ctx.shadowBlur = 0;
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(8, stroke.size * 6 * Math.min(sx, sy));
    ctx.shadowBlur = Math.max(12, 22 * Math.min(sx, sy));
    ctx.shadowColor = 'rgba(255, 255, 255, 0.35)';
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
  }
}

/**
 * Applies crop + rotation + tone + strokes + text on web canvas (JPEG data URL output).
 */
export async function tryRasterizeStudioEdit(
  sourceUri: string,
  edits: ImageStudioEdits
): Promise<{ uri: string; width: number; height: number } | null> {
  const fw = edits.frameWidth;
  const fh = edits.frameHeight;
  if (!(fw > 8) || !(fh > 8)) return null;

  const base = await exportDropImageWithEdits(sourceUri, {
    crop: edits.crop,
    rotation: edits.rotation,
  });
  const bw = base.width;
  const bh = base.height;
  if (!(bw > 0) || !(bh > 0)) return null;

  const sx = bw / fw;
  const sy = bh / fh;

  const canvas = document.createElement('canvas');
  canvas.width = bw;
  canvas.height = bh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const imgBase = await loadHtmlImage(base.uri);
  ctx.filter = toneFilter(edits.tone);
  ctx.drawImage(imgBase, 0, 0, bw, bh);
  ctx.filter = 'none';

  ctx.globalCompositeOperation = 'source-over';

  for (const s of edits.strokes) {
    drawStroke(ctx, s, sx, sy);
  }

  ctx.globalAlpha = 1;
  const fontPx = Math.max(14, 24 * Math.min(sx, sy));
  ctx.font = `800 ${fontPx}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = edits.textColor;
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = Math.max(1, 3 * Math.min(sx, sy));
  const tx = edits.textX * sx;
  const ty = edits.textY * sy;
  ctx.strokeText(edits.textOverlay, tx, ty + fontPx * 0.85);
  ctx.fillText(edits.textOverlay, tx, ty + fontPx * 0.85);

  const emojiPx = Math.max(20, 34 * Math.min(sx, sy));
  ctx.font = `${emojiPx}px system-ui, sans-serif`;
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = Math.max(1, 2 * Math.min(sx, sy));
  const ex = edits.emojiX * sx;
  const ey = edits.emojiY * sy;
  ctx.strokeText(edits.emoji, ex, ey + emojiPx * 0.82);
  ctx.fillText(edits.emoji, ex, ey + emojiPx * 0.82);

  return { uri: canvas.toDataURL('image/jpeg', 0.92), width: bw, height: bh };
}
