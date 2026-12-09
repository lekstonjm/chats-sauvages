// Détection de l'icône Claude dans le flux caméra.
//
// Approche volontairement légère (pas de modèle de ML) : l'icône Claude est une
// étincelle orange « terre cuite » (~#D97757, teinte ≈ 15°). On réduit l'image à
// ~160 px de large, on garde les pixels dont la teinte/saturation/luminosité
// ressemblent à cet orange, puis on cherche la plus grosse tache connexe de forme
// raisonnable. Le joueur peut « calibrer » en touchant l'icône à l'écran pour
// adapter la couleur cible à sa caméra et à son écran.

export const DEFAULT_TARGET = { h: 15, s: 0.6, v: 0.85 };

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

export class ClaudeDetector {
  constructor({ width = 160, target = DEFAULT_TARGET } = {}) {
    this.width = width;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.hTol = 14;          // tolérance de teinte (degrés)
    this.minArea = 0.0015;   // fraction minimale de l'image
    this.maxArea = 0.6;
    this.setTarget(target);
  }

  setTarget(t) {
    this.target = { ...DEFAULT_TARGET, ...t };
    this.sMin = Math.max(0.28, this.target.s * 0.55);
    this.vMin = Math.max(0.25, this.target.v * 0.45);
  }

  _ensure(W, H) {
    if (this.W === W && this.H === H) return;
    this.W = W; this.H = H;
    this.canvas.width = W; this.canvas.height = H;
    this.mask = new Uint8Array(W * H);
    this.labels = new Int32Array(W * H);
    this.queue = new Int32Array(W * H);
  }

  /** Analyse une image (vidéo, canvas, img). Renvoie la meilleure tache trouvée. */
  detect(source, sw, sh) {
    if (!sw || !sh) return { found: false };
    const W = this.width, H = Math.max(1, Math.round((W * sh) / sw));
    this._ensure(W, H);
    this.ctx.drawImage(source, 0, 0, W, H);
    const data = this.ctx.getImageData(0, 0, W, H).data;
    this.lastData = data;

    const { mask, labels, queue } = this;
    const th = this.target.h, hTol = this.hTol;
    const vMin = this.vMin * 255, sMin = this.sMin;
    for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
      if (max < vMin) { mask[i] = 0; continue; }
      const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const d = max - min;
      if (d / max < sMin) { mask[i] = 0; continue; }
      let h;
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
      let dh = Math.abs(h - th); if (dh > 180) dh = 360 - dh;
      mask[i] = dh <= hTol ? 1 : 0;
    }

    // Composantes connexes (8-voisinage) par parcours en largeur.
    labels.fill(0);
    const total = W * H;
    const comps = [];
    let label = 0;
    for (let start = 0; start < total; start++) {
      if (!mask[start] || labels[start]) continue;
      label++;
      let qh = 0, qt = 0;
      queue[qt++] = start; labels[start] = label;
      let area = 0, sx = 0, sy = 0, minx = W, miny = H, maxx = 0, maxy = 0;
      while (qh < qt) {
        const idx = queue[qh++];
        const x = idx % W, y = (idx / W) | 0;
        area++; sx += x; sy += y;
        if (x < minx) minx = x; if (x > maxx) maxx = x;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy; if (ny < 0 || ny >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx; if (nx < 0 || nx >= W) continue;
            const n = ny * W + nx;
            if (mask[n] && !labels[n]) { labels[n] = label; queue[qt++] = n; }
          }
        }
      }
      if (area >= 2) comps.push({ area, sx, sy, minx, miny, maxx, maxy });
    }

    if (!comps.length) return { found: false };
    // La plus grosse tache, enrichie des petites taches voisines (les branches de
    // l'étincelle se séparent souvent une fois l'image réduite).
    comps.sort((a, b) => b.area - a.area);
    const best = { ...comps[0] };
    const reach = Math.max(2, 0.6 * Math.max(best.maxx - best.minx + 1, best.maxy - best.miny + 1));
    for (let i = 1; i < comps.length; i++) {
      const c = comps[i];
      const gx = Math.max(0, c.minx - best.maxx, best.minx - c.maxx);
      const gy = Math.max(0, c.miny - best.maxy, best.miny - c.maxy);
      if (gx > reach || gy > reach) continue;
      best.area += c.area; best.sx += c.sx; best.sy += c.sy;
      best.minx = Math.min(best.minx, c.minx); best.miny = Math.min(best.miny, c.miny);
      best.maxx = Math.max(best.maxx, c.maxx); best.maxy = Math.max(best.maxy, c.maxy);
    }
    const bw = best.maxx - best.minx + 1, bh = best.maxy - best.miny + 1;
    const ratio = best.area / total;
    const aspect = bw / bh;
    const fill = best.area / (bw * bh);
    const found = ratio >= this.minArea && ratio <= this.maxArea &&
      aspect > 0.4 && aspect < 2.5 && fill > 0.18;
    return {
      found,
      cx: (best.sx / best.area + 0.5) / W,
      cy: (best.sy / best.area + 0.5) / H,
      x: best.minx / W, y: best.miny / H, w: bw / W, h: bh / H,
      area: ratio, fill, aspect,
    };
  }

  /**
   * Couleur (HSV) de la dernière image analysée autour d'un point normalisé.
   * On prend le pixel le plus « vif » du voisinage, puis on moyenne ses voisins
   * de teinte proche : toucher à côté d'une branche de l'étincelle marche quand même.
   */
  sampleAt(nx, ny, radius = 4) {
    if (!this.lastData) return null;
    const { W, H } = this, d = this.lastData;
    const cx = Math.round(nx * W), cy = Math.round(ny * H);
    const px = [];
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const p = (y * W + x) * 4;
        px.push(rgbToHsv(d[p], d[p + 1], d[p + 2]));
      }
    }
    if (!px.length) return null;
    const best = px.reduce((a, b) => (b.s * b.v > a.s * a.v ? b : a));
    const near = px.filter((c) => {
      let dh = Math.abs(c.h - best.h); if (dh > 180) dh = 360 - dh;
      return dh < 10 && c.s > best.s * 0.7;
    });
    // moyenne circulaire de la teinte
    let hx = 0, hy = 0, s = 0, v = 0;
    for (const c of near) {
      hx += Math.cos((c.h * Math.PI) / 180); hy += Math.sin((c.h * Math.PI) / 180);
      s += c.s; v += c.v;
    }
    let h = (Math.atan2(hy, hx) * 180) / Math.PI; if (h < 0) h += 360;
    return { h, s: s / near.length, v: v / near.length };
  }
}
