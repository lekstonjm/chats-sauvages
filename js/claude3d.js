// Claude 3D : un personnage inspiré de l'étincelle (branches irrégulières, terre cuite),
// assemblé à partir de pièces interchangeables. Un « génome » = indices de pièces :
//   { c: couleur, h: chapeau, f: visage, x: accessoire, e: yeux, m: bouche }
// Le même génome sert aux Claude sauvages, au Claude du joueur et au QR code.
import * as THREE from './vendor/three.min.js';

const R = 0.85;       // rayon du cœur
const RZ = 0.72;      // profondeur du cœur (légèrement aplati)
const INK = '#2b1810';
const MODEL_WIDTH = 3.4; // largeur approximative du modèle (unités) : sert à la mise à l'échelle

/* ------------------------------------------------------------------ Matériaux */

const gradientMap = (() => {
  const t = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const mats = new Map();
function toon(color, opts = {}) {
  const key = 't' + color + JSON.stringify(opts);
  if (!mats.has(key)) mats.set(key, new THREE.MeshToonMaterial({ color, gradientMap, ...opts }));
  return mats.get(key);
}
function flat(color, opts = {}) {
  const key = 'b' + color + JSON.stringify(opts);
  if (!mats.has(key)) mats.set(key, new THREE.MeshBasicMaterial({ color, ...opts }));
  return mats.get(key);
}
// Contour « cartoon » : coque inversée extrudée le long des normales.
const OUTLINE = new THREE.ShaderMaterial({
  uniforms: { t: { value: 0.03 } },
  vertexShader: 'uniform float t; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * t, 1.0); }',
  fragmentShader: 'void main(){ gl_FragColor = vec4(0.17, 0.09, 0.06, 1.0); }',
  side: THREE.BackSide,
});

/** Ajoute un mesh. o = { p:[x,y,z], r:[x,y,z], s:nombre|[x,y,z], outline:bool } */
function add(parent, geo, material, o = {}) {
  const m = new THREE.Mesh(geo, material);
  if (o.p) m.position.set(...o.p);
  if (o.r) m.rotation.set(...o.r);
  if (o.s !== undefined) Array.isArray(o.s) ? m.scale.set(...o.s) : m.scale.setScalar(o.s);
  if (o.outline) m.add(new THREE.Mesh(geo, OUTLINE));
  parent.add(m);
  return m;
}
const G = {
  sphere: (r, ws = 24, hs = 16, ...a) => new THREE.SphereGeometry(r, ws, hs, ...a),
  cyl: (rt, rb, h, s = 24, ...a) => new THREE.CylinderGeometry(rt, rb, h, s, ...a),
  cone: (r, h, s = 24) => new THREE.ConeGeometry(r, h, s),
  torus: (r, t, rs = 10, ts = 32, arc) => new THREE.TorusGeometry(r, t, rs, ts, arc),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
};

/* ------------------------------------------------------------------ Corps */

function rng(seed) { // mulberry32 : même forme d'étincelle pour tous les Claude
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rayGeometry(len, r0, r1) {
  const pts = [new THREE.Vector2(0.001, 0), new THREE.Vector2(r0, 0), new THREE.Vector2(r0 * 0.92, len * 0.35)];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.001, r1 * Math.cos(a)), len - r1 + r1 * Math.sin(a)));
  }
  return new THREE.LatheGeometry(pts, 16);
}

const RAYS = (() => {
  const rand = rng(1207);
  const n = 12, out = [];
  for (let i = 0; i < n; i++) {
    out.push({
      a: (i / n) * Math.PI * 2 + Math.PI / n + (rand() - 0.5) * 0.16,
      len: 1.3 + rand() * 0.38,
      r0: 0.19 + rand() * 0.07,
      r1: 0.07 + rand() * 0.035,
      tilt: (rand() - 0.5) * 0.5,
    });
  }
  return out.map((r) => ({ ...r, geo: rayGeometry(r.len, r.r0, r.r1) }));
})();

function buildBody(root, color) {
  const core = add(root, G.sphere(R, 40, 28), toon(color.body), { s: [1, 1, RZ / R], outline: true });
  core.name = 'core';
  for (const r of RAYS) {
    const pivot = new THREE.Group();
    pivot.rotation.z = r.a - Math.PI / 2;
    const inner = new THREE.Group();
    inner.rotation.x = r.tilt;
    pivot.add(inner);
    add(inner, r.geo, toon(color.ray), { outline: true, p: [0, 0, -0.08] });
    root.add(pivot);
  }
}

/* ------------------------------------------------------------------ Visage */

