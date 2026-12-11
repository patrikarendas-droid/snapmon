/* SnapMon PvE engine — action definitions.
   • the universal basic action (spec §3/§4.1: free main action, 0.8A Physical, +2 Energy when CHOSEN — D-036);
   • synthetic `lab.*` test actions (4A: costs/cooldowns/Quick Action/multi-hit/AoE; 4B: statuses, protection, controls,
     timeline, resources, called attacks, detonation…). They are engine fixtures built from the op vocabulary
     (src/pve/ops.js), NOT the family/group ability registry (milestone 4C; metadata in src/pve/registry.js). Magnitudes are
     profile keys; an attack hit may instead carry an explicit authored coefficient `coef_pm` (4C-A1).
   Definition: { id, name, slot: 'main'|'quick' (Quick Action, D-046; formerly 'bonus'), cost, cooldown (profile tier keys;
                 the Quick tier keeps its legacy key `bonus_low`),
                 target: 'enemy' | 'enemy_all' | 'self' | 'ally' (teammate, not self) | 'team' (incl. self) | 'none',
                 hits? (4A shorthand for one attack op) | ops: [...] } */
(function (root, factory) {
  'use strict';
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.actions = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const atk = (hits, onHit) => ({ op: 'attack', hits, on_hit: onHit });
  const BASIC = { id: 'basic', name: 'Basic attack', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', hits: [{ basic: true }], basic: true };
  const L = (id, name, slot, cost, target, ops, extra) => Object.assign({ id, name, slot, cost, cooldown: extra && extra.cooldown || cost, target, ops, lab: true }, extra || {});
  const LAB = [
    // 4A fixtures (unchanged behaviour)
    L('lab.strike', 'Lab strike (main/low, base attack)', 'main', 'low', 'enemy', [atk([{ magnitude: 'base_attack', type: 'physical' }])]),
    L('lab.heavy', 'Lab heavy (main/high, heavy, 20 % penetration)', 'main', 'high', 'enemy', [atk([{ magnitude: 'heavy', type: 'physical', pen_bp: 2000 }])]),
    L('lab.sweep', 'Lab sweep (main/med, all enemies, ordinary)', 'main', 'med', 'enemy_all', [atk([{ magnitude: 'ordinary', type: 'physical' }])]),
    L('lab.double', 'Lab double (main/low, two ordinary hits)', 'main', 'low', 'enemy', [atk([{ magnitude: 'ordinary', type: 'physical' }, { magnitude: 'ordinary', type: 'physical' }])]),
    L('lab.jab', 'Lab jab (quick/low, minor)', 'quick', 'bonus_low', 'enemy', [atk([{ magnitude: 'minor', type: 'physical' }])]),
    L('lab.focus', 'Lab focus (main/low, self, no effect)', 'main', 'low', 'self', []),
    // 4B fixtures
    L('lab.ember', 'Lab ember: hit + Burn on hit', 'main', 'low', 'enemy', [atk([{ magnitude: 'base_attack', type: 'fire' }], [{ op: 'status', kind: 'burn', to: 'target' }])]),
    L('lab.venom', 'Lab venom: Poison ×2 (standalone, no accuracy roll)', 'main', 'low', 'enemy', [{ op: 'status', kind: 'poison', stacks: 2, to: 'target' }]),
    L('lab.rend', 'Lab rend: hit + Bleed on hit', 'main', 'low', 'enemy', [atk([{ magnitude: 'ordinary', type: 'physical' }], [{ op: 'status', kind: 'bleed', to: 'target' }])]),
    L('lab.zap', 'Lab zap: Shock', 'main', 'low', 'enemy', [{ op: 'status', kind: 'shock', to: 'target' }]),
    L('lab.mend', 'Lab mend: heal ordinary + Regeneration', 'main', 'low', 'team', [{ op: 'heal', magnitude: 'ordinary', to: 'target' }, { op: 'status', kind: 'regen', to: 'target' }]),
    L('lab.ward', 'Lab ward: shield ordinary', 'main', 'low', 'team', [{ op: 'shield', magnitude: 'ordinary', to: 'target' }]),
    L('lab.brace', 'Lab brace: Guard + shield (self)', 'main', 'low', 'self', [{ op: 'status', kind: 'guard', to: 'self' }, { op: 'shield', magnitude: 'ordinary', to: 'self' }]),
    L('lab.barrier', 'Lab barrier: 1 Barrier charge', 'main', 'low', 'team', [{ op: 'barrier', charges: 1, to: 'target' }]),
    L('lab.hunt', 'Lab hunt: hit + Hunt mark', 'main', 'low', 'enemy', [atk([{ magnitude: 'ordinary', type: 'physical' }], [{ op: 'status', kind: 'hunt', to: 'target' }])]),
    L('lab.hex', 'Lab hex: Vulnerability + Exposure', 'main', 'low', 'enemy', [{ op: 'status', kind: 'vulnerability', to: 'target' }, { op: 'status', kind: 'exposure', to: 'target' }]),
    L('lab.blight', 'Lab blight: Decay + Corrosion', 'main', 'low', 'enemy', [{ op: 'status', kind: 'decay', to: 'target' }, { op: 'status', kind: 'corrosion', to: 'target' }]),
    L('lab.empower', 'Lab empower: Empowerment (fire)', 'main', 'low', 'team', [{ op: 'status', kind: 'empowerment', type: 'fire', to: 'target' }]),
    L('lab.rally', 'Lab rally: Strength', 'main', 'low', 'team', [{ op: 'status', kind: 'strength', to: 'target' }]),
    L('lab.freeze', 'Lab freeze', 'main', 'high', 'enemy', [{ op: 'status', kind: 'freeze', to: 'target' }]),
    L('lab.stun', 'Lab stun', 'main', 'high', 'enemy', [{ op: 'status', kind: 'stun', to: 'target' }]),
    L('lab.silence', 'Lab silence', 'main', 'med', 'enemy', [{ op: 'status', kind: 'silence', to: 'target' }]),
    L('lab.taunt', 'Lab taunt (enemy must target the caster)', 'main', 'low', 'enemy', [{ op: 'status', kind: 'taunt', data: null, to: 'target' }], { taunt: true }),
    L('lab.haste', 'Lab haste', 'main', 'low', 'team', [{ op: 'status', kind: 'haste', to: 'target' }]),
    L('lab.chill', 'Lab chill', 'main', 'low', 'enemy', [{ op: 'status', kind: 'chill', to: 'target' }]),
    L('lab.push', 'Lab push: advance a teammate 25', 'main', 'low', 'ally', [{ op: 'gauge', delta: 25, to: 'target' }]),
    L('lab.anchor', 'Lab anchor: gauge lock', 'main', 'low', 'team', [{ op: 'status', kind: 'gauge_lock', to: 'target' }]),
    L('lab.bodyguard', 'Lab bodyguard: intercept the next hit on a teammate', 'main', 'high', 'ally', [{ op: 'status', kind: 'interception', to: 'target' }, { op: 'shield', magnitude: 'ordinary', to: 'self' }]),
    L('lab.prism', 'Lab prism: shield + reflection', 'main', 'high', 'team', [{ op: 'shield', magnitude: 'ordinary', to: 'target' }, { op: 'status', kind: 'reflect', to: 'target' }]),
    L('lab.reckless', 'Lab reckless: heavy hit + recoil', 'main', 'low', 'enemy', [atk([{ magnitude: 'heavy', type: 'physical' }]), { op: 'recoil', magnitude: 'base_attack' }]),
    L('lab.pack', 'Lab pack: hit + one ally basic attack (called, 2 capacity)', 'main', 'high', 'enemy', [atk([{ magnitude: 'base_attack', type: 'physical' }]), { op: 'call_basic' }]),
    L('lab.detonate', 'Lab detonate Burn (60 %)', 'main', 'high', 'enemy', [{ op: 'detonate', kind: 'burn', bp: 6000, to: 'target' }]),
    L('lab.transmute', 'Lab convert Poison → Burn (60 %)', 'main', 'high', 'enemy', [{ op: 'convert', kind: 'poison', into: 'burn', to: 'target' }]),
    L('lab.spread', 'Lab spread Burn to 2 others (75 %)', 'main', 'high', 'enemy', [{ op: 'copy', kind: 'burn', from: 'target', to: 'all_enemies', potency_bp: 7500 }]),
    L('lab.cleanse', 'Lab cleanse one harmful effect', 'main', 'low', 'team', [{ op: 'cleanse', n: 1, to: 'target' }]),
    L('lab.purge', 'Lab dispel one beneficial effect', 'main', 'low', 'enemy', [{ op: 'dispel', n: 1, to: 'target' }]),
    L('lab.charge', 'Lab charge: +2 Charge', 'main', 'low', 'self', [{ op: 'resource', name: 'charge', gain: 2, to: 'self' }]),
    // 4E-1 revision (D-046): Quick Actions that change what the Main Action can do in the same turn
    L('lab.spark', 'Lab spark (quick): +2 Energy', 'quick', 'bonus_low', 'self', [{ op: 'energy', gain: 2, to: 'self' }]),
    L('lab.sharpen', 'Lab sharpen (quick): Strength on self', 'quick', 'bonus_low', 'self', [{ op: 'status', kind: 'strength', to: 'self' }]),
    L('lab.predict', 'Lab predictive routing (quick): next reaction of a teammate costs 1 less', 'quick', 'bonus_low', 'team', [{ op: 'status', kind: 'predictive', to: 'target' }]),
  ];
  const REGISTRY = Object.freeze(Object.fromEntries([BASIC, ...LAB].map(d => [d.id, Object.freeze(d)])));

  // the Attack coefficient (per mille) of one attack hit: the basic attack's, an EXPLICIT authored `coef_pm` (4C-A1: real
  // definitions carry their exact P0 seed, e.g. 1.4A = 1400) or a profile magnitude key (synthetic lab fixtures). Exactly
  // one source per hit. Shared by resolve(), the attack op (src/pve/ops.js) and the AI scoring (src/pve/sim.js).
  function hitCoefPm(h, profile) {
    if (h.basic) return profile.basic_attack.coef_pm;
    if (h.coef_pm != null) return h.coef_pm;
    return profile.magnitudes_pm[h.magnitude];
  }
  function resolve(def, profile) {
    const cost = profile.costs[def.cost], cooldown = profile.cooldowns[def.cooldown];
    if (!Number.isSafeInteger(cost) || !Number.isSafeInteger(cooldown)) throw new Error(`action ${def.id}: unknown cost/cooldown tier`);
    const ops = def.hits ? [{ op: 'attack', hits: def.hits }] : def.ops;
    for (const o of ops) if (o.op === 'attack') for (const h of o.hits) {
      if (h.coef_pm != null && (h.magnitude != null || h.basic)) throw new Error(`action ${def.id}: a hit has either an explicit coef_pm or a magnitude / basic, not both`);
      if (h.coef_pm != null && !(Number.isSafeInteger(h.coef_pm) && h.coef_pm >= 0)) throw new Error(`action ${def.id}: coef_pm must be a non-negative integer (per mille of Attack)`);
      const c = hitCoefPm(h, profile);
      if (!Number.isSafeInteger(c)) throw new Error(`action ${def.id}: unknown magnitude`);
      const t = h.basic ? profile.basic_attack.damage_type : h.type;
      if (!profile.damage.damage_types.includes(t)) throw new Error(`action ${def.id}: unknown damage type ${t}`);
    }
    const attackOp = ops.find(o => o.op === 'attack');
    return { id: def.id, slot: def.slot, cost, cooldown, target: def.target, ops, basic: !!def.basic, taunt: !!def.taunt,
      isAttack: !!attackOp, singleOffensive: def.target === 'enemy' && (!!attackOp || ops.some(o => ['damage', 'status', 'detonate'].includes(o.op))),
      hits: attackOp ? attackOp.hits : [] };
  }
  return { REGISTRY, BASIC_ID: 'basic', resolve, hitCoefPm };
});
