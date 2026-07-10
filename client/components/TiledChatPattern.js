import { useCallback, useEffect, useMemo, useState } from 'react';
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
 * Fills the container with TILE_SIZE tiles. Size comes from **`onLayout` of this view** so the doodle
 * always matches the real column width (fixes side gutters where `useWindowDimensions` ≠ flex layout).
 */
/**
 * @param {object} [props]
 * @param {string} [props.baseColor]
 * @param {{ top: string, bottom: string, diagonal?: boolean, stops?: { offset: string, color: string }[], radials?: { id: string, cx: string, cy: string, r: string, color: string, opacity: number }[] }} [props.baseGradient]
 */

function buildWallpaperGradDefs(w, h, baseGradient) {
  if (!baseGradient?.top && !baseGradient?.stops?.length) return { defs: '', hasBase: false };

  const x2 = baseGradient.diagonal ? w : 0;
  const y2 = h;
  const stopLines =
    baseGradient.stops?.length > 0
      ? baseGradient.stops
          .map((s) => `<stop offset="${s.offset}" stop-color="${s.color}" />`)
          .join('\n    ')
      : `<stop offset="0%" stop-color="${baseGradient.top}" />
    <stop offset="100%" stop-color="${baseGradient.bottom}" />`;

  const linear = `<linearGradient id="chatWallBase" x1="0" y1="0" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse">
    ${stopLines}
  </linearGradient>`;

  const radials = (baseGradient.radials ?? [])
    .map(
      (r) => `<radialGradient id="${r.id}" cx="${r.cx}" cy="${r.cy}" r="${r.r}" gradientUnits="objectBoundingBox">
    <stop offset="0%" stop-color="${r.color}" stop-opacity="${r.opacity}" />
    <stop offset="100%" stop-color="${r.color}" stop-opacity="0" />
  </radialGradient>`
    )
    .join('\n  ');

  return { defs: `${linear}\n  ${radials}`.trim(), hasBase: true };
}
export function TiledChatPattern({
  baseColor = CHAT_TILE_BASE_COLOR,
  baseGradient,
  tileAssetModule,
  doodleOpacity = DOODLE_PRIMARY_OPACITY,
}) {
  const win = useWindowDimensions();
  const [box, setBox] = useState(() => ({
    width: Math.max(1, Math.round(win.width)),
    height: Math.max(1, Math.round(win.height)),
  }));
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

  const onLayout = useCallback((e) => {
    const { width: lw, height: lh } = e.nativeEvent.layout;
    if (!(lw >= 1 && lh >= 1)) return;
    const nw = Math.round(lw);
    const nh = Math.round(lh);
    setBox((prev) => (prev.width !== nw || prev.height !== nh ? { width: nw, height: nh } : prev));
  }, []);

  const xml = useMemo(() => {
    const w = Math.max(1, box.width);
    const h = Math.max(1, box.height);
    const base = baseColor;
    const p = doodleOpacity;
    const echo = INK_ECHO_OPACITY;
    const n = INK_ECHO_NUDGE;
    const { defs: gradDefs, hasBase: hasGrad } = buildWallpaperGradDefs(w, h, baseGradient);
    const baseFill = hasGrad ? 'url(#chatWallBase)' : base;
    const radialLayers = (baseGradient?.radials ?? [])
      .map((r) => `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${r.id})" />`)
      .join('\n  ');
    const echoRect =
      echo > 0
        ? `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${PATTERN_ID})" opacity="${echo}" transform="translate(${n},${n})" shape-rendering="optimizeSpeed" />`
        : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    ${gradDefs}
    <pattern id="${PATTERN_ID}" patternUnits="userSpaceOnUse" width="${TILE_SIZE}" height="${TILE_SIZE}">
      ${tileInner}
    </pattern>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" fill="${baseFill}" />
  ${radialLayers}
  <rect x="0" y="0" width="${w}" height="${h}" fill="url(#${PATTERN_ID})" opacity="${p}" shape-rendering="optimizeSpeed" />
  ${echoRect}
</svg>`;
  }, [box.width, box.height, tileInner, baseColor, baseGradient, doodleOpacity]);

  return (
    <View
      style={[StyleSheet.absoluteFillObject, { pointerEvents: 'none' }]}
      onLayout={onLayout}
    >
      <SvgXml xml={xml} width={Math.max(1, box.width)} height={Math.max(1, box.height)} />
    </View>
  );
}
