// 4C-A3 (D-082 / D-083): attack / heal / shield component extensions, the combatant-scoped modifier layer, the R12 profile
// values, exact shield ratios (Q9), resource-keyed gauge rate and the history interface. Expected numbers are computed BY
// HAND in this file (A = D = 100, K = 200 → mitigation × 200 / 300 for a direct hit with no penetration; half-up rounding
// once per packet; variance 0 unless a check is about variance). Order of modifiers: source → recipient → protection.
// Usage: node tests/pve-modifiers.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require('../src/pve/index.js'), REGM = require('../src/pve/registry.js');
const P0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'));
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const half = (n, d) => Math.floor((2 * n + d) / (2 * d)); // round half up of n / d (small integers)
const ZERO = { variance: { damage_bp: 0, heal_bp: 0 }, hit: { crit_chance_bp: 0 } };
const PRIM = REGM.primaryModifiers(E.profile.resolve(P0).profile);
// a 2v2 lab: A1 / A2 vs B1 / B2; `events` run before the first turn (t < 100); spec overrides per actor
function lab(events, spec, override, reg) {
  const teams = { A: [Object.assign({ hp: 600 }, spec && spec.A1), Object.assign({}, spec && spec.A2)], B: [Object.assign({}, spec && spec.B1), Object.assign({}, spec && spec.B2)] };
  const b = E.battle.createBattle({ scenario: { id: 'mods', teams, labEvents: events }, profile: E.profile.resolve(P0, override === undefined ? ZERO : override), seed: 5, registry: reg });
  const st = b.advance();
  return { b, ev: b.events(), st };
}
const ops = (at, actor, target, list) => ({ at, op: 'ops', actor, target, ops: list });
const atk = (hit, extra) => Object.assign({ op: 'attack', hits: [Object.assign({ type: 'physical' }, hit)] }, extra || {});
const dmgBy = (ev, actor, f) => ev.filter(e => e.type === 'damage' && e.actor === actor && (!f || f(e)));
const status = (at, actor, kind, owner, params) => ({ at, op: 'status', actor, kind, owner, params });

