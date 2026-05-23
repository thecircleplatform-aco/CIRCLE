/**
 * @cloudflare/realtimekit-react-native references @string/blob_provider_authority
 * but does not ship res/values/strings.xml. Release AAPT linking fails without it.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const valuesDir = path.join(
  __dirname,
  '..',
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
const xml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="blob_provider_authority">com.cloudflare.realtimekit.blob_provider</string>
</resources>
`;

if (!fs.existsSync(path.join(__dirname, '..', 'node_modules', '@cloudflare', 'realtimekit-react-native'))) {
  console.warn('[ensure-realtimekit-android-strings] @cloudflare/realtimekit-react-native not installed; skip.');
  process.exit(0);
}

fs.mkdirSync(valuesDir, { recursive: true });
const prev = fs.existsSync(stringsFile) ? fs.readFileSync(stringsFile, 'utf8') : '';
if (prev !== xml) {
  fs.writeFileSync(stringsFile, xml, 'utf8');
  console.log('[ensure-realtimekit-android-strings] wrote', stringsFile);
} else {
  console.log('[ensure-realtimekit-android-strings] ok');
}
