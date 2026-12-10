/* SnapMon PvE engine — battle state, scheduler, roots, decisions, outcomes (Phase 4A foundation + 4B integration).
   Pure and deterministic: input = scenario + resolved profile + seed + decisions; output = state + event trace.
   No DOM, storage, network, clocks or Math.random. Simulated time never moves while a decision is pending.

   Time/gauge (D-002): integer subticks; per subtick an actor gains speed × rate_bp gauge points; threshold =
   gauge_threshold × GAUGE_SCALE. Ready time = now + ceil(remaining / increment); overshoot is retained.
   Same-timestamp order (spec §4.1): phase 0 timers (global recovery, then status ticks / lab hooks in stable effect
   order), phase 1 expiries, phase 2 ready normal turns in D-035 batches.
   Normal turn (D-046): turn-start root → any order of exactly one chosen Main Action and at most one Quick Action
   (explicit per-turn slot state `S.turn.used`; one decision request "turn" offers both categories; `{ end: true }`
   declines the Quick Action after the Main Action; the turn ends by itself when no legal action remains) → turn-end
   root. No simulated time passes between the two actions. Internal id of the Quick slot: 'quick' (the profile keeps its
   legacy tier keys `costs.bonus_low` / `cooldowns.bonus_low`).
   Roots (D-003/D-004): one per global recovery boundary, per effect tick, per expiry, per timer, per turn-start, per
   chosen Quick Action, per chosen Main Action, per turn-end. Every root carries two independent Chain Capacity budgets
   (src/pve/chain.js). A root can pause for a granted extra turn and resume with budgets, queue and RNG untouched. */
