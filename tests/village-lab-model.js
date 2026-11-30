// Village Laboratory (developer-only experiment, src/village-lab/): the shared scene model and resident simulation
// (Node, no browser), the fixtures made by the game's own generator, and static isolation/release-guard checks.
//   • layout: three buildings whose function / theme / level are separate fields, reachable entrances and doors,
//     furnished interiors with reachable interaction points
//   • simulation: deterministic for a seed; residents never stand inside a building, the pond, a tree, a prop, a wall
//     or furniture (exact shapes, no margin); no teleporting (except through a doorway); every building always has a
//     resident; visits in and out happen; the 50-resident stress setting behaves the same
//   • fixtures: exact createMonster output (same DNA every time), the passed-in fake state is never modified, a
//     Legendary + glowing variants + wide/tall silhouettes; foot anchors computed from the real sprite grid
//   • isolation: lab code never touches storage, saves, the network or the real game state; the entry point is gated
//     by DEV_TOOLS + unlocked developer tools; a release package leaves the lab out (build-web / check-web)
// Usage: node tests/village-lab-model.js
'use strict';
const fs = require('fs'), path = require('path');
const VL = require('../src/village-lab/model.js');
const load = require('./load');
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

/* ---------- layout ---------- */
ok(VL.BUILDINGS.length === 3 && new Set(VL.BUILDINGS.map(b => b.fn)).size === 3 && VL.BUILDINGS.every(b => b.id && b.fn && b.theme && b.level === 1), 'three buildings; function, theme and level are separate fields');
const ext = VL.makeGrid('exterior');
ok(VL.BUILDINGS.every(b => VL.walkable(ext, b.entrance.x, b.entrance.y)), 'every building entrance is walkable');
const hub = { x: 12, y: 18.5 };
ok(VL.walkable(ext, hub.x, hub.y) && VL.BUILDINGS.every(b => VL.findPath(ext, hub.x, hub.y, b.entrance.x, b.entrance.y)), 'every entrance is reachable from the plaza');
ok(VL.EXT_POINTS.every(p => VL.findPath(ext, hub.x, hub.y, p.x, p.y)), `all ${VL.EXT_POINTS.length} outdoor interaction points are reachable`);
for (const id of ['cottage', 'workshop', 'kitchen']) {
  const I = VL.INTERIORS[id], g = VL.makeGrid(id);
  const furnished = I.items.filter(o => !o.walk).length;
  ok(furnished >= 6 && VL.walkable(g, I.inside.x, I.inside.y) && I.points.every(p => VL.findPath(g, I.inside.x, I.inside.y, p.x, p.y)), `${id}: ${furnished} pieces of furniture, the doorway and every interaction point are reachable`);
}
ok(VL.TREES.length >= 40, `${VL.TREES.length} trees placed deterministically`);

