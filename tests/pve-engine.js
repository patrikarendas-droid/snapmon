// PvE Combat Laboratory engine, Phase 4A foundation (src/pve/). Expected values are computed INDEPENDENTLY in this file
// (plain integer/rational arithmetic from the spec and profile), not taken from the engine.
//   core: canonical JSON, counter RNG + stream independence, heap, exact ceil division
//   profile: integer validation, explicit overrides, hash
//   damage (D-034): basic, crit, penetration, incoming/outgoing modifiers, half-up rounding, minimum damage
//   time (D-002): long-run Speed 150/100/80 turn counts, fractional ready times, retained overshoot, rate changes,
//                 min-rate clamp, Freeze/pause (incl. same-timestamp timer), Stun, Advance/Delay, no banked turns
//   order: recovery before turns at the same timestamp, stable actor order, root lineage
//   energy/costs/cooldowns/bonus, legal targeting + invalid decisions change nothing, attack ≠ hit ≠ damage (D-032)
//   whole-battle outcomes computed by hand, determinism, log-level invariance, replay, asymmetric rosters,
//   stalemate and guards; isolation from the game and release packaging
// Usage: node tests/pve-engine.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'));
P0.variance = { damage_bp: 0, heal_bp: 0 }; // D-064: these are hand-computed ARITHMETIC fixtures — explicit zero variance (no draws); the default ±15 % has its own tests (tests/pve-variance.js)
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const prof = o => E.profile.resolve(P0, o || null);
const NOCRIT = { hit: { crit_chance_bp: 0 } };
const BIG = { mult_bp: { hp: 10000000 } }; // effectively unkillable for timing fixtures
const battle = (scenario, o = {}) => E.battle.createBattle({ scenario, profile: prof(o.override), seed: o.seed || 1, log: o.log || 'full' });
const runAll = (b, choose) => { let st = b.advance(); while (st.status === 'decision') { const r = b.decide(choose(st.request, b)); if (!r.ok) throw new Error(r.error); st = b.advance(); } return st; };
const basicFirst = req => req.used && req.used.main ? { end: true } : { action: 'basic', targets: req.options.find(o => o.action === 'basic').targets[0] }; // D-046: Main first, then End Turn if a Quick Action is still open
const turnsOf = (b, id) => b.events().filter(e => e.type === 'turn_start' && e.actor === id);
// D-053 contract, computed independently: the k-th CONTESTED timestamp (k = 0, 1, …) uses the k-th "tiebreak" draw
const tieDraws = (seed, n) => { const r = new E.core.Rng(seed); return Array.from({ length: n }, () => r.below('tiebreak', 2) === 0 ? 'A' : 'B'); };
const tieFirst = seed => tieDraws(seed, 1)[0];

