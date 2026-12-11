// 4C-A7 (D-082 R2 / R9 / R13, D-083 Q3 / Q13): additional targets, splash from the resolved raw, called-attack selection and
// eligibility, hit-evidence gates. Hand-computed (A = D = 100, K = 200; variance 0 unless stated).
//   additional:N — lowest HP % OTHER living enemies, stable actor order on ties; additional_linked:N — linked partners first
//   splash from_hit — an exact share of the first hit's RESOLVED raw (its variance roll included, no second roll)
//   Pack Tactics shape — call only after a LANDED hit on a target marked BEFORE the hit (Q3); the ally = highest effective
//   Attack (Strength counts), stable tie, Stunned / Frozen excluded, Silence allowed (R2); a victim defeated by the hit →
//   the call is skipped without cost; the ally is re-checked at execution; the lab fixture lab.pack is unchanged
// Usage: node tests/pve-targets.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'));
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const ZERO = { variance: { damage_bp: 0, heal_bp: 0 }, hit: { crit_chance_bp: 0 } };
const PACK = { id: 'x.pack', name: 'x', slot: 'main', cost: 'high', cooldown: 'high', target: 'enemy',
  ops: [{ op: 'attack', hits: [{ coef_pm: 1800, type: 'physical' }] }, { op: 'call_basic', ally: 'strongest_ally', exclude_controlled: true, if_hit: { landed: true, marked: true } }] };
const SPLASH = { id: 'x.splash', name: 'x', slot: 'main', cost: 'low', cooldown: 'low', target: 'enemy', ops: [{ op: 'attack', hits: [{ coef_pm: 1800, type: 'physical' }] }, { op: 'damage', from_hit: 4000, to: 'additional:2' }] };
const LINKED = { id: 'x.linked', name: 'x', slot: 'main', cost: 'low', cooldown: 'low', target: 'enemy', ops: [{ op: 'status', kind: 'vulnerability', to: 'additional_linked:2' }] };
const REG = Object.assign({}, E.actions.REGISTRY, { 'x.pack': PACK, 'x.splash': SPLASH, 'x.linked': LINKED });
function battle(teams, events, override, seed) {
  return E.battle.createBattle({ scenario: { id: 'tg', teams, labEvents: events || [] }, profile: E.profile.resolve(P0, override === undefined ? ZERO : override), seed: seed || 2, registry: REG });
}
function toActor(b, id) { let s = b.advance(); while (s.status === 'decision' && s.request.actor !== id) { b.decide(s.request.used && s.request.used.main ? { end: true } : { action: 'basic', targets: [s.request.options.find(o => o.action === 'basic').targets[0][0]] }); s = b.advance(); } return s; }
const FAST = { stats: { speed: 300 }, energy: 10 }, BIG = { mult_bp: { hp: 10000 } };

/* ---------- additional targets (R13) ---------- */
{ const b = battle({ A: [Object.assign({ actions: ['x.splash'] }, FAST)], B: [Object.assign({}, BIG), { hp: 300 }, { hp: 300 }, {}] });
  toActor(b, 'A1'); b.decide({ action: 'x.splash', targets: ['B1'] });
  const ev = b.events(), sp = ev.filter(e => e.type === 'damage' && e.source === 'splash');
  // main 1.8A = 180 raw → splash 40 % of 180 000 milli = 72 000 → 72 × 200 / 300 = 48 on each of the two lowest-HP % OTHERS
  eq(sp.map(e => [e.target, e.amount, e.direct]), [['B2', 48], ['B3', 48]].map(x => x.concat(false)), 'additional:2 = the two lowest HP % other enemies (B2, B3 tied at 50 %: actor order); splash = 40 % of the main raw → 48, non-direct'); }
{ const b = battle({ A: [Object.assign({ actions: ['x.splash'] }, FAST)], B: [Object.assign({}, BIG), { hp: 300 }, {}, {}] }, null, { hit: { crit_chance_bp: 0 } }, 9);
  toActor(b, 'A1'); b.decide({ action: 'x.splash', targets: ['B1'] });
  const ev = b.events(), v = ev.find(e => e.type === 'hit' && e.actor === 'A1').variance_bp, sp = ev.find(e => e.type === 'damage' && e.source === 'splash' && e.target === 'B2');
  const draws = b.summary().rngDraws;
  // resolved raw = 180 000 × v / 10000 (floor); splash = 40 % of it, exact: round_half_up(0.4 × floor(180000 v / 10000) / 1000 × 2 / 3)
  const raw = Math.floor(180000 * v / 10000), want = Math.floor((2 * Math.floor(raw * 4000 / 10000) * 2 + 3000) / (2 * 3000));
  ok(v !== 10000 && sp.amount === want && sp.variance_bp == null, `splash from the RESOLVED raw (main roll ${v} bp → ${raw} milli → splash ${want}); the splash itself carries no variance roll (draws ${draws})`); }
{ const b = battle({ A: [Object.assign({ actions: ['x.linked'] }, FAST)], B: [Object.assign({}, BIG), { hp: 300 }, {}, {}] });
  const C = b._ctx; toActor(b, 'A1'); C.installLink(C.byId.A1, C.byId.B1, C.byId.B4, 300);
  b.decide({ action: 'x.linked', targets: ['B1'] });
  eq(b.events().filter(e => e.type === 'status_apply' && e.status === 'vulnerability').map(e => e.target), ['B4', 'B2'], 'additional_linked:2 = the target\'s linked partner first (B4, full HP), then the lowest HP % other (B2) — Chain Signal priority'); }

