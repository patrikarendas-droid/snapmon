// 4C-A4 (D-082 R3 / R4 / R5, D-083 Q10, D-084): effect-store fixes, hand-checked.
//   eligibility: the explicit copy / transfer / Relay matrix (approved kinds + flagged provisional ones); refusals are reported
//   magnitude: numeric buffs / debuffs copy and transfer with scaled MAGNITUDE and duration (additive bp; multiplier bp by their
//              distance from ×1.00)
//   transfer: transactional — acceptance first, the source keeps what is not accepted (Poison newest stacks, Bleed units, whole
//              instances only when they change the recipient); initiator reported; nothing silently lost
//   consume: Feast order (Q10) with partial Poison consumption; instances counted once
//   change detection: a weaker / identical same-owner reapplication is reported as changed: false
//   overflow: Bleed pool and Shock pulse limits are reported (dropped / clipped_pulses), never silent; cap seeds unchanged
//   storage: finite contributions normalized per owner and position (repeated copies cannot multiply the list)
//   Poison bookkeeping: scheduler pushes grow linearly with applications (no per-application rescheduling of every cohort)
//   categories: cleanse / dispel by category
// Usage: node tests/pve-store.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'));
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const ZERO = { variance: { damage_bp: 0, heal_bp: 0 }, hit: { crit_chance_bp: 0 } };
function lab(events, spec, override) {
  const teams = { A: [Object.assign({}, spec && spec.A1), Object.assign({}, spec && spec.A2)], B: [Object.assign({}, spec && spec.B1), Object.assign({}, spec && spec.B2)] };
  const b = E.battle.createBattle({ scenario: { id: 'store', teams, labEvents: events }, profile: E.profile.resolve(P0, override || ZERO), seed: 3 });
  b.advance(); return { b, ev: b.events(), fx: (h, k) => b._ctx.effects.find(b._ctx.byId[h], k) };
}
const st = (at, actor, kind, owner, params) => ({ at, op: 'status', actor, kind, owner, params });
const ops = (at, actor, target, list) => ({ at, op: 'ops', actor, target, ops: list });

/* ---------- eligibility matrix (R4) ---------- */
{ const X = E.effects.ELIGIBILITY, row = k => [X[k].copy, X[k].transfer, X[k].relay];
  eq(['burn', 'poison', 'bleed'].map(row), [[true, true, false], [true, true, false], [true, true, false]], 'R4: Burn / Poison / Bleed copy + transfer, no Relay');
  eq([row('shock'), row('regen')], [[true, true, 'enemy'], [true, false, 'ally']], 'R4: Shock copy + transfer + Relay on enemy links; Regeneration copy + Relay on ally links, no transfer');
  ok(['strength', 'fortification', 'guard', 'haste', 'evasion', 'precision', 'focus'].every(k => JSON.stringify(row(k)) === '[true,false,"ally"]'), 'R4: the seven named buffs copy + Relay on ally links, no transfer');
  ok(['vulnerability', 'exposure', 'decay', 'corrosion'].every(k => JSON.stringify(row(k)) === '[true,true,false]'), 'R4: Vulnerability / Exposure / Decay / Corrosion copy + transfer, no Relay');
  ok(['freeze', 'stun', 'taunt', 'barrier', 'interception', 'hunt', 'target'].every(k => JSON.stringify(row(k)) === '[false,false,false]'), 'R4: Freeze / Stun / Taunt / Barrier / Interception / Hunt / Target: none');
  eq(Object.keys(X).filter(k => X[k].provisional).sort(), ['chill', 'empowerment', 'gauge_lock', 'predictive', 'reflect', 'resist', 'silence'], 'unlisted kinds are classified explicitly and flagged provisional for the checkpoint');
  ok(Object.keys(E.effects.KINDS).every(k => X[k]), 'every effect kind has an explicit row (no inferred eligibility)');
  const { ev, fx } = lab([st(5, 'B1', 'taunt', 'A1', { data: { taunter: 'A1' } }), ops(10, 'A2', 'B1', [{ op: 'copy', kind: 'taunt', from: 'target', to: 'all_enemies', count: 1 }]),
    st(5, 'A1', 'regen', 'A1', { coefPm: 300 }), ops(12, 'A1', 'B1', [{ op: 'transfer', kind: 'regen', from: 'self', to: 'target' }])]);
  ok(ev.some(e => e.type === 'status_ignored' && e.status === 'taunt' && e.reason === 'not_copyable') && !fx('B2', 'taunt').length, 'copying a Taunt is refused and reported (not_copyable)');
  ok(ev.some(e => e.type === 'status_transfer_rejected' && e.status === 'regen' && e.reason === 'not_transferable') && fx('A1', 'regen').length === 1 && !fx('B1', 'regen').length, 'transferring a Regeneration is refused; the source keeps it'); }