/* ---------- core ---------- */
eq(E.core.canonical({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}', 'canonical JSON sorts keys recursively');
{ const r1 = new E.core.Rng(42), r2 = new E.core.Rng(42), r3 = new E.core.Rng(43);
  const s1 = Array.from({ length: 5 }, () => r1.u32('combat'));
  for (let i = 0; i < 7; i++) r2.u32('ai:A'); // another stream in between
  eq(Array.from({ length: 5 }, () => r2.u32('combat')), s1, 'RNG streams are independent: draws on "ai:A" do not shift "combat"');
  ok(Array.from({ length: 5 }, () => r3.u32('combat')).join() !== s1.join(), 'a different seed gives a different sequence');
  const r4 = new E.core.Rng(7); let hits = 0; for (let i = 0; i < 20000; i++) hits += r4.chanceBp('x', 1000) ? 1 : 0;
  ok(hits > 1800 && hits < 2200, `chanceBp(10 %) ≈ 10 % over 20,000 draws (${hits})`);
  const r5 = new E.core.Rng(7); r5.chanceBp('x', 10000); r5.chanceBp('x', 0); ok(r5.draws === 0, 'certain and impossible chances draw no random number');
  const r6 = new E.core.Rng(9); const seen = new Set(); for (let i = 0; i < 5000; i++) { const v = r6.below('y', 7); if (v < 0 || v > 6) seen.add('bad'); seen.add(v); } eq([...seen].sort(), [0, 1, 2, 3, 4, 5, 6], 'below(7) covers exactly 0..6'); }
{ const h = new E.core.Heap((a, b) => a.t - b.t || a.o - b.o); [[5, 1], [1, 2], [5, 0], [3, 9], [1, 1]].forEach(([t, o]) => h.push({ t, o }));
  eq(Array.from({ length: 5 }, () => { const x = h.pop(); return [x.t, x.o]; }), [[1, 1], [1, 2], [3, 9], [5, 0], [5, 1]], 'heap pops by time, then tie key'); }
{ let bad = 0; const r = new E.core.Rng(3); for (let i = 0; i < 20000; i++) { const a = r.u32('a') * 20000 + r.u32('b') % 20000, b = 1 + r.u32('c') % 2000000;
    const exact = Number((BigInt(a) + BigInt(b) - 1n) / BigInt(b)); if (E.core.ceilDiv(a, b) !== exact) bad++; } ok(bad === 0, 'ceilDiv is exact (20,000 random cases vs BigInt)'); }

/* ---------- profile ---------- */
{ const p = prof(); ok(Object.isFrozen(p.profile) && Object.isFrozen(p.profile.stats), 'resolved profile is frozen');
  ok(prof(NOCRIT).record.hash !== p.record.hash && prof(NOCRIT).record.overrides !== null, 'an override changes the profile hash and is recorded');
  let threw = 0; try { prof({ nonsense: 1 }); } catch (e) { threw++; } try { prof({ stats: { hp: 600.5 } }); } catch (e) { threw++; } try { prof({ energy: { start: 11 } }); } catch (e) { threw++; }
  ok(threw === 3, 'unknown keys, non-integers and inconsistent energy are rejected'); }

/* ---------- damage formula (D-034), expected values by hand ---------- */
{ const d = q => E.damage.directDamage(Object.assign({ stat: 100, defense: 100, defenseConstant: 200, critMultBp: 10000, minPositive: 1 }, q)).amount;
  // basic: 0.8 × 100 × 200/300 = 53.33 → 53
  ok(d({ coefPm: 800 }) === 53, 'basic attack 0.8A vs D100 = 53 (53.33 rounded half up)');
  ok(d({ coefPm: 800, critMultBp: 15000 }) === 80, 'critical basic ×1.5 = 80');
  // heavy 2.0A with 20 % penetration: D_eff = 80 → 200 × 200/280 = 142.86 → 143
  ok(d({ coefPm: 2000, penetrationBp: [2000] }) === 143, 'heavy 2.0A with 20 % penetration = 143');
  ok(d({ coefPm: 2000, penetrationBp: [6000, 6000] }) === 200, 'penetration adds and caps at 100 % (defense ignored) = 200');
  // Vulnerability ×1.2 and Guard ×0.75 multiply: 53.333 × 1.2 × 0.75 = 48
  ok(d({ coefPm: 800, incomingBp: [12000, 7500] }) === 48, 'incoming multipliers multiply (×1.2 × ×0.75) = 48');
  ok(d({ coefPm: 800, outgoingBp: [1000, 1000] }) === 64, 'outgoing bonuses add (+10 % +10 % = +20 %) = 64');
  // exact half: 0.6 × 100 × 200/320 = 37.5 → 38 (D = 120)
  ok(d({ coefPm: 600, defense: 120 }) === 38, 'an exact .5 rounds up (37.5 → 38)');
  ok(d({ coefPm: 600, defense: 120, incomingBp: [9999] }) === 37, 'just below .5 rounds down (37.496 → 37)');
  ok(d({ coefPm: 250, stat: 1 }) === 1, 'positive damage has the profile minimum of 1 (0.17 → 1)');
  ok(d({ coefPm: 800, defense: 0 }) === 80, 'zero Defense: full raw damage 80');
  eq([E.damage.hitChanceBp(10000, 0, 500, 10000), E.damage.hitChanceBp(10000, 20000, 500, 10000), E.damage.hitChanceBp(12000, 0, 500, 10000)], [10000, 500, 10000], 'hit chance clamps to [5 %, 100 %]'); }

/* ---------- time: long-run Speed ratios, fractional timing, overshoot ---------- */
{ // Speed 150/100/80 + a Speed 100 target, run until t = 30,000 (guard). k-th turn at ceil(k·1e11 / (speed·1e4)) subticks,
  // so the count by T subticks is floor(T · speed · 1e4 / 1e11); for T = 3e7: floor(3 · speed).
  const T = 30000;
  const sc = { id: 'ratio', teams: { A: [Object.assign({ mult_bp: { speed: 15000, hp: 10000000 } }), Object.assign({}, BIG), { mult_bp: { speed: 8000, hp: 10000000 } }], B: [Object.assign({}, BIG)] } };
  const b = battle(sc, { override: Object.assign({ technical: { max_time_units: T } }, NOCRIT), log: 'full' });
  const st = runAll(b, basicFirst);
  ok(st.outcome.type === 'unresolved' && st.outcome.reason === 'max_time_units', 'the 30,000-unit guard ends the run as UNRESOLVED (never a win/loss)');
  const want = { A1: Math.floor(3 * 150), A2: 300, A3: 240, B1: 300 };
  eq(Object.fromEntries(['A1', 'A2', 'A3', 'B1'].map(id => [id, turnsOf(b, id).length])), want, 'long-run turn counts = floor(T·speed/10,000): 450 / 300 / 240 / 300');
  const exp150 = k => Math.ceil(k * 1e11 / 1.5e6 - 1e-9);
  eq(turnsOf(b, 'A1').slice(0, 4).map(e => e.t), [1, 2, 3, 4].map(exp150), 'Speed 150 ready times 66.667 / 133.334 / 200 / 266.667 (rounded up to 1/1000 unit)');
  eq(turnsOf(b, 'A1').slice(0, 3).map(e => e.gauge), [1, 2, 3].map(k => 1.5e6 * exp150(k) - k * 1e11), 'overshoot is retained after each turn (gauge = 1.5e6·t − k·1e11)');
  eq(turnsOf(b, 'A3').slice(0, 2).map(e => e.t), [125000, 250000], 'Speed 80 acts every 125 units');
  const all = b.events(); ok(all.every((e, i) => i === 0 || (e.t >= all[i - 1].t && e.seq === all[i - 1].seq + 1)), `event times never decrease and seq is contiguous (${all.length} events)`); }
{ const b = battle({ teams: { A: [{ stats: { speed: 7, hp: 10000000 } }], B: [{ stats: { speed: 1, hp: 10000000 } }] } }, { override: NOCRIT });
  b.advance(); eq(turnsOf(b, 'A1')[0].t, Math.ceil(1e11 / 7e4), 'Speed 7 first turn at ceil(1e11 / 70,000) = 1,428,572 subticks (1428.572 units)'); }

/* ---------- rate changes, clamps and timeline hooks ---------- */
const solo = (labEvents, speedA = 100) => battle({ teams: { A: [{ stats: { speed: speedA, hp: 10000000 } }], B: [{ stats: { speed: 1, hp: 10000000 } }] }, labEvents }, { override: Object.assign({ technical: { max_time_units: 400 } }, NOCRIT) });
const aTurns = (labEvents, n = 4) => { const b = solo(labEvents); runAll(b, basicFirst); return turnsOf(b, 'A1').slice(0, n).map(e => e.t / 1000); };
// Haste at t=50: gauge 5e10, rest 5e10 / 1.25e6 = 40,000 → 90; then every 80 → 170; removed at 200: gauge 30·1.25e9 = 3.75e10, rest 6.25e10/1e6 → 262.5, then every 100
eq(aTurns([{ at: 50, op: 'haste', actor: 'A1' }, { at: 200, op: 'haste', actor: 'A1', on: false }], 5), [90, 170, 262.5, 362.5], 'Haste +25 % at 50, removed at 200 (before the hasted 250): turns at 90, 170, 262.5, 362.5');
eq(aTurns([{ at: 50, op: 'chill', actor: 'A1' }], 3), [116.667, 250, 383.334], 'Chill −25 % at 50: turns at 116.667, 250, 383.334');
{ const b = solo([{ at: 10, op: 'rate_mod', actor: 'A1', key: 'x', bp: -9500 }]); b.advance(); ok(b.view().actors[0].rate_bp === 1000, 'effective rate clamps at 10 % of base (−95 % → 10 %)'); }
eq(aTurns([{ at: 50, op: 'freeze', actor: 'A1' }], 2), [200, 300], 'Freeze at 50 (100 units): gauge paused 50–150 → turns at 200, 300');
eq(aTurns([{ at: 50, op: 'freeze', actor: 'A1' }, { at: 120, op: 'freeze', actor: 'A1' }], 2), [270, 370], 'Freeze refreshed at 120 → paused until 220 (refresh, not added) → 270, 370 (D-007)');
eq(aTurns([{ at: 50, op: 'freeze', actor: 'A1' }, { at: 150, op: 'haste', actor: 'A1' }], 2), [190, 270], 'a timer at the exact freeze-end timestamp does not credit the frozen interval → 190, 270');
{ const b = solo([{ at: 50, op: 'stun', actor: 'A1' }, { at: 60, op: 'stun', actor: 'A1' }]); runAll(b, basicFirst);
  const ev = b.events(), t100 = ev.filter(e => e.t === 100000 && e.actor === 'A1').map(e => e.type);
  ok(t100.includes('turn_skipped') && !t100.includes('action_used') && t100.includes('turn_start') && t100.includes('turn_end'), 'Stun: the next turn has turn-start and turn-end but no action (D-004)');
  ok(ev.some(e => e.type === 'stun_ignored') && turnsOf(b, 'A1')[1].t === 200000 && ev.filter(e => e.type === 'turn_skipped').length === 1, 'a second Stun while one is pending does nothing; the gauge was spent (next turn at 200)'); }
eq(aTurns([{ at: 50, op: 'advance', actor: 'A1' }], 2), [75, 175], 'Advance 25 at 50 → turn at 75, then 175');
eq(aTurns([{ at: 10, op: 'delay', actor: 'A1' }], 2), [110, 210], 'Delay 25 at 10 clamps the gauge at 0 → turns at 110, 210');
eq(aTurns([{ at: 50, op: 'advance', actor: 'A1', gauge: 100 }, { at: 50, op: 'advance', actor: 'A1', gauge: 100 }], 2), [50, 150], 'two full advances clamp at 100: one immediate turn, no banked second turn');

/* ---------- ordering, roots, timeline ---------- */
{ const b = battle({ teams: { A: [{}, {}], B: [{}] } }, { override: NOCRIT });
  // D-053: each contested timestamp draws its own side priority; contested batch interleaves P1, Q1, P2 …
  const [f, g2] = tieDraws(1, 2), ord = x => x === 'A' ? ['A1', 'B1', 'A2'] : ['B1', 'A1', 'A2'];
  eq(b.timeline(5).map(x => x.actor + '@' + x.units), [...ord(f).map(a => a + '@100'), ...ord(g2).slice(0, 2).map(a => a + '@200')], `timeline preview shows the D-053 draws the scheduler will make (t=100: ${f} first, t=200: ${g2} first)`);
  runAll(b, basicFirst);
  const at100 = b.events().filter(e => e.t === 100000 && ['global_recovery', 'turn_start'].includes(e.type)).map(e => e.type + (e.actor ? ':' + e.actor : ''));
  eq(at100, ['global_recovery', ...ord(f).map(a => 'turn_start:' + a)], 'same timestamp: global recovery first, then the interleaved contested batch');
  const ev = b.events(), opens = ev.filter(e => e.type === 'root_open'), closes = ev.filter(e => e.type === 'root_close');
  ok(opens.length === closes.length && ev.every(e => ['battle_start', 'battle_end', 'end_turn_chosen', 'turn_batch', 'turn_order_skip'].includes(e.type) || e.root), 'every event belongs to a root (except battle start/end and scheduler bookkeeping); every root is closed');
  const kinds = new Set(opens.map(e => e.kind)); ok(['recovery', 'turn_start', 'main', 'turn_end'].every(k => kinds.has(k)), 'roots per recovery boundary, turn-start, chosen main action and turn-end (D-003/D-004)'); }

/* ---------- D-053 seeded tie priority per contested timestamp (replaces the D-035 alternation) ---------- */
{ const firsts = Array.from({ length: 40 }, (_, i) => { const b = battle(E.scenarios.BUILTIN.duel, { seed: i + 1, override: { technical: { max_time_units: 100 } } }); runAll(b, basicFirst); return b.events().find(e => e.type === 'turn_batch').first; });
  ok(firsts.every((f, i) => f === tieFirst(i + 1)) && firsts.includes('A') && firsts.includes('B'), `first contested timestamp = the seed's first "tiebreak" draw (40 seeds: ${firsts.filter(f => f === 'A').length}× A first)`);
  ok(battle(E.scenarios.BUILTIN.duel, { seed: 1 }).events()[0].tie_rule === 'seeded-per-contested-timestamp' && battle(E.scenarios.BUILTIN.duel, { seed: 1 }).summary().rngDraws === 0, 'no draw at battle creation (the first draw happens at the first contested timestamp)'); }
const batches = b => b.events().filter(e => e.type === 'turn_batch');
const HUGE = n => Array.from({ length: n }, () => ({ mult_bp: { hp: 10000000 } }));
{ const b = battle({ teams: { A: HUGE(3), B: HUGE(3) } }, { seed: 5, override: Object.assign({ technical: { max_time_units: 600 } }, NOCRIT) }); runAll(b, basicFirst);
  const bs = batches(b), d = tieDraws(5, 6);
  eq(bs.map(x => x.first), d, 'mirror 3v3: one independent seeded draw per contested timestamp (100…600) = ' + d.join(''));
  eq(bs[0].actors, d[0] === 'A' ? ['A1', 'B1', 'A2', 'B2', 'A3', 'B3'] : ['B1', 'A1', 'B2', 'A2', 'B3', 'A3'], 'contested batch interleaves the sides with stable order inside each side');
  eq(b.summary().rng.counters.tiebreak, 6, 'exactly one tiebreak draw per contested timestamp (6)'); }
{ // equal-Speed 1v1, synchronized: one turn each per timestamp → at most 2 consecutive natural turns, whatever the draws (D-053)
  let maxRun = 0, pairs = 0, aFirst = 0, n = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const b = battle({ teams: { A: HUGE(1), B: HUGE(1) } }, { seed, override: Object.assign({ technical: { max_time_units: 3000 } }, NOCRIT) }); runAll(b, basicFirst);
    const seq = b.events().filter(e => e.type === 'turn_start').map(e => e.actor + '@' + e.t);
    let run = 1; for (let i = 1; i < seq.length; i++) { run = seq[i].split('@')[0] === seq[i - 1].split('@')[0] ? run + 1 : 1; maxRun = Math.max(maxRun, run); }
    const per = {}; for (const x of seq) { const t = x.split('@')[1]; per[t] = (per[t] || 0) + 1; } pairs += Object.values(per).every(c => c === 2) ? 1 : 0;
    for (const x of batches(b)) { n++; if (x.first === 'A') aFirst++; }
  }
  ok(maxRun === 2 && pairs === 200, `200 seeds × 30 timestamps: each side exactly one turn per timestamp; longest run of one side's natural turns = ${maxRun} (never 3)`);
  ok(Math.abs(aFirst / n - 0.5) < 0.03, `priority distribution ≈ 50/50: team A first at ${aFirst}/${n} contested timestamps (${(100 * aFirst / n).toFixed(1)} %)`); }
for (const seed of [1, 2]) { const f = tieFirst(seed);
  const b = battle({ teams: { A: HUGE(3), B: HUGE(1) } }, { seed, override: Object.assign({ technical: { max_time_units: 100 } }, NOCRIT) }); runAll(b, basicFirst);
  eq(batches(b)[0].actors, f === 'A' ? ['A1', 'B1', 'A2', 'A3'] : ['B1', 'A1', 'A2', 'A3'], `seed ${seed}: asymmetric 3 vs 1 interleaves then appends the longer side's remainder (first ${f})`); }
{ const b = battle({ teams: { A: [{ mult_bp: { speed: 15000, hp: 10000000 } }], B: HUGE(1) } }, { seed: 7, override: Object.assign({ technical: { max_time_units: 800 } }, NOCRIT) }); runAll(b, basicFirst);
  const c = batches(b).filter(x => x.contested), u = batches(b).filter(x => !x.contested);
  eq(c.map(x => x.t / 1000), [200, 400, 600, 800], 'Speed 150 vs 100: only t = 200/400/600/800 are contested');
  ok(JSON.stringify(c.map(x => x.first)) === JSON.stringify(tieDraws(7, 4)) && u.length > 0 && u.every(x => x.first === null) && b.summary().rng.counters.tiebreak === 4, 'uncontested timestamps use no draw: 4 contested timestamps = draws 1…4 exactly');
  eq([turnsOf(b, 'A1').length, turnsOf(b, 'B1').length], [12, 8], 'tie-breaking leaves turn frequency unchanged (12 vs 8 turns by t=800)'); }
{ // a batch member defeated before its slot is skipped, the others keep their order
  const seed = [1, 2, 3, 4, 5, 6].find(s => tieFirst(s) === 'A');
  const b = battle({ teams: { A: [{}], B: [{ stats: { hp: 10 } }, {}] } }, { seed, override: { technical: { max_time_units: 100 } } }); runAll(b, basicFirst);
  const at = b.events().filter(e => e.t === 100000 && ['turn_start', 'turn_order_skip', 'defeat'].includes(e.type)).map(e => e.type + ':' + e.actor);
  eq(at, ['turn_start:A1', 'defeat:B1', 'turn_order_skip:B1', 'turn_start:B2'], 'batch A1 → B1 → B2: A1 defeats B1, B1 is skipped, B2 keeps its slot'); }
for (const [name, sc] of [['3v3', { teams: { A: HUGE(3), B: HUGE(3) } }], ['3v1', { teams: { A: HUGE(3), B: HUGE(1) } }], ['speeds', { teams: { A: [{ mult_bp: { speed: 15000, hp: 1e7 } }, { mult_bp: { hp: 1e7 } }, { mult_bp: { speed: 8000, hp: 1e7 } }], B: [{ mult_bp: { speed: 12000, hp: 1e7 } }, { mult_bp: { speed: 9000, hp: 1e7 } }] } }]]) {
  for (const seed of [1, 2, 3]) {
    const b = battle(sc, { seed, override: Object.assign({ technical: { max_time_units: 2000 } }, NOCRIT) });
    const fpBefore = b.fingerprint(), draws = b.summary().rngDraws, fc = b.timeline(15);
    ok(b.fingerprint() === fpBefore && b.summary().rngDraws === draws, `${name} seed ${seed}: the forecast changes no state and draws no random number`);
    let st = b.advance(); for (let i = 0; i < 9 && st.status === 'decision'; i++) { b.decide(basicFirst(st.request)); st = b.advance(); }
    const mid = b.timeline(10); // captured while a decision is pending, usually inside a running batch
    runAll(b, basicFirst);
    const actual = b.events().filter(e => e.type === 'turn_start').map(e => e.actor + '@' + e.t);
    eq(fc.map(x => x.actor + '@' + x.t), actual.slice(0, 15), `${name} seed ${seed}: forecast at t=0 = the first 15 actual turns (order and times)`);
    const done = b.events().filter(e => e.type === 'turn_start').findIndex(e => e.actor + '@' + e.t === mid[0].actor + '@' + mid[0].t);
    eq(mid.map(x => x.actor + '@' + x.t), actual.slice(done, done + 10), `${name} seed ${seed}: mid-batch forecast = the next 10 actual turns`);
  }
}

{ // D-035 (7): combatants made ready at T during T's batch form a follow-up batch at T with the SAME priority value
  const REG = Object.assign({}, E.actions.REGISTRY, { 'test.rush': { id: 'test.rush', name: 'advance one slow ally and the lowest enemy by 100', slot: 'main', cost: 'free', cooldown: 'free', target: 'none',
    ops: [{ op: 'gauge', delta: 100, to: 'first_other_ally' }, { op: 'gauge', delta: 100, to: 'lowest_enemy' }] } });
  for (const seed of [1, 2]) {
    const sc = { teams: { A: [{ actions: ['test.rush'], mult_bp: { hp: 1e4 } }, { stats: { speed: 1 } }], B: [{ mult_bp: { hp: 1e4 } }, { stats: { speed: 1, hp: 200 }, hp: 100 }] } }; // B2 at 50 % = the lowest enemy
    const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, { technical: { max_time_units: 200 }, hit: { crit_chance_bp: 0 } }), seed, registry: REG });
    let st = b.advance(); while (st.status === 'decision') { b.decide(st.request.actor === 'A1' && st.request.slot === 'turn' && !st.request.used.main ? { action: 'test.rush', targets: [] } : basicFirst(st.request)); st = b.advance(); }
    const bs = batches(b).filter(x => x.t <= 200000).map(x => [x.t / 1000, x.actors.join(''), x.first]), [f, g] = tieDraws(seed, 2);
    eq(bs.slice(0, 3), [[100, f === 'A' ? 'A1B1' : 'B1A1', f], [100, f === 'A' ? 'A2B2' : 'B2A2', f], [200, g === 'A' ? 'A1B1' : 'B1A1', g]], `seed ${seed}: follow-up batch at t=100 reuses priority ${f} without a new draw; t=200 uses the next draw (${g})`);
  } }
{ // a batch member frozen before its slot is skipped; the gauge it already holds is kept for later
  const sc = { teams: { A: [{ mult_bp: { hp: 1e4 } }, { mult_bp: { hp: 1e4 } }], B: [{ actions: ['lab.freeze'], mult_bp: { hp: 1e4 } }] } };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, { technical: { max_time_units: 100 } }), seed: 1 });
  let st = b.advance(); while (st.status === 'decision') { b.decide(st.request.actor === 'B1' && st.request.slot === 'turn' && !st.request.used.main ? { action: 'lab.freeze', targets: ['A2'] } : basicFirst(st.request)); st = b.advance(); }
  ok(b.events().some(e => e.type === 'turn_order_skip' && e.actor === 'A2' && e.reason === 'paused') && !turnsOf(b, 'A2').length, 'B1 freezes A2 before A2\'s slot at t=100 → A2 is skipped (reason paused)'); }