// Profondeur de la surface (coque du cœur, ou drap du fantôme) en (x, y).
function surfZ(shell, x, y) { return shell.rz * Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (shell.r * shell.r))); }
const EYE_Y = 0.1, EYE_X = 0.27;

export const EYES = [
  { id: 'normal', name: 'Classiques', build(g, s) {
    for (const sx of [-1, 1]) {
      const x = sx * EYE_X, z = surfZ(s, x, EYE_Y);
      add(g, G.sphere(0.1), flat(INK), { p: [x, EYE_Y, z - 0.01], s: [0.85, 1.15, 0.45] });
      add(g, G.sphere(0.035, 12, 8), flat('#ffffff'), { p: [x + 0.035, EYE_Y + 0.05, z + 0.035] });
    }
  } },
  { id: 'determined', name: 'Déterminés', build(g, s) {
    for (const sx of [-1, 1]) {
      const x = sx * EYE_X, z = surfZ(s, x, EYE_Y);
      add(g, G.sphere(0.1), flat(INK), { p: [x, EYE_Y - 0.01, z - 0.01], s: [0.95, 0.75, 0.45] });
      add(g, G.sphere(0.03, 12, 8), flat('#ffffff'), { p: [x + 0.03, EYE_Y + 0.02, z + 0.035] });
      add(g, G.box(0.19, 0.04, 0.04), flat(INK), { p: [x, EYE_Y + 0.15, surfZ(s, x, EYE_Y + 0.15) + 0.01], r: [0, 0, -sx * 0.4] });
    }
  } },
  { id: 'happy', name: 'Joyeux', build(g, s) {
    for (const sx of [-1, 1]) {
      const x = sx * EYE_X;
      add(g, G.torus(0.075, 0.022, 8, 16, Math.PI), flat(INK), { p: [x, EYE_Y - 0.03, surfZ(s, x, EYE_Y) + 0.01] });
    }
  } },
  { id: 'square', name: 'Robotiques', build(g, s) {
    for (const sx of [-1, 1]) {
      const x = sx * EYE_X, z = surfZ(s, x, EYE_Y);
      add(g, G.box(0.19, 0.14, 0.05), flat('#29e0ff'), { p: [x, EYE_Y, z] });
      add(g, G.box(0.05, 0.04, 0.02), flat('#ffffff'), { p: [x - 0.04, EYE_Y + 0.03, z + 0.03] });
    }
  } },
  { id: 'big', name: 'Grands ovales', build(g, s) {
    for (const sx of [-1, 1]) {
      const x = sx * EYE_X, z = surfZ(s, x, EYE_Y);
      add(g, G.sphere(0.12), flat(INK), { p: [x, EYE_Y, z - 0.01], s: [0.9, 1.35, 0.4] });
    }
  } },
];

export const MOUTHS = [
  { id: 'smile', name: 'Sourire', build(g, s) {
    add(g, G.torus(0.11, 0.022, 8, 20, Math.PI), flat(INK), { p: [0, -0.1, surfZ(s, 0, -0.12) - 0.005], r: [0, 0, Math.PI] });
  } },
  { id: 'smirk', name: 'En coin', build(g, s) {
    add(g, G.torus(0.1, 0.022, 8, 20, Math.PI), flat(INK), { p: [0.04, -0.11, surfZ(s, 0.04, -0.12) - 0.005], r: [0, 0, Math.PI + 0.3], s: [0.9, 0.7, 1] });
  } },
  { id: 'o', name: 'Étonné', build(g, s) {
    add(g, G.sphere(0.065), flat(INK), { p: [0, -0.17, surfZ(s, 0, -0.17) - 0.005], s: [1, 1.3, 0.4] });
  } },
  { id: 'none', name: 'Aucune', build() {} },
];

function cheeks(g, s) {
  for (const sx of [-1, 1]) {
    const x = sx * 0.48, y = -0.08;
    add(g, G.sphere(0.09, 16, 10), flat('#ff8f8f', { transparent: true, opacity: 0.7 }), { p: [x, y, surfZ(s, x, y) - 0.01], s: [1.3, 0.7, 0.3], r: [0, sx * 0.55, 0] });
  }
}

/* ------------------------------------------------------------------ Couleurs */

