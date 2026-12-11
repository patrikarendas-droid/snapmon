// Option C periodic-effect cadence (owner, 2026-12-10; provisional P0 experiment): periodic effects activate every 50
// units (half a Combat Cycle) with doubled tick counts, so ordinary durations stay 3 / 4 cycles and the authored potency
// per tick / pulse is unchanged; conversion spreads over 6 ticks; +1 cycle of extension adds 2 ticks; Bleed deals its
// pool at every activation and halves after every SECOND one (phase state, phase-aware budget).
// Every expected number below is hand-computed from the rules (RAW BASE milli before mitigation, read from raw_milli);
// rolls come from the counter-based RNG primitive, never from engine output. Runs on the REAL P0 profile.
// Usage: node tests/pve-cadence.js
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/pve/profiles/p0.json'), 'utf8'));
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const at = e => e.t / 1000;
// zero variance = exact arithmetic; `vary: true` runs the profile's default ±15 %
function lab(labEvents, o = {}) {
  const mk = (side, i) => Object.assign({ stats: { speed: 1, hp: 100000 } }, (o.actors || {})[side + (i + 1)] || {});
  const sc = { id: 'cadence', teams: { A: [0, 1, 2].map(i => mk('A', i)), B: [0, 1, 2].map(i => mk('B', i)) }, labEvents };
  const over = Object.assign({ hit: { crit_chance_bp: 0 }, technical: { max_time_units: o.until || 900 } }, o.vary ? {} : { variance: { damage_bp: 0, heal_bp: 0 } }, o.override || {});
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, over), seed: o.seed || 1 });
  let st = b.advance(); while (st.status === 'decision') { b.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: st.request.options[0].targets[0] }); st = b.advance(); }
  return { b, ev: b.events() };
}
const st = (t, holder, kind, owner, params) => ({ at: t, op: 'status', actor: holder, kind, owner, params: params || {} });
const opsAt = (t, actor, target, ops) => ({ at: t, op: 'ops', actor, target, ops });
const dot = (ev, id, kind) => ev.filter(e => e.type === 'damage' && e.target === id && e.status === kind && e.source !== 'detonation');
const rawSeq = list => list.map(e => e.raw_milli / 1000);
const times = list => list.map(at);

/* ---------- 1. the profile: half-cycle ticks, doubled counts, unchanged durations and unrelated timings ---------- */
{ const P = E.profile.resolve(P0), ST = P.profile.statuses, D = E.effects.defaults(P.profile);
  ok(P0.version === '0.5.0' && JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname, '../content/pve/profiles/archive/p0-0.4.0.json'), 'utf8')).statuses) === JSON.stringify(P0.statuses) && ST.tick_interval === 50 && ST.burn.ticks === 6 && ST.poison.ticks === 8 && ST.shock.ticks === 6 && ST.regen.ticks === 6 && ST.convert_ticks === 6 && ST.bleed.halve_every === 2,
    'P0 0.5.0 (statuses identical to the archived 0.4.0): tick interval 50 (half a cycle); Burn 6, Poison 8, Shock 6, Regeneration 6 ticks; conversion 6 ticks; Bleed halves every 2nd activation');
  eq(['burn', 'poison', 'shock', 'regen'].map(D.duration), [300, 400, 300, 300], 'ordinary durations unchanged: Burn / Shock / Regeneration 3 cycles, Poison 4 cycles');
  ok(ST.burn.coef_pm === 250 && ST.poison.coef_pm === 100 && ST.shock.coef_pm === 80 && ST.shock.pulses === 3 && ST.shock.max_pulses === 12 && ST.regen.coef_pm === 250 && ST.bleed.coef_pm === 350 && ST.poison.max_stacks === 20 && ST.bleed.max_pool_hp_bp === 30000,
    'authored potency per tick / pulse, pulse count and cap, stack cap and Bleed cap unchanged (no automatic balance compensation)');
  ok(ST.default_duration === 200 && ST.short_duration === 100 && ST.extend_duration === 100 && ST.mark_duration === 300 && D.duration('strength') === 200 && D.duration('hunt') === 300 && P.profile.time.recovery_interval === 100 && P.profile.cooldowns.high === 200 && P.profile.cooldowns.bonus_low === 100 && P.profile.time.gauge_threshold === 100,
    'non-periodic durations, Energy recovery (every 100), cooldowns and the turn gauge are unchanged');
  let bad = 0; try { E.profile.resolve(P0, { statuses: { bleed: { halve_every: 0 } } }); bad++; } catch (e) { /* expected */ }
  ok(!bad, 'a profile with statuses.bleed.halve_every < 1 is refused'); }