/* ---------- Energy, costs, cooldowns, Main + Quick Action (D-046 flexible order) ---------- */
{ const sc = { teams: { A: [{ stats: { hp: 10000000 }, actions: ['lab.strike', 'lab.heavy', 'lab.jab', 'lab.focus'] }], B: [{ stats: { hp: 10000000, speed: 1 } }] } };
  const b = battle(sc, { override: Object.assign({ technical: { max_time_units: 1000 } }, NOCRIT) });
  let st = b.advance();
  ok(st.request.slot === 'turn' && !st.request.canEnd && st.request.options.some(o => o.slot === 'main') && st.request.options.some(o => o.slot === 'quick') && b.view().actors[0].energy === 5, 'turn 1 (t=100): one request offers Main and Quick Actions together; End Turn not yet allowed; Energy 4 + 1 recovery = 5');
  const before = b.fingerprint();
  eq([b.decide({ end: true }).ok, b.decide({ action: null }).ok, b.decide({ action: 'lab.jab', targets: ['A1'] }).ok, b.decide({ action: 'nope' }).ok], [false, false, false, false], 'illegal decisions are refused (End Turn before the Main Action, no action, own team as enemy target, unknown action)');
  ok(b.fingerprint() === before && b.view().actors[0].energy === 5, 'refused decisions change nothing (fingerprint and Energy unchanged)');
  ok(b.decide({ action: 'lab.jab', targets: ['B1'] }).ok && b.view().actors[0].energy === 4, 'Quick Action jab first, costs 1 → Energy 4');
  st = b.advance(); ok(st.request.slot === 'turn' && st.request.used.quick && !st.request.used.main && st.request.options.find(o => o.action === 'lab.jab').reason === 'slot_used' && !b.decide({ action: 'lab.jab', targets: ['B1'] }).ok, 'same turn: the Quick slot is shown as used and a second Quick Action is refused');
  ok(st.request.options.find(o => o.action === 'lab.heavy').reason === 'energy' && b.decide({ action: 'lab.heavy', targets: ['B1'] }).ok === false, 'after the 1-Energy Quick Action, heavy (5 Energy) is recalculated as unavailable (energy) and refused with 4 Energy');
  ok(b.decide({ action: 'lab.strike', targets: ['B1'] }).ok && b.view().actors[0].energy === 2, 'strike costs 2 → Energy 2');
  st = b.advance(); ok(st.request.t === 100000 && st.request.canEnd && st.request.complete && st.request.options.every(o => !o.legal), 'D-050: both slots used → the turn waits for End Turn (complete, nothing legal left, same time t=100)');
  ok(b.decide({ end: true }).ok, 'End Turn accepted after both slots');
  st = b.advance(); // t=200: recovery +1 → 3; jab cooldown (100) is over exactly now
  ok(st.request.slot === 'turn' && st.request.t === 200000 && st.request.options.find(o => o.action === 'lab.jab').legal && b.view().actors[0].energy === 3, 't=200: jab legal again (cooldown 100 ends exactly now), Energy 3');
  ok(b.decide({ action: 'basic', targets: ['B1'] }).ok && b.view().actors[0].energy === 5, 'Main Action first: basic attack when CHOSEN grants +2 Energy → 5');
  st = b.advance(); ok(st.request.canEnd && st.request.used.main && b.decide({ end: true }).ok, 'Quick slot still open after the Main Action → End Turn is allowed (Energy kept)');
  st = b.advance(); b.decide({ action: 'basic', targets: ['B1'] }); st = b.advance(); b.decide({ end: true }); // t=300 basic → Energy 3 + 2... t=300: Energy 6 before
  st = b.advance(); // t=400
  ok(b.view().actors[0].energy >= 5 && b.decide({ action: 'lab.heavy', targets: ['B1'] }).ok && b.view().actors[0].cooldowns['lab.heavy'] === 600000, 'heavy at t=400 costs 5; cooldown until t=600 (200 units)');
  st = b.advance(); if (st.request.canEnd) b.decide({ end: true }); st = b.advance(); // t=500
  ok(st.request.options.find(o => o.action === 'lab.heavy').reason !== null, 'at t=500 heavy is still unavailable (cooldown)');
  b.decide({ action: 'basic', targets: ['B1'] });
  for (let i = 0; i < 40; i++) { st = b.advance(); if (st.status !== 'decision') break; b.decide(st.request.used.main ? { end: true } : { action: 'basic', targets: ['B1'] }); }
  const s = b.summary().actors[0]; ok(s.energyOverflow > 0 && b.view().actors[0].energy === 10, `Energy clamps at 10; overflow is counted (${s.energyOverflow}), never stored`);
  ok(!b.events().some(e => e.type === 'energy_gain' && e.amount <= 0), 'no Energy event for a zero gain'); }

