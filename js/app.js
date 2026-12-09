import { ClaudeDetector } from './detector.js';
import { MONSTERS, RARITIES, BODY_CENTER, VIEWBOX, pickRandomMonster, monsterDataURL, isAvailable } from './monsters.js';
import * as store from './store.js';

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const IMG_RATIO = VIEWBOX.h / VIEWBOX.w; // hauteur / largeur de l'image d'un monstre
const STABLE_FRAMES = 12;                // images consécutives avant apparition
const params = new URLSearchParams(location.search);

/* ---------------------------------------------------------------- Navigation */

const screens = { home: $('#screen-home'), hunt: $('#screen-hunt'), dex: $('#screen-dex') };
function show(name) {
  for (const [k, el] of Object.entries(screens)) el.classList.toggle('active', k === name);
  if (name === 'home') renderHome();
  if (name === 'dex') renderDex();
}

let toastTimer;
function toast(msg, ms = 2200) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/* ---------------------------------------------------------------- Modale */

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

function cardHTML(m, extra = '') {
  const r = RARITIES[m.rarity];
  return `<div class="card" style="--rar:${r.color}">
    <img src="${monsterDataURL(m)}" alt="${m.name}">
    <div class="card-meta"><span class="num">#${String(m.num).padStart(3, '0')}</span><span class="badge">${r.label}</span></div>
    <h2>${m.name}</h2>
    <p>${m.desc}</p>${extra}</div>`;
}

/* ---------------------------------------------------------------- Accueil & Claudédex */

function renderHome() {
  const s = store.get();
  const ids = Object.keys(s.caught);
  $('#home-dex-count').textContent = `${ids.length}/${MONSTERS.length}`;
  $('#home-balls').textContent = s.balls;
  const hero = ids.length ? MONSTERS.find((m) => m.id === ids[Math.floor(Math.random() * ids.length)]) : null;
  $('#home-hero').src = monsterDataURL(hero);
}

function renderDex() {
  const s = store.get();
  const grid = $('#dex-grid');
  grid.innerHTML = '';
  let n = 0;
  for (const m of MONSTERS) {
    const c = s.caught[m.id];
    if (c) n++;
    const card = document.createElement('button');
    card.className = 'dex-card' + (c ? '' : ' unknown');
    card.style.setProperty('--rar', RARITIES[m.rarity].color);
    card.innerHTML = `<span class="dex-num">#${String(m.num).padStart(3, '0')}</span>
      <img alt="" src="${monsterDataURL(m)}">
      <span class="dex-name">${c ? m.name : '???'}</span>
      ${c ? `<span class="dex-count">×${c.count}</span>` : ''}`;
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
  $('#dex-progress').textContent = `${n}/${MONSTERS.length}`;
}

/* ---------------------------------------------------------------- Chasse (AR) */

const stage = $('#stage');
const video = $('#video');
const overlay = $('#overlay');
const octx = overlay.getContext('2d');
const maskCanvas = $('#mask');
const mctx = maskCanvas.getContext('2d');
const wrap = $('#monster-wrap');
const monsterImg = $('#monster');
const ring = $('#ring');
const ballEl = $('#ball');
const statusEl = $('#status');
const hintEl = $('#hint');

const detector = new ClaudeDetector({ target: store.get().calibration || undefined });

const hunt = {
  running: false,
  demo: false,
  phase: 'idle',      // idle | scanning | appearing | encounter | throwing | capturing
  streak: 0,
  lastP: null,
  lastSeen: 0,
  det: null,
  anchor: null,       // {x, y, size} en pixels écran (position lissée de l'icône)
  monster: null,
  pos: null,          // centre du corps du monstre à l'écran
  size: 0,            // largeur du monstre à l'écran
  dodgeX: 0, dodgeTarget: 0, nextDodge: 0,
  attempts: 0,
  ringT0: 0,
  cooldownUntil: 0,
  calibrating: false,
  debug: false,
};
let stream = null;
let rafId = 0;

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

function setStatus(t) { statusEl.textContent = t; }
function setHint(t) { hintEl.textContent = t || ''; }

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

function stopHunt() {
  hunt.running = false;
  cancelAnimationFrame(rafId);
  stopStream();
  endEncounter(true);
  hunt.phase = 'idle';
  show('home');
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && hunt.running) stopHunt();
});

