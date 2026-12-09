// Partage d'un chat par QR code, sans serveur : le QR contient tout son génome.
// Format : <url>#c=CS1~<joueur>~<chat>~<nom>~<pseudo>~<génome>
// Le génome tient en 2 caractères par gène (un par allèle), dans l'ordre de LOCI.
import qrcode from 'qrcode-generator';
import { LOCI, repairGenome } from './cats/genetics.js';

const PREFIX = 'CS1';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const clean = (s, n = 20) => String(s || '').replace(/[~#]/g, '').trim().slice(0, n);

export function newId(len = 6) {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('');
}

export function encodeGenome(g) {
  let s = '';
  for (const l of LOCI) {
    const keys = l.type === 'disc' ? Object.keys(l.alleles) : null;
    for (const v of g[l.key]) {
      s += B64[l.type === 'disc' ? Math.max(0, keys.indexOf(v)) : Math.round(Math.min(1, Math.max(0, v)) * 63)];
    }
  }
  return s;
}

export function decodeGenome(s) {
  if (typeof s !== 'string') return null;
  const g = {};
  let i = 0;
  for (const l of LOCI) {
    if (i + 2 > s.length) break; // gènes ajoutés depuis : complétés par repairGenome
    const keys = l.type === 'disc' ? Object.keys(l.alleles) : null;
    const pair = [];
    for (let k = 0; k < 2; k++) {
      const n = B64.indexOf(s[i++]);
      if (n < 0) return null;
      if (l.type === 'disc') { if (n >= keys.length) return null; pair.push(keys[n]); } else pair.push(n / 63);
    }
    g[l.key] = pair;
  }
  repairGenome(g);
  return g;
}

/** Texte du QR : une URL vers le jeu (un appareil photo classique ouvre l'app). */
export function encodeCat({ playerId, catId, name, owner, genome }) {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  const payload = [PREFIX, playerId, catId, encodeURIComponent(clean(name)), encodeURIComponent(clean(owner)), encodeGenome(genome)].join('~');
  return `${base}#c=${payload}`;
}

/** Lit un QR. Renvoie { playerId, catId, name, owner, genome } ou null. */
export function decodeCat(text) {
  if (typeof text !== 'string') return null;
  const i = text.indexOf(PREFIX + '~');
  if (i < 0) return null;
  const p = text.slice(i).split('~');
  if (p.length < 6) return null;
  const [, playerId, catId, n, o, gs] = p;
  if (!/^[a-z0-9]{3,12}$/.test(playerId) || !/^[a-z0-9]{3,12}$/.test(catId)) return null;
  const genome = decodeGenome(gs);
  if (!genome) return null;
  let name, owner;
  try { name = clean(decodeURIComponent(n)); owner = clean(decodeURIComponent(o)); } catch { return null; }
  return { playerId, catId, genome, name: name || 'Minou', owner: owner || 'un·e inconnu·e' };
}

/** Dessine le QR code dans un canvas, avec une patte au centre. */
export function drawQR(canvas, text, size = 720) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount(), quiet = 3;
  const cell = Math.floor(size / (n + quiet * 2));
  const px = cell * (n + quiet * 2);
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#2a1030';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
  }
}