export const COLORS = [
  { id: 'terracotta', name: 'Terre cuite', body: '#d97757', ray: '#c96442' },
  { id: 'robot', name: 'Métal', body: '#b9c2cc', ray: '#8e99a5' },
  { id: 'rose', name: 'Rose', body: '#f19bb5', ray: '#d9799a' },
  { id: 'menthe', name: 'Menthe', body: '#7fd1ae', ray: '#5bb38f' },
  { id: 'bleu', name: 'Bleu', body: '#6fa8ff', ray: '#4f86d9' },
  { id: 'violet', name: 'Violet', body: '#b48cf0', ray: '#9068d0' },
  { id: 'or', name: 'Or', body: '#f2c230', ray: '#cf9f12' },
  { id: 'nuit', name: 'Nuit', body: '#5a5a72', ray: '#40405a' },
  { id: 'pale', name: 'Pâle', body: '#e8a593', ray: '#d0806b' },
];

/* ------------------------------------------------------------------ Chapeaux */

const shellScale = [1, 1, RZ / R];
const hemi = (r, thetaLen) => G.sphere(r, 36, 18, 0, Math.PI * 2, 0, thetaLen);
const ringXZ = (r, t) => ({ geo: G.torus(r, t, 10, 40), r: [Math.PI / 2, 0, 0], s: [1, RZ / R, 1] });

