import './style.css';
import {
  express, describe, temperText, traitsOf, ALL_TRAITS, traitLabel, randomName, cross,
} from './cats/genetics.js';
import { ViewManager } from './cats/views.js';
import { setFurQuality } from './cats/catModel.js';
import { ColorDetector } from './detector.js';
import { QRScanner } from './scanner.js';
import { wildGenome, encounterParams, rarityOf, RARITIES } from './wild.js';
import { encodeCat, decodeCat, drawQR } from './social.js';
import * as store from './store.js';
import { HOLD_MS, LOST_GRACE_MS } from './encounters.js';

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const seedOf = (id) => [...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 100000;
const QR_EVERY_MS = 300;
const params = new URLSearchParams(location.search);

/* ================================================================ Rendu 3D commun */

const mobile = window.matchMedia('(pointer: coarse)').matches;
setFurQuality(mobile ? 9 : 16);
const vm = new ViewManager($('#gl'));
const phCache = new Map();
const phOf = (c) => {
  if (!phCache.has(c.id)) phCache.set(c.id, express(c.genome));
  return phCache.get(c.id);
};

/* ================================================================ Navigation */

const screens = {
  home: $('#screen-home'), hunt: $('#screen-hunt'), cattery: $('#screen-cattery'), show: $('#screen-show'),
};
let current = 'home';
const screenViews = []; // vues 3D de l'écran courant (hors modale)
function clearScreenViews() { while (screenViews.length) vm.remove(screenViews.pop()); }

function show(name) {
  current = name;
  clearScreenViews();
  for (const [k, el] of Object.entries(screens)) el.classList.toggle('active', k === name);
  if (name === 'home') renderHome();
  if (name === 'cattery') renderCattery();
  if (name !== 'show') releaseWakeLock();
}

let toastTimer;
function toast(msg, ms = 2400) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/* ================================================================ Modale */

let modalViews = [];
function openModal(html, actions = [{ label: 'OK' }], { views = [] } = {}) {
  closeModal(true);
  $('#modal-body').innerHTML = html;
  const box = $('#modal-actions');
  box.innerHTML = '';
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = 'btn' + (a.primary ? ' primary' : '') + (a.danger ? ' danger' : '');
    b.textContent = a.label;
    b.onclick = () => { if (a.keepOpen) { a.onClick?.(b); return; } closeModal(); a.onClick?.(); };
    box.append(b);
  }
  $('#modal').classList.add('open');
  document.body.classList.add('modal-open');
  vm.modalMode = true;
  // Les vues sont créées après l'insertion du HTML (elles visent ses éléments).
  modalViews = views.map(({ sel, ...opts }) => vm.add($('#modal-body').querySelector(sel), { modal: true, ...opts }));
  return modalViews;
}
function closeModal(silent = false) {
  modalViews.forEach((v) => vm.remove(v));
  modalViews = [];
  $('#modal').classList.remove('open');
  document.body.classList.remove('modal-open');
  vm.modalMode = false;
  if (!silent) modalClosed?.();
}
let modalClosed = null;

function rarityBadge(ph) {
  const r = RARITIES[rarityOf(ph)];
  return `<span class="badge" style="--rar:${r.color}">${r.label}</span>`;
}

/** Fiche d'un chat dans la modale. */
function catSheet(cat, extra = '') {
  const ph = phOf(cat);
  const origin = cat.origin === 'friend' ? `Copie du chat de ${esc(cat.owner)}`
    : cat.origin === 'egg' ? `Né dans ta chatterie${cat.parents ? ` (${cat.parents.map(esc).join(' × ')})` : ''}`
      : 'Attrapé à l\'état sauvage';
  return `<div class="sheet">
    <div class="detail-view"></div>
    <h2>${esc(cat.name)}</h2>
    <div class="sheet-meta">${rarityBadge(ph)}<span>${temperText(ph)}</span></div>
    <p class="sheet-desc">${esc(describe(ph))}</p>
    <p class="muted">${origin}</p>${extra}</div>`;
}

/* ================================================================ Accueil */

function renderHome() {
  const s = store.get();
  $('#home-cats').textContent = s.cats.length;
  $('#home-disc').textContent = `${s.discovered.length}/${ALL_TRAITS.length}`;
  $('#home-balls').textContent = s.balls;
  const hero = s.cats.find((c) => c.id === s.companion) || s.cats[0];
  if (hero) {
    screenViews.push(vm.add($('#home-cat'), { phenotype: phOf(hero), seed: seedOf(hero.id), egg: false, fixed: true }));
  } else {
    // Pas encore de chat : un œuf mystère
    const g = wildGenome({ h: 30, s: 0.6, v: 0.8 });
    screenViews.push(vm.add($('#home-cat'), { phenotype: express(g), seed: 1, egg: true, fixed: true }));
  }
}

/* ================================================================ Chatterie */

