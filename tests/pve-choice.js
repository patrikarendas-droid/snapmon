// Staged choice schema (4C-A2, R1, D-082): constructive specs, atomic validation, execution, Taunt, replay, policies.
//   spec: resolve() normalizes / rejects malformed choice specs; target 'choice' ⇔ a spec
//   request: a choice option carries its spec INSTANCE (eligible monsters per role, effect instances per holder, resources)
//            and no target vectors; legal iff a valid choice exists now (e.g. Undertow needs a teammate with a harmful effect)
//   validation: every rule rejects a wrong choice, and a rejected decision changes NOTHING (fingerprint, RNG counters,
//            Energy, slots, cooldowns, decisions, time)
//   execution: modes, same-side pairs, optional zero-target roles, effect picks with the same teammate for two effects,
//            chosen status instances (per source), chosen resource and quantity
//   Taunt: only the single-target offensive role is constrained (D-051); choosing the taunter consumes the charge
//   previews: status / view / timeline / inspect never draw or change state
//   determinism: manual decisions = scripted decisions = replay; the recorded choice is a private copy
//   policies: random and damage-first always produce valid choices; ordinary two-tap decisions are unchanged
// Usage: node tests/pve-choice.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'));
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const PROF = E.profile.resolve(P0, { variance: { damage_bp: 0, heal_bp: 0 }, hit: { crit_chance_bp: 0 } });
const REG = Object.assign({}, E.actions.REGISTRY, E.actions.CHOICE_FIXTURES);
const FX = Object.keys(E.actions.CHOICE_FIXTURES);
const scenario = (extra) => ({ id: 'choice', teams: {
  A: [Object.assign({ actions: FX.concat(['lab.strike']), stats: { speed: 200 }, energy: 10, resources: { charge: 2, growth: 1 } }, extra && extra.A1), Object.assign({}, extra && extra.A2)],
  B: [{}, {}] }, labEvents: (extra && extra.labEvents) || [] });
const make = (extra, seed) => E.battle.createBattle({ scenario: scenario(extra), profile: PROF, seed: seed || 1, registry: REG });
function toA1(b) { let st = b.advance(); while (st.status === 'decision' && st.request.actor !== 'A1') { b.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: [st.request.options.find(o => o.action === 'basic').targets[0][0]] }); st = b.advance(); } return st; }
const opt = (st, id) => st.request.options.find(o => o.action === id);
const fx = (b, holder, kind) => b._ctx.effects.find(b._ctx.byId[holder], kind);
const evs = (b, type, f) => b.events().filter(e => e.type === type && (!f || f(e)));

/* ---------- spec normalization ---------- */
{ const base = { id: 'x', name: 'x', slot: 'main', cost: 'low', cooldown: 'low', target: 'choice', ops: [] };
  const bad = [[{ roles: [{ id: 'a', side: 'enemy' }], wat: 1 }, 'an unknown key'], [{ roles: [{ id: 'a', side: 'enemy' }, { id: 'a', side: 'ally' }] }, 'duplicate role ids'],
    [{ roles: [{ id: 'a', side: 'enemy', min: 2, max: 1 }] }, 'min > max'], [{ roles: [{ id: 'a', side: 'moon' }] }, 'an unknown side'], [{ roles: [{ id: 'a', side: 'enemy', mode: 'x' }] }, 'a role in an unknown mode'],
    [{ effects: { options: ['a', 'b'], pick: 3 } }, 'effects.pick > options'], [{}, 'an empty spec'], [{ resource: { names: ['gold'], max: 3 } }, 'an unknown resource'],
    [{ roles: [{ id: 'a', side: 'enemy' }], status: [{ id: 's', from: 'zz' }] }, 'a status choice from an unknown role'], [{ roles: [{ id: 'a', side: 'self', max: 2 }] }, 'a self role of 2']];
  for (const [c, msg] of bad) { let t = false; try { E.actions.resolve(Object.assign({}, base, { choice: c }), PROF.profile); } catch (e) { t = true; } ok(t, 'resolve rejects a choice spec with ' + msg); }
  let t1 = false; try { E.actions.resolve(Object.assign({}, base, { target: 'enemy', choice: { modes: [{ id: 'a' }] } }), PROF.profile); } catch (e) { t1 = true; }
  let t2 = false; try { E.actions.resolve(Object.assign({}, base, { choice: undefined }), PROF.profile); } catch (e) { t2 = true; }
  ok(t1 && t2, "target 'choice' ⇔ a choice spec");
  ok(FX.every(id => E.actions.resolve(REG[id], PROF.profile).choice), `all ${FX.length} synthetic choice fixtures resolve`);
  ok(FX.every(id => !E.actions.REGISTRY[id]), 'the choice fixtures are not in the lab registry (lab presets and digest unchanged)'); }