export const HATS = [
  { id: 'none', name: 'Aucun', build() {} },
  { id: 'pirate', name: 'Tricorne', build(g) {
    add(g, G.cyl(0.8, 1.25, 0.3, 3), toon('#1d1d1f'), { p: [0, 0.76, 0], r: [0.25, 0, 0], outline: true });
    add(g, hemi(0.6, Math.PI / 2), toon('#1d1d1f'), { p: [0, 0.82, 0] });
    add(g, G.sphere(0.1, 16, 12), flat('#ffffff'), { p: [0, 1.08, 0.5] });
    for (const a of [-0.7, 0.7]) add(g, G.box(0.22, 0.04, 0.03), flat('#ffffff'), { p: [0, 0.95, 0.56], r: [-0.4, 0, a] });
  } },
  { id: 'cowboy', name: 'Cowboy', build(g) {
    add(g, G.cyl(1.3, 1.3, 0.05, 40), toon('#8b5a2b'), { p: [0, 0.62, 0], s: [1, 1, 0.85], outline: true });
    add(g, G.cyl(0.5, 0.62, 0.55, 32), toon('#8b5a2b'), { p: [0, 0.92, 0], s: [1, 1, 0.85], outline: true });
    add(g, G.cyl(0.625, 0.63, 0.1, 32), toon('#5a3a1a'), { p: [0, 0.71, 0], s: [1, 1, 0.85] });
  } },
  { id: 'chef', name: 'Toque', build(g) {
    add(g, G.cyl(0.62, 0.6, 0.42, 32), toon('#ffffff'), { p: [0, 0.82, 0], outline: true });
    for (const [x, y, z] of [[-0.32, 1.12, 0], [0.32, 1.12, 0], [0, 1.14, 0.28], [0, 1.14, -0.28], [0, 1.32, 0]]) {
      add(g, G.sphere(0.36), toon('#ffffff'), { p: [x, y, z], outline: true });
    }
  } },
  { id: 'cap', name: 'Casquette', build(g) {
    add(g, hemi(R + 0.035, Math.PI / 2), toon('#2b7bd6'), { p: [0, 0.12, 0], s: shellScale, outline: true });
    add(g, G.cyl(0.48, 0.48, 0.04, 24, 1, false, -Math.PI / 2, Math.PI), toon('#1f5fa8'), { p: [0, 0.5, 0.32], r: [0.12, 0, 0], outline: true });
    add(g, G.sphere(0.07, 12, 8), toon('#1f5fa8'), { p: [0, 0.98, 0] });
  } },
  { id: 'mortarboard', name: 'Diplômé', build(g) {
    add(g, G.cyl(0.6, 0.62, 0.28, 24), toon('#2a2a2a'), { p: [0, 0.74, 0], outline: true });
    const pv = new THREE.Group(); pv.position.y = 0.9; pv.rotation.x = 0.35; g.add(pv);
    add(pv, G.box(1.45, 0.06, 1.45), toon('#222222'), { r: [0, Math.PI / 4, 0], outline: true });
    add(pv, G.sphere(0.06, 12, 8), toon('#f2c230'), { p: [0, 0.05, 0] });
    add(pv, G.cyl(0.015, 0.015, 0.5, 6), toon('#f2c230'), { p: [0.95, -0.25, 0.15] });
    add(pv, G.sphere(0.06, 12, 8), toon('#f2c230'), { p: [0.95, -0.5, 0.15] });
  } },
  { id: 'wizard', name: 'Sorcier', build(g) {
    add(g, G.cyl(1.2, 1.2, 0.06, 40), toon('#2c3a99'), { p: [0, 0.62, 0], s: [1, 1, 0.85], outline: true });
    const pv = new THREE.Group(); pv.position.y = 0.62; pv.rotation.z = 0.18; g.add(pv);
    add(pv, G.cone(0.68, 1.8, 32), toon('#3b4cc0'), { p: [0, 0.9, 0], outline: true });
    for (const p of [[0, 0.7, 0.45], [-0.26, 0.35, 0.52], [0.2, 1.2, 0.25]]) add(pv, new THREE.OctahedronGeometry(0.09), flat('#ffd34d'), { p });
  } },
  { id: 'viking', name: 'Viking', build(g) {
    add(g, hemi(R + 0.04, 1.25), toon('#9aa3ad'), { p: [0, 0, 0], s: shellScale, outline: true });
    const ring = ringXZ(0.86, 0.06); add(g, ring.geo, toon('#7b838c'), { p: [0, 0.27, 0], r: ring.r, s: ring.s });
    add(g, G.cone(0.15, 0.75, 16), toon('#f5ecd0'), { p: [-0.78, 0.78, 0], r: [0, 0, 0.75], outline: true });
    add(g, G.cone(0.15, 0.75, 16), toon('#f5ecd0'), { p: [0.78, 0.78, 0], r: [0, 0, -0.75], outline: true });
  } },
  { id: 'santa', name: 'Père Noël', build(g) {
    const ring = ringXZ(0.62, 0.16); add(g, ring.geo, toon('#ffffff'), { p: [0, 0.56, 0], r: ring.r, s: ring.s, outline: true });
    const pv = new THREE.Group(); pv.position.y = 0.62; pv.rotation.z = -0.55; g.add(pv);
    add(pv, G.cone(0.6, 1.2, 32), toon('#d62828'), { p: [0, 0.6, 0], outline: true });
    add(pv, G.sphere(0.17), toon('#ffffff'), { p: [0, 1.25, 0], outline: true });
  } },
  { id: 'crown', name: 'Couronne', build(g) {
    const gold = toon('#f2c230', { side: THREE.DoubleSide });
    add(g, G.cyl(0.56, 0.5, 0.35, 32, 1, true), gold, { p: [0, 0.86, 0] });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      add(g, G.cone(0.09, 0.3, 12), gold, { p: [Math.sin(a) * 0.55, 1.18, Math.cos(a) * 0.55] });
    }
    add(g, G.sphere(0.075, 16, 10), toon('#e53950'), { p: [0, 0.86, 0.56] });
    add(g, G.sphere(0.05, 12, 8), toon('#3a7bd5'), { p: [-0.36, 0.86, 0.43] });
    add(g, G.sphere(0.05, 12, 8), toon('#3a7bd5'), { p: [0.36, 0.86, 0.43] });
  } },
  { id: 'ninja', name: 'Ninja', build(g) {
    const black = toon('#26262b');
    add(g, G.sphere(R + 0.015, 40, 16, 0, Math.PI * 2, 0, 1.3), black, { s: shellScale });
    add(g, G.sphere(R + 0.015, 40, 16, 0, Math.PI * 2, 1.72, Math.PI - 1.72), black, { s: shellScale });
    const ring = ringXZ(0.83, 0.035); add(g, ring.geo, toon('#dd3333'), { p: [0, 0.24, 0], r: ring.r, s: ring.s });
    add(g, G.box(0.08, 0.5, 0.04), toon('#dd3333'), { p: [0.78, 0.05, -0.35], r: [0, 0, 0.5] });
    add(g, G.box(0.08, 0.45, 0.04), toon('#dd3333'), { p: [0.86, 0.12, -0.25], r: [0, 0, 1.1] });
  } },
  { id: 'helmet', name: 'Astronaute', build(g) {
    add(g, G.sphere(1.3, 40, 28), new THREE.MeshPhongMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.22, shininess: 120, depthWrite: false }));
    add(g, G.torus(0.42, 0.03, 8, 24, 1.2), flat('#ffffff', { transparent: true, opacity: 0.8 }), { p: [-0.35, 0.55, 1.1], r: [0, -0.3, 1.9] });
    const ring = ringXZ(0.8, 0.12); add(g, ring.geo, toon('#e0e6ee'), { p: [0, -1.02, 0], r: ring.r, s: [1, 1, 1], outline: true });
    add(g, G.cyl(0.025, 0.025, 0.4, 8), toon('#bbbbbb'), { p: [0, 1.48, 0] });
    add(g, G.sphere(0.08, 12, 8), flat('#ff5252'), { p: [0, 1.7, 0] });
  } },
  { id: 'unicorn', name: 'Licorne', build(g) {
    add(g, G.cone(0.15, 0.85, 24), toon('#ffd86b'), { p: [0, 1.15, 0.12], r: [0.18, 0, 0], outline: true });
    for (const sx of [-1, 1]) add(g, G.cone(0.12, 0.28, 12), toon('#f7b6cf'), { p: [sx * 0.45, 0.82, 0], r: [0, 0, -sx * 0.4] });
    const rainbow = ['#ff6b6b', '#ffb84d', '#ffe14d', '#6bd66b', '#5aa9e6', '#b07be6'];
    rainbow.forEach((c, i) => {
      const a = ((100 + i * 24) * Math.PI) / 180;
      add(g, G.sphere(0.19, 16, 10), toon(c), { p: [Math.cos(a) * 0.82, Math.sin(a) * 0.82, -0.25] });
    });
  } },
  { id: 'frog', name: 'Grenouille', build(g) {
    const w = 2.1, green = toon('#5bb35b', { side: THREE.DoubleSide });
    add(g, G.sphere(R + 0.08, 40, 28, Math.PI / 2 + w / 2, Math.PI * 2 - w), green, { s: [1, 1, 0.9] });
    for (const sx of [-1, 1]) {
      add(g, G.sphere(0.28), toon('#5bb35b'), { p: [sx * 0.38, 0.8, 0.1], outline: true });
      add(g, G.sphere(0.17), flat('#ffffff'), { p: [sx * 0.38, 0.85, 0.3] });
      add(g, G.sphere(0.09, 12, 8), flat('#111111'), { p: [sx * 0.38, 0.86, 0.44] });
    }
  } },
  { id: 'deerstalker', name: 'Détective', build(g) {
    add(g, hemi(R + 0.04, 1.3), toon('#8a6d3b'), { s: shellScale, outline: true });
    add(g, G.sphere(0.45, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon('#6b532a'), { p: [0, 0.42, 0.55], s: [1, 0.2, 0.7] });
    add(g, G.sphere(0.45, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon('#6b532a'), { p: [0, 0.42, -0.55], s: [1, 0.2, 0.7] });
    add(g, G.sphere(0.07, 12, 8), toon('#6b532a'), { p: [0, 0.89, 0] });
  } },
  { id: 'antenna', name: 'Antenne', build(g) {
    add(g, G.cyl(0.03, 0.03, 0.5, 8), toon('#6b7682'), { p: [0, 1.05, 0] });
    add(g, G.sphere(0.1, 16, 10), flat('#ff5252'), { p: [0, 1.33, 0] });
    for (const sx of [-1, 1]) add(g, G.cyl(0.1, 0.1, 0.12, 16), toon('#6b7682'), { p: [sx * 0.86, 0, 0], r: [0, 0, Math.PI / 2] });
  } },
  { id: 'ghost', name: 'Drap de fantôme', shell: { r: 1.0, rz: 0.87 }, build(g) {
    const pts = [[0.001, 1.0], [0.5, 0.87], [0.85, 0.53], [1.0, 0.1], [1.0, -0.3], [1.05, -0.8], [1.12, -1.05]].map(([x, y]) => new THREE.Vector2(x, y));
    add(g, new THREE.LatheGeometry(pts, 40), toon('#f6f6ff', { side: THREE.DoubleSide }), { s: [1, 1, 0.87], outline: true });
  } },
  { id: 'vampire', name: 'Cheveux gominés', build(g) {
    add(g, hemi(R + 0.03, 1.0), toon('#1a1a1a'), { p: [0, 0.02, 0], s: shellScale, outline: true });
    add(g, G.cone(0.13, 0.26, 3), toon('#1a1a1a'), { p: [0, 0.5, 0.47], r: [Math.PI + 0.6, 0, 0] });
  } },
];

/* ------------------------------------------------------------------ Visage (accessoires) */

export const FACES = [
  { id: 'none', name: 'Aucun', build() {} },
  { id: 'eyepatch', name: 'Bandeau', build(g, s) {
    add(g, G.cyl(0.14, 0.14, 0.03, 24), flat('#111111'), { p: [EYE_X, EYE_Y, surfZ(s, EYE_X, EYE_Y) + 0.03], r: [Math.PI / 2, 0, 0] });
    add(g, G.box(0.8, 0.03, 0.02), flat('#111111'), { p: [-0.09, 0.25, surfZ(s, -0.09, 0.25) + 0.03], r: [0, 0, -0.4] });
  } },
  { id: 'sunglasses', name: 'Lunettes de soleil', build(g, s) {
    for (const sx of [-1, 1]) add(g, G.cyl(0.16, 0.16, 0.04, 24), toon('#111111'), { p: [sx * 0.28, EYE_Y, surfZ(s, sx * 0.28, EYE_Y) + 0.05], r: [Math.PI / 2, 0, 0], s: [1.15, 1, 1] });
    add(g, G.box(0.22, 0.035, 0.03), flat('#111111'), { p: [0, EYE_Y + 0.04, surfZ(s, 0, EYE_Y) + 0.04] });
  } },
  { id: 'glasses', name: 'Lunettes rondes', build(g, s) {
    for (const sx of [-1, 1]) add(g, G.torus(0.15, 0.025, 8, 24), flat('#333333'), { p: [sx * EYE_X, EYE_Y, surfZ(s, sx * EYE_X, EYE_Y) + 0.04] });
    add(g, G.box(0.12, 0.025, 0.025), flat('#333333'), { p: [0, EYE_Y + 0.02, surfZ(s, 0, EYE_Y) + 0.04] });
  } },
  { id: 'moustache', name: 'Moustache', build(g, s) {
    for (const sx of [-1, 1]) add(g, G.sphere(0.1, 16, 10), toon('#5a3a1a'), { p: [sx * 0.11, -0.05, surfZ(s, sx * 0.11, -0.05) + 0.02], s: [1.5, 0.6, 0.5], r: [0, 0, sx * 0.3] });
  } },
  { id: 'whitebeard', name: 'Barbe blanche', build(g, s) {
    add(g, G.sphere(0.5, 24, 16), toon('#ffffff'), { p: [0, -0.5, surfZ(s, 0, -0.35) - 0.2], s: [1.05, 1, 0.45], outline: true });
    for (const sx of [-1, 1]) add(g, G.sphere(0.1, 16, 10), toon('#ffffff'), { p: [sx * 0.11, -0.06, surfZ(s, sx * 0.11, -0.06) + 0.03], s: [1.5, 0.6, 0.5], r: [0, 0, sx * 0.3] });
  } },
  { id: 'redbeard', name: 'Barbe rousse', build(g, s) {
    add(g, G.sphere(0.5, 24, 16), toon('#b5651d'), { p: [0, -0.5, surfZ(s, 0, -0.35) - 0.2], s: [1.05, 1, 0.45], outline: true });
    for (const sx of [-1, 1]) add(g, G.cyl(0.06, 0.04, 0.45, 8), toon('#8a4b12'), { p: [sx * 0.22, -1.05, 0.5] });
  } },
  { id: 'fangs', name: 'Crocs', build(g, s) {
    for (const sx of [-1, 1]) add(g, G.cone(0.03, 0.09, 8), flat('#ffffff'), { p: [sx * 0.05, -0.23, surfZ(s, sx * 0.05, -0.2) + 0.015], r: [0, 0, Math.PI] });
  } },
  { id: 'bandana', name: 'Bandana', build(g) {
    add(g, G.cone(0.55, 0.55, 3), toon('#c62828'), { p: [0, -0.82, 0.42], r: [Math.PI, Math.PI, 0], s: [1, 1, 0.35], outline: true });
  } },
  { id: 'grill', name: 'Grille robot', build(g, s) {
    add(g, G.box(0.42, 0.12, 0.06), toon('#4a5563'), { p: [0, -0.22, surfZ(s, 0, -0.22)] });
    for (let i = -2; i <= 2; i++) add(g, G.box(0.015, 0.1, 0.02), flat('#9fb0c2'), { p: [i * 0.08, -0.22, surfZ(s, 0, -0.22) + 0.03] });
  } },
];

/* ------------------------------------------------------------------ Accessoires */

export const EXTRAS = [
  { id: 'none', name: 'Aucun', build() {} },
  { id: 'kingcape', name: 'Cape royale', build(g) {
    add(g, G.cyl(0.85, 1.45, 1.9, 32, 1, true, Math.PI / 2, Math.PI), toon('#8e1b2a', { side: THREE.DoubleSide }), { p: [0, -0.45, -0.1] });
    const ring = ringXZ(0.62, 0.13); add(g, ring.geo, toon('#ffffff'), { p: [0, -0.62, 0], r: ring.r, s: ring.s, outline: true });
    for (const x of [-0.35, 0, 0.35]) add(g, G.sphere(0.035, 8, 6), flat('#111111'), { p: [x, -0.6, Math.sqrt(0.75 ** 2 - x * x) * 0.85] });
  } },
  { id: 'vampcape', name: 'Cape de vampire', build(g) {
    add(g, G.cyl(0.85, 1.45, 1.9, 32, 1, true, Math.PI / 2, Math.PI), toon('#141414', { side: THREE.DoubleSide }), { p: [0, -0.45, -0.1] });
    add(g, G.cyl(1.1, 0.8, 1.0, 24, 1, true, Math.PI / 2 + 0.3, Math.PI - 0.6), toon('#7a0c1e', { side: THREE.DoubleSide }), { p: [0, 0.45, -0.15] });
  } },
  { id: 'loupe', name: 'Loupe', build(g) {
    const pv = new THREE.Group(); pv.position.set(1.3, -0.35, 0.5); pv.rotation.z = 0.5; g.add(pv);
    add(pv, G.torus(0.26, 0.05, 10, 32), toon('#5a3a1a'), { outline: true });
    add(pv, new THREE.CircleGeometry(0.26, 32), new THREE.MeshPhongMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.45, shininess: 100 }));
    add(pv, G.cyl(0.05, 0.06, 0.5, 12), toon('#5a3a1a'), { p: [0, -0.52, 0], outline: true });
  } },
  { id: 'wand', name: 'Baguette', build(g) {
    add(g, G.cyl(0.03, 0.035, 1.1, 8), toon('#6b4423'), { p: [1.25, -0.2, 0.4], r: [0, 0, -0.5], outline: true });
    add(g, new THREE.OctahedronGeometry(0.13), flat('#ffd34d'), { p: [1.51, 0.29, 0.4] });
  } },
  { id: 'scarf', name: 'Écharpe', build(g) {
    const ring = ringXZ(0.6, 0.14); add(g, ring.geo, toon('#d62828'), { p: [0, -0.7, 0], r: ring.r, s: ring.s, outline: true });
    add(g, G.box(0.22, 0.55, 0.08), toon('#d62828'), { p: [0.3, -1.0, 0.55], r: [0.2, 0, 0.15], outline: true });
    add(g, G.box(0.23, 0.05, 0.09), flat('#ffffff'), { p: [0.33, -1.15, 0.58], r: [0.2, 0, 0.15] });
  } },
];

