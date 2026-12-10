// PvE engine Phase 4B — Chain Capacity and reactions (src/pve/chain.js; spec §1, §4.4, §5.1; D-003/D-004/D-011/D-018/
// D-019/D-031). Expected budget sequences are traced BY HAND in the comments. Synthetic lab passives only (not the registry).
// Usage: node tests/pve-chain.js
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/pve/profiles/p0.json'), 'utf8'));
P0.variance = { damage_bp: 0, heal_bp: 0 }; // D-064: these are hand-computed ARITHMETIC fixtures — explicit zero variance (no draws); the default ±15 % has its own tests (tests/pve-variance.js)
// Option C (owner, 2026-12-10): P0 now ticks every 50 units with doubled tick counts and Bleed halving after every 2nd
// activation. The hand-computed numbers in THIS suite were derived at the Build 42 cadence, so it pins that cadence
// explicitly as an arithmetic fixture (the engine reads all of it from the profile); the P0 half-cycle cadence has its
// own hand-computed suite, tests/pve-cadence.js.
Object.assign(P0.statuses, { tick_interval: 100, convert_ticks: 3 }); P0.statuses.burn.ticks = 3; P0.statuses.poison.ticks = 4; P0.statuses.shock.ticks = 3; P0.statuses.regen.ticks = 3; P0.statuses.bleed.halve_every = 1;
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const SLOW = { speed: 1, hp: 100000 };
function lab(teams, labEvents, o = {}) {
  const mk = list => list.map(x => Object.assign({ stats: Object.assign({}, SLOW) }, x));
  const sc = Object.assign({ id: 'chain', teams: { A: mk(teams.A), B: mk(teams.B) }, labEvents }, o.scenario || {});
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, Object.assign({ hit: { crit_chance_bp: 0 }, technical: { max_time_units: o.until || 400 } }, o.override || {})), seed: o.seed || 1, log: o.log || 'full' });
  let st = b.advance(); while (st.status === 'decision' && !o.manual) { b.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: st.request.options[0].targets[0] }); st = b.advance(); }
  return { b, ev: b.events(), st };
}
const basicAt = (at, actor, target) => ({ at, op: 'ops', actor, target, ops: [{ op: 'attack', hits: [{ basic: true }] }] });
const rx = ev => ev.filter(e => e.type === 'reaction').map(e => [e.actor[0], e.remaining]);
const P = (...ids) => ({ passives: ids });

/* ---------- independent budgets (spec §8 fixture: player 8, enemy 5) ---------- */
{ // A1 hits B1; both have a ping reaction: B4 A7 B3 A6 B2 A5 B1 A4 B0 A3, then B is exhausted (A still resolved its 5th ping)
  const { ev } = lab({ A: [P('lab.p.ping')], B: [P('lab.p.ping')] }, [basicAt(10, 'A1', 'B1')], { scenario: { chainBase: { A: 8, B: 5 } } });
  eq(rx(ev), [['B', 4], ['A', 7], ['B', 3], ['A', 6], ['B', 2], ['A', 5], ['B', 1], ['A', 4], ['B', 0], ['A', 3]], 'independent budgets 8 / 5: each side pays its own reactions; A keeps resolving after B reaches 0');
  const sk = ev.filter(e => e.type === 'reaction_skip'); ok(sk.length === 1 && sk[0].actor === 'B1' && sk[0].reason === 'capacity', 'B\'s next reaction is skipped and logged (capacity), which ends the chain');
  const rc = ev.find(e => e.type === 'root_close' && e.kind === 'timer'); ok(rc.spentA === 5 && rc.spentB === 5 && rc.leftA === 3 && rc.leftB === 0, 'root close: spent 5 / 5, left 3 / 0'); }