let tab = 'cats';
let picking = null; // chat choisi pour un croisement, en attente de partenaire
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { tab = t.dataset.tab; renderCattery(); }));
vm.clipEl = $('#cattery-scroll');

function renderCattery() {
  clearScreenViews();
  const s = store.get();
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
  $('#tab-cats').textContent = s.cats.length;
  $('#tab-eggs').textContent = s.eggs.length ? `${s.eggs.length}/${store.MAX_EGGS}` : '';
  $('#tab-book').textContent = `${s.discovered.length}/${ALL_TRAITS.length}`;
  $('#pick-banner').hidden = !picking || tab !== 'cats';
  if (picking) $('#pick-text').textContent = `💞 Choisis un partenaire pour ${picking.name}`;
  const grid = $('#cattery-grid');
  grid.innerHTML = '';
  grid.className = tab === 'book' ? 'book' : 'grid';

  if (tab === 'cats') {
    if (!s.cats.length) { grid.innerHTML = '<p class="empty">Aucun chat pour l\'instant.<br>Pars en chasse : vise un objet coloré 📷</p>'; return; }
    for (const c of s.cats) {
      const ph = phOf(c);
      const card = document.createElement('button');
      card.className = 'card' + (picking?.id === c.id ? ' picked' : '');
      card.style.setProperty('--rar', RARITIES[rarityOf(ph)].color);
      card.innerHTML = `<div class="card-view"></div>
        <span class="card-name">${c.id === s.companion ? '⭐ ' : ''}${esc(c.name)}</span>
        <span class="card-sub">${ph.temperEmoji} ${esc(ph.patternLabel)}</span>
        ${c.origin === 'friend' ? `<span class="card-tag">de ${esc(c.owner)}</span>` : ''}`;
      card.onclick = () => (picking ? pickPartner(c) : openCat(c));
      grid.append(card);
      screenViews.push(vm.add(card.querySelector('.card-view'), { phenotype: ph, seed: seedOf(c.id), egg: false }));
    }
  } else if (tab === 'eggs') {
    if (!s.eggs.length) { grid.innerHTML = '<p class="empty">Pas d\'œuf.<br>Ouvre la fiche d\'un chat et touche « Croiser » 💞</p>'; return; }
    for (const e of s.eggs) {
      const card = document.createElement('button');
      card.className = 'card' + (e.left ? '' : ' ready');
      card.innerHTML = `<div class="card-view"></div>
        <span class="card-name">${e.parents.map(esc).join(' × ')}</span>
        <span class="card-sub">${e.left ? `éclot dans ${e.left} capture${e.left > 1 ? 's' : ''}` : '✨ prêt à éclore !'}</span>`;
      card.onclick = () => (e.left ? toast('Encore un peu de patience : pars attraper des chats !') : hatchEgg(e));
      grid.append(card);
      screenViews.push(vm.add(card.querySelector('.card-view'), { phenotype: express(e.genome), seed: seedOf(e.id), egg: true }));
    }
  } else {
    for (const t of ALL_TRAITS) {
      const known = s.discovered.includes(t);
      const row = document.createElement('div');
      row.className = 'trait' + (known ? ' known' : '');
      row.textContent = known ? `✓ ${traitLabel(t)}` : `？ ${traitLabel(t).split(' : ')[0]} : ???`;
      grid.append(row);
    }
  }
}

function openCat(c) {
  const s = store.get();
  openModal(catSheet(c), [
    { label: c.id === s.companion ? '⭐ Compagnon' : '⭐ En faire mon compagnon', onClick: () => { store.setCompanion(c.id); toast(`${c.name} est ton compagnon : c'est lui que tu montres en QR code`); renderCattery(); } },
    { label: '💞 Croiser', primary: true, onClick: () => startPick(c) },
    { label: '✏️ Renommer', onClick: () => {
      const n = prompt('Nouveau nom', c.name);
      if (n && n.trim()) { store.renameCat(c.id, n.trim().slice(0, 20)); renderCattery(); }
    } },
    { label: 'Relâcher', danger: true, onClick: () => {
      if (confirm(`Relâcher ${c.name} ? Il retournera à la vie sauvage.`)) { store.releaseCat(c.id); renderCattery(); }
    } },
  ], { views: [{ sel: '.detail-view', phenotype: phOf(c), seed: seedOf(c.id), egg: false }] });
}

function startPick(c) {
  if (store.get().eggs.length >= store.MAX_EGGS) { toast(`Pas plus de ${store.MAX_EGGS} œufs à la fois : fais-en éclore un d'abord`); return; }
  if (store.get().cats.length < 2) { toast('Il te faut au moins deux chats'); return; }
  picking = c;
  tab = 'cats';
  renderCattery();
}
$('#pick-cancel').addEventListener('click', () => { picking = null; renderCattery(); });

