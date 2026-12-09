// Lecture de QR code dans le flux vidéo : BarcodeDetector natif si disponible
// (Chrome Android), sinon jsQR (iOS, Firefox…).
import jsQR from './vendor/jsqr.min.js';

export class QRScanner {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.native = null;
    this.ready = (async () => {
      try {
        if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
          this.native = new BarcodeDetector({ formats: ['qr_code'] });
        }
      } catch { /* repli sur jsQR */ }
    })();
  }

  /** Renvoie { data, cx, cy, w, h } (coordonnées normalisées à la vidéo) ou null. */
  async scan(video) {
    await this.ready;
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return null;
    let data, pts;
    if (this.native) {
      try {
        const r = await this.native.detect(video);
        if (!r.length) return null;
        data = r[0].rawValue;
        pts = r[0].cornerPoints.map((p) => ({ x: p.x / vw, y: p.y / vh }));
      } catch { this.native = null; return null; }
    } else {
      const W = Math.min(640, vw), H = Math.round((W * vh) / vw);
      if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
      this.ctx.drawImage(video, 0, 0, W, H);
      const img = this.ctx.getImageData(0, 0, W, H);
      const r = jsQR(img.data, W, H, { inversionAttempts: 'dontInvert' });
      if (!r) return null;
      data = r.data;
      const l = r.location;
      pts = [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner].map((p) => ({ x: p.x / W, y: p.y / H }));
    }
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
    return { data, cx: (minx + maxx) / 2, cy: (miny + maxy) / 2, w: maxx - minx, h: maxy - miny };
  }
}
