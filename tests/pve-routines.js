// 4C-A6 (D-082 R7 / R8, D-083 Q1 / Q6 / Q15): routines, links, Relay delta payloads, reaction scopes, full-cycle hooks.
// All combatants have Speed 1 (no turn before t = 10 000), so the scheduled timeline runs undisturbed; variance 0.
//   routines: installation snapshot (Strength applied later changes nothing), first activation 100 later, 3 full-cycle
//             activations (+1 Redundant Drive), natural completion only after the last one, replacement ≠ completion,
//             caster defeat cancels, a defeated target is replaced by the lowest HP % enemy, repair heals the caster
//   links: one per caster (recast replaces), overlapping links of different casters, expiry, endpoint / caster defeat
//   Relay (test-local fixture passive): copies only the accepted DELTA at 50 % (75 %); finite Shock across a 2-node link stays
//             below the geometric bound (×2 / ×4); a weaker ordinary reapplication is a no-op and costs nothing; branching
//             networks stay within the paid Chain Capacity
//   scopes: once per window (Photosynthesis shape, Q6), once per action and key (Elemental Echo shape); full-cycle hook
// Usage: node tests/pve-routines.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'));
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const PROF = E.profile.resolve(P0, { variance: { damage_bp: 0, heal_bp: 0 }, hit: { crit_chance_bp: 0 } });
const X = E.effects.ELIGIBILITY;
// test-local fixture passives (NOT the lab registry)
const relayDef = (id, bp) => ({ id, on: ['status_apply', 'status_refresh', 'status_stack'],
  when: (ev, o, ctx) => {
    if (!ev.delta) return null; const src = ctx.byId[ev.actor]; if (!src || src.side !== o.side) return null; // broadened (R8): any member of the link owner's team
    const l = ctx.linkOf(o.id); if (!l || (l.a !== ev.target && l.b !== ev.target)) return null;
    const r = X[ev.status] && X[ev.status].relay; if (!r || (r === 'ally') !== (l.side === o.side)) return null;
    return { ev, partner: l.a === ev.target ? l.b : l.a };
  },
  ready: (p, o, ctx) => ctx.effects.deltaWouldChange(ctx.byId[p.partner], p.ev.status, p.ev.delta, { owner: o.id, potencyBp: bp, durationBp: 5000 }),
  run: (p, o, ctx) => ctx.effects.applyDelta(ctx.byId[p.partner], p.ev.status, p.ev.delta, { owner: o.id, potencyBp: bp, durationBp: 5000, source: 'relay:' + p.ev.iid }) });
const PAS = Object.assign({}, E.passives.LAB, {
  'fx.p.relay': relayDef('fx.p.relay', 5000), 'fx.p.relay75': relayDef('fx.p.relay75', 7500),
  'fx.p.photo': { id: 'fx.p.photo', on: ['heal'], once: { per: 'window' }, when: (ev, o) => ev.actor === o.id && ev.status === 'regen' && ev.actual > 0 ? { ev } : null, ready: (p, o) => o.res.growth < 6,
    run: (p, o, ctx) => ctx.ops.gainResource(o, 'growth', 1, o.id) },
  'fx.p.echo': { id: 'fx.p.echo', on: ['damage'], once: { per: 'action', key: p => p.ev.target }, when: (ev, o) => ev.actor === o.id && ev.direct && ev.actual > 0 ? { ev } : null, ready: () => true,
    run: (p, o, ctx) => ctx.effects.apply(ctx.byId[p.ev.target], 'vulnerability', { owner: o.id, source: 'reaction', duration: 100 }) },
  'fx.p.deepwater': { id: 'fx.p.deepwater', on: ['global_recovery'], when: (ev, o, ctx) => ctx.ops.shieldTotal(o) > 0 && o.hp < o.maxHp ? { ev } : null, ready: (p, o) => o.alive,
    run: (p, o, ctx) => ctx.ops.heal(o.id, o, 25000, { source: 'reaction' }) },
});
const SLOW = { stats: { speed: 1 } };
function lab(events, spec) {
  const mk = k => Object.assign({}, SLOW, spec && spec[k]);
  const b = E.battle.createBattle({ scenario: { id: 'rt', teams: { A: [mk('A1'), mk('A2'), mk('A3')], B: [mk('B1'), mk('B2'), mk('B3')] }, labEvents: events }, profile: PROF, seed: 6, passives: PAS });
  b.advance(); return { b, ev: b.events() };
}
const ops = (at, actor, target, list) => ({ at, op: 'ops', actor, target, ops: list });
const T = e => e.t / 1000;
const BIG = { mult_bp: { hp: 10000 } }; // 6 000 HP: nobody dies by accident