/* ---------- Second Wind (D-018, D-031) ---------- */
{ // B base 8 + reserve 3 = at most 11 paid; A has 32 so B is the limiting side
  const { ev } = lab({ A: [P('lab.p.ping')], B: [P('lab.p.ping', 'lab.p.second_wind')] }, [basicAt(10, 'A1', 'B1')], { scenario: { chainBase: { A: 32, B: 8 } } });
  const rel = ev.filter(e => e.type === 'reserve_release'), bPaid = ev.filter(e => e.type === 'reaction' && e.actor === 'B1').length;
  ok(bPaid === 11 && rel.length === 1 && rel[0].amount === 3, 'base 8 + one reserve of 3 → exactly 11 paid B reactions; the reserve is released once, when 0 cannot pay the next cost');
  ok(ev.filter(e => e.type === 'reaction' && e.actor === 'B1').slice(7, 9).map(e => e.remaining).join() === '0,2', 'remaining 0 → release 3 → pay 1 → 2 (release is bookkeeping, not a paid reaction)'); }
{ // reserve owner B2 (1 HP) dies in the same packet before the reserve is needed → nothing is released
  const { ev } = lab({ A: [{}], B: [P('lab.p.ping'), Object.assign(P('lab.p.second_wind'), { hp: 1 })] }, [{ at: 10, op: 'ops', actor: 'A1', ops: [{ op: 'damage', magnitude: 'minor', type: 'physical', to: 'all_enemies' }] }], { scenario: { chainBase: { B: 5 } } });
  ok(ev.some(e => e.type === 'defeat' && e.actor === 'B2') && !ev.some(e => e.type === 'reserve_release') && ev.filter(e => e.type === 'reaction' && e.actor === 'B1').length === 1,
    'a snapshotted reserve whose owner is no longer alive is not released (B1 pings once against A1 without a reaction; no release)'); }
{ // D-018 fixture: remaining 1, cost 2, reserve 3 → release → pay 2 → 2 left
  const { ev } = lab({ A: [{}], B: [P('lab.p.volley'), P('lab.p.second_wind')] }, [basicAt(10, 'A1', 'B1')], { scenario: { chainBase: { B: 1 } } });
  const rel = ev.find(e => e.type === 'reserve_release'), r = ev.find(e => e.type === 'reaction' && e.def === 'lab.p.volley');
  ok(rel && rel.actor === 'B2' && rel.amount === 3 && rel.remaining === 4 && r.cost === 2 && r.remaining === 2, 'D-018: 1 left, cost 2 → release 3 (owner B2) → pay 2 → 2 left'); }
{ // D-031: ceiling 1, B base 0 → reserve trimmed to 1; volley (cost 2, priority 1) still unaffordable → skipped,
  // the released 1 is kept and pays the ping (cost 1) that follows in the same root
  const { ev } = lab({ A: [{}], B: [P('lab.p.volley', 'lab.p.ping'), P('lab.p.second_wind')] }, [basicAt(10, 'A1', 'B1')], { override: { chain: { ceiling: 1, base: 0 } } });
  eq(ev.filter(e => ['reserve_release', 'reaction_skip', 'reaction'].includes(e.type)).map(e => [e.type, e.def || null, e.reason || null, e.remaining]),
    [['reserve_release', null, null, 1], ['reaction_skip', 'lab.p.volley', 'capacity', 1], ['reaction', 'lab.p.ping', null, 0]], 'D-031: released capacity is retained after an unaffordable reaction and pays a later eligible one');
  ok(ev.filter(e => e.type === 'reserve_release').length === 1, 'no repeated release within the root'); }
{ // a limited discount is not consumed by a skipped reaction: ceiling 0 → volley (2 − Predictive = 1) is still unaffordable
  const { b, ev } = lab({ A: [{}], B: [P('lab.p.volley')] }, [{ at: 5, op: 'status', actor: 'B1', kind: 'predictive', owner: 'B2' }, basicAt(10, 'A1', 'B1')], { override: { chain: { ceiling: 0, base: 0 } }, until: 50 });
  ok(ev.some(e => e.type === 'reaction_skip' && e.reason === 'capacity') && b.view().actors.find(a => a.id === 'B1').effects.some(e => e.kind === 'predictive'), 'D-031: no discount is consumed for a skipped reaction (Predictive Routing stays)'); }