/* ---------- attack components ---------- */
{ const { ev } = lab([ops(10, 'A1', 'B1', [atk({ coef_pm: 900, def_pm: 500 })])]);
  eq(dmgBy(ev, 'A1').map(e => e.amount), [93], 'Defense-scaled component (Impact 0.9A + 0.5D): raw 90 + 50 = 140 → 140 × 200 / 300 = 93.33 → 93'); }
{ const { ev } = lab([{ at: 5, op: 'shield', actor: 'A1', owner: 'A1', points: 60 }, ops(10, 'A1', 'B1', [atk({ coef_pm: 1200, flat: [{ from: 'shield', bp: 1500 }] })])]);
  eq(dmgBy(ev, 'A1').map(e => e.amount), [86], 'exact flat component (Improvised Strike 1.2A + 15 % of the current 60 shield): 120 + 9 = 129 → 86'); }
{ // variance applies ONCE to the coefficient part, never to the exact derived part (D-064)
  const { ev } = lab([{ at: 5, op: 'shield', actor: 'A1', owner: 'A1', points: 60 }, ops(10, 'A1', 'B1', [atk({ coef_pm: 1200, flat: [{ from: 'shield', bp: 1500 }] })])], null, { hit: { crit_chance_bp: 0 } });
  const h = ev.find(e => e.type === 'hit' && e.actor === 'A1'), d = dmgBy(ev, 'A1')[0], v = h.variance_bp;
  // amount = round_half_up((120 × v / 10000 + 9) × 200 / 300) = round_half_up((120 × v + 90000) × 2 / 30000); rolling the 9 too would
  // give round_half_up(129 × v / 10000 × 2 / 3) instead
  eq([v !== 10000, d.amount, d.amount !== half(129 * v * 2, 30000)], [true, half((120 * v + 90000) * 2, 30000), true], `variance ${v} bp rolls the 1.2A part only; the exact 9 from the shield is added unrolled`); }
{ const { ev } = lab([ops(10, 'A1', 'B1', [{ op: 'spend', name: 'momentum', up_to: 3 }, atk({ coef_pm: 1800, per_unit: { coef_pm: 300, max: 3 } })])], { A1: { resources: { momentum: 2 } } });
  eq(dmgBy(ev, 'A1').map(e => e.amount), [160], 'per gross unit spent (Power Stroke 1.8A + 0.3A × 2 Momentum): 240 → 160'); }
{ const hit = { coef_pm: 1400, bonus: [{ when: { target_marked: true }, bp: 2500 }] };
  const { ev } = lab([status(5, 'B1', 'hunt', 'A2'), ops(10, 'A1', 'B1', [atk(hit)]), ops(11, 'A1', 'B2', [atk(hit)])]);
  eq(dmgBy(ev, 'A1').map(e => [e.target, e.amount]), [['B1', 117], ['B2', 93]], 'conditional raw bonus (Pounce +25 % if marked, any owner): marked 175 → 117; unmarked 140 → 93'); }
{ const hit = { coef_pm: 1500, pen_bp: 2000, pen_bonus: [{ when: { target_hunt: true }, bp: 2000 }] };
  const { ev } = lab([status(5, 'B1', 'hunt', 'A1'), ops(10, 'A1', 'B1', [atk(hit)]), ops(11, 'A1', 'B2', [atk(hit)])]);
  eq(dmgBy(ev, 'A1').map(e => [e.target, e.amount, e.pen_bp]), [['B1', 115, 4000], ['B2', 107, 2000]], 'conditional penetration (Crush 20 % + 20 % vs Hunt): 150 × 200 / 260 = 115.4 → 115; 150 × 200 / 280 = 107.1 → 107'); }
{ const { ev, b } = lab([{ at: 5, op: 'evasion', actor: 'B1', bp: 20000 }, ops(10, 'A1', 'B1', [atk({ coef_pm: 1300, reliable: true })]), ops(11, 'A1', 'B1', [atk({ coef_pm: 1300 })])]);
  const hs = ev.filter(e => (e.type === 'hit' || e.type === 'avoided') && e.actor === 'A1').map(e => [e.type, e.chance_bp]);
  eq(hs[0], ['hit', 10000], 'reliable hit (Trick Shot): cannot miss even at 200 % evasion — chance 10000, no accuracy draw');
  ok(hs[1][1] === 500, 'the same hit without "reliable" uses the clamped minimum chance (5 %)'); }
{ // crit chance modifier (Perfect Alignment +30 pp vs marked, R12): base 70 % + 30 % = 100 % → certain crit (×1.5) with no draw
  const m = PRIM['mechanical.precise.trait.perfect_alignment'];
  const { ev } = lab([status(5, 'B1', 'target', 'A2'), ops(10, 'A1', 'B1', [atk({ coef_pm: 1400 })])], { A1: { modifiers: m } }, { variance: { damage_bp: 0, heal_bp: 0 }, hit: { crit_chance_bp: 7000 } });
  eq([ev.find(e => e.type === 'hit' && e.actor === 'A1').crit, dmgBy(ev, 'A1')[0].amount], [true, 140], `Perfect Alignment (+${m[0].bp} bp vs marked) makes a 70 % crit certain: 140 × 1.5 × 200 / 300 = 140`); }

{ // Survival Surge pattern: exact missing-HP heal (D-068), its ACTUAL amount saved, then a strike 1.5A + 50 % of the actual heal (exact)
  const { ev } = lab([ops(10, 'A1', 'B1', [{ op: 'heal_missing', bp: 3500, to: 'self', save_as: 'healed' }, atk({ coef_pm: 1500, flat: [{ from: 'healed', bp: 5000 }] })])], { A1: { hp: 200 } });
  eq([ev.find(e => e.type === 'heal' && e.actor === 'A1').actual, dmgBy(ev, 'A1')[0].amount], [140, 147], 'Survival Surge pattern: heal 35 % of 400 missing = 140, then 150 + 70 (exact) = 220 → 146.7 → 147'); }