function pickPartner(c) {
  if (c.id === picking.id) { toast('Choisis un autre chat'); return; }
  const a = picking;
  picking = null;
  const { genome } = cross(a.genome, c.genome, 0.06);
  store.addEgg({ genome, parents: [a.name, c.name] });
  toast(`🥚 Un œuf de ${a.name} × ${c.name} ! Il éclora après ${store.HATCH_CAPTURES} captures.`, 3500);
  tab = 'eggs';
  renderCattery();
}

function hatchEgg(e) {
  const ph = express(e.genome);
  const [view] = openModal(`<div class="sheet"><div class="detail-view"></div><h2>Un œuf de ${e.parents.map(esc).join(' × ')}</h2><p class="muted">Il bouge… touche « Faire éclore » !</p></div>`, [
    { label: '🐣 Faire éclore', primary: true, keepOpen: true, onClick: (btn) => {
      btn.disabled = true;
      view.startHatch(() => {
        store.removeEgg(e.id);
        const { cat } = store.addCat({ name: randomName(), genome: e.genome, origin: 'egg', parents: e.parents });
        const fresh = store.discover(traitsOf(ph));
        if (fresh.length) store.addBalls(2 * fresh.length);
        setTimeout(() => {
          openModal(catSheet(cat, discoveriesHTML(fresh)), [{ label: 'Super !', primary: true, onClick: renderCattery }],
            { views: [{ sel: '.detail-view', phenotype: phOf(cat), seed: seedOf(cat.id), egg: false }] });
        }, 1300);
      });
    } },
  ], { views: [{ sel: '.detail-view', phenotype: ph, seed: seedOf(e.id), egg: true }] });
}

function discoveriesHTML(fresh) {
  if (!fresh.length) return '';
  return `<div class="discover"><b>📖 Nouveau dans le carnet (+${2 * fresh.length} pelotes)</b><ul>${fresh.map((t) => `<li>${esc(traitLabel(t))}</li>`).join('')}</ul></div>`;
}

$('#btn-cattery-back').addEventListener('click', () => { picking = null; show('home'); });

/* ================================================================ Compagnon en QR */

let wakeLock = null;
async function showCompanion() {
  const s = store.get();
  if (!s.cats.length) { toast('Attrape d\'abord un chat !'); return; }
  let c = s.cats.find((x) => x.id === s.companion);
  if (!c) { c = s.cats[0]; store.setCompanion(c.id); }
  if (!s.player.pseudo) {
    const p = prompt('Ton pseudo (pour que tes amis sachent à qui est ce chat)', '');
    if (!p || !p.trim()) return;
    store.setPseudo(p.trim().slice(0, 20));
  }
  show('show');
  $('#show-name').textContent = c.name;
  $('#show-owner').textContent = `le chat de ${s.player.pseudo}`;
  drawQR($('#qr-canvas'), encodeCat({ playerId: s.player.id, catId: c.id, name: c.name, owner: s.player.pseudo, genome: c.genome }));
  screenViews.push(vm.add($('#show-cat'), { phenotype: phOf(c), seed: seedOf(c.id), egg: false, fixed: true }));
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* pas grave */ }
}
function releaseWakeLock() { wakeLock?.release?.().catch(() => {}); wakeLock = null; }
$('#btn-show-back').addEventListener('click', () => show('home'));
$('#btn-show-change').addEventListener('click', () => { tab = 'cats'; show('cattery'); toast('Ouvre la fiche d\'un chat → « En faire mon compagnon »'); });

/* ================================================================ Chasse (AR) */

const stage = $('#stage');
const video = $('#video');
const overlay = $('#overlay');
const octx = overlay.getContext('2d');
const maskCanvas = $('#mask');
const mctx = maskCanvas.getContext('2d');
const anchorEl = $('#cat-anchor');
const ring = $('#ring');
const ballEl = $('#ball');
const statusEl = $('#status');
const hintEl = $('#hint');

const detector = new ColorDetector();
const scanner = new QRScanner();

const hunt = {
  running: false,
  demo: false,
  demoHue: Math.random() * 360,
  phase: 'idle',      // idle | scanning | checking | appearing | encounter | throwing | capturing
  holdStart: null, lostAt: 0, hold: 0, // visée : début, perte momentanée, progression 0..1
  msgUntil: 0,        // garde un message d'état affiché jusqu'à cette heure
  usedWait: 0,        // > 0 : l'objet visé a déjà été fouillé (ms restantes)
  lastP: null, lastHue: 0,
  det: null,
  anchor: null,       // {x, y, size} : position lissée de l'objet (ou du QR) à l'écran
  anchorFrom: 'color',
  enc: null,          // rencontre en cours : { kind, cat, ph, params }
  view: null,         // vue 3D du chat
  pos: null, size: 0,
  dodgeX: 0, dodgeTarget: 0, nextDodge: 0,
  attempts: 0,
  ringT0: 0,
  cooldownUntil: 0,
  qrBusy: false, lastQr: 0, qrSeenAt: 0,
  debug: false,
};
let stream = null;
let rafId = 0;
const notices = new Map();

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

