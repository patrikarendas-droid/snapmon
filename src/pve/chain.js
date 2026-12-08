/* SnapMon PvE engine — Chain Capacity and reactions (Phase 4B; spec §1, §4.4, §5.1; D-003, D-004, D-011, D-018, D-019, D-031).
   Every root snapshots TWO independent budgets (team A and team B) when it opens:
     base = min(ceiling, chain.base + team development bonus (0…dev_bonus_max));
     reserves = chain.second_wind_reserve per living Second-Wind owner of that side, in stable actor order, trimmed so
     that base + reserves ≤ ceiling (the cumulative-spend ceiling can never be exceeded).
   Events emitted inside a root are collected per packet; when the packet has fully resolved, eligible reactions are
   enqueued in event order, then priority (higher first), owner actor order, definition id (FIFO afterwards).
   At execution: the owner must be alive, `ready` (side-effect free, D-011) must hold, then the cost is computed without
   consuming discounts (Neural Efficiency → Predictive Routing → Optimized, floor 1; D-019). If the side's remaining
   budget is too small, eligible reserves are released one by one in stable owner order (bookkeeping, never a trigger);
   still unaffordable → skipped and logged, released capacity stays for later reactions of the root (D-031). Paying
   consumes only discounts that lowered the paid cost. One side's exhaustion never blocks the other side.
   Called attacks (cost 2) and granted extra turns stay in the originating root; an extra turn pauses the root for a
   manual decision without touching budgets, queue or RNG state (D-004). */
