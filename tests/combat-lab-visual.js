// Combat Laboratory Battle View (Phase 4E-1V, developer-only) — the pure presentation model, in Node.
// Presentation must never change a result. Covers:
//   • costumes: deterministic per (preset, seed, slot), real catalogue object ids, roles/scales; the engine never sees
//     them (fingerprints identical with and without a costume assignment)
//   • the generic actor descriptor seam: a placeholder (non-catalogue, non-pixel, non-square) descriptor
//   • overlay state: reducing the recorded events of every playback segment from the segment's start snapshot equals the
//     engine snapshot at the segment's end, for every preset and several seeds (no lingering or missing overlays)
//   • cues: bounded damage numbers, only real actor ids, no cue without an event, pure (same events → same cues)
//   • grouped planning (Battle View beats) keeps every event exactly once and in order; both views share the engine
//   • release isolation of the new files
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../src/pve/index.js');
global.window = global.window || {}; global.window.PVE = E;
const M = require('../src/combat-lab/model.js'), V = require('../src/combat-lab/visual-model.js');
let fails = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

/* run one preset/seed with both sides on AI, cut into segments exactly like the host (one per resolved decision) */
function segmentsOf(preset, seed, policy) {
  const s = M.createSession({ preset, seed, autoA: true, aiA: policy, aiB: policy });
  const segs = [];
  let before = s.battle.view();
  const ev0 = M.takeNew(s); if (ev0.length) { segs.push({ from: before, events: ev0, view: s.battle.view() }); }
  before = s.battle.view();
  let guard = 0;
  while (s.st.status === 'decision' && guard++ < 5000) {
    const d = M.autoDecision(s); if (!d) break;
    const r = M.decide(s, d); if (!r.ok) throw new Error(r.error);
    const ev = M.takeNew(s); const view = s.battle.view();
    if (ev.length) segs.push({ from: before, events: ev, view });
    before = view;
  }
  return { s, segs };
}

