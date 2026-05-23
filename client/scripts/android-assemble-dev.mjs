/**
 * Debug dev-client APK. Set EXPO_PUBLIC_* before running (android-dev-fly.ps1 does this).
 * Output: android/app/build/outputs/apk/debug/app-debug.apk
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const androidDir = path.join(__dirname, '..', 'android');
const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');

if (!fs.existsSync(gradlew)) {
  console.error('Missing android/gradlew. Run `npx expo prebuild --platform android` from client/.');
  process.exit(1);
}

const clientRoot = path.join(__dirname, '..');
const api = (process.env.EXPO_PUBLIC_CIRCLE_API_URL || '').trim();
if (api) {
  console.log(`[android:apk:dev] API target: ${api}`);
} else {
  console.warn('[android:apk:dev] EXPO_PUBLIC_CIRCLE_API_URL unset — app.config.js default applies.');
}

// Gradle embeds the JS bundle during assembleDebug (see debuggableVariants in app/build.gradle).
const r = spawnSync(gradlew, ['assembleDebug', '--no-daemon'], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env },
});
process.exit(r.status ?? 1);