/* ---------- R12 weaknesses and traits (profile p0@0.5.0 traits block) ---------- */
eq(Object.keys(PRIM).sort(), ['artifact.family.trait.made_for_a_purpose', 'artifact.family.weakness', 'artifact.reinforced.trait.structural_integrity', 'botanical.family.weakness', 'electronics.family.weakness',
  'elemental.cold.weakness', 'elemental.hot.weakness', 'mechanical.family.weakness', 'mechanical.fast.trait.acceleration', 'mechanical.precise.trait.perfect_alignment', 'organic.family.weakness'], 'primaryModifiers: the eleven R12 values (seven weaknesses, four traits)');
eq([P0.version, P0.traits.botanical_fire_taken_bp, P0.traits.mechanical_corroded_unshielded_out_bp, P0.traits.artifact_corrosion_consumption_bp, P0.traits.acceleration_rate_bp, P0.traits.perfect_alignment_crit_bp, P0.traits.made_for_a_purpose_absorption_bp, P0.traits.structural_integrity_consumption_bp],
  ['0.5.0', 13000, 7000, 15000, 3000, 3000, 13000, 7000], 'profile p0@0.5.0 carries the approved R12 seeds (+30 %, ×0.70, ×1.50, +30 %, +30 pp, ×1.30, ×0.70)');
{ const arch = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/archive/p0-0.4.0.json'), 'utf8')), cur = JSON.parse(JSON.stringify(P0));
  delete cur.traits; cur.version = arch.version; cur.status = arch.status;
  ok(JSON.stringify(cur) === JSON.stringify(arch) && E.profile.resolve(arch).record.hash === '636a2181d1c7e4d3', 'p0@0.5.0 = the archived p0@0.4.0 (hash 636a2181d1c7e4d3) plus ONLY the traits block, version and status note (no stealth change)'); }
{ const { ev } = lab([ops(10, 'B1', 'A1', [atk({ coef_pm: 1400, type: 'fire' })]), ops(11, 'B1', 'A1', [atk({ coef_pm: 1400, type: 'frost' })])], { A1: { modifiers: PRIM['botanical.family.weakness'] } });
  eq(dmgBy(ev, 'B1').map(e => [e.damage_type, e.amount]), [['fire', 121], ['frost', 93]], 'Botanical Fire taken +30 %: 140 × 1.3 = 182 → 121.3 → 121; other types unchanged (93)'); }
{ const run = (shielded) => lab([status(5, 'A1', 'corrosion', 'B1')].concat(shielded ? [{ at: 6, op: 'shield', actor: 'A1', owner: 'A1', points: 10 }] : []).concat([ops(10, 'A1', 'B1', [atk({ coef_pm: 1400 })])]), { A1: { modifiers: PRIM['mechanical.family.weakness'] } });
  eq([dmgBy(run(false).ev, 'A1')[0].amount, dmgBy(run(true).ev, 'A1')[0].amount], [65, 93], 'Mechanical weakness: Corroded and unshielded ×0.70 → 140 × 0.7 = 98 → 65.3 → 65; shielded: 93'); }
{ const P = E.profile.resolve(P0).profile, coef = P.statuses.shock.coef_pm;
  const { b } = lab([ops(10, 'B1', 'A1', [{ op: 'status', kind: 'shock', to: 'target' }]), ops(11, 'B1', 'A2', [{ op: 'status', kind: 'shock', to: 'target' }]), ops(12, 'B2', 'A1', [{ op: 'copy', kind: 'shock', from: 'target', to: 'targets', potency_bp: 10000, count: 1 }])].map((e, i) => i === 2 ? Object.assign(e, { target: 'A1' }) : e),
    { A1: { modifiers: PRIM['electronics.family.weakness'] }, A2: { modifiers: PRIM['electronics.family.weakness'] } });
  const s1 = b._ctx.effects.find(b._ctx.byId.A1, 'shock')[0], plain = coef * 100;
  eq(s1.potency, half(plain * 13000, 10000), `Electronics Shock application +30 %: pulse potency ${plain} × 1.3 = ${half(plain * 13000, 10000)} milli on a fresh application`); }
{ // the +30 % applies once: a copied snapshot keeps the source's potency (no second ×1.3)
  const { b } = lab([ops(10, 'B1', 'B2', [{ op: 'status', kind: 'shock', to: 'target' }]), ops(12, 'B1', 'B2', [{ op: 'copy', kind: 'shock', from: 'target', to: 'all_allies', potency_bp: 10000, count: 1 }])],
    { B1: { modifiers: PRIM['electronics.family.weakness'] } });
  const src = b._ctx.effects.find(b._ctx.byId.B2, 'shock')[0], cp = b._ctx.effects.find(b._ctx.byId.B1, 'shock')[0];
  ok(src && cp && cp.potency === src.potency, `a 100 % copy onto an Electronics holder keeps the copied potency ${src && src.potency} (no second application of the weakness)`); }
{ const P = E.profile.resolve(P0).profile, raw = P.statuses.bleed.coef_pm * 100;
  const { b } = lab([ops(10, 'B1', 'A1', [{ op: 'status', kind: 'bleed', to: 'target' }]), ops(10, 'B1', 'A2', [{ op: 'status', kind: 'bleed', to: 'target' }])], { A1: { modifiers: PRIM['organic.family.weakness'] } });
  eq([b._ctx.effects.find(b._ctx.byId.A1, 'bleed')[0].pool, b._ctx.effects.find(b._ctx.byId.A2, 'bleed')[0].pool], [half(raw * 13, 10 * 1000), half(raw, 1000)], 'Organic Bleed application +30 %: the wound units of a fresh application × 1.3 (other holders unchanged)'); }

