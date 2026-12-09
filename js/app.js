import { ClaudeDetector } from './detector.js';
import { MONSTERS, RARITIES, pickRandomMonster, isAvailable } from './monsters.js';
import { Stage3D, thumbnail, PARTS, PART_LABELS, normalizeGenome, randomGenome } from './claude3d.js';
import { encodeClaude, decodeClaude, drawQR, newId } from './social.js';
import { QRScanner } from './scanner.js';
import * as store from './store.js';

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const STABLE_FRAMES = 12;   // images consécutives avant l'apparition d'un sauvage
const QR_EVERY_MS = 300;    // fréquence de recherche de QR code
const params = new URLSearchParams(location.search);

/* ================================================================ Navigation */

const screens = {
  home: $('#screen-home'), hunt: $('#screen-hunt'), dex: $('#screen-dex'),
  me: $('#screen-me'), show: $('#screen-show'),
};
let current = 'home';
function show(name) {
  current = name;
  for (const [k, el] of Object.entries(screens)) el.classList.toggle('active', k === name);
  if (name === 'home') renderHome();
  if (name === 'dex') renderDex();
  if (name === 'me') openEditor();
  if (name !== 'show') releaseWakeLock();
}

let toastTimer;
function toast(msg, ms = 2200) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/* ================================================================ Modale */

function openModal(html, actions = [{ label: 'OK' }]) {
  $('#modal-body').innerHTML = html;
  const box = $('#modal-actions');
  box.innerHTML = '';
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = 'btn' + (a.primary ? ' primary' : '');
    b.textContent = a.label;
    b.onclick = () => { closeModal(); a.onClick?.(); };
    box.append(b);
  }
  $('#modal').classList.add('open');
}
function closeModal() { $('#modal').classList.remove('open'); }

/** Fiche d'un Claude (sauvage ou ami). */
function cardHTML(c, extra = '') {
  const r = RARITIES[c.rarity];
  return `<div class="card" style="--rar:${r.color}">
    <img src="${thumbnail(c.genome)}" alt="${esc(c.name)}">
    <div class="card-meta">${c.num ? `<span class="num">#${String(c.num).padStart(3, '0')}</span>` : ''}<span class="badge">${r.label}</span></div>
    <h2>${esc(c.name)}</h2>
    <p>${esc(c.desc)}</p>${extra}</div>`;
}
const friendDesc = (f) => `Le Claude de ${f.owner}. Tu en as capturé une copie : l'original reste avec son dresseur.`;

/* ================================================================ Accueil & Claudédex */

function renderHome() {
  const s = store.get();
  const ids = Object.keys(s.caught);
  $('#home-dex-count').textContent = `${ids.length}/${MONSTERS.length}`;
  $('#home-balls').textContent = s.balls;
  $('#btn-me').textContent = s.me ? '✨ Mon Claude' : '✨ Crée ton Claude';
  const hero = s.me ? s.me.genome : ids.length ? MONSTERS.find((m) => m.id === ids[Math.floor(Math.random() * ids.length)]).genome : {};
  $('#home-hero').src = thumbnail(hero, { w: 340, h: 425 });
}

let dexTab = 'wild';
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { dexTab = t.dataset.tab; renderDex(); }));

function renderDex() {
  const s = store.get();
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === dexTab));
  const grid = $('#dex-grid');
  grid.innerHTML = '';
  $('#dex-progress').textContent = `${Object.keys(s.caught).length}/${MONSTERS.length}`;
  const friends = Object.entries(s.friends).sort((a, b) => b[1].at - a[1].at);
  $('#dex-friends').textContent = friends.length;

  if (dexTab === 'wild') {
    for (const m of MONSTERS) {
      const c = s.caught[m.id];
      const card = dexCard(m.genome, c ? m.name : '???', RARITIES[m.rarity].color, !c);
      card.insertAdjacentHTML('afterbegin', `<span class="dex-num">#${String(m.num).padStart(3, '0')}</span>${c ? `<span class="dex-count">×${c.count}</span>` : ''}`);
      card.onclick = () => {
        if (c) {
          const d = new Date(c.first).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
          openModal(cardHTML(m, `<p class="muted">Capturé ${c.count} fois · premier le ${d}</p>`));
        } else {
          toast(isAvailable(m) ? 'Pas encore capturé… continue de chercher !' : "Celui-là n'apparaît qu'à une certaine saison…");
        }
      };
      grid.append(card);
    }
  } else {
    if (!friends.length) {
      grid.innerHTML = `<p class="empty">Aucun Claude d'ami pour l'instant.<br>Demande à un ami d'afficher son QR code (Mon Claude → Montrer mon QR code), puis scanne-le en mode chasse 📷</p>`;
      return;
    }
    for (const [, f] of friends) {
      const card = dexCard(f.genome, f.name, RARITIES.ami.color, false);
      card.insertAdjacentHTML('beforeend', `<span class="dex-owner">de ${esc(f.owner)}</span>`);
      card.onclick = () => {
        const d = new Date(f.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
        openModal(cardHTML({ ...f, rarity: 'ami', desc: friendDesc(f) }, `<p class="muted">Capturé le ${d}</p>`));
      };
      grid.append(card);
    }
  }
}

