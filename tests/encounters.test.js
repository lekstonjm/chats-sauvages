import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signature, sameObject, objectWait, pruneObjects, spawnChance, OBJECT_MEMORY_MS, FATIGUE_WINDOW_MS, MIN_CHANCE } from '../src/encounters.js';

test('un objet se reconnaît à sa couleur, couleur secondaire comprise', () => {
  const tasse = signature({ h: 220, h2: null }, 0);
  assert.ok(sameObject(tasse, signature({ h: 230, h2: null }, 0)));
  assert.ok(!sameObject(tasse, signature({ h: 240, h2: null }, 0)), 'teinte trop différente');
  assert.ok(!sameObject(tasse, signature({ h: 222, h2: 30 }, 0)), 'bicolore ≠ unie');
  assert.ok(sameObject(signature({ h: 355, h2: 120 }, 0), signature({ h: 5, h2: 140 }, 0)), 'teintes circulaires');
});

test('un objet fouillé est bloqué 5 min puis libéré', () => {
  const list = [signature({ h: 30, h2: null }, 0)];
  assert.equal(objectWait(list, { h: 32, h2: null }, 60_000), OBJECT_MEMORY_MS - 60_000);
  assert.equal(objectWait(list, { h: 200, h2: null }, 60_000), 0, 'autre couleur libre');
  assert.equal(objectWait(list, { h: 32, h2: null }, OBJECT_MEMORY_MS), 0);
  assert.equal(pruneObjects(list, OBJECT_MEMORY_MS).length, 0);
});

test('la chance baisse quand on enchaîne les rencontres, puis remonte', () => {
  assert.equal(spawnChance([], 0), 1);
  assert.equal(spawnChance([0, 1], 2), 0.7);
  assert.equal(spawnChance(Array(20).fill(0), 1), MIN_CHANCE);
  assert.equal(spawnChance([0, 1, 2], FATIGUE_WINDOW_MS + 5), 1, 'rencontres oubliées après 10 min');
});
