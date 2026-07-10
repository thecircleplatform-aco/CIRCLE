export type BubbleAnchorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BubbleSide = 'incoming' | 'outgoing';

const REACTION_BAR_W = 392;
const REACTION_BAR_H = 54;
const MENU_MIN_W = 216;
const MENU_MAX_W = 300;
const EDGE = 10;
const SAFE_TOP = 8;
const SAFE_BOTTOM = 16;
const FOOTER_PROXIMITY = 28;

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function safeAreaBottom(winH: number, bottomInset: number): number {
  return winH - SAFE_BOTTOM - Math.max(0, bottomInset);
}

/** Keep popover vertically hugging the bubble; shift up when near the footer/composer. */
function layoutPopoverTopNearBubble(
  rect: BubbleAnchorRect,
  totalH: number,
  winH: number,
  bottomInset: number,
  gap = 10
): number {
  const safeMaxY = safeAreaBottom(winH, bottomInset);
  const maxTop = Math.max(SAFE_TOP, safeMaxY - totalH);
  const bubbleBottom = rect.y + rect.height;
  const nearFooter = bubbleBottom > safeMaxY - FOOTER_PROXIMITY;

  let top = rect.y + Math.max(0, (rect.height - totalH) / 2);

  if (nearFooter || top + totalH > safeMaxY) {
    top = bubbleBottom - totalH;
  }
  if (top + totalH > safeMaxY) {
    top = rect.y - totalH - gap;
  }
  if (top < SAFE_TOP && nearFooter) {
    top = Math.max(SAFE_TOP, bubbleBottom - totalH);
  }

  return clamp(top, SAFE_TOP, maxTop);
}

/**
 * When the popover cannot fit beside the bubble (had to center horizontally),
 * place it below the bubble if possible, else above — never straight on top.
 */
function layoutPopoverTopBelowOrAbove(
  rect: BubbleAnchorRect,
  totalH: number,
  winH: number,
  bottomInset: number,
  gap = 10
): number {
  const safeMaxY = safeAreaBottom(winH, bottomInset);
  const maxTop = Math.max(SAFE_TOP, safeMaxY - totalH);
  const bubbleBottom = rect.y + rect.height;

  const below = bubbleBottom + gap;
  if (below + totalH <= safeMaxY) {
    return clamp(below, SAFE_TOP, maxTop);
  }
  const above = rect.y - totalH - gap;
  if (above >= SAFE_TOP) {
    return clamp(above, SAFE_TOP, maxTop);
  }
  return layoutPopoverTopNearBubble(rect, totalH, winH, bottomInset, gap);
}

/** Reaction strip — centered on bubble, above preferred, else below; never off-screen. */
export function layoutReactionBarNearBubble(
  rect: BubbleAnchorRect,
  winW: number,
  winH: number
): { left: number; top: number; width: number; height: number } {
  const width = REACTION_BAR_W;
  const height = REACTION_BAR_H;
  let left = rect.x + rect.width / 2 - width / 2;
  left = clamp(left, EDGE, winW - width - EDGE);

  const above = rect.y - height - 10;
  const below = rect.y + rect.height + 10;
  let top =
    above >= SAFE_TOP ? above : below <= winH - height - SAFE_BOTTOM ? below : above;
  top = clamp(top, SAFE_TOP, winH - height - SAFE_BOTTOM);

  return { left, top, width, height };
}

/** Action menu — hug bubble on the inward side (toward screen center), with fallbacks. */
export function layoutActionMenuNearBubble(
  rect: BubbleAnchorRect,
  side: BubbleSide,
  winW: number,
  winH: number,
  menuHeight: number
): { left: number; top: number } {
  const menuW = MENU_MAX_W;
  const gap = 8;

  let left =
    side === 'incoming'
      ? rect.x + rect.width + gap
      : rect.x - menuW - gap;

  if (left < EDGE) {
    left = clamp(rect.x + rect.width / 2 - menuW / 2, EDGE, winW - menuW - EDGE);
  }
  if (left + menuW > winW - EDGE) {
    left = clamp(rect.x + rect.width / 2 - menuW / 2, EDGE, winW - menuW - EDGE);
  }

  let top = rect.y + 6;
  top = clamp(top, SAFE_TOP, winH - menuHeight - SAFE_BOTTOM);

  return { left, top };
}

const POPOVER_WIDTH = 220;
const POPOVER_TAB_H = 40;
const POPOVER_REACTION_STRIP_H = 48;
const REACTION_RAIL_W = 200;

