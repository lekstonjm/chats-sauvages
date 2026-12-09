// Chats sauvages : génome tiré de la couleur de l'objet où le chat se cachait,
// rareté, et comportement pendant la capture selon le caractère.
import { randomGenome, cross, express, LOCUS, LOCI } from './cats/genetics.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const wrap01 = (x) => ((x % 1) + 1) % 1;

/** HSV (h en degrés) -> HSL (0..1). */
export function hsvToHsl({ h, s, v }) {
  const l = v * (1 - s / 2);
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
  return { h: wrap01(h / 360), s: sl, l };
}

/** Une couleur vive « impossible » pour un vrai chat (vert, bleu, violet, rose…). */
export function isExotic(hue01, sat) {
  return sat > 0.3 && !(hue01 < 0.16 || hue01 > 0.97);
}

/**
 * Génome d'un chat sauvage né de la couleur d'un objet.
 * @param {{h:number, s:number, v:number, h2?:number|null}} color couleur détectée (HSV, h en degrés)
 */
export function wildGenome(color, rand = Math.random) {
  const c = hsvToHsl(color);
  // Les couleurs exotiques donnent des chats plus souvent mutants (passe de mutation
  // par auto-croisement, avant d'imposer la couleur pour ne pas la perdre).
  const rate = isExotic(c.h, c.s) ? 0.22 : 0.07;
  const base = randomGenome();
  const g = cross(base, base, rate).genome;
  // Un allèle de robe (parfois les deux) prend la couleur de l'objet.
  const n = rand() < 0.45 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    g.hue[i] = wrap01(c.h + (rand() - 0.5) * 0.04);
    g.sat[i] = clamp01(c.s * 0.85 + (rand() - 0.5) * 0.12);
    g.light[i] = clamp01((c.l - 0.06) / 0.84 + (rand() - 0.5) * 0.1);
  }
  // Objet bicolore : 3e couleur et motifs à plusieurs couleurs plus fréquents.
  if (color.h2 != null) {
    const h2 = wrap01(color.h2 / 360);
    g.hue3 = [h2, wrap01(h2 + (rand() - 0.5) * 0.05)];
    if (rand() < 0.6) g.pattern[0] = rand() < 0.5 ? 'tortie' : 'calico';
  }
  return g;
}

/** Points de rareté d'un phénotype : allèles mutants exprimés, robe exotique. */
export function rarityScore(ph) {
  let score = 0;
  for (const l of LOCI) {
    if (l.type !== 'disc') continue;
    const a = ph.values[l.key];
    if (l.alleles[a]?.mutant) score += 2;
  }
  const hue = ph.values.hue, sat = ph.values.sat;
  if (isExotic(hue, sat)) score += 1;
  if (ph.silver) score += 0.5;
  if (ph.patternMix > 0.2) score += 0.5;
  return score;
}

export const RARITIES = {
  commun:     { label: 'Commun',     color: '#8fd19e', mult: 1 },
  peu_commun: { label: 'Peu commun', color: '#6fb8ff', mult: 0.9 },
  rare:       { label: 'Rare',       color: '#c58bff', mult: 0.75 },
  epique:     { label: 'Épique',     color: '#ffb547', mult: 0.6 },
  legendaire: { label: 'Légendaire', color: '#ff6fa5', mult: 0.45 },
};

export function rarityOf(ph) {
  const s = rarityScore(ph);
  if (s >= 6) return 'legendaire';
  if (s >= 4) return 'epique';
  if (s >= 2) return 'rare';
  if (s >= 1) return 'peu_commun';
  return 'commun';
}

/** Comportement pendant la capture, selon le caractère. */
export const TEMPER_PLAY = {
  cuddly:    { catch: 0.65, flee: 0.03, dodge: false, hint: 'Il se laisse approcher…' },
  sleepy:    { catch: 0.7,  flee: 0.02, dodge: false, hint: 'Il somnole, profites-en.' },
  curious:   { catch: 0.55, flee: 0.06, dodge: false, hint: 'Il te regarde avec intérêt.' },
  playful:   { catch: 0.5,  flee: 0.05, dodge: true,  hint: 'Il bondit dans tous les sens !' },
  prankster: { catch: 0.4,  flee: 0.1,  dodge: true,  hint: 'Il prépare un mauvais coup…' },
  grumpy:    { catch: 0.35, flee: 0.12, dodge: false, hint: 'Il n\'a pas l\'air commode.' },
  fearful:   { catch: 0.5,  flee: 0.25, dodge: false, hint: 'Doucement, il est craintif !' },
};

/** Paramètres de rencontre : chance de capture, fuite, esquive, rythme de l'anneau. */
export function encounterParams(ph, { friend = false } = {}) {
  const t = TEMPER_PLAY[ph.temper] || TEMPER_PLAY.curious;
  const rarity = rarityOf(ph);
  return {
    rarity,
    catch: t.catch * RARITIES[rarity].mult,
    flee: friend ? 0 : t.flee,
    dodge: t.dodge,
    ring: 1900 - (ph.energy ?? 0.5) * 900,
    hint: t.hint,
  };
}

export const temperLabel = (k) => LOCUS.temper.alleles[k]?.label;
export { express };