/* ---------- 2. ordinary periodic effects at zero variance (base raw, owner A1, Attack 100) ---------- */
{ const { ev } = lab([st(0, 'B1', 'burn', 'A1', { coefPm: 250 })]), d = dot(ev, 'B1', 'burn');
  eq([times(d), rawSeq(d)], [[50, 100, 150, 200, 250, 300], [25, 25, 25, 25, 25, 25]], 'Burn: 6 ticks of 25 raw every half-cycle (50…300) = 150 base (was 3 × 25 = 75); 3 cycles');
  const x = ev.find(e => e.type === 'status_expire' && e.status === 'burn'), last = d[d.length - 1];
  ok(x && at(x) === 300 && x.seq > last.seq && !ev.some(e => e.type === 'status_tick' && e.status === 'burn' && at(e) > 300), 'it disappears right after its last tick at t=300 (same root), no tail tick'); }
{ const { ev } = lab([st(0, 'B1', 'poison', 'A1', { coefPm: 100, stacks: 2 })]), d = dot(ev, 'B1', 'poison');
  eq([times(d), rawSeq(d)], [[50, 100, 150, 200, 250, 300, 350, 400], [20, 20, 20, 20, 20, 20, 20, 20]], 'Poison ×2: 8 ticks of one 20-raw owner packet (50…400) = 80 per stack (was 4 ticks = 40 per stack); 4 cycles'); }
{ const { ev } = lab([st(0, 'B1', 'shock', 'A1', { coefPm: 80 })]), d = dot(ev, 'B1', 'shock');
  ok(d.length === 18 && d.every(e => e.raw_milli === 8000 && e.source === 'pulse') && JSON.stringify([...new Set(times(d))]) === '[50,100,150,200,250,300]' && JSON.stringify(d.slice(0, 3).map(e => e.pulse)) === '[0,1,2]',
    'Shock: 6 ticks × 3 pulses of 8 raw = 144 base (was 72); pulses not doubled, 3 per tick'); }
{ const { ev } = lab([opsAt(0, 'A1', 'B1', [{ op: 'damage', magnitude: 'heavy', type: 'physical' }, { op: 'damage', magnitude: 'heavy', type: 'physical' }]), st(0, 'B1', 'regen', 'A1', { coefPm: 250 })], { actors: { B1: { stats: { speed: 1, hp: 2000 } } } });
  const h = ev.filter(e => (e.type === 'heal' || e.type === 'overheal') && e.status === 'regen' && e.type === 'heal');
  eq([times(h), h.map(e => e.amount)], [[50, 100, 150, 200, 250, 300], [25, 25, 25, 25, 25, 25]], 'Regeneration: 6 heals of 25 every half-cycle = 150 (was 75); 3 cycles'); }

