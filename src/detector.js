// Détection d'objets colorés dans le flux caméra : icônes d'applications, tasses,
// livres, jouets… n'importe quelle tache de couleur vive, compacte, d'une taille
// raisonnable, peut cacher un chat sauvage.
//
// Pas de machine learning : l'image est réduite à ~160 px, on garde les pixels
// vifs (saturés et assez lumineux), puis on fait pousser des régions de teinte
// homogène. La meilleure région (taille, compacité, proximité du centre de
// l'image) est retenue, avec sa couleur et une éventuelle couleur secondaire.

export function rgbToHsv(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max / 255 };
}

const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

export class ColorDetector {
  constructor({ width = 160 } = {}) {
    this.width = width;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.sMin = 0.45;        // saturation minimale d'un pixel « vif »
    this.vMin = 0.3;         // luminosité minimale
    this.hueStep = 22;       // écart de teinte max entre pixels voisins d'une même région
    this.minArea = 0.004;    // fraction de l'image
    this.maxArea = 0.3;
  }

  _ensure(W, H) {
    if (this.W === W && this.H === H) return;
    this.W = W; this.H = H;
    this.canvas.width = W; this.canvas.height = H;
    const n = W * H;
    this.mask = new Uint8Array(n);
    this.hue = new Float32Array(n);
    this.sat = new Float32Array(n);
    this.val = new Float32Array(n);
    this.labels = new Int32Array(n);
    this.queue = new Int32Array(n);
  }

  /** Analyse une image (vidéo, canvas, img). */
  detect(source, sw, sh) {
    if (!sw || !sh) return { found: false };
    const W = this.width, H = Math.max(1, Math.round((W * sh) / sw));
    this._ensure(W, H);
    this.ctx.drawImage(source, 0, 0, W, H);
    const data = this.ctx.getImageData(0, 0, W, H).data;
    this.lastData = data;
    const { mask, hue, sat, val, labels, queue } = this;
    const vMin = this.vMin * 255;

    for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const d = max - min;
      if (max < vMin || d / max < this.sMin) { mask[i] = 0; continue; }
      let h;
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
      mask[i] = 1; hue[i] = h; sat[i] = d / max; val[i] = max / 255;
    }

    // Régions de teinte homogène (8-voisinage, croissance de proche en proche).
    labels.fill(0);
    const total = W * H;
    let best = null, label = 0;
    for (let start = 0; start < total; start++) {
      if (!mask[start] || labels[start]) continue;
      label++;
      let qh = 0, qt = 0;
      queue[qt++] = start; labels[start] = label;
      let area = 0, sx = 0, sy = 0, minx = W, miny = H, maxx = 0, maxy = 0, hx = 0, hy = 0, ss = 0, sv = 0;
      while (qh < qt) {
        const idx = queue[qh++];
        const x = idx % W, y = (idx / W) | 0;
        area++; sx += x; sy += y; ss += sat[idx]; sv += val[idx];
        const a = (hue[idx] * Math.PI) / 180; hx += Math.cos(a); hy += Math.sin(a);
        if (x < minx) minx = x; if (x > maxx) maxx = x;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy; if (ny < 0 || ny >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx; if (nx < 0 || nx >= W) continue;
            const n = ny * W + nx;
            if (mask[n] && !labels[n] && hueDist(hue[n], hue[idx]) <= this.hueStep) { labels[n] = label; queue[qt++] = n; }
          }
        }
      }
      const ratio = area / total;
      if (ratio < this.minArea || ratio > this.maxArea) continue;
      const bw = maxx - minx + 1, bh = maxy - miny + 1;
      const aspect = bw / bh, fill = area / (bw * bh);
      if (aspect < 0.4 || aspect > 2.5 || fill < 0.3) continue;
      // Score : les objets compacts, plutôt grands et proches du centre de l'image gagnent.
      const cx = sx / area / W, cy = sy / area / H;
      const center = 1 - Math.min(1, Math.hypot(cx - 0.5, cy - 0.5) * 1.6);
      const score = Math.sqrt(ratio) * fill * (0.35 + center);
      if (!best || score > best.score) {
        let h = (Math.atan2(hy, hx) * 180) / Math.PI; if (h < 0) h += 360;
        best = { score, label, area, ratio, minx, miny, maxx, maxy, cx, cy, fill, aspect, h, s: ss / area, v: sv / area };
      }
    }
    if (!best) return { found: false };

    // Couleur secondaire : autre teinte vive présente dans la boîte de l'objet (icône bicolore…).
    const bins = new Float32Array(12);
    let boxVivid = 0;
    for (let y = best.miny; y <= best.maxy; y++) {
      for (let x = best.minx; x <= best.maxx; x++) {
        const i = y * W + x;
        if (!mask[i] || hueDist(hue[i], best.h) < 40) continue;
        bins[Math.floor(hue[i] / 30) % 12]++;
        boxVivid++;
      }
    }
    let h2 = null;
    const boxArea = (best.maxx - best.minx + 1) * (best.maxy - best.miny + 1);
    if (boxVivid > boxArea * 0.12) {
      const k = bins.indexOf(Math.max(...bins));
      h2 = k * 30 + 15;
    }

    return {
      found: true,
      cx: best.cx + 0.5 / W, cy: best.cy + 0.5 / H,
      x: best.minx / W, y: best.miny / H,
      w: (best.maxx - best.minx + 1) / W, h: (best.maxy - best.miny + 1) / H,
      area: best.ratio, fill: best.fill, aspect: best.aspect,
      color: { h: best.h, s: best.s, v: best.v, h2 },
      label: best.label,
    };
  }
}