/* ---------- called attacks: Pack Tactics shape (R2, Q3) ---------- */
function pack(spec, events, override) {
  const b = battle({ A: [Object.assign({ actions: ['x.pack'] }, FAST), Object.assign({}, spec.A2), Object.assign({}, spec.A3)], B: [Object.assign({}, spec.B1 || BIG)] }, events, override);
  toActor(b, 'A1'); b.decide({ action: 'x.pack', targets: ['B1'] });
  const ev = b.events(); return { ev, called: ev.filter(e => e.type === 'called_attack').map(e => e.ally), skip: ev.filter(e => e.type === 'reaction_skip' && e.def === 'called'), b };
}
const mark = { at: 1, op: 'status', actor: 'B1', kind: 'hunt', owner: 'A2' };
eq(pack({}, [mark]).called, ['A2'], 'marked target, landed hit: one ally basic is called; equal Attack → stable actor order (A2)');
eq(pack({}, [mark, { at: 1, op: 'status', actor: 'A3', kind: 'strength', owner: 'A3' }]).called, ['A3'], 'the ally with the highest EFFECTIVE Attack (A3 with Strength) is called');
eq(pack({}, [mark, { at: 1, op: 'status', actor: 'A3', kind: 'strength', owner: 'A3' }, { at: 1, op: 'status', actor: 'A3', kind: 'freeze', owner: 'B1' }]).called, ['A2'], 'a Frozen ally is not eligible: the next strongest (A2) is called');
eq(pack({}, [mark, { at: 1, op: 'status', actor: 'A3', kind: 'strength', owner: 'A3' }, { at: 1, op: 'status', actor: 'A3', kind: 'silence', owner: 'B1' }]).called, ['A3'], 'Silence still allows the called basic attack (A3 called)');
eq(pack({}, []).called, [], 'an UNMARKED target: the 1.8A hit only, no call (Q3)');
{ const r = pack({}, [mark, { at: 1, op: 'evasion', actor: 'B1', bp: 20000 }]); eq([r.called, r.ev.some(e => e.type === 'avoided' && e.actor === 'A1')], [[], true], 'a MISS on a marked target: no call (hit-delivered effect needs a landed hit)'); }
{ const r = pack({ B1: { hp: 50 } }, [mark]); const cs = r.ev.filter(e => e.type === 'reaction_skip' && e.def === 'called');
  ok(!r.called.length && cs.length === 1 && cs[0].reason === 'no_effect' && r.b.summary().chain.paid.A === 0, 'the hit defeats the marked victim: the queued call is skipped at execution without cost (no retarget, no wasted capacity)'); }
{ const r = pack({}, [mark, { at: 1, op: 'status', actor: 'A1', kind: 'barrier', owner: 'A1' }].concat([{ at: 1, op: 'status', actor: 'B1', kind: 'barrier', owner: 'B1' }]));
  eq([r.called, r.ev.some(e => e.type === 'barrier_block')], [['A2'], true], 'a Barrier-blocked hit still LANDED: the call happens'); }
{ // execution re-check: the chosen ally becomes Stunned between the call being queued and executed
  const b = battle({ A: [Object.assign({ actions: ['x.pack'] }, FAST), {}], B: [BIG] }, [mark]); const C = b._ctx;
  toActor(b, 'A1'); const orig = C.chain.enqueueCalled; C.chain.enqueueCalled = (...x) => { orig(...x); C.effects.apply(C.byId.A2, 'stun', { owner: 'B1', source: 'lab' }); };
  b.decide({ action: 'x.pack', targets: ['B1'] });
  ok(!b.events().some(e => e.type === 'called_attack') && b.events().some(e => e.type === 'reaction_skip' && e.def === 'called' && e.reason === 'no_effect'), 'the ally is re-checked at execution: Stunned meanwhile → no call, no substitution, no cost'); }
{ // the synthetic lab fixture lab.pack keeps its accepted behaviour (first other ally, no mark / control rule)
  const b = battle({ A: [Object.assign({ actions: ['lab.pack'] }, FAST), {}], B: [BIG] });
  toActor(b, 'A1'); b.decide({ action: 'lab.pack', targets: ['B1'] });
  eq(b.events().filter(e => e.type === 'called_attack').map(e => e.ally), ['A2'], 'lab.pack (fixture) still calls the first other ally on an unmarked target'); }

console.log(errors.length ? `\n${errors.length} target check(s) FAILED` : '\nall target checks passed');
process.exit(errors.length ? 1 : 0);