/* ---------- 3. Bleed: full pool every half-cycle, halving after every SECOND activation ---------- */
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 40 })]), d = dot(ev, 'B1', 'bleed');
  eq(rawSeq(d), [40, 40, 20, 20, 10, 10, 5, 5, 2, 2, 1, 1], 'Bleed pool 40: 40 40 20 20 10 10 5 5 2 2 1 1 (= 156 over 6 cycles; was 40 20 10 5 2 1 = 78)');
  eq(times(d), [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600], 'one activation every half-cycle; the wound halves once per cycle');
  const r = ev.find(e => e.type === 'status_remove' && e.status === 'bleed'), last = d[d.length - 1];
  ok(r && r.reason === 'depleted' && at(r) === 600 && r.seq > last.seq && !ev.some(e => e.type === 'status_tick' && e.status === 'bleed' && at(e) > 600), 'after the last positive activation (two at pool 1) it is removed at once in that root: no zero pool, no phantom tick'); }
// phase-aware budget, read by detonation (100 %, exact)
{ const det = t => { const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 40 }), opsAt(t, 'A1', 'B1', [{ op: 'detonate', kind: 'bleed', bp: 10000 }])]); return ev.find(e => e.type === 'detonate'); };
  eq([det(10), det(60), det(110), det(160)].map(x => x.budget / 1000), [156, 116, 76, 56], 'remaining budget is phase-aware: fresh 40 → 156; after the 1st 40 → 116 (40 + 2 × 38); after the 2nd → 76 (2 × 38); after a 20 → 56 (20 + 2 × 18) — not 2 × the old budget'); }
// conversion uses the phase-aware budget
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 40 }), opsAt(60, 'A1', 'B1', [{ op: 'convert', kind: 'bleed', into: 'burn' }])]), c = ev.find(e => e.type === 'status_convert'), d = dot(ev, 'B1', 'burn');
  ok(c.budget === 116000 && c.total === 69600 && JSON.stringify(c.schedule) === JSON.stringify(Array(6).fill(11600)), 'Bleed → Burn after the first 40: 60 % of 116 = 69.6 raw (not 93.6), over 6 ticks of 11.6');
  eq(times(d), [110, 160, 210, 260, 310, 360], 'the converted Burn starts one interval after the conversion (no free instant tick) and ends after its 6th tick'); }
// reapplication between the two halves: adds to the pool, keeps the phase
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 40 }), st(60, 'B1', 'bleed', 'A1', { units: 10 })]), d = dot(ev, 'B1', 'bleed');
  eq(rawSeq(d), [40, 50, 25, 25, 12, 12, 6, 6, 3, 3, 1, 1], 'reapplication between halves adds to the pool WITHOUT restarting its phase: 40, then 50 (2nd of the pair) → 25 25 12 12 6 6 3 3 1 1'); }
// copy / transfer between halves, merge at differing phases
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 40 }), opsAt(60, 'A2', 'B1', [{ op: 'copy', kind: 'bleed', from: 'target', to: 'all_enemies', count: 1 }])]);
  eq([rawSeq(dot(ev, 'B2', 'bleed')), times(dot(ev, 'B2', 'bleed')).slice(0, 2), [...new Set(dot(ev, 'B2', 'bleed').map(e => e.actor))]], [[40, 20, 20, 10, 10, 5, 5, 2, 2, 1, 1], [110, 160], ['A2']],
    'copy onto an EMPTY target between halves carries the phase: 40 once, then halves (116 total, the dealt first half is not regained); copier-owned, first activation one interval later');
  eq(rawSeq(dot(ev, 'B1', 'bleed')), [40, 40, 20, 20, 10, 10, 5, 5, 2, 2, 1, 1], 'the original is unchanged by the copy'); }
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 40 }), opsAt(60, 'A1', 'B1', [{ op: 'transfer', kind: 'bleed', from: 'target', to: 'other_enemy' }])]);
  eq([rawSeq(dot(ev, 'B1', 'bleed')), rawSeq(dot(ev, 'B2', 'bleed'))], [[40], [30, 15, 15, 7, 7, 3, 3, 1, 1]], 'transfer (75 %) between halves: 30 units with the phase carried → 30 once, then 15 15 7 7 3 3 1 1; the source is removed'); }
{ const { ev } = lab([st(30, 'B2', 'bleed', 'A2', { units: 10 }), st(0, 'B1', 'bleed', 'A1', { units: 40 }), opsAt(60, 'A3', 'B1', [{ op: 'copy', kind: 'bleed', from: 'target', to: 'all_enemies', count: 1 }])]);
  const d = dot(ev, 'B2', 'bleed');
  eq([times(d).slice(0, 4), rawSeq(d)], [[80, 80, 130, 130], [10, 40, 10, 40, 5, 20, 5, 20, 2, 10, 2, 10, 1, 5, 1, 5, 1, 2, 1, 2, 1, 1]],
    'merge at differing phases: B2 (phase 0, clock 30 + 50k) keeps ITS phase and clock and adds the 40 units (shares 10 / 40): 50 twice, then 25 (5 + 20), 12 (2 + 10), 6 (1 + 5), 3 (1 + 2: 0.5 / 1.0 → the larger remainder), 1 (A3: 0.33 / 0.67) — each twice'); }
