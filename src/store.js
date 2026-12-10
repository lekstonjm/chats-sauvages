// Sauvegarde locale (localStorage) : pelotes, chatterie, œufs, carnet, joueur.
import { repairGenome } from './cats/genetics.js';
import { newId } from './social.js';
import { signature, pruneObjects, objectWait, pruneTimes, spawnChance } from './encounters.js';

const KEY = 'chats-sauvages:v1';
export const MAX_BALLS = 20;
export const REGEN_MS = 60_000; // 1 pelote par minute
export const MAX_EGGS = 3;
export const HATCH_CAPTURES = 3; // un œuf éclot après 3 captures

const defaults = () => ({
  balls: 15,
  lastRegen: Date.now(),
  player: { id: newId(), pseudo: '' },
  cats: [],        // { id, name, genome, at, origin: 'wild'|'friend'|'egg', owner?, from?, parents? }
  eggs: [],        // { id, genome, parents: [nom, nom], left }
  friendKeys: [],  // « joueur:chat » déjà capturés
  companion: null, // id du chat partagé par QR
  discovered: [],  // traits du carnet
  objects: [],     // objets fouillés récemment : { h, h2, t }
  wildTimes: [],   // heures des rencontres sauvages récentes
  stats: { throws: 0, hits: 0, encounters: 0, caught: 0 },
});

let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s === 'object' && Array.isArray(s.cats)) {
      const st = { ...defaults(), ...s, stats: { ...defaults().stats, ...s.stats } };
      for (const c of [...st.cats, ...st.eggs]) repairGenome(c.genome);
      return st;
    }
  } catch { /* sauvegarde illisible */ }
  return defaults();
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota / mode privé */ }
}

export function regen() {
  const now = Date.now();
  if (state.balls >= MAX_BALLS) { state.lastRegen = now; return; }
  const n = Math.floor((now - state.lastRegen) / REGEN_MS);
  if (n > 0) {
    state.balls = Math.min(MAX_BALLS, state.balls + n);
    state.lastRegen = state.balls >= MAX_BALLS ? now : state.lastRegen + n * REGEN_MS;
    save();
  }
}
export function get() { regen(); return state; }
export function nextBallIn() {
  regen();
  return state.balls >= MAX_BALLS ? 0 : Math.max(0, REGEN_MS - (Date.now() - state.lastRegen));
}
export function useBall() {
  regen();
  if (state.balls <= 0) return false;
  if (state.balls >= MAX_BALLS) state.lastRegen = Date.now();
  state.balls--;
  state.stats.throws++;
  save();
  return true;
}
export function addBalls(n) { state.balls = Math.min(MAX_BALLS, state.balls + n); save(); }
export function stat(k) { state.stats[k] = (state.stats[k] || 0) + 1; save(); }

export function findCat(id) { return state.cats.find((c) => c.id === id); }

/** Ajoute un chat ; fait avancer les œufs. Renvoie { cat, readyEggs }. */
export function addCat(cat) {
  const c = { id: newId(), at: Date.now(), ...cat };
  state.cats.unshift(c);
  state.stats.caught++;
  if (c.origin === 'friend') state.friendKeys.push(c.from);
  let readyEggs = 0;
  if (c.origin !== 'egg') {
    for (const e of state.eggs) { if (e.left > 0 && --e.left === 0) readyEggs++; }
  }
  save();
  return { cat: c, readyEggs };
}
export function releaseCat(id) {
  state.cats = state.cats.filter((c) => c.id !== id);
  if (state.companion === id) state.companion = null;
  save();
}
export function renameCat(id, name) { const c = findCat(id); if (c) { c.name = name; save(); } }

export function addEgg(egg) {
  if (state.eggs.length >= MAX_EGGS) return null;
  const e = { id: newId(), left: HATCH_CAPTURES, ...egg };
  state.eggs.push(e);
  save();
  return e;
}
export function removeEgg(id) { state.eggs = state.eggs.filter((e) => e.id !== id); save(); }

/** Ajoute des traits au carnet ; renvoie les nouveaux. */
export function discover(traits) {
  const fresh = traits.filter((t) => !state.discovered.includes(t));
  state.discovered.push(...fresh);
  if (fresh.length) save();
  return fresh;
}

export function setCompanion(id) { state.companion = id; save(); }
export function setPseudo(p) { state.player.pseudo = p; save(); }
export function hasFriendCat(key) { return state.friendKeys.includes(key); }

/* ---- Apparitions */
export function objectWaitFor(color) {
  return objectWait(pruneObjects(state.objects, Date.now()), color, Date.now());
}
export function rememberObject(color) {
  const now = Date.now();
  pruneObjects(state.objects, now).push(signature(color, now));
  if (state.objects.length > 60) state.objects.shift();
  save();
}
export function wildChance() {
  return spawnChance(pruneTimes(state.wildTimes, Date.now()), Date.now());
}
export function noteWild() {
  pruneTimes(state.wildTimes, Date.now()).push(Date.now());
  save();
}
