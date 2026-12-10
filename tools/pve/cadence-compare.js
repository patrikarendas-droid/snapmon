#!/usr/bin/env node
// Periodic-effect cadence comparison (Build 42 follow-up, Option C: 100 → 50-unit ticks). It measures; it enforces nothing.
// Runs the SAME corpus against any engine checkout so a baseline (e.g. a git worktree of 1ef810f) and the current tree
// can be compared with identical scenarios, seeds and policies:
//   node tools/pve/cadence-compare.js [--root <repo dir>] [--seeds 1..100] [--json out.json]
// Part 1: all seven Combat Laboratory presets × three policy pairs × seeds (damage-first, random, and a deterministic
//         "status-first" test policy that prefers status / conversion / copy / detonation / healing actions).
// Part 2: scripted mechanic exercises (a harness-only action registry on top of the engine's): Burn, Poison, Shock,
//         Regeneration, Bleed, conversion (Poison/Bleed → Burn), +1-cycle extension, copy, transfer, detonation — each at
//         zero variance (exact BASE numbers) and at the profile's default variance (realised HP).
// Playback length is an ESTIMATE: the lab's own beat plan (model.plan, grouped like the Battle View) summed at 1×.
'use strict';
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
const root = path.resolve(opt.root || path.join(__dirname, '../..'));
const E = require(path.join(root, 'src/pve/index.js')), M = require(path.join(root, 'src/combat-lab/model.js'));
const P = M.profile();
const [s0, s1] = String(opt.seeds || '1..100').split('..').map(Number);
const PERIODIC = ['burn', 'poison', 'bleed', 'shock', 'regen'];

function statusFirst() { // deterministic test policy (no RNG): rotate through legal "status-like" options, else damage-first-ish
  const pref = ['convert', 'detonate', 'copy', 'transfer', 'extend', 'status', 'heal'];
  let k = 0;
  return (req, view) => {
    if (req.slot === 'turn' && req.used.main) return { end: true };
    const legal = req.options.filter(o => o.legal && (req.slot !== 'turn' || o.slot === 'main'));
    const rank = o => { const d = E.actions.REGISTRY[o.action]; const ops = (d && d.ops || []).map(x => x.op); const i = pref.findIndex(p => ops.includes(p)); return i < 0 ? pref.length : i; };
    const best = Math.min(...legal.map(rank)), pool = legal.filter(o => rank(o) === best);
    const o = pool[(k++) % pool.length];
    const hp = id => { const a = view.actors.find(x => x.id === id); return a ? a.hp : 0; };
    const t = o.targets.slice().sort((x, y) => (x.length ? hp(x[0]) : 0) - (y.length ? hp(y[0]) : 0))[0];
    return { action: o.action, targets: t };
  };
}

function metrics(r, scenario) {
  const ev = r.battle.events(), s = r.summary, m = { ticks: 0, statusPackets: 0, statusDmg: 0, regenHeal: 0, directDmg: 0, reactions: 0, maxReactionsPerRoot: 0, turns: 0, ceilings: 0 };
  let per = 0;
  for (const e of ev) {
    if (e.type === 'root_open') per = 0;
    if (e.type === 'status_tick') m.ticks++;
    if (e.type === 'turn_start') m.turns++;
    if (e.type === 'reaction' || e.type === 'called_attack') { m.reactions++; per++; if (per > m.maxReactionsPerRoot) m.maxReactionsPerRoot = per; }
    if (e.type === 'reaction_skip' && /ceiling|capacity/.test(e.reason || '')) m.ceilings++;
    if (e.type === 'damage') { if (e.status && PERIODIC.includes(e.status) && e.source !== 'detonation') { m.statusPackets++; m.statusDmg += e.actual; } else if (e.direct) m.directDmg += e.actual; }
    if (e.type === 'heal' && e.status === 'regen') { m.statusPackets++; m.regenHeal += e.actual; }
  }
  const nm = M.namer({ actors: (s.actors || []).map(a => ({ id: a.id, name: a.id })) });
  m.playbackMs = M.plan(ev, nm, { group: true }).reduce((t, b) => t + (b.delay || 0), 0);
  m.units = s.t / 1000; m.events = s.events;
  return m;
}

