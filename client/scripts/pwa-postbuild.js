const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');
const publicDir = path.join(projectRoot, 'public');

const requiredPublicFiles = ['manifest.webmanifest', 'sw.js', 'circle-icon.svg'];

for (const fileName of requiredPublicFiles) {
  const src = path.join(publicDir, fileName);
  const dest = path.join(distDir, fileName);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required PWA asset: ${src}`);
  }
  fs.copyFileSync(src, dest);
}

const indexPath = path.join(distDir, 'index.html');
if (!fs.existsSync(indexPath)) {
  throw new Error(`Missing web output file: ${indexPath}`);
}

const injection = [
  '<link rel="manifest" href="/manifest.webmanifest">',
].join('');

let html = fs.readFileSync(indexPath, 'utf8');
if (!html.includes('manifest.webmanifest')) {
  html = html.replace('</head>', `${injection}</head>`);
}
fs.writeFileSync(indexPath, html);

console.log('PWA postbuild complete');
