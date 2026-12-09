// Catalogue des Claude déguisés + rendu SVG procédural.
// Aucune image externe : chaque monstre est dessiné à partir d'un corps commun
// (une boule orange façon « étincelle ») et d'un costume composé de calques SVG.

export const RARITIES = {
  commun:     { label: 'Commun',      weight: 50, catch: 0.60, flee: 0.05, ring: 1800, dodge: false, color: '#7bc67b' },
  peu_commun: { label: 'Peu commun',  weight: 28, catch: 0.45, flee: 0.08, ring: 1600, dodge: false, color: '#5aa9e6' },
  rare:       { label: 'Rare',        weight: 14, catch: 0.32, flee: 0.12, ring: 1400, dodge: true,  color: '#b07be6' },
  epique:     { label: 'Épique',      weight: 6,  catch: 0.20, flee: 0.18, ring: 1200, dodge: true,  color: '#f0a030' },
  legendaire: { label: 'Légendaire',  weight: 2,  catch: 0.10, flee: 0.25, ring: 1000, dodge: true,  color: '#e64a6a' },
};

const BASE = '#d97757';
const RAY = '#c96442';

// Repères du dessin (viewBox 0 -50 200 260) : centre du corps (100,115), rayon 62.
export const VIEWBOX = { x: 0, y: -50, w: 200, h: 260 };
export const BODY_CENTER = { x: 0.5, y: (115 - VIEWBOX.y) / VIEWBOX.h }; // en fraction de l'image

const star = (cx, cy, r, fill) => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1);
  }
  return `<path d="${d}Z" fill="${fill}"/>`;
};