/* ---------- discounts (D-019) ---------- */
{ const { ev } = lab({ A: [{}], B: [P('lab.p.volley', 'lab.p.neural')] }, [basicAt(10, 'A1', 'B1')]);
  const r = ev.find(e => e.type === 'reaction'); ok(r.base === 2 && r.cost === 1 && r.discounts.join() === 'neural', 'Neural Efficiency: base 2 → 1'); }
{ const { ev, b } = lab({ A: [{}], B: [P('lab.p.volley', 'lab.p.neural')] }, [{ at: 5, op: 'status', actor: 'B1', kind: 'predictive', owner: 'B2' }, basicAt(10, 'A1', 'B1')], { until: 50 });
  ok(ev.find(e => e.type === 'reaction').cost === 1 && b.view().actors.find(a => a.id === 'B1').effects.some(e => e.kind === 'predictive'), 'with Neural Efficiency the cost is already 1: Predictive Routing does not lower it and is NOT consumed'); }
{ const { ev } = lab({ A: [{}], B: [P('lab.p.volley')] }, [{ at: 5, op: 'status', actor: 'B1', kind: 'predictive', owner: 'B2' }, basicAt(10, 'A1', 'B1')], { until: 50 });
  ok(ev.find(e => e.type === 'reaction').cost === 1 && ev.some(e => e.type === 'status_remove' && e.status === 'predictive' && e.reason === 'consume'), 'Predictive Routing: 2 → 1 and consumed by the successful payment'); }
{ const { ev } = lab({ A: [{}], B: [P('lab.p.volley', 'lab.p.optimized')] }, [{ at: 10, op: 'ops', actor: 'A1', target: 'B1', ops: [{ op: 'attack', hits: [{ basic: true }, { basic: true }] }] }]);
  eq(ev.filter(e => e.type === 'reaction').map(e => [e.cost, e.discounts.join()]), [[1, 'optimized'], [2, '']], 'Optimized: one −1 per root (first volley 1, second volley 2)'); }
{ const { ev } = lab({ A: [P('lab.p.ping')], B: [P('lab.p.ping', 'lab.p.neural')] }, [basicAt(10, 'A1', 'B1')], { scenario: { chainBase: { A: 1, B: 1 } } });
  ok(ev.filter(e => e.type === 'reaction').every(e => e.cost >= 1), 'costs never fall below 1 (a cost-1 reaction stays 1 with Neural Efficiency)'); }

/* ---------- ceilings 16 / 32 / 64 (spec §4.4) ---------- */
for (const X of [16, 32, 64]) {
  const { ev } = lab({ A: [P('lab.p.ping')], B: [P('lab.p.ping')] }, [basicAt(10, 'A1', 'B1')], { override: { chain: { ceiling: X } }, scenario: { chainBase: { A: 99, B: 99 } } });
  const a = ev.filter(e => e.type === 'reaction' && e.actor === 'A1').length, bb = ev.filter(e => e.type === 'reaction' && e.actor === 'B1').length;
  ok(a === X && bb === X, `ceiling ${X}: both sides spend exactly ${X} (base clamped to the ceiling), then the chain stops`); }
for (const [X, want] of [[16, 16], [32, 28], [64, 28]]) { // base 8 + bonus 8 = 16; four Second-Wind owners add 12 within the ceiling
  const team = s => [P('lab.p.ping', 'lab.p.second_wind'), P('lab.p.second_wind'), P('lab.p.second_wind'), P('lab.p.second_wind')];
  const { ev } = lab({ A: team('A'), B: team('B') }, [basicAt(10, 'A1', 'B1')], { override: { chain: { ceiling: X } }, scenario: { chainBonus: { A: 8, B: 8 } } });
  const bb = ev.filter(e => e.type === 'reaction' && e.actor === 'B1').length;
  ok(bb === want && ev.filter(e => e.type === 'root_close').every(e => e.spentA <= X && e.spentB <= X), `ceiling ${X}: base 16 + reserves (4 × 3, trimmed to the ceiling) → ${want} paid; cumulative spend never exceeds ${X}`); }
{ // asymmetric extreme: 3 vs 15 swarm, everybody pings; one AoE packet → bounded by both budgets
  const { ev } = lab({ A: [P('lab.p.ping'), P('lab.p.ping'), P('lab.p.ping')], B: Array.from({ length: 15 }, () => P('lab.p.ping')) }, [{ at: 10, op: 'ops', actor: 'A1', ops: [{ op: 'damage', magnitude: 'minor', type: 'physical', to: 'all_enemies' }] }]);
  const rc = ev.find(e => e.type === 'root_close' && e.kind === 'timer');
  ok(rc.spentA <= 32 && rc.spentB <= 32 && rc.spentB === 8 && ev.filter(e => e.type === 'reaction_skip').length > 0, `3 vs 15 ping storm: B pays its 8, A pays ${rc.spentA}; the rest is skipped and logged`); }

