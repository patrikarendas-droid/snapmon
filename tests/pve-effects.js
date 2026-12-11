// PvE engine Phase 4B — effects, statuses, healing, protection, buffs, controls, resources (src/pve/effects.js, ops.js).
// Every expected number is computed BY HAND in this file from the spec/profile (P0: A = D = 100, K = 200, so a non-direct
// packet of raw r deals roundHalfUp(r × 200/300)); the engine is never used to produce an expectation.
// Usage: node tests/pve-effects.js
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
// independent arithmetic: exact rational, round half up
const rhu = (num, den) => Number((2n * BigInt(num) + BigInt(den)) / (2n * BigInt(den)));
const vsD = (rawMilli, D = 100, mults = []) => { let n = BigInt(rawMilli) * 200n, d = 1000n * BigInt(200 + D); for (const m of mults) { n *= BigInt(m); d *= 10000n; } return Number((2n * n + d) / (2n * d)); };
const U = x => x * 1000; // time units → subticks

// harness: 3 vs 3, Speed 1 (no turns before t = 10,000), huge HP, no crits; lab events drive everything
function lab(labEvents, o = {}) {
  const mk = (side, i) => Object.assign({ stats: { speed: 1, hp: 100000 } }, (o.actors || {})[side + (i + 1)] || {});
  const sc = { id: 'fx', teams: { A: [0, 1, 2].map(i => mk('A', i)), B: [0, 1, 2].map(i => mk('B', i)) }, labEvents };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, Object.assign({ hit: { crit_chance_bp: 0 }, technical: { max_time_units: o.until || 800 } }, o.override || {})), seed: o.seed || 1 });
  let st = b.advance(); while (st.status === 'decision') { b.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: st.request.options[0].targets[0] }); st = b.advance(); }
  return { b, ev: b.events(), st };
}
const st = (at, holder, kind, owner, params) => ({ at, op: 'status', actor: holder, kind, owner, params: params || {} });
const opsAt = (at, actor, target, ops) => ({ at, op: 'ops', actor, target, ops });
const basicAt = (at, actor, target) => opsAt(at, actor, target, [{ op: 'attack', hits: [{ basic: true }] }]);
const dmgOn = (ev, id) => ev.filter(e => e.type === 'damage' && e.target === id);
const at = e => e.t / 1000;

/* ---------- Burn (spec §4.2: 0.25A per tick ×3; strongest potency, duration max; D-005, D-010) ---------- */
{ const { ev } = lab([st(50, 'B1', 'burn', 'A1', { coefPm: 250 })]);
  const d = dmgOn(ev, 'B1');
  eq(d.map(e => [at(e), e.actual, e.actor, e.source, e.direct]), [[150, 17, 'A1', 'status', false], [250, 17, 'A1', 'status', false], [350, 17, 'A1', 'status', false]], 'Burn 0.25A: ticks 100 after application at 150/250/350, 25 raw → 17 each, non-direct, owner A1');
  const exp = ev.find(e => e.type === 'status_expire' && e.status === 'burn'), last = d[2];
  ok(exp && at(exp) === 350 && exp.seq > last.seq, 'the final tick at the expiry timestamp resolves before the expiry (D-005)');
  ok(ev.filter(e => e.type === 'root_open' && e.kind === 'tick').length === 3, 'each tick activation is its own root (D-003)'); }
{ const { ev } = lab([st(50, 'B1', 'burn', 'A1', { coefPm: 250 }), st(100, 'B1', 'burn', 'A1', { potency: 10000 })]);
  const d = dmgOn(ev, 'B1'), ex = ev.find(e => e.type === 'status_expire' && e.status === 'burn');
  // 2026-12-09 (D-061, Q12): the nominal duration is still max(350, 400) = 400, but the effect ends after its last tick (350)
  ok(d.length === 3 && d.every(e => e.actual === 17) && at(ex) === 350, 'weaker Burn re-applied at 100: potency 25 kept, nominal duration max(350, 400) = 400, ticks still 150/250/350; it ends after its last tick at 350 (D-061; was 400)'); }
{ const { ev } = lab([st(50, 'B1', 'burn', 'A1', { coefPm: 250 }), st(100, 'B1', 'burn', 'A2', { potency: 40000 })]);
  eq(dmgOn(ev, 'B1').map(e => [e.actual, e.actor]), [[27, 'A2'], [27, 'A2'], [27, 'A2']], 'stronger Burn takes over potency AND ownership (40 raw → 27, owner A2)'); }

/* ---------- Poison (0.10A per stack ×4; stacks add; shared duration refreshed to full; per-source packets) ---------- */
{ const { ev } = lab([st(10, 'B1', 'poison', 'A1', { coefPm: 100, stacks: 2 }), st(160, 'B1', 'poison', 'A2', { coefPm: 100, stacks: 1 })]);
  eq(dmgOn(ev, 'B1').map(e => [at(e), e.actor, e.actual]), [[110, 'A1', 13], [210, 'A1', 13], [210, 'A2', 7], [310, 'A1', 13], [310, 'A2', 7], [410, 'A1', 13], [410, 'A2', 7], [510, 'A1', 13], [510, 'A2', 7]],
    'Poison: one packet per source (A1 2 stacks = 20 raw → 13, A2 1 stack = 10 raw → 7); the stack at 160 refreshes the duration to 560 → ticks to 510'); }
{ const { ev } = lab([st(10, 'B1', 'poison', 'A1', { coefPm: 100, stacks: 25 })]);
  const s = ev.find(e => e.status === 'poison' && (e.type === 'status_apply' || e.type === 'status_stack'));
  ok(s.stacks === 20 && s.dropped === 5, 'Poison caps at 20 stacks; the newest excess (5) is dropped'); }

/* ---------- Bleed (pool 0.35A; tick raw pool then halve; owner shares by largest remainder) ---------- */
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { coefPm: 350 })]);
  eq(dmgOn(ev, 'B1').map(e => e.actual), [35, 17, 8, 4, 2, 1].map(r => vsD(r * 1000)), 'Bleed 35: raw 35 → 17 → 8 → 4 → 2 → 1 (floor halving) = 23/11/5/3/1/1');
  ok(ev.some(e => e.type === 'status_remove' && e.status === 'bleed' && e.reason === 'depleted'), 'the pool is removed when it reaches 0'); }
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { coefPm: 350 }), st(0, 'B1', 'bleed', 'A2', { coefPm: 150 })]);
  const d = dmgOn(ev, 'B1');
  eq(d.slice(0, 4).map(e => [e.actor, e.raw_milli]), [['A1', 35000], ['A2', 15000], ['A1', 18000], ['A2', 7000]], 'two owners: pool 50 (35 + 15) → 25, split 17.5 / 7.5 → largest remainder, tie to the earlier share: 18 / 7'); }
{ const { ev } = lab([st(0, 'B1', 'bleed', 'A1', { potency: 3000000 })], { actors: { B1: { stats: { speed: 1, hp: 600 } } } });
  ok(ev.find(e => e.type === 'status_apply' && e.status === 'bleed').added === 1800, 'Bleed pool caps at 3 × max HP (3,000 → 1,800 for 600 HP)'); }

/* ---------- Shock (3 pulses × 0.08A per tick ×3; pulses are damage events, not hits) ---------- */
{ const { ev } = lab([st(0, 'B1', 'shock', 'A1', { coefPm: 80 })]);
  const d = dmgOn(ev, 'B1');
  ok(d.length === 9 && d.every(e => e.actual === 5 && e.source === 'pulse' && !e.direct) && !ev.some(e => e.type === 'hit'), 'Shock: 3 ticks × 3 pulses of 8 raw → 5 each; no hit events'); }

/* ---------- Regeneration, healing, overheal, Decay ---------- */
{ const { ev } = lab([st(0, 'B1', 'regen', 'B2', { coefPm: 250 })], { actors: { B1: { stats: { speed: 1, hp: 100000 }, hp: 99900 } } });
  eq(ev.filter(e => e.type === 'heal' && e.target === 'B1').map(e => [at(e), e.actual, e.actor]), [[100, 25, 'B2'], [200, 25, 'B2'], [300, 25, 'B2']], 'Regeneration 0.25A heals 25 at 100/200/300 (owner B2)'); }
{ const { ev } = lab([st(0, 'B1', 'decay', 'A1'), st(0, 'B1', 'regen', 'B2', { coefPm: 250 })], { actors: { B1: { stats: { speed: 1, hp: 100000 }, hp: 99000 } } });
  eq(ev.filter(e => e.type === 'heal' && e.target === 'B1').map(e => e.actual), [18, 18, 25], 'Decay ×0.70 until 200: 17.5 → 18 at 100 and at 200 (the tick precedes the expiry), 25 at 300'); }
{ const { ev } = lab([opsAt(10, 'B2', 'B1', [{ op: 'heal', magnitude: 'ordinary', to: 'target' }]), opsAt(20, 'B2', 'B1', [{ op: 'heal', magnitude: 'ordinary', to: 'target' }])], { actors: { B1: { stats: { speed: 1, hp: 600 }, hp: 580 } } });
  const h = ev.filter(e => ['heal', 'overheal'].includes(e.type) && e.target === 'B1').map(e => [at(e), e.type, e.actual != null ? e.actual : e.excess]);
  eq(h, [[10, 'heal', 20], [10, 'overheal', 40], [20, 'overheal', 60]], 'heal 0.6A at 580/600: actual 20 + overheal 40; at full HP: overheal 60 only (explicit event)'); }

