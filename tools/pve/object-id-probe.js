// Read-only probe for docs/pve/OBJECT_ID_INVESTIGATION.md (Phase 4.0b). Loads the game code in a Node VM (no browser,
// no storage, no real saves) and prints the evidence: which object ids each recogniser mapping can produce, what the
// permissive code paths store, and how the legacy save fixtures and synthetic legacy monsters migrate. Changes nothing.
//   node tools/pve/object-id-probe.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const G = require('../../tests/load')();
const canon = id => !!(id && G.OBJECTS[id] && G.OBJECTS[id].id === id);
const out = (k, v) => console.log(k.padEnd(58) + ' ' + v);

// 1. recogniser vocabularies (every id a normal capture can start from)
const LO = (() => { const vm = require('vm'), ctx = { console, Math, Date, JSON }; vm.createContext(ctx);
  vm.runInContext(['data.js', 'sprites.js', 'parts.js', 'objects.js', 'labels.js'].map(f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')).join('\n') + ';globalThis.__l = LABEL_OBJECTS;', ctx); return ctx.__l; })();
for (const k of ['imagenet', 'coco']) { const v = Object.values(LO[k]).filter(x => x && x !== 0); out(`${k} label → object mappings`, `${v.length}, non-canonical: ${v.filter(x => !canon(x)).length}`); }
const vocab = JSON.parse(fs.readFileSync(path.join(ROOT, 'lab/vocab-labels.json'), 'utf8'));
const vo = vocab.filter(x => x.o).map(x => x.o);
out('TinyCLIP vocabulary labels with an object (lab/vocab-labels.json)', `${vo.length} of ${vocab.length}, non-canonical: ${vo.filter(x => !canon(x)).length}`);
out('registry OBJECTS', `${Object.keys(G.OBJECTS).length}, key ≠ id: ${Object.keys(G.OBJECTS).filter(k => G.OBJECTS[k].id !== k).length}`);
const cats = G.CATEGORIES.map(c => c.id);
out('categories / categories that are also object ids', `${cats.length} / ${cats.filter(c => canon(c)).length}`);

// 2. permissive code paths (not reached by the camera UI)
let s = 1; G.setRNG(() => { s = (s * 16807) % 2147483647; return s / 2147483647; });
const S = G.freshState(); S.stats.photos = 5; S.stats.encounters = 5; let r, n = 0;
do { r = G.resolvePhoto(S, 'other', null, { label: 'unmapped thing' }); S.enc.quiet = {}; S.enc.disturbed = {}; n++; } while (!r.encounter && n < 500);
out("resolvePhoto(S, 'other', …) stores m.obj =", r.encounter ? JSON.stringify(r.monster.obj) + ` (canonical: ${canon(r.monster.obj)}; collectionKey ${G.collectionKey(r.monster)})` : 'no encounter');
r = null; for (let i = 0; i < 500 && !(r && r.encounter); i++) { r = G.resolvePhoto(S, 'animal', null, { label: '' }); S.enc.quiet = {}; S.enc.disturbed = {}; }
out("resolvePhoto(S, 'animal', …) (bare category id) stores m.obj =", JSON.stringify(r.monster.obj) + ' (category default object)');
out("createMonster({ cat: 'other' }) without obj stores m.obj =", JSON.stringify(G.createMonster(G.freshState(), { cat: 'other', rarity: 'common', word: 'x' }).obj));
out("devSpawnEncounter(…, 'other' / unknown id)", JSON.stringify([G.devSpawnEncounter({ ...G.freshState(), settings: { devUnlocked: true } }, 'other', 'common', 'normal').error]));

// 3. legacy saves (fixtures + synthetic)
for (const f of ['save-v1.json', 'save-v2.json']) {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures', f), 'utf8')), mig = G.migrate(JSON.parse(JSON.stringify(raw)));
  out(`fixture ${f}: monsters → canonical / null / other`, `${mig.monsters.length} → ${mig.monsters.filter(m => canon(m.obj)).length} / ${mig.monsters.filter(m => !m.obj).length} / ${mig.monsters.filter(m => m.obj && !canon(m.obj)).length}` +
    `  [${mig.monsters.map(m => `${m.cat}:${m.label || m.word || '∅'}→${m.obj}`).join(', ')}]`);
}
const syn = G.migrate({ v: 2, monsters: [
  { id: 'a', cat: 'other', word: 'unmapped thing', rarity: 'common', dna: {} },
  { id: 'b', cat: 'animal', rarity: 'rare', dna: {} },
  { id: 'c', cat: 'animal', label: 'golden retriever', rarity: 'rare', dna: {} },
  { id: 'd', cat: 'mug', obj: 'mug', rarity: 'common', dna: {}, v: 3 },
  { id: 'e', cat: 'animal', obj: 'not_a_real_object', rarity: 'common', dna: {} },
], dex: {} });
out('synthetic legacy monsters after migrate()', syn.monsters.map(m => `${m.id}:${m.cat}/${m.label || m.word || '∅'}→${JSON.stringify(m.obj)}${canon(m.obj) ? '' : ' (NOT canonical)'}`).join(', '));
