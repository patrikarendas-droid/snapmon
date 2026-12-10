// PvE damage / healing variance (D-064, Build 38 refinement) and per-owner tick packets (D-065).
// Expected multipliers come from the counter-based RNG PRIMITIVE (core.Rng: the k-th draw of the "variance" stream), never
// from engine output; every expected packet is hand-computed with exact rational arithmetic (round half up once).
// P0: A = D = 100, K = 200 → a non-direct packet of raw r × v deals roundHalfUp(r × v/10000 × 200/300).
// Usage: node tests/pve-variance.js
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/pve/profiles/p0.json'), 'utf8'));
// Option C (owner, 2026-12-10): P0 now ticks every 50 units with doubled tick counts and Bleed halving after every 2nd
// activation. The hand-computed variance numbers in THIS suite were derived at the Build 42 cadence, so it pins that
// cadence explicitly as an arithmetic fixture; the variance rules themselves do not depend on it. The P0 half-cycle
// cadence (incl. its rolls and draws) has its own hand-computed suite, tests/pve-cadence.js.
Object.assign(P0.statuses, { tick_interval: 100, convert_ticks: 3 }); P0.statuses.burn.ticks = 3; P0.statuses.poison.ticks = 4; P0.statuses.shock.ticks = 3; P0.statuses.regen.ticks = 3; P0.statuses.bleed.halve_every = 1;
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const rhu = (num, den) => Number((2n * BigInt(num) + BigInt(den)) / (2n * BigInt(den)));
const at = e => e.t / 1000;
// the k-th multiplier (0-based) of the variance stream for a seed: 10000 − r + below(2r + 1), r = 1500
const R = P0.variance.damage_bp, RH = P0.variance.heal_bp;
const mults = (seed, n, r = R) => { const g = new E.core.Rng(seed); return Array.from({ length: n }, () => 10000 - r + g.below('variance', 2 * r + 1)); };
const nonDirect = (rawMilli, v) => rhu(BigInt(rawMilli) * BigInt(v) * 200n, 1000n * 10000n * 300n); // × K/(K+D), D = 100
function lab(labEvents, o = {}) {
  const mk = (side, i) => Object.assign({ stats: { speed: 1, hp: 100000 } }, (o.actors || {})[side + (i + 1)] || {});
  const sc = { id: 'var', teams: { A: [0, 1, 2].map(i => mk('A', i)), B: [0, 1, 2].map(i => mk('B', i)) }, labEvents };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, Object.assign({ hit: { crit_chance_bp: 0 }, technical: { max_time_units: o.until || 800 } }, o.override || {})), seed: o.seed || 1 });
  let st = b.advance(); while (st.status === 'decision') { b.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: st.request.options[0].targets[0] }); st = b.advance(); }
  return { b, ev: b.events() };
}
const st = (t, holder, kind, owner, params) => ({ at: t, op: 'status', actor: holder, kind, owner, params: params || {} });
const opsAt = (t, actor, target, ops) => ({ at: t, op: 'ops', actor, target, ops });
const dmgOn = (ev, id) => ev.filter(e => e.type === 'damage' && e.target === id);
const varDraws = b => b._ctx.rng.state().counters.variance || 0;