function dexCard(genome, name, color, unknown) {
  const card = document.createElement('button');
  card.className = 'dex-card' + (unknown ? ' unknown' : '');
  card.style.setProperty('--rar', color);
  card.innerHTML = `<img alt="" src="${thumbnail(genome)}"><span class="dex-name">${esc(name)}</span>`;
  return card;
}

/* ================================================================ Mon Claude (éditeur) */

let meStage = null, meRaf = 0, meDraft = null;
const KEYS = ['c', 'h', 'f', 'x', 'e', 'm'];

function openEditor() {
  const s = store.get();
  meDraft = s.me ? { ...s.me, genome: normalizeGenome(s.me.genome) } : { id: newId(), name: '', owner: '', genome: normalizeGenome(randomGenome()) };
  if (!s.me) store.setMe(meDraft);
  $('#me-name').value = meDraft.name;
  $('#me-owner').value = meDraft.owner;
  if (!meStage) {
    meStage = new Stage3D($('#me-canvas'), { fov: 30 });
    meStage.setState('idle');
    let drag = null;
    const cv = $('#me-canvas');
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, s: meStage.spin }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (drag) meStage.spin = drag.s + (e.clientX - drag.x) / 80; });
    cv.addEventListener('pointerup', () => { drag = null; });
  }
  meStage.setGenome(meDraft.genome);
  meStage.setState('appearing');
  renderParts();
  cancelAnimationFrame(meRaf);
  const loop = (now) => {
    if (current !== 'me') return;
    meRaf = requestAnimationFrame(loop);
    const { clientWidth: w, clientHeight: h } = meStage.canvas;
    meStage.place(w / 2, h * 0.56, Math.min(w, h * 0.9) * 0.82);
    meStage.render(now);
  };
  meRaf = requestAnimationFrame(loop);
}

function renderParts() {
  const box = $('#me-parts');
  box.innerHTML = '';
  for (const k of KEYS) {
    const row = document.createElement('div');
    row.className = 'part-row';
    row.innerHTML = `<span class="part-label">${PART_LABELS[k]}</span>
      <button class="icon-btn small" data-d="-1" aria-label="Précédent">◀</button>
      <span class="part-value">${PARTS[k][meDraft.genome[k]].name}</span>
      <button class="icon-btn small" data-d="1" aria-label="Suivant">▶</button>`;
    row.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      const n = PARTS[k].length;
      meDraft.genome[k] = (meDraft.genome[k] + Number(b.dataset.d) + n) % n;
      row.querySelector('.part-value').textContent = PARTS[k][meDraft.genome[k]].name;
      saveDraft(true);
    }));
    box.append(row);
  }
}

function saveDraft(rebuild) {
  meDraft.name = $('#me-name').value.trim();
  meDraft.owner = $('#me-owner').value.trim();
  store.setMe({ ...meDraft, genome: { ...meDraft.genome } });
  if (rebuild) meStage.setGenome(meDraft.genome);
}
$('#me-name').addEventListener('input', () => saveDraft(false));
$('#me-owner').addEventListener('input', () => saveDraft(false));
$('#btn-me-random').addEventListener('click', () => {
  meDraft.genome = normalizeGenome(randomGenome());
  saveDraft(true);
  meStage.setState('appearing');
  renderParts();
});
$('#btn-me-back').addEventListener('click', () => show('home'));
$('#btn-me-share').addEventListener('click', () => {
  saveDraft(false);
  if (!meDraft.name) { toast('Donne un nom à ton Claude 😊'); $('#me-name').focus(); return; }
  if (!meDraft.owner) { toast('Choisis ton pseudo pour que tes amis sachent à qui il est'); $('#me-owner').focus(); return; }
  showQR();
});

/* ================================================================ Écran QR code */

let wakeLock = null;
async function showQR() {
  const me = store.get().me;
  show('show');
  $('#show-name').textContent = me.name;
  $('#show-owner').textContent = `le Claude de ${me.owner}`;
  const img = new Image();
  img.onload = () => drawQR($('#qr-canvas'), encodeClaude(me), img, 720);
  img.src = thumbnail(me.genome, { w: 200, h: 250, angle: 0 });
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* pas grave */ }
}
function releaseWakeLock() { wakeLock?.release?.().catch(() => {}); wakeLock = null; }
$('#btn-show-back').addEventListener('click', () => show('me'));