/* ---------- simulation ---------- */
const solid = (scene, x, y) => { // exact obstacle shapes, no margin
  if (scene === 'exterior') {
    if (VL.pondVal(x, y) < 1) return 'pond';
    for (const b of VL.BUILDINGS) if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return b.id;
    for (const t of VL.TREES) if (Math.hypot(t.x - x, t.y - y) < 0.3 * t.s) return 'tree';
    for (const p of VL.PROPS) if (!p.water && (p.r ? Math.hypot(p.x - x, p.y - y) < p.r * 0.8 : Math.abs(p.x - x) < p.w / 2 * 0.8 && Math.abs(p.y - y) < p.h / 2 * 0.8)) return p.kind;
    return null;
  }
  const I = VL.INTERIORS[scene];
  if (x < 0 || y < 0 || x > I.w || y > I.h) return 'wall';
  for (const o of I.items) if (!o.walk && x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) return o.kind;
  return null;
};
function run(seed, count, seconds) {
  const S = new VL.Sim({ seed, count }), steps = Math.round(seconds / VL.Sim.STEP);
  let inside = [], jump = 0, jumpAt = '', empty = 0, overlapLong = 0;
  const prev = S.agents.map(a => ({ x: a.x, y: a.y, scene: a.scene })), close = new Map();
  for (let i = 0; i < steps; i++) {
    S.step();
    S.agents.forEach((a, k) => {
      const s = solid(a.scene, a.x, a.y); if (s && inside.length < 5) inside.push(`${a.id}@${a.scene}:${s} (${a.x.toFixed(2)},${a.y.toFixed(2)})`);
      if (a.scene === prev[k].scene) { const d = Math.hypot(a.x - prev[k].x, a.y - prev[k].y); if (d > jump) { jump = d; jumpAt = a.id; } }
      prev[k] = { x: a.x, y: a.y, scene: a.scene };
    });
    for (const b of ['cottage', 'workshop', 'kitchen']) if (!S.agents.some(a => a.scene === b)) empty++;
    // two residents standing (almost) on top of each other for more than 3 s in a row
    for (let p = 0; p < S.agents.length; p++) for (let q = p + 1; q < S.agents.length; q++) {
      const A = S.agents[p], B = S.agents[q], key = p * 100 + q;
      if (A.scene === B.scene && Math.hypot(A.x - B.x, A.y - B.y) < 0.3) { const n = (close.get(key) || 0) + 1; close.set(key, n); if (n === Math.round(3 / VL.Sim.STEP)) overlapLong++; } else close.delete(key);
    }
  }
  return { S, inside, jump, jumpAt, empty, overlapLong, enters: S.agents.reduce((n, a) => n + a.enters, 0), exits: S.agents.reduce((n, a) => n + a.exits, 0) };
}
const r1 = run(20261130, 10, 300), r2 = run(20261130, 10, 300), r3 = run(7, 10, 300);
ok(JSON.stringify(r1.S.snapshot()) === JSON.stringify(r2.S.snapshot()), 'simulation is deterministic for a seed (5 simulated minutes, identical positions/states)');
ok(JSON.stringify(r1.S.snapshot()) !== JSON.stringify(r3.S.snapshot()), 'a different seed gives a different village');
ok(r1.inside.length === 0, `residents never stand inside a building, the pond, a tree or a prop (${r1.inside.join('; ') || 'none'})`);
const maxStep = Math.max(...r1.S.agents.map(a => a.speed)) * VL.Sim.STEP + 1e-9;
ok(r1.jump <= maxStep, `no teleporting: largest move in one step ${r1.jump.toFixed(4)} tiles ≤ walking speed × step ${maxStep.toFixed(4)} (scene changes go through doors)`);
ok(r1.empty === 0, 'every building has at least one resident at every step');
ok(r1.enters >= 3 && r1.exits >= 3, `residents visit buildings and come out again (${r1.enters} entries, ${r1.exits} exits in 5 minutes)`);
ok(r1.overlapLong === 0, `no two residents stand on top of each other for more than 3 s (${r1.overlapLong})`);
const r50 = run(20261130, 50, 90);
const maxStep50 = Math.max(...r50.S.agents.map(a => a.speed)) * VL.Sim.STEP + 1e-9;
ok(r50.S.agents.length === 50 && r50.inside.length === 0 && r50.empty === 0 && r50.jump <= maxStep50, `stress setting: 50 residents for 90 s, none inside obstacles, no teleporting (${r50.inside.join('; ')})`);
{ const S = new VL.Sim({ seed: 1, count: 10 }), n = S.advance(5); ok(n === 7 && S.steps === 7, `after a pause the village continues, it never fast-forwards (one long frame = ${n} steps)`); }
{ const S = new VL.Sim({ seed: 1 }); const a = S.poke(S.agents[3].id); ok(a && a.hop > 0 && a.emote, 'a tap on a resident is a visual reaction only (hop + emote)'); }

/* ---------- fixtures: exact game monsters ---------- */
const G = load();
const fakeS = { level: 8 }, before = JSON.stringify(fakeS);
const mul = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const make = F => G.createMonster(fakeS, { obj: F.obj, rarity: F.rarity, variant: F.variant, word: G.OBJECTS[F.obj].name, rng: mul(F.seed) });
const ms = VL.FIXTURES.map(make), ms2 = VL.FIXTURES.map(make);
ok(VL.FIXTURES.every(F => G.OBJECTS[F.obj]), 'every fixture is a real registry object');
ok(JSON.stringify(ms.map(m => m.dna)) === JSON.stringify(ms2.map(m => m.dna)), 'fixtures are deterministic: the same DNA every time (A, B and C show the same monsters)');
ok(JSON.stringify(fakeS) === before, 'the generator never modifies the throw-away state it is given');
ok(ms.some(m => m.rarity === 'legendary') && ms.filter(m => m.variant).length >= 2 && new Set(ms.map(m => m.rarity)).size === 5, `rarities ${[...new Set(ms.map(m => m.rarity))].join('/')}, ${ms.filter(m => m.variant).length} glowing variants`);
const anchors = ms.map((m, i) => { const g = G.buildGrid(m.dna), pad = VL.FIXTURES[i].variant ? 6 : 0; return VL.anchorFromGrid(g.px, g.w, g.h, pad); });
ok(anchors.some(a => a.w >= 38 && a.h <= 30) && anchors.some(a => a.h >= 36 && a.w <= 30), `wide and tall silhouettes included (${anchors.map(a => a.w + 'x' + a.h).join(', ')})`);
ok(anchors.every((a, i) => a.footY > a.top && a.footY <= 40 + (VL.FIXTURES[i].variant ? 12 : 0)), 'foot anchors come from each sprite\'s own lowest row (not the image centre)');