/* ---------- 1. the distribution: symmetric, uniform, inclusive integers 8500…11500 ---------- */
{ const g = new E.core.Rng(12345), N = 300000, seen = new Uint32Array(3001); let lo = 1e9, hi = 0, sum = 0, below = 0, above = 0;
  for (let i = 0; i < N; i++) { const v = 8500 + g.below('variance', 3001); seen[v - 8500]++; lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v; if (v < 10000) below++; if (v > 10000) above++; }
  ok(P0.variance.damage_bp === 1500 && P0.variance.heal_bp === 1500, 'P0 default (provisional): ±15 % for damage and healing (profile p0@' + P0.version + ')');
  ok(lo === 8500 && hi === 11500 && seen.every(c => c > 0), `${N} draws: every integer multiplier 8500…11500 occurs; nothing outside`);
  const mean = sum / N, exp = N / 3001, chi = seen.reduce((s, c) => s + (c - exp) ** 2 / exp, 0);
  ok(Math.abs(mean - 10000) < 10 && Math.abs(below - above) / N < 0.01 && chi < 3001 + 6 * Math.sqrt(2 * 3001), `uniform and symmetric: mean ${mean.toFixed(1)}, below/above ${below}/${above}, χ² ${chi.toFixed(0)} (df 3000)`); }
{ let bad = 0; try { E.profile.resolve(P0, { variance: { damage_bp: 5001 } }); bad++; } catch (e) { /* expected */ } try { E.profile.resolve(P0, { variance: { heal_bp: -1 } }); bad++; } catch (e) { /* expected */ }
  ok(!bad, 'profile validation: variance bp within [0, 5000]'); }

/* ---------- 2. direct hits: one roll per successful hit and target; placement before the single final rounding ---------- */
{ const { b, ev } = lab([opsAt(10, 'A1', 'B1', [{ op: 'attack', hits: [{ basic: true }] }])], { until: 50, seed: 7 });
  const h = ev.find(e => e.type === 'hit'), d = dmgOn(ev, 'B1')[0], [v] = mults(7, 1);
  ok(h.variance_bp === v && d.variance_bp === v && d.raw_milli === 80000, `basic attack (seed 7): multiplier ${v} = the first draw of the variance stream; base raw 80 is reported unrolled`);
  ok(d.actual === nonDirect(80000, v), `80 raw × ${v / 100} % × 200/300 rounded ONCE = ${nonDirect(80000, v)} (not round(80 × 2/3) × ${v / 100} %)`);
  ok(varDraws(b) === 1, 'exactly one variance draw'); }
{ let differ = 0; for (let s = 1; s <= 400 && !differ; s++) { const [v] = mults(s, 1); if (nonDirect(80000, v) !== Math.round(Math.round(80 * 2 / 3) * v / 10000)) differ = s; }
  ok(differ > 0, `single-rounding placement matters: seed ${differ} gives a different result than rounding the HP first`); }
{ const { ev } = lab([opsAt(10, 'A1', 'B1', [{ op: 'attack', hits: [{ basic: true }] }])], { until: 50, seed: 3, override: { hit: { crit_chance_bp: 10000 } } });
  const d = dmgOn(ev, 'B1')[0], [v] = mults(3, 1);
  ok(d.crit && d.actual === rhu(80000n * BigInt(v) * 15000n * 200n, 1000n * 10000n * 10000n * 300n), `crit applies to the rolled damage: 80 × ${v / 100} % × 150 % × 2/3 = ${d.actual}`); }
{ const { b, ev } = lab([opsAt(10, 'A1', 'B1', [{ op: 'attack', hits: [{ basic: true }] }])], { until: 50, override: { hit: { min_hit_bp: 0, accuracy_bp: 0, crit_chance_bp: 0 } } });
  ok(ev.some(e => e.type === 'avoided') && !dmgOn(ev, 'B1').length && varDraws(b) === 0, 'a miss deals nothing and draws no variance'); }
{ const { b, ev } = lab([opsAt(10, 'A1', 'B1', [{ op: 'attack', hits: [{ basic: true }, { basic: true }] }])], { until: 50, seed: 11 });
  const vs = mults(11, 2), d = dmgOn(ev, 'B1');
  eq(d.map(e => [e.hit, e.variance_bp, e.actual]), [[0, vs[0], nonDirect(80000, vs[0])], [1, vs[1], nonDirect(80000, vs[1])]], 'two-hit attack: an independent roll per hit (draws 1 and 2)');
  ok(varDraws(b) === 2, 'two draws'); }
{ // AoE: one roll per target, in the engine's target order
  const sc = { id: 'aoe', teams: { A: [{ stats: { speed: 1, hp: 100000 } }], B: [{ stats: { speed: 1, hp: 100000 } }, { stats: { speed: 1, hp: 100000 } }] }, labEvents: [{ at: 10, op: 'ops', actor: 'A1', target: null, ops: [] }] };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, { hit: { crit_chance_bp: 0 }, technical: { max_time_units: 50 } }), seed: 5 });
  b._ctx.ops.attack(b._ctx.byId.A1, ['B1', 'B2'], [{ coefPm: 800, type: 'physical' }], { action: 'test' });
  const vs = mults(5, 2), d = b.events().filter(e => e.type === 'damage');
  eq(d.map(e => [e.target, e.variance_bp]), [['B1', vs[0]], ['B2', vs[1]]], 'area hit on two targets: an independent roll per target'); }
{ // mixed-type hit (physical + fire Empowerment component) → ONE roll for the whole hit
  const { b, ev } = lab([st(5, 'A1', 'empowerment', 'A1', { type: 'fire' }), opsAt(10, 'A1', 'B1', [{ op: 'attack', hits: [{ basic: true }] }])], { until: 50, seed: 9 });
  const d = dmgOn(ev, 'B1')[0], [v] = mults(9, 1);
  ok(d.variance_bp === v && varDraws(b) === 1 && d.actual === nonDirect(110000, v), `mixed hit 80 + 30 raw: one roll (${v}) for the whole hit → ${d.actual}`); }
{ // fully shielded hit: the roll happens before absorption (resolved by the attack, not by what is visible)
  const { b, ev } = lab([{ at: 5, op: 'shield', actor: 'B1', owner: 'B2', points: 500 }, opsAt(10, 'A1', 'B1', [{ op: 'attack', hits: [{ basic: true }] }])], { until: 50, seed: 4 });
  const ab = ev.find(e => e.type === 'shield_absorb'), [v] = mults(4, 1);
  ok(!dmgOn(ev, 'B1').length && ab.absorbed === nonDirect(80000, v) && ev.find(e => e.type === 'hit').variance_bp === v && varDraws(b) === 1, `a fully absorbed hit still used its roll: the shield absorbed the rolled ${ab.absorbed}`); }

