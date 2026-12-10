// Règles d'apparition des chats sauvages (fonctions pures, testées).
//
// 1. Il faut viser l'objet HOLD_MS sans bouger (temps réel, pas en images).
// 2. Un objet « fouillé » ne redonne rien pendant OBJECT_MEMORY_MS. Sans suivi
//    3D de la pièce, un objet est reconnu à sa signature de couleur : teinte
//    principale (± 15°) et éventuelle couleur secondaire.
// 3. La chance qu'un chat soit caché baisse quand on enchaîne les rencontres
//    (fenêtre glissante de FATIGUE_WINDOW_MS) : 100 %, 85 %, 70 %… jusqu'à 25 %.

export const HOLD_MS = 1000;
export const LOST_GRACE_MS = 250;         // perte brève de l'objet tolérée pendant la visée
export const OBJECT_MEMORY_MS = 5 * 60_000;
export const FATIGUE_WINDOW_MS = 10 * 60_000;
export const MIN_CHANCE = 0.25;

const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** Signature d'objet mémorisable à partir d'une couleur détectée. */
export function signature(color, t) {
  return { h: Math.round(color.h), h2: color.h2 == null ? null : Math.round(color.h2), t };
}

export function sameObject(a, b) {
  if (hueDist(a.h, b.h) >= 15) return false;
  if ((a.h2 == null) !== (b.h2 == null)) return false;
  return a.h2 == null || hueDist(a.h2, b.h2) < 35;
}

/** Retire les souvenirs périmés (modifie et renvoie le tableau). */
export function pruneObjects(list, now) {
  for (let i = list.length - 1; i >= 0; i--) if (now - list[i].t >= OBJECT_MEMORY_MS) list.splice(i, 1);
  return list;
}

/** Temps restant (ms) avant que cet objet puisse de nouveau cacher un chat, 0 s'il est libre. */
export function objectWait(list, color, now) {
  let wait = 0;
  const sig = signature(color, now);
  for (const o of list) {
    if (now - o.t < OBJECT_MEMORY_MS && sameObject(o, sig)) wait = Math.max(wait, OBJECT_MEMORY_MS - (now - o.t));
  }
  return wait;
}

export function pruneTimes(times, now) {
  for (let i = times.length - 1; i >= 0; i--) if (now - times[i] >= FATIGUE_WINDOW_MS) times.splice(i, 1);
  return times;
}

/** Chance qu'un chat sauvage soit caché, selon les rencontres récentes. */
export function spawnChance(times, now) {
  const n = times.filter((t) => now - t < FATIGUE_WINDOW_MS).length;
  return Math.max(MIN_CHANCE, 1 - 0.15 * n);
}