/* ---------- exact shield ratios (Q9): consumption ÷ absorption, composed without rounding ---------- */
const absorbRun = (holderMods, giver, points, rawMilli, corroded) => {
  const spec = { A1: { modifiers: holderMods || [] }, A2: { modifiers: giver === 'A2' ? PRIM['artifact.family.trait.made_for_a_purpose'] : [] } };
  const { ev } = lab([].concat(corroded ? [status(4, 'A1', 'corrosion', 'B1')] : []).concat([ops(5, giver || 'A1', 'A1', [{ op: 'shield', field: 'pts', to: 'target' }]).ops ? { at: 5, op: 'shield', actor: 'A1', owner: giver || 'A1', points } : null, { at: 10, op: 'damage', actor: 'A1', owner: 'B1', raw_milli: rawMilli }]).filter(Boolean), spec);
  const ab = ev.find(e => e.type === 'shield_absorb'), hp = dmgBy(ev, 'B1', e => e.target === 'A1');
  return [ab ? ab.absorbed : 0, ab ? ab.grants[0].consumed : 0, hp.length ? hp[0].actual : 0];
};
// lab 'shield' grants carry the giver's absorption modifiers through shieldGain (owner = giver)
eq(absorbRun([], 'A1', 100, 150000), [100, 100, 0], 'baseline: a 100-point shield absorbs a 100-damage packet (150 raw × 200 / 300) and is used up');
eq(absorbRun([], 'A2', 100, 150000), [100, 77, 0], 'Made for a Purpose (grant to another teammate, ×1.30): 100 absorbed uses ceil(100 / 1.3) = 77 of 100 points (100 points would absorb 130)');
eq(absorbRun(PRIM['artifact.reinforced.trait.structural_integrity'], 'A1', 100, 225000), [142, 100, 8], 'Structural Integrity (own shield consumption ×0.70): 100 points absorb floor(100 / 0.7) = 142 of a 150 packet; 8 to HP');
eq(absorbRun(PRIM['artifact.family.weakness'].concat(PRIM['artifact.reinforced.trait.structural_integrity']), 'A1', 100, 150000, true), [95, 100, 5], 'primary Artifact Corroded with Structural Integrity: consumption 1.50 × 0.70 = 1.05 → capacity floor(100 / 1.05) = 95; 5 to HP');
eq(absorbRun(PRIM['artifact.family.weakness'], 'A1', 100, 150000, true), [66, 100, 34], 'primary Artifact Corrosion ×1.50 REPLACES the ordinary ×1.25: capacity floor(100 / 1.5) = 66; 34 to HP');
eq(absorbRun([], 'A1', 100, 150000, true), [80, 100, 20], 'ordinary Corrosion ×1.25 (no Artifact weakness): capacity 80; 20 to HP');
eq(absorbRun([], 'A2', 100, 150000, true), [100, 97, 0], 'Made for a Purpose on a Corroded non-Artifact recipient: 1.25 / 1.30 → 100 absorbed uses ceil(96.15) = 97 points');