/* ================================================================ Chasse (AR) */

const stage = $('#stage');
const video = $('#video');
const overlay = $('#overlay');
const octx = overlay.getContext('2d');
const maskCanvas = $('#mask');
const mctx = maskCanvas.getContext('2d');
const wrap = $('#monster-wrap');
const ring = $('#ring');
const ballEl = $('#ball');
const statusEl = $('#status');
const hintEl = $('#hint');

const detector = new ClaudeDetector({ target: store.get().calibration || undefined });
const scanner = new QRScanner();
let arStage = null; // créé au premier lancement de la chasse

const hunt = {
  running: false,
  demo: false,
  phase: 'idle',      // idle | scanning | checking | appearing | encounter | throwing | capturing
  streak: 0,
  lastP: null,
  det: null,
  anchor: null,       // {x, y, size} : position lissée de la cible (icône ou QR) à l'écran
  anchorFrom: 'color',
  monster: null,      // { kind: 'wild'|'friend', name, rarity, genome, desc, ref }
  pos: null,          // centre du corps du monstre à l'écran
  size: 0,            // largeur du monstre à l'écran
  dodgeX: 0, dodgeTarget: 0, nextDodge: 0,
  attempts: 0,
  ringT0: 0,
  cooldownUntil: 0,
  qrBusy: false, lastQr: 0, qrSeenAt: 0,
  calibrating: false,
  debug: false,
};
let stream = null;
let rafId = 0;
const notices = new Map(); // anti-répétition des messages de QR

function stageSize() { return { cw: stage.clientWidth, ch: stage.clientHeight }; }

function resizeOverlay() {
  const dpr = window.devicePixelRatio || 1;
  const { cw, ch } = stageSize();
  overlay.width = Math.round(cw * dpr);
  overlay.height = Math.round(ch * dpr);
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (hunt.phase === 'encounter' || hunt.phase === 'scanning') resetBall();
}
window.addEventListener('resize', resizeOverlay);

/** Conversion coordonnées vidéo normalisées <-> écran (la vidéo est en object-fit: cover). */
function mapping() {
  const { cw, ch } = stageSize();
  const vw = hunt.demo ? cw : video.videoWidth || cw;
  const vh = hunt.demo ? ch : video.videoHeight || ch;
  const sc = Math.max(cw / vw, ch / vh);
  return { vw, vh, sc, ox: (cw - vw * sc) / 2, oy: (ch - vh * sc) / 2 };
}
function videoToScreen(nx, ny) {
  const m = mapping();
  return { x: nx * m.vw * m.sc + m.ox, y: ny * m.vh * m.sc + m.oy };
}
function screenToVideo(x, y) {
  const m = mapping();
  return { nx: (x - m.ox) / (m.vw * m.sc), ny: (y - m.oy) / (m.vh * m.sc) };
}
function setAnchor(p, size, from, k = 0.25) {
  if (!hunt.anchor || hunt.anchorFrom !== from) k = 1;
  hunt.anchorFrom = from;
  hunt.anchor = hunt.anchor && k < 1
    ? { x: lerp(hunt.anchor.x, p.x, k), y: lerp(hunt.anchor.y, p.y, k), size: lerp(hunt.anchor.size, size, k) }
    : { x: p.x, y: p.y, size };
}

function setStatus(t) { statusEl.textContent = t; }
function setHint(t) { hintEl.textContent = t || ''; }

async function startHunt() {
  show('hunt');
  hunt.running = true;
  if (!arStage) arStage = new Stage3D($('#gl'));
  resizeOverlay();
  endEncounter(true);
  setStatus('Initialisation de la caméra…');
  hunt.demo = params.has('demo');
  if (!hunt.demo) {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('getUserMedia indisponible');
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (!hunt.running) { stopStream(); return; }
      video.srcObject = stream;
      await video.play();
    } catch (err) {
      console.warn(err);
      hunt.demo = true;
      toast(location.protocol === 'https:' || location.hostname === 'localhost'
        ? 'Caméra indisponible : mode démo activé'
        : 'La caméra exige HTTPS : mode démo activé', 3500);
    }
  }
  screens.hunt.classList.toggle('demo', hunt.demo);
  setPhase('scanning');
  updateBallCount();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(loop);
}

function stopStream() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
}

function stopHunt(goHome = true) {
  hunt.running = false;
  cancelAnimationFrame(rafId);
  stopStream();
  endEncounter(true);
  hunt.phase = 'idle';
  if (goHome) show('home');
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && hunt.running) stopHunt();
});