(function (root, factory) {
  'use strict';
  const req = n => (typeof module === 'object' && module.exports) ? require('./' + n + '.js') : root.PVE[n];
  const m = factory(req('core'), req('actions'), req('effects'), req('ops'), req('chain'), req('passives'));
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.battle = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (core, actions, effectsMod, opsMod, chainMod, passives) {
  'use strict';
  const ENGINE_VERSION = '0.13.0-4E1';
  const REPLAY_FORMAT = 'snapmon-pve-replay-3'; // -1 = engines ≤ 0.6.0 (bonus-before-main); -2 = 0.7.0 (automatic turn end, alternating tie priority)
  const PHASE = { TIMER: 0, EXPIRY: 1, TURN: 2 };
  class GuardStop extends Error { constructor(reason) { super(reason); this.reason = reason; } }

  function createBattle(opts) {
    const { scenario, seed } = opts;
    const P = opts.profile.profile, profileRecord = opts.profile.record;
    if (!P || !profileRecord) throw new Error('createBattle: pass a resolved profile (profile.resolve)');
    const LOG = opts.log || 'full';
    if (!['full', 'summary', 'counters'].includes(LOG)) throw new Error('log must be full | summary | counters');
    const REG = opts.registry || actions.REGISTRY, PAS = opts.passives || passives.LAB;
    const { SUB, THRESHOLD, GAUGE_SCALE } = core.timeConsts(P);
    const T = P.technical;
    const rng = new core.Rng(seed);
    const fp = new core.Fingerprint();
    const events = [];
    const counters = {}, rootsByKind = {};
    const decisions = [];
    const S = { now: 0, seq: 0, rootSeq: 0, root: null, rootEvents: 0, outcome: null, turn: null, pending: null, itemSeq: 0, attackSeq: 0, shieldSeq: 0, batch: null, pkt: [] };
    // D-053 (replaces D-035 alternation): an independent seeded 50/50 team priority per CONTESTED timestamp, drawn from
    // the dedicated "tiebreak" stream (never "combat" or "ai:*"); follow-up batches at that timestamp reuse it.
    S.tie = { usedAt: null, usedValue: null };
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
      const pdefs = (spec.passives || []).map(p => { if (!PAS[p]) throw new Error(`${side}${i + 1}: unknown passive ${p}`); return PAS[p]; });
      const flags = {}; for (const d of pdefs) if (d.flag) flags[d.flag] = true;
      actors.push({ id: side + (i + 1), side, order: actors.length, name: spec.name || side + (i + 1),
        maxHp: st.hp, hp: spec.hp != null ? spec.hp : st.hp, atk: st.attack, def: st.defense, spd: st.speed,
        energy: spec.energy != null ? spec.energy : P.energy.start, alive: true,
        actions: acts.map(a => actions.resolve(REG[a], P)), passiveDefs: pdefs, flags, traits: Object.assign({}, spec.traits || {}),
        gauge: 0, gaugeAt: 0, rateMods: {}, frozen: false, labPaused: false, frozenFx: false, pausedUntil: null, ver: 0,
        incomingMods: {}, outgoingMods: {}, healDoneMods: {}, evasionBp: P.hit.evasion_bp, accuracyBp: P.hit.accuracy_bp, critChanceBp: P.hit.crit_chance_bp,
        cooldowns: {}, effects: [], shields: [], res: Object.fromEntries(P.resources.names.map(n => [n, (spec.resources || {})[n] || 0])), ctrl: {},
        stats: { turns: 0, lastTurnAt: 0, maxWait: 0, actions: {}, attacks: 0, damageDealt: 0, damageTaken: 0, hits: 0, misses: 0, crits: 0,
          energyGained: 0, energySpent: 0, energyOverflow: 0, skipped: 0, healed: 0, overheal: 0, healingDone: 0, shieldGained: 0, absorbed: 0, resourceOverflow: 0, controlTime: {} } });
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
      if (S.root) { S.pkt.push(ev); if (++S.rootEvents > T.max_events_per_root) throw new GuardStop('max_events_per_root'); }
      return ev;
    }
    function openRoot(kind, f) {
      if (S.root) throw new Error('internal: nested root ' + kind);
      if (S.rootSeq >= T.max_roots) throw new GuardStop('max_roots');
      S.root = Object.assign({ id: 'R' + (++S.rootSeq), kind, t: S.now }, f || {});
      S.rootEvents = 0; S.pkt = []; rootsByKind[kind] = (rootsByKind[kind] || 0) + 1;
      ctx.chain.openBudgets(S.root);
      emit('root_open', { kind, actor: S.root.actor || null, budget: ctx.chain.budgetView(S.root.budget) });
      return S.root;
    }
    function runRoot(kind, f, work) { openRoot(kind, f); work(); ctx.chain.flush(); continueRoot(); }
    function continueRoot() { if (ctx.chain.drain() === 'paused') return; closeRoot(); }
    function closeRoot() {
      emit('root_close', Object.assign({ kind: S.root.kind }, ctx.chain.rootSummary()));
      S.root = null; S.pkt = [];
      checkEnd();
    }
    function checkEnd() {
      if (S.outcome) return;
      const a = actors.some(x => x.side === 'A' && x.alive), b = actors.some(x => x.side === 'B' && x.alive);
      if (a && b) return;
      finish(a ? { type: 'win', winner: 'A' } : b ? { type: 'win', winner: 'B' } : { type: 'draw', winner: null, reason: 'mutual_defeat' });
    }
    function finish(o) { if (S.outcome) return; S.outcome = Object.assign({ t: S.now }, o); S.turn = null; S.pending = null; S.batch = null; emit('battle_end', { outcome: o.type, winner: o.winner || null, reason: o.reason || null }); }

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
      if (paused(a)) { if (a.labPaused && a.pausedUntil != null && a.pausedUntil !== Infinity) push({ t: a.pausedUntil, phase: PHASE.EXPIRY, order: a.order, kind: 'unpause', actor: a.id, ver: a.ver }); return; }
      const remaining = THRESHOLD - a.gauge;
      const t = remaining <= 0 ? S.now : S.now + core.ceilDiv(remaining, inc(a));
      a.readyAt = t;
      push({ t, phase: PHASE.TURN, order: a.order, kind: 'turn', actor: a.id, ver: a.ver });
    }
    const effIndex = new Map();
    function valid(it) {
      switch (it.kind) {
        case 'turn': case 'unpause': { const a = byId[it.actor]; return a.alive && it.ver === a.ver; }
        case 'effect_tick': { const e = effIndex.get(it.iid); return !!e && !e.removed && e.tickAt === it.t && byId[e.holder].alive; }
        case 'effect_expire': { const e = effIndex.get(it.iid); return !!e && !e.removed && e.expVer === it.ver; }
        case 'shield_expire': { const a = byId[it.holder]; return a.alive && a.shields.some(g => g.gid === it.gid); }
        default: return true; // recovery, timers (lab timers handle defeated actors themselves)
      }
    }
    function recomputeRate(a) { // Haste/Chill effects: strongest of each (no stacking of identical buffs)
      integrate(a);
      const h = ctx.effects.strongest(a, 'haste'), c = ctx.effects.strongest(a, 'chill');
      if (h) a.rateMods['fx:haste'] = h; else delete a.rateMods['fx:haste'];
      if (c) a.rateMods['fx:chill'] = -c; else delete a.rateMods['fx:chill'];
      schedule(a); emit('rate_change', { actor: a.id, key: 'effects', bp: (h || 0) - (c || 0), rate_bp: rateBp(a) });
    }
    function syncFreeze(a) { // Freeze effect ↔ paused gauge (refresh moves the effect expiry, never adds time — D-007)
      const f = ctx.effects.find(a, 'freeze')[0];
      if (f && !a.frozenFx) { integrate(a); a.frozenFx = true; a.frozen = true; schedule(a); emit('gauge_paused', { actor: a.id, until: f.expiresAt }); }
      else if (!f && a.frozenFx) { a.frozenFx = false; a.frozen = a.labPaused; a.gaugeAt = S.now; schedule(a); emit('gauge_resumed', { actor: a.id }); }
    }
    function gainEnergy(a, amount, why) {
      const room = P.energy.max - a.energy, got = Math.max(0, Math.min(room, amount));
      a.stats.energyOverflow += amount - got;
      if (got > 0) { a.energy += got; a.stats.energyGained += got; emit('energy_gain', { actor: a.id, amount: got, energy: a.energy, why }); } // no event for zero gain
    }
    const trackControlStart = e => { const a = byId[e.holder]; a.ctrl[e.iid] = { kind: e.kind, from: S.now }; };
    const trackControlEnd = e => { const a = byId[e.holder], c = a.ctrl[e.iid]; if (!c) return; a.stats.controlTime[c.kind] = (a.stats.controlTime[c.kind] || 0) + (S.now - c.from); delete a.ctrl[e.iid]; };

    /* ---------- hooks (scheduler-level; effects and lab events use them) ---------- */
    const hooks = {
      setRateMod(id, key, bp) { const a = byId[id]; integrate(a); if (bp == null) delete a.rateMods[key]; else a.rateMods[key] = bp; schedule(a); emit('rate_change', { actor: id, key, bp: bp == null ? null : bp, rate_bp: rateBp(a) }); },
      // lab-only pause (indefinite when duration is null); the Freeze EFFECT uses syncFreeze
      pause(id, durationUnits) { const a = byId[id]; integrate(a); a.labPaused = true; a.frozen = true; a.pausedUntil = durationUnits == null ? Infinity : S.now + Math.round(durationUnits * SUB); schedule(a); emit('gauge_paused', { actor: id, until: a.pausedUntil === Infinity ? null : a.pausedUntil }); },
      unpause(id) { const a = byId[id]; a.labPaused = false; a.pausedUntil = null; a.frozen = a.frozenFx; a.gaugeAt = S.now; schedule(a); emit('gauge_resumed', { actor: id }); },
      stun(id) { ctx.effects.apply(byId[id], 'stun', { owner: null, source: 'lab' }); },
      // Advance (+) / Delay (−) in gauge units, clamped to [0, threshold]; no banked turns; gauge lock blocks delays
      shiftGauge(id, deltaGauge, by) {
        const a = byId[id]; if (!a.alive) return;
        if (deltaGauge < 0 && ctx.effects.has(a, 'gauge_lock')) { emit('gauge_shift_blocked', { actor: by || null, target: id, reason: 'gauge_lock' }); return; }
        if (deltaGauge < 0 && a.traits.delay_taken_bp) deltaGauge = deltaGauge * a.traits.delay_taken_bp / 10000;
        integrate(a); const before = a.gauge; a.gauge = Math.max(0, Math.min(THRESHOLD, a.gauge + Math.round(deltaGauge * GAUGE_SCALE))); schedule(a);
        emit('gauge_shift', { actor: by || null, target: id, before, after: a.gauge });
      },
      setIncomingMod(id, key, bp) { const a = byId[id]; if (bp == null) delete a.incomingMods[key]; else a.incomingMods[key] = bp; emit('modifier_change', { actor: id, dir: 'incoming', key, bp: bp == null ? null : bp }); },
      setOutgoingMod(id, key, bp) { const a = byId[id]; if (bp == null) delete a.outgoingMods[key]; else a.outgoingMods[key] = bp; emit('modifier_change', { actor: id, dir: 'outgoing', key, bp: bp == null ? null : bp }); },
      setEvasion(id, bp) { byId[id].evasionBp = bp; emit('modifier_change', { actor: id, dir: 'evasion', key: 'evasion', bp }); },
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
          case 'freeze': ctx.effects.apply(a, 'freeze', { owner: e.owner || null, source: 'lab', duration: P.timeline.freeze_duration }); return;
          case 'pause': return hooks.pause(e.actor, e.duration);
          case 'stun': return hooks.stun(e.actor);
          case 'advance': return hooks.shiftGauge(e.actor, e.gauge != null ? e.gauge : P.timeline.advance_gauge);
          case 'delay': return hooks.shiftGauge(e.actor, -(e.gauge != null ? e.gauge : P.timeline.delay_gauge));
          case 'incoming_mod': return hooks.setIncomingMod(e.actor, e.key, e.bp);
          case 'outgoing_mod': return hooks.setOutgoingMod(e.actor, e.key, e.bp);
          case 'evasion': return hooks.setEvasion(e.actor, e.bp);
          case 'status': ctx.effects.apply(a, e.kind, Object.assign({ owner: e.owner || null, source: 'lab' }, e.params || {})); return;
          case 'shield': ctx.ops.shieldGain(e.owner || null, a, e.points, { source: 'lab', effBp: e.eff_bp }); return;
          case 'damage': ctx.ops.statusDamage(e.owner || null, a, e.raw_milli, e.type || 'physical', { source: 'lab' }); return;
          case 'ops': ctx.ops.runOps(e.ops, { actor: a, target: e.target ? byId[e.target] : null, targets: e.target ? [e.target] : [], action: 'lab', source: 'lab' }); return; // fixture: any op list as `actor`
          default: throw new Error('unknown lab op ' + e.op);
        }
      },
    };

    /* ---------- engine context shared with effects / ops / chain ---------- */
    const ctx = { P, S, SUB, THRESHOLD, actors, byId, rng, scenario, emit, push, schedule, integrate, recomputeRate, syncFreeze, gainEnergy, hooks, trackControlStart, trackControlEnd, SYSTEM: passives.SYSTEM };
    ctx.effects = effectsMod.install(ctx); ctx.ops = opsMod.install(ctx); ctx.chain = chainMod.install(ctx);
    ctx.effIndex = effIndex;

    /* ---------- actions ---------- */
    function cooldownReady(a, act) { const r = a.cooldowns[act.id]; return r == null || S.now >= r; }
    function tauntOf(a) { const t = ctx.effects.find(a, 'taunt')[0]; return t && t.data && byId[t.data.taunter] && byId[t.data.taunter].alive && byId[t.data.taunter].side !== a.side ? t : null; }
    function targetOptions(a, act) {
      let out;
      switch (act.target) {
        case 'enemy': out = enemiesOf(a).map(x => [x.id]); break;
        case 'enemy_all': { const e = enemiesOf(a).map(x => x.id); out = e.length ? [e] : []; break; }
        case 'self': out = [[a.id]]; break;
        case 'ally': out = actors.filter(x => x.side === a.side && x.alive && x !== a).map(x => [x.id]); break;
        case 'team': out = actors.filter(x => x.side === a.side && x.alive).map(x => [x.id]); break;
        case 'none': out = [[]]; break;
        default: throw new Error('unknown target mode ' + act.target);
      }
      const tt = act.singleOffensive && tauntOf(a); // Taunt constrains eligible single-target offensive choices, not AoE
      if (tt) out = out.filter(o => o.length === 1 && o[0] === tt.data.taunter);
      return out;
    }
    function legal(a, slot) {
      const out = [], silenced = ctx.effects.has(a, 'silence');
      for (const act of a.actions) {
        if (act.slot !== slot) continue;
        const why = silenced && !act.basic ? 'silenced' : a.energy < act.cost ? 'energy' : !cooldownReady(a, act) ? 'cooldown' : null;
        const targets = targetOptions(a, act);
        out.push({ action: act.id, slot: act.slot, cost: act.cost, cooldownUntil: a.cooldowns[act.id] != null ? a.cooldowns[act.id] : null, targets, legal: !why && targets.length > 0, reason: why || (targets.length ? null : 'no_target') });
      }
      return out;
    }
    const SLOT_NAME = { main: 'Main Action', quick: 'Quick Action' };
    // the options of a normal-turn request: both categories; a consumed slot is shown as unavailable (reason slot_used)
    function turnOptions(a) {
      return [...legal(a, 'main'), ...legal(a, 'quick')].map(o => S.turn.used[o.slot] ? Object.assign(o, { legal: false, reason: 'slot_used' }) : o);
    }
    // slots: the categories this request allows; used: the normal turn's consumed slots (null for a granted extra turn)
    function validateDecision(a, slots, d, used) {
      if (!d || typeof d !== 'object') return 'decision must be an object';
      if (d.action == null) return 'choose an action' + (used && used.main && !used.quick ? ' or end the turn ({ end: true })' : used ? ' (the Main Action is required)' : '');
      const act = a.actions.find(x => x.id === d.action);
      if (!act) return `action ${d.action} is not equipped by ${a.id}`;
      if (!slots.includes(act.slot)) return `action ${d.action} is a ${SLOT_NAME[act.slot]}; this decision allows only ${slots.map(x => SLOT_NAME[x]).join(' / ')}`;
      if (used && used[act.slot]) return `the ${SLOT_NAME[act.slot]} slot was already used this turn`;
      if (ctx.effects.has(a, 'silence') && !act.basic) return `${a.id} is silenced`;
      if (a.energy < act.cost) return `not enough Energy (${a.energy} < ${act.cost})`;
      if (!cooldownReady(a, act)) return `${d.action} is on cooldown until t=${core.units(a.cooldowns[act.id], SUB)}`;
      const opts = targetOptions(a, act), want = JSON.stringify(d.targets || null);
      if (!opts.some(o => JSON.stringify(o) === want)) return `illegal targets ${want} for ${d.action}`;
      return null;
    }
    // resolve one chosen action as a packet inside the current root (normal or extra turn)
    function executeAction(a, slot, act, targets, extra) {
      emit('action_used', { actor: a.id, action: act.id, slot, targets, cost: act.cost, extra: !!extra });
      a.stats.actions[act.id] = (a.stats.actions[act.id] || 0) + 1;
      if (act.cost > 0) { a.energy -= act.cost; a.stats.energySpent += act.cost; emit('energy_spend', { actor: a.id, amount: act.cost, energy: a.energy }); }
      if (act.cooldown > 0) a.cooldowns[act.id] = S.now + act.cooldown * SUB;
      const tt = act.singleOffensive && tauntOf(a);
      if (tt && targets[0] === tt.data.taunter) { tt.charges--; emit('taunt_consumed', { actor: a.id, taunter: tt.data.taunter, charges: tt.charges }); if (tt.charges <= 0) ctx.effects.remove(tt, 'consume'); }
      const before = S.attackSeq;
      ctx.ops.runOps(act.ops, { actor: a, target: targets.length ? byId[targets[0]] : null, targets, action: act.id, source: extra ? 'extra' : 'chosen' });
      // D-036: a manually chosen basic attack grants its Energy after the attempt resolves (hit, miss or crit)
      if (act.basic && P.energy.basic_attack_gain > 0 && a.alive) gainEnergy(a, P.energy.basic_attack_gain, 'basic_attack');
      emit('action_resolved', { actor: a.id, action: act.id, attack_id: S.attackSeq > before ? 'K' + (before + 1) : null });
    }

    /* ---------- turn flow ---------- */
    function beginTurn(a) {
      integrate(a);
      a.gauge -= THRESHOLD; // retain overshoot
      a.ver++; a.readyAt = null; // the consumed turn item is no longer valid
      const wait = S.now - a.stats.lastTurnAt; if (wait > a.stats.maxWait) a.stats.maxWait = wait;
      a.stats.lastTurnAt = S.now; a.stats.turns++;
      S.turn = { actor: a.id, stage: 'start', used: { main: false, quick: false } };
    }
    function stepTurn() {
      const a = byId[S.turn.actor];
      switch (S.turn.stage) {
        case 'start':
          S.turn.stage = 'act';
          runRoot('turn_start', { actor: a.id }, () => {
            emit('turn_start', { actor: a.id, gauge: a.gauge, energy: a.energy });
            const st = ctx.effects.find(a, 'stun')[0];
            if (st) { ctx.effects.remove(st, 'consume'); a.stats.skipped++; emit('turn_skipped', { actor: a.id, reason: 'stun' }); S.turn.stage = 'end'; }
          });
          return;
        case 'act': { // D-046: Main required, Quick optional, either order; re-evaluated after every resolved action root
          if (!a.alive) { S.turn.stage = 'end'; return; }
          const u = S.turn.used;
          S.pending = { actor: a.id, slot: 'turn' }; return; // D-050: the turn ends only through End Turn ({ end: true }), even with nothing left to do
        }
        case 'end':
          if (!S.turn.endDone) { S.turn.endDone = true; runRoot('turn_end', { actor: a.id }, () => emit('turn_end', { actor: a.id })); return; }
          S.turn = null;
          if (a.alive) { integrate(a); schedule(a); }
          return;
      }
    }
    function stalemateCheck() {
      // a future turn, expiry, tick or timer must exist; global recovery alone cannot change the outcome
      return queue.items().some(it => it.kind !== 'recovery' && valid(it));
    }
    /* ---------- D-035 turn batches ---------- (see ENGINE.md §4) */
    const otherSide = s => (s === 'A' ? 'B' : 'A');
    function interleave(members, first) {
      const by = { A: members.filter(a => a.side === 'A'), B: members.filter(a => a.side === 'B') };
      const Pl = by[first], Ql = by[otherSide(first)], out = [];
      for (let i = 0; i < Math.max(Pl.length, Ql.length); i++) { if (Pl[i]) out.push(Pl[i]); if (Ql[i]) out.push(Ql[i]); }
      return out;
    }
    // draw: the tie RNG to use — the real stream for the scheduler, a COPY of its counters for the forecast (no mutation)
    function batchOrder(members, t, tie, draw) {
      members = members.slice().sort((x, y) => x.order - y.order);
      const contested = members.some(a => a.side === 'A') && members.some(a => a.side === 'B');
      if (!contested) return { order: members, contested: false, first: null }; // uncontested: no draw
      let first;
      if (tie.usedAt === t) first = tie.usedValue; // follow-up batch at the same timestamp: same priority, no new draw
      else { first = draw.below('tiebreak', 2) === 0 ? 'A' : 'B'; tie.usedAt = t; tie.usedValue = first; }
      return { order: interleave(members, first), contested: true, first };
    }
    const readyAtNow = a => a.alive && !a.frozen && a.readyAt === S.now;
    function stepClock() {
      if (S.batch) {
        const top = queue.peek(); // timers, ticks and expiries that fall on the batch timestamp still come first
        if (top && top.t === S.batch.t && top.phase < PHASE.TURN) { queue.pop(); if (valid(top)) return runItem(top); return; }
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
        const b = batchOrder(actors.filter(readyAtNow), S.now, S.tie, rng);
        S.batch = { t: S.now, ids: b.order.map(a => a.id), i: 0 };
        emit('turn_batch', { actors: S.batch.ids, contested: b.contested, first: b.first });
        return;
      }
      return runItem(it);
    }
    function runItem(it) {
      S.now = it.t;
      switch (it.kind) {
        case 'recovery':
          push({ t: S.now + P.time.recovery_interval * SUB, phase: PHASE.TIMER, order: -1, kind: 'recovery' });
          return runRoot('recovery', {}, () => { emit('global_recovery', { boundary: S.now / SUB }); for (const a of actors) if (a.alive) gainEnergy(a, P.energy.recovery, 'recovery'); });
        case 'effect_tick': { const e = effIndex.get(it.iid); e.tickAt = null; return runRoot('tick', { actor: e.holder, status: e.kind, iid: e.iid }, () => ctx.effects.tick(e)); }
        case 'effect_expire': { const e = effIndex.get(it.iid); return runRoot('expiry', { actor: e.holder, status: e.kind, iid: e.iid }, () => ctx.effects.expire(e)); }
        case 'shield_expire': return runRoot('expiry', { actor: it.holder }, () => ctx.ops.shieldExpire(it.holder, it.gid));
        case 'unpause': return runRoot('expiry', { actor: it.actor }, () => hooks.unpause(it.actor));
        case 'timer': return runRoot('timer', { actor: (it.data && it.data.actor) || null }, () => timerHandlers[it.handler](it));
        default: throw new Error('unknown queue item ' + it.kind);
      }
    }
    /* ---------- public API ---------- */
    function guarded(fn) {
      try { fn(); } catch (e) {
        if (!(e instanceof GuardStop)) throw e;
        const diag = { reason: e.reason, t: S.now, roots: S.rootSeq, events: S.seq, queue: queue.size, chainQueue: ctx.chain.queueLength(), root: S.root ? S.root.kind : null,
          budget: S.root ? ctx.chain.rootSummary() : null, actors: actors.map(a => ({ id: a.id, hp: a.hp, alive: a.alive, energy: a.energy, gauge: a.gauge })) };
        S.root = null; S.turn = null; S.pending = null; S.batch = null;
        if (!S.outcome) { S.outcome = { type: 'unresolved', winner: null, reason: e.reason, t: S.now, diagnostic: diag }; fp.update('unresolved:' + e.reason); counters.unresolved = 1; }
      }
    }
    function advance() {
      guarded(() => { while (!S.outcome && !S.pending) { if (S.root) continueRoot(); else if (S.turn) stepTurn(); else stepClock(); } });
      return status();
    }
    function status() {
      if (S.outcome) return { status: 'ended', outcome: S.outcome };
      if (S.pending) {
        const a = byId[S.pending.actor];
        if (S.pending.slot === 'turn') { const u = S.turn.used, options = turnOptions(a);
          return { status: 'decision', request: { actor: a.id, slot: 'turn', extra: false, t: S.now, options, used: { main: u.main, quick: u.quick }, canEnd: u.main, complete: u.main && !options.some(o => o.legal) } }; }
        return { status: 'decision', request: { actor: a.id, slot: S.pending.slot, extra: !!S.pending.extra, t: S.now, options: legal(a, S.pending.slot), used: null, canEnd: false } };
      }
      return { status: 'running' };
    }
    function decide(d) {
      if (!S.pending) return { ok: false, error: 'no decision is pending' };
      const a = byId[S.pending.actor], slot = S.pending.slot, extra = !!S.pending.extra;
      if (slot === 'turn' && d && d.end === true) { // End Turn (D-050): allowed once the Main Action has resolved; the only way a completed turn ends
        const u = S.turn.used;
        if (!u.main) return { ok: false, error: 'the Main Action is required before the turn can end' };
        decisions.push({ actor: a.id, slot, t: S.now, end: true, action: null, targets: null, extra: false });
        S.pending = null; emit('end_turn_chosen', { actor: a.id, quick_unused: !u.quick }); S.turn.stage = 'end';
        return { ok: true };
      }
      const err = validateDecision(a, slot === 'turn' ? ['main', 'quick'] : ['main'], d, slot === 'turn' ? S.turn.used : null);
      if (err) return { ok: false, error: err }; // nothing changed, nothing recorded, no slot consumed
      decisions.push({ actor: a.id, slot, t: S.now, action: d.action, targets: d.targets, extra });
      S.pending = null;
      const act = a.actions.find(x => x.id === d.action);
      guarded(() => {
        if (extra) { executeAction(a, 'main', act, d.targets, true); emit('extra_turn_end', { actor: a.id }); ctx.chain.flush(); return; } // stays in the paused root; the normal turn's slots are untouched
        S.turn.used[act.slot] = true; // consumed when executed; the stage stays 'act' and is re-evaluated after the root
        runRoot(act.slot, { actor: a.id }, () => executeAction(a, act.slot, act, d.targets, false));
      });
      return { ok: true };
    }
    // predicted upcoming normal turns, assuming no further changes; same ordering rules as the scheduler (D-035);
    // works on copies: no state change, no random numbers
    function timeline(n = 8) {
      const pred = [];
      for (const a of actors) {
        if (!a.alive) continue;
        let g = a.gauge, from = S.now;
        if (paused(a)) {
          if (a.labPaused) { if (a.pausedUntil === Infinity || a.pausedUntil == null) continue; from = a.pausedUntil; }
          else { const f = ctx.effects.find(a, 'freeze')[0]; if (!f) continue; from = f.expiresAt; }
        } else g += inc(a) * (S.now - a.gaugeAt);
        const rate = a.spd * rateBp(a);
        for (let k = 1; k <= n; k++) { const need = k * THRESHOLD - g; pred.push({ a, t: need <= 0 ? from : from + core.ceilDiv(need, rate) }); }
      }
      // forecast: same rules on copies; the tie draws come from a COPY of the RNG counters, so viewing the forecast never
      // consumes or rerolls the real stream, and it shows exactly the draws the scheduler will make if nothing changes (D-053)
      const tie = Object.assign({}, S.tie), preview = new core.Rng(seed, rng.state().counters), times = [...new Set(pred.map(x => x.t))].sort((x, y) => x - y), out = [];
      for (const t of times) {
        const at = pred.filter(x => x.t === t).map(x => x.a);
        let order;
        if (S.batch && t === S.batch.t) {
          const rest = S.batch.ids.slice(S.batch.i).map(id => byId[id]).filter(a => at.includes(a));
          const extra = at.filter(a => !rest.includes(a));
          order = rest.concat(extra.length ? batchOrder(extra, t, tie, preview).order : []);
        } else order = batchOrder(at, t, tie, preview).order;
        const contested = order.some(a => a.side === 'A') && order.some(a => a.side === 'B');
        for (const a of order) out.push({ actor: a.id, t, units: core.units(t, SUB), contested, first: contested && tie.usedAt === t ? tie.usedValue : null });
        if (out.length >= n) break;
      }
      return out.slice(0, n);
    }
    function view() {
      // stats: base and effective values from the engine's own modifier source (ops.statMods, rateBp) — D-052
      const stats = a => { const m = ctx.ops.statMods(a), r = rateBp(a);
        return { attack: { base: a.atk, bp: m.attackBp, effective: a.atk * m.attackBp / 10000 }, defense: { base: a.def, bp: m.defenseBp, effective: a.def * m.defenseBp / 10000 },
          speed: { base: a.spd, rate_bp: r, effective: a.spd * r / 10000 }, accuracy_bp: m.accuracyBp, evasion_bp: m.evasionBp, crit_bp: m.critBp }; };
      return { t: S.now, units: core.units(S.now, SUB), outcome: S.outcome,
        actors: actors.map(a => ({ id: a.id, side: a.side, name: a.name, hp: a.hp, maxHp: a.maxHp, attack: a.atk, defense: a.def, speed: a.spd, energy: a.energy, alive: a.alive, stats: stats(a), passives: a.passiveDefs.map(d => d.id),
          gauge: a.gauge, rate_bp: rateBp(a), paused: paused(a), stunPending: ctx.effects.has(a, 'stun'), cooldowns: Object.assign({}, a.cooldowns), actions: a.actions.map(x => x.id),
          shield: ctx.ops.shieldTotal(a), shields: a.shields.map(g => ({ gid: g.gid, owner: g.owner, points: g.points, expiresAt: g.expiresAt })),
          effects: ctx.effects.live(a).map(ctx.effects.snap), resources: Object.assign({}, a.res) })) };
    }
    function summary() {
      const controls = actors.map(a => { const ct = Object.assign({}, a.stats.controlTime); for (const c of Object.values(a.ctrl)) ct[c.kind] = (ct[c.kind] || 0) + (S.now - c.from); return ct; });
      return { engine: ENGINE_VERSION, profile: profileRecord, scenario: scenario.id || null, seed, outcome: S.outcome, t: S.now, units: core.units(S.now, SUB),
        fingerprint: fp.digest(), events: S.seq, roots: S.rootSeq, rootsByKind: Object.assign({}, rootsByKind), counters: Object.assign({}, counters), rng: rng.state(), rngDraws: rng.draws,
        chain: JSON.parse(JSON.stringify(ctx.chain.stats)),
        actors: actors.map((a, i) => Object.assign({ id: a.id, hp: a.hp, maxHp: a.maxHp, alive: a.alive, energy: a.energy }, JSON.parse(JSON.stringify(a.stats)), { controlTime: controls[i] })) };
    }
    function record() {
      return { format: REPLAY_FORMAT, engine: ENGINE_VERSION, profile: profileRecord, scenario, seed,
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
    emit('battle_start', { engine: ENGINE_VERSION, profile: profileRecord.id + '@' + profileRecord.version, profile_hash: profileRecord.hash, seed, tie_rule: 'seeded-per-contested-timestamp',
      chain_bonus: scenario.chainBonus || null,
      actors: actors.map(a => ({ id: a.id, hp: a.hp, atk: a.atk, def: a.def, spd: a.spd, energy: a.energy, actions: a.actions.map(x => x.id), passives: a.passiveDefs.map(d => d.id) })) });

    // read-only effect inspection for the lab (D-070): exact base packets / owners / cohorts / pools; no events, no draws
    function inspect() { const out = {}; for (const a of actors) out[a.id] = ctx.effects.live(a).map(ctx.effects.inspect); return { t: S.now, actors: out }; }
    return { advance, decide, status, view, timeline, inspect, summary, record, events: () => events.slice(), fingerprint: () => fp.digest(), hooks, constants: { SUB, THRESHOLD, GAUGE_SCALE }, _ctx: ctx };
  }
  return { createBattle, ENGINE_VERSION, REPLAY_FORMAT, PHASE };
});