/* ---------- routines ---------- */
{ const { ev } = lab([ops(10, 'A1', 'B1', [{ op: 'routine', coef_pm: 350, routine: 'offense' }]), { at: 50, op: 'status', actor: 'A1', kind: 'strength', owner: 'A1' }], { B1: BIG });
  const d = ev.filter(e => e.type === 'damage' && e.source === 'routine');
  eq(d.map(e => [T(e), e.target, e.amount, e.direct]), [[110, 'B1', 23, false], [210, 'B1', 23, false], [310, 'B1', 23, false]], 'offense routine: 0.35A snapshot at installation (35 raw → 23), first activation 100 after installation, then every cycle, 3 times; non-direct; Strength applied later changes nothing (Q15)');
  ok(ev.some(e => e.type === 'routine_complete' && T(e) === 310 && e.reason === 'natural') && !ev.some(e => e.type === 'hit' && e.actor === 'A1'), 'natural completion after the last activation; no accuracy roll / hit event (non-direct packet)'); }
{ const { ev } = lab([ops(10, 'A1', 'B1', [{ op: 'routine', coef_pm: 350 }])], { A1: { modifiers: [{ id: 'mechanical.automatic.trait.redundant_drive', hook: 'routine_activations', n: 1 }] }, B1: BIG });
  eq(ev.filter(e => e.type === 'routine_activation').map(e => [T(e), e.n, e.of]), [[110, 1, 4], [210, 2, 4], [310, 3, 4], [410, 4, 4]], 'Redundant Drive (+1 activation): 4 activations'); }
{ const { ev } = lab([ops(10, 'A1', 'B1', [{ op: 'routine', coef_pm: 350 }]), ops(150, 'A1', 'B2', [{ op: 'routine', coef_pm: 550 }])], { B1: BIG, B2: BIG });
  ok(ev.some(e => e.type === 'routine_end' && e.reason === 'replaced' && T(e) === 150) && ev.filter(e => e.type === 'routine_complete').length === 1, 'a new installation REPLACES the old routine (routine_end replaced) — replacement is not completion; only the new one completes');
  eq(ev.filter(e => e.type === 'damage' && e.source === 'routine').map(e => [T(e), e.target]), [[110, 'B1'], [250, 'B2'], [350, 'B2'], [450, 'B2']], 'after replacement the old schedule stops; the new routine starts 100 after its installation'); }
{ const { ev } = lab([ops(10, 'A1', 'B1', [{ op: 'routine', coef_pm: 350 }]), { at: 150, op: 'damage', actor: 'A1', owner: 'B2', raw_milli: 9000000 }], { B1: BIG });
  ok(ev.some(e => e.type === 'routine_end' && e.reason === 'caster_defeated') && ev.filter(e => e.type === 'damage' && e.source === 'routine').length === 1 && !ev.some(e => e.type === 'routine_complete'), 'caster defeat cancels the routine (no further activation, no completion)'); }
{ const { ev } = lab([ops(10, 'A1', 'B1', [{ op: 'routine', coef_pm: 350 }]), { at: 50, op: 'damage', actor: 'B1', owner: 'A2', raw_milli: 9000000 }, { at: 60, op: 'damage', actor: 'B3', owner: 'A2', raw_milli: 300000 }], { B2: BIG });
  const r = ev.find(e => e.type === 'routine_retarget');
  eq([r && r.from, r && r.target, ev.find(e => e.type === 'damage' && e.source === 'routine').target], ['B1', 'B3', 'B3'], 'the original victim was defeated: the routine retargets to the lowest HP % living enemy (B3 at 400 / 600 before B2 at 100 %)'); }
{ const { ev } = lab([ops(10, 'A1', 'A1', [{ op: 'routine', coef_pm: 550, routine: 'repair' }])], { A1: { hp: 300 } });
  eq(ev.filter(e => e.type === 'heal' && e.source === 'routine').map(e => [T(e), e.target, e.actual]), [[110, 'A1', 55], [210, 'A1', 55], [310, 'A1', 55]], 'repair routine: 0.55A heals on the caster at each activation'); }