function corpus() {
  const pairs = [['damage-first', 'random'], ['random', 'random'], ['status-first', 'random']];
  const rows = [];
  for (const preset of M.PRESETS) for (const [pa, pb] of pairs) {
    const agg = { preset: preset.id, policies: pa + ' vs ' + pb, n: 0, A: 0, B: 0, draw: 0, other: 0, errors: 0, units: 0, turns: 0, ticks: 0, statusPackets: 0, statusDmg: 0, regenHeal: 0, directDmg: 0, reactions: 0, maxReactionsPerRoot: 0, ceilings: 0, playbackMs: 0, ms: 0 };
    for (let seed = s0; seed <= s1; seed++) {
      const t0 = process.hrtime.bigint();
      const pol = side => (side === 'status-first' ? statusFirst() : side);
      const r = E.sim.run({ scenario: JSON.parse(JSON.stringify(preset.scenario)), profile: P, seed, log: 'full', policies: { A: pol(pa), B: pol(pb) }, maxDecisions: 4000 });
      agg.ms += Number(process.hrtime.bigint() - t0) / 1e6;
      agg.n++; if (r.error) agg.errors++;
      const o = r.summary.outcome; if (o && o.type === 'win') agg[o.winner]++; else if (o && o.type === 'draw') agg.draw++; else agg.other++;
      const m = metrics(r, preset.scenario);
      for (const k of ['units', 'turns', 'ticks', 'statusPackets', 'statusDmg', 'regenHeal', 'directDmg', 'reactions', 'ceilings', 'playbackMs']) agg[k] += m[k];
      if (m.maxReactionsPerRoot > agg.maxReactionsPerRoot) agg.maxReactionsPerRoot = m.maxReactionsPerRoot;
    }
    for (const k of ['units', 'turns', 'ticks', 'statusPackets', 'statusDmg', 'regenHeal', 'directDmg', 'reactions', 'playbackMs', 'ms']) agg[k] = +(agg[k] / agg.n).toFixed(1);
    rows.push(agg);
  }
  return rows;
}