/** Tabbed toolbox — beside the bubble (inward side), vertically centered, no overlap. */
export function layoutMessagePopoverNearBubble(
  rect: BubbleAnchorRect,
  side: BubbleSide,
  winW: number,
  winH: number,
  bodyHeight: number,
  bottomInset = 0,
  topStackHeight = 0
): { left: number; top: number; width: number } {
  const width = Math.min(POPOVER_WIDTH, winW - EDGE * 2);
  const totalH = POPOVER_TAB_H + bodyHeight + Math.max(0, topStackHeight);
  const gap = 10;

  let besideBubble = true;
  let left =
    side === 'incoming' ? rect.x + rect.width + gap : rect.x - width - gap;

  if (left < EDGE || left + width > winW - EDGE) {
    left =
      side === 'incoming' ? rect.x - width - gap : rect.x + rect.width + gap;
  }
  if (left < EDGE || left + width > winW - EDGE) {
    // No room on either side — center horizontally and stack below/above the bubble.
    left = clamp(rect.x + rect.width / 2 - width / 2, EDGE, winW - width - EDGE);
    besideBubble = false;
  }

  const top = besideBubble
    ? layoutPopoverTopNearBubble(rect, totalH, winH, bottomInset, gap)
    : layoutPopoverTopBelowOrAbove(rect, totalH, winH, bottomInset, gap);

  return { left, top, width };
}

/** Quick reactions — opposite side of toolbox, vertically centered on bubble. */
export function layoutReactionRailBesideBubble(
  rect: BubbleAnchorRect,
  side: BubbleSide,
  winW: number,
  winH: number,
  bottomInset = 0
): { left: number; top: number; width: number; height: number } {
  const height = POPOVER_REACTION_STRIP_H;
  const width = Math.min(REACTION_RAIL_W, winW - EDGE * 2);
  const gap = 10;
  const safeMaxY = safeAreaBottom(winH, bottomInset);
  const maxTop = Math.max(SAFE_TOP, safeMaxY - height);

  let left =
    side === 'incoming' ? rect.x - width - gap : rect.x + rect.width + gap;

  if (left < EDGE || left + width > winW - EDGE) {
    left = clamp(rect.x + rect.width / 2 - width / 2, EDGE, winW - width - EDGE);
    let top = rect.y - height - gap;
    const bubbleBottom = rect.y + rect.height;
    if (top < SAFE_TOP || bubbleBottom > safeMaxY - FOOTER_PROXIMITY) {
      top = bubbleBottom - height;
    }
    if (top + height > safeMaxY) {
      top = rect.y - height - gap;
    }
    top = clamp(top, SAFE_TOP, maxTop);
    return { left, top, width, height };
  }

  let top = rect.y + rect.height / 2 - height / 2;
  const bubbleBottom = rect.y + rect.height;
  if (bubbleBottom > safeMaxY - FOOTER_PROXIMITY || top + height > safeMaxY) {
    top = bubbleBottom - height;
  }
  if (top + height > safeMaxY) {
    top = rect.y - height - gap;
  }
  top = clamp(top, SAFE_TOP, maxTop);

  return { left, top, width, height };
}

export { POPOVER_TAB_H, POPOVER_REACTION_STRIP_H };

const STACK_GAP = 8;
const HIGHLIGHT_PAD = 5;

/** Telegram twin cards: reactions above bubble, action menu below; bubble gets a lift halo. */
export function layoutTelegramPopoverStack(
  rect: BubbleAnchorRect,
  _side: BubbleSide,
  winW: number,
  winH: number,
  reactionBarH: number,
  menuHeight: number
): {
  highlight: BubbleAnchorRect;
  reactions: { left: number; top: number; width: number; height: number } | null;
  menu: { left: number; top: number; width: number; height: number };
} {
  const highlight: BubbleAnchorRect = {
    x: rect.x - HIGHLIGHT_PAD,
    y: rect.y - HIGHLIGHT_PAD,
    width: rect.width + HIGHLIGHT_PAD * 2,
    height: rect.height + HIGHLIGHT_PAD * 2,
  };

  const reactionW = Math.min(360, winW - EDGE * 2);
  const menuW = clamp(Math.max(MENU_MIN_W, rect.width + 24), MENU_MIN_W, MENU_MAX_W);

  let reactionsTop = rect.y - reactionBarH - STACK_GAP;
  const reactionsAbove = reactionBarH <= 0 || reactionsTop >= SAFE_TOP;
  if (reactionBarH > 0 && !reactionsAbove) {
    reactionsTop = rect.y + rect.height + STACK_GAP;
  }
  if (reactionBarH > 0) {
    reactionsTop = clamp(reactionsTop, SAFE_TOP, winH - reactionBarH - SAFE_BOTTOM);
  }

  let menuTop = reactionsAbove
    ? rect.y + rect.height + STACK_GAP
    : reactionsTop + reactionBarH + STACK_GAP;
  if (menuTop + menuHeight > winH - SAFE_BOTTOM) {
    menuTop = rect.y - STACK_GAP - menuHeight;
  }
  menuTop = clamp(menuTop, SAFE_TOP, winH - menuHeight - SAFE_BOTTOM);

  const reactionsLeft = clamp(rect.x + rect.width / 2 - reactionW / 2, EDGE, winW - reactionW - EDGE);
  const menuLeft = clamp(rect.x + rect.width / 2 - menuW / 2, EDGE, winW - menuW - EDGE);

  return {
    highlight,
    reactions:
      reactionBarH > 0
        ? { left: reactionsLeft, top: reactionsTop, width: reactionW, height: reactionBarH }
        : null,
    menu: { left: menuLeft, top: menuTop, width: menuW, height: menuHeight },
  };
}