/* ---------- legal targets, multi-target, multi-hit, attack vs hit vs damage (D-032) ---------- */
{ const sc = { teams: { A: [{ actions: ['lab.sweep', 'lab.double', 'lab.focus'], energy: 10, stats: { hp: 100000 } }], B: [{ stats: { hp: 50 } }, { stats: { hp: 1000 } }, { stats: { hp: 1000 } }] } };
  const b = battle(sc, { override: NOCRIT }); let st = b.advance();
  while (st.status === 'decision' && !(st.request.actor === 'A1' && !st.request.used.main)) { b.decide(basicFirst(st.request)); st = b.advance(); } // B may act first (D-035)
  const sweep = st.request.options.find(o => o.action === 'lab.sweep');
  eq(sweep.targets, [['B1', 'B2', 'B3']], 'an all-enemy action has exactly one target set: every living enemy');
  ok(!b.decide({ action: 'lab.sweep', targets: ['B1'] }).ok && !b.decide({ action: 'lab.focus', targets: ['B1'] }).ok, 'partial all-enemy targets and enemy target for a self action are refused');
  ok(b.decide({ action: 'lab.sweep', targets: ['B1', 'B2', 'B3'] }).ok, 'sweep accepted');
  // ordinary 0.6A = 60 raw vs D100 → 40 each; B1 (50 HP) survives with 10
  const sweepK = b.events().filter(e => e.type === 'attack_initiated' && e.actor === 'A1').pop().attack;
  const dm = b.events().filter(e => e.type === 'damage' && e.attack === sweepK).map(e => [e.target, e.actual]);
  eq(dm, [['B1', 40], ['B2', 40], ['B3', 40]], 'sweep: one attack, three hits of 40 (0.6A vs D100)');
  ok(b.events().filter(e => e.type === 'attack_initiated' && e.actor === 'A1').length === 1 && b.events().filter(e => e.type === 'hit' && e.attack === sweepK).length === 3, 'one attack event (three hits) for a multi-target attack');
  st = b.advance(); // B1 acts
  while (st.status === 'decision' && !(st.request.actor === 'A1' && !st.request.used.main)) { b.decide(basicFirst(st.request)); st = b.advance(); }
  ok(b.decide({ action: 'lab.double', targets: ['B1'] }).ok, 'double hit on B1 (10 HP left)');
  const k = b.events().filter(e => e.type === 'attack_initiated').pop().attack, mine = b.events().filter(e => e.attack === k);
  eq(mine.map(e => e.type), ['attack_initiated', 'hit', 'damage', 'defeat', 'effect_skipped'], 'first hit defeats B1 (overkill recorded), the second hit is skipped, no free retarget');
  ok(mine.find(e => e.type === 'damage').actual === 10 && mine.find(e => e.type === 'damage').overkill === 30, 'actual HP loss 10, overkill 30');
  st = b.advance(); while (st.status === 'decision' && !(st.request.actor === 'A1' && !st.request.used.main)) { b.decide(basicFirst(st.request)); st = b.advance(); }
  ok(!st.request.options.some(o => o.targets.some(t => t.includes('B1'))), 'a defeated enemy is never a legal target');
  ok(b.decide({ action: 'lab.focus', targets: ['A1'] }).ok && !b.events().slice(-6).some(e => e.type === 'attack_initiated'), 'a self action without damage is not an attack'); }
{ // miss: evasion 100 % → hit chance clamps at 5 %; misses are still attack attempts
  const b = battle({ teams: { A: [{}], B: [{}] }, labEvents: [{ at: 1, op: 'evasion', actor: 'B1', bp: 20000 }] }, { override: { technical: { max_time_units: 2000 } } });
  runAll(b, basicFirst); const ev = b.events();
  const atk = ev.filter(e => e.type === 'attack_initiated' && e.actor === 'A1').length, miss = ev.filter(e => e.type === 'avoided' && e.actor === 'A1').length, hit = ev.filter(e => e.type === 'hit' && e.actor === 'A1').length;
  ok(atk > 0 && atk === miss + hit && miss > 0 && ev.filter(e => e.type === 'avoided' && e.actor === 'A1').every(e => e.chance_bp === 500), `evasion: A1's hit chance clamps at 5 %; every attempt is an attack, hit or miss (${atk} attacks = ${miss} misses + ${hit} hits) (D-032)`);
  ok(ev.filter(e => e.type === 'damage' && e.actor === 'A1').length === hit, 'damage events only for successful hits with positive HP loss'); }