/** Coordonnées vidéo normalisées -> écran (la vidéo est en object-fit: cover). */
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
function setAnchor(p, size, from, k = 0.25) {
  if (!hunt.anchor || hunt.anchorFrom !== from) k = 1;
  hunt.anchorFrom = from;
  hunt.anchor = k < 1
    ? { x: lerp(hunt.anchor.x, p.x, k), y: lerp(hunt.anchor.y, p.y, k), size: lerp(hunt.anchor.size, size, k) }
    : { x: p.x, y: p.y, size };
}

const setStatus = (t) => { statusEl.textContent = t; };
const setHint = (t) => { hintEl.textContent = t || ''; };

async function startHunt() {
  show('hunt');
  hunt.running = true;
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
document.addEventListener('visibilitychange', () => { if (document.hidden && hunt.running) stopHunt(); });

function setPhase(p) {
  hunt.phase = p;
  screens.hunt.dataset.phase = p;
  $('#btn-flee').hidden = p !== 'encounter';
  if (p === 'scanning') {
    setStatus(hunt.demo ? 'Mode démo : un chat va sortir…' : 'Vise un objet coloré ou le QR code d\'un ami 🔍');
    setHint('');
  } else if (p === 'encounter') {
    setHint(hunt.enc.params.hint + ' Glisse la pelote vers le haut ↑');
  }
}

/* ---- Boucle */

function loop(now) {
  if (!hunt.running) return;
  rafId = requestAnimationFrame(loop);
  let det = null;
  const live = !hunt.demo && video.readyState >= 2 && video.videoWidth;
  if (hunt.demo) {
    const t = now / 1000;
    det = { found: true, cx: 0.5 + Math.sin(t * 0.7) * 0.04, cy: 0.66, x: 0.42, y: 0.6, w: 0.16, h: 0.1, color: { h: hunt.demoHue, s: 0.75, v: 0.85, h2: null } };
  } else if (live) {
    det = detector.detect(video, video.videoWidth, video.videoHeight);
  }
  hunt.det = det;
  handleDetection(det, now);
  if (live && !hunt.qrBusy && now - hunt.lastQr > QR_EVERY_MS &&
      (hunt.phase === 'scanning' || (hunt.enc?.kind === 'friend' && hunt.phase === 'encounter'))) {
    scanQR(now);
  }
  drawOverlay(det);
  if (hunt.debug && live) drawMask();
  updateCat(now);
}

function handleDetection(det, now) {
  const { cw, ch } = stageSize();
  const scanning = hunt.phase === 'scanning';
  if (det && det.found) {
    const p = videoToScreen(det.cx, det.cy);
    const m = mapping();
    const size = Math.max(det.w * m.vw * m.sc, det.h * m.vh * m.sc);
    // Même objet que l'image précédente : position proche et même couleur.
    const same = hunt.lastP && Math.hypot(p.x - hunt.lastP.x, p.y - hunt.lastP.y) < 0.2 * Math.min(cw, ch) &&
      hueDist(det.color.h, hunt.lastHue) < 25;
    hunt.lastP = p;
    hunt.lastHue = det.color.h;
    if (hunt.enc?.kind !== 'friend' && (scanning || same)) setAnchor(p, size, 'color');
    // Objet déjà fouillé ? (pas en mode démo)
    hunt.usedWait = scanning && !hunt.demo ? store.objectWaitFor(det.color) : 0;
    if (hunt.usedWait) hunt.holdStart = null;
    else if (!same || hunt.holdStart == null) hunt.holdStart = now;
    hunt.lostAt = 0;
  } else {
    hunt.usedWait = 0;
    if (hunt.holdStart != null) {
      if (!hunt.lostAt) hunt.lostAt = now;
      else if (now - hunt.lostAt > LOST_GRACE_MS) hunt.holdStart = null;
    }
  }
  hunt.hold = hunt.holdStart == null ? 0 : Math.min(1, (now - hunt.holdStart) / HOLD_MS);

  if (!scanning) return;
  if (hunt.hold >= 1 && det?.found && now > hunt.cooldownUntil && now - hunt.qrSeenAt > 1500) {
    if (hunt.demo) spawnWild(det.color);
    else checkThenSpawn(det.color);
  } else if (!hunt.demo && now > hunt.msgUntil) {
    if (hunt.usedWait) setStatus(`Objet déjà fouillé… essaie une autre couleur (ou reviens dans ${Math.ceil(hunt.usedWait / 60000)} min)`);
    else if (hunt.hold > 0) setStatus('Quelque chose bouge là-dedans… ne bouge plus ! 🐾');
    else setStatus(store.wildChance() < 0.6 ? 'Les chats se font discrets… vise un objet coloré 🔍' : 'Vise un objet coloré ou le QR code d\'un ami 🔍');
  }
}

/** Avant de faire sortir un sauvage, on vérifie que ce n'est pas le QR d'un ami. */
async function checkThenSpawn(color) {
  setPhase('checking');
  hunt.qrBusy = true;
  let res = null;
  try { res = await scanner.scan(video); } catch { /* ignore */ }
  hunt.qrBusy = false;
  hunt.lastQr = performance.now();
  if (hunt.phase !== 'checking') return;
  if (res && onQR(res)) return;
  if (hunt.phase !== 'checking') return;
  // L'objet est fouillé : il ne redonnera rien avant un moment, chat ou pas.
  store.rememberObject(color);
  if (Math.random() < store.wildChance()) { store.noteWild(); spawnWild(color); return; }
  nothingHere();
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
  const f = decodeCat(res.data);
  const now = performance.now();
  if (!f) { notice('unknown', 'Ce QR code ne cache pas de chat 🤔'); return false; }
  hunt.qrSeenAt = now;
  const p = videoToScreen(res.cx, res.cy);
  const m = mapping();
  const size = Math.max(res.w * m.vw * m.sc, res.h * m.vh * m.sc);
  const key = `${f.playerId}:${f.catId}`;
  if (hunt.enc?.kind === 'friend' && hunt.enc.key === key) { setAnchor(p, size, 'qr', 0.35); return false; }
  if (hunt.phase !== 'scanning' && hunt.phase !== 'checking') return false;
  const s = store.get();
  if (f.playerId === s.player.id) { notice('self', 'C\'est ton propre chat 😄 Fais-le scanner par un ami !'); return false; }
  if (store.hasFriendCat(key)) { notice('dup' + key, `Tu as déjà le chat ${f.name} de ${f.owner}`); return false; }
  if (now < hunt.cooldownUntil) return false;
  setAnchor(p, size, 'qr');
  spawn({ kind: 'friend', key, cat: { id: 'f' + f.catId, name: f.name, genome: f.genome, origin: 'friend', owner: f.owner, from: key } });
  return true;
}

function drawOverlay(det) {
  const { cw, ch } = stageSize();
  octx.clearRect(0, 0, cw, ch);
  const scanning = hunt.phase === 'scanning';
  if (scanning && !(det && det.found && (hunt.hold > 0 || hunt.usedWait))) {
    const s = Math.min(cw, ch) * 0.28, x = cw / 2 - s / 2, y = ch / 2 - s / 2, l = s * 0.22;
    octx.strokeStyle = 'rgba(255,255,255,.7)';
    octx.lineWidth = 3;
    octx.beginPath();
    for (const [px, py, dx, dy] of [[x, y, 1, 1], [x + s, y, -1, 1], [x, y + s, 1, -1], [x + s, y + s, -1, -1]]) {
      octx.moveTo(px, py + dy * l); octx.lineTo(px, py); octx.lineTo(px + dx * l, py);
    }
    octx.stroke();
  }
  if (det && det.found && (scanning || hunt.debug) && !hunt.demo) {
    const a = videoToScreen(det.x, det.y), b = videoToScreen(det.x + det.w, det.y + det.h);
    const pad = 10;
    octx.lineWidth = 3;
    octx.strokeStyle = hunt.usedWait && scanning ? 'rgba(255,255,255,.45)' : `hsl(${det.color.h} 90% 70%)`;
    octx.setLineDash(hunt.usedWait && scanning ? [8, 8] : []);
    octx.strokeRect(a.x - pad, a.y - pad, b.x - a.x + pad * 2, b.y - a.y + pad * 2);
    octx.setLineDash([]);
    if (scanning && !hunt.usedWait) {
      const c = videoToScreen(det.cx, det.cy);
      const r = Math.max(b.x - a.x, b.y - a.y) / 2 + 22;
      octx.strokeStyle = '#fff';
      octx.lineWidth = 5;
      octx.beginPath();
      octx.arc(c.x, c.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hunt.hold);
      octx.stroke();
    }
    if (hunt.debug) {
      octx.fillStyle = '#fff';
      octx.font = '12px system-ui';
      octx.fillText(`teinte ${Math.round(det.color.h)}° · sat ${det.color.s.toFixed(2)} · aire ${(det.area * 100).toFixed(1)}% · compacité ${det.fill.toFixed(2)}`, a.x - pad, a.y - pad - 6);
    }
  }
}

function drawMask() {
  const { W, H, mask, hue, lastData } = detector;
  if (!mask || !lastData) return;
  if (maskCanvas.width !== W || maskCanvas.height !== H) { maskCanvas.width = W; maskCanvas.height = H; }
  const img = mctx.createImageData(W, H);
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    if (mask[i]) {
      const k = (n) => { const x = (n + hue[i] / 30) % 12; return 255 * (0.6 - 0.4 * Math.max(-1, Math.min(x - 3, 9 - x, 1))); };
      img.data[p] = k(0); img.data[p + 1] = k(8); img.data[p + 2] = k(4);
    } else {
      const g = (lastData[p] + lastData[p + 1] + lastData[p + 2]) / 9;
      img.data[p] = img.data[p + 1] = img.data[p + 2] = g;
    }
    img.data[p + 3] = 255;
  }
  mctx.putImageData(img, 0, 0);
}