// ---------- part 2: scripted exercises ----------
const X = Object.assign({}, E.actions.REGISTRY, {
  'x.wait': { id: 'x.wait', name: 'wait', slot: 'main', cost: 'free', cooldown: 'free', target: 'none', ops: [], lab: true },
  'x.burn': { id: 'x.burn', name: 'burn', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'status', kind: 'burn', to: 'target' }], lab: true },
  'x.poison': { id: 'x.poison', name: 'poison', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'status', kind: 'poison', stacks: 2, to: 'target' }], lab: true },
  'x.shock': { id: 'x.shock', name: 'shock', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'status', kind: 'shock', to: 'target' }], lab: true },
  'x.bleed': { id: 'x.bleed', name: 'bleed', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'status', kind: 'bleed', to: 'target' }], lab: true },
  'x.regen': { id: 'x.regen', name: 'regen', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'status', kind: 'regen', to: 'target' }], lab: true },
  'x.hit': { id: 'x.hit', name: 'hit', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'attack', hits: [{ magnitude: 'heavy', type: 'physical' }] }], lab: true },
  'x.conv_p': { id: 'x.conv_p', name: 'conv', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }], lab: true },
  'x.conv_b': { id: 'x.conv_b', name: 'conv', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'convert', kind: 'bleed', into: 'burn', to: 'target' }], lab: true },
  'x.conv_s': { id: 'x.conv_s', name: 'conv', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'convert', kind: 'poison', into: 'shock', to: 'target' }], lab: true },
  'x.extend': { id: 'x.extend', name: 'extend', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'extend', kind: 'burn', to: 'target' }], lab: true },
  'x.extend_c': { id: 'x.extend_c', name: 'extend', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'extend', kind: 'burn', to: 'target' }], lab: true },
  'x.copy': { id: 'x.copy', name: 'copy', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'copy', kind: 'burn', from: 'target', to: 'all_enemies', count: 1 }], lab: true },
  'x.copy_bleed': { id: 'x.copy_bleed', name: 'copy', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'copy', kind: 'bleed', from: 'target', to: 'all_enemies', count: 1 }], lab: true },
  'x.xfer_bleed': { id: 'x.xfer_bleed', name: 'transfer', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'transfer', kind: 'bleed', from: 'target', to: 'other_enemy' }], lab: true },
  'x.xfer_burn': { id: 'x.xfer_burn', name: 'transfer', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'transfer', kind: 'burn', from: 'target', to: 'other_enemy' }], lab: true },
  'x.det': { id: 'x.det', name: 'det', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'detonate', kind: 'burn', bp: 6000, to: 'target' }], lab: true },
  'x.det_bleed': { id: 'x.det_bleed', name: 'det', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'detonate', kind: 'bleed', bp: 10000, to: 'target' }], lab: true },
});
const EXERCISES = [
  ['Burn (ordinary)', ['x.burn']], ['Poison ×2 (ordinary)', ['x.poison']], ['Shock (ordinary)', ['x.shock']], ['Bleed (pool 35)', ['x.bleed']],
  ['Regeneration on a wounded target', ['x.hit', 'x.regen']],
  ['Poison ×2 → Burn after 1 turn (60 %)', ['x.poison', 'x.conv_p']], ['Poison ×2 → Shock after 1 turn (60 %)', ['x.poison', 'x.conv_s']],
  ['Bleed → Burn after 1 turn (60 %)', ['x.bleed', 'x.conv_b']],
  ['Burn, +1 cycle extension after 1 turn', ['x.burn', 'x.extend']], ['Burn → converted Burn, then +1 cycle', ['x.poison', 'x.conv_p', 'x.extend_c']],
  ['Burn, copy (100 %) to B2 after 1 turn', ['x.burn', 'x.copy']], ['Bleed, copy (100 %) to B2 after 1 turn', ['x.bleed', 'x.copy_bleed']],
  ['Burn, transfer (75 %) to B2 after 1 turn', ['x.burn', 'x.xfer_burn']], ['Bleed, transfer (75 %) to B2 after 1 turn', ['x.bleed', 'x.xfer_bleed']],
  ['Burn, detonate (60 %) after 1 turn', ['x.burn', 'x.det']], ['Bleed, detonate (100 %) after 1 turn', ['x.bleed', 'x.det_bleed']],
];
function exercise(script, variance) {
  const raw = JSON.parse(fs.readFileSync(path.join(root, 'content/pve/profiles/p0.json'), 'utf8'));
  const Pv = variance ? M.profile() : E.profile.resolve(Object.assign(raw, { variance: { damage_bp: 0, heal_bp: 0 } }));
  const sc = { id: 'cadence-x', teams: { A: [{ name: 'Caster', actions: Object.keys(X).filter(k => k.startsWith('x.')) }], B: [{ name: 'Dummy', mult_bp: { hp: 100000, speed: 100 }, actions: ['x.wait'] }, { name: 'Dummy 2', mult_bp: { hp: 100000, speed: 100 }, actions: ['x.wait'] }] } };
  let i = 0;
  const A = (req) => { if (req.slot === 'turn' && req.used.main) return { end: true }; const id = script[i++] || 'x.wait'; const o = req.options.find(x => x.action === id && x.legal); if (!o) return { action: 'x.wait', targets: [] }; return { action: id, targets: o.targets.find(t => t.includes('B1')) || o.targets[0] }; };
  const Bp = (req) => (req.slot === 'turn' && req.used.main) ? { end: true } : { action: 'x.wait', targets: [] };
  const r = E.sim.run({ scenario: sc, profile: Pv, seed: 1, log: 'full', registry: X, policies: { A, B: Bp }, maxDecisions: 60 });
  const ev = r.battle.events(); const o = { ticks: 0, raw: 0, hp: 0, heal: 0, detonation: 0, lastTick: 0, rawByTarget: {} };
  for (const e of ev) {
    if (e.type === 'status_tick') { o.ticks++; o.lastTick = e.t; }
    if (e.type === 'damage' && e.status && e.source !== 'detonation') { o.raw += e.raw_milli || 0; o.hp += e.actual; o.rawByTarget[e.target] = (o.rawByTarget[e.target] || 0) + (e.raw_milli || 0); }
    if (e.type === 'damage' && e.source === 'detonation') o.detonation += e.actual;
    if (e.type === 'heal' && e.status === 'regen') { o.raw += e.raw_milli || 0; o.heal += e.actual; }
  }
  return { ticks: o.ticks, raw: o.raw / 1000, hp: o.hp, heal: o.heal, detonation: o.detonation, lastTickAt: o.lastTick / 1000, rawByTarget: Object.fromEntries(Object.entries(o.rawByTarget).map(([k, v]) => [k, v / 1000])), error: r.error || null }; // 'max decisions' is the expected stop: the dummies cannot be defeated
}