/* ---------- copied magnitude (R4) ---------- */
{ const { fx } = lab([st(5, 'A1', 'strength', 'A1'), st(5, 'B1', 'decay', 'A1'), st(5, 'B1', 'corrosion', 'A1'), st(5, 'B1', 'chill', 'A1'),
    ops(10, 'A2', 'A1', [{ op: 'copy', kind: 'strength', from: 'target', to: 'all_allies', count: 1, potency_bp: 5000 }]),
    ops(11, 'A2', 'B1', [{ op: 'copy', kind: 'decay', from: 'target', to: 'all_enemies', count: 1, potency_bp: 5000 }, { op: 'copy', kind: 'corrosion', from: 'target', to: 'all_enemies', count: 1, potency_bp: 5000 },
      { op: 'copy', kind: 'chill', from: 'target', to: 'all_enemies', count: 1, potency_bp: 5000 }])]);
  const P = E.profile.resolve(P0).profile;
  eq([fx('A2', 'strength')[0].bp, fx('B2', 'decay')[0].bp, fx('B2', 'corrosion')[0].bp, fx('B2', 'chill')[0].bp],
    [P.buffs.strength_bp / 2, 10000 - (10000 - P.buffs.decay_heal_mult_bp) / 2, 10000 + (P.buffs.corrosion_shield_mult_bp - 10000) / 2, -P.timeline.chill_rate_bp / 2],
    `50 % copies scale the magnitude: Strength ${P.buffs.strength_bp} → ${P.buffs.strength_bp / 2}; Decay ×${P.buffs.decay_heal_mult_bp / 10000} → ×${(10000 - (10000 - P.buffs.decay_heal_mult_bp) / 2) / 10000}; Corrosion ×1.25 → ×1.125; Chill −${P.timeline.chill_rate_bp} → −${P.timeline.chill_rate_bp / 2}`); }

/* ---------- transactional transfer (R5) ---------- */
{ // Bleed: B2's room 30 of 3 × 600 = 1800; A1's pool 100 transferred at 75 % → the largest k whose scaled units fit (read from the transfer-time events)
  const L = (pool, room) => lab([{ at: 5, op: 'status', actor: 'A1', kind: 'bleed', owner: 'B1', params: { units: pool } }, { at: 5, op: 'status', actor: 'B2', kind: 'bleed', owner: 'A2', params: { units: 1800 - room } },
    ops(10, 'A1', 'B2', [{ op: 'transfer', kind: 'bleed', from: 'self', to: 'target' }])]);
  const r = L(100, 30), tr = r.ev.find(e => e.type === 'status_transfer'), pr = r.ev.find(e => e.type === 'status_partial_remove');
  const sk = r.ev.find(e => e.type === 'status_stack' && e.target === 'B2' && e.source === 'transfer:E1');
  eq([tr && tr.accepted.units, tr && tr.kept.units, pr && pr.pool, sk && sk.added, sk && sk.pool, pr && pr.removed], [41, 59, 59, 30, 1800, 41], 'Bleed transfer into a 30-unit room at 75 %: the largest k with floor(0.75 k) ≤ 30 is 41 (30 arrive, 42 would bring 31); 59 stay on the source; the recipient reaches exactly 1800');
  const full = L(100, 0);
  ok(full.ev.some(e => e.type === 'status_transfer_rejected' && e.reason === 'capped') && full.fx('A1', 'bleed')[0].pool === 100, 'Bleed transfer onto a full pool: rejected (capped), the source pool is unchanged'); }
{ const { ev, fx } = lab([st(5, 'A1', 'burn', 'B1', { coefPm: 300 }), st(5, 'B2', 'burn', 'A2', { coefPm: 900 }), ops(10, 'A1', 'B2', [{ op: 'transfer', kind: 'burn', from: 'self', to: 'target' }])]);
  ok(ev.some(e => e.type === 'status_transfer_rejected' && e.reason === 'no_change') && fx('A1', 'burn').length === 1 && fx('B2', 'burn')[0].potency === 90000, 'a weaker ordinary Burn transferred onto a stronger one changes nothing → rejected, the source keeps its Burn'); }
{ const { ev, fx } = lab([st(5, 'A1', 'burn', 'B1', { coefPm: 900 }), ops(10, 'A1', 'B2', [{ op: 'transfer', kind: 'burn', from: 'self', to: 'target' }])]);
  const i = ev.findIndex(e => e.type === 'status_apply' && e.target === 'B2' && e.status === 'burn'), j = ev.findIndex(e => e.type === 'status_remove' && e.reason === 'transfer'), t = ev.find(e => e.type === 'status_transfer');
  ok(i >= 0 && j > i && t.initiator === 'A1' && t.actor === 'B1' && fx('B2', 'burn')[0].owner === 'B1' && !fx('A1', 'burn').length, 'whole transfer: the recipient applies FIRST, then the source is removed; status owner B1 kept, initiator A1 reported separately'); }