/* ---------- request: spec instance, eligibility, legality ---------- */
{ const b = make(); const st = toA1(b);
  const pair = opt(st, 'fx.pair'), wild = opt(st, 'fx.wild'), und = opt(st, 'fx.undertow');
  eq([pair.targets, pair.choice.roles[0].eligible], [[], ['A1', 'A2', 'B1', 'B2']], 'a choice option has no target vectors; the pair role lists every living monster (any side)');
  eq(wild.choice.roles.map(r => [r.id, r.effect, r.eligible]), [['foe', 'damage', ['B1', 'B2']], ['guarded', 'shield', ['A1', 'A2']], ['healed', 'heal', ['A1', 'A2']]], 'Wild Card shape: one role per effect with its own eligibility');
  ok(!und.legal && und.reason === 'no_valid_choice', 'Undertow shape is illegal while no teammate carries a harmful effect (no_valid_choice)');
  ok(opt(st, 'lab.strike').targets.length === 2 && !opt(st, 'lab.strike').choice, 'ordinary actions keep their target vectors (two-tap flow unchanged)'); }
{ const b = make({ labEvents: [{ at: 1, op: 'status', actor: 'A2', kind: 'burn', owner: 'B1', params: { coefPm: 600 } }] }); const st = toA1(b);
  const und = opt(st, 'fx.undertow'); const iid = fx(b, 'A2', 'burn')[0].iid;
  ok(und.legal && JSON.stringify(und.choice.status[0].candidates) === JSON.stringify({ A2: [iid] }), `Undertow shape becomes legal once A2 carries Burn; the candidate is the instance ${iid}`); }

{ // regression (found by the random policy): an 'any' status requirement must steer the role to a holder with an eligible effect
  const b = make({ labEvents: [{ at: 1, op: 'status', actor: 'B2', kind: 'burn', owner: 'A2', params: { coefPm: 600 } }] }); const st = toA1(b);
  const o = opt(st, 'fx.overgrow'), w = E.battle.constructChoice(o.choice, E.battle.DEFAULT_CHOOSER);
  ok(o.legal && w && w.roles.target[0] === 'B2' && E.battle.checkChoice(o.choice, w) === null, 'Overgrowth shape: legal when only the SECOND enemy carries a harmful effect; the witness picks that enemy');
  let rnd = 0; for (let s = 1; s <= 40; s++) { const c = E.sim.choiceRandom(o.choice, new E.core.Rng(s), 'ai:A'); if (c && E.battle.checkChoice(o.choice, c) === null) rnd++; }
  eq(rnd, 40, 'Overgrowth shape: 40 random choices are all valid'); }

