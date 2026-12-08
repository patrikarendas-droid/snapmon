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
  const INT_PATHS = [
    'stats.hp', 'stats.attack', 'stats.defense', 'stats.speed', 'time.subticks_per_unit', 'time.gauge_threshold', 'time.recovery_interval',
    'energy.start', 'energy.max', 'energy.recovery', 'energy.basic_attack_gain', 'costs.low', 'costs.med', 'costs.high', 'costs.bonus_low', 'costs.free',
    'cooldowns.low', 'cooldowns.med', 'cooldowns.high', 'cooldowns.bonus_low', 'cooldowns.free', 'basic_attack.coef_pm',
    'magnitudes_pm.minor', 'magnitudes_pm.ordinary', 'magnitudes_pm.base_attack', 'magnitudes_pm.heavy',
    'hit.accuracy_bp', 'hit.evasion_bp', 'hit.min_hit_bp', 'hit.max_hit_bp', 'hit.crit_chance_bp', 'hit.crit_mult_bp',
    'damage.defense_constant', 'damage.min_positive_damage', 'timeline.min_rate_bp', 'timeline.advance_gauge', 'timeline.delay_gauge',
    'timeline.haste_rate_bp', 'timeline.chill_rate_bp', 'timeline.freeze_duration',
    'technical.max_events_per_root', 'technical.max_roots', 'technical.max_time_units'];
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
    if (!errs.length) {
      if (p.stats.speed < 1 || p.stats.hp < 1) errs.push('stats.speed and stats.hp must be ≥ 1');
      if (p.energy.start < 0 || p.energy.start > p.energy.max) errs.push('energy.start must be within [0, max]');
      if (p.hit.min_hit_bp < 0 || p.hit.max_hit_bp > 10000 || p.hit.min_hit_bp > p.hit.max_hit_bp) errs.push('hit bounds');
      if (p.timeline.min_rate_bp < 1) errs.push('timeline.min_rate_bp must be ≥ 1');
      if (p.damage.defense_constant < 1) errs.push('damage.defense_constant must be ≥ 1');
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