export const PARTS = { c: COLORS, h: HATS, f: FACES, x: EXTRAS, e: EYES, m: MOUTHS };
export const PART_LABELS = { c: 'Couleur', h: 'Chapeau', f: 'Visage', x: 'Accessoire', e: 'Yeux', m: 'Bouche' };
const KEYS = ['c', 'h', 'f', 'x', 'e', 'm'];

/** Accepte des indices ou des identifiants de pièces ; renvoie des indices valides. */
export function normalizeGenome(g = {}) {
  const out = {};
  for (const k of KEYS) {
    let v = g[k] ?? 0;
    if (typeof v === 'string') v = Math.max(0, PARTS[k].findIndex((p) => p.id === v));
    out[k] = Number.isInteger(v) && v >= 0 && v < PARTS[k].length ? v : 0;
  }
  return out;
}
export const genomeKey = (g) => KEYS.map((k) => g[k].toString(36)).join('');
export function genomeFromKey(s) {
  if (typeof s !== 'string' || s.length !== KEYS.length) return null;
  const g = {};
  KEYS.forEach((k, i) => { g[k] = parseInt(s[i], 36); });
  return normalizeGenome(g);
}
export function randomGenome(rand = Math.random) {
  const g = {};
  for (const k of KEYS) g[k] = Math.floor(rand() * PARTS[k].length);
  if (rand() < 0.5) g.c = 0; // la terre cuite reste la couleur la plus courante
  return g;
}