/* ---------- links (installed from a staged choice role in 4C-B; here through the op and the engine context) ---------- */
{ // drive installLink through the engine context at one simulated time (the op form is covered by the role-based check below)
  const b = E.battle.createBattle({ scenario: { id: 'lk', teams: { A: [SLOW, SLOW, SLOW], B: [Object.assign({}, SLOW, BIG), SLOW] } }, profile: PROF, seed: 6 }), C = b._ctx, by = C.byId;
  C.S.now = 10000; C.installLink(by.A1, by.A1, by.A2, 300); C.installLink(by.A3, by.A1, by.A2, 300); C.installLink(by.A1, by.A2, by.A3, 300);
  eq(C.linksOf('A1').map(l => [l.caster, l.partner]), [['A3', 'A2']], 'one link per caster: A1\'s recast replaced its own A1–A2 link (A2–A3 now); A3\'s overlapping A1–A2 link stays');
  eq(C.linksOf('A2').map(l => [l.caster, l.partner]), [['A1', 'A3'], ['A3', 'A1']], 'overlapping links of different casters on the same monster are listed in caster order');
  const ev = b.events();
  ok(ev.filter(e => e.type === 'link_end' && e.reason === 'replaced').length === 1 && ev.filter(e => e.type === 'link_install').length === 3, 'recast emits link_end (replaced) then link_install'); }
{ const evs = [{ at: 10, op: 'ops', actor: 'A1', target: 'A1', ops: [{ op: 'link', to: 'all_allies', duration: 300 }] }];
  const { ev } = lab(evs);
  ok(!ev.some(e => e.type === 'link_install'), 'the link op refuses anything but exactly two monsters of one side (three allies given: no link)'); }
{ const b = E.battle.createBattle({ scenario: { id: 'lk2', teams: { A: [SLOW, SLOW], B: [Object.assign({}, SLOW, BIG)] }, labEvents: [{ at: 10, op: 'ops', actor: 'A1', target: 'A1', ops: [{ op: 'link', to: 'all_allies', duration: 300 }] }] }, profile: PROF, seed: 6 });
  b.advance(); const ev = b.events(), li = ev.find(e => e.type === 'link_install'), le = ev.find(e => e.type === 'link_end');
  eq([li && [li.a, li.b, li.side], le && [T(le), le.reason]], [['A1', 'A2', 'A'], [310, 'expiry']], 'the link op on exactly two same-side monsters installs a 3-cycle link that expires at 310'); }
{ const b = E.battle.createBattle({ scenario: { id: 'lk3', teams: { A: [SLOW, SLOW, SLOW], B: [Object.assign({}, SLOW, BIG)] }, labEvents: [{ at: 10, op: 'ops', actor: 'A3', target: 'A1', ops: [{ op: 'link', to: 'all_allies', duration: 300 }] }] }, profile: PROF, seed: 6 });
  const C = b._ctx; C.S.now = 10000; C.installLink(C.byId.A3, C.byId.A1, C.byId.A2, 300); C.installLink(C.byId.A1, C.byId.A2, C.byId.A3, 300);
  C.ops.applyDamage(null, C.byId.A2, 99999, { type: 'physical', source: 'lab' });
  ok(!C.linksOf('A1').length && !C.linksOf('A3').length && b.events().filter(e => e.type === 'link_end' && e.reason === 'endpoint_defeated').length === 2, 'endpoint defeat breaks every link with that monster (both casters\' links)');
  C.installLink(C.byId.A1, C.byId.A1, C.byId.A3, 300); C.ops.applyDamage(null, C.byId.A1, 99999, { type: 'physical', source: 'lab' });
  ok(b.events().some(e => e.type === 'link_end' && e.reason === 'caster_defeated') && !C.linkOf('A1'), 'caster defeat removes its link (no dead-caster ghost link, Q15)'); }

