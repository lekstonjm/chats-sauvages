// Génère les icônes PWA (PNG) à partir du dessin SVG du Claude Roi.
// Usage : node scripts/gen-icons.mjs   (nécessite Playwright + Chromium)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { MONSTERS, monsterSVG } from '../js/monsters.js';

const { chromium } = createRequire(import.meta.url)('playwright'); // marche aussi avec un Playwright global
const root = fileURLToPath(new URL('..', import.meta.url));
const m = MONSTERS.find((x) => x.id === 'roi');
const inner = monsterSVG(m);

// Icône SVG (favicon) : monstre sur fond rond.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" rx="112" fill="#2a201a"/>
<circle cx="256" cy="280" r="200" fill="#3a2519"/>
<g transform="translate(96 40) scale(1.6)">${inner.replace(/^<svg[^>]*>/, '<svg x="0" y="0" width="200" height="260" viewBox="0 -50 200 260">')}</g>
</svg>`;
writeFileSync(root + 'icons/icon.svg', svg);

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(size, file, maskable) {
  const pad = maskable ? 0.2 : 0;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:${maskable ? '#2a201a' : 'transparent'}">
    <div style="width:${size}px;height:${size}px;display:grid;place-items:center">
      <img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}" style="width:${size * (1 - pad)}px">
    </div></body></html>`);
  await page.screenshot({ path: root + 'icons/' + file, omitBackground: !maskable });
}
await render(192, 'icon-192.png');
await render(512, 'icon-512.png');
await render(512, 'icon-maskable-512.png', true);
await browser.close();
console.log('Icônes générées.');