/* ---------- 3. DoT: one roll per tick packet (Burn), per owner packet (Poison), per pulse (Shock), per share (Bleed) ---------- */
{ const { b, ev } = lab([st(0, 'B1', 'burn', 'A1', { potency: 100000 }), opsAt(150, 'A2', 'B1', [{ op: 'detonate', kind: 'burn', bp: 10000, to: 'target' }])], { seed: 21 });
  const vs = mults(21, 2), d = dmgOn(ev, 'B1');
  eq(d.filter(e => e.status === 'burn' && e.source === 'status').map(e => [at(e), e.variance_bp, e.actual]), [[100, vs[0], nonDirect(100000, vs[0])]], 'Burn [100, 100, 100]: the first tick rolls once (base 100 raw)');
  const dt = ev.find(e => e.type === 'detonate');
  ok(dt.budget === 200000 && d.find(e => e.source === 'detonation').actual === nonDirect(200000, 10000) && d.find(e => e.source === 'detonation').variance_bp == null && varDraws(b) === 1,
    'after one rolled tick the remaining BASE budget is exactly 200 (no snapshot of the roll); detonation releases it exactly, without a roll'); }
{ const { ev } = lab([st(0, 'B1', 'burn', 'A1', { potency: 100000 })], { seed: 22 });
  const vs = mults(22, 3);
  eq(dmgOn(ev, 'B1').map(e => [at(e), e.raw_milli, e.variance_bp, e.actual]), [100, 200, 300].map((t, i) => [t, 100000, vs[i], nonDirect(100000, vs[i])]), 'Burn: each tick its own roll on the fixed base 100 (e.g. 92 / 113 / 97 raw style variation)'); }
{ const { b, ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 10000, stacks: 3 }), st(10, 'B1', 'poison', 'A2', { potency: 10000, stacks: 2 })], { seed: 23, until: 150 });
  const vs = mults(23, 2), d = dmgOn(ev, 'B1');
  eq(d.map(e => [e.actor, e.raw_milli, e.variance_bp]), [['A1', 30000, vs[0]], ['A2', 20000, vs[1]]], 'Poison: one roll per OWNER packet per tick (A1 3 stacks = 30 raw, A2 2 stacks = 20 raw), not per stack');
  ok(varDraws(b) === 2, 'two draws for five stacks'); }
{ const { b, ev } = lab([st(0, 'B1', 'shock', 'A1', { potency: 8000 })], { seed: 24, until: 150 });
  const vs = mults(24, 3);
  eq(dmgOn(ev, 'B1').map(e => [e.pulse, e.variance_bp, e.actual]), [0, 1, 2].map(k => [k, vs[k], nonDirect(8000, vs[k])]), 'Shock: one roll per pulse'); ok(varDraws(b) === 3, 'three draws'); }
{ const run = r => lab([st(0, 'B1', 'bleed', 'A1', { potency: 40000 })], { seed: 25, override: { variance: { damage_bp: r } } }).ev.filter(e => e.type === 'damage');
  const v = run(1500), z = run(0), vs = mults(25, v.length);
  eq(v.map(e => e.raw_milli), z.map(e => e.raw_milli), 'Bleed: the pool and its halving (40, 20, 10, 5, 2, 1) are identical with and without variance');
  ok(v.every((e, i) => e.variance_bp === vs[i] && e.actual === nonDirect(e.raw_milli, vs[i])), 'Bleed: each share packet rolls on its unrolled pool amount'); }
{ // conversion uses the unrolled base budget; schedules hold base values
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])], { seed: 26 });
  const cv = ev.find(e => e.type === 'status_convert');
  ok(cv.budget === 150000 && cv.total === 90000 && JSON.stringify(cv.schedule) === '[30000,30000,30000]', 'Poison ticked with rolls at 110/210, yet conversion at 260 uses the exact base 75 × 2 = 150 → 90 = [30, 30, 30]');
  ok(dmgOn(ev, 'B1').filter(e => e.status === 'burn').every(e => e.raw_milli === 30000 && e.variance_bp != null), 'the converted ticks roll like ordinary ones (base 30 each)'); }
{ // extension and copy keep base values (no snapshot of a rolled tick)
  const { ev } = lab([st(50, 'B1', 'burn', 'A2', { potency: 100000 }), st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }]),
    opsAt(300, 'A3', 'B1', [{ op: 'extend', kind: 'burn', units: 200, to: 'target' }]), opsAt(310, 'A3', 'B1', [{ op: 'copy', kind: 'burn', from: 'target', to: 'all_enemies', count: 1 }])], { seed: 27 });
  const x = ev.find(e => e.type === 'status_extend');
  eq(x.schedule, [130000, 30000, 30000, 30000, 30000], '[130, 30, 30] + 200 → base [130, 30, 30, 30, 30] (D-062 unchanged by variance)');
  const cp = ev.find(e => e.type === 'status_apply' && e.target === 'B2' && e.status === 'burn');
  ok(cp && cp.finite === 120000 && JSON.stringify(cp.schedule) === '[30000,30000,30000,30000]', 'the copy carries base finite packets of 30 (copier-owned), not rolled amounts: on its fresh cadence (410…710, remaining to 750) 4 of the 5 fit → 120'); }

