/* SnapMon PvE engine — reaction definitions (Phase 4B).
   SYSTEM: primitives the spec defines generically (reflection: a paid return packet of a share of actual direct HP loss).
   LAB: synthetic `lab.p.*` passives that exercise Chain Capacity (counters, the Prism-style loop, splash, resources,
   called attacks, extra turns, flags for Second Wind / discounts). They mirror spec examples for TESTING ONLY; they are
   not the family/group registry (milestone 4C). Definition shape:
     { id, on: [event types], priority?, when(ev, owner, ctx) → payload|null   (event-time, side-effect free)
       ready?(payload, owner, ctx) → bool (current state, side-effect free; false = no-op skip, D-011)
       cost?(payload, owner, ctx) → base cost (default 1), run(payload, owner, ctx) }
   Flag-only passives: { id, flag: 'second_wind' | 'neural' | 'optimized' }. */
(function (root, factory) {
  'use strict';
  const req = n => (typeof module === 'object' && module.exports) ? require('./' + n + '.js') : root.PVE[n];
  const m = factory(req('damage'));
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.passives = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (dmg) {
  'use strict';
  const enemyOf = (ctx, owner, id) => { const x = id && ctx.byId[id]; return x && x.side !== owner.side ? x : null; };
  const run = (ops, extra) => (p, owner, ctx) => ctx.ops.runOps(ops, Object.assign({ actor: owner, ev: p.ev, source: 'reaction', target: p.target || null, targets: p.target ? [p.target] : [] }, extra || {}));
  const SYSTEM = {
    // reflection (Prism Guard-style effect): share of ACTUAL direct HP loss back to the attacker; paid by the holder's side
    reflect: { id: 'sys.reflect', on: ['damage'],
      when: (ev, owner, ctx) => ev.target === owner.id && ev.direct && ev.actual > 0 && enemyOf(ctx, owner, ev.actor) ? { ev, attacker: ev.actor, bp: ctx.effects.strongest(owner, 'reflect') } : null,
      ready: (p, owner, ctx) => ctx.byId[p.attacker].alive,
      run: (p, owner, ctx) => ctx.ops.statusDamage(owner.id, ctx.byId[p.attacker], Math.floor(p.ev.actual * p.bp / 10), p.ev.damage_type, { source: 'reflected' }) },
  };
  const LAB = {
    'lab.p.counter': { on: ['damage'], when: (ev, o, ctx) => ev.target === o.id && ev.direct && enemyOf(ctx, o, ev.actor) ? { ev, target: ctx.byId[ev.actor] } : null,
      ready: p => p.target.alive, run: run([{ op: 'damage', magnitude: 'minor', type: 'physical', source: 'reaction' }]) },
    // Prism-loop pieces (spec §7 fixture): Predatory-like lifesteal → Safety-Net-like shield → Gleam-like damage → …
    'lab.p.predatory': { on: ['damage'], when: (ev, o, ctx) => ev.actor === o.id && ev.actual > 0 && ev.marked ? { ev } : null,
      ready: (p, o) => o.alive, run: (p, o, ctx) => ctx.ops.heal(o.id, o, Math.floor(p.ev.actual * ctx.P.lab.predatory_bp / 10), { source: 'reaction' }) },
    'lab.p.safety_net': { on: ['overheal'], when: (ev, o, ctx) => { const t = ctx.byId[ev.target]; return t && t.side === o.side && ev.excess > 0 ? { ev, target: t } : null; },
      ready: (p, o, ctx) => p.target.alive && ctx.ops.shieldTotal(p.target) < ctx.ops.shieldCap(p.target) && Math.floor(p.ev.excess * ctx.P.lab.safety_net_bp / 10000) > 0,
      run: (p, o, ctx) => ctx.ops.shieldGain(o.id, p.target, Math.floor(p.ev.excess * ctx.P.lab.safety_net_bp / 10000), { source: 'reaction' }) },
    'lab.p.gleam': { on: ['shield_gain'], when: (ev, o) => ev.target === o.id && ev.actual > 0 ? { ev } : null,
      ready: (p, o, ctx) => ctx.ops.enemiesOf(o).length > 0, run: run([{ op: 'damage', magnitude: 'gleam', type: 'radiant', to: 'lowest_marked_enemy', source: 'reaction' }]) },
    'lab.p.burn_splash': { on: ['damage'], when: (ev, o, ctx) => ev.actor === o.id && ev.status === 'burn' && ev.actual > 0 ? { ev, target: ctx.byId[ev.target] } : null,
      ready: (p, o, ctx) => ctx.ops.enemiesOf(o).some(x => x.id !== p.ev.target), run: run([{ op: 'damage', magnitude: 'minor', type: 'fire', to: 'other_enemy', source: 'reaction' }]) },
    'lab.p.momentum': { on: ['action_resolved'], when: (ev, o) => ev.actor === o.id && ev.attack_id ? { ev } : null,
      ready: (p, o, ctx) => o.res.momentum < ctx.P.resources.cap, run: run([{ op: 'resource', name: 'momentum', gain: 1, to: 'self' }]) },
    'lab.p.storage': { on: ['overheal', 'shield_absorb'], when: (ev, o) => ev.target === o.id ? { ev } : null,
      ready: (p, o, ctx) => o.res.essence < ctx.P.resources.cap, run: run([{ op: 'resource', name: 'essence', gain: 1, to: 'self' }]) },
    // deliberately extreme: every enemy direct hit on the owner answers with a tiny packet (both sides → ping-pong)
    'lab.p.ping': { on: ['damage'], when: (ev, o, ctx) => ev.target === o.id && enemyOf(ctx, o, ev.actor) ? { ev, target: ctx.byId[ev.actor] } : null,
      ready: p => p.target.alive, run: run([{ op: 'damage', magnitude: 'tiny', type: 'sonic', source: 'reaction' }]) },
    // a reaction that hits every enemy: multi-recipient → base cost 2
    'lab.p.nova': { on: ['action_resolved'], when: (ev, o) => ev.actor === o.id && ev.attack_id ? { ev } : null, cost: () => 2,
      ready: (p, o, ctx) => ctx.ops.enemiesOf(o).length > 0, run: run([{ op: 'damage', magnitude: 'minor', type: 'arcane', to: 'all_enemies', source: 'reaction' }]) },
    // granted extra turn when the owner defeats an enemy (pauses the root for the owner's main-only decision)
    'lab.p.encore': { on: ['defeat'], when: (ev, o, ctx) => ev.by === o.id && ctx.byId[ev.actor].side !== o.side ? { ev } : null,
      ready: (p, o, ctx) => ctx.ops.enemiesOf(o).length > 0, run: run([{ op: 'extra_turn', to: 'self' }]) },
    // cost-2 multi-recipient reaction: when an enemy damages the owner, hit every enemy (priority 1: before ping/counter)
    'lab.p.volley': { on: ['damage'], priority: 1, when: (ev, o, ctx) => ev.target === o.id && enemyOf(ctx, o, ev.actor) ? { ev } : null, cost: () => 2,
      ready: (p, o, ctx) => ctx.ops.enemiesOf(o).length > 0, run: run([{ op: 'damage', magnitude: 'minor', type: 'arcane', to: 'all_enemies', source: 'reaction' }]) },
    // fixture for "defeated owners never activate pending reactions": when hit, the owner hurts itself first (priority 2)
    'lab.p.martyr': { on: ['damage'], priority: 2, when: (ev, o) => ev.target === o.id && ev.source !== 'recoil' ? { ev } : null, ready: (p, o) => o.alive, run: run([{ op: 'recoil', magnitude: 'heavy' }]) },
    // a paid Poison reaction: the owner's landed direct hit adds 1 Poison stack; a capped target makes it a no-op (D-011)
    'lab.p.toxic_touch': { on: ['damage'], when: (ev, o, ctx) => ev.actor === o.id && ev.direct && ev.actual > 0 && enemyOf(ctx, o, ev.target) ? { ev, target: ctx.byId[ev.target] } : null,
      ready: (p, o, ctx) => p.target.alive && ctx.effects.poisonRoom(p.target) > 0, run: run([{ op: 'status', kind: 'poison', stacks: 1, to: 'target' }]) },
    'lab.p.second_wind': { flag: 'second_wind' }, 'lab.p.neural': { flag: 'neural' }, 'lab.p.optimized': { flag: 'optimized' },
  };
  for (const [k, v] of Object.entries(LAB)) v.id = k;
  return { SYSTEM, LAB: Object.freeze(LAB) };
});
