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
    const choice = def.choice ? normalizeChoice(def, profile) : null;
    if (choice && def.target !== 'choice') throw new Error(`action ${def.id}: an action with a choice spec has target 'choice'`);
    if (!choice && def.target === 'choice') throw new Error(`action ${def.id}: target 'choice' needs a choice spec`);
    const offensive = choice ? choice.roles.filter(r => r.offensive && r.max === 1) : [];
    return { id: def.id, slot: def.slot, cost, cooldown, target: def.target, ops, basic: !!def.basic, taunt: !!def.taunt, choice,
      isAttack: !!attackOp, singleOffensive: choice ? offensive.length > 0 : def.target === 'enemy' && (!!attackOp || ops.some(o => ['damage', 'status', 'detonate'].includes(o.op))),
      offensiveRole: offensive.length ? offensive[0].id : null, hits: attackOp ? attackOp.hits : [] };
  }

  /* ---------- staged choice schema (4C-A2, R1, D-082): constructive, not an enumeration of target vectors ----------
     def.choice = {
       modes?:   [{ id, label? }]                         choose exactly one variant (Adapt, Reconfigure, Trick Shot, …)
       roles?:   [{ id, side: 'enemy'|'ally'|'team'|'self'|'any', min, max, distinct?: true, offensive?: bool,
                    same_side?: bool, not_same?: [roleId], mode?: id, effect?: id, label? }]
                 side: enemy = living enemies · ally = living teammates except the actor · team = incl. the actor · self ·
                 any = every living monster; offensive + max 1 = the single-target offensive role Taunt constrains (D-051);
                 same_side: every chosen monster on one side (Link Circuit); not_same: no monster shared with those roles
                 (default: roles may share a monster — e.g. Wild Card heal and shield on the same teammate); mode / effect:
                 the role exists only in that mode / when that effect is chosen
       status?:  [{ id, from: roleId, per: 'each'|'any', harmful?: bool, timed?: bool, kinds?: [kind], min, max, mode? }]
                 choose effect INSTANCES on the monsters chosen for role `from` (per each chosen monster, or in total)
       resource?:{ names: [resource], choose_name?: bool, min, max }   authored resource / quantity choice only (R10)
       effects?: { options: [id], pick }                  choose exactly `pick` distinct effects (Wild Card)
       primary?: roleId                                    the role whose first monster is env.target (default: first role) }
     A decision is { action, choice: { mode?, roles: { roleId: [ids] }, status?: [{ req, holder, iid }], resource?: { name, n },
     effects?: [ids] } } and is validated atomically by the battle (battle.js validateChoice). */
  const SIDES = ['enemy', 'ally', 'team', 'self', 'any'];
  const isInt = (x, lo) => Number.isSafeInteger(x) && x >= lo;
  function normalizeChoice(def, profile) {
    const c = def.choice, at = `action ${def.id}: choice`;
    const known = ['modes', 'roles', 'status', 'resource', 'effects', 'primary'];
    for (const k of Object.keys(c)) if (!known.includes(k)) throw new Error(`${at}: unknown key ${k}`);
    const modes = c.modes ? c.modes.map(m => ({ id: m.id, label: m.label || m.id })) : null;
    if (modes && (!modes.length || new Set(modes.map(m => m.id)).size !== modes.length)) throw new Error(`${at}: modes need distinct ids`);
    const effects = c.effects ? { options: c.effects.options.slice(), pick: c.effects.pick } : null;
    if (effects && (!isInt(effects.pick, 1) || effects.pick > effects.options.length || new Set(effects.options).size !== effects.options.length)) throw new Error(`${at}: effects.pick must be 1…options and options distinct`);
    const roles = (c.roles || []).map(r => ({ id: r.id, side: r.side, min: r.min == null ? 1 : r.min, max: r.max == null ? 1 : r.max, distinct: r.distinct !== false,
      offensive: !!r.offensive, same_side: !!r.same_side, not_same: (r.not_same || []).slice(), mode: r.mode || null, effect: r.effect || null, label: r.label || r.id }));
    const ids = new Set();
    for (const r of roles) {
      if (!r.id || ids.has(r.id)) throw new Error(`${at}: role ids must be distinct`); ids.add(r.id);
      if (!SIDES.includes(r.side)) throw new Error(`${at}: role ${r.id} side must be ${SIDES.join(' | ')}`);
      if (!isInt(r.min, 0) || !isInt(r.max, 1) || r.min > r.max) throw new Error(`${at}: role ${r.id} needs 0 ≤ min ≤ max, max ≥ 1`);
      if (r.side === 'self' && r.max !== 1) throw new Error(`${at}: role ${r.id}: self is one monster`);
      if (r.mode && !(modes || []).some(m => m.id === r.mode)) throw new Error(`${at}: role ${r.id} names an unknown mode`);
      if (r.effect && !(effects && effects.options.includes(r.effect))) throw new Error(`${at}: role ${r.id} names an unknown effect`);
    }
    for (const r of roles) for (const o of r.not_same) if (!ids.has(o) || o === r.id) throw new Error(`${at}: role ${r.id} not_same names an unknown role`);
    const status = (c.status || []).map(q => ({ id: q.id, from: q.from, per: q.per || 'any', harmful: q.harmful == null ? null : !!q.harmful, timed: q.timed !== false,
      kinds: q.kinds ? q.kinds.slice() : null, op: q.op || null, min: q.min == null ? 1 : q.min, max: q.max == null ? 1 : q.max, mode: q.mode || null })); // op: copy | transfer → only eligible kinds (R4, 4C-A4)
    for (const q of status) {
      if (!q.id || !ids.has(q.from)) throw new Error(`${at}: status ${q.id} needs a known role in from`);
      if (!['each', 'any'].includes(q.per) || !isInt(q.min, 0) || !isInt(q.max, 1) || q.min > q.max) throw new Error(`${at}: status ${q.id}: per each | any, 0 ≤ min ≤ max`);
    }
    const resource = c.resource ? { names: c.resource.names.slice(), choose_name: !!c.resource.choose_name, min: c.resource.min == null ? 0 : c.resource.min, max: c.resource.max } : null;
    if (resource && (!resource.names.length || resource.names.some(n => !profile.resources.names.includes(n)) || !isInt(resource.min, 0) || !isInt(resource.max, 1) || resource.min > resource.max)) throw new Error(`${at}: resource names must be profile resources, 0 ≤ min ≤ max`);
    const primary = c.primary || (roles[0] ? roles[0].id : null);
    if (c.primary && !ids.has(c.primary)) throw new Error(`${at}: primary names an unknown role`);
    if (!modes && !roles.length && !resource && !effects) throw new Error(`${at}: an empty choice spec`);
    return { modes, roles, status, resource, effects, primary };
  }

  // Synthetic choice fixtures (4C-A2): exercise every part of the schema — NOT the authored registry (that is 4C-B) and NOT
  // in the lab presets (the lab digest is unchanged). Each mirrors the SHAPE of a 4C ability named in its label.
  const C = (id, name, slot, cost, choice, ops) => Object.freeze({ id, name, slot, cost, cooldown: cost, target: 'choice', choice, ops, fixture: true });
  const CHOICE_FIXTURES = Object.freeze(Object.fromEntries([
    C('fx.mode', 'Fixture mode (Reconfigure shape): Strength or Fortification on self', 'main', 'low',
      { modes: [{ id: 'strength' }, { id: 'fortification' }] },
      [{ op: 'status', kind: 'strength', to: 'self', mode: 'strength' }, { op: 'status', kind: 'fortification', to: 'self', mode: 'fortification' }]),
    C('fx.pair', 'Fixture pair (Link Circuit shape): two distinct living monsters on one side', 'main', 'low',
      { roles: [{ id: 'pair', side: 'any', min: 2, max: 2, same_side: true }] },
      [{ op: 'status', kind: 'guard', to: 'role:pair' }]),
    C('fx.wild', 'Fixture wild (Wild Card shape): choose 2 of damage / shield / heal', 'main', 'high',
      { effects: { options: ['damage', 'shield', 'heal'], pick: 2 },
        roles: [{ id: 'foe', side: 'enemy', effect: 'damage', offensive: true }, { id: 'guarded', side: 'team', effect: 'shield' }, { id: 'healed', side: 'team', effect: 'heal' }] },
      [{ op: 'attack', hits: [{ magnitude: 'ordinary', type: 'physical' }], effect: 'damage', to: 'role:foe' },
       { op: 'shield', magnitude: 'ordinary', to: 'role:guarded', effect: 'shield' }, { op: 'heal', magnitude: 'ordinary', to: 'role:healed', effect: 'heal' }]),
    C('fx.rally', 'Fixture rally (Rally Cry shape): Strength to the team, Taunt 0–2 chosen enemies', 'main', 'high',
      { roles: [{ id: 'taunted', side: 'enemy', min: 0, max: 2 }] },
      [{ op: 'status', kind: 'strength', to: 'all_allies' }, { op: 'status', kind: 'taunt', to: 'role:taunted' }]),
    C('fx.undertow', 'Fixture undertow (Undertow shape): move one chosen harmful effect from each of 1–2 teammates to the enemy', 'main', 'high',
      { roles: [{ id: 'victim', side: 'enemy', offensive: true }, { id: 'sources', side: 'ally', min: 1, max: 2 }],
        status: [{ id: 'moved', from: 'sources', per: 'each', harmful: true, op: 'transfer', min: 1, max: 1 }], primary: 'victim' },
      [{ op: 'transfer', chosen: 'moved', to: 'role:victim' }, { op: 'attack', hits: [{ magnitude: 'ordinary', type: 'physical' }], to: 'role:victim' }]),
    C('fx.overgrow', 'Fixture overgrow (Overgrowth shape): copy one chosen harmful effect of the target to other enemies', 'main', 'high',
      { roles: [{ id: 'target', side: 'enemy', offensive: true }], status: [{ id: 'picked', from: 'target', per: 'any', harmful: true, op: 'copy', min: 1, max: 1 }] },
      [{ op: 'copy', chosen: 'picked', to: 'all_enemies', potency_bp: 7500 }]),
    C('fx.repurpose', 'Fixture repurpose (Repurpose shape, Quick): spend 1–3 of a chosen own resource → that much Energy to a teammate', 'quick', 'bonus_low',
      { roles: [{ id: 'recipient', side: 'ally' }], resource: { names: ['charge', 'growth', 'momentum', 'essence', 'resonance'], choose_name: true, min: 1, max: 3 } },
      [{ op: 'spend', chosen: true }, { op: 'energy', from_spent: true, to: 'role:recipient' }]),
  ].map(d => [d.id, d])));
  return { REGISTRY, CHOICE_FIXTURES, BASIC_ID: 'basic', resolve, hitCoefPm, normalizeChoice };
});