/* ---------- healing modifiers ---------- */
{ const rich = [{ id: 'botanical.nourishing.trait.rich_soil', hook: 'heal_done', bp: 2500, when: { target_below_half: true } }];
  const { ev } = lab([ops(10, 'A1', 'A2', [{ op: 'heal', coef_pm: 1000, to: 'target' }])], { A1: { modifiers: rich }, A2: { hp: 200 } });
  const { ev: ev2 } = lab([ops(10, 'A1', 'A2', [{ op: 'heal', coef_pm: 1000, to: 'target' }])], { A1: { modifiers: rich }, A2: { hp: 400 } });
  eq([ev.find(e => e.type === 'heal').actual, ev2.find(e => e.type === 'heal').actual], [125, 100], 'heal_done conditional on the recipient (Rich Soil +25 % below half HP): 100 → 125 at 200 / 600; 100 at 400 / 600'); }
{ const roots = [{ id: 'botanical.family.trait.deep_roots_of_life', hook: 'heal_received', bp: 12500, when: { own_source: true, source_kind: 'regen' } }];
  const { b } = lab([ops(10, 'A1', 'A1', [{ op: 'status', kind: 'regen', to: 'self' }]), ops(10, 'A2', 'A2', [{ op: 'status', kind: 'regen', to: 'self' }])], { A1: { hp: 100, modifiers: roots }, A2: { hp: 100 } });
  const hs = b.events().filter(e => e.type === 'heal' && e.status === 'regen' && e.t === 60000).map(e => [e.target, e.actual]), pot = b._ctx.effects.find(b._ctx.byId.A1, 'regen')[0].potency;
  eq(hs, [['A1', half(pot * 12500, 10000 * 1000)], ['A2', half(pot, 1000)]], `heal_received from own Regeneration (Deep Roots +25 %): tick of ${pot} milli → ${half(pot * 12500, 10000 * 1000)} (vs ${half(pot, 1000)} for a holder without the trait)`); }
{ const lr = [{ id: 'organic.family.trait.living_response', hook: 'heal_received', bp: 12500, when: { own_source: true, source_kind: 'lifesteal', self_below_half: true } }];
  const fix = (hp) => lab([ops(10, 'A1', 'A1', [{ op: 'heal', coef_pm: 400, kind: 'lifesteal', to: 'self' }])], { A1: { hp, modifiers: lr } }).ev.find(e => e.type === 'heal').actual;
  eq([fix(200), fix(400)], [50, 40], 'Living Response (Q16) with a FIXTURE-only lifesteal source: own lifesteal +25 % below half HP (40 → 50); above half unchanged'); }