const t0 = Date.now();
const out = { engine: E.battle.ENGINE_VERSION, profile: P.record.id + '@' + P.record.version, tick_interval: P.profile.statuses.tick_interval, seeds: [s0, s1], corpus: corpus(), exercises: [] };
for (const [name, script] of EXERCISES) out.exercises.push({ name, zero: exercise(script, false), varied: exercise(script, true) });
out.wallMs = Date.now() - t0;
console.log(`engine ${out.engine} · profile ${out.profile} · tick_interval ${out.tick_interval} · seeds ${s0}..${s1} · ${out.corpus.reduce((n, r) => n + r.n, 0)} battles · ${out.wallMs} ms`);
console.log('preset   policies                    A   B  dr oth err   units turns  ticks pkts statDmg regen direct  react maxR ceil  play_s   ms');
for (const r of out.corpus) console.log(`${r.preset.padEnd(8)} ${r.policies.padEnd(24)} ${String(r.A).padStart(4)}${String(r.B).padStart(4)}${String(r.draw).padStart(4)}${String(r.other).padStart(4)}${String(r.errors).padStart(4)} ${String(r.units).padStart(7)} ${String(r.turns).padStart(5)} ${String(r.ticks).padStart(6)} ${String(r.statusPackets).padStart(4)} ${String(r.statusDmg).padStart(7)} ${String(r.regenHeal).padStart(5)} ${String(r.directDmg).padStart(6)} ${String(r.reactions).padStart(6)} ${String(r.maxReactionsPerRoot).padStart(4)} ${String(r.ceilings).padStart(4)} ${String((r.playbackMs / 1000).toFixed(1)).padStart(7)} ${String(r.ms).padStart(5)}`);
console.log('\nexercise                                       | zero variance: ticks raw(base) hp | default variance: ticks raw hp heal det');
for (const x of out.exercises) console.log(`${x.name.padEnd(46)} | ${String(x.zero.ticks).padStart(3)} ${String(x.zero.raw).padStart(8)} ${String(x.zero.hp).padStart(5)} ${x.zero.detonation ? 'det ' + x.zero.detonation : ''} ${JSON.stringify(x.zero.rawByTarget)} last t=${x.zero.lastTickAt}${x.zero.error && x.zero.error !== 'max decisions' ? ' ERR ' + x.zero.error : ''} | ${x.varied.ticks} ${x.varied.raw} ${x.varied.hp} ${x.varied.heal} ${x.varied.detonation}`);
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(out, null, 2));