/* ---------- whole battles with hand-computed outcomes ---------- */
// D-053: every timestamp k·100 is contested in a duel; the n-th contested timestamp uses the n-th tiebreak draw.
for (const seed of [1, 2, 3, 4]) {
  const D = tieDraws(seed, 12), f = D[0], firstAt = n => D[n - 1];
  { // no crits: 53 per hit; 12 hits kill (11·53 = 583 < 600); both land their 12th hit at t=1200 → whoever acts first then wins
    const b = battle(E.scenarios.BUILTIN.duel, { override: NOCRIT, seed }); const st = runAll(b, basicFirst); const w = firstAt(12), v = b.view();
    ok(st.outcome.type === 'win' && st.outcome.winner === w && st.outcome.t === 1200000 && v.actors.find(a => a.side === w).hp === 600 - 11 * 53, `seed ${seed} (first ${f}): duel without crits → ${w} wins at t=1200 with 17 HP`);
    eq(b.summary().rng.counters, { tiebreak: 12 }, `seed ${seed}: reliable hits and zero crit chance draw only the 12 tie-break numbers (one per contested timestamp)`); }
  { const b = battle(E.scenarios.BUILTIN.duel, { override: { hit: { crit_chance_bp: 10000 } }, seed }); const st = runAll(b, basicFirst); const w = firstAt(8);
    ok(st.outcome.winner === w && st.outcome.t === 800000 && b.view().actors.find(a => a.side === w).hp === 600 - 7 * 80, `seed ${seed}: certain crits (80 per hit) → ${w} wins at t=800 with 40 HP`); }
  { // Speed 150 vs 100: A1 at ceil(k·66,666.67) → shares only t = 200, 400, 600, 800 with B1 (contested #1..#4).
    // A's 12th hit lands at 800 (#4). If A acts first there, B has hit 7 times; otherwise B's 8th hit lands first.
    const b = battle({ teams: { A: [{ mult_bp: { speed: 15000 } }], B: [{}] } }, { override: NOCRIT, seed }); const st = runAll(b, basicFirst);
    const bHits = firstAt(4) === 'A' ? 7 : 8;
    ok(st.outcome.winner === 'A' && st.outcome.t === 800000 && b.view().actors[0].hp === 600 - bHits * 53, `seed ${seed}: Speed 150 vs 100 → A wins at t=800 after ${bHits} enemy hits (contested #4 uses draw 4)`); }
}