/* ---------- Prism loop (spec §7 fixture) ---------- */
{ // A1: lifesteal on marked targets + Gleam; A2: Safety Net. Trace (A budget 8):
  // hit 53 → pred: 10.6 → 11 overheal → net 6 → gleam 23 → pred 4.6 → 5 overheal → net 3 → gleam 23 → pred 5 → net 3 → gleam SKIP
  const { ev, b } = lab({ A: [{ stats: { speed: 1, hp: 600 }, passives: ['lab.p.predatory', 'lab.p.gleam'] }, P('lab.p.safety_net')], B: [{}] }, [{ at: 5, op: 'status', actor: 'B1', kind: 'hunt', owner: 'A1' }, basicAt(10, 'A1', 'B1')]);
  eq(ev.filter(e => e.type === 'reaction').map(e => e.def.replace('lab.p.', '')), ['predatory', 'safety_net', 'gleam', 'predatory', 'safety_net', 'gleam', 'predatory', 'safety_net'], 'Prism loop: every eligible activation pays (8 for team A)');
  eq(ev.filter(e => e.type === 'overheal').map(e => e.excess), [11, 5, 5], 'lifesteal at full HP: 20 % of 53 = 10.6 → 11, then 20 % of 23 = 4.6 → 5 (all excess)');
  eq(ev.filter(e => e.type === 'shield_gain').map(e => e.actual), [6, 3, 3], 'Safety Net 60 % of the excess (floor): 6, 3, 3');
  eq(ev.filter(e => e.type === 'damage' && e.target === 'B1').map(e => e.actual), [53, 23, 23], 'Gleam 0.35A Radiant at the marked enemy: 35 raw → 23');
  ok(ev.some(e => e.type === 'reaction_skip' && e.def === 'lab.p.gleam' && e.reason === 'capacity') && ev.filter(e => e.type === 'shield_gain').reduce((x, e) => x + e.actual, 0) === 12, 'the loop stops when team A\'s budget is spent (12 shield gained)'); }
{ // same loop with shield cap 10 (max HP 10) and budget 32: it stops LOGICALLY when the shield is full (no-op skip, not charged)
  const { ev } = lab({ A: [{ stats: { speed: 1, hp: 10 }, passives: ['lab.p.predatory', 'lab.p.gleam'] }, P('lab.p.safety_net')], B: [{}] }, [{ at: 5, op: 'status', actor: 'B1', kind: 'hunt', owner: 'A1' }, basicAt(10, 'A1', 'B1')], { scenario: { chainBase: { A: 32 } } });
  eq(ev.filter(e => e.type === 'shield_gain').map(e => e.actual), [6, 3, 1], 'shield cap 10: 6, 3, then 1 of 3 (2 overflow)');
  const last = ev.filter(e => ['reaction', 'reaction_skip'].includes(e.type)).pop(), rc = ev.find(e => e.type === 'root_close' && e.kind === 'timer' && e.t === 10000);
  ok(last.type === 'reaction_skip' && last.reason === 'no_effect' && last.def === 'lab.p.safety_net' && rc.spentA === 10 && rc.leftA === 22, 'at the cap Safety Net is a no-op: skipped without paying (10 paid, 22 left) — logical termination (D-011)'); }
{ // with enemy reflection on B1: the single direct hit is reflected once on B's own budget; A's loop runs separately
  // queue after the hit: [predatory (A1), reflect (B1)] (owner order) → pred overheal 11 → reflect 9 to A1 → net 6 → gleam 23 →
  // pred heals 5 of the 9 missing (no excess) → no Safety Net → chain ends
  const { ev, b } = lab({ A: [{ stats: { speed: 1, hp: 600 }, passives: ['lab.p.predatory', 'lab.p.gleam'] }, P('lab.p.safety_net')], B: [{}] },
    [{ at: 5, op: 'status', actor: 'B1', kind: 'hunt', owner: 'A1' }, { at: 5, op: 'status', actor: 'B1', kind: 'reflect', owner: 'B1' }, basicAt(10, 'A1', 'B1')]);
  eq(ev.filter(e => e.type === 'reaction').map(e => e.def.replace('lab.p.', '')), ['predatory', 'sys.reflect', 'safety_net', 'gleam', 'predatory'], 'reflection interleaves in FIFO order and is paid by team B');
  const rc = ev.find(e => e.type === 'root_close' && e.kind === 'timer' && e.t === 10000);
  ok(rc.spentA === 4 && rc.spentB === 1 && b.view().actors[0].hp === 600 - 9 + 5, 'budgets separate: A spent 4, B spent 1; A1 ends at 596 HP (−9 reflected, +5 healed)'); }

