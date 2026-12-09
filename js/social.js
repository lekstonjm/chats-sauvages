// Partage de son Claude par QR code, sans serveur : le QR contient toute la
// description du Claude (pièces, nom, propriétaire, identifiant).
import qrcode from './vendor/qrcode.min.js';
import { genomeKey, genomeFromKey, normalizeGenome } from './claude3d.js';

const PREFIX = 'CM1';

const clean = (s, n = 20) => String(s || '').replace(/[~#]/g, '').trim().slice(0, n);

export function newId() {
  const a = new Uint8Array(5);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('');
}

/** Texte du QR : une URL vers le jeu, pour qu'un appareil photo classique ouvre l'app. */
export function encodeClaude(me) {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  const payload = [PREFIX, genomeKey(normalizeGenome(me.genome)), me.id, clean(me.name), clean(me.owner)]
    .map((v, i) => (i > 2 ? encodeURIComponent(v) : v)).join('~');
  return `${base}#c=${payload}`;
}

/** Lit un QR (URL ou texte brut). Renvoie { id, name, owner, genome } ou null. */
export function decodeClaude(text) {
  if (typeof text !== 'string') return null;
  const i = text.indexOf(PREFIX + '~');
  if (i < 0) return null;
  const parts = text.slice(i).split('~');
  if (parts.length < 5) return null;
  const genome = genomeFromKey(parts[1]);
  const id = parts[2];
  if (!genome || !/^[a-z0-9]{3,12}$/.test(id)) return null;
  let name, owner;
  try { name = clean(decodeURIComponent(parts[3])); owner = clean(decodeURIComponent(parts[4])); } catch { return null; }
  return { id, genome, name: name || 'Claude mystère', owner: owner || 'un·e inconnu·e' };
}

/** Dessine le QR code dans un canvas, avec une image (le Claude) au centre. */
export function drawQR(canvas, text, centerImg, size = 600) {
  const qr = qrcode(0, 'H'); // correction d'erreur maximale : l'image centrale ne gêne pas la lecture
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount(), quiet = 3;
  const cell = Math.floor(size / (n + quiet * 2));
  const px = cell * (n + quiet * 2);
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#2b1810';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
    }
  }
  if (centerImg) {
    const s = px * 0.24, x = (px - s) / 2, y = (px - s) / 2;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(x - cell, y - cell, s + 2 * cell, s + 2 * cell, cell * 2);
    ctx.fill();
    const ratio = centerImg.naturalHeight / centerImg.naturalWidth || 1.25;
    const iw = s / ratio;
    ctx.drawImage(centerImg, x + (s - iw) / 2, y, iw, s);
  }
}
