// 4C-A5 (D-082 R9, D-083 Q4 / R14): event-time provenance — the facts a reaction needs are ON the event, captured when it
// happened, so reactions matched after the packet (flush) never read later state. Checked:
//   hit / avoided: damage type, the target's marks and the previous landed type BEFORE impact; still present when the hit
//   kills, after interception (the protector's facts) and when a mark is consumed later
//   Taunt (Q4): taunted_by captured when the attack is CHOSEN, before the last charge is consumed; a fixture passive in the
//   Attention Seeker shape triggers on the evidence (Center Stage: both forced attacks)
//   damage: downward 75 / 50 / 25 % crossings (several at once, re-crossing after a heal)
//   defeat: each owner's remaining Poison stacks before the effects are cleared (Colonize), delivered ticks excluded
//   removal attribution (cleanse by an active), Energy transfer = one actual energy_gain (by), gauge source, action slot
//   execution validity stays separate: a reaction whose owner died meanwhile is skipped (no stale execution)
// Usage: node tests/pve-provenance.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'));
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const PROF = E.profile.resolve(P0, { variance: { damage_bp: 0, heal_bp: 0 }, hit: { crit_chance_bp: 0 } });
// test-local fixture passives (NOT the lab registry): an Attention Seeker shape and a counter used for stale-execution checks
const PAS = Object.assign({}, E.passives.LAB, {
  'fx.p.attention': { id: 'fx.p.attention', on: ['hit'], when: (ev, o) => ev.target === o.id && ev.taunted_by === o.id ? { ev } : null, ready: (p, o) => o.alive,
    run: (p, o, ctx) => ctx.ops.shieldGain(o.id, o, 21, { source: 'reaction' }) },
});
const ops = (at, actor, target, list) => ({ at, op: 'ops', actor, target, ops: list });
const st = (at, actor, kind, owner, params) => ({ at, op: 'status', actor, kind, owner, params });
const atk = (coef, type) => ({ op: 'attack', hits: [{ coef_pm: coef, type: type || 'physical' }] });
function lab(events, spec, reg) {
  const teams = { A: [Object.assign({}, spec && spec.A1), Object.assign({}, spec && spec.A2)], B: [Object.assign({}, spec && spec.B1), Object.assign({}, spec && spec.B2)] };
  const b = E.battle.createBattle({ scenario: { id: 'prov', teams, labEvents: events }, profile: PROF, seed: 2, passives: PAS, registry: reg });
  const st0 = b.advance(); return { b, ev: b.events(), st: st0 };
}
function toActor(b, id) { let s = b.advance(); while (s.status === 'decision' && s.request.actor !== id) { b.decide(s.request.used && s.request.used.main ? { end: true } : { action: 'basic', targets: [s.request.options.find(o => o.action === 'basic').targets[0][0]] }); s = b.advance(); } return s; }

/* ---------- hit evidence before impact ---------- */
{ const { ev } = lab([st(5, 'B1', 'hunt', 'A2'), ops(10, 'A1', 'B1', [atk(1400, 'fire')])], { B1: { hp: 50 } });
  const h = ev.find(e => e.type === 'hit' && e.actor === 'A1'), d = ev.find(e => e.type === 'defeat' && e.actor === 'B1');
  eq([h.damage_type, h.marks, h.prev_type, !!d], ['fire', [{ kind: 'hunt', owner: 'A2' }], null, true], 'hit: damage type, the target\'s marks and the previous landed type are on the event — also for a killing blow (B1 defeated)'); }
{ const { ev } = lab([ops(10, 'B1', 'A1', [atk(600, 'fire')]), ops(11, 'B1', 'A1', [atk(600, 'sonic')])]);
  eq(ev.filter(e => e.type === 'hit' && e.target === 'A1').map(e => [e.damage_type, e.prev_type]), [['fire', null], ['sonic', 'fire']], 'prev_type: the second landed hit names the first one\'s type (Rapid Adjustment compares them)'); }
{ const { ev } = lab([st(5, 'A1', 'target', 'B2'), { at: 6, op: 'status', actor: 'A2', kind: 'interception', owner: 'A1', params: { data: { protector: 'A1' } } }, ops(10, 'B1', 'A2', [atk(600)])]);
  const h = ev.find(e => e.type === 'hit' && e.actor === 'B1');
  eq([h.target, h.marks], ['A1', [{ kind: 'target', owner: 'B2' }]], 'interception: the hit\'s evidence describes the protector that was actually hit (its marks)'); }