/* ---------- called attack and extra turns (D-004, D-036) ---------- */
{ const sc = { teams: { A: [{ actions: ['lab.pack'], energy: 10 }, {}], B: [{ stats: SLOW }] } };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, { hit: { crit_chance_bp: 0 } }), seed: 1 });
  let s = b.advance(); b.decide({ action: 'lab.pack', targets: ['B1'] });
  const ev = b.events(), call = ev.find(e => e.type === 'called_attack'), atk = ev.filter(e => e.type === 'attack_initiated');
  ok(call && call.cost === 2 && call.ally === 'A2' && atk.length === 2 && atk[1].actor === 'A2' && atk[1].called, 'pack: the ally\'s called basic attack costs 2 capacity and is a separate (called) attack attempt');
  ok(ev.filter(e => e.type === 'damage' && e.target === 'B1').map(e => e.actual).join() === '93,53' && !ev.some(e => e.type === 'energy_gain' && e.actor === 'A2' && e.why === 'basic_attack'), 'damage 93 (1.4A) + 53 (called basic); the called basic grants NO Energy (D-036)'); }
{ const sc = { teams: { A: [{ passives: ['lab.p.encore'] }], B: [{ stats: { speed: 1, hp: 50 } }, { stats: { speed: 1, hp: 50 } }] } };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, { hit: { crit_chance_bp: 0 } }), seed: 1 });
  let s = b.advance(); b.decide({ action: 'basic', targets: ['B1'] }); s = b.advance();
  const c = b._ctx, root = c.S.root, budget = JSON.stringify(root.budget), rngState = JSON.stringify(c.rng.state()), tie = JSON.stringify(c.S.tie), fp = b.fingerprint();
  ok(s.status === 'decision' && s.request.extra && s.request.slot === 'main' && root && root.kind === 'main', 'defeating B1 grants an extra turn: a main-only decision INSIDE the open action root');
  s = b.advance();
  ok(s.request.extra && b.fingerprint() === fp && JSON.stringify(c.S.root.budget) === budget && JSON.stringify(c.rng.state()) === rngState && JSON.stringify(c.S.tie) === tie, 'while paused nothing changes: budgets, queue, RNG and tie priority are untouched');
  ok(!b.decide({ action: 'basic', targets: ['B1'] }).ok && b.decide({ action: 'basic', targets: ['B2'] }).ok, 'the extra-turn decision is validated like any other (a defeated target is refused)');
  s = b.advance(); const ev = b.events();
  const extra = ev.filter(e => e.type === 'action_used' && e.extra);
  ok(extra.length === 1 && extra[0].root === root.id && ev.filter(e => e.type === 'reaction' && e.def === 'lab.p.encore').length === 1 && ev.some(e => e.type === 'reaction_skip' && e.def === 'lab.p.encore' && e.reason === 'no_effect'),
    'the extra action resolves in the same root; the second encore has no living enemy left → skipped (no effect)');
  ok(s.status === 'ended' && s.outcome.winner === 'A' && ev.filter(e => e.type === 'energy_gain' && e.why === 'basic_attack').length === 2, 'the manually chosen basic in the extra turn also grants Energy; battle won'); }

/* ---------- owners defeated before execution; ordering ---------- */
{ const { ev } = lab({ A: [{}], B: [{ stats: { speed: 1, hp: 150 }, passives: ['lab.p.martyr', 'lab.p.counter'] }] }, [basicAt(10, 'A1', 'B1')]);
  eq(ev.filter(e => ['reaction', 'reaction_skip'].includes(e.type)).map(e => [e.type, e.def, e.reason || null]), [['reaction', 'lab.p.martyr', null], ['reaction_skip', 'lab.p.counter', 'owner_defeated']],
    'priority before definition id (martyr 2 > counter 0); the martyr\'s recoil defeats its owner, whose queued counter is skipped without payment'); }
{ const { ev } = lab({ A: [{ stats: { speed: 1, hp: 600 } }, P('lab.p.safety_net'), P('lab.p.safety_net')], B: [{}] }, [{ at: 10, op: 'ops', actor: 'A1', target: 'A1', ops: [{ op: 'heal', magnitude: 'ordinary', to: 'target' }] }]);
  eq(ev.filter(e => e.type === 'reaction').map(e => e.actor), ['A2', 'A3'], 'two owners reacting to the same event run in stable owner order'); }
{ const { ev } = lab({ A: [{ stats: { speed: 1, hp: 600 } }, P('lab.p.safety_net')], B: [{}] }, [{ at: 5, op: 'shield', actor: 'A1', points: 600 }, { at: 10, op: 'ops', actor: 'A1', target: 'A1', ops: [{ op: 'heal', magnitude: 'ordinary', to: 'target' }] }]);
  const rc = ev.find(e => e.type === 'root_close' && e.kind === 'timer' && e.t === 10000);
  ok(ev.some(e => e.type === 'reaction_skip' && e.reason === 'no_effect') && rc.spentA === 0, 'Safety Net at a full shield is a no-op: skipped, nothing paid (D-011)'); }

