import { Asset } from 'expo-asset';
import { readAsStringAsync, EncodingType } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

export const TILE_SIZE = 256;

/** Matches tile base so hairline gaps between pattern repeats are invisible. */
/**
 * Circle chat wallpaper — soft blue → teal-green (brand palette, not Telegram meadow).
 */
export const CHAT_WALLPAPER_GRADIENT = {
  top: '#e8f4fc',
  bottom: '#8ec4b8',
  diagonal: true,
  stops: [
    { offset: '0%', color: '#eef6fc' },
    { offset: '18%', color: '#dceef8' },
    { offset: '38%', color: '#c8e6f0' },
    { offset: '55%', color: '#b8e0d8' },
    { offset: '72%', color: '#a8d8cc' },
    { offset: '88%', color: '#98d0c0' },
    { offset: '100%', color: '#8ec4b8' },
  ],
  radials: [
    { id: 'chatWallBlue', cx: '12%', cy: '8%', r: '62%', color: '#229ED9', opacity: 0.14 },
    { id: 'chatWallTeal', cx: '88%', cy: '92%', r: '68%', color: '#34d399', opacity: 0.16 },
  ],
};
export const CHAT_TILE_BASE_COLOR = CHAT_WALLPAPER_GRADIENT.top;

/**
 * Dark chat wallpaper — same blue → teal-green flow as light, at low luminance + brand radials.
 */
export const CHAT_WALLPAPER_GRADIENT_DARK = {
  top: '#0e1219',
  bottom: '#0a1614',
  diagonal: true,
  stops: [
    { offset: '0%', color: '#0e1219' },
    { offset: '18%', color: '#0f141c' },
    { offset: '38%', color: '#101820' },
    { offset: '55%', color: '#0f1b19' },
    { offset: '72%', color: '#0e1917' },
    { offset: '88%', color: '#0c1715' },
    { offset: '100%', color: '#0a1614' },
  ],
  radials: [
    { id: 'chatWallBlue', cx: '12%', cy: '8%', r: '62%', color: '#229ED9', opacity: 0.22 },
    { id: 'chatWallTeal', cx: '88%', cy: '92%', r: '68%', color: '#34d399', opacity: 0.18 },
  ],
};
export const CHAT_TILE_DARK_BASE_COLOR = CHAT_WALLPAPER_GRADIENT_DARK.top;

export const CHAT_DOODLE_DARK_ASSET = require('./chatdoodle-dark.svg');

/** Used until the file loads, or if loading fails. */
export const FALLBACK_TILE_INNER_XML = `
  <rect width="256" height="256" fill="${CHAT_TILE_BASE_COLOR}"/>
`;

const DEFAULT_ASSET_MODULE = require('./chatdoodle.svg');

const cachedInnerByKey = new Map();

function extractInnerFromSvgDocument(raw) {
  const trimmed = String(raw).trim();
  const match = trimmed.match(/<svg\b[^>]*>([\s\S]*)<\/svg>\s*$/i);
  return match ? match[1].trim() : trimmed;
}

/** First ~8k is enough: viewBox lives on the opening <svg>. */
function parseViewBoxFromSvg(raw) {
  const head = String(raw).slice(0, 8000);
  const m = head.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
  if (!m) return null;
  const parts = m[1].trim().split(/[\s,]+/).map(parseFloat);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return null;
  const [minX, minY, width, height] = parts;
  if (width <= 0 || height <= 0) return null;
  return { minX, minY, width, height };
}

/**
 * After stripping <svg>, inner paths stay in viewBox user units (e.g. 0–192).
 * Without scaling they only cover part of a 256×256 pattern cell → big gutters.
 * Re-apply viewBox mapping: uniform scale (meet) + center inside the tile.
 * SVG applies transforms right-to-left: translate(-min) → scale(s) → translate(ox,oy).
 */
function wrapInnerToFillTile(inner, vb, tileSize) {
  /** Slight overscale hides sub-pixel gaps between pattern cells (RN / Web rasterization). */
  const BLEED = 1.002;
  const s = Math.min(tileSize / vb.width, tileSize / vb.height) * BLEED;
  const ox = (tileSize - vb.width * s) / 2;
  const oy = (tileSize - vb.height * s) / 2;
  const mx = -vb.minX;
  const my = -vb.minY;
  return `<g transform="translate(${ox.toFixed(4)},${oy.toFixed(4)}) scale(${s.toFixed(6)}) translate(${mx.toFixed(4)},${my.toFixed(4)})">${inner}</g>`;
}

function buildTileInnerFromRawSvg(raw) {
  const inner = extractInnerFromSvgDocument(raw);
  if (!inner) return FALLBACK_TILE_INNER_XML;
  const vb = parseViewBoxFromSvg(raw);
  if (!vb) return inner;
  return wrapInnerToFillTile(inner, vb, TILE_SIZE);
}

function assetCacheKey(assetModule) {
  if (typeof assetModule === 'number') return String(assetModule);
  return 'default';
}

/**
 * Reads bundled doodle SVG and returns markup that can sit inside <pattern>.
 */
export async function loadChatTileInnerXml(assetModule = DEFAULT_ASSET_MODULE) {
  const cacheKey = assetCacheKey(assetModule);
  if (!__DEV__ && cachedInnerByKey.has(cacheKey)) {
    return cachedInnerByKey.get(cacheKey) || FALLBACK_TILE_INNER_XML;
  }
  try {
    const asset = Asset.fromModule(assetModule);
    await asset.downloadAsync();
    const uri = asset.localUri || asset.uri;
    if (!uri) {
      if (!__DEV__) cachedInnerByKey.set(cacheKey, FALLBACK_TILE_INNER_XML);
      return FALLBACK_TILE_INNER_XML;
    }

    let raw;
    if (Platform.OS === 'web') {
      const res = await fetch(uri);
      if (!res.ok) throw new Error(`fetch ${res.status}`);
      raw = await res.text();
    } else {
      raw = await readAsStringAsync(uri, {
        encoding: EncodingType.UTF8,
      });
    }

    const resolved = buildTileInnerFromRawSvg(raw);
    if (!__DEV__) cachedInnerByKey.set(cacheKey, resolved);
    return resolved;
  } catch {
    if (!__DEV__) cachedInnerByKey.set(cacheKey, FALLBACK_TILE_INNER_XML);
    return FALLBACK_TILE_INNER_XML;
  }
}
