/* SnapMon PvE engine — Node entry point (Phase 4A). In the WebView the files are loaded as classic scripts in this
   order: core, profile, damage, actions, effects, ops, chain, passives, battle, sim, scenarios; each attaches to globalThis.PVE. */
'use strict';
module.exports = Object.assign({}, require('./core.js'), {
  core: require('./core.js'), profile: require('./profile.js'), damage: require('./damage.js'), actions: require('./actions.js'),
  effects: require('./effects.js'), ops: require('./ops.js'), chain: require('./chain.js'), passives: require('./passives.js'),
  battle: require('./battle.js'), sim: require('./sim.js'), scenarios: require('./scenarios.js'),
});
