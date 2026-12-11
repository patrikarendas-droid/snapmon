// Behavioural baseline of the 4E-1 synthetic fixtures across Phase 4C (D-082: "keep 14-case digest ef748e8067aab467
// byte-identical where possible; any intentional mismatch requires exact old / new expected change, independent
// justification, regression test, and documented fingerprint / version migration").
// The 14 Combat Laboratory determinism cases are re-run on the CURRENT engine with full event logs. Their LEGACY PROJECTION
// maps the run-identity fields of battle_start (engine, profile, profile hash) to the 0.13.0-4E1 / p0@0.4.0 baseline and
// removes ONLY the fields listed in POST_BASELINE (each added by a named 4C step, documented in docs/pve/ENGINE.md §17).
// The projected traces must reproduce the frozen baseline fingerprints of ff71a25 exactly, event for event: no event may be
// added, removed, reordered or changed in any other field, so the synthetic fixtures behave exactly as accepted (D-081).
// The current digest itself is checked by tests/combat-lab.js (src/combat-lab/expected.js, regenerated per version).
// Usage: node tests/pve-baseline.js
'use strict';
const E = require('../src/pve/index.js'), M = require('../src/combat-lab/model.js');
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };

// frozen from src/combat-lab/expected.js at ff71a25 (Build 43 baseline, owner phone MATCH 14/14, D-081) — never regenerate
const BASELINE = { engine: '0.13.0-4E1', profile: 'p0@0.4.0', profile_hash: '636a2181d1c7e4d3', digest: 'ef748e8067aab467', cases: {
  'basics#1': '4b4d5d738b891786', 'basics#2': 'ecd1d1d0b28b580b', 'speed#1': 'ef0719b62d773b95', 'speed#2': '053cda5bba143dfa', 'dot#1': '61dcf3b6fb8463e6',
  'dot#2': 'bcce23034d704efc', 'defense#1': '28c8b389152a54ef', 'defense#2': '6bb3e01848336e47', 'prism#1': '9a58ea59f81663dc', 'prism#2': '8caa4f2205c102fb',
  'boss#1': '7b7a2ab9e7c6ea6e', 'boss#2': '8c19d27be78082b3', 'swarm#1': '4d01fc98e9ab0fe4', 'swarm#2': 'bbb7463063263f7e' } };
// fields added to existing event types after the baseline: { eventType: { field: '4C step and reason' } }. Every entry must
// be documented in docs/pve/ENGINE.md §17; a field listed here is ADDITIVE evidence, never a behaviour change.
const POST_BASELINE = {
  action_used: { choice: '4C-A2: the staged choice of a choice action (absent for ordinary actions)' },
  status_refresh: { delta: '4C-A6: the accepted delta (Relay copies only this, Q1)', changed: '4C-A4: changed false on a reapplication that changes nothing (absent when it changes)', clipped_pulses: '4C-A4: explicit Shock pulse clip', max_pulses: '4C-A4: the profile limit that clipped' },
  status_stack: { delta: '4C-A6: accepted delta', changed: '4C-A4: changed false (Bleed: nothing added)' }, // NOT dropped: Poison events always carried it; Bleed's new dropped (only when > 0) never occurs in the presets
  status_apply: { delta: '4C-A6: accepted delta', clipped_pulses: '4C-A4: explicit Shock pulse clip', max_pulses: '4C-A4: the profile limit that clipped' }, // dropped: see status_stack
  status_transfer: { initiator: '4C-A4: the actor causing the transfer', accepted: '4C-A4: accepted part', kept: '4C-A4: part kept by the source' },
  status_remove: { initiator: '4C-A4: transfer initiator', by: '4C-A4/A5: consuming / cleansing / dispelling actor', action: '4C-A5: the active that cleansed / dispelled' },
  hit: { damage_type: '4C-A5: primary damage type (before impact)', marks: '4C-A5: target marks before impact', prev_type: '4C-A5: previous landed direct type on the target', taunted_by: '4C-A5: Taunt in force when chosen (Q4)' },
  avoided: { damage_type: '4C-A5', marks: '4C-A5', taunted_by: '4C-A5' },
  attack_initiated: { taunted_by: '4C-A5: Taunt in force when chosen (Q4)' },
  action_resolved: { slot: '4C-A5: main / quick' },
  damage: { crossed: '4C-A5: HP thresholds crossed downward (75 / 50 / 25 %)' },
  defeat: { poison: '4C-A5: per-owner remaining Poison before clearing (Colonize)' },
  gauge_shift: { via: '4C-A5: chosen / reaction / … source of the shift' },
  energy_gain: { by: '4C-A5: the actor whose ability caused another actor\'s gain' },
};

function project(ev) {
  const e = Object.assign({}, ev);
  if (e.type === 'battle_start') Object.assign(e, { engine: BASELINE.engine, profile: BASELINE.profile, profile_hash: BASELINE.profile_hash });
  for (const f of Object.keys(POST_BASELINE[e.type] || {})) delete e[f];
  return e;
}
const P = M.profile();
const rows = M.DETERMINISM_CASES.map(c => {
  const preset = M.presetById(c.preset);
  const r = E.sim.run({ scenario: JSON.parse(JSON.stringify(preset.scenario)), profile: P, seed: c.seed, log: 'full', policies: { A: c.A, B: c.B } });
  const evs = r.battle.events(), own = new E.core.Fingerprint(), legacy = new E.core.Fingerprint();
  for (const ev of evs) { own.update(E.core.canonical(ev)); legacy.update(E.core.canonical(project(ev))); }
  if (r.summary.outcome && r.summary.outcome.type === 'unresolved') { own.update('unresolved:' + r.summary.outcome.reason); legacy.update('unresolved:' + r.summary.outcome.reason); }
  return { id: c.id, current: r.summary.fingerprint, recomputed: own.digest(), legacy: legacy.digest(), events: evs.length };
});
ok(rows.length === 14 && rows.every(x => x.recomputed === x.current), 'the fingerprint recomputed from the full event log equals the engine\'s own fingerprint (14 cases)');
const bad = rows.filter(x => x.legacy !== BASELINE.cases[x.id]);
ok(bad.length === 0, `legacy projection of all 14 cases = the frozen 0.13.0-4E1 baseline fingerprints (only battle_start identity mapped; post-baseline fields stripped: ${Object.entries(POST_BASELINE).map(([t, f]) => t + '.' + Object.keys(f).join('/')).join(', ') || 'none'})` + (bad.length ? ': ' + bad.map(x => `${x.id} ${x.legacy} ≠ ${BASELINE.cases[x.id]}`).join('; ') : ''));
const digest = String(E.core.hashString(rows.map(x => x.id + '=' + x.legacy).join('|')));
ok(digest === BASELINE.digest, `legacy digest ${digest} = baseline ${BASELINE.digest} (Build 43, owner-verified MATCH 14/14)`);
ok(E.battle.ENGINE_VERSION !== BASELINE.engine ? rows.every(x => x.current !== x.legacy) : true, `the current engine (${E.battle.ENGINE_VERSION}) records its own identity in battle_start, so current fingerprints differ from the baseline only through the documented projection`);
console.log(errors.length ? `\n${errors.length} baseline check(s) FAILED` : '\nall baseline checks passed');
process.exit(errors.length ? 1 : 0);
