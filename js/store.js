// Sauvegarde locale (localStorage) : Prompt Balls, Claudédex, Claude du joueur, amis, calibration.

const KEY = 'claude-monster:v1';
export const MAX_BALLS = 20;
export const REGEN_MS = 60_000; // 1 Prompt Ball par minute
const START_BALLS = 15;

const defaults = () => ({
  balls: START_BALLS,
  lastRegen: Date.now(),
  caught: {},          // id -> { count, first }            (Claude sauvages)
  friends: {},         // id -> { name, owner, genome, at }  (copies des Claude d'amis)
  me: null,            // { id, name, owner, genome }        (mon Claude)
  calibration: null,   // { h, s, v }
  stats: { throws: 0, hits: 0, encounters: 0 },
});

let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s === 'object') return { ...defaults(), ...s, stats: { ...defaults().stats, ...s.stats } };
  } catch { /* sauvegarde illisible : on repart de zéro */ }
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

export function addBalls(n) {
  state.balls = Math.min(MAX_BALLS, state.balls + n);
  save();
}

/** Enregistre une capture ; renvoie true si c'est une nouvelle entrée du Claudédex. */
export function addCatch(id) {
  const isNew = !state.caught[id];
  if (isNew) state.caught[id] = { count: 0, first: Date.now() };
  state.caught[id].count++;
  save();
  return isNew;
}

/** Ajoute la copie du Claude d'un ami ; renvoie false s'il était déjà dans la collection. */
export function addFriend(f) {
  if (state.friends[f.id]) return false;
  state.friends[f.id] = { name: f.name, owner: f.owner, genome: f.genome, at: Date.now() };
  save();
  return true;
}

export function setMe(me) { state.me = me; save(); }

export function stat(name) { state.stats[name] = (state.stats[name] || 0) + 1; save(); }

export function setCalibration(t) { state.calibration = t; save(); }

export function reset() { state = defaults(); save(); }