/* ---------- duration, recoil, interception, gauge ---------- */
{ const per = [{ id: 'botanical.blooming.trait.perennial', hook: 'duration', kinds: ['regen'], units: 100 }];
  const { b } = lab([ops(10, 'A1', 'A2', [{ op: 'status', kind: 'regen', to: 'target' }]), ops(10, 'B1', 'B2', [{ op: 'status', kind: 'regen', to: 'target' }]), ops(20, 'B1', 'B2', [{ op: 'copy', kind: 'regen', from: 'target', to: 'all_allies', potency_bp: 10000, count: 1 }])].map((e, i) => i === 2 ? Object.assign(e, { actor: 'A1', target: 'A2' }) : e),
    { A1: { modifiers: per } });
  const mine = b._ctx.effects.find(b._ctx.byId.A2, 'regen')[0], theirs = b._ctx.effects.find(b._ctx.byId.B2, 'regen')[0];
  ok(mine.expiresAt - theirs.expiresAt === 100 * 1000, 'duration modifier (Perennial +100 Regeneration): the owner\'s fresh Regeneration ticks 100 units longer');
  const cp = b._ctx.effects.find(b._ctx.byId.A1, 'regen')[0];
  ok(cp && cp.expiresAt <= mine.expiresAt, 'a copied Regeneration keeps its remaining duration (no second +100)'); }
{ const cb = [{ id: 'elemental.volatile.trait.controlled_blast', hook: 'recoil_mult', bp: 7500, when: { self_shielded: true } }];
  const r = sh => dmgBy(lab([].concat(sh ? [{ at: 5, op: 'shield', actor: 'A1', owner: 'A1', points: 1 }] : []).concat([ops(10, 'A1', 'B1', [{ op: 'recoil', coef_pm: 1400 }])]), { A1: { modifiers: cb } }).ev, 'A1', e => e.source === 'recoil');
  const shielded = r(true), plain = r(false);
  eq([plain[0].amount, shielded[0].amount], [93, 70], 'recoil_mult while shielded (Controlled Blast ×0.75): recoil 140 → 105 → 70 (vs 93 unshielded)'); }
{ const tp = [{ id: 'artifact.protective.trait.true_protector', hook: 'intercepted_mult', bp: 8000 }];
  const { ev } = lab([{ at: 5, op: 'status', actor: 'A2', kind: 'interception', owner: 'A1', params: { data: { protector: 'A1' } } }, ops(10, 'B1', 'A2', [atk({ coef_pm: 1400 })])], { A1: { modifiers: tp } });
  eq(dmgBy(ev, 'B1').map(e => [e.target, e.amount]), [['A1', 75]], 'True Protector (intercepted ×0.80): the protector takes 140 × 0.8 = 112 → 74.7 → 75 instead of 93'); }
{ const reg = Object.assign({}, E.actions.REGISTRY, { 'x.push': { id: 'x.push', name: 'x', slot: 'main', cost: 'low', cooldown: 'low', target: 'ally', ops: [{ op: 'gauge', delta: 25, to: 'target' }] } });
  const w = [{ id: 'elemental.light.trait.weightless', hook: 'advance_mult', bp: 12500 }];
  const b = E.battle.createBattle({ scenario: { id: 'w', teams: { A: [{ actions: ['x.push'], stats: { speed: 200 }, modifiers: w }, {}], B: [{}] } }, profile: E.profile.resolve(P0, ZERO), seed: 1, registry: reg });
  let st = b.advance(); while (st.request.actor !== 'A1') { b.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: [st.request.options.find(o => o.action === 'basic').targets[0][0]] }); st = b.advance(); }
  b.decide({ action: 'x.push', targets: ['A2'] });
  const g = b.events().find(e => e.type === 'gauge_shift' && e.target === 'A2');
  eq(g.after - g.before, 31.25 * 1e9, 'advance_mult on the owner\'s chosen active (Weightless +25 %): advance 25 → 31.25 gauge'); }
{ const el = [{ id: 'botanical.flexible.trait.elastic_recovery', hook: 'delay_taken', bp: 7500 }];
  const { ev } = lab([{ at: 60, op: 'delay', actor: 'A1', gauge: 20 }], { A1: { modifiers: el } });
  const g = ev.find(e => e.type === 'gauge_shift' && e.target === 'A1');
  eq(g.before - g.after, 15 * 1e9, 'delay_taken (Elastic Recovery ×0.75): a 20-gauge delay removes 15'); }
{ // resource-keyed gauge rate (Acceleration +30 % while Momentum > 0, R12)
  const acc = PRIM['mechanical.fast.trait.acceleration'];
  const { b, ev } = lab([ops(10, 'A1', 'A1', [{ op: 'resource', name: 'momentum', gain: 1, to: 'self' }]), ops(20, 'A1', 'A1', [{ op: 'spend', name: 'momentum', up_to: 1 }])], { A1: { modifiers: acc } });
  const rc = ev.filter(e => e.type === 'rate_change' && e.actor === 'A1').map(e => [e.t / 1000, e.key, e.bp, e.rate_bp]);
  eq(rc, [[10, 'mod:mechanical.fast.trait.acceleration', 3000, 13000], [20, 'mod:mechanical.fast.trait.acceleration', null, 10000]], 'Acceleration: +30 % rate when Momentum becomes > 0 (13000), removed at 0 (10000)');
  ok(b.view().actors.find(a => a.id === 'A1').rate_bp === 10000, 'the view shows the current rate from the same modifier source'); }