/* ---------- atomic validation: a rejected decision changes nothing ---------- */
{ const b = make({ labEvents: [{ at: 1, op: 'status', actor: 'A2', kind: 'burn', owner: 'B1', params: { coefPm: 600 } }] }); toA1(b);
  const iid = fx(b, 'A2', 'burn')[0].iid, A1 = b._ctx.byId.A1;
  const snap = () => JSON.stringify({ fp: b.fingerprint(), rng: b._ctx.rng.state(), energy: A1.energy, res: A1.res, cd: A1.cooldowns, dec: b.record().decisions.length, t: b.view().t, pending: b.status() });
  const before = snap();
  const bad = [
    [{ action: 'fx.pair' }, 'missing choice'], [{ action: 'fx.pair', targets: ['A1', 'A2'] }, 'targets instead of a choice'], [{ action: 'lab.strike', choice: {} }, 'a choice for an ordinary action'],
    [{ action: 'fx.mode', choice: {} }, 'no mode'], [{ action: 'fx.mode', choice: { mode: 'speed' } }, 'an unknown mode'], [{ action: 'fx.mode', choice: { mode: 'strength', roles: { x: ['A1'] } } }, 'a role that does not exist'],
    [{ action: 'fx.pair', choice: { roles: { pair: ['A1'] } } }, 'one monster for a pair'], [{ action: 'fx.pair', choice: { roles: { pair: ['A1', 'B1'] } } }, 'a pair across sides'],
    [{ action: 'fx.pair', choice: { roles: { pair: ['A1', 'A1'] } } }, 'the same monster twice'], [{ action: 'fx.pair', choice: { roles: { pair: ['A1', 'Z9'] } } }, 'an unknown monster'],
    [{ action: 'fx.wild', choice: { effects: ['damage'], roles: { foe: ['B1'] } } }, 'one effect instead of two'], [{ action: 'fx.wild', choice: { effects: ['damage', 'damage'], roles: { foe: ['B1'] } } }, 'the same effect twice'],
    [{ action: 'fx.wild', choice: { effects: ['damage', 'heal'], roles: { foe: ['B1'] } } }, 'a chosen effect without its role'], [{ action: 'fx.wild', choice: { effects: ['damage', 'heal'], roles: { foe: ['B1'], healed: ['A2'], guarded: ['A2'] } } }, 'a role of an effect that was not chosen'],
    [{ action: 'fx.wild', choice: { effects: ['damage', 'heal'], roles: { foe: ['A2'], healed: ['A2'] } } }, 'an ally as the enemy role'],
    [{ action: 'fx.rally', choice: { roles: { taunted: ['B1', 'B2', 'B1'] } } }, 'three Taunt targets'],
    [{ action: 'fx.undertow', choice: { roles: { victim: ['B1'], sources: ['A2'] } } }, 'a source without its chosen effect'],
    [{ action: 'fx.undertow', choice: { roles: { victim: ['B1'], sources: ['A2'] }, status: [{ req: 'moved', holder: 'A2', iid: 'E999' }] } }, 'an effect instance that does not exist'],
    [{ action: 'fx.undertow', choice: { roles: { victim: ['B1'], sources: ['A2'] }, status: [{ req: 'moved', holder: 'A1', iid }] } }, 'an effect on a monster not chosen as source'],
    [{ action: 'fx.repurpose', choice: { roles: { recipient: ['A2'] }, resource: { name: 'charge', n: 3 } } }, 'more Charge than available (2)'],
    [{ action: 'fx.repurpose', choice: { roles: { recipient: ['A2'] }, resource: { name: 'gold', n: 1 } } }, 'a resource the ability cannot use'],
    [{ action: 'fx.repurpose', choice: { roles: { recipient: ['A2'] } } }, 'no resource for a resource choice'],
    [{ action: 'fx.pair', choice: { roles: { pair: ['A1', 'A2'] }, extra: 1 } }, 'an unknown choice key'],
  ];
  let rejected = 0; for (const [d, msg] of bad) { const r = b.decide(d); if (!r.ok) rejected++; else console.log('     accepted:', msg); }
  eq(rejected, bad.length, `all ${bad.length} invalid decisions are rejected with a reason`);
  ok(snap() === before, 'rejected decisions change nothing: fingerprint, RNG counters, Energy, resources, cooldowns, decisions, time, pending request'); }