/* ---------- Shields (oldest grant first; one absorb event per packet; break per exhausted grant; expiry ≠ break) ---------- */
{ const { ev } = lab([{ at: 10, op: 'shield', actor: 'B1', owner: 'B2', points: 60 }, basicAt(20, 'A1', 'B1'), basicAt(30, 'A1', 'B1')]);
  const ab = ev.filter(e => e.type === 'shield_absorb'), d = dmgOn(ev, 'B1');
  ok(ab[0].absorbed === 53 && !d.some(e => at(e) === 20) && ev.some(e => e.type === 'hit' && at(e) === 20), 'shield 60 absorbs a 53 basic hit fully: the hit still landed, no damage event');
  ok(ab[1].absorbed === 7 && ev.some(e => e.type === 'shield_break' && at(e) === 30 && e.owner === 'B2') && d[0].actual === 46 && d[0].absorbed === 7, 'second hit: 7 absorbed, the grant breaks (owner B2), 46 HP damage'); }
{ const { ev } = lab([{ at: 10, op: 'shield', actor: 'B1', owner: 'B2', points: 30 }, { at: 20, op: 'shield', actor: 'B1', owner: 'B3', points: 40 }, basicAt(30, 'A1', 'B1')]);
  const ab = ev.find(e => e.type === 'shield_absorb');
  eq(ab.grants.map(g => [g.owner, g.absorbed, g.consumed]), [['B2', 30, 30], ['B3', 23, 23]], 'two grants: the oldest (B2, 30) is exhausted first, then 23 from B3 — ONE absorb event with a per-grant breakdown (D-013)');
  eq(ev.filter(e => e.type === 'shield_break').map(e => e.owner), ['B2'], 'one break event, for the exhausted grant only'); }
{ const { ev } = lab([st(5, 'B1', 'corrosion', 'A1'), { at: 10, op: 'shield', actor: 'B1', owner: 'B1', points: 60 }, basicAt(20, 'A1', 'B1')]);
  const ab = ev.find(e => e.type === 'shield_absorb');
  ok(ab.absorbed === 48 && ab.grants[0].consumed === 60 && dmgOn(ev, 'B1')[0].actual === 5, 'Corrosion ×1.25: 60 points block floor(60/1.25) = 48 of 53; grant exhausted; 5 HP damage'); }
{ const { ev } = lab([{ at: 10, op: 'shield', actor: 'B1', points: 500 }, { at: 20, op: 'shield', actor: 'B1', points: 200 }, { at: 30, op: 'shield', actor: 'B1', points: 50 }], { actors: { B1: { stats: { speed: 1, hp: 600 } } } });
  const g = ev.filter(e => e.type === 'shield_gain');
  ok(g[1].actual === 100 && g[1].overflow === 100 && g.length === 2 && ev.some(e => e.type === 'shield_overflow' && e.amount === 50), 'shield cap = 100 % max HP: 200 → 100 stored + 100 overflow; at the cap no shield_gain, only an overflow event'); }
{ const { ev } = lab([{ at: 10, op: 'shield', actor: 'B1', owner: 'B2', points: 60 }]);
  ok(ev.some(e => e.type === 'shield_expire' && at(e) === 310) && !ev.some(e => e.type === 'shield_break'), 'a shield grant expires after 300 units — expiry is not a break'); }

/* ---------- Barrier, Guard, interception, reflection ---------- */
{ const { ev } = lab([opsAt(10, 'B2', 'B1', [{ op: 'barrier', charges: 1, to: 'target' }, { op: 'barrier', charges: 1, to: 'target' }, { op: 'barrier', charges: 1, to: 'target' }]), basicAt(20, 'A1', 'B1'), st(30, 'B1', 'burn', 'A1', { coefPm: 250 })]);
  ok(ev.filter(e => e.type === 'barrier_gain').map(e => e.added).join() === '1,1', 'Barrier caps at 2 charges (the third grant adds nothing)');
  const bb = ev.find(e => e.type === 'barrier_block');
  ok(bb && bb.prevented === 53 && ev.some(e => e.type === 'hit' && at(e) === 20) && !ev.some(e => e.type === 'shield_absorb') && !dmgOn(ev, 'B1').some(e => at(e) === 20), 'Barrier prevents the whole direct hit (the hit still landed; no absorb, no damage)');
  ok(dmgOn(ev, 'B1').filter(e => e.source === 'status').length === 3, 'Barrier never blocks status damage (Burn still ticks 3 times)'); }
{ const { ev } = lab([st(5, 'B1', 'guard', 'B1'), basicAt(10, 'A1', 'B1'), st(20, 'B1', 'burn', 'A1', { coefPm: 250 })]);
  const d = dmgOn(ev, 'B1');
  ok(d[0].actual === vsD(80000, 100, [7500]) && d[0].actual === 40 && d[1].actual === 17, 'Guard −25 % applies to direct damage only: basic 53.3 × 0.75 = 40; Burn tick stays 17'); }
{ const { ev } = lab([opsAt(5, 'B2', 'B1', [{ op: 'status', kind: 'interception', to: 'target' }]), basicAt(10, 'A1', 'B1'), basicAt(20, 'A1', 'B1'),
    opsAt(30, 'B2', 'B1', [{ op: 'status', kind: 'interception', to: 'target' }]), opsAt(40, 'A1', null, [{ op: 'attack', hits: [{ magnitude: 'ordinary', type: 'physical' }] }])]);
  const ic = ev.filter(e => e.type === 'intercept');
  ok(ic.length === 1 && ic[0].actor === 'B2' && dmgOn(ev, 'B2')[0].actual === 53 && at(dmgOn(ev, 'B1')[0]) === 20, 'interception redirects one direct single-target hit to the protector (B2 takes 53); the charge is used up; the next hit lands on B1'); }
{ const b = lab([opsAt(5, 'B2', 'B1', [{ op: 'status', kind: 'interception', to: 'target' }]), opsAt(10, 'A1', null, [{ op: 'attack', hits: [{ magnitude: 'ordinary', type: 'physical' }] }])]);
  ok(!b.ev.some(e => e.type === 'intercept'), 'an attack op without a single chosen target (AoE-style) is never intercepted'); }
{ const { ev } = lab([st(5, 'B1', 'reflect', 'B1'), basicAt(10, 'A1', 'B1')]);
  const r = ev.find(e => e.type === 'reaction' && e.def === 'sys.reflect'), back = dmgOn(ev, 'A1')[0];
  ok(r && r.actor === 'B1' && r.cost === 1 && back.actual === vsD(53 * 250) && back.actual === 9 && back.source === 'reflected' && !back.direct, 'reflection: a paid B-side reaction returns 25 % of the actual 53 HP loss (13.25 raw → 9), non-direct');
  ok(ev.filter(e => e.type === 'reaction').length === 1, 'reflected damage is not a direct hit, so it is not reflected back again'); }

/* ---------- recoil and simultaneous defeat → draw (D-037) ---------- */
{ const sc = { teams: { A: [{ stats: { hp: 50 }, actions: ['lab.reckless'] }], B: [{ stats: { hp: 50, speed: 1 } }] } };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, { hit: { crit_chance_bp: 0 } }), seed: 1 });
  let s = b.advance(); b.decide({ action: 'lab.reckless', targets: ['B1'] }); s = b.advance();
  const ev = b.events();
  ok(s.outcome.type === 'draw' && s.outcome.reason === 'mutual_defeat' && ev.filter(e => e.type === 'defeat').map(e => e.actor).join() === 'B1,A1',
    'recoil: heavy 2.0A kills B1 (133), recoil 1.4A on the attacker (93) kills A1 in the same root → draw (mutual defeat)'); }

/* ---------- buffs, debuffs, marks (strongest live instance; Strength changes A once; Exposure at application) ---------- */
{ const { ev } = lab([st(5, 'A1', 'strength', 'A1'), basicAt(10, 'A1', 'B1'), st(15, 'A1', 'strength', 'A2'), basicAt(20, 'A1', 'B1')]);
  eq(dmgOn(ev, 'B1').map(e => e.actual), [67, 67], 'Strength +25 % A: 0.8 × 125 × 2/3 = 66.7 → 67; a second owner\'s Strength does not stack (strongest applies)'); }
{ const { ev } = lab([st(5, 'B1', 'fortification', 'B1'), basicAt(10, 'A1', 'B1'), st(15, 'B2', 'vulnerability', 'A1'), basicAt(20, 'A1', 'B2')]);
  ok(dmgOn(ev, 'B1')[0].actual === 49 && dmgOn(ev, 'B2')[0].actual === 64, 'Fortification +25 % D: 80 × 200/325 = 49.2 → 49; Vulnerability ×1.2: 64'); }
{ const { ev } = lab([st(5, 'B1', 'exposure', 'A1'), st(10, 'B1', 'burn', 'A1', { coefPm: 250 })]);
  ok(dmgOn(ev, 'B1')[0].actual === vsD(30000) && dmgOn(ev, 'B1')[0].actual === 20, 'Exposure +20 % status potency snapshotted at application: 30 raw → 20 per tick'); }
{ const { ev } = lab([st(5, 'B1', 'evasion', 'B1'), basicAt(10, 'A1', 'B1'), st(15, 'A1', 'precision', 'A1'), basicAt(20, 'A1', 'B1')], { seed: 3 });
  const ch = ev.filter(e => ['hit', 'avoided'].includes(e.type)).map(e => e.chance_bp);
  eq(ch, [8000, 9500], 'hit chance: Evasion +20 pp → 80 %; plus Precision +15 pp → 95 %'); }
{ const { ev } = lab([st(5, 'A1', 'empowerment', 'A1', { type: 'fire' }), basicAt(10, 'A1', 'B1'), basicAt(20, 'A1', 'B1'), st(25, 'A1', 'empowerment', 'A1', { type: 'fire' }), st(25, 'B2', 'resist', 'B2', { type: 'fire' }), basicAt(30, 'A1', 'B2')]);
  const d = dmgOn(ev, 'B1').map(e => e.actual);
  ok(d[0] === 73 && d[1] === 53, 'Empowerment adds a 0.30A fire component to the next hit (80 + 30 raw → 73) and is consumed (next hit 53)');
  ok(dmgOn(ev, 'B2')[0].actual === rhu(2 * (80 * 10000 + 30 * 8000), 3 * 10000), 'resistance applies per component type: 80 phys + 30 × 0.8 fire = 104 raw → 69');
  ok(ev.filter(e => e.type === 'hit' && at(e) === 10).length === 1, 'the extra component is not an extra hit event'); }
{ const { ev } = lab([st(5, 'B1', 'resist', 'B1', { type: 'fire' }), st(10, 'B1', 'burn', 'A1', { coefPm: 250 })]);
  ok(dmgOn(ev, 'B1')[0].actual === 13, 'fire resistance −20 % on Burn: 25 × 0.8 × 2/3 = 13.3 → 13'); }
{ const { ev } = lab([st(5, 'B1', 'hunt', 'A1'), basicAt(10, 'A1', 'B1'), basicAt(20, 'A1', 'B2')]);
  ok(dmgOn(ev, 'B1')[0].marked === true && dmgOn(ev, 'B2')[0].marked === false, 'damage events record the event-time mark state (Hunt by any owner counts, D-015)'); }