/* ---------- 4. healing: one roll per heal packet / Regen tick; overheal uses the rolled amount ---------- */
{ const { b, ev } = lab([opsAt(10, 'A1', null, [{ op: 'heal', coef_pm: 1000, to: 'self' }])], { until: 50, seed: 31, actors: { A1: { stats: { speed: 1, hp: 100000 } } } });
  const [v] = mults(31, 1, RH), o = ev.find(e => e.type === 'overheal');
  ok(o && o.excess === rhu(100000n * BigInt(v), 1000n * 10000n) && o.variance_bp === v && o.raw_milli === 100000 && varDraws(b) === 1, `heal 100 raw at full HP: rolled ${o && o.excess} (×${v / 100} %) is all overheal`); }
{ const { ev } = lab([{ at: 5, op: 'damage', actor: 'B1', owner: 'A1', raw_milli: 600000 }, st(10, 'B1', 'regen', 'B1', { potency: 30000 })], { seed: 32, until: 350 });
  const vs = mults(32, 3, RH), h = ev.filter(e => (e.type === 'heal' || e.type === 'overheal') && e.target === 'B1' && e.status === 'regen');
  const amounts = [...new Set(h.map(e => at(e)))].map(t => { const x = h.filter(e => at(e) === t); return (x.find(e => e.type === 'heal') || { actual: 0 }).actual + (x.find(e => e.type === 'overheal') || { excess: 0 }).excess; });
  eq(amounts, vs.map(v => rhu(30000n * BigInt(v), 1000n * 10000n)), 'Regeneration: each tick rolls once; heal + overheal = the rolled amount');
  ok(!dmgOn(ev, 'B1').some(e => e.variance_bp != null), 'the lab fixture damage packet (exact raw) never rolls'); }