/* ---------- determinism, log levels, replay ---------- */
{ const run = (seed, log, pol) => E.sim.run({ scenario: E.scenarios.BUILTIN['3v3-lab'], profile: prof(), seed, log, policies: pol || { A: 'random', B: 'damage-first' } });
  const a = run(11, 'full'), b2 = run(11, 'full'), c = run(12, 'full');
  ok(a.summary.fingerprint === b2.summary.fingerprint && JSON.stringify(a.summary) === JSON.stringify(b2.summary), 'same seed + scenario + profile + policies → identical summary and fingerprint');
  ok(a.summary.fingerprint !== c.summary.fingerprint, 'a different seed → a different trace');
  const s = run(11, 'summary'), k = run(11, 'counters');
  ok(s.summary.fingerprint === a.summary.fingerprint && k.summary.fingerprint === a.summary.fingerprint && JSON.stringify(s.summary.outcome) === JSON.stringify(a.summary.outcome) && s.battle.events().length === 0, 'log level full / summary / counters: identical outcome and fingerprint (D4)');
  const rp = E.sim.replay(JSON.parse(JSON.stringify(a.record)), prof());
  ok(rp.ok && rp.fingerprint === a.summary.fingerprint, 'replay of the recorded decisions reproduces the fingerprint exactly');
  const bad = JSON.parse(JSON.stringify(a.record)); const i = bad.decisions.findIndex(d => d.action === 'basic'); bad.decisions[i].action = 'lab.strike';
  ok(!E.sim.replay(bad, prof()).ok, 'a tampered decision is detected (replay fails)');
  ok(!E.sim.replay(a.record, prof(NOCRIT)).ok, 'replay with a different profile is refused (profile hash)');
  const many = Array.from({ length: 25 }, (_, s) => run(100 + s, 'counters', { A: 'random', B: 'random' }).summary.fingerprint);
  ok(new Set(many).size === 25, '25 seeds of random-vs-random give 25 distinct traces'); }

