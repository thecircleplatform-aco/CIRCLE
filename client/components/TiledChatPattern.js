import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  CHAT_TILE_BASE_COLOR,
  FALLBACK_TILE_INNER_XML,
  TILE_SIZE,
  loadChatTileInnerXml,
} from '../assets/screen-backgrounds/loadTileInner';
import {
  DOODLE_PRIMARY_OPACITY,
  INK_ECHO_NUDGE,
  INK_ECHO_OPACITY,
} from '../assets/screen-backgrounds/wallpaperTuning';

const PATTERN_ID = 'circleChatDoodleTile';

/**
 * Fills the container with a grid of identical TILE_SIZE × TILE_SIZE tiles (never scaled).
 * Tile art comes from assets/screen-backgrounds/chatdoodle.svg
 */
export function TiledChatPattern({ baseColor = CHAT_TILE_BASE_COLOR, tileAssetModule }) {
  const { width, height } = useWindowDimensions();
  const [tileInner, setTileInner] = useState(FALLBACK_TILE_INNER_XML);

  useEffect(() => {
    let active = true;
    loadChatTileInnerXml(tileAssetModule).then((inner) => {
      if (active) setTileInner(inner);
    });
    return () => {
      active = false;
    };
  }, [tileAssetModule]);

  const xml = useMemo(() => {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const base = baseColor;
    const p = DOODLE_PRIMARY_OPACITY;
    const echo = INK_ECHO_OPACITY;
    const n = INK_ECHO_NUDGE;
    const echoRect =
      echo > 0
        ? `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${PATTERN_ID})" opacity="${echo}" transform="translate(${n},${n})" shape-rendering="optimizeSpeed" />`
        : '';
    /** Use numeric w/h (not %) so Android SvgXml paints full-bleed; legacy file read fixed in loadTileInner (expo-file-system/legacy). */
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <pattern id="${PATTERN_ID}" patternUnits="userSpaceOnUse" width="${TILE_SIZE}" height="${TILE_SIZE}">
      ${tileInner}
    </pattern>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" fill="${base}" />
  <rect x="0" y="0" width="${w}" height="${h}" fill="url(#${PATTERN_ID})" opacity="${p}" shape-rendering="optimizeSpeed" />
  ${echoRect}
</svg>`;
  }, [width, height, tileInner, baseColor]);

  return (
    <View style={[StyleSheet.absoluteFillObject, { pointerEvents: 'none' }]}>
      <SvgXml xml={xml} width={width} height={height} />
    </View>
  );
}