/* ---------- status manipulation: detonate, convert, spread, transfer, cleanse, dispel, extend ---------- */
{ const { ev } = lab([st(50, 'B1', 'burn', 'A1', { coefPm: 250 }), opsAt(200, 'A1', 'B1', [{ op: 'detonate', kind: 'burn', bp: 6000, to: 'target' }])]);
  const det = ev.find(e => e.type === 'detonate'), d = dmgOn(ev, 'B1');
  ok(det.budget === 50000 && det.released === 30000 && d.length === 2 && d[1].actual === 20 && d[1].source === 'detonation', 'detonate at 200: budget = 25 raw × 2 remaining ticks = 50; 60 % = 30 raw → 20; Burn removed, no further ticks'); }
{ const { ev } = lab([st(10, 'B1', 'poison', 'A1', { coefPm: 100, stacks: 2 }), opsAt(150, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]);
  const after = dmgOn(ev, 'B1').filter(e => at(e) > 150);
  eq(after.map(e => [at(e), e.status, e.actual]), [[250, 'burn', 8], [350, 'burn', 8], [450, 'burn', 8]], 'convert Poison (20 raw × 3 remaining ticks = 60) → 60 % = 36 → Burn 12 raw × 3 ticks → 8 each');
  ok(ev.some(e => e.type === 'status_remove' && e.status === 'poison' && e.reason === 'convert'), 'the converted Poison is removed (reason convert)'); }
{ const { ev } = lab([st(50, 'B1', 'burn', 'A1', { coefPm: 250 }), opsAt(100, 'A1', 'B1', [{ op: 'copy', kind: 'burn', from: 'target', to: 'all_enemies', potency_bp: 7500 }])]);
  eq(['B2', 'B3'].map(id => dmgOn(ev, id).map(e => [at(e), e.actual, e.actor])), [[[200, 13, 'A1'], [300, 13, 'A1']], [[200, 13, 'A1'], [300, 13, 'A1']]], 'spread Burn ×0.75 to 2 others: 18.75 raw → 13 (half up), copier owns it, remaining duration (to 350), first tick 100 after the copy'); }
{ const { ev } = lab([st(0, 'A1', 'burn', 'B1', { coefPm: 250 }), opsAt(100, 'A1', 'B2', [{ op: 'transfer', kind: 'burn', from: 'self', to: 'target' }])]);
  eq(dmgOn(ev, 'B2').map(e => [at(e), e.actual, e.actor]), [[200, 13, 'B1']], 'transfer ×0.75: 18.75 raw → 13, remaining 200 × 0.75 = 150 (ends 250), owner B1 kept'); }
{ const { ev, b } = lab([st(10, 'B1', 'burn', 'A1', { coefPm: 250 }), st(20, 'B1', 'vulnerability', 'A1'), st(20, 'B1', 'hunt', 'A1'), opsAt(30, 'B2', 'B1', [{ op: 'cleanse', n: 1, to: 'target' }]),
    st(40, 'B1', 'guard', 'B1'), st(50, 'B1', 'strength', 'B1'), opsAt(60, 'A1', 'B1', [{ op: 'dispel', n: 1, to: 'target' }])], { until: 70 });
  eq(ev.filter(e => e.type === 'status_remove').map(e => [e.status, e.reason]), [['burn', 'cleanse'], ['guard', 'dispel']], 'cleanse removes the oldest harmful effect (marks are not cleansed); dispel the oldest beneficial one');
  ok(b.view().actors.find(a => a.id === 'B1').effects.map(e => e.kind).sort().join() === 'hunt,strength,vulnerability', 'the other effects stay'); }
{ const { ev } = lab([st(50, 'B1', 'burn', 'A1', { coefPm: 250 }), opsAt(200, 'A1', 'B1', [{ op: 'extend', kind: 'burn', units: 100, to: 'target' }])]);
  eq(dmgOn(ev, 'B1').map(at), [150, 250, 350, 450], 'extend +100: one more tick (expiry 450)'); }
{ const { ev } = lab([st(50, 'B1', 'burn', 'A1', { coefPm: 250 }), opsAt(350, 'A1', 'B1', [{ op: 'status', kind: 'burn', coef_pm: 250, to: 'target' }])]);
  eq(dmgOn(ev, 'B1').map(at), [150, 250, 350, 450, 550, 650], 're-applying Burn after its final tick (same timestamp, before the expiry) re-arms ticking: 450/550/650'); }

/* ---------- 4B corrections (owner 4B gate; D-039 Poison copy/transfer/cap, D-040 conversion budget, D-043 shields) ---------- */
const rawOn = (ev, id, from = 0) => dmgOn(ev, id).filter(e => at(e) > from).map(e => [at(e), e.actor, e.raw_milli]);
{ // copy keeps the REMAINING duration: Poison 2 × 10 raw on B1 at 10 (expires 410); A2 copies at 300 → expires 410, one tick (400)
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { coefPm: 100, stacks: 2 }), opsAt(300, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1 }])]);
  const ap = ev.find(e => e.type === 'status_apply' && e.target === 'B2');
  ok(ap.expiresAt === U(400) && ap.stacks === 2, 'Poison copy at 300 keeps the remaining 110 units (nominal 410), not a fresh 400; it ends after its last eligible tick at 400 (D-061, 2026-12-09; was 410)');
  eq(dmgOn(ev, 'B2').map(e => [at(e), e.actor, e.actual]), [[400, 'A2', vsD(20000)]], 'the copy ticks once at 400 (copier A2 owns it; no free bonus tick before expiry 410)'); }
{ // copy into an EXISTING pool: the shared expiry becomes max(current, carried) — never a fresh full 400
  const { ev } = lab([st(0, 'B2', 'poison', 'A3', { coefPm: 100 }), st(250, 'B1', 'poison', 'A1', { coefPm: 100, stacks: 2 }), opsAt(300, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1 }])]);
  const s2 = ev.find(e => e.type === 'status_stack' && e.target === 'B2');
  ok(s2.expiresAt === U(600) && s2.added === 2 && s2.stacks === 3 && JSON.stringify(s2.cohorts.map(c => [c.expiresAt / 1000, c.stacks])) === '[[400,1],[600,2]]', 'existing pool on B2 (expires 400) + copy carrying 350 remaining → two cohorts: 1 stack to 400, 2 stacks to nominal 650 = last eligible tick 600 (D-061, 2026-12-09; was 650); never a fresh 700');
  eq(rawOn(ev, 'B2', 300), [[400, 'A3', 10000], [400, 'A2', 20000], [500, 'A2', 20000], [600, 'A2', 20000]], 'D-048 (supersedes the D-039 shared max): A3\'s own stack keeps its expiry 400 (last tick 400), the copied stacks keep theirs (650); old 100-cadence, one packet per source'); }
{ const { ev } = lab([st(200, 'B2', 'poison', 'A3', { coefPm: 100 }), st(30, 'B1', 'poison', 'A1', { coefPm: 100 }), opsAt(300, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1 }])]);
  ok(ev.find(e => e.type === 'status_stack' && e.target === 'B2').expiresAt === U(600), 'a SHORTER carried duration (B1 expires 430) never shortens the existing pool on B2 (stays 600)'); }
{ // mixed potencies: B1 carries 10 raw (A1) + 50 raw (A3); A2 copies at 30 with 75 % potency → stacks 7.5 + 37.5 raw, both owned by A2
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 10000 }), st(20, 'B1', 'poison', 'A3', { potency: 50000 }), opsAt(30, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1, potency_bp: 7500 }])]);
  const ap = ev.find(e => e.type === 'status_apply' && e.target === 'B2');
  eq(ap.potencies, [7500, 37500], 'mixed-potency copy keeps each stack\'s own potency × 75 % (7.5 / 37.5 raw), not the first stack\'s');
  eq(dmgOn(ev, 'B2').map(e => [at(e), e.actor, e.raw_milli, e.actual]), [[130, 'A2', 45000, vsD(45000)], [230, 'A2', 45000, vsD(45000)], [330, 'A2', 45000, vsD(45000)]],
    'copy owned by the copier A2: one packet 45 raw → 30 per tick; remaining duration 420 − 30 = 390 → expires 420 → ticks 130/230/330'); }
{ // transfer: 75 % potency AND duration, original owners kept per stack; Fluid Motion-style 100 % keeps both exactly
  const tr = extra => lab([st(10, 'A1', 'poison', 'B1', { potency: 10000 }), st(20, 'A1', 'poison', 'B3', { potency: 30000 }), opsAt(100, 'A1', 'B2', [Object.assign({ op: 'transfer', kind: 'poison', from: 'self', to: 'target' }, extra)])]).ev;
  let ev = tr({});
  ok(ev.find(e => e.type === 'status_apply' && e.target === 'B2').expiresAt === U(300), 'transfer ×0.75: remaining 420 − 100 = 320 → 240 → nominal 340, last tick 300 (D-061, 2026-12-09; was 340; not a fresh 400 → 500)');
  eq(rawOn(ev, 'B2'), [[200, 'B1', 7500], [200, 'B3', 22500], [300, 'B1', 7500], [300, 'B3', 22500]], 'transferred stacks keep their original owners B1/B3 at 75 % potency (7.5 / 22.5 raw); ticks 200/300');
  ok(ev.filter(e => e.status === 'poison' && e.target === 'B2' && /status_(apply|stack)/.test(e.type)).length === 1, 'one application event for the whole transferred pool');
  ev = tr({ ratio_bp: 10000 });
  eq(rawOn(ev, 'B2'), [[200, 'B1', 10000], [200, 'B3', 30000], [300, 'B1', 10000], [300, 'B3', 30000], [400, 'B1', 10000], [400, 'B3', 30000]], 'transfer at 100 % (future Fluid Motion exception): potency and remaining duration (to 420) unchanged'); }
{ const { ev } = lab([st(0, 'A1', 'bleed', 'B1', { potency: 5000 }), opsAt(50, 'A1', 'B2', [{ op: 'transfer', kind: 'bleed', from: 'self', to: 'target' }])]);
  eq(rawOn(ev, 'B2'), [[150, 'B1', 3000], [250, 'B1', 1000]], 'Bleed transfer: pool 5 × 75 % = 3.75 → 3 whole units (floor, never rounded up), owner kept; 3 → 1 → 0'); }
{ // zero-added capped reapplication: no refresh, no stack event (D-010/D-011)
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { coefPm: 100, stacks: 20 }), st(300, 'B1', 'poison', 'A1', { coefPm: 100 })]);
  const ig = ev.find(e => e.type === 'status_ignored');
  ok(ig && ig.reason === 'capped' && at(ig) === 300 && !ev.some(e => e.type === 'status_stack'), 'capped Poison re-applied at 300: status_ignored (capped), no stack event');
  eq(dmgOn(ev, 'B1').map(at), [110, 210, 310, 410], 'the shared duration is NOT refreshed (still expires 410; was 700 before the correction)'); }
{ // a paid reaction that would only add capped Poison is a no-op: skipped, not charged (D-011)
  const sc = actorsP => lab([st(5, 'B1', 'poison', 'A2', { coefPm: 100, stacks: 20 }), basicAt(20, 'A1', 'B1'), basicAt(30, 'A1', 'B2')], { actors: { A1: { stats: { speed: 1, hp: 100000 }, passives: ['lab.p.toxic_touch'] } } });
  const { ev, b } = sc();
  ok(ev.some(e => e.type === 'reaction_skip' && e.def === 'lab.p.toxic_touch' && e.reason === 'no_effect' && at(e) === 20), 'hit on the capped target: the Poison reaction is skipped as no_effect');
  ok(ev.some(e => e.type === 'status_apply' && e.status === 'poison' && e.target === 'B2' && at(e) === 30) && b.summary().chain.paid.A === 1, 'hit on B2 (room): the reaction applies 1 stack; team A paid exactly 1 activation in total'); }
{ // conversion keeps the finite raw budget exactly: tiny budget → nothing
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 1 }), opsAt(350, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]);
  const cv = ev.find(e => e.type === 'status_convert');
  ok(cv.budget === 1 && cv.total === 0 && !ev.some(e => e.status === 'burn') && dmgOn(ev, 'B1').every(e => at(e) < 350), 'convert a 1-milli budget (1 tick left): 60 % → 0 → no Burn, no packets (was 3 × 1 milli before)'); }
{ const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 8 }), opsAt(150, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]);
  const cv = ev.find(e => e.type === 'status_convert');
  ok(cv.budget === 24 && cv.total === 14, 'Poison 8 milli × 3 remaining ticks = 24 → 60 % = 14.4 → 14 milli (floor)');
  eq(rawOn(ev, 'B1', 150), [[250, 'A1', 5], [350, 'A1', 5], [450, 'A1', 4]], 'uneven split by largest remainder, residual to the EARLIEST ticks: 5 + 5 + 4 = 14 exactly (round(14/3) = 5 × 3 = 15 before)');
  ok(dmgOn(ev, 'B1').filter(e => at(e) > 150).every(e => e.actual === 1), 'final mitigated rounding is separate: each positive packet still deals the minimum 1 HP (D-034 rule, not part of the raw budget)'); }
{ const { ev } = lab([st(50, 'B1', 'burn', 'A1', { potency: 11001 }), opsAt(100, 'A1', 'B1', [{ op: 'convert', kind: 'burn', into: 'shock', to: 'target' }])]);
  const cv = ev.find(e => e.type === 'status_convert'), p = rawOn(ev, 'B1', 100);
  ok(cv.budget === 33003 && cv.total === 19801, 'Burn 11.001 raw × 3 = 33.003 → 60 % = 19.801 raw');
  eq(p.map(x => x[2]), [2201, 2200, 2200, 2200, 2200, 2200, 2200, 2200, 2200], 'Shock: 9 pulse packets, residual 1 milli on the first pulse; sum 19,801 exactly');
  eq([...new Set(p.map(x => x[0]))], [200, 300, 400], 'three ticks of three pulses at 200/300/400'); }
{ const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 8 }), opsAt(150, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }]), opsAt(260, 'A2', 'B1', [{ op: 'copy', kind: 'burn', from: 'target', to: 'all_enemies', count: 1 }])]);
  eq(rawOn(ev, 'B2'), [[360, 'A2', 5]], 'copying a converted Burn after its first tick carries the remaining schedule (5, 4) and duration (to 450): one tick of 5 at 360'); }
{ // mixed-type direct hit (physical basic + fire Empowerment component) → ONE packet typed by the hit's authored type → ONE reflection
  const { ev } = lab([st(5, 'B1', 'reflect', 'B1'), st(6, 'A1', 'empowerment', 'A1', { type: 'fire' }), basicAt(20, 'A1', 'B1')]);
  const hitD = dmgOn(ev, 'B1'), refl = ev.filter(e => e.type === 'damage' && e.source === 'reflected');
  ok(hitD.length === 1 && hitD[0].actual === rhu(110 * 200, 300) && hitD[0].damage_type === 'physical', 'mixed hit: raw 80 + 30 = 110 → 73, one damage event typed physical (the hit\'s authored type)');
  ok(refl.length === 1 && refl[0].target === 'A1' && refl[0].damage_type === 'physical' && refl[0].raw_milli === 18250 && refl[0].actual === vsD(18250), 'exactly one reflection packet: 25 % of 73 = 18.25 raw, physical, ordinary Defense → 12'); }
{ // shields: zero-capacity grant under Corrosion (1 point × 1/1.25 = 0.8 → 0)
  const { ev } = lab([st(5, 'B1', 'corrosion', 'A1'), { at: 10, op: 'shield', actor: 'B1', owner: 'B2', points: 1 }, basicAt(20, 'A1', 'B1')]);
  const br = ev.find(e => e.type === 'shield_break'), d = dmgOn(ev, 'B1');
  ok(!ev.some(e => e.type === 'shield_absorb') && br && br.actor === 'A1' && br.owner === 'B2' && br.absorbed === 0, '1-point shield under Corrosion: capacity 0 → exhausted by the hit with NO absorb event; break attributed to the attacker A1 (owner B2, absorbed 0)');
  ok(d[0].actual === 53 && d[0].absorbed === 0, 'the full 53 reaches HP'); }
{ const { ev } = lab([st(5, 'B1', 'corrosion', 'A1'), { at: 10, op: 'shield', actor: 'B1', owner: 'B2', points: 70 }, basicAt(20, 'A1', 'B1'), basicAt(30, 'A1', 'B1')]);
  const ab = ev.filter(e => e.type === 'shield_absorb');
  eq(ab.map(e => [e.absorbed, e.grants.map(g => [g.owner, g.absorbed, g.consumed]), e.remaining]), [[53, [['B2', 53, 67]], 3], [2, [['B2', 2, 3]], 0]],
    'Corrosion 1.25: 53 absorbed costs ceil(66.25) = 67 of 70 points; the 3 left absorb floor(2.4) = 2 and break');
  ok(dmgOn(ev, 'B1').map(e => e.actual).join() === '51' && ev.filter(e => e.type === 'shield_break').length === 1, 'second hit: 51 HP damage, one break'); }
{ const { ev } = lab([{ at: 10, op: 'shield', actor: 'B1', owner: 'B2', points: 7, eff_bp: 11500 }, { at: 20, op: 'damage', actor: 'B1', owner: 'A1', raw_milli: 10500 }]);
  const ab = ev.find(e => e.type === 'shield_absorb'), br = ev.find(e => e.type === 'shield_break');
  ok(ab && ab.absorbed === 7 && ab.grants[0].consumed === 7 && br && br.actor === 'A1' && br.absorbed === 7 && !dmgOn(ev, 'B1').length,
    'efficiency 115 %: a 7-point grant (capacity 8) absorbing 7 uses ceil(7 × 0.8696) = 7 points → that partial absorption empties it and now emits a break (was removed silently)'); }