/* ---- Chat */

function nothingHere() {
  hunt.holdStart = null;
  hunt.cooldownUntil = performance.now() + 1500;
  setPhase('scanning');
  setStatus('Rien ici… essaie un autre objet 🐾');
  hunt.msgUntil = performance.now() + 2000;
  const a = hunt.anchor;
  if (a) floatText('Rien ici…', a.x, a.y);
}

function spawnWild(color) {
  const genome = wildGenome(color);
  spawn({ kind: 'wild', cat: { id: 'w' + Math.floor(Math.random() * 1e9), name: randomName(), genome, origin: 'wild' } });
}

function spawn(enc) {
  enc.ph = express(enc.cat.genome);
  enc.params = encounterParams(enc.ph, { friend: enc.kind === 'friend' });
  hunt.enc = enc;
  hunt.attempts = 0;
  hunt.pos = null;
  hunt.size = 0;
  hunt.dodgeX = hunt.dodgeTarget = 0;
  hunt.nextDodge = performance.now() + 2500;
  store.stat('encounters');
  updateCat(performance.now());
  anchorEl.className = 'visible appearing';
  hunt.view = vm.add(anchorEl, { phenotype: enc.ph, seed: seedOf(enc.cat.id), egg: false, fixed: true });
  ring.style.borderColor = RARITIES[enc.params.rarity].color;
  setPhase('appearing');
  setStatus(enc.kind === 'friend' ? `Le chat de ${enc.cat.owner} sort de son QR code !` : 'Un chat sauvage sort de sa cachette !');
  navigator.vibrate?.(60);
  if (hunt.anchor) puff(hunt.anchor.x, hunt.anchor.y, hunt.anchor.size);
  setTimeout(() => {
    if (hunt.phase !== 'appearing') return;
    anchorEl.className = 'visible';
    const r = RARITIES[enc.params.rarity];
    setStatus(`${enc.cat.name} · ${enc.kind === 'friend' ? 'Ami' : r.label} · ${enc.ph.temperEmoji} ${enc.ph.temperLabel}`);
    hunt.ringT0 = performance.now();
    setPhase('encounter');
    resetBall();
  }, 900);
}