function setPhase(p) {
  hunt.phase = p;
  screens.hunt.dataset.phase = p;
  $('#btn-flee').hidden = !(p === 'encounter');
  if (p === 'scanning') {
    setStatus(hunt.demo ? 'Mode démo : un Claude va apparaître…' : 'Cherche une icône Claude sur un écran 🔍');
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
  if (hunt.demo) {
    const t = now / 1000;
    det = { found: true, cx: 0.5 + Math.sin(t * 0.7) * 0.04, cy: 0.62, x: 0.42, y: 0.56, w: 0.16, h: 0.12 };
  } else if (video.readyState >= 2 && video.videoWidth) {
    det = detector.detect(video, video.videoWidth, video.videoHeight);
  }
  hunt.det = det;
  handleDetection(det, now);
  drawOverlay(det);
  if (hunt.debug && !hunt.demo) drawMask();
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
    hunt.lastSeen = now;
    const k = hunt.anchor ? 0.25 : 1;
    hunt.anchor = hunt.anchor
      ? { x: lerp(hunt.anchor.x, p.x, k), y: lerp(hunt.anchor.y, p.y, k), size: lerp(hunt.anchor.size, size, k) }
      : { x: p.x, y: p.y, size };
  } else {
    hunt.streak = Math.max(0, hunt.streak - 2);
  }

  if (hunt.phase === 'scanning' && !hunt.calibrating) {
    if (hunt.streak >= STABLE_FRAMES && now > hunt.cooldownUntil) spawn();
    else if (!hunt.demo) {
      setStatus(hunt.streak > 0 ? 'Icône Claude repérée… ne bouge plus ! ✨' : 'Cherche une icône Claude sur un écran 🔍');
    }
  }
}

