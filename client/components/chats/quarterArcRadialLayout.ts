export type RadialAnchorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

const PAD = 10;

type LayoutOpts = {
  itemSize: number;
  /** Min distance from anchor center to each icon center. */
  orbitRadius: number;
};

const DEFAULT_OPTS: LayoutOpts = {
  itemSize: 44,
  orbitRadius: 62,
};

/**
 * Quarter-circle fan for a top-right anchor (header avatar).
 * Screen angles: 0° = right, 90° = down, 180° = left.
 * Icons sweep from left of the avatar → down (into the chat list).
 */
export function quarterArcRadialSlots(
  anchor: RadialAnchorRect,
  count: number,
  winW: number,
  winH: number,
  partial?: Partial<LayoutOpts>
): { left: number; top: number }[] {
  if (count <= 0) return [];

  const { itemSize, orbitRadius } = { ...DEFAULT_OPTS, ...partial };
  const centerX = anchor.x + anchor.width / 2;
  const centerY = anchor.y + anchor.height / 2;
  const orbit = Math.max(orbitRadius, anchor.width * 0.85 + 28);

  // 180° (left) → 90° (down): quarter circle below-left of the avatar.
  const startDeg = 180;
  const endDeg = 90;
  const step = count === 1 ? 0 : (startDeg - endDeg) / (count - 1);

  const rawSlots = Array.from({ length: count }, (_, i) => {
    const deg = startDeg - step * i;
    const rad = (deg * Math.PI) / 180;
    const cx = centerX + Math.cos(rad) * orbit;
    const cy = centerY + Math.sin(rad) * orbit;
    return {
      left: cx - itemSize / 2,
      top: cy - itemSize / 2,
      right: cx + itemSize / 2,
      bottom: cy + itemSize / 2,
    };
  });

  const minLeft = Math.min(...rawSlots.map((s) => s.left));
  const maxRight = Math.max(...rawSlots.map((s) => s.right));
  const minTop = Math.min(...rawSlots.map((s) => s.top));
  const maxBottom = Math.max(...rawSlots.map((s) => s.bottom));

  let shiftX = 0;
  let shiftY = 0;
  if (minLeft < PAD) shiftX = PAD - minLeft;
  else if (maxRight > winW - PAD) shiftX = winW - PAD - maxRight;
  if (minTop < PAD) shiftY = PAD - minTop;
  else if (maxBottom > winH - PAD) shiftY = winH - PAD - maxBottom;

  return rawSlots.map((s) => ({
    left: s.left + shiftX,
    top: s.top + shiftY,
  }));
}
