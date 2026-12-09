// Génère les icônes PWA à partir du rendu 3D du Claude Roi.
// Usage : node scripts/gen-icons.mjs   (nécessite Playwright + Chromium)
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright'); // marche aussi avec un Playwright global
const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    const path = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(await readFile(path));
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`http://localhost:${port}/target.html`);
const png = await page.evaluate(async () => {
  const { thumbnail } = await import('./js/claude3d.js');
  return thumbnail({ h: 'crown', x: 'kingcape', e: 'happy' }, { w: 800, h: 1000, angle: 0.3 });
});

async function render(size, file, { maskable = false } = {}) {
  await page.setViewportSize({ width: size, height: size });
  const radius = maskable ? 0 : size * 0.22;
  const img = size * (maskable ? 0.7 : 0.86);
  await page.setContent(`<body style="margin:0;background:transparent">
    <div style="width:${size}px;height:${size}px;border-radius:${radius}px;display:grid;place-items:center;
      background:radial-gradient(circle at 50% 55%, #4a2e1f, #1b1410 70%)">
      <img src="${png}" style="height:${img}px"></div></body>`);
  await page.waitForTimeout(100);
  await page.screenshot({ path: join(root, 'icons', file), omitBackground: true });
}
await render(192, 'icon-192.png');
await render(512, 'icon-512.png');
await render(512, 'icon-maskable-512.png', { maskable: true });
await render(64, 'favicon-64.png');
await browser.close();
server.close();
console.log('Icônes générées.');