/* ---------- 4b. D-068 (owner, 2026-12-10): healing a percentage of MISSING HP is exact — no roll, no draw ---------- */
{ // B1 600 HP takes 300 (fixture packet, exact) → 300 missing; heal 50 % of missing = 150 exactly
  const { b, ev } = lab([{ at: 5, op: 'damage', actor: 'B1', owner: 'A1', raw_milli: 450000 }, opsAt(10, 'B2', 'B1', [{ op: 'heal_missing', bp: 5000, to: 'target' }])], { until: 50, seed: 71, actors: { B1: { stats: { speed: 1, hp: 600 } } } });
  const d = dmgOn(ev, 'B1')[0], h = ev.find(e => e.type === 'heal' && e.target === 'B1');
  ok(d.actual === 300 && h && h.actual === 150 && h.variance_bp == null && varDraws(b) === 0, 'missing 300 HP × 50 % = 150 exactly; no variance multiplier, no draw (was ±15 % in build 39)'); }
{ // normal healing modifiers still apply: Decay 70 % → 150 × 0.7 = 105; a second call heals 50 % of what is still missing
  const { b, ev } = lab([{ at: 5, op: 'damage', actor: 'B1', owner: 'A1', raw_milli: 450000 }, st(6, 'B1', 'decay', 'A1'), opsAt(10, 'B2', 'B1', [{ op: 'heal_missing', bp: 5000, to: 'target' }, { op: 'heal_missing', bp: 5000, to: 'target' }])], { until: 50, seed: 72, actors: { B1: { stats: { speed: 1, hp: 600 } } } });
  const hs = ev.filter(e => e.type === 'heal' && e.target === 'B1').map(e => e.actual);
  eq(hs, [rhu(150000n * BigInt(P0.buffs.decay_heal_mult_bp), 1000n * 10000n), rhu(BigInt(Math.floor((300 - 105) * 5000 / 10000) * 1000) * BigInt(P0.buffs.decay_heal_mult_bp), 1000n * 10000n)], 'Decay 70 %: 150 → 105; then 50 % of the 195 still missing = 97 → 68 (modifiers and rounding as before, still exact)');
  ok(varDraws(b) === 0, 'still no draw'); }
{ // at full HP: 0 missing → nothing healed, no event, no draw; authored coefficient heals still roll
  const { b, ev } = lab([opsAt(10, 'B2', 'B1', [{ op: 'heal_missing', bp: 5000, to: 'target' }]), opsAt(20, 'A1', null, [{ op: 'heal', coef_pm: 1000, to: 'self' }])], { until: 50, seed: 73 });
  ok(!ev.some(e => (e.type === 'heal' || e.type === 'overheal') && e.target === 'B1') && varDraws(b) === 1 && ev.find(e => e.type === 'overheal' && e.target === 'A1').variance_bp === mults(73, 1, RH)[0],
    'full HP: heal_missing heals nothing and draws nothing; the authored heal right after uses the FIRST variance draw'); }