/* ---------- Relay: delta only (Q1) ---------- */
function relayRun(relayId, pulses, links, budget) {
  // enemy links owned by A1 (and optionally A2/A3); A1 applies a finite Shock of `budget` milli to B1
  const b = E.battle.createBattle({ scenario: { id: 'rl', teams: { A: [Object.assign({ passives: [relayId] }, SLOW), Object.assign({ passives: [relayId] }, SLOW), Object.assign({ passives: [relayId] }, SLOW)], B: [Object.assign({}, SLOW, BIG), Object.assign({}, SLOW, BIG), Object.assign({}, SLOW, BIG)] } }, profile: PROF, seed: 6, passives: PAS });
  const C = b._ctx, by = C.byId; C.S.now = 10000;
  for (const [c, x, y] of links) C.installLink(by[c], by[x], by[y], 300);
  const per = Math.floor(budget / (6 * pulses)), fin = Array.from({ length: 6 }, () => [{ owner: 'A1', raw: Array(pulses).fill(per) }]);
  // run inside a root so the reactions are matched and paid with the normal Chain Capacity
  const before = C.chain.stats.paid.A;
  C.S.root = null; const S = C.S; S.root = { id: 'Rx', kind: 'timer', t: S.now }; S.rootEvents = 0; S.pkt = []; C.chain.openBudgets(S.root);
  C.effects.apply(by.B1, 'shock', { owner: 'A1', source: 'lab', finite: fin, finDuration: 300 }); C.chain.flush(); C.chain.drain();
  const total = ['B1', 'B2', 'B3'].reduce((t, h) => t + (C.effects.find(by[h], 'shock')[0] ? C.effects.budget(C.effects.find(by[h], 'shock')[0]) : 0), 0);
  const paid = C.chain.stats.paid.A - before, skipped = b.events().filter(e => e.type === 'reaction_skip').length;
  S.root = null; return { factor: total / (per * 6 * pulses), paid, skipped, events: b.events() };
}
{ const r50 = relayRun('fx.p.relay', 3, [['A1', 'B1', 'B2']], 144000), r75 = relayRun('fx.p.relay75', 3, [['A1', 'B1', 'B2']], 144000);
  ok(r50.factor > 1 && r50.factor < 2 && r75.factor > r50.factor && r75.factor < 4, `2-node link, finite Shock 144 000 milli: total ×${r50.factor.toFixed(3)} at 50 % (< 2) and ×${r75.factor.toFixed(3)} at 75 % (< 4) — deltas only, back edges allowed (paid ${r50.paid} / ${r75.paid})`);
  ok(r50.paid <= 8 && r75.paid <= 8, 'every relay hop is a paid reaction within the side\'s Chain Capacity (base 8)'); }
{ // branching / overlapping network: B1–B2 (A1), B2–B3 (A2), B3–B1 (A3) at 75 %
  const r = relayRun('fx.p.relay75', 3, [['A1', 'B1', 'B2'], ['A2', 'B2', 'B3'], ['A3', 'B3', 'B1']], 144000);
  ok(r.paid <= 8 && r.factor < 1 + 8 * 0.75, `3-cycle overlapping network (3 casters, 75 %): ×${r.factor.toFixed(3)} with ${r.paid} paid reactions — bounded by the paid capacity (≤ 1 + 8 × 0.75)`); }
{ // ordinary (strongest-wins) Shock: the relayed copy is weaker; relaying back would change nothing → no-op, no cost
  const b = E.battle.createBattle({ scenario: { id: 'rlo', teams: { A: [Object.assign({ passives: ['fx.p.relay'] }, SLOW)], B: [Object.assign({}, SLOW, BIG), Object.assign({}, SLOW, BIG)] } }, profile: PROF, seed: 6, passives: PAS });
  const C = b._ctx, by = C.byId, S = C.S; S.now = 10000; C.installLink(by.A1, by.B1, by.B2, 300);
  S.root = { id: 'Ry', kind: 'timer', t: S.now }; S.rootEvents = 0; S.pkt = []; C.chain.openBudgets(S.root);
  C.effects.apply(by.B1, 'shock', { owner: 'A1', source: 'lab', coefPm: P0.statuses.shock.coef_pm }); C.chain.flush(); C.chain.drain();
  const ev = b.events();
  eq([ev.filter(e => e.type === 'reaction' && e.def === 'fx.p.relay').length, ev.filter(e => e.type === 'reaction_skip' && e.reason === 'no_effect').length, C.effects.find(by.B2, 'shock')[0].potency * 2 === C.effects.find(by.B1, 'shock')[0].potency || Math.abs(C.effects.find(by.B2, 'shock')[0].potency * 2 - C.effects.find(by.B1, 'shock')[0].potency) <= 1],
    [1, 1, true], 'ordinary Shock: one paid relay (50 % to B2); the echo back to B1 would change nothing → skipped as no-op without cost'); S.root = null; }