/* ---------- D-052: effective stats come from the engine's own modifier source ---------- */
{ const { b } = lab([st(5, 'A1', 'strength', 'A1'), st(5, 'A1', 'haste', 'A1'), st(5, 'A1', 'fortification', 'A1'), st(5, 'A1', 'precision', 'A1')], { until: 50 });
  const x = b.view().actors.find(a => a.id === 'A1').stats;
  eq([x.attack.base, x.attack.effective, x.defense.effective, x.speed.base, x.speed.rate_bp, x.speed.effective], [100, 125, 125, 1, 12500, 1.25], 'Strength +25 % → Attack 125 (base 100); Fortification → Defense 125; Haste → rate 125 % (Speed 1 → 1.25)');
  ok(x.accuracy_bp === b._ctx.byId.A1.accuracyBp + 1500 && x.attack.bp === 12500, 'Precision adds to accuracy; the view returns the same bp the attack uses (ops.statMods)'); }

/* ---------- D-060 (supersedes the D-047 strongest-packet merge, 2026-12-09): a conversion ADDS its whole finite raw budget
   to the destination, aligned with the destination's cadence; ordinary Burn/Shock keep strongest-wins for their ordinary
   component only. Hand-worked from the owner's brief (P0: 60 % rate, 3 ticks; raw before mitigation). ---------- */