/* ---------- Feast: partial consumption in the Q10 order ---------- */
{ const { b, ev, fx } = lab([st(5, 'A2', 'burn', 'B1', { coefPm: 300 }), st(6, 'A2', 'vulnerability', 'B1'), st(7, 'A2', 'poison', 'B1', { potency: 1000, stacks: 2 }), st(8, 'A2', 'hunt', 'B1'),
    ops(10, 'A1', 'A2', [{ op: 'consume_harmful', n: 3, to: 'target' }])]);
  ok(!fx('A2', 'poison').length && !fx('A2', 'burn').length && fx('A2', 'vulnerability').length === 1 && fx('A2', 'hunt').length === 1, 'Feast (3 units): the two Poison stacks (newest damaging status) then Burn are consumed; Vulnerability and the mark stay');
  const rm = ev.filter(e => e.type === 'status_remove' && e.reason === 'consume' && e.by === 'A1').map(e => e.status);
  eq(rm, ['poison', 'burn'], 'two removed INSTANCES (Digest counts once per instance: 2), attributed to the consumer'); void b; }
{ const { ev, fx } = lab([st(5, 'A2', 'poison', 'B1', { stackList: [1, 2, 3, 4, 5].map(k => ({ owner: 'B1', potency: 1000 * k })) }), ops(10, 'A1', 'A2', [{ op: 'consume_harmful', n: 3, to: 'target' }])]);
  const pr = ev.find(e => e.type === 'status_partial_remove');
  eq([fx('A2', 'poison')[0].stacks.map(s => s.potency), pr.removed, pr.reason], [[1000, 2000], 3, 'consume'], 'partial Poison consumption: the three NEWEST stacks (3, 4, 5) go; 1 and 2 stay'); }

/* ---------- change detection ---------- */
{ const { ev } = lab([st(5, 'A1', 'guard', 'A1', { duration: 200 }), st(6, 'A1', 'guard', 'A1', { duration: 100 }), st(7, 'A1', 'guard', 'A1', { duration: 300 })]);
  eq(ev.filter(e => e.type === 'status_refresh' && e.status === 'guard').map(e => e.changed === false ? 'no change' : 'changed'), ['no change', 'changed'], 'a shorter same-owner Guard reapplication is reported changed: false; a longer one is a real change'); }

/* ---------- explicit overflow (D-084; cap seeds unchanged) ---------- */
{ const { ev } = lab([{ at: 5, op: 'status', actor: 'A1', kind: 'bleed', owner: 'B1', params: { units: 1700 } }, { at: 6, op: 'status', actor: 'A1', kind: 'bleed', owner: 'B2', params: { units: 300 } }]);
  const s = ev.find(e => e.type === 'status_stack' && e.status === 'bleed');
  eq([s.added, s.dropped, s.pool], [100, 200, 1800], 'Bleed beyond 3 × max HP: 100 accepted, the excess 200 reported as dropped (the pool cap stays)'); }
{ const r = lab([st(5, 'A1', 'shock', 'B1', { pulses: 13, coefPm: P0.statuses.shock.coef_pm })]), a = r.ev.find(e => e.type === 'status_apply' && e.status === 'shock');
  eq([a.pulses, a.clipped_pulses, a.max_pulses, P0.statuses.shock.max_pulses], [12, 1, 12, 12], 'Shock 13 pulses under the profile limit 12: stored 12, the clip is reported (clipped_pulses 1); profile limit unchanged');
  const hi = lab([st(5, 'A1', 'shock', 'B1', { pulses: 13, coefPm: P0.statuses.shock.coef_pm })], null, Object.assign({}, ZERO, { statuses: { shock: { max_pulses: 24 } } })).ev.find(e => e.type === 'status_apply' && e.status === 'shock');
  ok(hi.pulses === 13 && hi.clipped_pulses == null, 'with a test-only override (max_pulses 24) the authored 13 pulses are kept and nothing is clipped'); }