function setPhase(p) {
  hunt.phase = p;
  screens.hunt.dataset.phase = p;
  $('#btn-flee').hidden = p !== 'encounter';
  if (p === 'scanning') {
    setStatus(hunt.demo ? 'Mode démo : un Claude va apparaître…' : 'Vise une icône Claude ou le QR code d\'un ami 🔍');
    setHint('');
  } else if (p === 'encounter') {
    setHint('Glisse la Prompt Ball vers le haut ↑');
  }
}

/* ---- Boucle principale */

function loop(now) {
  if (!hunt.running) return;
  rafId = requestAnimationFrame(loop);

  let det = null;
  const live = !hunt.demo && video.readyState >= 2 && video.videoWidth;
  if (hunt.demo) {
    const t = now / 1000;
    det = { found: true, cx: 0.5 + Math.sin(t * 0.7) * 0.04, cy: 0.62, x: 0.42, y: 0.56, w: 0.16, h: 0.12 };
  } else if (live) {
    det = detector.detect(video, video.videoWidth, video.videoHeight);
  }
  hunt.det = det;
  handleDetection(det, now);
  if (live && !hunt.qrBusy && now - hunt.lastQr > QR_EVERY_MS &&
      (hunt.phase === 'scanning' || (hunt.monster?.kind === 'friend' && hunt.phase === 'encounter'))) {
    scanQR(now);
  }
  drawOverlay(det);
  if (hunt.debug && live) drawMask();
  updateMonster(now);
}

function handleDetection(det, now) {
  const { cw, ch } = stageSize();
  if (det && det.found) {
    const p = videoToScreen(det.cx, det.cy);
    const m = mapping();
    const size = Math.max(det.w * m.vw * m.sc, det.h * m.vh * m.sc);
    const near = hunt.lastP && Math.hypot(p.x - hunt.lastP.x, p.y - hunt.lastP.y) < 0.2 * Math.min(cw, ch);
    hunt.streak = near ? hunt.streak + 1 : 1;
    hunt.lastP = p;
    // Le Claude d'un ami suit son QR code, pas la couleur.
    if (hunt.monster?.kind !== 'friend') setAnchor(p, size, 'color');
  } else {
    hunt.streak = Math.max(0, hunt.streak - 2);
  }

  if (hunt.phase === 'scanning' && !hunt.calibrating) {
    if (hunt.streak >= STABLE_FRAMES && now > hunt.cooldownUntil && now - hunt.qrSeenAt > 1500) {
      if (hunt.demo) spawn(wildEncounter());
      else checkThenSpawn();
    } else if (!hunt.demo) {
      setStatus(hunt.streak > 0 ? 'Icône Claude repérée… ne bouge plus ! ✨' : 'Vise une icône Claude ou le QR code d\'un ami 🔍');
    }
  }
}

/** Avant de faire apparaître un sauvage, on vérifie que l'orange vu n'est pas le QR d'un ami. */
async function checkThenSpawn() {
  setPhase('checking');
  hunt.qrBusy = true;
  let res = null;
  try { res = await scanner.scan(video); } catch { /* ignore */ }
  hunt.qrBusy = false;
  hunt.lastQr = performance.now();
  if (hunt.phase !== 'checking') return;
  if (res && onQR(res)) return;
  if (hunt.phase === 'checking') spawn(wildEncounter());
}

async function scanQR(now) {
  hunt.qrBusy = true;
  hunt.lastQr = now;
  let res = null;
  try { res = await scanner.scan(video); } catch { /* ignore */ }
  hunt.qrBusy = false;
  if (res && hunt.running) onQR(res);
}

function notice(key, msg) {
  const now = performance.now();
  if (now - (notices.get(key) || 0) < 4000) return;
  notices.set(key, now);
  toast(msg);
}

/** Traite un QR lu. Renvoie true s'il déclenche une rencontre. */
function onQR(res) {
  const f = decodeClaude(res.data);
  const now = performance.now();
  if (!f) { notice('unknown', "Ce QR code n'est pas un Claude 🤔"); return false; }
  hunt.qrSeenAt = now;
  const p = videoToScreen(res.cx, res.cy);
  const m = mapping();
  const size = Math.max(res.w * m.vw * m.sc, res.h * m.vh * m.sc);

  if (hunt.monster?.kind === 'friend' && hunt.monster.ref.id === f.id) { setAnchor(p, size, 'qr', 0.35); return false; }
  if (hunt.phase !== 'scanning' && hunt.phase !== 'checking') return false;
  const s = store.get();
  if (s.me && s.me.id === f.id) { notice('self', "C'est ton propre Claude 😄 Fais-le scanner par un ami !"); return false; }
  if (s.friends[f.id]) { notice('dup' + f.id, `Tu as déjà le Claude de ${f.owner} dans ta collection`); return false; }
  if (now < hunt.cooldownUntil) return false;
  setAnchor(p, size, 'qr');
  spawn({ kind: 'friend', name: f.name, rarity: 'ami', genome: f.genome, desc: friendDesc(f), ref: f });
  return true;
}