/* ---------- scopes and full-cycle hook ---------- */
{ const { ev } = lab([{ at: 5, op: 'ops', actor: 'A1', target: 'A2', ops: [{ op: 'status', kind: 'regen', to: 'target', duration: 400 }] }], { A1: { passives: ['fx.p.photo'] }, A2: { hp: 100 } });
  eq([ev.filter(e => e.type === 'resource_gain' && e.resource === 'growth').map(T), ev.filter(e => e.type === 'reaction_skip' && e.def === 'fx.p.photo').map(e => [T(e), e.reason])],
    [[55, 105, 205, 305, 405], [[155, 'scope_used'], [255, 'scope_used'], [355, 'scope_used']]], 'once per full-cycle window [100k, 100(k+1)) (Photosynthesis shape, Q6): Regeneration ticks 55 … 405 → gains at 55, 105, 205, 305, 405; the second tick of a window is skipped without cost'); }
{ const reg = Object.assign({}, E.actions.REGISTRY, { 'x.sweep2': { id: 'x.sweep2', name: 'x', slot: 'main', cost: 'low', cooldown: 'low', target: 'enemy_all', ops: [{ op: 'attack', hits: [{ coef_pm: 300, type: 'physical' }, { coef_pm: 300, type: 'physical' }] }] } });
  const b = E.battle.createBattle({ scenario: { id: 'ec', teams: { A: [{ actions: ['x.sweep2'], passives: ['fx.p.echo'] }], B: [BIG, BIG] } }, profile: PROF, seed: 6, passives: PAS, registry: reg });
  let st = b.advance(); while (st.request.actor !== 'A1') { b.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: [st.request.options.find(o => o.action === 'basic').targets[0][0]] }); st = b.advance(); }
  b.decide({ action: 'x.sweep2', targets: ['B1', 'B2'] });
  const ev = b.events();
  eq([ev.filter(e => e.type === 'reaction' && e.def === 'fx.p.echo').length, ev.filter(e => e.type === 'reaction_skip' && e.def === 'fx.p.echo' && e.reason === 'scope_used').length], [2, 2], 'once per chosen action AND target (Elemental Echo shape, Q11): 2 targets × 2 hits → 2 reactions, the 2 repeats skipped without cost'); }
{ const { ev } = lab([{ at: 5, op: 'shield', actor: 'A1', owner: 'A1', points: 50 }], { A1: { passives: ['fx.p.deepwater'], hp: 300 } });
  eq(ev.filter(e => e.type === 'heal' && e.target === 'A1').map(e => [T(e), e.actual]).slice(0, 2), [[100, 25], [200, 25]], 'full-cycle hook: the global recovery event (every 100) drives a Deep Water-shaped passive while shielded and injured'); }

console.log(errors.length ? `\n${errors.length} routine / link check(s) FAILED` : '\nall routine / link checks passed');
process.exit(errors.length ? 1 : 0);