const refreshOf = (ev, id, kind) => ev.filter(e => e.type === 'status_refresh' && e.target === id && e.status === kind && e.merge === 'additive');
// per tick: [time, 'owner:raw owner:raw' (one packet per owner, in resolution order), total base raw of the tick]
// 2026-12-09 (D-065, supersedes the D-060 largest-contributor shortcut): each owner keeps its own packet within the one tick
const burnRaw = (ev, id, from) => { const d = dmgOn(ev, id).filter(e => e.status === 'burn' && at(e) > from), ts = [...new Set(d.map(at))];
  return ts.map(t => { const x = d.filter(e => at(e) === t); return [t, x.map(e => e.actor + ':' + e.raw_milli).join(' '), x.reduce((u, e) => u + e.raw_milli, 0)]; }); };
{ // brief example 1: existing Burn [100] with ONE tick left + Poison remaining raw 150 → 60 % = 90 = [30, 30, 30] → [130, 30, 30] = 190
  const { ev } = lab([st(50, 'B1', 'burn', 'A2', { potency: 100000 }), st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]);
  const cv = ev.find(e => e.type === 'status_convert'), m = refreshOf(ev, 'B1', 'burn')[0];
  ok(cv.budget === 150000 && cv.total === 90000 && !ev.some(e => e.status === 'poison' && e.type === 'status_tick' && at(e) > 260), 'Poison 75 raw × 2 remaining ticks (310, 410) = 150 → 60 % = 90; the Poison is consumed once (no further Poison tick)');
  eq(burnRaw(ev, 'B1', 260), [[350, 'A2:100000 A1:30000', 130000], [450, 'A1:30000', 30000], [550, 'A1:30000', 30000]], 'result [130, 30, 30] on the existing cadence (350/450/550) — NOT [100, 30, 30] and NOT [100, 100, 100]; at 350 A2 keeps its 100 and A1 its 30 as separate packets (D-065)');
  ok(burnRaw(ev, 'B1', 260).reduce((t, x) => t + x[2], 0) === 190000 && m && m.added === 90000 && m.expiresAt === U(550), 'total 190 = remaining 100 + converted 90 exactly; refresh reports +90; expiry = the last packet (550)');
  const tk = ev.filter(e => e.type === 'status_tick' && e.status === 'burn' && at(e) > 260);
  ok(tk.length === 3 && new Set(tk.map(e => e.root)).size === 3 && !ev.some(e => e.type === 'status_tick' && e.status === 'burn' && at(e) > 550), 'no extra tick, no extra root: three Burn ticks after the conversion, each its own root');
  const d350 = dmgOn(ev, 'B1').filter(e => e.status === 'burn' && at(e) === 350);
  ok(d350.length === 2 && d350.every(e => e.root === tk[0].root) && JSON.stringify(tk[0].owners) === '["A2","A1"]', 'the 350 tick is ONE activation (one tick event, one root) with two owner packets: ordinary owner A2 first, then A1'); }
{ // brief example 2: existing Burn [100, 100, 100] + 90 → [130, 130, 130] = 390
  const { ev } = lab([st(250, 'B1', 'burn', 'A2', { potency: 100000 }), st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]);
  eq(burnRaw(ev, 'B1', 260), [350, 450, 550].map(t => [t, 'A2:100000 A1:30000', 130000]), 'a STRONGER existing Burn still receives the full converted budget: [130, 130, 130] = 390 (was [100, 100, 100] under D-047); credit A2 100 / A1 30 per tick'); }
{ // weaker existing Burn (5 raw, one tick left) + [10, 10, 10] → [15, 10, 10]; the larger contributor owns each packet
  const { ev } = lab([st(50, 'B1', 'burn', 'A2', { potency: 5000 }), st(10, 'B1', 'poison', 'A1', { potency: 25000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]);
  eq(burnRaw(ev, 'B1', 260), [[350, 'A2:5000 A1:10000', 15000], [450, 'A1:10000', 10000], [550, 'A1:10000', 10000]], 'weaker existing: 5 (A2) + 10 (A1) at 350, then 10, 10 — nothing lost, each owner credited'); }
{ // fresh destination: normal first-tick scheduling (no immediate bonus tick)
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]);
  eq(burnRaw(ev, 'B1', 0), [360, 460, 560].map(t => [t, 'A1:30000', 30000]), 'no Burn before: [30, 30, 30] at 360/460/560 — first tick one interval after the conversion'); }
{ // repeated conversion onto a converted Burn: 90 + 180 → [90, 90, 90] = 270
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }]),
    st(270, 'B1', 'poison', 'A3', { potency: 75000 }), opsAt(280, 'A3', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]);
  const cv = ev.filter(e => e.type === 'status_convert');
  ok(cv.length === 2 && cv[1].budget === 300000 && cv[1].total === 180000, 'second Poison 75 raw × 4 ticks (370…670) = 300 → 60 % = 180 = [60, 60, 60]');
  eq(burnRaw(ev, 'B1', 0), [360, 460, 560].map(t => [t, 'A1:30000 A3:60000', 90000]), 'aligned with the existing cadence (360/460/560): 30 (A1) + 60 (A3) = 90 each; total 270 = 90 + 180'); }
{ // a partially consumed finite Burn meets another finite one: 30/20/10 after one tick + 15 × 3 (budgets 60 + 45 = 105)
  const { ev } = lab([st(0, 'B1', 'burn', 'A1', { schedule: [30000, 20000, 10000] }), st(150, 'B1', 'burn', 'A2', { schedule: [15000, 15000, 15000] })]);
  eq(rawOn(ev, 'B1').map(x => [x[0], x[1], x[2]]), [[100, 'A1', 30000], [200, 'A1', 20000], [200, 'A2', 15000], [300, 'A1', 10000], [300, 'A2', 15000], [400, 'A2', 15000]], '20 (A1) + 15 (A2), 10 (A1) + 15 (A2), 15 (A2): every raw milli kept (105), each owner its own packet'); }
{ // ordinary reapplication after a conversion: strongest-wins applies to the ORDINARY component only; finite packets stay
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 8 }), opsAt(150, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }]), st(260, 'B1', 'burn', 'A2', { coefPm: 250 })]);
  eq(rawOn(ev, 'B1', 150).map(x => [x[0], x[1], x[2]]), [[250, 'A1', 5], [350, 'A2', 25000], [350, 'A1', 5], [450, 'A2', 25000], [450, 'A1', 4], [550, 'A2', 25000]], 'ordinary Burn 25 × 3 (A2) onto the converted 5/5/4 after one tick: 25 + 5, 25 + 4, 25 — the converted milli are kept (A1\'s own packets), never promoted to the ordinary potency');
  const { ev: ev2 } = lab([st(50, 'B1', 'burn', 'A2', { potency: 100000 }), st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }]), st(300, 'B1', 'burn', 'A3', { potency: 50000 })]);
  eq(burnRaw(ev2, 'B1', 260), [350, 450, 550].map(t => [t, 'A2:100000 A1:30000', 130000]), 'a WEAKER ordinary Burn (50) onto [130, 30, 30]: the ordinary 100 keeps its potency and gains the longer duration (D-010 rule) → 100 + 30 each; the finite 30s are untouched'); }
{ // Shock: ordinary 8 × 3 pulses (A2) with one tick left + converted 2.2 × 3 pulses × 3 (A1): pulse by pulse, never more pulses
  const { ev } = lab([st(50, 'B1', 'shock', 'A2', { potency: 8000 }), st(10, 'B1', 'poison', 'A1', { potency: 16500 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'shock', to: 'target' }])]);
  const p = dmgOn(ev, 'B1').filter(e => e.status === 'shock' && at(e) > 260);
  eq([...new Set(p.map(at))].map(t => [t, p.filter(e => at(e) === t).map(e => [e.actor, e.raw_milli, e.pulse])]), [[350, [['A2', 8000, 0], ['A1', 2200, 0], ['A2', 8000, 1], ['A1', 2200, 1], ['A2', 8000, 2], ['A1', 2200, 2]]], [450, [['A1', 2200, 0], ['A1', 2200, 1], ['A1', 2200, 2]]], [550, [['A1', 2200, 0], ['A1', 2200, 1], ['A1', 2200, 2]]]],
    'Shock at 350: three pulse positions, each with one packet per owner (A2 8, A1 2.2) — never more pulse positions; then 2.2 × 3 twice; total 24 + 19.8 (D-065)'); }
{ // copy / transfer use the existing carried rules on BOTH components; carried finite packets are added at the recipient
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }]),
    st(300, 'B2', 'burn', 'A2', { potency: 100000 }), opsAt(310, 'B1', 'B2', [{ op: 'transfer', kind: 'burn', from: 'self', to: 'target', ratio_bp: 10000 }])]);
  eq(burnRaw(ev, 'B2', 300), [[400, 'A2:100000 A1:30000', 130000], [500, 'A2:100000 A1:30000', 130000], [600, 'A2:100000', 100000]], 'transfer (100 %) of [30, 30, 30] (A1, remaining to 560) onto B2\'s ordinary Burn 100 × 3 (400/500/600): 30 is ADDED at 400 and 500 and stays A1\'s (transfer keeps owners); the third packet would land at 600 > 560, outside the carried remaining time');
  ok(!burnRaw(ev, 'B1', 310).length, 'the transferred Burn left B1'); }

{ // D-065: the SAME owner's ordinary + converted contributions form ONE packet (aggregated per owner per tick)
  const { ev } = lab([st(50, 'B1', 'burn', 'A1', { potency: 100000 }), st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]);
  eq(burnRaw(ev, 'B1', 260), [[350, 'A1:130000', 130000], [450, 'A1:30000', 30000], [550, 'A1:30000', 30000]], 'A1 owns both the ordinary 100 and the converted 30 → one packet of 130 at 350'); }
{ // D-065 consequence: separate owner packets round separately (min 1 per positive packet) — not identical to one combined packet
  const { ev } = lab([st(0, 'B1', 'burn', 'A1', { schedule: [1000] }), st(0, 'B1', 'burn', 'A2', { schedule: [1000] })]);
  eq(dmgOn(ev, 'B1').filter(e => e.status === 'burn').map(e => [e.actor, e.raw_milli, e.actual]), [['A1', 1000, vsD(1000)], ['A2', 1000, vsD(1000)]], 'two owners × 1 raw: two packets of round(0.67) = 1 HP each = 2 HP (one combined 2-raw packet would deal round(1.33) = 1)');
  ok(vsD(1000) === 1 && vsD(2000) === 1, 'hand arithmetic: 1 raw → 1 HP, 2 raw → 1 HP at Defense 100'); }