/* ---------- asymmetric rosters: invariants over many seeds ---------- */
for (const name of ['3v1-boss', '3v15-swarm', '5v10', '2v2']) {
  let bad = [];
  for (let seed = 1; seed <= 15; seed++) {
    const r = E.sim.run({ scenario: E.scenarios.BUILTIN[name], profile: prof(), seed, log: 'full', policies: { A: 'random', B: 'random' } });
    const ev = r.battle.events(), v = r.battle.view(), dead = new Set();
    if (r.error || !r.summary.outcome || !['win', 'draw'].includes(r.summary.outcome.type)) bad.push(seed + ':outcome');
    if (v.actors.some(a => a.hp < 0 || a.hp > a.maxHp || a.energy < 0 || a.energy > 10)) bad.push(seed + ':bounds');
    for (const e of ev) { if (e.type === 'defeat') dead.add(e.actor); else if (['action_used', 'turn_start'].includes(e.type) && dead.has(e.actor)) bad.push(seed + ':dead-acts'); if (e.type === 'damage' && dead.has(e.target)) bad.push(seed + ':dead-hit'); }
    const side = r.summary.outcome.winner; if (side && v.actors.filter(a => a.side !== side).some(a => a.alive)) bad.push(seed + ':winner');
  }
  ok(bad.length === 0, `${name}: 15 random-policy seeds end in a valid outcome; HP/Energy in bounds; defeated actors never act or get hit` + (bad.length ? ' — ' + bad.slice(0, 5).join(', ') : ''));
}
{ const b = battle(E.scenarios.BUILTIN['3v1-boss']); const v = b.view().actors; ok(v[3].maxHp === 2400 && v[0].maxHp === 600, 'boss preset: HP ×4 = 2400');
  const s = battle(E.scenarios.BUILTIN['3v15-swarm']).view().actors; ok(s.length === 18 && s[3].maxHp === 150 && s[3].attack === 35, 'swarm preset: 15 foes, HP 150 (×0.25), Attack 35 (×0.35)'); }