/* ---------- Taunt in force when chosen (Q4) ---------- */
{ const reg = Object.assign({}, E.actions.REGISTRY);
  const b = E.battle.createBattle({ scenario: { id: 'tq4', teams: { A: [{ stats: { speed: 200 } }, {}], B: [{ passives: ['fx.p.attention'] }, {}] },
    labEvents: [{ at: 1, op: 'status', actor: 'A1', kind: 'taunt', owner: 'B1', params: { data: { taunter: 'B1' }, charges: 1 } }] }, profile: PROF, seed: 4, passives: PAS, registry: reg });
  toActor(b, 'A1'); b.decide({ action: 'basic', targets: ['B1'] });
  const ev = b.events(), ai = ev.find(e => e.type === 'attack_initiated' && e.actor === 'A1'), tc = ev.findIndex(e => e.type === 'taunt_consumed'), hi = ev.findIndex(e => e.type === 'hit' && e.actor === 'A1');
  ok(ai.taunted_by === 'B1' && tc >= 0 && hi > tc && ev[hi].taunted_by === 'B1' && !b._ctx.effects.find(b._ctx.byId.A1, 'taunt').length, 'the last Taunt charge is consumed BEFORE the hit, yet the attack and its hit carry taunted_by (captured at choice time)');
  ok(ev.some(e => e.type === 'reaction' && e.def === 'fx.p.attention' && e.actor === 'B1') && ev.some(e => e.type === 'shield_gain' && e.target === 'B1' && e.actual === 21), 'an Attention Seeker-shaped passive triggers on that evidence (the Taunt itself is already gone)'); }
{ const b = E.battle.createBattle({ scenario: { id: 'tcs', teams: { A: [{ stats: { speed: 200 } }], B: [{ passives: ['fx.p.attention'] }, {}] },
    labEvents: [{ at: 1, op: 'status', actor: 'A1', kind: 'taunt', owner: 'B1', params: { data: { taunter: 'B1' }, charges: 2 } }] }, profile: PROF, seed: 4, passives: PAS });
  toActor(b, 'A1'); b.decide({ action: 'basic', targets: ['B1'] }); b.advance(); b.decide({ end: true });
  toActor(b, 'A1'); b.decide({ action: 'basic', targets: ['B1'] });
  eq(b.events().filter(e => e.type === 'hit' && e.actor === 'A1').map(e => e.taunted_by), ['B1', 'B1'], 'Center Stage shape (2 charges): both forced attacks carry the evidence, including the one that used the last charge'); }

/* ---------- threshold crossings ---------- */
{ const { ev } = lab([{ at: 10, op: 'damage', actor: 'A1', owner: 'B1', raw_milli: 300000 }, { at: 11, op: 'damage', actor: 'A1', owner: 'B1', raw_milli: 450000 },
    ops(12, 'A2', 'A1', [{ op: 'heal_missing', bp: 8000, to: 'target' }]), { at: 13, op: 'damage', actor: 'A1', owner: 'B1', raw_milli: 300000 }]);
  // 600 → 400 (66.7 %: crosses 75) → 100 (16.7 %: crosses 50 and 25) → heal 80 % of 500 = 400 → 500 (83 %) → 300 (50 %: crosses 75 and 50)
  eq(ev.filter(e => e.type === 'damage' && e.target === 'A1').map(e => [e.hp, e.crossed || []]), [[400, [75]], [100, [50, 25]], [300, [75, 50]]], 'downward crossings per packet: one hit can cross several; healing back above allows re-crossing (≤ counts as crossed)'); }

