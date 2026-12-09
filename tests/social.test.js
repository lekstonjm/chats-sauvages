import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
globalThis.location = { origin: 'https://exemple.org', pathname: '/jeu/index.html' };

const { LOCI, randomGenome, setRandom, mulberry32 } = await import('../src/cats/genetics.js');
const { encodeGenome, decodeGenome, encodeCat, decodeCat } = await import('../src/social.js');
const { wildGenome, rarityOf, encounterParams } = await import('../src/wild.js');
const { express } = await import('../src/cats/genetics.js');

setRandom(mulberry32(7));

test('génome : encodage puis décodage conserve les allèles discrets et ~les continus', () => {
  for (let i = 0; i < 50; i++) {
    const g = randomGenome();
    const s = encodeGenome(g);
    assert.equal(s.length, LOCI.length * 2);
    const d = decodeGenome(s);
    for (const l of LOCI) {
      for (let k = 0; k < 2; k++) {
        if (l.type === 'disc') assert.equal(d[l.key][k], g[l.key][k]);
        else assert.ok(Math.abs(d[l.key][k] - g[l.key][k]) <= 1 / 126 + 1e-9, l.key);
      }
    }
  }
});

test('QR : un chat partagé se relit à l\'identique', () => {
  const genome = randomGenome();
  const text = encodeCat({ playerId: 'abc123', catId: 'x9y8z7', name: 'Pomnet ~#', owner: 'Camille', genome });
  assert.ok(text.startsWith('https://exemple.org/jeu/#c=CS1~'));
  const c = decodeCat(text);
  assert.equal(c.playerId, 'abc123');
  assert.equal(c.catId, 'x9y8z7');
  assert.equal(c.name, 'Pomnet');
  assert.equal(c.owner, 'Camille');
  assert.equal(encodeGenome(c.genome), encodeGenome(genome));
});

test('QR : les textes étrangers sont refusés', () => {
  for (const t of ['https://exemple.org', 'CS1~a~b', 'CS1~ab!~cd~n~o~AAAA', null]) assert.equal(decodeCat(t), null);
});

test('chat sauvage : la robe reprend la couleur de l\'objet', () => {
  for (let i = 0; i < 30; i++) {
    const g = wildGenome({ h: 210, s: 0.8, v: 0.9 });
    const near = g.hue.some((h) => Math.abs(h - 210 / 360) < 0.08);
    assert.ok(near, 'au moins un allèle bleu');
    const p = encounterParams(express(g));
    assert.ok(p.catch > 0 && p.catch <= 0.7);
    assert.ok(['commun', 'peu_commun', 'rare', 'epique', 'legendaire'].includes(rarityOf(express(g))));
  }
});