{ // final tick vs reactions (Build 38 refinement): an event-provenance reaction to the LAST Burn tick still qualifies, but the
  // live status is already gone when it resolves (removed in the tick, before queued reactions)
  const { ev, b } = lab([st(250, 'B1', 'burn', 'A1', { potency: 25000, duration: 100 })], { until: 420, actors: { A1: { stats: { speed: 1, hp: 100000 }, passives: ['lab.p.burn_splash'] } } });
  const d = dmgOn(ev, 'B1').find(e => e.status === 'burn'), x = ev.find(e => e.type === 'status_expire' && e.status === 'burn'), r = ev.find(e => e.type === 'reaction' && e.def === 'lab.p.burn_splash');
  ok(d && at(d) === 350 && x && r && d.seq < x.seq && x.seq < r.seq && x.root === d.root && r.root === d.root, 'one-tick Burn at 350: damage → status_expire → the burn_splash reaction (it qualifies by the damage event\'s status, in the same root)');
  ok(!b._ctx.effects.find(b._ctx.byId.B1, 'burn').length, 'when that reaction resolved, B1 had no live Burn (live-status predicates see it gone)'); }
{ // final Poison cohort: pruned in its last tick before the holder's reaction to that tick
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 10000 }), st(20, 'B1', 'poison', 'A2', { stackList: [{ owner: 'A2', potency: 10000, dur: 100 }] })], { until: 300, actors: { B1: { stats: { speed: 1, hp: 100000 }, passives: ['lab.p.ping'] } } });
  const se = ev.find(e => e.type === 'status_stack_expire' && e.target === 'B1'), d = dmgOn(ev, 'B1').filter(e => at(e) === 110), r = ev.filter(e => e.type === 'reaction' && e.def === 'lab.p.ping' && at(e) === 110);
  ok(se && at(se) === 110 && se.expired === 1 && d.length === 2 && r.length >= 1 && d.every(x => x.seq < se.seq) && r.every(x => x.seq > se.seq), 'the carried cohort (nominal 120) ticks at 110 and is pruned in that tick, before the ping reactions to those packets');
  ok(!ev.some(e => e.target === 'B1' && e.actor === 'A2' && e.type === 'damage' && at(e) > 110), 'A2\'s cohort deals nothing afterwards'); }

/* ---------- D-062 (option C, 2026-12-09): an explicit extension of a functional finite / mixed Burn/Shock adds whole ticks that
   repeat its FINAL remaining tick (same components and owners); a part of an interval adds nothing ---------- */
const mixed = [st(50, 'B1', 'burn', 'A2', { potency: 100000 }), st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])]; // [130, 30, 30] at 350/450/550
const ext = (t, units) => opsAt(t, 'A3', 'B1', [{ op: 'extend', kind: 'burn', units, to: 'target' }]);
{ const { ev } = lab([...mixed, ext(300, 200)]);
  eq(burnRaw(ev, 'B1', 260), [[350, 'A2:100000 A1:30000', 130000], [450, 'A1:30000', 30000], [550, 'A1:30000', 30000], [650, 'A1:30000', 30000], [750, 'A1:30000', 30000]], 'brief example: [130, 30, 30] + 200 units → [130, 30, 30, 30, 30] (existing packets unchanged; the added ticks repeat the final 30, owner A1)');
  const x = ev.find(e => e.type === 'status_extend');
  ok(burnRaw(ev, 'B1', 260).reduce((t, p) => t + p[2], 0) === 250000 && x && x.ticks === 2 && x.expiresAt === U(750), 'total 190 → 250; status_extend reports +2 ticks, end 750'); }
{ const { ev } = lab([...mixed, ext(360, 100)]);
  eq(burnRaw(ev, 'B1', 360).map(p => p[2]), [30000, 30000, 30000], 'after the 130 tick resolved (partial consumption), +100 → [30, 30] + 30'); }
{ const { ev } = lab([...mixed, ext(300, 100), ext(310, 100)]);
  eq(burnRaw(ev, 'B1', 260).map(p => p[2]), [130000, 30000, 30000, 30000, 30000], 'two legitimate extensions of 100 keep continuing the terminal potency (intended synergy)'); }
{ const { ev } = lab([st(250, 'B1', 'burn', 'A2', { potency: 100000 }), st(10, 'B1', 'poison', 'A1', { potency: 75000 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }]), ext(300, 100)]);
  eq(burnRaw(ev, 'B1', 260), [350, 450, 550, 650].map(t => [t, 'A2:100000 A1:30000', 130000]), 'terminal tick = ordinary 100 (A2) + finite 30 (A1): the added tick repeats that composition with both owners — A2 100 + A1 30'); }
{ const { ev } = lab([...mixed, ext(300, 50)]);
  ok(ev.some(e => e.type === 'status_ignored' && e.reason === 'partial_tick' && e.status === 'burn') && !ev.some(e => e.type === 'status_extend'), 'an extension shorter than one interval (50) adds no tick and no empty tail (status_ignored partial_tick)');
  eq(burnRaw(ev, 'B1', 260).map(p => p[2]), [130000, 30000, 30000], 'packets unchanged'); }
{ // Shock: converted pulses (A1) extend by repeating the final pulse list — never more pulses per tick
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 16500 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'shock', to: 'target' }]), opsAt(300, 'A3', 'B1', [{ op: 'extend', kind: 'shock', units: 100, to: 'target' }])]);
  const p = dmgOn(ev, 'B1').filter(e => e.status === 'shock');
  eq([...new Set(p.map(at))].map(t => [t, p.filter(e => at(e) === t).map(e => e.actor + ':' + e.raw_milli).join(' ')]), [[360, 'A1:2200 A1:2200 A1:2200'], [460, 'A1:2200 A1:2200 A1:2200'], [560, 'A1:2200 A1:2200 A1:2200'], [660, 'A1:2200 A1:2200 A1:2200']], 'Shock 19.8 = 9 × 2.2 at 360/460/560 + 100 → a fourth tick of 3 × 2.2 (A1)');
  const { ev: ev2 } = lab([st(250, 'B1', 'shock', 'A2', { potency: 8000 }), st(10, 'B1', 'poison', 'A1', { potency: 16500 }), opsAt(260, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'shock', to: 'target' }]), opsAt(300, 'A3', 'B1', [{ op: 'extend', kind: 'shock', units: 100, to: 'target' }])]);
  const q = dmgOn(ev2, 'B1').filter(e => e.status === 'shock' && at(e) > 260);
  eq([...new Set(q.map(at))].map(t => [t, q.filter(e => at(e) === t).map(e => e.actor + ':' + e.raw_milli).join(' ')]), [350, 450, 550, 650].map(t => [t, 'A2:8000 A1:2200 A2:8000 A1:2200 A2:8000 A1:2200']), 'mixed Shock 8 (A2) + 2.2 (A1) per pulse: the added tick keeps three pulse positions with both owners (composition kept, not a summed potency multiplied across pulses)'); }
{ // Poison extension still moves EACH cohort (D-048); ordinary Burn extension still adds ordinary ticks (above)
  const { ev } = lab([st(0, 'B1', 'poison', 'A1', { potency: 10000 }), st(40, 'B1', 'poison', 'A2', { stackList: [{ owner: 'A2', potency: 10000, dur: 150 }] }), opsAt(50, 'A3', 'B1', [{ op: 'extend', kind: 'poison', units: 100, to: 'target' }])]);
  eq(rawOn(ev, 'B1').map(x => [x[0], x[1]]), [[100, 'A1'], [100, 'A2'], [200, 'A1'], [200, 'A2'], [300, 'A1'], [400, 'A1'], [500, 'A1']], 'Poison +100: the ordinary cohort 400 → 500, the carried one nominal 190 → 290 (last tick 200); no shared expiry'); }