/* ---------- defeat: per-owner Poison snapshot (Colonize) ---------- */
{ const { ev } = lab([st(5, 'B1', 'poison', 'A1', { potency: 4000, stacks: 2 }), st(6, 'B1', 'poison', 'A2', { potency: 3000, stacks: 1 }), { at: 20, op: 'damage', actor: 'B1', owner: 'A1', raw_milli: 9000000 }]);
  const d = ev.find(e => e.type === 'defeat' && e.actor === 'B1');
  eq(d.poison.map(g => [g.owner, g.stacks.map(s => s.potency)]), [['A1', [4000, 4000]], ['A2', [3000]]], 'defeat carries each owner\'s remaining Poison stacks (potency, functional end) captured before the effects are cleared');
  ok(ev.findIndex(e => e.type === 'defeat' && e.actor === 'B1') < ev.findIndex(e => e.type === 'effects_cleared' && e.actor === 'B1'), 'the snapshot event precedes effects_cleared'); }

/* ---------- attribution: removal, Energy transfer, gauge source, slot ---------- */
{ const reg = Object.assign({}, E.actions.REGISTRY, { 'x.fix': { id: 'x.fix', name: 'x', slot: 'main', cost: 'low', cooldown: 'low', target: 'ally', ops: [{ op: 'cleanse', n: 1, to: 'target' }, { op: 'energy_transfer', n: 3, to: 'target' }, { op: 'gauge', delta: 10, to: 'target' }] } });
  const b = E.battle.createBattle({ scenario: { id: 'attr', teams: { A: [{ actions: ['x.fix'], stats: { speed: 200 }, energy: 8 }, { energy: 8 }], B: [{}] }, labEvents: [{ at: 1, op: 'status', actor: 'A2', kind: 'decay', owner: 'B1' }] }, profile: PROF, seed: 1, registry: reg });
  toActor(b, 'A1'); b.decide({ action: 'x.fix', targets: ['A2'] }); b.advance(); b.decide({ end: true });
  const ev = b.events(), rm = ev.find(e => e.type === 'status_remove' && e.reason === 'cleanse'), tr = ev.find(e => e.type === 'energy_transfer'), g = ev.find(e => e.type === 'energy_gain' && e.actor === 'A2' && e.why === 'transfer');
  eq([rm.by, rm.action], ['A1', 'x.fix'], 'a cleanse names the actor and the active that removed the effect');
  // A1: 8 − 2 (cost) = 6; A2 at 8 + 1 recovery? → transfer moves min(3, A1 after cost, room) and the recipient's ACTUAL gain is one energy_gain (by A1)
  ok(tr && g && g.amount === tr.amount && g.by === 'A1' && g.energy === b._ctx.byId.A2.energy, `Energy transfer of ${tr && tr.amount}: the recipient's actual gain is reported once as energy_gain (by A1, why transfer)`);
  eq([ev.find(e => e.type === 'gauge_shift' && e.target === 'A2').via, ev.find(e => e.type === 'action_resolved' && e.action === 'x.fix').slot], ['chosen', 'main'], 'gauge_shift names its source (chosen); action_resolved names the slot (main)'); }
{ const reg = Object.assign({}, E.actions.REGISTRY, { 'x.give': { id: 'x.give', name: 'x', slot: 'main', cost: 'low', cooldown: 'low', target: 'ally', ops: [{ op: 'energy_transfer', n: 3, to: 'target' }] } });
  const b = E.battle.createBattle({ scenario: { id: 'full', teams: { A: [{ actions: ['x.give'], stats: { speed: 200 }, energy: 8 }, { energy: 10 }], B: [{}] } }, profile: PROF, seed: 1, registry: reg });
  toActor(b, 'A1'); b.decide({ action: 'x.give', targets: ['A2'] });
  ok(!b.events().some(e => e.type === 'energy_transfer' || (e.type === 'energy_gain' && e.why === 'transfer')), 'a full recipient: nothing moves and no gain is reported (no overflow masquerading as a gain)'); }

/* ---------- execution validity stays separate from evidence ---------- */
{ const { ev } = lab([ops(10, 'A1', 'B1', [atk(600)])], { B1: { passives: ['lab.p.martyr', 'lab.p.counter'], hp: 60 } });
  ok(ev.some(e => e.type === 'reaction_skip' && e.actor === 'B1' && e.reason === 'owner_defeated'), 'a reaction matched on evidence is still re-validated at execution: its owner died meanwhile → skipped (no stale execution)'); }

console.log(errors.length ? `\n${errors.length} provenance check(s) FAILED` : '\nall provenance checks passed');
process.exit(errors.length ? 1 : 0);