// several owners: one packet per owner; shares re-split by largest remainder at each halving
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 35 }), st(0, 'B1', 'bleed', 'A2', { units: 15 })]), d = dot(ev, 'B1', 'bleed');
  eq(d.slice(0, 8).map(e => [at(e), e.actor, e.raw_milli / 1000]), [[50, 'A1', 35], [50, 'A2', 15], [100, 'A1', 35], [100, 'A2', 15], [150, 'A1', 18], [150, 'A2', 7], [200, 'A1', 18], [200, 'A2', 7]],
    'two owners (35 + 15): each deals its own packet twice; pool 50 → 25 re-split 17.5 / 7.5 → 18 / 7 by largest remainder (tie to the earlier share)'); }
// tiny pool and cap
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 1 })]), d = dot(ev, 'B1', 'bleed');
  ok(JSON.stringify(rawSeq(d)) === '[1,1]' && ev.some(e => e.type === 'status_remove' && e.status === 'bleed' && e.reason === 'depleted' && at(e) === 100), 'pool 1: two activations of 1, then removed (no zero-pool status)'); }
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 400 }), st(10, 'B1', 'bleed', 'A2', { units: 400 })], { actors: { B1: { stats: { speed: 1, hp: 200 } } } });
  const s = ev.filter(e => (e.type === 'status_apply' || e.type === 'status_stack') && e.status === 'bleed');
  ok(s[0].pool === 400 && s[1].added === 200 && s[1].pool === 600, 'the cap (3 × max HP) is unchanged: 400 + 400 on 200 HP → 600'); }
// cleanse / death between halves: removed at once, nothing left behind
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 40 }), opsAt(60, 'B2', 'B1', [{ op: 'cleanse', n: 1 }])]);
  ok(rawSeq(dot(ev, 'B1', 'bleed')).join() === '40' && ev.some(e => e.type === 'status_remove' && e.reason === 'cleanse' && at(e) === 60) && !ev.some(e => e.type === 'status_tick' && e.status === 'bleed' && at(e) > 60), 'cleansing between the halves removes it at once; no later activation'); }
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 300 })], { actors: { B1: { stats: { speed: 1, hp: 500, defense: 1 } } } });
  const def = ev.find(e => e.type === 'defeat' && e.actor === 'B1');
  ok(def && !ev.some(e => e.type === 'status_tick' && at(e) > at(def)), 'a Bleed that defeats its holder stops: no tick after the defeat'); }

