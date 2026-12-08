/* SnapMon PvE engine — built-in lab scenarios (Phase 4A). Abstract P0 combatants only (spec §8: no captured monsters,
   no catalogue data). Stats come from the profile; presets apply the profile's asymmetric seeds (spec §4 P3). */
(function (root, factory) {
  'use strict';
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.scenarios = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const n = (k, spec) => Array.from({ length: k }, (_, i) => Object.assign({ name: (spec && spec.name || 'P0') + ' ' + (i + 1) }, spec || {}));
  const LAB = ['lab.strike', 'lab.heavy', 'lab.sweep', 'lab.double', 'lab.jab'];
  const S = {
    duel: { id: 'duel', note: '1 vs 1, P0 matched identity, basic action only', teams: { A: n(1), B: n(1) } },
    '2v2': { id: '2v2', note: 'initial player party size', teams: { A: n(2), B: n(2) } },
    '3v3': { id: '3v3', note: 'standard test size', teams: { A: n(3), B: n(3) } },
    '3v3-lab': { id: '3v3-lab', note: '3 vs 3 with the synthetic lab actions (costs, cooldowns, Quick Action, multi-hit, AoE)', teams: { A: n(3, { actions: LAB }), B: n(3, { actions: LAB }) } },
    '3v1-boss': { id: '3v1-boss', note: 'P3: 3 vs 1 boss (HP ×4 seed)', teams: { A: n(3), B: [{ name: 'Boss', preset: 'boss' }] } },
    '3v15-swarm': { id: '3v15-swarm', note: 'P3: 3 vs 15 weak foes (HP ×0.25, Attack ×0.35 seeds)', teams: { A: n(3, { actions: LAB }), B: n(15, { name: 'Swarm', preset: 'swarm' }) } },
    '5v10': { id: '5v10', note: 'P3: 5 vs 10', teams: { A: n(5), B: n(10) } },
    'speed-150-100-80': { id: 'speed-150-100-80', note: 'Speed 150/100/80 vs a durable target; turn-share fixture',
      teams: { A: [{ name: 'Fast', mult_bp: { speed: 15000 } }, { name: 'Normal' }, { name: 'Slow', mult_bp: { speed: 8000 } }], B: [{ name: 'Wall', mult_bp: { hp: 1000000 } }] } },
  };
  return { BUILTIN: S, names: Object.keys(S) };
});