/* ---------- history interface ---------- */
{ const { b } = lab([{ at: 5, op: 'status', actor: 'A1', kind: 'barrier', owner: 'A1', params: { charges: 1 } }, ops(10, 'B1', 'A1', [atk({ coef_pm: 600, type: 'fire' })]), ops(11, 'B1', 'A1', [atk({ coef_pm: 600, type: 'sonic' })]), ops(12, 'B1', 'A1', [{ op: 'damage', coef_pm: 100, type: 'toxic' }])]);
  eq([b._ctx.byId.A1.hist.landed, b._ctx.byId.A1.hist.taken], [['fire', 'sonic'], 'toxic'], 'history: the last two landed direct-hit types (the first was Barrier-blocked — still landed) and the last damage type received (a DoT-like toxic packet)'); }

/* ---------- 4B trait keys map onto the same hooks; validation ---------- */
{ const run = (sp) => dmgBy(lab([status(5, 'A1', 'corrosion', 'B1'), ops(10, 'A1', 'B1', [atk({ coef_pm: 1400 })])], { A1: sp }).ev, 'A1')[0].amount;
  eq([run({ traits: { corrosion_out_bp: 7000 } }), run({ modifiers: PRIM['mechanical.family.weakness'] })], [65, 65], 'the 4B trait key corrosion_out_bp and the namespaced modifier give the same result (65)');
  const { b } = lab([ops(10, 'A1', 'A1', [{ op: 'resource', name: 'charge', gain: 9, to: 'self' }])], { A1: { traits: { resource_cap: { charge: 2 } } } });
  eq(b._ctx.byId.A1.res.charge, 8, 'resource_cap (4B trait key → hook): Charge cap 6 + 2 = 8'); }
for (const [m, msg] of [[{ id: 'x', hook: 'type_taken' }, 'a non-namespaced id'], [{ id: 'a.b', hook: 'teleport' }, 'an unknown hook'], [{ id: 'a.b', hook: 'crit_chance', when: { moon_full: true } }, 'an unknown condition'], [{ id: 'a.b', hook: 'crit_chance', bp: 1.5 }, 'a fractional bp']]) {
  let t = false; try { E.ops.normalizeModifiers({ modifiers: [m] }); } catch (e) { t = true; } ok(t, 'modifiers: rejects ' + msg);
}
ok(/^0\.1[5-9]\.\d+-4C$/.test(E.battle.ENGINE_VERSION), 'engine 0.15.0-4C or later 4C-A step');

console.log(errors.length ? `\n${errors.length} modifier check(s) FAILED` : '\nall modifier checks passed');
process.exit(errors.length ? 1 : 0);