function drawOverlay(det) {
  const { cw, ch } = stageSize();
  octx.clearRect(0, 0, cw, ch);
  const scanning = hunt.phase === 'scanning';

  if (scanning && !(det && det.found && hunt.streak > 0)) {
    const s = Math.min(cw, ch) * 0.28, x = cw / 2 - s / 2, y = ch / 2 - s / 2, l = s * 0.22;
    octx.strokeStyle = 'rgba(255,255,255,.7)';
    octx.lineWidth = 3;
    octx.beginPath();
    for (const [px, py, dx, dy] of [[x, y, 1, 1], [x + s, y, -1, 1], [x, y + s, 1, -1], [x + s, y + s, -1, -1]]) {
      octx.moveTo(px, py + dy * l); octx.lineTo(px, py); octx.lineTo(px + dx * l, py);
    }
    octx.stroke();
  }

  if (det && (det.found || hunt.debug) && (scanning || hunt.debug) && !hunt.demo) {
    const a = videoToScreen(det.x, det.y), b = videoToScreen(det.x + det.w, det.y + det.h);
    const pad = 10;
    octx.lineWidth = 3;
    octx.strokeStyle = det.found ? '#ffb38f' : 'rgba(255,80,80,.8)';
    octx.setLineDash(det.found ? [] : [6, 6]);
    octx.strokeRect(a.x - pad, a.y - pad, b.x - a.x + pad * 2, b.y - a.y + pad * 2);
    octx.setLineDash([]);
    if (det.found && scanning) {
      const c = videoToScreen(det.cx, det.cy);
      const r = Math.max(b.x - a.x, b.y - a.y) / 2 + 22;
      octx.strokeStyle = '#fff';
      octx.lineWidth = 5;
      octx.beginPath();
      octx.arc(c.x, c.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, hunt.streak / STABLE_FRAMES));
      octx.stroke();
    }
    if (hunt.debug) {
      octx.fillStyle = '#fff';
      octx.font = '12px system-ui';
      octx.fillText(`aire ${(det.area * 100).toFixed(1)}% · remplissage ${det.fill?.toFixed(2)} · ratio ${det.aspect?.toFixed(2)}`, a.x - pad, a.y - pad - 6);
    }
  }
}

function drawMask() {
  const { W, H, mask, lastData } = detector;
  if (!mask || !lastData) return;
  if (maskCanvas.width !== W || maskCanvas.height !== H) { maskCanvas.width = W; maskCanvas.height = H; }
  const img = mctx.createImageData(W, H);
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    if (mask[i]) { img.data[p] = 255; img.data[p + 1] = 140; img.data[p + 2] = 90; }
    else {
      const g = (lastData[p] + lastData[p + 1] + lastData[p + 2]) / 9;
      img.data[p] = img.data[p + 1] = img.data[p + 2] = g;
    }
    img.data[p + 3] = 255;
  }
  mctx.putImageData(img, 0, 0);
}

/* ---- Monstre */

function wildEncounter() {
  const m = pickRandomMonster();
  return { kind: 'wild', name: m.name, rarity: m.rarity, genome: m.genome, desc: m.desc, num: m.num, ref: m };
}

function spawn(enc) {
  hunt.monster = enc;
  hunt.attempts = 0;
  hunt.pos = null;
  hunt.size = 0;
  hunt.dodgeX = hunt.dodgeTarget = 0;
  hunt.nextDodge = performance.now() + 2500;
  store.stat('encounters');
  arStage.setGenome(enc.genome);
  arStage.setState('appearing');
  ring.style.borderColor = RARITIES[enc.rarity].color;
  wrap.className = 'visible';
  setPhase('appearing');
  setStatus(enc.kind === 'friend' ? `Le Claude de ${enc.ref.owner} sort de son QR code !` : 'Un Claude déguisé surgit de l\'écran !');
  navigator.vibrate?.(60);
  if (hunt.anchor) puff(hunt.anchor.x, hunt.anchor.y, hunt.anchor.size);
  updateMonster(performance.now());
  setTimeout(() => {
    if (hunt.phase !== 'appearing') return;
    arStage.setState('idle');
    setStatus(`${enc.name} · ${RARITIES[enc.rarity].label}`);
    hunt.ringT0 = performance.now();
    setPhase('encounter');
    resetBall();
  }, 900);
}

