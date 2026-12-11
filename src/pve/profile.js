/* SnapMon PvE engine — numeric profiles (Phase 4A). A profile is versioned data (content/pve/profiles/*.json); the
   engine reads every provisional number from it. Overrides are explicit, recorded and hashed with the run. */
(function (root, factory) {
  'use strict';
  const req = n => (typeof module === 'object' && module.exports) ? require('./' + n + '.js') : root.PVE[n];
  const m = factory(req('core'));
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.profile = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (core) {
  'use strict';
  const INT_PATHS = ['variance.damage_bp', 'variance.heal_bp',
    'stats.hp', 'stats.attack', 'stats.defense', 'stats.speed', 'time.subticks_per_unit', 'time.gauge_threshold', 'time.recovery_interval',
    'energy.start', 'energy.max', 'energy.recovery', 'energy.basic_attack_gain', 'costs.low', 'costs.med', 'costs.high', 'costs.bonus_low', 'costs.free',
    'cooldowns.low', 'cooldowns.med', 'cooldowns.high', 'cooldowns.bonus_low', 'cooldowns.free', 'basic_attack.coef_pm',
    'magnitudes_pm.minor', 'magnitudes_pm.ordinary', 'magnitudes_pm.base_attack', 'magnitudes_pm.heavy',
    'hit.accuracy_bp', 'hit.evasion_bp', 'hit.min_hit_bp', 'hit.max_hit_bp', 'hit.crit_chance_bp', 'hit.crit_mult_bp',
    'damage.defense_constant', 'damage.min_positive_damage', 'timeline.min_rate_bp', 'timeline.advance_gauge', 'timeline.delay_gauge',
    'timeline.haste_rate_bp', 'timeline.chill_rate_bp', 'timeline.freeze_duration',
    'technical.max_events_per_root', 'technical.max_roots', 'technical.max_time_units',
    'statuses.tick_interval', 'statuses.default_duration', 'statuses.short_duration', 'statuses.extend_duration', 'statuses.mark_duration',
    'statuses.burn.coef_pm', 'statuses.burn.ticks', 'statuses.poison.coef_pm', 'statuses.poison.ticks', 'statuses.poison.max_stacks',
    'statuses.bleed.coef_pm', 'statuses.bleed.halve_every', 'statuses.bleed.max_pool_hp_bp', 'statuses.shock.coef_pm', 'statuses.shock.pulses', 'statuses.shock.ticks', 'statuses.shock.max_pulses',
    'statuses.regen.coef_pm', 'statuses.regen.ticks', 'statuses.transfer_ratio_bp', 'statuses.spread_targets', 'statuses.convert_ratio_bp', 'statuses.convert_ticks',
    'buffs.strength_bp', 'buffs.fortification_bp', 'buffs.precision_bp', 'buffs.focus_bp', 'buffs.evasion_bp', 'buffs.guard_bp', 'buffs.reflect_bp', 'buffs.resistance_bp',
    'buffs.vulnerability_bp', 'buffs.exposure_bp', 'buffs.decay_heal_mult_bp', 'buffs.corrosion_shield_mult_bp', 'buffs.empowerment_pm', 'buffs.empowerment_duration',
    'controls.freeze_duration', 'controls.silence_duration', 'controls.taunt_duration', 'controls.taunt_charges',
    'protection.shield_cap_hp_bp', 'protection.shield_lifetime', 'protection.barrier_max_charges', 'protection.barrier_duration', 'protection.guard_duration', 'protection.interception_duration',
    'resources.cap', 'resources.default_spend', 'chain.base', 'chain.dev_bonus_max', 'chain.ceiling', 'chain.second_wind_reserve', 'chain.cost_default', 'chain.cost_called', 'chain.cost_multi'];
  const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  function isPlain(o) { return o && typeof o === 'object' && !Array.isArray(o); }
  function merge(base, over, at = '') {
    const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    for (const k of Object.keys(over || {})) {
      if (!(k in base)) throw new Error(`profile override: unknown key ${at}${k}`);
      out[k] = isPlain(base[k]) ? merge(base[k], over[k], at + k + '.') : over[k];
    }
    return out;
  }
  function validate(p) {
    const errs = [];
    if (!p || typeof p.id !== 'string' || typeof p.version !== 'string') errs.push('id/version missing');
    for (const k of INT_PATHS) { const v = get(p, k); if (!Number.isSafeInteger(v)) errs.push(`${k} must be an integer (got ${v})`); }
    // the primary-identity trait values (p0@0.5.0, R12): every entry an integer (names are identity data, mapped in src/pve/registry.js)
    if (p.traits != null) { if (typeof p.traits !== 'object' || Array.isArray(p.traits)) errs.push('traits must be an object'); else for (const [k, v] of Object.entries(p.traits)) if (!Number.isSafeInteger(v)) errs.push(`traits.${k} must be an integer (got ${v})`); }
    if (!errs.length) {
      if (p.stats.speed < 1 || p.stats.hp < 1) errs.push('stats.speed and stats.hp must be ≥ 1');
      if (p.energy.start < 0 || p.energy.start > p.energy.max) errs.push('energy.start must be within [0, max]');
      if (p.hit.min_hit_bp < 0 || p.hit.max_hit_bp > 10000 || p.hit.min_hit_bp > p.hit.max_hit_bp) errs.push('hit bounds');
      if (p.timeline.min_rate_bp < 1) errs.push('timeline.min_rate_bp must be ≥ 1');
      if (p.damage.defense_constant < 1) errs.push('damage.defense_constant must be ≥ 1');
      if (p.variance.damage_bp < 0 || p.variance.damage_bp > 5000 || p.variance.heal_bp < 0 || p.variance.heal_bp > 5000) errs.push('variance: damage_bp and heal_bp within [0, 5000] (±0 … ±50 %)');
      if (p.chain.base < 0 || p.chain.base > p.chain.ceiling || p.chain.cost_default < 1) errs.push('chain: 0 ≤ base ≤ ceiling, costs ≥ 1');
      if (p.statuses.tick_interval < 1 || p.statuses.shock.pulses > p.statuses.shock.max_pulses) errs.push('statuses: tick_interval ≥ 1, pulses ≤ max_pulses');
      if (p.statuses.bleed.halve_every < 1) errs.push('statuses.bleed.halve_every must be ≥ 1 (activations per halving)');
    }
    if (errs.length) throw new Error('invalid profile: ' + errs.join('; '));
    return p;
  }
  // resolve(profile, overrides) → frozen profile + record { id, version, hash, overrides }
  function resolve(profile, overrides) {
    const p = validate(overrides ? merge(profile, overrides) : JSON.parse(JSON.stringify(profile)));
    const hash = core.hashString(core.canonical(p));
    const deepFreeze = o => { Object.freeze(o); for (const v of Object.values(o)) if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v); return o; };
    return { profile: deepFreeze(p), record: { id: p.id, version: p.version, hash, overrides: overrides || null } };
  }
  return { resolve, validate, merge };
});
