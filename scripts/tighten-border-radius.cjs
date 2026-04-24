/**
 * Tighten StyleSheet border radii in client/ (pills 999 and true circles stay).
 * Run: node scripts/tighten-border-radius.cjs
 */
const fs = require('fs');
const path = require('path');

const CLIENT = path.join(__dirname, '../client');

/** Target radius; circles (w/2) are kept separately */
const T = (n) => {
  if (n >= 30) return 12; // 28,24 -> 12 for large non-circle UI
  const m = {
    28: 12,
    24: 12,
    22: 10,
    21: 10,
    20: 10,
    19: 10,
    18: 10,
    17: 10,
    16: 10,
    15: 8,
    14: 8,
    13: 8,
    12: 8,
    11: 7,
    10: 7,
    9: 6,
    8: 6,
    7: 5,
  };
  return m[n] != null ? m[n] : null;
};

/** width W + height W + borderRadius W/2 in the same local context = keep (circle) */
function isSquareCircleContext(ctx, radius) {
  const w = radius * 2;
  if (radius < 2 || w > 200) return false;
  const hasW = new RegExp(String.raw`width:\s*${w}`).test(ctx);
  const hasH = new RegExp(String.raw`height:\s*${w}`).test(ctx);
  const hasR = new RegExp(String.raw`borderRadius:\s*${radius}`).test(ctx);
  return hasW && hasH && hasR;
}

function processLine(i, lines) {
  const line = lines[i];
  if (!/borderRadius:\s*\d+/.test(line)) return line;
  if (/999/.test(line)) return line;
  if (/skeleton|Skeleton|AnimatedAuthGrid|passwordMeter|commandMenuDot|errorGlyph|radioDot|140|130|160/.test(line))
    return line;

  const m = line.match(/borderRadius:\s*(\d+)/);
  if (!m) return line;
  const n = +m[1];
  if (n >= 100) return line;

  const ctx = lines.slice(Math.max(0, i - 8), i + 1).join('\n');
  if (isSquareCircleContext(ctx, 18) && n === 18) return line;
  if (isSquareCircleContext(ctx, 20) && n === 20) return line;
  if (isSquareCircleContext(ctx, 24) && n === 24) return line;
  if (isSquareCircleContext(ctx, 26) && n === 26) return line;
  if (isSquareCircleContext(ctx, 28) && n === 28) return line;
  if (n === 20 && (ctx.includes('micCircle') || ctx.includes('sendCircle'))) return line;

  const t = n >= 30 && n < 100 ? 12 : T(n);
  if (t == null) return line;
  return line.replace(/(borderRadius:\s*)\d+/, `$1${t}`);
}

function walkFile(fp) {
  const s = fs.readFileSync(fp, 'utf8');
  if (!/borderRadius/.test(s)) return 0;
  const lines = s.split(/\r?\n/);
  const next = lines.map((_, i) => processLine(i, lines));
  const out = next.join('\n');
  if (out === s) return 0;
  fs.writeFileSync(fp, out, 'utf8');
  return 1;
}

function walkDir(dir) {
  let c = 0;
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === '.expo') continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) c += walkDir(p);
    else if (/\.(tsx|ts|jsx|js)$/.test(name) && !name.endsWith('.d.ts') && !name.startsWith('tighten-')) c += walkFile(p);
  }
  return c;
}

const n = walkDir(CLIENT);
console.log('OK: updated files count', n, '(0 means already applied or no changes)');