/* ---------- D-057: functional-status principle — an exhausted effect never lingers, is never copied, transferred, extended,
   detonated or converted; conditional effects waiting for their trigger and zero intermediate packets are NOT exhaustion ---------- */
{ // 2026-12-09: D-062 (option C) supersedes the D-057 refusal of extension; the exhausted-effect principle is unchanged
  const conv = [st(10, 'B1', 'poison', 'A1', { potency: 8 }), opsAt(150, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }])];
  const { ev } = lab([...conv, opsAt(460, 'A2', 'B1', [{ op: 'copy', kind: 'burn', from: 'target', to: 'all_enemies', count: 1 }]), opsAt(470, 'B1', 'B2', [{ op: 'transfer', kind: 'burn', from: 'self', to: 'target', ratio_bp: 10000 }]), opsAt(480, 'A2', 'B1', [{ op: 'detonate', kind: 'burn', to: 'target' }]), opsAt(490, 'A2', 'B1', [{ op: 'extend', kind: 'burn', units: 200, to: 'target' }])]);
  eq(rawOn(ev, 'B1', 150), [[250, 'A1', 5], [350, 'A1', 5], [450, 'A1', 4]], 'the converted Burn keeps exactly its 5 + 5 + 4 raw');
  const ex = ev.find(e => e.type === 'status_expire' && e.status === 'burn' && e.target === 'B1'), last = dmgOn(ev, 'B1').filter(e => e.status === 'burn').pop();
  ok(ex && at(ex) === 450 && ex.seq > last.seq && ex.root === last.root, 'it pops its last packet at 450 and disappears in that same tick root (after the damage)');
  ok(!ev.some(e => e.target === 'B2' && e.status === 'burn') && !ev.some(e => e.type === 'detonate' || e.type === 'status_extend') && !ev.some(e => e.status === 'burn' && at(e) > 450), 'afterwards nothing can copy, transfer, detonate, extend or revive it (it no longer exists): no Burn on B2, no detonation, no extension'); }
{ const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 8 }), opsAt(150, 'A1', 'B1', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }]), opsAt(260, 'B1', 'B2', [{ op: 'transfer', kind: 'burn', from: 'self', to: 'target', ratio_bp: 10000 }])]);
  eq(rawOn(ev, 'B2'), [[360, 'A1', 5]], 'transfer after the first tick: remaining duration 190 fits one tick on the recipient → packet 5 at 360');
  ok(ev.some(e => e.type === 'status_expire' && e.target === 'B2' && e.status === 'burn' && at(e) === 360), 'the transferred finite Burn ends with its last packet (360), not at 450 with nothing left'); }
{ const { ev } = lab([st(0, 'B1', 'burn', 'A1', { schedule: [10000, 0, 0] }), st(0, 'B2', 'burn', 'A1', { schedule: [0, 0] })]);
  eq(rawOn(ev, 'B1'), [[100, 'A1', 10000]], 'trailing zero packets are dropped: schedule 10 / 0 / 0 → one packet at 100');
  ok(ev.some(e => e.type === 'status_expire' && e.target === 'B1' && at(e) === 100) && !ev.some(e => e.type === 'status_tick' && e.target === 'B1' && at(e) > 100), 'it ends at 100: no empty ticks at 200/300');
  ok(ev.some(e => e.type === 'status_ignored' && e.target === 'B2' && e.reason === 'empty') && !ev.some(e => e.target === 'B2' && e.type === 'status_apply'), 'an all-zero schedule is declined (status_ignored empty); no instance is created'); }
{ const { ev, b } = lab([st(0, 'B1', 'burn', 'A1', { schedule: [0, 30000] }), opsAt(150, 'A2', 'B1', [{ op: 'detonate', kind: 'burn', bp: 10000, to: 'target' }])]);
  ok(ev.some(e => e.type === 'status_tick' && e.target === 'B1' && at(e) === 100) && !dmgOn(ev, 'B1').some(e => at(e) === 100), 'a zero intermediate packet is a real tick with no damage (100) …');
  const d = ev.find(e => e.type === 'detonate');
  ok(d && d.budget === 30000 && d.released === 30000 && dmgOn(ev, 'B1').find(e => e.source === 'detonation').actual === vsD(30000), '… and NOT exhaustion: the later 30 raw packet is still detonated at 150 (budget 30 → 20 HP)');
  const { b: b2 } = lab([st(0, 'B1', 'burn', 'A1', { schedule: [0, 5000] })], { until: 150 });
  ok(b2._ctx.effects.functional(b2._ctx.effects.find(b2._ctx.byId.B1, 'burn')[0]), 'functional(): after the zero packet at 100, the Burn with its future positive packet (200) is still functional'); }
{ // ordinary Burn: extension still adds ticks at the ordinary potency
  const { ev } = lab([st(50, 'B1', 'burn', 'A1', { coefPm: 250 }), opsAt(60, 'A1', 'B1', [{ op: 'extend', kind: 'burn', units: 100, to: 'target' }])]);
  eq(dmgOn(ev, 'B1').map(e => [at(e), e.actual]), [[150, 17], [250, 17], [350, 17], [450, 17]], 'ordinary Burn 25 raw extended by 100: a fourth ordinary tick at 450 (17 each)'); }
{ // Q12 closed (D-061, 2026-12-09; supersedes the kept tail): an ordinary Burn refreshed to a nominal 400 ends after its last tick (350)
  const base = [st(50, 'B1', 'burn', 'A1', { coefPm: 250 }), st(100, 'B1', 'burn', 'A1', { potency: 10000 })];
  const { ev, b } = lab([...base, opsAt(370, 'A2', 'B1', [{ op: 'detonate', kind: 'burn', to: 'target' }, { op: 'copy', kind: 'burn', from: 'target', to: 'all_enemies', count: 1 }])], { until: 380 });
  const ex = ev.filter(e => (e.type === 'status_expire' || e.type === 'status_remove') && e.status === 'burn');
  ok(ex.length === 1 && ex[0].type === 'status_expire' && at(ex[0]) === 350, 'one expiry event, at 350 (after the final tick), not at the nominal 400; no second (stale) expiry');
  ok(!ev.some(e => e.type === 'detonate' || e.type === 'effect_skipped') && !ev.some(e => e.status === 'burn' && e.target !== 'B1'), 'in the former tail (370) there is no Burn to detonate or copy');
  ok(!b.view().actors.find(a => a.id === 'B1').effects.some(e => e.kind === 'burn'), 'the snapshot at 380 shows no Burn (no phantom tail)'); }
{ // Q12: a duration that is not a whole number of intervals adds no extra tick; a shield-absorbed (mitigated) tick is still a real tick
  const { ev } = lab([st(50, 'B1', 'burn', 'A1', { coefPm: 250, duration: 330 }), { at: 140, op: 'shield', actor: 'B1', owner: 'B2', points: 17 }]);
  eq(ev.filter(e => e.type === 'status_tick' && e.status === 'burn').map(at), [150, 250, 350], 'duration 330 from 50: ticks 150/250/350 only (nominal end 380, no fill-in tick)');
  ok(ev.some(e => e.type === 'shield_absorb' && e.target === 'B1' && at(e) === 150 && e.absorbed === 17) && dmgOn(ev, 'B1').filter(e => e.status === 'burn').map(e => [at(e), e.actual]).join('|') === '250,17|350,17', 'the first tick (17) is fully absorbed by the 17-point shield — no HP loss at 150 …');
  ok(ev.some(e => e.type === 'status_expire' && e.status === 'burn' && at(e) === 350), '… and the Burn still runs to its last tick (350): mitigation is not exhaustion'); }
{ // Q12 for periodic healing: Regen ends after its last tick even on a full-HP holder (the heal itself is the function)
  const { ev } = lab([st(50, 'B1', 'regen', 'B1', { potency: 10000 }), st(100, 'B1', 'regen', 'B1', { potency: 5000 })]);
  eq(ev.filter(e => e.type === 'status_tick' && e.status === 'regen').map(at), [150, 250, 350], 'Regen at full HP still ticks 150/250/350 (functional while scheduled)');
  ok(ev.some(e => e.type === 'status_expire' && e.status === 'regen' && at(e) === 350) && !ev.some(e => e.type === 'status_expire' && e.status === 'regen' && at(e) === 400), 'refreshed to a nominal 400, it ends after its last tick at 350'); }
{ // Q12 for Poison cohorts: each cohort ends at its own last eligible tick; the rest continue; the effect goes with the last one
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { potency: 10000 }), st(40, 'B1', 'poison', 'A2', { potency: 10000, stackList: [{ owner: 'A2', potency: 10000, dur: 150 }] })]);
  const se = ev.find(e => e.type === 'status_stack_expire' && e.target === 'B1');
  ok(se && at(se) === 110 && se.expired === 1 && se.stacks === 1, 'the carried stack (40 + 150 = nominal 190) ends after its last eligible tick 110 — in that tick root, before 190');
  eq(rawOn(ev, 'B1').map(x => [x[0], x[1]]), [[110, 'A1'], [110, 'A2'], [210, 'A1'], [310, 'A1'], [410, 'A1']], 'packets: both stacks at 110, then only the ordinary stack (A1) at 210/310/410');
  ok(ev.some(e => e.type === 'status_expire' && e.status === 'poison' && at(e) === 410), 'the effect ends with its last cohort at 410'); }
{ // conditional / protective effects waiting for their trigger stay functional
  const { b } = lab([st(0, 'B1', 'barrier', 'B1'), opsAt(0, 'B2', 'A1', [{ op: 'status', kind: 'taunt', to: 'target' }]), st(0, 'B3', 'guard', 'B3')], { until: 50 });
  const fx = b._ctx.effects, c = b._ctx.byId;
  ok(['B1:barrier', 'A1:taunt', 'B3:guard'].every(k => { const [id, kind] = k.split(':'); const e = fx.find(c[id], kind)[0]; return e && fx.functional(e); }), 'an untriggered Barrier, Taunt and Guard are functional (waiting for their trigger is not exhaustion)'); }