function endEncounter(silent = false) {
  hunt.monster = null;
  wrap.className = '';
  arStage?.clear();
  hunt.streak = 0;
  hunt.anchorFrom = 'color';
  hunt.cooldownUntil = performance.now() + (silent ? 800 : 3000);
  resetBall();
  if (!silent) setPhase('scanning');
}

function targetSize() {
  const { cw, ch } = stageSize();
  const a = hunt.anchor || { size: 80 };
  return clamp(a.size * 1.7, 170, Math.min(cw, ch * 0.6) * 0.7);
}

function updateMonster(now) {
  if (!hunt.monster) return;
  const { cw, ch } = stageSize();
  const a = hunt.anchor || { x: cw / 2, y: ch / 2, size: 80 };
  const size = targetSize();
  hunt.size = hunt.size ? lerp(hunt.size, size, 0.08) : size;
  const s = hunt.size;

  // Les Claude rares esquivent de temps en temps.
  if (hunt.phase === 'encounter' && RARITIES[hunt.monster.rarity].dodge && now > hunt.nextDodge) {
    hunt.dodgeTarget = hunt.dodgeTarget ? 0 : (Math.random() < 0.5 ? -1 : 1) * s * (0.4 + Math.random() * 0.4);
    hunt.nextDodge = now + 1200 + Math.random() * 2200;
  }
  hunt.dodgeX = lerp(hunt.dodgeX, hunt.dodgeTarget, 0.15);

  // Le monstre se tient juste au-dessus de la cible dont il est sorti.
  const topLimit = s * 0.62 + 64;
  const bottomLimit = ch - 240 - s * 0.5;
  const tx = clamp(a.x + hunt.dodgeX, s / 2, cw - s / 2);
  const ty = topLimit < bottomLimit ? clamp(a.y - a.size * 0.4 - s * 0.25, topLimit, bottomLimit) : ch * 0.42;
  if (!hunt.pos) hunt.pos = { x: tx, y: ty };
  else if (hunt.phase !== 'capturing') {
    hunt.pos.x = lerp(hunt.pos.x, tx, 0.12);
    hunt.pos.y = lerp(hunt.pos.y, ty, 0.12);
  }
  arStage.place(hunt.pos.x, hunt.pos.y, s);
  arStage.render(now);

  // Anneau de visée qui pulse, centré sur le corps.
  wrap.style.transform = `translate(${hunt.pos.x}px, ${hunt.pos.y}px)`;
  const d = s * 0.62;
  ring.style.width = ring.style.height = d + 'px';
  ring.style.transform = `translate(-50%, -50%) scale(${ringScale(now)})`;
}

function ringScale(now) {
  if (!hunt.monster) return 1;
  const period = RARITIES[hunt.monster.rarity].ring;
  return 0.3 + 0.7 * (0.5 + 0.5 * Math.cos(((now - hunt.ringT0) / period) * Math.PI * 2));
}

function throwQuality(now) {
  const s = ringScale(now);
  if (s < 0.45) return { label: 'Excellent !', mult: 1.8 };
  if (s < 0.7) return { label: 'Super !', mult: 1.35 };
  return { label: 'Bien', mult: 1 };
}

/* ---- Effets */

function fx(cls, x, y, html = '', ms = 1000) {
  const el = document.createElement('div');
  el.className = 'fx ' + cls;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  el.innerHTML = html;
  $('#fx-layer').append(el);
  setTimeout(() => el.remove(), ms);
  return el;
}
function puff(x, y, size) {
  const el = fx('puff', x, y, '', 1000);
  el.style.setProperty('--s', Math.max(80, size * 1.6) + 'px');
}
function floatText(text, x, y) { fx('float-text', x, y, text, 1200); }
function confetti(x, y) {
  const colors = ['#d97757', '#f5efe6', '#ffd34d', '#7bc67b', '#5aa9e6', '#e64a6a'];
  for (let i = 0; i < 36; i++) {
    const el = fx('confetti', x, y, '', 1400);
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 160;
    el.style.setProperty('--dx', Math.cos(a) * d + 'px');
    el.style.setProperty('--dy', Math.sin(a) * d - 60 + 'px');
    el.style.setProperty('--r', Math.random() * 720 - 360 + 'deg');
    el.style.background = colors[i % colors.length];
  }
}

/* ---- Prompt Ball */

let ballPos = { x: 0, y: 0, s: 1, r: 0 };
function setBall(x, y, s = 1, r = 0) {
  ballPos = { x, y, s, r };
  ballEl.style.transform = `translate(${x - 32}px, ${y - 32}px) scale(${s}) rotate(${r}deg)`;
}
function restPos() {
  const { cw, ch } = stageSize();
  return { x: cw / 2, y: ch - 175 };
}
function resetBall() {
  const p = restPos();
  ballEl.classList.remove('shake', 'burst', 'caught', 'flying');
  setBall(p.x, p.y);
}