function endEncounter(silent = false) {
  if (hunt.view) vm.remove(hunt.view);
  hunt.view = null;
  hunt.enc = null;
  anchorEl.className = '';
  ring.style.opacity = '';
  hunt.holdStart = null;
  hunt.hold = 0;
  hunt.anchorFrom = 'color';
  hunt.cooldownUntil = performance.now() + (silent ? 800 : 3000);
  hunt.demoHue = Math.random() * 360;
  resetBall();
  if (!silent) setPhase('scanning');
}

function updateCat(now) {
  if (!hunt.enc) return;
  const { cw, ch } = stageSize();
  const a = hunt.anchor || { x: cw / 2, y: ch / 2, size: 80 };
  const size = clamp(a.size * 2, 190, Math.min(cw * 0.85, ch * 0.42));
  hunt.size = hunt.size ? lerp(hunt.size, size, 0.08) : size;
  const s = hunt.size;

  if (hunt.phase === 'encounter' && hunt.enc.params.dodge && now > hunt.nextDodge) {
    hunt.dodgeTarget = hunt.dodgeTarget ? 0 : (Math.random() < 0.5 ? -1 : 1) * s * (0.3 + Math.random() * 0.3);
    hunt.nextDodge = now + 1200 + Math.random() * 2200;
  }
  hunt.dodgeX = lerp(hunt.dodgeX, hunt.dodgeTarget, 0.15);

  // Le chat se pose sur l'objet : le bas de sa vue touche le haut de l'objet.
  const tx = clamp(a.x + hunt.dodgeX, s / 2, cw - s / 2);
  const ty = clamp(a.y - a.size * 0.35 - s * 0.42, s * 0.5 + 60, ch - 250 - s * 0.1);
  if (!hunt.pos) hunt.pos = { x: tx, y: ty };
  else if (hunt.phase !== 'capturing') {
    hunt.pos.x = lerp(hunt.pos.x, tx, 0.12);
    hunt.pos.y = lerp(hunt.pos.y, ty, 0.12);
  }
  anchorEl.style.width = anchorEl.style.height = s + 'px';
  anchorEl.style.left = hunt.pos.x - s / 2 + 'px';
  anchorEl.style.top = hunt.pos.y - s / 2 + 'px';

  const d = s * 0.75;
  ring.style.width = ring.style.height = d + 'px';
  ring.style.transform = `translate(${hunt.pos.x - d / 2}px, ${hunt.pos.y - d / 2 + s * 0.08}px) scale(${ringScale(now)})`;
}