/* ---------- D-048 (Q9): carried Poison keeps its own remaining duration; D-049 (Q10): newest stacks first ---------- */
{ // owner's example: 8 stacks with 100 left + 4 copied stacks with 250 left → 8 expire after 100, 4 after 250
  const { ev, b } = lab([st(0, 'B2', 'poison', 'A3', { potency: 10000, stacks: 8 }), st(150, 'B1', 'poison', 'A1', { potency: 10000, stacks: 4 }), opsAt(300, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1 }])]);
  eq(rawOn(ev, 'B2', 300), [[400, 'A3', 80000], [400, 'A2', 40000], [500, 'A2', 40000]], 'B2: 8 own stacks (A3) tick to 400 only; 4 copied stacks (copier A2) tick at 400 and 500 (expire 550)');
  const se = ev.find(e => e.type === 'status_stack_expire' && e.target === 'B2');
  ok(se && at(se) === 400 && se.expired === 8 && se.stacks === 4 && ev.some(e => e.type === 'status_expire' && e.target === 'B2' && e.status === 'poison' && at(e) === 500), 'partial expiry at 400 (8 stacks), the effect ends with its last cohort\'s last tick at 500 (D-061, 2026-12-09; was 550)');
  const rec = b.record(); ok(E.sim.replay(rec, E.profile.resolve(P0, { hit: { crit_chance_bp: 0 }, technical: { max_time_units: 800 } })).ok, 'mixed-cohort battle replays to the same fingerprint'); }
{ // reverse: 8 stacks with 350 left + 4 copied with 100 left
  const { ev } = lab([st(250, 'B2', 'poison', 'A3', { potency: 10000, stacks: 8 }), st(0, 'B1', 'poison', 'A1', { potency: 10000, stacks: 4 }), opsAt(300, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1 }])]);
  eq(rawOn(ev, 'B2', 300), [[350, 'A3', 80000], [350, 'A2', 40000], [450, 'A3', 80000], [550, 'A3', 80000], [650, 'A3', 80000]], 'reverse: the copied 4 (to 400) stop after 350; the own 8 keep their 650'); }
{ // ordinary reapplication refreshes ONLY the ordinary cohort; repeated copy carries each stack's own remaining time; detonate budget per cohort
  const base = [st(0, 'B2', 'poison', 'A3', { potency: 10000, stacks: 8 }), st(150, 'B1', 'poison', 'A1', { potency: 10000, stacks: 4 }), opsAt(300, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1 }])];
  let { ev } = lab([...base, st(320, 'B2', 'poison', 'A3', { potency: 10000 })]);
  const stk = ev.find(e => e.type === 'status_stack' && e.target === 'B2' && at(e) === 320);
  eq(stk.cohorts.map(c => [c.expiresAt / 1000, c.stacks, c.carried]), [[500, 4, true], [700, 9, false]], 'ordinary stack at 320: the 9 ordinary stacks share the refreshed nominal 720 (last tick 700); the carried 4 keep nominal 550 (last tick 500) — D-061 shows the functional ends (2026-12-09; was 550 / 720)');
  ({ ev } = lab([...base, opsAt(320, 'A2', 'B2', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 2 }])]));
  const c3 = ev.find(e => e.type === 'status_apply' && e.target === 'B3' && e.status === 'poison');
  // 2026-12-09 (D-057): the 8 stacks with 80 units left could never tick on the recipient (first tick at 420 > 400), so they
  // are no longer carried as an empty cohort; cohort independence is checked with a pool whose cohorts can both tick below
  eq(c3.cohorts.map(c => [c.expiresAt / 1000, c.stacks]), [[520, 4]], 'copying the mixed pool again: the 8 stacks that could not tick on the recipient (80 left < 100) are not carried (D-057); the 4 keep nominal 550 = last tick 520 (D-061, 2026-12-09)');
  ({ ev } = lab([st(100, 'B2', 'poison', 'A3', { potency: 10000, stacks: 8 }), st(150, 'B1', 'poison', 'A1', { potency: 10000, stacks: 4 }), opsAt(300, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1 }]),
    opsAt(320, 'A2', 'B2', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 2 }])]));
  eq(ev.find(e => e.type === 'status_apply' && e.target === 'B3' && e.status === 'poison').cohorts.map(c => [c.expiresAt / 1000, c.stacks]), [[420, 8], [520, 4]], 'copying a mixed pool whose cohorts can both tick carries each stack\'s own remaining time (nominal 500 / 550 → last ticks 420 / 520 on B3\'s cadence; D-061, 2026-12-09: was shown as 500 / 550), not one maximum');
  ({ ev } = lab([...base, opsAt(320, 'A2', 'B2', [{ op: 'detonate', kind: 'poison', bp: 10000, to: 'target' }])]));
  ok(ev.find(e => e.type === 'detonate' && e.target === 'B2').budget === 8 * 10000 * 1 + 4 * 10000 * 2, 'remaining budget per cohort: 8 × 10 × 1 tick (400) + 4 × 10 × 2 ticks (400, 500) = 160 raw');
  ({ ev } = lab([...base, opsAt(320, 'B3', 'B2', [{ op: 'cleanse', n: 1, to: 'target' }])]));
  ok(ev.some(e => e.type === 'status_remove' && e.target === 'B2' && e.status === 'poison' && e.reason === 'cleanse') && !rawOn(ev, 'B2', 320).length, 'cleanse removes the whole mixed Poison pool'); }
{ // newest first: 4 stacks applied in one step (same timestamp, insertion order 10/20/30/40 raw); copying 50 % takes the 3rd and 4th
  const L4 = [1, 2, 3, 4].map(k => ({ owner: 'A1', potency: 10000 * k }));
  const { ev } = lab([st(10, 'B1', 'poison', 'A1', { stackList: L4 }), opsAt(30, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1, stacks_bp: 5000 }])]);
  eq(ev.find(e => e.type === 'status_apply' && e.target === 'B2').potencies, [30000, 40000], 'copy 50 % of 4 stacks → the two NEWEST (3rd, 4th: 30 and 40 raw), in their order');
  const { ev: ev2 } = lab([st(10, 'B1', 'poison', 'A1', { potency: 10000 }), st(20, 'B1', 'poison', 'A1', { potency: 20000 }), st(30, 'B1', 'poison', 'A1', { potency: 30000 }), opsAt(40, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1, stacks_bp: 3400 }])]);
  eq(ev2.find(e => e.type === 'status_apply' && e.target === 'B2').potency, 30000, '34 % of 3 → 1 stack (floor, min 1; rounding unchanged): the newest (30 raw)'); }
{ // recipient cap: 18 stacks + a 4-stack transfer (10/20/30/40) → room 2 → the newest two (30, 40) are accepted
  const L4 = [1, 2, 3, 4].map(k => ({ owner: 'B3', potency: 10000 * k }));
  const { ev } = lab([st(0, 'B2', 'poison', 'A3', { potency: 1000, stacks: 18 }), st(10, 'A1', 'poison', 'B3', { stackList: L4 }), opsAt(20, 'A1', 'B2', [{ op: 'transfer', kind: 'poison', from: 'self', to: 'target', ratio_bp: 10000 }])]);
  const s2 = ev.find(e => e.type === 'status_stack' && e.target === 'B2' && at(e) === 20);
  // 4C-A4 (R5, D-082): the transfer is TRANSACTIONAL — before, all four left A1 and the two the recipient could not take were
  // lost (status_stack dropped 2); now only the two accepted move and the two older stacks (10, 20) stay on A1
  ok(s2.added === 2 && s2.dropped === 0 && JSON.stringify(s2.potencies) === '[30000,40000]' && s2.stacks === 20, 'cap 20: room 2 → the two newest transferred stacks (30, 40 raw) join; owners kept (B3)');
  const tr = ev.find(e => e.type === 'status_transfer'), pr = ev.find(e => e.type === 'status_partial_remove' && e.target === 'A1');
  ok(tr && tr.accepted.stacks === 2 && tr.kept.stacks === 2 && tr.initiator === 'A1' && pr && pr.removed === 2 && pr.stacks === 2 && JSON.stringify(pr.cohorts.map(c => c.raw)) === '[30000]', 'R5: the source keeps the two rejected stacks (10 + 20 raw); the transfer reports accepted 2 / kept 2 and its initiator'); }


/* ---------- controls and timeline effects; control uptime (D3) ---------- */
{ const { b } = lab([st(0, 'B1', 'haste', 'B1')], { until: 300 }); const rc = b.events().filter(e => e.type === 'rate_change' && e.actor === 'B1').map(e => [at(e), e.rate_bp]);
  eq(rc, [[0, 12500], [200, 10000]], 'Haste effect: rate 125 % for 200 units, then back to 100 %'); }
{ const { b } = lab([st(50, 'B1', 'freeze', null), st(60, 'B2', 'stun', null)], { until: 300 });
  const s = b.summary().actors;
  ok(s.find(a => a.id === 'B1').controlTime.freeze === U(100), 'control uptime (D3): Freeze 100 units recorded');
  ok(b.view().actors.find(a => a.id === 'B2').stunPending, 'Stun stays pending until the next normal turn'); }
{ const sc = { teams: { A: [{ actions: ['lab.strike', 'lab.sweep', 'lab.jab'], energy: 10 }], B: [{ stats: { speed: 1 } }, { stats: { speed: 1 } }] }, labEvents: [st(10, 'A1', 'silence', 'B1')] };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0), seed: 1 }); const r = b.advance().request;
  ok(r.slot === 'turn' && r.options.filter(o => o.legal).map(o => o.action).join() === 'basic' && r.options.find(o => o.action === 'lab.jab').reason === 'silenced' && !b.decide({ action: 'lab.strike', targets: ['B1'] }).ok && !b.decide({ action: 'lab.jab', targets: ['B1'] }).ok, 'Silence: only the basic action is legal; the Quick Action jab is unavailable (silenced)');
  ok(b.decide({ action: 'basic', targets: ['B1'] }).ok && (q => q.t === r.t && q.complete && q.canEnd)(b.advance().request) && !b.events().some(e => e.type === 'turn_end' && e.actor === 'A1'), 'after the basic Main Action no legal Quick Action remains → the turn is complete but waits for End Turn (D-050)');
  ok(b.decide({ end: true }).ok && b.advance().request.t > r.t && b.events().filter(e => e.type === 'turn_end' && e.actor === 'A1').length === 1, 'End Turn ends it (one turn end)'); }
{ const sc = { teams: { A: [{ actions: ['lab.strike', 'lab.sweep'], energy: 10 }], B: [{ stats: { speed: 1 } }, { stats: { speed: 1 } }] }, labEvents: [opsAt(10, 'B2', 'A1', [{ op: 'status', kind: 'taunt', to: 'target' }])] };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0), seed: 1 }); let r = b.advance().request;
  ok(JSON.stringify(r.options.find(o => o.action === 'basic').targets) === '[["B2"]]' && JSON.stringify(r.options.find(o => o.action === 'lab.sweep').targets) === '[["B1","B2"]]', 'Taunt: single-target offensive choices must target the taunter; the all-enemy sweep is unaffected');
  b.decide({ action: 'basic', targets: ['B2'] }); r = b.advance().request;
  ok(b.events().some(e => e.type === 'taunt_consumed') && r.options.find(o => o.action === 'basic').targets.length === 2, 'the Taunt is consumed by that action; afterwards both enemies are legal again'); }
{ const { ev } = lab([st(5, 'B1', 'gauge_lock', 'B1'), opsAt(10, 'A1', 'B1', [{ op: 'gauge', delta: -25, to: 'target' }]), opsAt(20, 'A1', 'B2', [{ op: 'gauge', delta: -25, to: 'target' }])]);
  ok(ev.some(e => e.type === 'gauge_shift_blocked' && e.target === 'B1') && ev.some(e => e.type === 'gauge_shift' && e.target === 'B2'), 'gauge lock blocks external delays (B1), not others (B2)'); }

/* ---------- resources (0…cap, overflow lost, events only for positive change; transfer conserves) ---------- */
{ const { b, ev } = lab([opsAt(10, 'A1', null, [{ op: 'resource', name: 'charge', gain: 4, to: 'self' }, { op: 'resource', name: 'charge', gain: 4, to: 'self' }, { op: 'resource', name: 'charge', gain: 1, to: 'self' }, { op: 'spend', name: 'charge' }])], { until: 50 });
  eq(ev.filter(e => e.type.startsWith('resource')).map(e => [e.type, e.amount, e.value]), [['resource_gain', 4, 4], ['resource_gain', 2, 6], ['resource_spend', 3, 3]], 'Charge: +4, +4 → capped at 6 (2 lost), +1 at the cap → no event, spend default 3 → 3');
  ok(b.summary().actors[0].resourceOverflow === 3, 'overflow is counted (2 + 1)');
  const c = b._ctx, a1 = c.byId.A1, a2 = c.byId.A2; a2.res.charge = 4; const moved = c.ops.transferResource(a1, a2, 'charge', 5);
  ok(moved === 2 && a1.res.charge === 1 && a2.res.charge === 6, 'transfer moves min(requested 5, available 3, room 2) = 2; nothing is created or lost'); }

console.log(errors.length ? `\n${errors.length} PvE effect check(s) FAILED` : '\nall PvE effect checks passed');
process.exit(errors.length ? 1 : 0);