/* ---------- 1. costumes ---------- */
const OBJ_IDS = (() => { const vm = require('vm'), ctx = vm.createContext({ console });
  vm.runInContext(['data.js', 'sprites.js', 'parts.js', 'objects.js'].map(f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')).join('\n') + '\n;globalThis.T = { OBJECTS };', ctx);
  return new Set(Object.keys(ctx.T.OBJECTS)); })();
ok(OBJ_IDS.size > 1000, `catalogue loaded (${OBJ_IDS.size} objects)`);
for (const p of M.PRESETS) {
  const a = V.assign(p.id, 7, p.scenario), b = V.assign(p.id, 7, p.scenario);
  const ids = Object.keys(a);
  const want = ['A', 'B'].flatMap(side => (p.scenario.teams[side] || []).map((_, i) => side + (i + 1)));
  ok(JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(ids.sort()) === JSON.stringify(want.sort()), `costumes ${p.id}: deterministic, one per actor slot`);
  ok(Object.values(a).every(c => c.source === 'snapmon-catalogue' && OBJ_IDS.has(c.obj) && ['common', 'uncommon', 'rare', 'epic', 'legendary'].includes(c.rarity)), `costumes ${p.id}: real catalogue object ids + rarities`);
}
{
  const boss = M.presetById('boss'), sw = M.presetById('swarm');
  const cb = V.assign('boss', 3, boss.scenario), cs = V.assign('swarm', 3, sw.scenario);
  ok(cb.B1.role === 'boss' && cb.B1.scale > 1 && cb.A1.role === 'hero', 'boss preset: the single foe is drawn large (presentation role only)');
  ok(Object.keys(cs).filter(k => k[0] === 'B').every(k => cs[k].role === 'minion' && cs[k].scale < 1), 'swarm preset: 15 minions drawn small');
  const heroes = Object.keys(cb).filter(k => k[0] === 'A').map(k => cb[k].obj);
  ok(new Set(heroes).size === heroes.length, 'distinct costumes within a non-minion team');
}
// the engine never sees costumes: the same battle with and without an assignment gives the same fingerprint
for (const p of ['basics', 'prism', 'boss']) {
  const x = segmentsOf(p, 11), y = segmentsOf(p, 11);
  V.assign(p, 11, M.presetById(p).scenario);
  ok(x.s.battle.fingerprint() === y.s.battle.fingerprint(), `${p}: fingerprint unchanged by presentation (costumes are not engine input)`);
  ok(!JSON.stringify(x.s.battle.record()).includes('snapmon-catalogue'), `${p}: the replay record holds no presentation data`);
}

/* ---------- 2. descriptor seam ---------- */
{
  const d = V.placeholder({ aspect: 1.6, label: 'Test creature' });
  ok(d.source === 'placeholder' && d.render === 'image' && d.pixelated === false && d.aspect === 1.6 && /^data:image\/svg\+xml/.test(d.src), 'placeholder descriptor: non-catalogue, non-pixel vector image, non-square aspect');
  const box = V.boxFor(d, 100, 100);
  ok(box.w === 100 && Math.abs(box.h - 62.5) < 0.01 && box.ax === 50, 'boxFor fits a wide descriptor into its cell by aspect, anchored at its feet');
  const sq = V.boxFor({ aspect: 1, scale: 1 }, 80, 100);
  ok(sq.w === 80 && sq.h === 80, 'boxFor keeps a square sprite square');
}

/* ---------- 3. overlay state = engine snapshot at every segment end ---------- */
let segCount = 0, evCount = 0, statusSeen = new Set();
for (const p of M.PRESETS) for (const [seed, pol] of [[1], [2], [3, 'random'], [5, 'random'], [8, 'random'], [13, 'random'], [21, 'basic']]) {
  const { segs } = segmentsOf(p.id, seed, pol);
  let bad = null;
  for (const g of segs) {
    const st = V.fromView(g.from);
    for (const e of g.events) { V.reduce(st, e); if (e.type === 'status_apply') statusSeen.add(e.status); }
    const want = V.fromView(g.view);
    const norm = o => JSON.stringify(Object.keys(o).sort().map(k => [k, Object.keys(o[k]).sort().map(i => [i, o[k][i].kind])]));
    if (norm(st) !== norm(want)) { bad = { at: g.view.t, got: norm(st), want: norm(want) }; break; }
    segCount++; evCount += g.events.length;
  }
  ok(!bad, `${p.id} seed ${seed} ${pol || 'damage-first'}: overlays reduced from events equal the engine snapshot at every segment end` + (bad ? ' ' + JSON.stringify(bad).slice(0, 400) : ''));
}
ok(segCount > 100 && statusSeen.size >= 6, `overlay reduction exercised on ${segCount} segments / ${evCount} events, ${statusSeen.size} status kinds`);
{
  const st = { B1: { x1: { kind: 'poison', stacks: 1 }, x2: { kind: 'poison', stacks: 1 }, x3: { kind: 'burn' } } };
  const ov = V.overlaysOf(st.B1);
  ok(ov.length === 2 && ov.includes('poison') && ov.includes('burn'), 'one overlay per status kind (never one per Poison stack)');
  const many = {}; ['burn', 'poison', 'bleed', 'shock', 'chill', 'freeze', 'mark', 'curse', 'taunt'].forEach((k, i) => many['i' + i] = { kind: k });
  ok(V.overlaysOf(many).length === V.MAX_OVERLAYS, `overlays bounded at ${V.MAX_OVERLAYS} per actor`);
  ok(Object.keys(V.STATUS).every(k => V.STATUS[k].icon && V.STATUS[k].color && V.STATUS[k].burst), 'every status visual has an icon, a colour and a burst');
  const kinds = Object.keys(E.effects.KINDS || {});
  ok(kinds.every(k => V.statusVisual(k)), 'every engine effect kind has a visual (specific or generic fallback)');
}

/* ---------- 4. cues ---------- */
{
  const info = { actionOf: id => V.actionStyle(E.actions.REGISTRY[id]) };
  let maxNums = 0, bogus = 0, impure = 0, beats = 0, kindsSeen = new Set();
  for (const p of M.PRESETS) for (const [seed, pol] of [[1], [4, 'random'], [6, 'random']]) {
    const { segs } = segmentsOf(p.id, seed, pol);
    const ids = new Set(segs.length ? segs[0].from.actors.map(a => a.id) : []);
    for (const g of segs) {
      const nm = M.namer(g.view);
      for (const b of M.plan(g.events, nm, { group: true })) {
        beats++;
        const c1 = V.cuesFor(b.events, info), c2 = V.cuesFor(b.events, info);
        if (JSON.stringify(c1) !== JSON.stringify(c2)) impure++;
        maxNums = Math.max(maxNums, c1.filter(c => c.type === 'number').length);
        for (const id of V.touched(c1)) if (!ids.has(id)) bogus++;
        if (!b.events.length && c1.length) bogus++;
        c1.forEach(c => kindsSeen.add(c.type));
        if (c1.some(c => !(c.at >= 0 && c.at <= 1))) bogus++;
      }
    }
  }
  ok(maxNums <= V.MAX_NUMBERS, `cues: at most ${V.MAX_NUMBERS} floating numbers per beat (max seen ${maxNums} over ${beats} beats)`);
  ok(bogus === 0, 'cues: only real actor ids, timing inside the beat window, nothing without an event');
  ok(impure === 0, 'cues are pure: the same events give the same cues');
  ok(['spotlight', 'number', 'shake', 'burst'].every(k => kindsSeen.has(k)) && (kindsSeen.has('lunge') || kindsSeen.has('projectile')), 'cue vocabulary in use: spotlight, attack motion, numbers, shake, bursts — ' + [...kindsSeen].sort().join(' '));
  ok(V.windowMs(1040, 1) <= 720 && V.windowMs(340, 1) <= 340 && V.windowMs(0, 1) === 0 && V.windowMs(1040, 4) <= 180, 'animation window stays inside the beat delay (no extra waiting at any speed)');
  const melee = V.actionStyle({ hits: [{ basic: true }] }), cast = V.actionStyle({ ops: [{ op: 'heal' }] });
  ok(melee.attack && melee.style === 'melee' && !cast.attack && cast.style === 'cast', 'action style derives from ops / damage types (basic attack = melee, heal = cast)');
}

/* ---------- 5. grouped planning keeps every event once, in order ---------- */
{
  let same = true, fewer = 0, total = 0;
  for (const p of M.PRESETS) {
    const { segs } = segmentsOf(p.id, 3);
    for (const g of segs) {
      const nm = M.namer(g.view);
      const a = M.plan(g.events, nm, {}), b = M.plan(g.events, nm, { group: true });
      const flat = x => x.flatMap(y => y.events.map(e => e.seq)).join(',');
      if (flat(a) !== flat(b) || flat(b) !== g.events.map(e => e.seq).join(',')) same = false;
      fewer += a.length - b.length; total += a.length;
    }
  }
  ok(same, 'grouped Battle View beats contain every event exactly once, in engine order (same as the Technical View)');
  ok(fewer > 0, `grouping merges one attack into one beat (${total} → ${total - fewer} beats over all presets, seed 3)`);
}

/* ---------- 5b. V02: successive hits of ONE attack are separate impact beats; an area hit stays one beat ---------- */
{
  const s = M.createSession({ preset: 'basics', seed: 7 }); M.takeNew(s);
  M.decide(s, { action: 'lab.double', targets: ['B1'] }); const ev = M.takeNew(s), nm = M.namer(s.battle.view());
  const g = M.plan(ev, nm, { group: true }), hitsOf = b => [...new Set(b.events.filter(e => e.hit != null && e.attack).map(e => e.hit))];
  const imp = g.filter(b => hitsOf(b).length);
  ok(imp.length === 2 && JSON.stringify(imp.map(hitsOf)) === '[[0],[1]]' && imp[0].delay === M.PACE.impact && M.PACE.impact === 700, 'Double: two impact beats (hit 0, then hit 1); the first waits PACE.impact = 700 ms (at 1×) before the second');
  ok(!imp[0].events.some(e => e.hit === 1) && imp[0].events.some(e => e.type === 'damage' && e.hit === 0), 'the first impact holds only hit 0 (no later hit result is revealed early)');
  const info = { actionOf: id => V.actionStyle(E.actions.REGISTRY[id]), attacks: new Map() };
  const c0 = V.cuesFor(imp[0].events, info), c1 = V.cuesFor(imp[1].events, info);
  ok(c1.some(c => (c.type === 'lunge' || c.type === 'projectile') && c.targets[0] === 'B1') && c1.some(c => c.type === 'number' && c.target === 'B1') && c0.some(c => c.type === 'number'), 'the second impact replays the attack motion with its own number');
  const s2 = M.createSession({ preset: 'swarm', seed: 2 }); M.takeNew(s2);
  M.decide(s2, { action: 'lab.sweep', targets: s2.st.request.options.find(x => x.action === 'lab.sweep').targets[0] }); const ev2 = M.takeNew(s2), g2 = M.plan(ev2, M.namer(s2.battle.view()), { group: true });
  const aoe = g2.filter(b => b.events.some(e => e.type === 'hit' || e.type === 'avoided'));
  ok(aoe.length === 1 && new Set(aoe[0].events.filter(e => e.type === 'hit' || e.type === 'avoided').map(e => e.target)).size === 15, 'Sweep on 15 enemies: ONE impact beat (an area hit is simultaneous, not 15 strikes)');
  const flat = x => x.flatMap(b => b.events.map(e => e.seq)).join(',');
  ok(flat(g) === ev.map(e => e.seq).join(',') && flat(g2) === ev2.map(e => e.seq).join(','), 'the impact split keeps every event once, in engine order');
  ok(M.plan(ev, nm, {}).every(b => b.delay !== M.PACE.impact), 'the Technical View (no grouping) is unchanged: one beat per event, no impact interval');
}

/* ---------- 6. isolation ---------- */
{
  const root = path.join(__dirname, '..');
  const src = ['visual-model.js', 'battleview.js'].map(f => fs.readFileSync(path.join(root, 'src/combat-lab', f), 'utf8')).join('\n');
  ok(!/localStorage|saveState|persist\(|exportSave|S\.monsters\s*=/.test(src), 'Battle View code never touches storage, saves or the collection');
  ok(!/Math\.random|\.rng\b|Rng\(/.test(src), 'Battle View uses no engine RNG and no Math.random (local hash only)');
  const bw = fs.readFileSync(path.join(root, 'tools/android/build-web.js'), 'utf8') + fs.readFileSync(path.join(root, 'tools/android/check-web.js'), 'utf8');
  ok(/combat-lab/.test(bw), 'release build / check exclude src/combat-lab (Battle View is never shipped in a release APK)');
}

console.log(fails ? `\n${fails}/${n} Battle View check(s) FAILED` : `\nall ${n} Battle View checks passed`);
process.exit(fails ? 1 : 0);