export const MONSTERS = [
  {
    id: 'pirate', name: 'Claude Pirate', rarity: 'commun',
    desc: "A troqué ses tokens contre des doublons. Cherche un trésor caché dans ton historique de navigation.",
    costume: {
      front: `
        <path d="M45 98 L120 108" stroke="#111" stroke-width="3"/>
        <circle cx="120" cy="110" r="13" fill="#111"/>
        <path d="M30 68 Q55 18 100 28 Q145 18 170 68 Q100 52 30 68Z" fill="#1d1d1f"/>
        <path d="M34 66 Q100 50 166 66" stroke="#d4a017" stroke-width="4" fill="none"/>
        <circle cx="100" cy="42" r="7" fill="#fff"/><path d="M92 52 L108 58 M108 52 L92 58" stroke="#fff" stroke-width="3"/>`,
    },
  },
  {
    id: 'cowboy', name: 'Claude Cowboy', rarity: 'commun',
    desc: "Le plus rapide pour dégainer une réponse. Yeehaw, mais poliment.",
    costume: {
      front: `
        <path d="M52 152 Q100 178 148 152 L100 196Z" fill="#c62828"/>
        <circle cx="100" cy="170" r="3" fill="#fff"/><circle cx="88" cy="162" r="2.5" fill="#fff"/><circle cx="112" cy="162" r="2.5" fill="#fff"/>
        <path d="M22 64 Q100 86 178 64 Q164 52 142 58 L134 20 Q100 8 66 20 L58 58 Q36 52 22 64Z" fill="#8b5a2b"/>
        <path d="M60 46 Q100 56 140 46 L138 56 Q100 64 62 56Z" fill="#5a3a1a"/>`,
    },
  },
  {
    id: 'chef', name: 'Claude Chef', rarity: 'commun',
    desc: "Sa spécialité : la recette expliquée étape par étape, avec les grammes ET les cups.",
    costume: {
      mouth: 'smile',
      front: `
        <path d="M100 128 q-14 -9 -28 1 q12 9 28 2 q16 7 28 -2 q-14 -10 -28 -1z" fill="#5a3a1a"/>
        <path d="M62 66 L62 40 Q42 36 50 16 Q60 -2 80 8 Q92 -10 112 0 Q134 -12 144 10 Q164 16 152 40 L138 40 L138 66Z" fill="#fff" stroke="#ddd" stroke-width="2"/>
        <rect x="60" y="52" width="80" height="16" rx="3" fill="#f3f3f3" stroke="#ddd" stroke-width="2"/>`,
    },
  },
  {
    id: 'cool', name: 'Claude Cool', rarity: 'commun',
    desc: "Lunettes de soleil, casquette à l'envers. Répond « c'est carré » à toutes les questions.",
    costume: {
      eyes: 'none', mouth: 'smirk',
      front: `
        <path d="M46 74 A56 50 0 0 1 154 74 Z" fill="#2b7bd6"/>
        <rect x="16" y="66" width="44" height="11" rx="5" fill="#1f5fa8"/>
        <path d="M60 100 h34 v8 q0 16 -17 16 q-17 0 -17 -16z M106 100 h34 v8 q0 16 -17 16 q-17 0 -17 -16z" fill="#111"/>
        <line x1="92" y1="104" x2="108" y2="104" stroke="#111" stroke-width="4"/>
        <path d="M66 104 l10 0" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/>`,
    },
  },
  {
    id: 'diplome', name: 'Claude Diplômé', rarity: 'commun',
    desc: "A lu tous les manuels. Deux fois. Corrige gentiment les notes de bas de page.",
    costume: {
      front: `
        <circle cx="80" cy="110" r="15" fill="rgba(255,255,255,.15)" stroke="#333" stroke-width="3"/>
        <circle cx="120" cy="110" r="15" fill="rgba(255,255,255,.15)" stroke="#333" stroke-width="3"/>
        <path d="M95 108 Q100 103 105 108" stroke="#333" stroke-width="3" fill="none"/>
        <path d="M66 56 L66 74 Q100 88 134 74 L134 56 L100 70Z" fill="#333"/>
        <path d="M26 46 L100 20 L174 46 L100 72Z" fill="#222"/>
        <path d="M100 46 L152 54 L152 82" stroke="#f2c230" stroke-width="3" fill="none"/>
        <circle cx="152" cy="86" r="6" fill="#f2c230"/>`,
    },
  },
  {
    id: 'ninja', name: 'Claude Ninja', rarity: 'peu_commun',
    desc: "Se faufile dans tes onglets sans un bruit. On ne le voit que quand il a déjà répondu.",
    costume: {
      mouth: 'none', cheeks: false, eyes: 'determined',
      under: `
        <path d="M39.8 100 A62 62 0 0 1 160.2 100 Z" fill="#26262b"/>
        <path d="M161.6 122 A62 62 0 0 1 38.4 122 Z" fill="#26262b"/>
        <rect x="38" y="95" width="124" height="6" fill="#d33"/>`,
      front: `<path d="M158 98 q26 -6 36 10 M158 101 q22 6 28 24" stroke="#d33" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    },
  },
  {
    id: 'viking', name: 'Claude Viking', rarity: 'peu_commun',
    desc: "Navigue sur les mers du contexte long. Ne pille rien, mais cite toujours ses sources.",
    costume: {
      front: `
        <path d="M60 130 Q100 208 140 130 Q120 146 100 144 Q80 146 60 130Z" fill="#b5651d"/>
        <path d="M80 150 l-4 30 M120 150 l4 30" stroke="#8a4b12" stroke-width="5" stroke-linecap="round"/>
        <path d="M40 88 A60 58 0 0 1 160 88 Z" fill="#9aa3ad"/>
        <rect x="38" y="82" width="124" height="11" rx="4" fill="#7b838c"/>
        <circle cx="60" cy="87" r="3" fill="#cfd6dd"/><circle cx="100" cy="87" r="3" fill="#cfd6dd"/><circle cx="140" cy="87" r="3" fill="#cfd6dd"/>
        <path d="M46 72 Q12 60 18 18 Q32 52 60 60Z" fill="#f5ecd0" stroke="#d8ccaa" stroke-width="2"/>
        <path d="M154 72 Q188 60 182 18 Q168 52 140 60Z" fill="#f5ecd0" stroke="#d8ccaa" stroke-width="2"/>`,
    },
  },
  {
    id: 'detective', name: 'Claude Détective', rarity: 'peu_commun',
    desc: "Élémentaire, mon cher utilisateur : le bug est à la ligne 42.",
    costume: {
      front: `
        <path d="M40 80 Q100 8 160 80Z" fill="#8a6d3b"/>
        <path d="M58 60 L142 60 M50 72 L150 72 M80 30 L72 78 M120 30 L128 78 M100 22 L100 78" stroke="#6b532a" stroke-width="2.5"/>
        <path d="M40 80 Q28 92 24 76 Q30 70 40 74Z M160 80 Q172 92 176 76 Q170 70 160 74Z" fill="#6b532a"/>
        <circle cx="100" cy="24" r="5" fill="#6b532a"/>
        <circle cx="172" cy="140" r="17" fill="rgba(200,230,255,.55)" stroke="#5a3a1a" stroke-width="5"/>
        <line x1="160" y1="153" x2="146" y2="172" stroke="#5a3a1a" stroke-width="8" stroke-linecap="round"/>`,
    },
  },
  {
    id: 'robot', name: 'Claude Robot', rarity: 'peu_commun',
    desc: "Bip boup. S'est déguisé en ce que les gens imaginent qu'il est. Ironie maximale.",
    costume: {
      body: '#b9c2cc', ray: '#8e99a5', eyes: 'square', mouth: 'none', cheeks: false,
      front: `
        <rect x="72" y="134" width="56" height="16" rx="4" fill="#4a5563"/>
        <path d="M82 134 v16 M92 134 v16 M102 134 v16 M112 134 v16 M122 134 v16" stroke="#9fb0c2" stroke-width="2"/>
        <line x1="100" y1="53" x2="100" y2="22" stroke="#6b7682" stroke-width="5"/>
        <circle cx="100" cy="18" r="8" fill="#ff5252"/>
        <circle cx="48" cy="115" r="6" fill="#6b7682"/><circle cx="152" cy="115" r="6" fill="#6b7682"/>`,
    },
  },
  {
    id: 'grenouille', name: 'Claude Grenouille', rarity: 'peu_commun',
    desc: "Porte un costume de grenouille tout doux. Coasse en Markdown.",
    costume: {
      back: `
        <circle cx="70" cy="50" r="22" fill="#5bb35b"/><circle cx="130" cy="50" r="22" fill="#5bb35b"/>`,
      front: `
        <path fill-rule="evenodd" fill="#5bb35b" d="M30 115 A70 70 0 1 0 170 115 A70 70 0 1 0 30 115Z M54 115 A46 46 0 1 1 146 115 A46 46 0 1 1 54 115Z"/>
        <circle cx="70" cy="46" r="11" fill="#fff"/><circle cx="130" cy="46" r="11" fill="#fff"/>
        <circle cx="72" cy="47" r="6" fill="#111"/><circle cx="128" cy="47" r="6" fill="#111"/>`,
    },
  },
  {
    id: 'sorcier', name: 'Claude Sorcier', rarity: 'rare',
    desc: "Transforme les prompts flous en sorts précis. Sa baguette est un stylo bille.",
    costume: {
      mouth: 'none',
      front: `
        <path d="M66 132 Q100 212 134 132 Q118 144 100 142 Q82 144 66 132Z" fill="#f2f2f2"/>
        <path d="M78 130 q22 -10 44 0" stroke="#e0e0e0" stroke-width="6" fill="none" stroke-linecap="round"/>
        <path d="M48 64 L104 -44 L152 64Z" fill="#3b4cc0"/>
        <ellipse cx="100" cy="64" rx="72" ry="13" fill="#2c3a99"/>
        ${star(100, 10, 11, '#ffd34d')}${star(80, 40, 7, '#ffd34d')}${star(124, 36, 6, '#ffd34d')}`,
    },
  },
  {
    id: 'astronaute', name: 'Claude Astronaute', rarity: 'rare',
    desc: "En route vers l'espace latent. Envoie ses réponses avec un petit délai de transmission.",
    costume: {
      front: `
        <circle cx="100" cy="115" r="86" fill="rgba(180,220,255,0.22)" stroke="#e0e6ee" stroke-width="7"/>
        <path d="M44 84 Q54 54 84 42" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".75"/>
        <line x1="100" y1="29" x2="100" y2="2" stroke="#ccc" stroke-width="4"/>
        <circle cx="100" cy="-2" r="7" fill="#ff5252"/>
        <rect x="70" y="194" width="60" height="12" rx="6" fill="#e0e6ee"/>`,
    },
  },
  {
    id: 'vampire', name: 'Claude Vampire', rarity: 'rare',
    desc: "Ne sort que la nuit, quand tu codes à 2 h du matin. Suce les bugs, pas le sang.",
    costume: {
      body: '#d9907a',
      back: `<path d="M30 110 Q100 250 170 110 L190 210 L10 210Z" fill="#111"/>
             <path d="M38 150 L8 56 L74 124 Z" fill="#7a0c1e"/><path d="M162 150 L192 56 L126 124 Z" fill="#7a0c1e"/>`,
      mouth: 'smile',
      front: `
        <path d="M42 94 Q48 50 100 48 Q152 50 158 94 Q132 66 100 90 Q68 66 42 94Z" fill="#1a1a1a"/>
        <path d="M92 138 l4 9 4 -9z M101 138 l4 9 4 -9z" fill="#fff"/>`,
    },
  },
  {
    id: 'pere_noel', name: 'Claude Père Noël', rarity: 'epique', months: [11],
    desc: "N'apparaît qu'en décembre. A déjà résumé toutes les lettres au Père Noël en trois puces.",
    costume: {
      mouth: 'none',
      front: `
        <path d="M48 124 Q100 222 152 124 Q128 142 100 140 Q72 142 48 124Z" fill="#fff"/>
        <path d="M100 130 q-16 -10 -30 2 q14 10 30 2 q16 8 30 -2 q-14 -12 -30 -2z" fill="#f4f4f4" stroke="#ddd" stroke-width="1.5"/>
        <path d="M46 68 Q88 -18 158 24 L166 70Z" fill="#d62828"/>
        <circle cx="160" cy="26" r="12" fill="#fff"/>
        <rect x="36" y="58" width="130" height="20" rx="10" fill="#fff"/>`,
    },
  },
  {
    id: 'fantome', name: 'Claude Fantôme', rarity: 'epique',
    desc: "Un drap, deux trous, et des rayons orange qui dépassent. Le déguisement le moins crédible du Claudédex.",
    costume: {
      eyes: 'none', mouth: 'none', cheeks: false,
      under: `
        <path d="M34 118 A66 66 0 0 1 166 118 L166 186 q-16 16 -33 0 q-16 16 -33 0 q-16 16 -33 0 q-16 16 -33 0Z" fill="#f6f6ff" opacity=".96"/>
        <ellipse cx="80" cy="108" rx="9" ry="13" fill="#2b1810"/><ellipse cx="120" cy="108" rx="9" ry="13" fill="#2b1810"/>
        <ellipse cx="100" cy="142" rx="8" ry="11" fill="#2b1810"/>`,
    },
  },
  {
    id: 'roi', name: 'Claude Roi', rarity: 'legendaire',
    desc: "Règne avec bienveillance sur le royaume des fenêtres de contexte. Refuse humblement le titre.",
    costume: {
      back: `<path d="M26 110 Q100 86 174 110 L190 210 L10 210Z" fill="#8e1b2a"/>`,
      front: `
        <path d="M42 152 Q100 180 158 152 L160 166 Q100 196 40 166Z" fill="#fff"/>
        <circle cx="62" cy="164" r="2.5" fill="#111"/><circle cx="100" cy="176" r="2.5" fill="#111"/><circle cx="138" cy="164" r="2.5" fill="#111"/>
        <path d="M54 64 L54 18 L77 42 L100 6 L123 42 L146 18 L146 64Z" fill="#f2c230" stroke="#c99a12" stroke-width="3" stroke-linejoin="round"/>
        <circle cx="100" cy="46" r="6" fill="#e53950"/><circle cx="72" cy="52" r="4" fill="#3a7bd5"/><circle cx="128" cy="52" r="4" fill="#3a7bd5"/>`,
    },
  },
  {
    id: 'licorne', name: 'Claude Licorne', rarity: 'legendaire',
    desc: "Si tu la vois, fais un vœu. Elle te répondra avec nuance, et des arcs-en-ciel.",
    costume: {
      under: `
        <circle cx="46" cy="78" r="16" fill="#ff6b6b"/><circle cx="36" cy="102" r="15" fill="#ffb84d"/>
        <circle cx="34" cy="126" r="14" fill="#ffe14d"/><circle cx="40" cy="150" r="13" fill="#6bd66b"/>
        <circle cx="52" cy="170" r="12" fill="#5aa9e6"/><circle cx="64" cy="60" r="15" fill="#b07be6"/>`,
      front: `
        <path d="M86 60 L102 -12 L116 60Z" fill="#ffd86b" stroke="#e8b93a" stroke-width="2" stroke-linejoin="round"/>
        <path d="M90 46 L112 38 M93 30 L109 24 M96 14 L106 10" stroke="#e8b93a" stroke-width="2.5"/>
        <path d="M128 70 Q140 48 154 66 Q142 70 136 82Z" fill="#f7b6cf"/>`,
    },
  },
];
MONSTERS.forEach((m, i) => { m.num = i + 1; });

export function isAvailable(m, date = new Date()) {
  return !m.months || m.months.includes(date.getMonth());
}

export function pickRandomMonster(rng = Math.random, date = new Date()) {
  const pool = MONSTERS.filter((m) => isAvailable(m, date));
  const total = pool.reduce((s, m) => s + RARITIES[m.rarity].weight / countRarity(pool, m.rarity), 0);
  let r = rng() * total;
  for (const m of pool) {
    r -= RARITIES[m.rarity].weight / countRarity(pool, m.rarity);
    if (r <= 0) return m;
  }
  return pool[pool.length - 1];
}
const countRarity = (pool, rarity) => pool.filter((m) => m.rarity === rarity).length;

function eyesSVG(type) {
  switch (type) {
    case 'none': return '';
    case 'square':
      return `<rect x="69" y="101" width="22" height="16" rx="3" fill="#29e0ff"/><rect x="109" y="101" width="22" height="16" rx="3" fill="#29e0ff"/>
              <rect x="73" y="104" width="6" height="5" fill="#fff" opacity=".8"/><rect x="113" y="104" width="6" height="5" fill="#fff" opacity=".8"/>`;
    case 'determined':
      return `<ellipse cx="80" cy="111" rx="8" ry="7" fill="#2b1810"/><ellipse cx="120" cy="111" rx="8" ry="7" fill="#2b1810"/>
              <path d="M68 102 L90 106 M132 102 L110 106" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
              <circle cx="83" cy="109" r="2.5" fill="#fff"/><circle cx="123" cy="109" r="2.5" fill="#fff"/>`;
    default:
      return `<ellipse cx="80" cy="110" rx="8" ry="10" fill="#2b1810"/><ellipse cx="120" cy="110" rx="8" ry="10" fill="#2b1810"/>
              <circle cx="83" cy="106" r="3" fill="#fff"/><circle cx="123" cy="106" r="3" fill="#fff"/>`;
  }
}

function mouthSVG(type) {
  switch (type) {
    case 'none': return '';
    case 'smirk': return `<path d="M88 138 Q104 146 116 134" stroke="#2b1810" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    default: return `<path d="M88 134 Q100 146 112 134" stroke="#2b1810" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  }
}

export function monsterSVG(m) {
  const c = (m && m.costume) || {};
  const body = c.body || BASE;
  const ray = c.ray || RAY;
  let rays = '';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2 + Math.PI / 10;
    const f = (r) => [(100 + Math.cos(a) * r).toFixed(1), (115 + Math.sin(a) * r).toFixed(1)];
    const [x1, y1] = f(40); const [x2, y2] = f(80);
    rays += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ray}" stroke-width="20" stroke-linecap="round"/>`;
  }
  const cheeks = c.cheeks === false ? '' :
    `<ellipse cx="62" cy="128" rx="9" ry="5" fill="#ff8f8f" opacity=".55"/><ellipse cx="138" cy="128" rx="9" ry="5" fill="#ff8f8f" opacity=".55"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}">` +
    (c.back || '') + rays +
    `<circle cx="100" cy="115" r="62" fill="${body}"/>` +
    `<ellipse cx="82" cy="80" rx="22" ry="12" fill="#fff" opacity=".18"/>` +
    (c.under || '') + eyesSVG(c.eyes) + cheeks + mouthSVG(c.mouth) + (c.front || '') +
    `</svg>`;
}

const urlCache = new Map();
export function monsterDataURL(m) {
  const key = (m && m.id) || '_base';
  if (!urlCache.has(key)) urlCache.set(key, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(monsterSVG(m)));
  return urlCache.get(key);
}
