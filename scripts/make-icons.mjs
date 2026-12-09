// Génère les icônes PNG de la PWA à partir de public/icons/icon.svg.
// Usage : npm run icons   (nécessite Playwright + Chromium)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright'); // marche aussi avec un Playwright global
const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const svg = readFileSync(dir + 'icon.svg', 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [size, file, pad] of [[192, 'icon-192.png', 0], [512, 'icon-512.png', 0], [512, 'icon-maskable-512.png', 0.1]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:#1d1530"><img style="width:${size * (1 - 2 * pad)}px;margin:${size * pad}px" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}"></body>`);
  await page.screenshot({ path: dir + file });
}
await browser.close();
console.log('Icônes générées.');