/* ---------- 5. excluded derived amounts: reflection, lifesteal, detonation, event-field amounts ---------- */
{ const { ev } = lab([st(5, 'B1', 'reflect', 'B1'), opsAt(10, 'A1', 'B1', [{ op: 'attack', hits: [{ basic: true }] }])], { until: 50, seed: 41 });
  const r = ev.find(e => e.type === 'damage' && e.source === 'reflected'), d = dmgOn(ev, 'B1')[0];
  ok(r && r.variance_bp == null && r.raw_milli === Math.floor(d.actual * P0.buffs.reflect_bp / 10), `reflection is ${P0.buffs.reflect_bp / 100} % of the resolved (rolled) ${d.actual}: exact, no second roll`); }
{ const { ev } = lab([st(5, 'B1', 'hunt', 'A1'), opsAt(10, 'A1', 'B1', [{ op: 'attack', hits: [{ basic: true }] }])], { until: 50, seed: 42, actors: { A1: { stats: { speed: 1, hp: 100000 }, passives: ['lab.p.predatory'] } } });
  const ls = ev.find(e => (e.type === 'heal' || e.type === 'overheal') && e.actor === 'A1' && e.source === 'reaction');
  ok(ls && ls.variance_bp == null, 'lifesteal (heal derived from resolved damage) does not roll'); }

/* ---------- 6. zero variance draws nothing; inspection, forecast and replay never draw ---------- */
{ const { b, ev } = lab([st(0, 'B1', 'burn', 'A1', { potency: 100000 }), opsAt(10, 'A1', 'B1', [{ op: 'attack', hits: [{ basic: true }] }])], { seed: 51, override: { variance: { damage_bp: 0, heal_bp: 0 } } });
  ok(varDraws(b) === 0 && dmgOn(ev, 'B1').every(e => e.variance_bp === 10000 || e.variance_bp == null) && dmgOn(ev, 'B1').filter(e => e.status === 'burn').every(e => e.actual === nonDirect(100000, 10000)), 'variance 0: multiplier 10000, NO draw, pre-variance arithmetic'); }
{ const sc = { id: 'insp', teams: { A: [{}, {}], B: [{}, {}] } };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0), seed: 61 });
  let s = b.advance(); s.status === 'decision' && b.decide({ action: 'basic', targets: s.request.options[0].targets[0] }); b.advance();
  const before = JSON.stringify(b._ctx.rng.state()); for (let i = 0; i < 5; i++) { b.view(); b.timeline(12); }
  ok(JSON.stringify(b._ctx.rng.state()) === before, 'views, forecasts and inspection never consume a draw'); }
{ const P = E.profile.resolve(P0); let ended = 0, replays = 0, n = 0; const outcomes = {};
  const presets = ['basics', 'speed', 'dot', 'defense', 'prism', 'boss', 'swarm'];
  global.window = global.window || {}; global.window.PVE = E; const M = require('../src/combat-lab/model.js');
  for (const p of presets) for (let seed = 1; seed <= 6; seed++) { const s = M.createSession({ preset: p, seed, autoA: true, aiA: seed % 2 ? 'random' : 'damage-first', aiB: 'random' }); M.runAuto(s); n++;
    if (s.st.status === 'ended') ended++; const o = s.battle.summary().outcome; outcomes[o.type + (o.winner || '')] = (outcomes[o.type + (o.winner || '')] || 0) + 1;
    if (E.sim.replay(s.battle.record(), M.profile()).ok) replays++; } // the sessions run the REAL P0 (Option C cadence); replay them with it (this suite's P0 is pinned, 2026-12-10)
  ok(ended === n && replays === n, `termination + replay with ±15 %: ${n} battles over 7 presets end and replay exactly (${JSON.stringify(outcomes)})`); }

console.log(errors.length ? `\n${errors.length} PvE variance check(s) FAILED` : '\nall PvE variance checks passed');
process.exit(errors.length ? 1 : 0);