/** Construit le modèle 3D d'un Claude. */
export function buildClaude(genome) {
  const gn = normalizeGenome(genome);
  const root = new THREE.Group();
  buildBody(root, COLORS[gn.c]);
  const hat = HATS[gn.h];
  const shell = hat.shell || { r: R, rz: RZ };
  const face = new THREE.Group();
  root.add(face);
  EXTRAS[gn.x].build(root, shell);
  hat.build(root, shell);
  EYES[gn.e].build(face, shell);
  if (hat.id !== 'ninja') { // le masque du ninja cache le bas du visage
    if (hat.id !== 'ghost') cheeks(face, shell);
    MOUTHS[gn.m].build(face, shell);
  }
  FACES[gn.f].build(root, shell);
  return root;
}

function lights(scene) {
  scene.add(new THREE.HemisphereLight('#ffffff', '#7a5a48', 1.6));
  const d = new THREE.DirectionalLight('#ffffff', 2.2);
  d.position.set(2, 4, 5);
  scene.add(d);
}

/* ------------------------------------------------------------------ Vignettes (images) */

let thumbRenderer = null, thumbScene, thumbCam;
const thumbCache = new Map();
/** Rend un génome en image (data URL), avec cache. */
export function thumbnail(genome, { w = 256, h = 320, angle = 0.35 } = {}) {
  const gn = normalizeGenome(genome);
  const key = genomeKey(gn) + w + 'x' + h + angle;
  if (thumbCache.has(key)) return thumbCache.get(key);
  if (!thumbRenderer) {
    thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbScene = new THREE.Scene();
    lights(thumbScene);
    thumbCam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  }
  thumbRenderer.setPixelRatio(1);
  thumbRenderer.setSize(w, h, false);
  thumbCam.aspect = w / h;
  const visibleH = Math.max(4.7, 3.7 / thumbCam.aspect);
  thumbCam.position.set(0, 0.25, visibleH / (2 * Math.tan((15 * Math.PI) / 180)));
  thumbCam.lookAt(0, 0.25, 0);
  thumbCam.updateProjectionMatrix();
  const model = buildClaude(gn);
  model.rotation.y = angle;
  thumbScene.add(model);
  thumbRenderer.render(thumbScene, thumbCam);
  const url = thumbRenderer.domElement.toDataURL('image/png');
  thumbScene.remove(model);
  thumbCache.set(key, url);
  return url;
}