function ringScale(now) {
  if (!hunt.enc) return 1;
  return 0.3 + 0.7 * (0.5 + 0.5 * Math.cos(((now - hunt.ringT0) / hunt.enc.params.ring) * Math.PI * 2));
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
function puff(x, y, size) { fx('puff', x, y, '', 1000).style.setProperty('--s', Math.max(90, size * 1.6) + 'px'); }
function floatText(text, x, y) { fx('float-text', x, y, text, 1200); }
function confetti(x, y) {
  const colors = ['#ffb547', '#ff6fa5', '#6fe0a5', '#7fd3ff', '#c58bff', '#fff'];
  for (let i = 0; i < 36; i++) {
    const el = fx('confetti', x, y, '', 1400);
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 160;
    el.style.setProperty('--dx', Math.cos(a) * d + 'px');
    el.style.setProperty('--dy', Math.sin(a) * d - 60 + 'px');
    el.style.setProperty('--r', Math.random() * 720 - 360 + 'deg');
    el.style.background = colors[i % colors.length];
  }
}

/* ---- Pelote */

let ballPos = { x: 0, y: 0 };
function setBall(x, y, s = 1, r = 0) {
  ballPos = { x, y };
  ballEl.style.transform = `translate(${x - 32}px, ${y - 32}px) scale(${s}) rotate(${r}deg)`;
}
function resetBall() {
  const { cw, ch } = stageSize();
  ballEl.classList.remove('shake', 'burst', 'caught', 'flying', 'drop');
  setBall(cw / 2, ch - 175);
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
  if (store.get().balls <= 0) { toast(`Plus de pelotes ! Prochaine dans ${Math.ceil(store.nextBallIn() / 1000)} s`); return; }
  ballEl.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, samples: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
  ballEl.classList.add('grabbed');
});
ballEl.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const r = stage.getBoundingClientRect();
  setBall(e.clientX - r.left, e.clientY - r.top, 1.05);
  drag.samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp }); // heure réelle du geste, même si l'image est en retard
  if (drag.samples.length > 12) drag.samples.shift();
});
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  ballEl.classList.remove('grabbed');
  const S = drag.samples;
  drag = null;
  const last = S[S.length - 1];
  // fenêtre de vitesse ancrée sur le dernier échantillon (robuste aux images lentes)
  const recent = S.filter((s) => last.t - s.t < 150);
  if (hunt.phase === 'encounter') {
    let vx = 0, vy = 0;
    if (recent.length >= 2) {
      const a = recent[0], dt = Math.max(16, last.t - a.t);
      vx = (last.x - a.x) / dt; vy = (last.y - a.y) / dt;
    }
    // glissé franc mais lent (ou images en retard) : lancer standard
    if (vy > -0.35 && S[0].y - last.y > 90) { vy = -0.9; vx = (last.x - S[0].x) / 300; }
    if (vy < -0.35) { throwBall(vx, vy); return; }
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
  const at = (t) => [lerp(sx, ex, t), lerp(sy, ey, t) - Math.sin(Math.PI * t) * arc];
  let tPrev = 0;
  const step = () => {
    const now = performance.now();
    const t = Math.min(1, (now - t0) / T);
    // test de collision sur tout le trajet depuis l'image précédente (images lentes ou sautées)
    if (hunt.enc && hunt.pos) {
      const n = Math.max(1, Math.ceil((t - tPrev) / 0.02));
      for (let i = 1; i <= n; i++) {
        const ti = tPrev + (t - tPrev) * i / n;
        const [hx, hy] = at(ti);
        if (Math.hypot(hx - sx, hy - sy) < 30) continue;
        if (Math.hypot(hx - hunt.pos.x, hy - hunt.pos.y) < hunt.size * 0.36) { setBall(hx, hy, 1 - 0.5 * ti); onHit(now); return; }
      }
    }
    tPrev = t;
    const [x, y] = at(t);
    setBall(x, y, 1 - 0.5 * t, t * 900);
    if (t < 1) requestAnimationFrame(step);
    else onMiss();
  };
  requestAnimationFrame(step);
}

function onMiss() {
  ballEl.classList.remove('flying');
  if (!hunt.enc) { resetBall(); return; }
  floatText('Raté !', ballPos.x, ballPos.y);
  setTimeout(() => { resetBall(); if (hunt.phase === 'throwing') setPhase('encounter'); }, 300);
}

