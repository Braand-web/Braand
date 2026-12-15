import assert from 'node:assert/strict';
import test from 'node:test';
import {TOOL_FAMILIES, toolCatalog} from '../lib/tools-catalog.mjs';

test('catalogue: 35 familles, ids uniques, preuve pour chacune', () => {
  assert.equal(TOOL_FAMILIES.length, 35);
  assert.equal(new Set(TOOL_FAMILIES.map((f) => f.id)).size, 35);
  for (const family of TOOL_FAMILIES) {
    assert.ok(family.name && family.equivalent && family.evidence, family.id);
    assert.ok(['actif', 'partiel', 'a_venir'].includes(family.baseline), family.id);
  }
});

test('compteur honnête: seules les familles actives comptées sont affichées', () => {
  const {counter, families} = toolCatalog();
  assert.equal(counter.catalogTotal, 35);
  // 2 familles internes non comptées avant livraison (appareils, voyageurs).
  assert.equal(counter.countedTotal, 33);
  assert.equal(counter.active + counter.partial + counter.upcoming, 33);
  assert.equal(counter.active, families.filter((f) => f.counted && f.state === 'actif').length);
  assert.ok(counter.active < 35, 'jamais « 35 » tant que tout n’est pas livré');
  assert.match(counter.label, new RegExp(`^${counter.active} famille`));
});

test('sondes runtime: dégradent seulement, ne promeuvent jamais', () => {
  const allReady = toolCatalog({sandbox: true, research: true, browser: true, media: true, credentials: true, routines: true, autonomy: true, social: true, toolsRegistry: true});
  const noneReady = toolCatalog({sandbox: false, research: false, browser: false, media: false, credentials: false, routines: false, autonomy: false, social: false, toolsRegistry: false});
  // Un flag ouvert ne complète pas une famille partielle ou à venir.
  assert.equal(allReady.counter.active, toolCatalog().counter.active);
  for (const family of allReady.families) assert.equal(family.state, family.baseline, family.id);
  assert.ok(noneReady.counter.active <= allReady.counter.active);
  for (const family of noneReady.families)
    assert.ok(!(family.baseline !== 'actif' && family.state === 'actif'), family.id);
});