/* ------------------------------------------------------------------ Scène AR / aperçu */

const easeOutBack = (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

/**
 * Canvas WebGL transparent par-dessus la vidéo. On place le modèle en coordonnées écran
 * (pixels) : place(x, y, largeur) ; setState() déclenche les animations.
 */
export class Stage3D {
  constructor(canvas, { fov = 35 } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.scene = new THREE.Scene();
    lights(this.scene);
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
    this.camera.position.set(0, 0, 10);
    this.holder = new THREE.Group();   // position / échelle
    this.scene.add(this.holder);
    this.model = null;
    this.state = 'hidden';
    this.stateT0 = 0;
    this.base = { x: 0, y: 0, s: 1 };
    this.spin = 0;          // rotation manuelle (aperçu)
    this.autoSway = true;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.unitsPerPx = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.z) / h;
  }

  setGenome(genome) {
    if (this.model) this.holder.remove(this.model);
    this.model = buildClaude(genome);
    this.holder.add(this.model);
  }

  clear() {
    if (this.model) this.holder.remove(this.model);
    this.model = null;
    this.state = 'hidden';
    this.renderer.clear();
  }

  /** Centre du corps en (x, y) pixels, largeur totale du modèle en pixels. */
  place(x, y, widthPx) {
    const u = this.unitsPerPx;
    this.base = { x: (x - this.w / 2) * u, y: -(y - this.h / 2) * u, s: (widthPx * u) / MODEL_WIDTH };
  }

  setState(state) {
    this.state = state;
    this.stateT0 = performance.now();
  }

  render(now = performance.now()) {
    this.resize();
    if (!this.model) return;
    const t = now / 1000, dt = now - this.stateT0;
    const { x, y, s } = this.base;
    let k = 1, dy = 0, extraSpin = 0, visible = true;
    switch (this.state) {
      case 'hidden': visible = false; break;
      case 'appearing': {
        const p = Math.min(1, dt / 900);
        k = Math.max(0.001, easeOutBack(p));
        extraSpin = (1 - p) * Math.PI * 2;
        break;
      }
      case 'absorbed': {
        const p = Math.min(1, dt / 420);
        k = Math.max(0.001, 1 - p * p);
        extraSpin = p * Math.PI * 3;
        break;
      }
      case 'fled': {
        const p = Math.min(1, dt / 900);
        k = Math.max(0.001, 1 - p * 0.7);
        dy = p * p * 6;
        if (p >= 1) visible = false;
        break;
      }
      case 'gone': visible = false; break;
      default: break; // idle
    }
    this.holder.visible = visible;
    const bob = Math.sin(t * 3.2) * 0.08;
    this.holder.position.set(x, y + (dy + bob) * s, 0);
    const squash = 1 + Math.sin(t * 6.4) * 0.025;
    this.holder.scale.set(s * k * squash, s * k / squash, s * k);
    const sway = this.autoSway ? Math.sin(t * 0.9) * 0.45 : 0;
    this.model.rotation.y = sway + this.spin + extraSpin;
    this.model.rotation.z = Math.sin(t * 1.7) * 0.05;
    this.renderer.render(this.scene, this.camera);
  }
}
