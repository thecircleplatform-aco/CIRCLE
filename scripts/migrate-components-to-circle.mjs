/**
 * Migrate *.component.json → *.circle in devkit bundle + workspace.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { toCircleDoc } from './circle-module-defaults.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const BUNDLE = path.join(ROOT, 'Studio', 'devkit', 'bundle', 'components');
const WORKSPACE = path.join(ROOT, 'Studio', 'workspace', 'components');
const REGISTRY = JSON.parse(fs.readFileSync(path.join(BUNDLE, 'registry.json'), 'utf8'));

function migrateDir(dir) {
  let count = 0;
  for (const sec of REGISTRY.sections || []) {
    const secDir = path.join(dir, sec.id);
    if (!fs.existsSync(secDir)) continue;
    for (const id of sec.components || []) {
      const legacyPath = path.join(secDir, `${id}.component.json`);
      const circlePath = path.join(secDir, `${id}.circle`);
      let doc;
      if (fs.existsSync(circlePath)) {
        doc = JSON.parse(fs.readFileSync(circlePath, 'utf8'));
      } else if (fs.existsSync(legacyPath)) {
        doc = toCircleDoc(JSON.parse(fs.readFileSync(legacyPath, 'utf8')), id, sec.id);
      } else {
        doc = toCircleDoc({}, id, sec.id);
      }
      fs.writeFileSync(circlePath, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
      count += 1;
    }
  }
  return count;
}

const bundleCount = migrateDir(BUNDLE);
fs.mkdirSync(WORKSPACE, { recursive: true });
const wsCount = migrateDir(WORKSPACE);

REGISTRY.version = '0.2.0';
REGISTRY.fileExt = '.circle';
fs.writeFileSync(path.join(BUNDLE, 'registry.json'), `${JSON.stringify(REGISTRY, null, 2)}\n`, 'utf8');

console.log(`[migrate-components-to-circle] bundle=${bundleCount} workspace=${wsCount}`);
