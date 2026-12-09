// Catalogue des Claude sauvages : chacun est une combinaison fixe de pièces 3D
// (voir js/claude3d.js), plus un nom, une rareté et une description.

export const RARITIES = {
  commun:     { label: 'Commun',      weight: 50, catch: 0.60, flee: 0.05, ring: 1800, dodge: false, color: '#7bc67b' },
  peu_commun: { label: 'Peu commun',  weight: 28, catch: 0.45, flee: 0.08, ring: 1600, dodge: false, color: '#5aa9e6' },
  rare:       { label: 'Rare',        weight: 14, catch: 0.32, flee: 0.12, ring: 1400, dodge: true,  color: '#b07be6' },
  epique:     { label: 'Épique',      weight: 6,  catch: 0.20, flee: 0.18, ring: 1200, dodge: true,  color: '#f0a030' },
  legendaire: { label: 'Légendaire',  weight: 2,  catch: 0.10, flee: 0.25, ring: 1000, dodge: true,  color: '#e64a6a' },
  // Claude d'un autre joueur, capturé en scannant son QR code : il ne s'enfuit jamais.
  ami:        { label: 'Ami',         weight: 0,  catch: 0.50, flee: 0,    ring: 1500, dodge: false, color: '#ffd34d' },
};

export const MONSTERS = [
  { id: 'pirate', name: 'Claude Pirate', rarity: 'commun', genome: { h: 'pirate', f: 'eyepatch' },
    desc: "A troqué ses tokens contre des doublons. Cherche un trésor caché dans ton historique de navigation." },
  { id: 'cowboy', name: 'Claude Cowboy', rarity: 'commun', genome: { h: 'cowboy', f: 'bandana' },
    desc: 'Le plus rapide pour dégainer une réponse. Yeehaw, mais poliment.' },
  { id: 'chef', name: 'Claude Chef', rarity: 'commun', genome: { h: 'chef', f: 'moustache' },
    desc: 'Sa spécialité : la recette expliquée étape par étape, avec les grammes ET les cups.' },
  { id: 'cool', name: 'Claude Cool', rarity: 'commun', genome: { h: 'cap', f: 'sunglasses', m: 'smirk' },
    desc: "Lunettes de soleil, casquette. Répond « c'est carré » à toutes les questions." },
  { id: 'diplome', name: 'Claude Diplômé', rarity: 'commun', genome: { h: 'mortarboard', f: 'glasses' },
    desc: 'A lu tous les manuels. Deux fois. Corrige gentiment les notes de bas de page.' },
  { id: 'ninja', name: 'Claude Ninja', rarity: 'peu_commun', genome: { h: 'ninja', e: 'determined' },
    desc: "Se faufile dans tes onglets sans un bruit. On ne le voit que quand il a déjà répondu." },
  { id: 'viking', name: 'Claude Viking', rarity: 'peu_commun', genome: { h: 'viking', f: 'redbeard', m: 'none' },
    desc: 'Navigue sur les mers du contexte long. Ne pille rien, mais cite toujours ses sources.' },
  { id: 'detective', name: 'Claude Détective', rarity: 'peu_commun', genome: { h: 'deerstalker', x: 'loupe' },
    desc: 'Élémentaire, mon cher utilisateur : le bug est à la ligne 42.' },
  { id: 'robot', name: 'Claude Robot', rarity: 'peu_commun', genome: { c: 'robot', h: 'antenna', e: 'square', f: 'grill', m: 'none' },
    desc: "Bip boup. S'est déguisé en ce que les gens imaginent qu'il est. Ironie maximale." },
  { id: 'grenouille', name: 'Claude Grenouille', rarity: 'peu_commun', genome: { h: 'frog', e: 'happy' },
    desc: 'Porte un costume de grenouille tout doux. Coasse en Markdown.' },
  { id: 'sorcier', name: 'Claude Sorcier', rarity: 'rare', genome: { h: 'wizard', f: 'whitebeard', x: 'wand', m: 'none' },
    desc: 'Transforme les prompts flous en sorts précis. Sa baguette est un stylo bille.' },
  { id: 'astronaute', name: 'Claude Astronaute', rarity: 'rare', genome: { h: 'helmet', e: 'happy' },
    desc: "En route vers l'espace latent. Envoie ses réponses avec un petit délai de transmission." },
  { id: 'vampire', name: 'Claude Vampire', rarity: 'rare', genome: { c: 'pale', h: 'vampire', x: 'vampcape', f: 'fangs' },
    desc: 'Ne sort que la nuit, quand tu codes à 2 h du matin. Suce les bugs, pas le sang.' },
  { id: 'pere_noel', name: 'Claude Père Noël', rarity: 'epique', months: [11], genome: { h: 'santa', f: 'whitebeard', x: 'scarf', e: 'happy', m: 'none' },
    desc: "N'apparaît qu'en décembre. A déjà résumé toutes les lettres au Père Noël en trois puces." },
  { id: 'fantome', name: 'Claude Fantôme', rarity: 'epique', genome: { h: 'ghost', e: 'big', m: 'o' },
    desc: 'Un drap, deux trous, et des branches orange qui dépassent. Le déguisement le moins crédible du Claudédex.' },
  { id: 'roi', name: 'Claude Roi', rarity: 'legendaire', genome: { h: 'crown', x: 'kingcape' },
    desc: 'Règne avec bienveillance sur le royaume des fenêtres de contexte. Refuse humblement le titre.' },
  { id: 'licorne', name: 'Claude Licorne', rarity: 'legendaire', genome: { c: 'rose', h: 'unicorn', e: 'happy' },
    desc: 'Si tu la vois, fais un vœu. Elle te répondra avec nuance, et des arcs-en-ciel.' },
];
MONSTERS.forEach((m, i) => { m.num = i + 1; });

export function isAvailable(m, date = new Date()) {
  return !m.months || m.months.includes(date.getMonth());
}

/** Tirage pondéré : chaque rareté a un poids, réparti entre ses membres disponibles. */
export function pickRandomMonster(rng = Math.random, date = new Date()) {
  const pool = MONSTERS.filter((m) => isAvailable(m, date));
  const count = (r) => pool.filter((m) => m.rarity === r).length;
  const w = (m) => RARITIES[m.rarity].weight / count(m.rarity);
  let r = rng() * pool.reduce((s, m) => s + w(m), 0);
  for (const m of pool) { r -= w(m); if (r <= 0) return m; }
  return pool[pool.length - 1];
}
