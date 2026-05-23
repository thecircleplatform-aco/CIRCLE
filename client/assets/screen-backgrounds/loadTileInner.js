import { Asset } from 'expo-asset';
import { readAsStringAsync, EncodingType } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

export const TILE_SIZE = 256;

/** Matches tile base so hairline gaps between pattern repeats are invisible. */
/**
 * Light chat wallpaper — soft Telegram-style wash in Circle brand blue (#229ED9 family).
 * `top` is the solid fallback; `bottom` is used for the vertical SVG gradient under doodles.
 */
export const CHAT_WALLPAPER_GRADIENT = {
  top: '#EBF7FD',
  bottom: '#D6EBF7',
};
export const CHAT_TILE_BASE_COLOR = CHAT_WALLPAPER_GRADIENT.top;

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