/* ---------- normalized finite storage ---------- */
{ // driven directly at one simulated time (no ticks in between): 16 alternating 50 % whole copies of a finite Shock (owner B1)
  const b = E.battle.createBattle({ scenario: { id: 'n', teams: { A: [{}, {}], B: [{}] } }, profile: E.profile.resolve(P0, ZERO), seed: 1 }), F = b._ctx.effects, A1 = b._ctx.byId.A1, A2 = b._ctx.byId.A2;
  b._ctx.S.now = 1000;
  F.apply(A1, 'shock', { owner: 'B1', finite: [[{ owner: 'B1', raw: [8000, 8000, 8000] }], [{ owner: 'B1', raw: [8000, 8000, 8000] }]], finDuration: 100 });
  F.apply(A2, 'shock', { owner: 'B1', finite: [[{ owner: 'B1', raw: [8000, 8000, 8000] }], [{ owner: 'B1', raw: [8000, 8000, 8000] }]], finDuration: 100 });
  for (let i = 0; i < 16; i++) { const [s, d] = i % 2 ? [A2, A1] : [A1, A2]; F.copy(F.find(s, 'shock')[0], d, 'B1', { potencyBp: 5000 }); }
  const ent = h => F.find(h, 'shock')[0].fin.map(pk => pk.length), tot = h => F.budget(F.find(h, 'shock')[0]);
  eq([ent(A1), ent(A2)], [[1, 1], [1, 1]], `16 alternating whole copies: still ONE stored entry per owner per tick position (budgets now ${tot(A1)} / ${tot(A2)} milli — whole-instance copying still amplifies; Relay must copy deltas only, A6)`); }

/* ---------- Poison bookkeeping is linear ---------- */
{ const N = 2000, ov = Object.assign({}, ZERO, { statuses: { poison: { max_stacks: N } } });
  const b = E.battle.createBattle({ scenario: { id: 'p', teams: { A: [{}], B: [{ mult_bp: { hp: 10000000 } }] } }, profile: E.profile.resolve(P0, ov), seed: 1 });
  let pushes = 0; const push = b._ctx.push; b._ctx.push = it => { if (it.kind === 'effect_expire') pushes++; return push(it); };
  const B1 = b._ctx.byId.B1; b._ctx.S.now = 1000;
  for (let i = 0; i < N; i++) b._ctx.effects.apply(B1, 'poison', { owner: 'A1', potency: 1000, stacks: 1 });
  const e = b._ctx.effects.find(B1, 'poison')[0];
  ok(e.stacks.length === N && pushes <= 3, `${N} single-stack applications at one time: ${pushes} expiry item(s) scheduled (one per cohort end time, kept), not one batch per application`);
  eq(e.pIdx.ord.count + '/' + e.pIdx.ord.raw, N + '/' + N * 1000, 'the cohort index totals equal the stack list'); }

/* ---------- cleanse / dispel categories ---------- */
{ const { fx } = lab([st(5, 'A1', 'burn', 'B1', { coefPm: 300 }), st(6, 'A1', 'chill', 'B1'), st(7, 'A1', 'decay', 'B1'), ops(10, 'A2', 'A1', [{ op: 'cleanse', n: 1, category: 'control', to: 'target' }, { op: 'cleanse', n: 1, category: 'decay', to: 'target' }])]);
  ok(fx('A1', 'burn').length === 1 && !fx('A1', 'chill').length && !fx('A1', 'decay').length, 'cleanse by category: "control" removes Chill (movement / control), "decay" removes Decay; Burn stays'); }

console.log(errors.length ? `\n${errors.length} store check(s) FAILED` : '\nall store checks passed');
process.exit(errors.length ? 1 : 0);