/* ---------- determinism, logging levels, replay with reactions ---------- */
{ const sc = { id: 'rx-3v3', teams: { A: [{ actions: ['lab.ember', 'lab.venom', 'lab.ward', 'lab.pack'], passives: ['lab.p.ping', 'lab.p.burn_splash'] }, { actions: ['lab.mend', 'lab.prism'], passives: ['lab.p.safety_net', 'lab.p.second_wind'] }, { actions: ['lab.rend', 'lab.zap', 'lab.hunt'], passives: ['lab.p.predatory', 'lab.p.gleam'] }],
    B: [{ actions: ['lab.ember', 'lab.freeze', 'lab.taunt'], passives: ['lab.p.counter'] }, { actions: ['lab.brace', 'lab.barrier', 'lab.bodyguard'], passives: ['lab.p.storage'] }, { actions: ['lab.reckless', 'lab.hex', 'lab.detonate'], passives: ['lab.p.volley', 'lab.p.neural'] }] } };
  const run = (seed, log) => E.sim.run({ scenario: sc, profile: E.profile.resolve(P0), seed, log, policies: { A: 'random', B: 'random' } });
  let bad = 0, n = 0, outcomes = {};
  for (let s = 1; s <= 20; s++) { const f = run(s, 'full'), k = run(s, 'counters'), r = E.sim.replay(f.record, E.profile.resolve(P0)); n++; outcomes[f.summary.outcome.type] = (outcomes[f.summary.outcome.type] || 0) + 1;
    if (f.error || f.summary.fingerprint !== k.summary.fingerprint || !r.ok) bad++; }
  ok(bad === 0, `20 random 3v3 battles with statuses and reactions: identical fingerprints at full/counters log level and exact replay (outcomes ${JSON.stringify(outcomes)})`); }

/* ---------- emergency guard vs legitimate exhaustion; cross-root feedback ---------- */
{ const g = lab({ A: [P('lab.p.ping')], B: [P('lab.p.ping')] }, [basicAt(10, 'A1', 'B1')], { override: { chain: { ceiling: 64 }, technical: { max_events_per_root: 50 } }, scenario: { chainBase: { A: 64, B: 64 } } });
  const n = lab({ A: [P('lab.p.ping')], B: [P('lab.p.ping')] }, [basicAt(10, 'A1', 'B1')], { override: { chain: { ceiling: 64 } }, scenario: { chainBase: { A: 64, B: 64 } } });
  ok(g.st.outcome.type === 'unresolved' && g.st.outcome.reason === 'max_events_per_root' && g.st.outcome.diagnostic.budget, 'technical guard (50 events per root) → UNRESOLVED with a diagnostic incl. the budgets');
  ok(n.st.outcome.reason === 'max_time_units' && n.ev.some(e => e.type === 'reaction_skip' && e.reason === 'capacity'), 'with normal guards the same chain ends by capacity exhaustion (a normal, logged chain end)'); }
{ const { ev } = lab({ A: [P('lab.p.burn_splash')], B: [{}, {}] }, [{ at: 5, op: 'status', actor: 'B1', kind: 'burn', owner: 'A1', params: { coefPm: 250 } }], { until: 400 });
  const tickRoots = ev.filter(e => e.type === 'root_close' && e.kind === 'tick');
  ok(tickRoots.length === 3 && tickRoots.every(e => e.spentA === 1) && ev.filter(e => e.type === 'damage' && e.target === 'B2').length === 3, 'cross-root feedback: each Burn tick is its own root with a fresh budget; the splash reaction pays 1 per tick, 3 times, then the Burn ends'); }

console.log(errors.length ? `\n${errors.length} PvE chain check(s) FAILED` : '\nall PvE chain checks passed');
process.exit(errors.length ? 1 : 0);