/* ---------- execution ---------- */
const run1 = (d, extra) => { const b = make(extra); toA1(b); const r = b.decide(d); if (!r.ok) console.log('     error:', r.error); b.advance(); return { b, ok: r.ok }; };
{ const x = run1({ action: 'fx.mode', choice: { mode: 'fortification' } });
  ok(x.ok && fx(x.b, 'A1', 'fortification').length === 1 && fx(x.b, 'A1', 'strength').length === 0, 'mode (targetless choice): only the chosen variant runs (Fortification, no Strength)'); }
{ const x = run1({ action: 'fx.pair', choice: { roles: { pair: ['B2', 'B1'] } } });
  ok(x.ok && fx(x.b, 'B1', 'guard').length === 1 && fx(x.b, 'B2', 'guard').length === 1 && fx(x.b, 'A1', 'guard').length === 0, 'pair: two distinct monsters on one side (here both enemies) — no cross-team pair'); }
{ const x = run1({ action: 'fx.wild', choice: { effects: ['shield', 'heal'], roles: { guarded: ['A2'], healed: ['A2'] } } }, { A2: { hp: 300 } });
  const sh = evs(x.b, 'shield_gain', e => e.target === 'A2'), he = evs(x.b, 'heal', e => e.target === 'A2');
  ok(x.ok && sh.length === 1 && he.length === 1 && evs(x.b, 'attack_initiated', e => e.actor === 'A1' && e.action === 'fx.wild').length === 0, 'effects pick 2: shield and heal on the SAME teammate (legal), no damage effect, no attack'); }
{ const x = run1({ action: 'fx.wild', choice: { effects: ['damage', 'heal'], roles: { foe: ['B2'], healed: ['A1'] } } });
  const dmg = evs(x.b, 'damage', e => e.actor === 'A1' && e.direct);
  ok(x.ok && dmg.length === 1 && dmg[0].target === 'B2' && dmg[0].amount === 40, 'effects pick 2: damage to the chosen enemy B2 (ordinary 0.6A → 60 × 200 / 300 = 40) — the attack follows its role'); }
{ const x0 = run1({ action: 'fx.rally', choice: {} }), x2 = run1({ action: 'fx.rally', choice: { roles: { taunted: ['B2', 'B1'] } } });
  ok(x0.ok && fx(x0.b, 'A1', 'strength').length === 1 && fx(x0.b, 'B1', 'taunt').length === 0 && fx(x0.b, 'B2', 'taunt').length === 0, 'optional role: zero Taunt targets is a valid confirmation (Strength still applies)');
  ok(x2.ok && fx(x2.b, 'B1', 'taunt').length === 1 && fx(x2.b, 'B2', 'taunt').length === 1, 'optional role: two chosen enemies are Taunted'); }
{ const extra = { labEvents: [{ at: 1, op: 'status', actor: 'A2', kind: 'burn', owner: 'B1', params: { coefPm: 600 } }] };
  const b = make(extra); toA1(b); const iid = fx(b, 'A2', 'burn')[0].iid;
  const r = b.decide({ action: 'fx.undertow', choice: { roles: { victim: ['B2'], sources: ['A2'] }, status: [{ req: 'moved', holder: 'A2', iid }] } }); b.advance();
  ok(r.ok && fx(b, 'A2', 'burn').length === 0 && fx(b, 'B2', 'burn').length === 1 && evs(b, 'status_transfer', e => e.iid === iid && e.target === 'B2').length === 1, 'chosen status instance: the selected Burn moves from the chosen source A2 to the chosen victim B2'); }
{ const extra = { labEvents: [{ at: 1, op: 'status', actor: 'B1', kind: 'burn', owner: 'A2', params: { coefPm: 600 } }] };
  const b = make(extra); toA1(b); const iid = fx(b, 'B1', 'burn')[0].iid;
  const r = b.decide({ action: 'fx.overgrow', choice: { roles: { target: ['B1'] }, status: [{ req: 'picked', holder: 'B1', iid }] } }); b.advance();
  ok(r.ok && fx(b, 'B1', 'burn').length === 1 && fx(b, 'B2', 'burn').length === 1 && fx(b, 'B2', 'burn')[0].owner === 'A1', 'chosen status instance: the selected Burn is copied to the other enemy, the original stays (copier owns the copy)'); }
{ const x = run1({ action: 'fx.repurpose', choice: { roles: { recipient: ['A2'] }, resource: { name: 'charge', n: 2 } } });
  const A1 = x.b._ctx.byId.A1, A2 = x.b._ctx.byId.A2;
  ok(x.ok && A1.res.charge === 0 && A1.res.growth === 1 && evs(x.b, 'energy_gain', e => e.actor === 'A2' && e.amount === 2).length === 1, 'resource choice: 2 chosen Charge spent → 2 Energy to the chosen teammate; the other resource untouched'); }

/* ---------- Taunt: only the single-target offensive role (D-051) ---------- */
{ const extra = { labEvents: [{ at: 1, op: 'status', actor: 'A1', kind: 'taunt', owner: 'B2', params: { data: { taunter: 'B2' } } }] };
  const b = make(extra); const st = toA1(b);
  eq(opt(st, 'fx.wild').choice.roles.find(r => r.id === 'foe').eligible, ['B2'], 'Taunted: the offensive single-target role may only choose the taunter');
  eq(opt(st, 'fx.rally').choice.roles[0].eligible, ['B1', 'B2'], 'Taunted: a non-offensive enemy role (Rally Cry Taunt targets) is not constrained');
  ok(!b.decide({ action: 'fx.wild', choice: { effects: ['damage', 'heal'], roles: { foe: ['B1'], healed: ['A1'] } } }).ok, 'Taunted: choosing another enemy for the offensive role is rejected');
  const r = b.decide({ action: 'fx.wild', choice: { effects: ['damage', 'heal'], roles: { foe: ['B2'], healed: ['A1'] } } });
  ok(r.ok && evs(b, 'taunt_consumed', e => e.actor === 'A1' && e.taunter === 'B2').length === 1, 'Taunted: choosing the taunter for the offensive role consumes the Taunt charge'); }