function updateBallCount() {
  const s = store.get();
  $('#hunt-balls').textContent = s.balls;
  $('#home-balls').textContent = s.balls;
  const next = store.nextBallIn();
  $('#hunt-regen').textContent = next ? ` +1 dans ${Math.ceil(next / 1000)} s` : '';
  ballEl.classList.toggle('empty', s.balls <= 0);
}
setInterval(updateBallCount, 1000);

let drag = null;
ballEl.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  if (hunt.phase !== 'encounter') return;
  if (store.get().balls <= 0) {
    toast(`Plus de Prompt Balls ! Prochaine dans ${Math.ceil(store.nextBallIn() / 1000)} s`);
    return;
  }
  ballEl.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
  ballEl.classList.add('grabbed');
});
ballEl.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const r = stage.getBoundingClientRect();
  setBall(e.clientX - r.left, e.clientY - r.top, 1.05);
  drag.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
  if (drag.samples.length > 12) drag.samples.shift();
});
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  ballEl.classList.remove('grabbed');
  const now = performance.now();
  const recent = drag.samples.filter((s) => now - s.t < 120);
  drag = null;
  if (recent.length >= 2) {
    const a = recent[0], b = recent[recent.length - 1];
    const dt = Math.max(1, b.t - a.t);
    const vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
    if (vy < -0.35 && hunt.phase === 'encounter') { throwBall(vx, vy); return; }
  }
  resetBall();
};
ballEl.addEventListener('pointerup', endDrag);
ballEl.addEventListener('pointercancel', endDrag);

function throwBall(vx, vy) {
  if (!store.useBall()) { resetBall(); return; }
  updateBallCount();
  setPhase('throwing');
  ballEl.classList.add('flying');
  const { ch } = stageSize();
  const sx = ballPos.x, sy = ballPos.y;
  const dist = clamp(-vy * 420, 160, ch * 0.95);
  const ex = sx + vx * 380, ey = sy - dist;
  const arc = Math.min(140, dist * 0.3);
  const T = 700, t0 = performance.now();

  const step = () => {
    const now = performance.now();
    const t = Math.min(1, (now - t0) / T);
    const x = lerp(sx, ex, t), y = lerp(sy, ey, t) - Math.sin(Math.PI * t) * arc;
    setBall(x, y, 1 - 0.5 * t, t * 900);
    if (t > 0.15 && hunt.monster && hunt.pos) {
      if (Math.hypot(x - hunt.pos.x, y - hunt.pos.y) < hunt.size * 0.4) { onHit(now); return; }
    }
    if (t < 1) requestAnimationFrame(step);
    else onMiss();
  };
  requestAnimationFrame(step);
}

function onMiss() {
  ballEl.classList.remove('flying');
  if (!hunt.monster) { resetBall(); return; }
  floatText('Raté !', ballPos.x, ballPos.y);
  setTimeout(() => {
    resetBall();
    if (hunt.phase === 'throwing') setPhase('encounter');
  }, 300);
}

async function onHit(now) {
  const m = hunt.monster;
  const r = RARITIES[m.rarity];
  const q = throwQuality(now);
  setPhase('capturing');
  setHint('');
  store.stat('hits');
  hunt.attempts++;
  ballEl.classList.remove('flying');
  floatText(q.label, hunt.pos.x, hunt.pos.y - hunt.size * 0.5);
  arStage.setState('absorbed');
  const c = { ...hunt.pos };
  setBall(c.x, c.y, 0.8);
  await sleep(450);
  ballEl.classList.add('drop');
  setBall(c.x, c.y + hunt.size * 0.3, 0.8);
  await sleep(350);
  ballEl.classList.remove('drop');

  const p = Math.min(0.95, r.catch * q.mult * (1 + 0.1 * (hunt.attempts - 1)));
  const success = Math.random() < p;
  const shakes = success ? 3 : Math.floor(Math.random() * 3);
  for (let i = 0; i < shakes; i++) {
    ballEl.classList.add('shake');
    navigator.vibrate?.(30);
    await sleep(600);
    ballEl.classList.remove('shake');
    await sleep(250);
    if (!hunt.running) return;
  }
  if (success) caught(m);
  else breakOut(m);
}

