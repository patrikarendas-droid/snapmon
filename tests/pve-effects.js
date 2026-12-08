// PvE engine Phase 4B — effects, statuses, healing, protection, buffs, controls, resources (src/pve/effects.js, ops.js).
// Every expected number is computed BY HAND in this file from the spec/profile (P0: A = D = 100, K = 200, so a non-direct
// packet of raw r deals roundHalfUp(r × 200/300)); the engine is never used to produce an expectation.
// Usage: node tests/pve-effects.js
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/pve/profiles/p0.json'), 'utf8'));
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
  ok(d.length === 3 && d.every(e => e.actual === 17) && at(ex) === 400, 'weaker Burn re-applied at 100: potency 25 kept, duration max(350, 400) = 400, ticks still 150/250/350 (next tick unchanged)'); }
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
  ok(ap.expiresAt === U(410) && ap.stacks === 2, 'Poison copy at 300 keeps the remaining 110 units (expires 410), not a fresh 400 (was 700 before the correction)');
  eq(dmgOn(ev, 'B2').map(e => [at(e), e.actor, e.actual]), [[400, 'A2', vsD(20000)]], 'the copy ticks once at 400 (copier A2 owns it; no free bonus tick before expiry 410)'); }
{ // copy into an EXISTING pool: the shared expiry becomes max(current, carried) — never a fresh full 400
  const { ev } = lab([st(0, 'B2', 'poison', 'A3', { coefPm: 100 }), st(250, 'B1', 'poison', 'A1', { coefPm: 100, stacks: 2 }), opsAt(300, 'A2', 'B1', [{ op: 'copy', kind: 'poison', from: 'target', to: 'all_enemies', count: 1 }])]);
  const s2 = ev.find(e => e.type === 'status_stack' && e.target === 'B2');
  ok(s2.expiresAt === U(650) && s2.added === 2 && s2.stacks === 3, 'existing pool on B2 (expires 400) + copy carrying 350 remaining (to 650) → shared expiry 650 = max(400, 650), not 700');
  eq(rawOn(ev, 'B2', 300), [[400, 'A3', 10000], [400, 'A2', 20000], [500, 'A3', 10000], [500, 'A2', 20000], [600, 'A3', 10000], [600, 'A2', 20000]], 'ticks continue on the old 100-cadence (400/500/600 ≤ 650), one packet per source'); }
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
  ok(ev.find(e => e.type === 'status_apply' && e.target === 'B2').expiresAt === U(340), 'transfer ×0.75: remaining 420 − 100 = 320 → 240 → expires 340 (not a fresh 400 → 500)');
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
  ok(b.decide({ action: 'basic', targets: ['B1'] }).ok && b.advance().request.t > r.t && b.events().filter(e => e.type === 'turn_end' && e.actor === 'A1').length === 1, 'after the basic Main Action no legal Quick Action remains → the turn ends by itself (no End Turn request)'); }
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
