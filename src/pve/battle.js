/* SnapMon PvE engine — battle state, scheduler, decisions, outcomes (Phase 4A foundation).
   Pure and deterministic: input = scenario + resolved profile + seed + decisions; output = state + event trace.
   No DOM, storage, network, clocks or Math.random. Simulated time never moves while a decision is pending.

   Time/gauge (D-002): integer subticks; per subtick an actor gains speed × rate_bp gauge points; threshold =
   gauge_threshold × GAUGE_SCALE. Ready time = now + ceil(remaining / increment); overshoot is retained.
   Same-timestamp order (spec §4.1): phase 0 timers (global recovery, then lab hooks / later status ticks), phase 1
   expiries (e.g. pause end), phase 2 ready turns in stable actor order (team A in declaration order, then team B).
   Roots (D-003/D-004): one per global recovery boundary, per scheduled timer, per turn-start, per chosen bonus action,
   per chosen main action, per turn-end. Chain Capacity budgets attach to roots in 4B (root.budget is null in 4A). */
(function (root, factory) {
  'use strict';
  const req = n => (typeof module === 'object' && module.exports) ? require('./' + n + '.js') : root.PVE[n];
  const m = factory(req('core'), req('damage'), req('actions'));
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.battle = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (core, dmg, actions) {
  'use strict';
  const ENGINE_VERSION = '0.4.1-4A-tie';
  const PHASE = { TIMER: 0, EXPIRY: 1, TURN: 2 };
  class GuardStop extends Error { constructor(reason) { super(reason); this.reason = reason; } }

  function createBattle(opts) {
    const { scenario, seed } = opts;
    const P = opts.profile.profile, profileRecord = opts.profile.record;
    if (!P || !profileRecord) throw new Error('createBattle: pass a resolved profile (profile.resolve)');
    const LOG = opts.log || 'full';
    if (!['full', 'summary', 'counters'].includes(LOG)) throw new Error('log must be full | summary | counters');
    const REG = opts.registry || actions.REGISTRY;
    const { SUB, THRESHOLD, GAUGE_SCALE } = core.timeConsts(P);
    const T = P.technical;
    const rng = new core.Rng(seed);
    const fp = new core.Fingerprint();
    const events = [];
    const counters = {}, rootsByKind = {};
    const decisions = [];
    const S = { now: 0, seq: 0, rootSeq: 0, root: null, rootEvents: 0, outcome: null, turn: null, pending: null, itemSeq: 0, attackSeq: 0, batch: null };
    // D-035: neutral tie order. Initial side priority from the dedicated "tiebreak" stream (never "combat" or "ai:*").
    S.tie = { next: rng.below('tiebreak', 2) === 0 ? 'A' : 'B', usedAt: null, usedValue: null };
    S.tieFirst = S.tie.next;
    const queue = new core.Heap((a, b) => a.t - b.t || a.phase - b.phase || a.order - b.order || a.seq - b.seq);

    /* ---------- actors ---------- */
    const mulBp = (v, bp) => Number((2n * BigInt(v) * BigInt(bp) + 10000n) / 20000n); // round half up
    if (!scenario || !scenario.teams || !Array.isArray(scenario.teams.A) || !Array.isArray(scenario.teams.B)) throw new Error('scenario.teams.A and .B must be arrays');
    if (!scenario.teams.A.length || !scenario.teams.B.length) throw new Error('both teams need at least one combatant');
    const actors = [];
    for (const side of ['A', 'B']) scenario.teams[side].forEach((spec, i) => {
      const st = Object.assign({}, P.stats);
      const preset = spec.preset ? P.asymmetric_seeds[spec.preset] : null;
      if (spec.preset && !preset) throw new Error(`unknown preset ${spec.preset}`);
      const mult = Object.assign({}, preset ? { hp: preset.hp_mult_bp, attack: preset.attack_mult_bp, defense: preset.defense_mult_bp, speed: preset.speed_mult_bp } : {}, spec.mult_bp || {});
      for (const k of ['hp', 'attack', 'defense', 'speed']) { if (mult[k] != null) st[k] = mulBp(st[k], mult[k]); if (spec.stats && spec.stats[k] != null) st[k] = spec.stats[k]; }
      for (const k of ['hp', 'attack', 'defense', 'speed']) if (!Number.isSafeInteger(st[k]) || st[k] < (k === 'hp' || k === 'speed' ? 1 : 0)) throw new Error(`${side}${i + 1}: invalid ${k} ${st[k]}`);
      if (st.speed > 1000000) throw new Error(`${side}${i + 1}: speed above 1,000,000 is outside the exact gauge range`);
      const acts = [actions.BASIC_ID, ...(spec.actions || []).filter(a => a !== actions.BASIC_ID)];
      for (const a of acts) if (!REG[a]) throw new Error(`${side}${i + 1}: unknown action ${a}`);
      actors.push({ id: side + (i + 1), side, order: actors.length, name: spec.name || side + (i + 1),
        maxHp: st.hp, hp: st.hp, atk: st.attack, def: st.defense, spd: st.speed,
        energy: spec.energy != null ? spec.energy : P.energy.start, alive: true,
        actions: acts.map(a => actions.resolve(REG[a], P)),
        gauge: 0, gaugeAt: 0, rateMods: {}, frozen: false, pausedUntil: null, stunPending: false, ver: 0,
        incomingMods: {}, outgoingMods: {}, evasionBp: P.hit.evasion_bp, accuracyBp: P.hit.accuracy_bp, critChanceBp: P.hit.crit_chance_bp,
        cooldowns: {},
        stats: { turns: 0, lastTurnAt: 0, maxWait: 0, actions: {}, damageDealt: 0, damageTaken: 0, hits: 0, misses: 0, crits: 0, energyGained: 0, energySpent: 0, energyOverflow: 0, skipped: 0 } });
    });
    const byId = Object.fromEntries(actors.map(a => [a.id, a]));
    const enemiesOf = a => actors.filter(x => x.side !== a.side && x.alive);

    /* ---------- events, roots, guards ---------- */
    function emit(type, f) {
      if (f && ('seq' in f || 't' in f || 'type' in f || 'root' in f)) throw new Error(`internal: event field collides with a reserved key (${type})`);
      const ev = Object.assign({ seq: ++S.seq, t: S.now, type, root: S.root ? S.root.id : null }, f || {});
      fp.update(core.canonical(ev));
      counters[type] = (counters[type] || 0) + 1;
      if (LOG === 'full') events.push(ev);
      if (S.root && ++S.rootEvents > T.max_events_per_root) throw new GuardStop('max_events_per_root');
      return ev;
    }
    function openRoot(kind, f) {
      if (S.root) throw new Error('internal: nested root ' + kind);
      if (S.rootSeq >= T.max_roots) throw new GuardStop('max_roots');
      S.root = Object.assign({ id: 'R' + (++S.rootSeq), kind, t: S.now, budget: null }, f || {}); // budget: Chain Capacity (4B)
      S.rootEvents = 0; rootsByKind[kind] = (rootsByKind[kind] || 0) + 1;
      emit('root_open', { kind, actor: S.root.actor || null });
      return S.root;
    }
    function closeRoot() {
      emit('root_close', { kind: S.root.kind });
      S.root = null;
      checkEnd();
    }
    function checkEnd() {
      if (S.outcome) return;
      const a = actors.some(x => x.side === 'A' && x.alive), b = actors.some(x => x.side === 'B' && x.alive);
      if (a && b) return;
      finish(a ? { type: 'win', winner: 'A' } : b ? { type: 'win', winner: 'B' } : { type: 'draw', winner: null, reason: 'mutual_defeat' });
    }
    function finish(o) { if (S.outcome) return; S.outcome = Object.assign({ t: S.now }, o); S.turn = null; S.pending = null; emit('battle_end', { outcome: o.type, winner: o.winner || null, reason: o.reason || null }); }

    /* ---------- gauge and scheduling ---------- */
    const rateBp = a => Math.max(P.timeline.min_rate_bp, 10000 + Object.keys(a.rateMods).sort().reduce((s, k) => s + a.rateMods[k], 0));
    // explicit flag: a pause lasts until its expiry item runs (phase 1), so same-timestamp timers (phase 0) still see it
    const paused = a => a.frozen;
    const inc = a => paused(a) ? 0 : a.spd * rateBp(a);
    function integrate(a) {
      if (!paused(a)) { a.gauge += inc(a) * (S.now - a.gaugeAt); if (!Number.isSafeInteger(a.gauge)) throw new Error('gauge overflow'); }
      a.gaugeAt = S.now;
    }
    function push(item) { item.seq = ++S.itemSeq; queue.push(item); }
    function schedule(a) {
      a.ver++; a.readyAt = null;
      if (!a.alive) return;
      if (paused(a)) { if (a.pausedUntil !== Infinity) push({ t: a.pausedUntil, phase: PHASE.EXPIRY, order: a.order, kind: 'unpause', actor: a.id, ver: a.ver }); return; }
      const remaining = THRESHOLD - a.gauge;
      const t = remaining <= 0 ? S.now : S.now + core.ceilDiv(remaining, inc(a));
      a.readyAt = t;
      push({ t, phase: PHASE.TURN, order: a.order, kind: 'turn', actor: a.id, ver: a.ver });
    }
    const valid = it => !it.actor || (byId[it.actor].alive && it.ver === byId[it.actor].ver);

    /* ---------- hooks for later effects (Haste/Chill/Freeze/Stun/timeline) — used by lab events in 4A ---------- */
    const hooks = {
      setRateMod(id, key, bp) { const a = byId[id]; integrate(a); if (bp == null) delete a.rateMods[key]; else a.rateMods[key] = bp; schedule(a); emit('rate_change', { actor: id, key, bp: bp == null ? null : bp, rate_bp: rateBp(a) }); },
      // Freeze-like pause: refresh to now + duration (never adds time, D-007); duration null = indefinite (lab/test only)
      pause(id, durationUnits) { const a = byId[id]; integrate(a); a.frozen = true; a.pausedUntil = durationUnits == null ? Infinity : S.now + Math.round(durationUnits * SUB); schedule(a); emit('gauge_paused', { actor: id, until: a.pausedUntil === Infinity ? null : a.pausedUntil }); },
      unpause(id) { const a = byId[id]; a.frozen = false; a.pausedUntil = null; a.gaugeAt = S.now; schedule(a); emit('gauge_resumed', { actor: id }); },
      stun(id) { const a = byId[id]; if (a.stunPending) { emit('stun_ignored', { actor: id, reason: 'already_pending' }); return; } a.stunPending = true; emit('stun_applied', { actor: id }); },
      // Advance (+) / Delay (−) in gauge units, clamped to [0, threshold]; no banked turns (spec §4.1)
      shiftGauge(id, deltaGauge) { const a = byId[id]; integrate(a); const before = a.gauge; a.gauge = Math.max(0, Math.min(THRESHOLD, a.gauge + Math.round(deltaGauge * GAUGE_SCALE))); schedule(a); emit('gauge_shift', { actor: id, before, after: a.gauge }); },
      setIncomingMod(id, key, bp) { const a = byId[id]; if (bp == null) delete a.incomingMods[key]; else a.incomingMods[key] = bp; emit('modifier_change', { actor: id, dir: 'incoming', key, bp: bp == null ? null : bp }); },
      setOutgoingMod(id, key, bp) { const a = byId[id]; if (bp == null) delete a.outgoingMods[key]; else a.outgoingMods[key] = bp; emit('modifier_change', { actor: id, dir: 'outgoing', key, bp: bp == null ? null : bp }); },
      setEvasion(id, bp) { byId[id].evasionBp = bp; emit('modifier_change', { actor: id, dir: 'evasion', key: 'evasion', bp }); },
      // generic finite timer for later modules (status ticks, expiries): returns nothing; handler names are registered
      addTimer(atSub, phase, handler, data) { if (!timerHandlers[handler]) throw new Error('unknown timer handler ' + handler); if (!(Number.isSafeInteger(atSub) && atSub >= S.now)) throw new Error('timer in the past'); push({ t: atSub, phase, order: 0, kind: 'timer', handler, data }); },
    };
    const timerHandlers = {
      lab(it) {
        const e = it.data, a = e.actor && byId[e.actor];
        if (a && !a.alive) { emit('lab_event_skipped', { op: e.op, actor: e.actor, reason: 'defeated' }); return; }
        emit('lab_event', { op: e.op, actor: e.actor || null });
        switch (e.op) {
          case 'rate_mod': return hooks.setRateMod(e.actor, e.key, e.bp);
          case 'haste': return hooks.setRateMod(e.actor, 'haste', e.on === false ? null : P.timeline.haste_rate_bp);
          case 'chill': return hooks.setRateMod(e.actor, 'chill', e.on === false ? null : P.timeline.chill_rate_bp);
          case 'freeze': return hooks.pause(e.actor, P.timeline.freeze_duration);
          case 'pause': return hooks.pause(e.actor, e.duration);
          case 'stun': return hooks.stun(e.actor);
          case 'advance': return hooks.shiftGauge(e.actor, e.gauge != null ? e.gauge : P.timeline.advance_gauge);
          case 'delay': return hooks.shiftGauge(e.actor, -(e.gauge != null ? e.gauge : P.timeline.delay_gauge));
          case 'incoming_mod': return hooks.setIncomingMod(e.actor, e.key, e.bp);
          case 'outgoing_mod': return hooks.setOutgoingMod(e.actor, e.key, e.bp);
          case 'evasion': return hooks.setEvasion(e.actor, e.bp);
          default: throw new Error('unknown lab op ' + e.op);
        }
      },
    };

    /* ---------- actions ---------- */
    function cooldownReady(a, act) { const r = a.cooldowns[act.id]; return r == null || S.now >= r; }
    function targetOptions(a, act) {
      switch (act.target) {
        case 'enemy': return enemiesOf(a).map(x => [x.id]);
        case 'enemy_all': { const e = enemiesOf(a).map(x => x.id); return e.length ? [e] : []; }
        case 'self': return [[a.id]];
        case 'ally': return actors.filter(x => x.side === a.side && x.alive && x !== a).map(x => [x.id]);
        case 'none': return [[]];
        default: throw new Error('unknown target mode ' + act.target);
      }
    }
    function legal(a, slot) {
      const out = [];
      for (const act of a.actions) {
        if (act.slot !== slot) continue;
        const why = a.energy < act.cost ? 'energy' : !cooldownReady(a, act) ? 'cooldown' : null;
        const targets = targetOptions(a, act);
        out.push({ action: act.id, cost: act.cost, cooldownUntil: a.cooldowns[act.id] != null ? a.cooldowns[act.id] : null, targets, legal: !why && targets.length > 0, reason: why || (targets.length ? null : 'no_target') });
      }
      return out;
    }
    function validateDecision(a, slot, d) {
      if (!d || typeof d !== 'object') return 'decision must be an object';
      if (d.action == null) return slot === 'bonus' ? null : 'a main action is required';
      const act = a.actions.find(x => x.id === d.action);
      if (!act) return `action ${d.action} is not equipped by ${a.id}`;
      if (act.slot !== slot) return `action ${d.action} is a ${act.slot} action, not ${slot}`;
      if (a.energy < act.cost) return `not enough Energy (${a.energy} < ${act.cost})`;
      if (!cooldownReady(a, act)) return `${d.action} is on cooldown until t=${core.units(a.cooldowns[act.id], SUB)}`;
      const opts = targetOptions(a, act), want = JSON.stringify(d.targets || null);
      if (!opts.some(o => JSON.stringify(o) === want)) return `illegal targets ${want} for ${d.action}`;
      return null;
    }
    function execute(a, slot, act, targets) {
      openRoot(slot, { actor: a.id });
      emit('action_used', { actor: a.id, action: act.id, slot, targets, cost: act.cost });
      a.stats.actions[act.id] = (a.stats.actions[act.id] || 0) + 1;
      if (act.cost > 0) { a.energy -= act.cost; a.stats.energySpent += act.cost; emit('energy_spend', { actor: a.id, amount: act.cost, energy: a.energy }); }
      if (act.cooldown > 0) a.cooldowns[act.id] = S.now + act.cooldown * SUB;
      if (act.isAttack) {
        const attack = 'K' + (++S.attackSeq);
        emit('attack_initiated', { actor: a.id, action: act.id, attack }); // D-032: an attack even if it misses or deals no damage
        for (const tid of targets) {
          act.hits.forEach((h, hi) => {
            const t = byId[tid];
            if (!t.alive) { emit('effect_skipped', { actor: a.id, target: tid, attack, hit: hi, reason: 'target_defeated' }); return; }
            const chance = dmg.hitChanceBp(a.accuracyBp, t.evasionBp, P.hit.min_hit_bp, P.hit.max_hit_bp);
            if (!rng.chanceBp('combat', chance)) { a.stats.misses++; emit('avoided', { actor: a.id, target: tid, attack, hit: hi, chance_bp: chance }); return; }
            const crit = rng.chanceBp('combat', a.critChanceBp);
            a.stats.hits++; if (crit) a.stats.crits++;
            emit('hit', { actor: a.id, target: tid, attack, hit: hi, crit });
            if (crit) emit('critical_hit', { actor: a.id, target: tid, attack, hit: hi });
            const q = dmg.directDamage({ coefPm: h.coefPm, stat: a.atk, defense: t.def, defenseConstant: P.damage.defense_constant,
              outgoingBp: Object.keys(a.outgoingMods).sort().map(k => a.outgoingMods[k]),
              incomingBp: Object.keys(t.incomingMods).sort().map(k => t.incomingMods[k]),
              penetrationBp: [h.penBp], critMultBp: crit ? P.hit.crit_mult_bp : 10000, minPositive: P.damage.min_positive_damage });
            const actual = Math.min(t.hp, q.amount);
            if (actual > 0) {
              t.hp -= actual; a.stats.damageDealt += actual; t.stats.damageTaken += actual;
              emit('damage', { actor: a.id, target: tid, attack, hit: hi, damage_type: h.type, raw_milli: q.rawMilli, pen_bp: q.penBp, amount: q.amount, actual, overkill: q.amount - actual, hp: t.hp, crit });
            }
            if (t.hp === 0 && t.alive) { t.alive = false; t.ver++; emit('defeat', { actor: tid, by: a.id, attack }); }
          });
        }
      }
      if (act.basic && P.energy.basic_attack_gain > 0) gainEnergy(a, P.energy.basic_attack_gain, 'basic_attack'); // only when CHOSEN (called basics: 4B)
      emit('action_resolved', { actor: a.id, action: act.id });
      closeRoot();
    }
    function gainEnergy(a, amount, why) {
      const room = P.energy.max - a.energy, got = Math.max(0, Math.min(room, amount));
      a.stats.energyOverflow += amount - got;
      if (got > 0) { a.energy += got; a.stats.energyGained += got; emit('energy_gain', { actor: a.id, amount: got, energy: a.energy, why }); } // no event for zero gain
    }

    /* ---------- turn flow ---------- */
    function beginTurn(a) {
      integrate(a);
      a.gauge -= THRESHOLD; // retain overshoot
      a.ver++; a.readyAt = null; // the consumed turn item is no longer valid
      const wait = S.now - a.stats.lastTurnAt; if (wait > a.stats.maxWait) a.stats.maxWait = wait;
      a.stats.lastTurnAt = S.now; a.stats.turns++;
      S.turn = { actor: a.id, stage: 'start' };
    }
    function stepTurn() {
      const a = byId[S.turn.actor];
      switch (S.turn.stage) {
        case 'start':
          openRoot('turn_start', { actor: a.id }); emit('turn_start', { actor: a.id, gauge: a.gauge, energy: a.energy });
          if (a.stunPending) { a.stunPending = false; a.stats.skipped++; emit('turn_skipped', { actor: a.id, reason: 'stun' }); S.turn.stage = 'end'; }
          else S.turn.stage = 'bonus';
          closeRoot(); return;
        case 'bonus':
          if (!a.alive) { S.turn.stage = 'end'; return; }
          if (legal(a, 'bonus').some(x => x.legal)) { S.pending = { actor: a.id, slot: 'bonus' }; return; }
          S.turn.stage = 'main'; return;
        case 'main':
          if (!a.alive) { S.turn.stage = 'end'; return; }
          S.pending = { actor: a.id, slot: 'main' }; return;
        case 'end':
          openRoot('turn_end', { actor: a.id }); emit('turn_end', { actor: a.id }); closeRoot();
          if (S.outcome) return;
          S.turn = null;
          a.gaugeAt = S.now; schedule(a); return;
      }
    }
    function recovery() {
      openRoot('recovery'); emit('global_recovery', { boundary: S.now / SUB });
      for (const a of actors) if (a.alive) gainEnergy(a, P.energy.recovery, 'recovery');
      closeRoot();
      push({ t: S.now + P.time.recovery_interval * SUB, phase: PHASE.TIMER, order: -1, kind: 'recovery' });
    }
    function stalemateCheck() {
      // a future turn or a finite expiry that can restore one must exist; global recovery alone cannot change the outcome
      return queue.items().some(it => (it.kind === 'turn' || it.kind === 'unpause' || it.kind === 'timer') && valid(it));
    }
    /* ---------- D-035 turn batches ----------
       All combatants ready at timestamp T form a batch when the first normal turn at T is about to begin. A batch is
       contested when both sides have a member; then the sides interleave from the priority side (stable order within a
       side, the longer side's remainder appended). Priority is decided once per contested timestamp and alternates.
       Members no longer ready at T when their slot comes are skipped; combatants that become ready at T during the
       batch form a follow-up batch at T with the same priority value. Ticks/expiries/timers at T run before turns. */
    const otherSide = s => (s === 'A' ? 'B' : 'A');
    function interleave(members, first) {
      const by = { A: members.filter(a => a.side === 'A'), B: members.filter(a => a.side === 'B') };
      const P = by[first], Q = by[otherSide(first)], out = [];
      for (let i = 0; i < Math.max(P.length, Q.length); i++) { if (P[i]) out.push(P[i]); if (Q[i]) out.push(Q[i]); }
      return out;
    }
    // order members ready at time t; `tie` is the (possibly simulated) tie state, updated in place
    function batchOrder(members, t, tie) {
      members = members.slice().sort((x, y) => x.order - y.order);
      const contested = members.some(a => a.side === 'A') && members.some(a => a.side === 'B');
      if (!contested) return { order: members, contested: false, first: null };
      let first;
      if (tie.usedAt === t) first = tie.usedValue;
      else { first = tie.next; tie.usedAt = t; tie.usedValue = first; tie.next = otherSide(first); }
      return { order: interleave(members, first), contested: true, first };
    }
    const readyAtNow = a => a.alive && !a.frozen && a.readyAt === S.now;
    function stepClock() {
      if (S.batch) {
        // timers, ticks and expiries that fall on the batch timestamp still come first
        const top = queue.peek();
        if (top && top.t === S.batch.t && top.phase < PHASE.TURN && valid(top)) { queue.pop(); return runItem(top); }
        while (S.batch.i < S.batch.ids.length) {
          const a = byId[S.batch.ids[S.batch.i++]];
          if (readyAtNow(a)) return beginTurn(a);
          emit('turn_order_skip', { actor: a.id, reason: !a.alive ? 'defeated' : a.frozen ? 'paused' : 'not_ready' });
        }
        S.batch = null;
      }
      if (!stalemateCheck()) { finish({ type: 'stalemate', winner: null, reason: 'no_future_turn' }); return; }
      let it; do { it = queue.pop(); } while (it && !valid(it));
      if (!it) { finish({ type: 'stalemate', winner: null, reason: 'empty_queue' }); return; }
      if (it.t > T.max_time_units * SUB) throw new GuardStop('max_time_units');
      if (it.t < S.now) throw new Error('internal: time went backwards');
      S.now = it.t;
      if (it.kind === 'turn') {
        const members = actors.filter(readyAtNow);
        const b = batchOrder(members, S.now, S.tie);
        S.batch = { t: S.now, ids: b.order.map(a => a.id), i: 0 };
        emit('turn_batch', { actors: S.batch.ids, contested: b.contested, first: b.first });
        return; // the next step starts the first member (after any same-time timers)
      }
      return runItem(it);
    }
    function runItem(it) {
      S.now = it.t;
      if (it.kind === 'recovery') return recovery();
      if (it.kind === 'unpause') { openRoot('expiry', { actor: it.actor }); hooks.unpause(it.actor); closeRoot(); return; }
      if (it.kind === 'timer') { openRoot('timer', { actor: (it.data && it.data.actor) || null }); timerHandlers[it.handler](it); closeRoot(); return; }
      throw new Error('unknown queue item ' + it.kind);
    }
    /* ---------- public API ---------- */
    function guarded(fn) {
      try { fn(); } catch (e) {
        if (!(e instanceof GuardStop)) throw e;
        const diag = { reason: e.reason, t: S.now, roots: S.rootSeq, events: S.seq, queue: queue.size, root: S.root ? S.root.kind : null,
          actors: actors.map(a => ({ id: a.id, hp: a.hp, alive: a.alive, energy: a.energy, gauge: a.gauge })) };
        S.root = null; S.turn = null; S.pending = null;
        if (!S.outcome) { S.outcome = { type: 'unresolved', winner: null, reason: e.reason, t: S.now, diagnostic: diag }; fp.update('unresolved:' + e.reason); counters.unresolved = 1; }
      }
    }
    function advance() {
      guarded(() => { while (!S.outcome && !S.pending) { if (S.turn) stepTurn(); else stepClock(); } });
      return status();
    }
    function status() {
      if (S.outcome) return { status: 'ended', outcome: S.outcome };
      if (S.pending) return { status: 'decision', request: { actor: S.pending.actor, slot: S.pending.slot, t: S.now, options: legal(byId[S.pending.actor], S.pending.slot), canSkip: S.pending.slot === 'bonus' } };
      return { status: 'running' };
    }
    function decide(d) {
      if (!S.pending) return { ok: false, error: 'no decision is pending' };
      const a = byId[S.pending.actor], slot = S.pending.slot;
      const err = validateDecision(a, slot, d);
      if (err) return { ok: false, error: err }; // nothing changed, nothing recorded
      decisions.push({ actor: a.id, slot, t: S.now, action: d.action == null ? null : d.action, targets: d.action == null ? null : d.targets });
      S.pending = null;
      if (d.action == null) { emit('bonus_skipped', { actor: a.id }); S.turn.stage = 'main'; return { ok: true }; }
      guarded(() => {
        execute(a, slot, a.actions.find(x => x.id === d.action), d.targets);
        if (S.turn) S.turn.stage = slot === 'bonus' ? 'main' : 'end';
      });
      return { ok: true };
    }
    // predicted upcoming normal turns, assuming no further changes; same ordering rules as the scheduler (D-035);
    // works on copies: no state change, no random numbers
    function timeline(n = 8) {
      const pred = [];
      for (const a of actors) {
        if (!a.alive) continue;
        // an actor whose turn is in progress has already spent its threshold (gauge integrated to now), so the same
        // formula gives its next normal turn
        let g = a.gauge, from = S.now;
        if (paused(a)) { if (a.pausedUntil === Infinity) continue; from = a.pausedUntil; }
        else g += inc(a) * (S.now - a.gaugeAt);
        const rate = a.spd * rateBp(a);
        for (let k = 1; k <= n; k++) { const need = k * THRESHOLD - g; pred.push({ a, t: need <= 0 ? from : from + core.ceilDiv(need, rate) }); }
      }
      const tie = Object.assign({}, S.tie), times = [...new Set(pred.map(x => x.t))].sort((x, y) => x - y), out = [];
      for (const t of times) {
        const at = pred.filter(x => x.t === t).map(x => x.a);
        let order;
        if (S.batch && t === S.batch.t) {
          const rest = S.batch.ids.slice(S.batch.i).map(id => byId[id]).filter(a => at.includes(a));
          const extra = at.filter(a => !rest.includes(a));
          order = rest.concat(extra.length ? batchOrder(extra, t, tie).order : []);
        } else order = batchOrder(at, t, tie).order;
        for (const a of order) out.push({ actor: a.id, t, units: core.units(t, SUB) });
        if (out.length >= n) break;
      }
      return out.slice(0, n);
    }
    function view() {
      return { t: S.now, units: core.units(S.now, SUB), outcome: S.outcome,
        actors: actors.map(a => ({ id: a.id, side: a.side, name: a.name, hp: a.hp, maxHp: a.maxHp, attack: a.atk, defense: a.def, speed: a.spd, energy: a.energy, alive: a.alive,
          gauge: a.gauge, rate_bp: rateBp(a), paused: paused(a), stunPending: a.stunPending, cooldowns: Object.assign({}, a.cooldowns), actions: a.actions.map(x => x.id) })) };
    }
    function summary() {
      return { engine: ENGINE_VERSION, profile: profileRecord, scenario: scenario.id || null, seed, outcome: S.outcome, t: S.now, units: core.units(S.now, SUB),
        fingerprint: fp.digest(), events: S.seq, roots: S.rootSeq, rootsByKind: Object.assign({}, rootsByKind), counters: Object.assign({}, counters), rng: rng.state(), rngDraws: rng.draws,
        actors: actors.map(a => Object.assign({ id: a.id, hp: a.hp, maxHp: a.maxHp, alive: a.alive, energy: a.energy }, JSON.parse(JSON.stringify(a.stats)))) };
    }
    function record() {
      return { format: 'snapmon-pve-replay-1', engine: ENGINE_VERSION, profile: profileRecord, scenario, seed,
        decisions: decisions.map(d => Object.assign({}, d)), fingerprint: fp.digest(), outcome: S.outcome, events: S.seq };
    }

    // initial schedule: everyone starts at gauge 0; global recovery at t = interval; lab events (scheduler-hook fixtures)
    for (const a of actors) schedule(a);
    push({ t: P.time.recovery_interval * SUB, phase: PHASE.TIMER, order: -1, kind: 'recovery' });
    (scenario.labEvents || []).forEach((e, i) => {
      const at = Math.round(e.at * SUB);
      if (!Number.isSafeInteger(at) || at < 0 || Math.abs(at - e.at * SUB) > 1e-6) throw new Error(`labEvents[${i}]: 'at' must be ≥ 0 with at most 3 decimals`);
      if (e.actor && !byId[e.actor]) throw new Error(`labEvents[${i}]: unknown actor ${e.actor}`);
      push({ t: at, phase: PHASE.TIMER, order: i, kind: 'timer', handler: 'lab', data: e });
    });
    emit('battle_start', { engine: ENGINE_VERSION, profile: profileRecord.id + '@' + profileRecord.version, profile_hash: profileRecord.hash, seed, tie_first: S.tieFirst,
      actors: actors.map(a => ({ id: a.id, hp: a.hp, atk: a.atk, def: a.def, spd: a.spd, energy: a.energy, actions: a.actions.map(x => x.id) })) });

    return { advance, decide, status, view, timeline, summary, record, events: () => events.slice(), fingerprint: () => fp.digest(), hooks, constants: { SUB, THRESHOLD, GAUGE_SCALE } };
  }
  return { createBattle, ENGINE_VERSION, PHASE };
});