/* ---------- isolation and release guard (static) ---------- */
const labDir = path.join(__dirname, '../src/village-lab');
const labFiles = fs.readdirSync(labDir).filter(f => f.endsWith('.js'));
const banned = /localStorage|sessionStorage|indexedDB|Platform\.storage|persist\(|saveState|exportSave|importSave|__snapmon|SNAPMON_NATIVE|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\//;
const code = f => fs.readFileSync(path.join(labDir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:])\/\/ .*$/gm, '$1'); // comments may name what is not used
const hits = labFiles.filter(f => banned.test(code(f)));
ok(labFiles.length >= 8 && !hits.length, `lab code never touches storage, saves, the real game state or the network (${labFiles.length} files${hits.length ? '; found in ' + hits.join(', ') : ''})`);
const three = fs.readFileSync(path.join(labDir, 'vendor/three.module.min.js'), 'utf8');
ok(/const t="170"/.test(three) && fs.existsSync(path.join(labDir, 'vendor/three-LICENSE.txt')) && (three.match(/https?:\/\//g) || []).length === 1, 'Three.js 0.170.0 is vendored locally with its licence (its only URL is the XHTML namespace string)');
ok(!/^import .* from ['"](?!\.\/vendor\/)/m.test(fs.readFileSync(path.join(labDir, 'render-c.js'), 'utf8')), 'renderer C imports only the vendored Three.js');
const ui = R('src/ui.js'), host = R('src/village-lab/host.js');
ok(/function openVillageLab\(\) \{\n\s+if \(DEV_TOOLS !== true \|\| !devOn\(\)\) return;/.test(ui) && /function developerHTML\(\) \{\n\s+if \(!devOn\(\)\) return '';/.test(ui) && /\$\{villageLabHTML\(\)\}/.test(ui), 'the entry is shown only inside the developer tools and the action refuses unless DEV_TOOLS and unlocked tools');
ok(/if \(typeof DEV_TOOLS === 'undefined' \|\| DEV_TOOLS !== true\) return false;/.test(host) && /api\.devOn\(\) !== true\) return false;/.test(host), 'the lab itself refuses to open in a release configuration (DEV_TOOLS false) or with locked tools, whoever calls it');
ok(/villageLabBusy\(\)/.test(ui) && /ui\.battle \|\| ui\.discovered \|\| ui\.pending/.test(ui), 'the lab cannot open during a battle, an encounter, a scan or with the camera open');
ok(/if \(window\.VillageLab && window\.VillageLab\.isOpen\(\)\) return window\.VillageLab\.back\(\);/.test(ui) && !/return 'exit'/.test(host), 'hardware Back is handled by the lab while it is open and never exits the app from there');
const bw = R('tools/android/build-web.js'), cw = R('tools/android/check-web.js');
ok(/copyDir\(path\.join\(ROOT, 'src'\), path\.join\(OUT, 'src'\), f => !DEV && \(f === LAB_DIR/.test(bw), 'build-web.js leaves src/village-lab/ out of a build without --dev-tools');
ok(/Village Laboratory packaged in a DEV_TOOLS=false build/.test(cw), 'check-web.js (and check-apk.js on a built APK) fails a DEV_TOOLS=false package that contains the lab');
ok(/three\.js 0\.170\.0/.test(R('THIRD_PARTY_NOTICES.md')), 'THIRD_PARTY_NOTICES.md lists Three.js (MIT)');

console.log(errors.length ? `\n${errors.length} FAILED` : '\nall village lab model checks passed');
process.exit(errors.length ? 1 : 0);
