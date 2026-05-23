/**
 * @cloudflare/realtimekit-react-native references @string/blob_provider_authority
 * but does not ship res/values/strings.xml (release AAPT fails without this).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.join(__dirname, '..');
const valuesDir = path.join(
  clientRoot,
  'node_modules',
  '@cloudflare',
  'realtimekit-react-native',
  'android',
  'src',
  'main',
  'res',
  'values'
);
const stringsFile = path.join(valuesDir, 'strings.xml');

let authority = 'com.anonymous.circle.blob_provider';
try {
  const appStrings = fs.readFileSync(
    path.join(clientRoot, 'android', 'app', 'src', 'main', 'res', 'values', 'strings.xml'),
    'utf8'
  );
  const m = appStrings.match(/name="blob_provider_authority">([^<]+)</);
  if (m?.[1]) authority = m[1].trim();
} catch {
  /* use default */
}

fs.mkdirSync(valuesDir, { recursive: true });
const xml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="blob_provider_authority">${authority}</string>
</resources>
`;
if (!fs.existsSync(stringsFile) || fs.readFileSync(stringsFile, 'utf8') !== xml) {
  fs.writeFileSync(stringsFile, xml, 'utf8');
  console.log(`[patch-cloudflare-android] wrote ${stringsFile}`);
} else {
  console.log('[patch-cloudflare-android] strings.xml already present');
}