/* ---------- previews never draw or change state ---------- */
{ const b = make(); toA1(b); const s0 = JSON.stringify({ fp: b.fingerprint(), rng: b._ctx.rng.state() });
  for (let i = 0; i < 5; i++) { b.status(); b.view(); b.timeline(8); b.inspect(); }
  ok(JSON.stringify({ fp: b.fingerprint(), rng: b._ctx.rng.state() }) === s0, 'reading the request, view, timeline and inspection (choice specs included) draws nothing and changes nothing'); }

/* ---------- manual = scripted = replay; private copy ---------- */
{ const extra = { labEvents: [{ at: 1, op: 'status', actor: 'A2', kind: 'burn', owner: 'B1', params: { coefPm: 600 } }] };
  const b = make(extra); toA1(b); const iid = fx(b, 'A2', 'burn')[0].iid;
  const mine = { roles: { victim: ['B1'], sources: ['A2'] }, status: [{ req: 'moved', holder: 'A2', iid }] };
  b.decide({ action: 'fx.undertow', choice: mine }); mine.roles.victim[0] = 'B2'; // the caller edits its object afterwards
  let st = b.advance(); b.decide({ end: true }); st = b.advance();
  while (st.status === 'decision') { b.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: [st.request.options.find(o => o.action === 'basic').targets[0][0]] }); st = b.advance(); }
  const rec = b.record(), d0 = rec.decisions.find(d => d.action === 'fx.undertow');
  eq(d0.choice.roles.victim, ['B1'], 'the recorded choice is a private copy (later edits by the caller change nothing)');
  ok(rec.format === 'snapmon-pve-replay-4' && d0.targets === null, 'replay-4 records the staged choice (targets null for a choice action)');
  const rp = E.sim.run({ scenario: rec.scenario, profile: PROF, seed: rec.seed, registry: REG, policies: { A: E.sim.scripted(rec.decisions), B: E.sim.scripted(rec.decisions.filter(() => false)) } });
  const both = E.sim.scripted(rec.decisions), rr = E.sim.run({ scenario: rec.scenario, profile: PROF, seed: rec.seed, registry: REG, policies: { A: both, B: both } });
  ok(rr.summary.fingerprint === b.fingerprint(), 'manual decisions and the same decisions through scripts give the identical fingerprint');
  ok(rp !== null, 'scripted policies accept staged-choice decisions');
  const used = b.events().find(e => e.type === 'action_used' && e.action === 'fx.undertow');
  eq([used.targets, used.choice.roles], [['B1'], { victim: ['B1'], sources: ['A2'] }], 'action_used names the primary role as targets and carries the full choice'); }

/* ---------- policies: always valid choices ---------- */
{ let n = 0, bad = 0, choices = 0;
  for (const pol of ['random', 'damage-first']) for (let seed = 1; seed <= 30; seed++) {
    const sc = { id: 'pol', teams: { A: [{ actions: FX.concat(['lab.ember']), resources: { charge: 3, essence: 2 } }, { actions: ['fx.mode', 'fx.pair', 'lab.rend'] }], B: [{ actions: ['fx.rally', 'fx.wild', 'lab.zap'] }, { actions: ['fx.undertow', 'lab.venom'] }] } };
    const r = E.sim.run({ scenario: sc, profile: E.profile.resolve(P0), seed, registry: REG, policies: { A: pol, B: pol }, maxDecisions: 5000 });
    n++; if (r.error) { bad++; console.log('     ', pol, seed, r.error); }
    choices += r.record.decisions.filter(d => d.choice).length;
  }
  ok(bad === 0, `random and damage-first finish ${n} battles with staged-choice fixtures and never submit an invalid choice`);
  ok(choices > 100, `policies actually use staged choices (${choices} choice decisions)`); }
{ // damage-first defaults: lowest HP % first, as many as allowed (Rally Cry AI default: up to 2, Q14)
  const b = make({ A2: {} }); const st = toA1(b); const view = b.view();
  b._ctx.byId.B2.hp = 100; const spec = opt(b.status(), 'fx.rally').choice;
  eq(E.sim.choiceByHp(spec, b.view()).roles.taunted, ['B2', 'B1'], 'damage-first default for an optional 0–2 role: up to 2, lowest HP % first');
  ok(view && st.status === 'decision', 'setup'); }

console.log(errors.length ? `\n${errors.length} choice check(s) FAILED` : '\nall choice checks passed');
process.exit(errors.length ? 1 : 0);
