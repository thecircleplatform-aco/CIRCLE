import { useWindowDimensions } from 'react-native';

export const YOU_HOME_PAD_H = 16;
export const YOU_HOME_GRID_GAP = 8;

/** Four tiles in one row (mockup). */
export function useYouHomeTileWidth(horizontalPad = YOU_HOME_PAD_H) {
  const { width: windowW } = useWindowDimensions();
  const contentW = Math.max(0, windowW - horizontalPad * 2);
  const tileW = Math.floor((contentW - YOU_HOME_GRID_GAP * 3) / 4);
  return { tileW, gap: YOU_HOME_GRID_GAP };
}