/* ---------- stalemate and guards ---------- */
{ const b = battle({ teams: { A: [{}], B: [{}] }, labEvents: [{ at: 10, op: 'pause', actor: 'A1', duration: null }, { at: 10, op: 'pause', actor: 'B1', duration: null }] });
  const st = b.advance(); ok(st.status === 'ended' && st.outcome.type === 'stalemate' && st.outcome.t === 10000, 'everyone paused indefinitely → stalemate at t=10 (reported, not a win or loss)'); }
{ const b = battle({ teams: { A: [{}], B: [{}] }, labEvents: [{ at: 10, op: 'pause', actor: 'A1', duration: null }, { at: 10, op: 'pause', actor: 'B1', duration: null }, { at: 50, op: 'advance', actor: 'A1' }] });
  ok(b.advance().outcome.reason === 'no_future_turn' && b.advance().outcome.t === 50000, 'a pending timer postpones the stalemate verdict until it has run'); }
{ const b = battle(E.scenarios.BUILTIN.duel, { override: { technical: { max_events_per_root: 3 } } }); const st = runAll(b, basicFirst);
  ok(st.outcome.type === 'unresolved' && st.outcome.reason === 'max_events_per_root' && st.outcome.diagnostic.actors.length === 2, 'events-per-root guard → unresolved with a diagnostic snapshot'); }
{ const b = battle(E.scenarios.BUILTIN.duel, { override: { technical: { max_roots: 20 } } }); const st = runAll(b, basicFirst);
  ok(st.outcome.type === 'unresolved' && st.outcome.reason === 'max_roots', 'roots guard → unresolved'); }
{ let threw = 0; try { battle({ teams: { A: [], B: [{}] } }); } catch (e) { threw++; } try { battle({ teams: { A: [{ actions: ['nope'] }], B: [{}] } }); } catch (e) { threw++; } try { battle({ teams: { A: [{ stats: { speed: 0 } }], B: [{}] } }); } catch (e) { threw++; }
  ok(threw === 3, 'invalid scenarios are rejected (empty team, unknown action, Speed 0)'); }

/* ---------- isolation from the game and release packaging ---------- */
{ const dir = path.join(ROOT, 'src/pve'), files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));
  const code = f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/mg, '$1'); // executable code only
  const bad = files.filter(f => /Math\.random|Date\.|new Date|performance\.|localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|document\.|window\.|process\.|require\((?!'\.\/)/.test(code(f)));
  ok(files.length >= 7 && bad.length === 0, `engine files (${files.length}) use no Math.random, clocks, storage, network, DOM or external modules` + (bad.length ? ': ' + bad.join(', ') : ''));
  const game = ['index.html', ...fs.readdirSync(path.join(ROOT, 'src')).filter(f => f.endsWith('.js')).map(f => 'src/' + f)];
  // 4E-1: the ONLY reference allowed is the developer-only, lazily loaded Combat Laboratory block in src/ui.js (gated by
  // DEV_TOOLS and the unlocked developer tools) plus its Back hook and action; everything else must stay free of it
  const strip = (f, t) => f !== 'src/ui.js' ? t : t.replace(/\/\* ---------- Combat Laboratory \(EXPERIMENTAL[\s\S]*?(?=\/\* ---------- developer tools)/, '')
    .replace(/\n\s*if \(window\.CombatLab && window\.CombatLab\.isOpen\(\)\) return window\.CombatLab\.back\(\);[^\n]*/, '').replace(/\n\s*combatLab\(\) \{ openCombatLab\(\); \},/, '');
  const refs = game.filter(f => /src\/pve|pve\/|PVE\.|\bPVE\b|CombatLab|combat-lab/.test(strip(f, fs.readFileSync(path.join(ROOT, f), 'utf8'))));
  ok(refs.length === 0, `no game file (${game.length}, incl. index.html and the hunting combat in src/game.js) loads or references the PvE engine outside the dev-only Combat Laboratory loader` + (refs.length ? ': ' + refs.join(', ') : ''));
  const ui = fs.readFileSync(path.join(ROOT, 'src/ui.js'), 'utf8'), blk = (ui.match(/function openCombatLab\(\) \{[\s\S]*?\n\}/) || [''])[0];
  ok(/^function openCombatLab\(\) \{\n  if \(DEV_TOOLS !== true \|\| !devOn\(\)\) return;/.test(blk) && /loadCombatLab\(\)/.test(blk) && !/<script[^>]+(pve|combat-lab)/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')),
    'the engine is loaded only lazily by openCombatLab(), which returns first unless DEV_TOOLS is true and the tools are unlocked; index.html loads none of it');
  const bw = fs.readFileSync(path.join(ROOT, 'tools/android/build-web.js'), 'utf8'), cw = fs.readFileSync(path.join(ROOT, 'tools/android/check-web.js'), 'utf8');
  ok(/const PVE_DIR = path\.join\(ROOT, 'src', 'pve'\);/.test(bw) && bw.includes("f => !DEV && (f === LAB_DIR || f.startsWith(LAB_DIR + path.sep) || f === PVE_DIR || f.startsWith(PVE_DIR + path.sep) || f === CLAB_DIR || f.startsWith(CLAB_DIR + path.sep))") && /const CLAB_DIR = path\.join\(ROOT, 'src', 'combat-lab'\);/.test(bw), 'build-web.js leaves src/pve/ and src/combat-lab/ out of a package built without --dev-tools');
  ok(/walk\('src\/pve'\)/.test(cw) && /dev !== 'true' && pve\.length/.test(cw) && /walk\('src\/combat-lab'\)/.test(cw) && /dev !== 'true' && clab\.length/.test(cw), 'check-web.js fails a DEV_TOOLS=false package that contains src/pve/ or src/combat-lab/'); }

console.log(errors.length ? `\n${errors.length} PvE engine check(s) FAILED` : '\nall PvE engine checks passed');
process.exit(errors.length ? 1 : 0);