function caught(m) {
  let msg;
  if (m.kind === 'friend') {
    store.addFriend(m.ref);
    store.addBalls(2);
    msg = `🤝 Copie du Claude de ${esc(m.ref.owner)} ajoutée à ta collection (+2 Prompt Balls)`;
  } else {
    const isNew = store.addCatch(m.ref.id);
    if (isNew) store.addBalls(3);
    msg = isNew ? '✨ Nouveau ! Ajouté au Claudédex (+3 Prompt Balls)' : `Encore un ! (×${store.get().caught[m.ref.id].count})`;
  }
  ballEl.classList.add('caught');
  navigator.vibrate?.([80, 60, 160]);
  confetti(ballPos.x, ballPos.y);
  setStatus(`${m.name} capturé !`);
  updateBallCount();
  setTimeout(() => {
    openModal(cardHTML(m, `<p class="catch-msg">${msg}</p>`), [
      { label: 'Claudédex', onClick: () => { dexTab = m.kind === 'friend' ? 'friends' : 'wild'; stopHunt(false); show('dex'); } },
      { label: 'Continuer', primary: true, onClick: () => endEncounter() },
    ]);
  }, 900);
}

function breakOut(m) {
  ballEl.classList.add('burst');
  arStage.setState('appearing');
  setTimeout(() => {
    if (Math.random() < RARITIES[m.rarity].flee) {
      arStage.setState('fled');
      setStatus(`${m.name} s'est enfui… 💨`);
      setTimeout(() => endEncounter(), 900);
    } else {
      arStage.setState('idle');
      setStatus(`Argh ! ${m.name} s'est échappé !`);
      resetBall();
      setPhase('encounter');
    }
  }, 500);
}

/* ---- Calibration & boutons de la chasse */

$('#btn-calib').addEventListener('click', () => {
  if (hunt.demo) { toast('Calibration indisponible en mode démo'); return; }
  hunt.calibrating = !hunt.calibrating;
  screens.hunt.classList.toggle('calibrating', hunt.calibrating);
  if (hunt.calibrating) setStatus('Touche l\'icône Claude à l\'écran pour calibrer la couleur');
  else setPhase(hunt.phase);
});
$('#btn-calib').addEventListener('contextmenu', (e) => {
  e.preventDefault();
  resetCalibration();
});
function resetCalibration() {
  store.setCalibration(null);
  detector.setTarget({});
  toast('Calibration réinitialisée');
}

stage.addEventListener('pointerdown', (e) => {
  if (!hunt.calibrating) return;
  const r = stage.getBoundingClientRect();
  const { nx, ny } = screenToVideo(e.clientX - r.left, e.clientY - r.top);
  const c = detector.sampleAt(nx, ny);
  hunt.calibrating = false;
  screens.hunt.classList.remove('calibrating');
  if (!c || c.s < 0.25 || c.v < 0.25) {
    toast('Couleur trop terne : touche bien la partie orange de l\'icône');
    setPhase(hunt.phase);
    return;
  }
  detector.setTarget(c);
  store.setCalibration(c);
  toast(`Calibré ✓ (teinte ${Math.round(c.h)}°, saturation ${Math.round(c.s * 100)}%)`);
  setPhase(hunt.phase);
});

$('#btn-debug').addEventListener('click', () => {
  hunt.debug = !hunt.debug;
  screens.hunt.classList.toggle('debug', hunt.debug);
});
$('#btn-back').addEventListener('click', () => stopHunt());
$('#btn-flee').addEventListener('click', () => {
  if (hunt.phase !== 'encounter') return;
  setStatus('Tu as pris la fuite.');
  endEncounter();
});

/* ================================================================ Boutons & PWA */

$('#btn-hunt').addEventListener('click', startHunt);
$('#btn-me').addEventListener('click', () => show('me'));
$('#btn-dex').addEventListener('click', () => show('dex'));
$('#btn-dex-back').addEventListener('click', () => show('home'));
$('#btn-help').addEventListener('click', () => {
  openModal($('#tpl-help').innerHTML, [
    { label: 'Réinitialiser la calibration', onClick: resetCalibration },
    { label: 'Compris !', primary: true },
  ]);
});
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && !hunt.running) closeModal(); });

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  $('#btn-install').hidden = false;
});
$('#btn-install').addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $('#btn-install').hidden = true;
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
}

// QR code scanné avec l'appareil photo du téléphone (hors du jeu) : on explique comment capturer.
if (location.hash.includes('c=')) {
  const f = decodeClaude(location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  if (f) {
    setTimeout(() => openModal(cardHTML({ ...f, rarity: 'ami', desc: friendDesc(f) },
      '<p class="catch-msg">Pour l\'attraper : touche « Partir en chasse » et vise ce même QR code 📷</p>'),
    [{ label: 'Partir en chasse', primary: true, onClick: startHunt }]), 300);
  }
}

renderHome();
if (params.has('hunt') || params.has('demo')) startHunt();

// Accès pour le débogage dans la console.
window.claudeMonster = { hunt, detector, store, spawn, wildEncounter, onQR };