/* ---------- 4. conversion: exact rate × remaining base budget over 6 ticks, additive at the destination ---------- */
{ const { ev } = lab([st(0, 'B1', 'poison', 'A1', { potency: 10000, stacks: 5 }), opsAt(210, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn' }])]), c = ev.find(e => e.type === 'status_convert'), d = dot(ev, 'B1', 'burn');
  ok(c.budget === 200000 && c.total === 120000 && JSON.stringify(c.schedule) === JSON.stringify(Array(6).fill(20000)), 'Poison ×5 (50 raw per tick) after 4 of 8 ticks: 200 remaining × 60 % = 120 → 6 × 20 Burn ticks (was 3 ticks)');
  eq([times(d), rawSeq(d)], [[260, 310, 360, 410, 460, 510], [20, 20, 20, 20, 20, 20]], 'the converted Burn keeps its nominal 3 cycles: 6 half-cycle ticks starting one interval later'); }
{ const { ev } = lab([st(0, 'B1', 'poison', 'A1', { potency: 10000, stacks: 5 }), opsAt(210, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'shock' }])]), c = ev.find(e => e.type === 'status_convert');
  const want = Array.from({ length: 6 }, (_, i) => Array.from({ length: 3 }, (_, k) => (i * 3 + k < 12 ? 6667 : 6666)));
  eq(c.schedule, want, 'Poison → Shock: 120 raw over 6 ticks × 3 pulses = 18 packets by largest remainder (12 × 6.667 + 6 × 6.666, residual to the earliest)'); }
{ const { ev } = lab([st(0, 'B1', 'burn', 'A2', { coefPm: 250 }), st(0, 'B1', 'poison', 'A1', { potency: 10000, stacks: 5 }), opsAt(210, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn' }])]);
  const d = dot(ev, 'B1', 'burn').filter(e => at(e) > 210);
  eq(d.map(e => [at(e), e.actor, e.raw_milli / 1000]), [[250, 'A2', 25], [250, 'A1', 20], [300, 'A2', 25], [300, 'A1', 20], [350, 'A1', 20], [400, 'A1', 20], [450, 'A1', 20], [500, 'A1', 20]],
    'into an existing Burn the 6 converted packets ADD on its cadence (250 …), one packet per owner (D-060 / D-065), the budget never doubled'); }

/* ---------- 5. extension: +1 cycle = 2 half-cycle ticks; half a cycle = 1; final-tick components repeat (D-062) ---------- */
{ const n = units => dot(lab([st(0, 'B1', 'burn', 'A1', { coefPm: 250 }), opsAt(110, 'A1', 'B1', [{ op: 'extend', kind: 'burn', units }])]).ev, 'B1', 'burn');
  eq([n(100).length, n(50).length, n(30).length, rawSeq(n(100)).reduce((a, b) => a + b, 0), times(n(100)).pop()], [8, 7, 6, 200, 400], 'ordinary Burn: +1 cycle → 8 ticks (200 raw, last at 400; was +1 tick), +half a cycle → 7, +30 units → no extra tick'); }
{ const { ev } = lab([st(0, 'B1', 'burn', 'A2', { coefPm: 250 }), st(0, 'B1', 'burn', 'A1', { schedule: [30000, 30000, 30000, 30000, 30000, 30000] }), opsAt(110, 'A3', 'B1', [{ op: 'extend', kind: 'burn', units: 100 }])]);
  const x = ev.find(e => e.type === 'status_extend'), d = dot(ev, 'B1', 'burn').filter(e => at(e) > 300);
  ok(x && x.ticks === 2, 'a mixed Burn extended by 1 cycle gains 2 ticks');
  eq(d.map(e => [at(e), e.actor, e.raw_milli / 1000]), [[350, 'A2', 25], [350, 'A1', 30], [400, 'A2', 25], [400, 'A1', 30]], 'each added tick repeats the FINAL scheduled tick with its owner components (A2 ordinary 25 + A1 finite 30), not one tick and not an average'); }
{ const { ev } = lab([st(0, 'B1', 'shock', 'A1', { schedule: [[5000, 5000, 5000], [6000, 6000, 6000]] }), opsAt(60, 'A1', 'B1', [{ op: 'extend', kind: 'shock', units: 100 }])]);
  const d = dot(ev, 'B1', 'shock');
  eq([...new Set(times(d))], [50, 100, 150, 200], 'a finite Shock extended by 1 cycle gains 2 ticks');
  ok(d.filter(e => at(e) >= 150).every(e => e.raw_milli === 6000) && d.filter(e => at(e) >= 150).length === 6, 'they repeat the final tick pulse by pulse (3 × 6 raw each)'); }
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { units: 40 }), opsAt(60, 'A1', 'B1', [{ op: 'extend', kind: 'bleed', units: 100 }])]);
  ok(!ev.some(e => e.type === 'status_extend' && e.status === 'bleed') && rawSeq(dot(ev, 'B1', 'bleed')).length === 12, 'Bleed has no ordinary expiry: generic extension does not apply to it (unchanged pool rhythm)'); }