async function onHit(now) {
  const enc = hunt.enc;
  const q = throwQuality(now);
  setPhase('capturing');
  setHint('');
  store.stat('hits');
  hunt.attempts++;
  ballEl.classList.remove('flying');
  floatText(q.label, hunt.pos.x, hunt.pos.y - hunt.size * 0.4);
  anchorEl.className = 'visible absorbed';
  const c = { ...hunt.pos };
  setBall(c.x, c.y, 0.8);
  await sleep(450);
  ballEl.classList.add('drop');
  setBall(c.x, c.y + hunt.size * 0.3, 0.8);
  await sleep(350);
  ballEl.classList.remove('drop');
  const p = Math.min(0.95, enc.params.catch * q.mult * (1 + 0.1 * (hunt.attempts - 1)));
  const success = Math.random() < p;
  const shakes = success ? 3 : Math.floor(Math.random() * 3);
  for (let i = 0; i < shakes; i++) {
    ballEl.classList.add('shake');
    navigator.vibrate?.(30);
    await sleep(600);
    ballEl.classList.remove('shake');
    await sleep(250);
    if (!hunt.running || hunt.enc !== enc) return;
  }
  if (success) caught(enc);
  else breakOut(enc);
}

function caught(enc) {
  const { cat, readyEggs } = store.addCat({ name: enc.cat.name, genome: enc.cat.genome, origin: enc.cat.origin, owner: enc.cat.owner, from: enc.cat.from });
  const fresh = store.discover(traitsOf(enc.ph));
  if (fresh.length) store.addBalls(2 * fresh.length);
  ballEl.classList.add('caught');
  navigator.vibrate?.([80, 60, 160]);
  confetti(ballPos.x, ballPos.y);
  setStatus(`${cat.name} attrapé !`);
  updateBallCount();
  const eggs = readyEggs ? `<p class="catch-msg">🥚 ${readyEggs > 1 ? `${readyEggs} œufs sont prêts` : 'Un œuf est prêt'} à éclore dans ta chatterie !</p>` : '';
  setTimeout(() => {
    if (hunt.view) { vm.remove(hunt.view); hunt.view = null; }
    modalClosed = () => { modalClosed = null; if (hunt.running) endEncounter(); };
    openModal(catSheet(cat, discoveriesHTML(fresh) + eggs), [
      { label: 'Chatterie', onClick: () => { modalClosed = null; tab = readyEggs ? 'eggs' : 'cats'; stopHunt(false); show('cattery'); } },
      { label: 'Continuer', primary: true },
    ], { views: [{ sel: '.detail-view', phenotype: phOf(cat), seed: seedOf(cat.id), egg: false }] });
  }, 900);
}

function breakOut(enc) {
  ballEl.classList.add('burst');
  anchorEl.className = 'visible appearing';
  setTimeout(() => {
    if (hunt.enc !== enc) return;
    if (Math.random() < enc.params.flee) {
      anchorEl.className = 'visible fled';
      setStatus(`${enc.cat.name} s'est enfui… 💨`);
      setTimeout(() => endEncounter(), 900);
    } else {
      anchorEl.className = 'visible';
      setStatus(`Raté ! ${enc.cat.name} s'est échappé de la pelote !`);
      resetBall();
      setPhase('encounter');
    }
  }, 600);
}

$('#btn-debug').addEventListener('click', () => {
  hunt.debug = !hunt.debug;
  screens.hunt.classList.toggle('debug', hunt.debug);
});
$('#btn-back').addEventListener('click', () => stopHunt());
$('#btn-flee').addEventListener('click', () => {
  if (hunt.phase !== 'encounter') return;
  setStatus('Tu l\'as laissé filer.');
  endEncounter();
});

/* ================================================================ Boutons & PWA */

$('#btn-hunt').addEventListener('click', startHunt);
$('#btn-cattery').addEventListener('click', () => show('cattery'));
$('#btn-share').addEventListener('click', showCompanion);
$('#btn-help').addEventListener('click', () => openModal($('#tpl-help').innerHTML, [{ label: 'Compris !', primary: true }]));
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; $('#btn-install').hidden = false; });
$('#btn-install').addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $('#btn-install').hidden = true;
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
}

// QR code scanné avec l'appareil photo (hors du jeu) : on explique comment attraper ce chat.
if (location.hash.includes('c=')) {
  const f = decodeCat(location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  if (f) {
    const cat = { id: 'f' + f.catId, name: f.name, genome: f.genome, origin: 'friend', owner: f.owner };
    setTimeout(() => openModal(catSheet(cat, '<p class="catch-msg">Pour l\'attraper : touche « Partir en chasse » et vise ce même QR code 📷</p>'),
      [{ label: 'Partir en chasse', primary: true, onClick: startHunt }],
      { views: [{ sel: '.detail-view', phenotype: phOf(cat), seed: seedOf(cat.id), egg: false }] }), 300);
  }
}

show('home');
if (params.has('hunt') || params.has('demo')) startHunt();

// Accès pour le débogage dans la console.
window.chats = { hunt, store, vm, spawnWild };