(function (root, factory) {
  'use strict';
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.chain = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // bookkeeping events never trigger reactions
  const NON_TRIGGER = new Set(['root_open', 'root_close', 'turn_batch', 'turn_order_skip', 'reaction', 'reaction_skip', 'reserve_release', 'battle_start', 'battle_end', 'lab_event', 'lab_event_skipped', 'extra_turn_start', 'extra_turn_end', 'called_attack']);

  function install(ctx) {
    const { P, S } = ctx, C = P.chain;
    const stats = { paid: { A: 0, B: 0 }, enqueued: 0, executed: 0, skipped: {}, releases: 0, maxQueue: 0, maxFanout: 0, maxPaidPerRoot: { A: 0, B: 0 }, extraTurns: 0, called: 0 };
    let queue = [];

    function openBudgets(root) {
      const ceiling = C.ceiling, budget = { ceiling };
      for (const side of ['A', 'B']) {
        const bonus = Math.max(0, Math.min(C.dev_bonus_max, ((ctx.scenario.chainBonus || {})[side]) || 0));
        const fixed = ctx.scenario.chainBase && ctx.scenario.chainBase[side]; // lab fixture override of the base (spec §8: "player 8, enemy 5")
        const base = Math.min(ceiling, fixed != null ? fixed : C.base + bonus);
        let room = ceiling - base; const reserves = [];
        for (const a of ctx.actors) if (a.side === side && a.alive && a.flags.second_wind && room > 0) { const amt = Math.min(C.second_wind_reserve, room); reserves.push({ owner: a.id, amount: amt, released: false }); room -= amt; }
        budget[side] = { base, remaining: base, spent: 0, reserves, optimizedUsed: {} };
      }
      root.budget = budget; queue = []; root.fanout = 0;
      return budget;
    }
    const budgetView = b => ({ ceiling: b.ceiling, A: { base: b.A.base, reserves: b.A.reserves.map(r => [r.owner, r.amount]) }, B: { base: b.B.base, reserves: b.B.reserves.map(r => [r.owner, r.amount]) } });

    /* ---------- matching (after a packet has fully resolved) ---------- */
    function defsOf(a) {
      const list = a.passiveDefs.filter(d => d.on);
      if (ctx.effects.has(a, 'reflect')) list.push(ctx.SYSTEM.reflect);
      return list;
    }
    function flush() {
      const evs = S.pkt; S.pkt = [];
      for (const ev of evs) {
        if (NON_TRIGGER.has(ev.type)) continue;
        const cands = [];
        for (const owner of ctx.actors) {
          if (!owner.alive) continue;
          for (const def of defsOf(owner)) {
            if (!def.on.includes(ev.type)) continue;
            const payload = def.when(ev, owner, ctx); // event-time condition, side-effect free
            if (payload) cands.push({ kind: 'reaction', def, owner, ev, payload, prio: def.priority || 0 });
          }
        }
        cands.sort((x, y) => y.prio - x.prio || x.owner.order - y.owner.order || (x.def.id < y.def.id ? -1 : x.def.id > y.def.id ? 1 : 0));
        for (const c of cands) queue.push(c);
        if (cands.length) { stats.enqueued += cands.length; S.root.fanout += cands.length; stats.maxFanout = Math.max(stats.maxFanout, S.root.fanout); }
      }
      stats.maxQueue = Math.max(stats.maxQueue, queue.length);
    }

    /* ---------- cost and payment ---------- */
    function costOf(item) {
      const owner = item.owner, base = item.kind === 'called' ? C.cost_called : (item.def.cost ? item.def.cost(item.payload, owner, ctx) : C.cost_default);
      let net = base; const steps = [];
      if (owner.flags.neural && net > 1) { net--; steps.push('neural'); }                                   // static, own reactions
      const pr = ctx.effects.find(owner, 'predictive')[0];
      if (pr && net > 1) { net--; steps.push('predictive'); }                                                // limited: once, before expiry
      const B = S.root.budget[owner.side];
      if (owner.flags.optimized && !B.optimizedUsed[owner.id] && net > 1) { net--; steps.push('optimized'); } // limited: once per root
      return { base, net: Math.max(1, net), steps, pr };
    }
    function pay(item, c) {
      const side = item.owner.side, B = S.root.budget[side];
      if (B.remaining < c.net) for (const r of B.reserves) { // D-018: release only when insufficient; stable order; once
        if (B.remaining >= c.net) break;
        if (r.released || !ctx.byId[r.owner].alive) continue;
        r.released = true; B.remaining += r.amount; stats.releases++;
        ctx.emit('reserve_release', { actor: r.owner, side, amount: r.amount, remaining: B.remaining });
      }
      if (B.remaining < c.net) return false; // D-031: released capacity stays; no discount consumed
      B.remaining -= c.net; B.spent += c.net; stats.paid[side] += c.net;
      if (B.spent > stats.maxPaidPerRoot[side]) stats.maxPaidPerRoot[side] = B.spent;
      if (B.spent > S.root.budget.ceiling) throw new Error('internal: ceiling exceeded');
      if (c.steps.includes('predictive')) ctx.effects.remove(c.pr, 'consume');
      if (c.steps.includes('optimized')) B.optimizedUsed[item.owner.id] = true;
      return true;
    }
    function skip(item, reason, extra) {
      stats.skipped[reason] = (stats.skipped[reason] || 0) + 1;
      ctx.emit('reaction_skip', Object.assign({ actor: item.owner.id, def: item.kind === 'reaction' ? item.def.id : item.kind, reason, trigger: item.ev ? item.ev.seq : null }, extra || {}));
    }

    /* ---------- queue processing ---------- */
    function drain() {
      while (queue.length) {
        if (S.pending) return 'paused';
        const item = queue.shift();
        if (item.kind === 'extra') { // already paid by the granting reaction
          if (!item.owner.alive) { skip(item, 'owner_defeated'); continue; }
          stats.extraTurns++;
          ctx.emit('extra_turn_start', { actor: item.owner.id });
          S.pending = { actor: item.owner.id, slot: 'main', extra: true };
          return 'paused';
        }
        if (!item.owner.alive) { skip(item, 'owner_defeated'); continue; }
        const ready = item.kind === 'called' ? item.ally && item.ally.alive && item.target && item.target.alive : (!item.def.ready || item.def.ready(item.payload, item.owner, ctx));
        if (!ready) { skip(item, 'no_effect'); continue; } // D-011
        const c = costOf(item);
        if (!pay(item, c)) { skip(item, 'capacity', { cost: c.net, remaining: S.root.budget[item.owner.side].remaining }); continue; }
        stats.executed++;
        if (item.kind === 'called') {
          stats.called++;
          ctx.emit('called_attack', { actor: item.owner.id, ally: item.ally.id, target: item.target.id, cost: c.net });
          ctx.ops.attack(item.ally, [item.target.id], [{ coefPm: P.basic_attack.coef_pm, type: P.basic_attack.damage_type }], { called: true, source: 'called', action: 'basic' });
        } else {
          ctx.emit('reaction', { actor: item.owner.id, def: item.def.id, trigger: item.ev.seq, cost: c.net, base: c.base, discounts: c.steps, remaining: S.root.budget[item.owner.side].remaining });
          item.def.run(item.payload, item.owner, ctx);
        }
        flush();
      }
      return 'done';
    }
    function enqueueCalled(caller, ally, target) { if (!ally) return; queue.push({ kind: 'called', owner: caller, ally, target, ev: null }); }
    function enqueueExtraTurn(actor) { queue.push({ kind: 'extra', owner: actor, ev: null }); }
    function rootSummary() { const b = S.root.budget; return { spentA: b.A.spent, spentB: b.B.spent, leftA: b.A.remaining, leftB: b.B.remaining }; }
    return { openBudgets, budgetView, flush, drain, enqueueCalled, enqueueExtraTurn, rootSummary, stats, queueLength: () => queue.length, NON_TRIGGER };
  }
  return { install, NON_TRIGGER };
});