/* ---------- 6. copy / transfer of timed effects: remaining duration on the recipient's own fresh cadence ---------- */
{ const { ev } = lab([st(0, 'B1', 'burn', 'A1', { coefPm: 250 }), opsAt(110, 'A2', 'B1', [{ op: 'copy', kind: 'burn', from: 'target', to: 'all_enemies', count: 1 }])]);
  eq([times(dot(ev, 'B2', 'burn')), [...new Set(dot(ev, 'B2', 'burn').map(e => e.actor))], dot(ev, 'B1', 'burn').length], [[160, 210, 260], ['A2'], 6],
    'copy at t=110: 190 units left → the copy ticks at 160 / 210 / 260 (inside its 190; no instant tick, no tail past 300), copier-owned; the original keeps its 6'); }
{ const { ev } = lab([st(0, 'B1', 'burn', 'A1', { coefPm: 250 }), opsAt(110, 'A1', 'B1', [{ op: 'transfer', kind: 'burn', from: 'target', to: 'other_enemy' }])]);
  eq([times(dot(ev, 'B1', 'burn')), times(dot(ev, 'B2', 'burn')), rawSeq(dot(ev, 'B2', 'burn'))], [[50, 100], [160, 210], [18.75, 18.75]], 'transfer (75 %) at t=110: 2 ticks dealt on B1, 142.5 units × 75 % potency on B2 → 2 ticks of 18.75'); }
{ const { ev, b } = lab([st(0, 'B1', 'poison', 'A1', { potency: 10000, stacks: 2 }), opsAt(110, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1 }]), st(230, 'B2', 'poison', 'A3', { potency: 10000, stacks: 1 })]);
  const d = dot(ev, 'B2', 'poison'), byT = {}; for (const e of d) byT[at(e)] = (byT[at(e)] || 0) + e.raw_milli / 1000;
  eq(byT, { 160: 20, 210: 20, 260: 30, 310: 30, 360: 30, 410: 10, 460: 10, 510: 10, 560: 10, 610: 10 }, 'Poison cohorts stay independent: the carried pair keeps its own remaining time (5 ticks, last at 360 ≤ 400), the stack added at 230 sets only the ordinary expiry (630 → last tick 610)');
  ok(ev.some(e => e.type === 'status_stack_expire' && e.target === 'B2' && e.expired === 2), 'the carried cohort prunes itself at its own end'); }