function drawOverlay(det) {
  const { cw, ch } = stageSize();
  octx.clearRect(0, 0, cw, ch);
  const scanning = hunt.phase === 'scanning';

  if (scanning && !(det && det.found && hunt.streak > 0)) {
    // viseur central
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

function spawn() {
  const m = pickRandomMonster();
  hunt.monster = m;
  hunt.attempts = 0;
  hunt.pos = null;
  hunt.dodgeX = hunt.dodgeTarget = 0;
  hunt.nextDodge = performance.now() + 2500;
  store.stat('encounters');
  monsterImg.src = monsterDataURL(m);
  ring.style.borderColor = RARITIES[m.rarity].color;
  wrap.className = 'visible appearing';
  setPhase('appearing');
  setStatus('Un Claude déguisé surgit de l\'écran !');
  navigator.vibrate?.(60);
  if (hunt.anchor) puff(hunt.anchor.x, hunt.anchor.y, hunt.anchor.size);
  updateMonster(performance.now());
  setTimeout(() => {
    if (hunt.phase !== 'appearing') return;
    wrap.className = 'visible';
    setStatus(`${m.name} · ${RARITIES[m.rarity].label}`);
    hunt.ringT0 = performance.now();
    setPhase('encounter');
    resetBall();
  }, 900);
}

function endEncounter(silent = false) {
  hunt.monster = null;
  wrap.className = '';
  hunt.streak = 0;
  hunt.cooldownUntil = performance.now() + (silent ? 800 : 3000);
  resetBall();
  if (!silent) setPhase('scanning');
}

function targetSize() {
  const { cw, ch } = stageSize();
  const a = hunt.anchor || { size: 80 };
  return clamp(a.size * 1.7, 150, Math.min(cw, ch * 0.6) * 0.6);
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

  // Le monstre se tient juste au-dessus de l'icône dont il est sorti.
  const topLimit = BODY_CENTER.y * IMG_RATIO * s + 64;
  const bottomLimit = ch - 240 - (1 - BODY_CENTER.y) * IMG_RATIO * s;
  const tx = clamp(a.x + hunt.dodgeX, s / 2, cw - s / 2);
  const ty = topLimit < bottomLimit ? clamp(a.y - a.size * 0.4 - s * 0.25, topLimit, bottomLimit) : ch * 0.42;
  if (!hunt.pos) hunt.pos = { x: tx, y: ty };
  else if (hunt.phase !== 'capturing') {
    hunt.pos.x = lerp(hunt.pos.x, tx, 0.12);
    hunt.pos.y = lerp(hunt.pos.y, ty, 0.12);
  }
  wrap.style.width = s + 'px';
  wrap.style.transform = `translate(${hunt.pos.x - s / 2}px, ${hunt.pos.y - BODY_CENTER.y * IMG_RATIO * s}px)`;

  // Anneau de visée qui pulse.
  const d = s * 0.95;
  ring.style.width = ring.style.height = d + 'px';
  ring.style.left = (s - d) / 2 + 'px';
  ring.style.top = BODY_CENTER.y * IMG_RATIO * s - d / 2 + 'px';
  ring.style.transform = `scale(${ringScale(now)})`;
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
  const n = s.balls;
  $('#hunt-balls').textContent = n;
  $('#home-balls').textContent = n;
  const next = store.nextBallIn();
  $('#hunt-regen').textContent = next ? ` +1 dans ${Math.ceil(next / 1000)} s` : '';
  ballEl.classList.toggle('empty', n <= 0);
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
    const s = 1 - 0.5 * t;
    setBall(x, y, s, t * 900);
    if (t > 0.15 && hunt.monster && hunt.pos) {
      if (Math.hypot(x - hunt.pos.x, y - hunt.pos.y) < hunt.size * 0.45) { onHit(now); return; }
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
  floatText(q.label, hunt.pos.x, hunt.pos.y - hunt.size * 0.6);
  wrap.classList.add('absorbed');
  const c = { ...hunt.pos };
  setBall(c.x, c.y, 0.8);
  await sleep(450);
  ballEl.classList.add('drop');
  setBall(c.x, c.y + hunt.size * 0.35, 0.8);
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
  const isNew = store.addCatch(m.id);
  ballEl.classList.add('caught');
  navigator.vibrate?.([80, 60, 160]);
  confetti(ballPos.x, ballPos.y);
  setStatus(`${m.name} capturé !`);
  // petite récompense pour les nouvelles entrées
  if (isNew) store.addBalls(3);
  updateBallCount();
  setTimeout(() => {
    openModal(
      cardHTML(m, `<p class="catch-msg">${isNew ? '✨ Nouveau ! Ajouté au Claudédex (+3 Prompt Balls)' : `Encore un ! (×${store.get().caught[m.id].count})`}</p>`),
      [
        { label: 'Claudédex', onClick: () => { stopHunt(); show('dex'); } },
        { label: 'Continuer', primary: true, onClick: () => endEncounter() },
      ],
    );
  }, 900);
}

function breakOut(m) {
  ballEl.classList.add('burst');
  wrap.classList.remove('absorbed');
  setTimeout(() => {
    if (Math.random() < RARITIES[m.rarity].flee) {
      wrap.classList.add('fled');
      setStatus(`${m.name} s'est enfui… 💨`);
      setTimeout(() => endEncounter(), 900);
    } else {
      setStatus(`Argh ! ${m.name} s'est échappé !`);
      resetBall();
      setPhase('encounter');
    }
  }, 350);
}

/* ---- Calibration */

$('#btn-calib').addEventListener('click', () => {
  if (hunt.demo) { toast('Calibration indisponible en mode démo'); return; }
  hunt.calibrating = !hunt.calibrating;
  screens.hunt.classList.toggle('calibrating', hunt.calibrating);
  if (hunt.calibrating) setStatus('Touche l\'icône Claude à l\'écran pour calibrer la couleur');
  else setPhase(hunt.phase);
});
$('#btn-calib').addEventListener('contextmenu', (e) => {
  e.preventDefault();
  store.setCalibration(null);
  detector.setTarget({});
  toast('Calibration réinitialisée');
});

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
$('#btn-back').addEventListener('click', stopHunt);
$('#btn-flee').addEventListener('click', () => {
  if (hunt.phase !== 'encounter') return;
  setStatus('Tu as pris la fuite.');
  endEncounter();
});

/* ---------------------------------------------------------------- Boutons & PWA */

$('#btn-hunt').addEventListener('click', startHunt);
$('#btn-dex').addEventListener('click', () => show('dex'));
$('#btn-dex-back').addEventListener('click', () => show('home'));
$('#btn-help').addEventListener('click', () => {
  openModal($('#tpl-help').innerHTML, [
    { label: 'Réinitialiser la calibration', onClick: () => { store.setCalibration(null); detector.setTarget({}); toast('Calibration réinitialisée'); } },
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

renderHome();
if (params.has('hunt') || params.has('demo')) startHunt();

// Accès pour le débogage dans la console.
window.claudeMonster = { hunt, detector, store, spawn };
