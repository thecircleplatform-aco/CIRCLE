/**
 * Windows-friendly wrapper: `npm run android:apk` from `client/`.
 * Output: `android/app/build/outputs/apk/release/app-release.apk`
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const androidDir = path.join(__dirname, '..', 'android');
const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');

if (!fs.existsSync(gradlew)) {
  console.error('Missing android/gradlew. Run from client/ after prebuild.');
  process.exit(1);
}

const clientRoot = path.join(__dirname, '..');
spawnSync(process.execPath, [path.join(__dirname, 'ensure-realtimekit-android-strings.mjs')], {
  cwd: clientRoot,
  stdio: 'inherit',
});

const api = (process.env.EXPO_PUBLIC_CIRCLE_API_URL || '').trim();
const forceLocal = (process.env.EXPO_PUBLIC_FORCE_LOCAL_API || '').trim();
if (api) {
  console.log(`[android:apk] API target: ${api}`);
  console.log(`[android:apk] FORCE_LOCAL_API=${forceLocal || '(unset)'}`);
} else {
  console.warn('[android:apk] EXPO_PUBLIC_CIRCLE_API_URL unset — app.config.js default applies.');
}

const gradleOpts = {
  cwd: androidDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env },
};

if (process.argv.includes('--clean')) {
  console.log('[android:apk] Gradle clean');
  const clean = spawnSync(gradlew, ['clean', '--no-daemon'], gradleOpts);
  if ((clean.status ?? 1) !== 0) process.exit(clean.status ?? 1);
}

console.log('[android:apk] Gradle assembleRelease');
const r = spawnSync(gradlew, ['assembleRelease', '--no-daemon'], gradleOpts);
process.exit(r.status ?? 1);