/* ---------- 7. detonation, same-timestamp order, unrelated timings ---------- */
{ const { ev } = lab([st(0, 'B1', 'burn', 'A1', { coefPm: 250 }), opsAt(110, 'A1', 'B1', [{ op: 'detonate', kind: 'burn', bp: 6000 }])]), x = ev.find(e => e.type === 'detonate');
  ok(x.budget === 100000 && x.released === 60000, 'detonating a Burn after 2 of 6 ticks releases 60 % of the remaining 100 raw = 60 (exact, no roll)'); }
{ const sc = { id: 'order', teams: { A: [{ stats: { speed: 100, hp: 100000 } }], B: [{ stats: { speed: 1, hp: 100000 } }] }, labEvents: [st(0, 'A1', 'burn', 'B1', { coefPm: 250 })] };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, { variance: { damage_bp: 0, heal_bp: 0 } }), seed: 1 }); b.advance(); const ev = b.events();
  const tick = ev.find(e => e.type === 'status_tick' && at(e) === 100), turn = ev.find(e => e.type === 'turn_start' && at(e) === 100), rec = ev.filter(e => e.type === 'global_recovery').map(at);
  ok(tick && turn && tick.seq < turn.seq, 'a tick at the same moment as a turn resolves first (tick → expiry → turn, unchanged)');
  eq(rec, [100], 'Energy recovery still comes every 100 units (one cycle), not every tick'); }
{ const { ev } = lab([st(0, 'B1', 'strength', 'A1', {}), st(0, 'B1', 'hunt', 'A1', {})]);
  eq(['strength', 'hunt'].map(k => at(ev.find(e => e.type === 'status_expire' && e.status === k))), [200, 300], 'non-periodic statuses keep their durations (Strength 2 cycles, Hunt 3 cycles)'); }

/* ---------- 8. default variance: one roll per eligible packet, base budgets untouched, replays exact ---------- */
{ const { ev, b } = lab([st(0, 'B1', 'burn', 'A1', { coefPm: 250 }), st(0, 'B2', 'bleed', 'A1', { units: 20 }), st(0, 'B2', 'bleed', 'A2', { units: 20 })], { vary: true, seed: 7 });
  const g = new E.core.Rng(7), v = () => 8500 + g.below('variance', 3001), burn = dot(ev, 'B1', 'burn'), bleed = dot(ev, 'B2', 'bleed');
  ok(burn.length === 6 && burn.every(e => e.raw_milli === 25000 && e.variance_bp >= 8500 && e.variance_bp <= 11500), 'Burn: 6 rolled packets on the fixed base 25 raw');
  // pool 40 = 20 + 20 → 20 / 10 / 5 (3 + 2 by largest remainder, tie to the earlier share) / 2 (1 + 1) / 1 (A1): 4 + 4 + 4 + 4 + 4 + 2 = 22 packets
  ok(bleed.length === 22 && JSON.stringify(rawSeq(bleed.filter(e => e.actor === 'A1'))) === '[20,20,10,10,5,5,3,3,1,1,1,1]' && JSON.stringify(rawSeq(bleed.filter(e => e.actor === 'A2'))) === '[20,20,10,10,5,5,2,2,1,1]', 'Bleed 20 + 20: each owner rolls its own packet; the pool rhythm (each size twice) and the share split are not touched by the roll');
  const draws = b._ctx.rng.state().counters.variance || 0, all = ev.filter(e => e.variance_bp != null);
  ok(draws === 28 && all.length === 28, `one draw per eligible packet: 6 Burn + 22 Bleed packets = 28 draws (${draws})`);
  const ord = all.slice().sort((a, c) => a.seq - c.seq).map(e => e.variance_bp), exp = Array.from({ length: 28 }, v);
  eq(ord, exp, 'the multipliers are exactly the first 28 values of the variance stream, in event order'); }
{ const M = (global.window = global.window || {}, global.window.PVE = E, require('../src/combat-lab/model.js')); let ok2 = 0, n = 0;
  for (const p of ['dot', 'defense', 'boss', 'prism']) for (let seed = 1; seed <= 3; seed++) { const s = M.createSession({ preset: p, seed, autoA: true, aiA: 'random', aiB: 'random' }); M.runAuto(s); n++; if (s.st.status === 'ended' && E.sim.replay(s.battle.record(), M.profile()).ok) ok2++; }
  ok(ok2 === n, `the half-cycle cadence terminates and replays exactly (${n} lab battles with DoTs / healing / Prism at ±15 %)`); }

console.log(errors.length ? `\n${errors.length} cadence check(s) FAILED` : '\nall Option C cadence checks passed');
process.exit(errors.length ? 1 : 0);
