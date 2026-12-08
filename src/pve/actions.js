/* SnapMon PvE engine — action definitions (Phase 4A).
   Only two kinds exist in 4A:
     • the universal basic action (spec §3/§4.1: free main action, 0.8A Physical, +2 Energy when CHOSEN);
     • synthetic `lab.*` test actions that exercise costs, cooldowns, bonus actions, multi-hit and multi-target
       resolution. They are fixtures for the engine, NOT the family/group ability registry (milestone 4C).
   Every magnitude is a profile key; no balance number is written here. */
(function (root, factory) {
  'use strict';
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.actions = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  /* Definition shape:
     { id, name, slot: 'main'|'bonus', cost: <profile.costs key>, cooldown: <profile.cooldowns key>,
       target: 'enemy' | 'enemy_all' | 'self' | 'ally' | 'none',
       hits: [ { coef: { basic: true } | { magnitude: <profile.magnitudes_pm key> }, type, pen_bp? } ],   // direct hits per target
       basic?: true, lab?: true } */
  const BASIC = { id: 'basic', name: 'Basic attack', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', hits: [{ coef: { basic: true } }], basic: true };
  const LAB = [
    { id: 'lab.strike', name: 'Lab strike (main/low, base attack)', slot: 'main', cost: 'low', cooldown: 'low', target: 'enemy', hits: [{ coef: { magnitude: 'base_attack' }, type: 'physical' }] },
    { id: 'lab.heavy', name: 'Lab heavy (main/high, heavy, 20 % penetration)', slot: 'main', cost: 'high', cooldown: 'high', target: 'enemy', hits: [{ coef: { magnitude: 'heavy' }, type: 'physical', pen_bp: 2000 }] },
    { id: 'lab.sweep', name: 'Lab sweep (main/med, all enemies, ordinary)', slot: 'main', cost: 'med', cooldown: 'med', target: 'enemy_all', hits: [{ coef: { magnitude: 'ordinary' }, type: 'physical' }] },
    { id: 'lab.double', name: 'Lab double (main/low, two ordinary hits)', slot: 'main', cost: 'low', cooldown: 'low', target: 'enemy', hits: [{ coef: { magnitude: 'ordinary' }, type: 'physical' }, { coef: { magnitude: 'ordinary' }, type: 'physical' }] },
    { id: 'lab.jab', name: 'Lab jab (bonus/low, minor)', slot: 'bonus', cost: 'bonus_low', cooldown: 'bonus_low', target: 'enemy', hits: [{ coef: { magnitude: 'minor' }, type: 'physical' }] },
    { id: 'lab.focus', name: 'Lab focus (main/low, self, no effect)', slot: 'main', cost: 'low', cooldown: 'low', target: 'self', hits: [] },
  ].map(d => Object.assign({ lab: true }, d));
  const REGISTRY = Object.freeze(Object.fromEntries([BASIC, ...LAB].map(d => [d.id, Object.freeze(d)])));

  // resolve a definition against a profile: concrete cost, cooldown (time units), coefficients (per-mille)
  function resolve(def, profile) {
    const cost = profile.costs[def.cost], cooldown = profile.cooldowns[def.cooldown];
    if (!Number.isSafeInteger(cost) || !Number.isSafeInteger(cooldown)) throw new Error(`action ${def.id}: unknown cost/cooldown tier`);
    const hits = def.hits.map(h => {
      const coefPm = h.coef.basic ? profile.basic_attack.coef_pm : profile.magnitudes_pm[h.coef.magnitude];
      if (!Number.isSafeInteger(coefPm)) throw new Error(`action ${def.id}: unknown magnitude`);
      const type = h.coef.basic ? profile.basic_attack.damage_type : h.type;
      if (!profile.damage.damage_types.includes(type)) throw new Error(`action ${def.id}: unknown damage type ${type}`);
      return { coefPm, type, penBp: h.pen_bp || 0 };
    });
    return { id: def.id, slot: def.slot, cost, cooldown, target: def.target, hits, basic: !!def.basic, isAttack: hits.length > 0 && /^enemy/.test(def.target) };
  }
  return { REGISTRY, BASIC_ID: 'basic', resolve };
});
