/* SnapMon PvE engine — effect store: statuses, buffs/debuffs, marks, controls, protection effects (Phase 4B).
   One instance record per effect on its holder: { iid, kind, holder, owner, source, appliedAt, expiresAt, nextTickAt,
   potency (raw milli per tick / per pulse), stacks (Poison), pool + shares (Bleed), pulses (Shock), bp (magnitude),
   type, charges, data, ver, expVer }. Ticks and expiries are scheduled as their own queue items; each tick activation
   becomes its own root (D-003). Removal reasons: expiry, cleanse, dispel, consume, transfer, replacement, depleted,
   defeat, convert. All numbers come from the profile (`statuses`, `buffs`, `controls`, `protection`). */
(function (root, factory) {
  'use strict';
  const req = n => (typeof module === 'object' && module.exports) ? require('./' + n + '.js') : root.PVE[n];
  const m = factory(req('core'), req('damage'));
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.effects = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (core, dmg) {
  'use strict';
  // stack: strongest = one instance, stronger potency wins, duration max (Burn, Regen; D-010)
  //        stacks = Poison: per-stack owner, potency, insertion number n and expiry. ORDINARY stacks share one refreshed
  //                 expiry (`shared`; added stacks refresh it to max(current, now + 400)); stacks CARRIED by copy/transfer
  //                 keep their own remaining expiry (`exp`, D-048 cohorts) and never inherit the ordinary refresh.
  //                 Cap 20 across all cohorts; newest first wherever a subset is taken (D-049); zero added = no refresh.
  //        scheduled Burn/Shock (conversion): a finite per-tick packet list; merging is budget-aware (D-047)
  //        pool = Bleed (wound pool + owner shares, halves each tick)
  //        pulses = Shock (stronger pulse packet wins, duration max)
  //        owner = one instance per owner (and type), strongest live instance applies (named buffs, marks)
  //        single = one instance; reapplication refreshes (Decay, Corrosion, Silence, Freeze, Barrier, …)
  const KINDS = {
    burn: { cls: 'dot', harmful: true, stack: 'strongest', ticking: true },
    poison: { cls: 'dot', harmful: true, stack: 'stacks', ticking: true },
    bleed: { cls: 'dot', harmful: true, stack: 'pool', ticking: true },
    shock: { cls: 'dot', harmful: true, stack: 'pulses', ticking: true },
    regen: { cls: 'hot', harmful: false, stack: 'strongest', ticking: true },
    strength: { cls: 'buff', harmful: false, stack: 'owner' }, fortification: { cls: 'buff', harmful: false, stack: 'owner' },
    precision: { cls: 'buff', harmful: false, stack: 'owner' }, focus: { cls: 'buff', harmful: false, stack: 'owner' },
    evasion: { cls: 'buff', harmful: false, stack: 'owner' }, guard: { cls: 'buff', harmful: false, stack: 'owner' },
    haste: { cls: 'buff', harmful: false, stack: 'owner', rate: true }, reflect: { cls: 'buff', harmful: false, stack: 'owner' },
    resist: { cls: 'buff', harmful: false, stack: 'owner', typed: true }, empowerment: { cls: 'buff', harmful: false, stack: 'single' },
    predictive: { cls: 'buff', harmful: false, stack: 'single' }, gauge_lock: { cls: 'buff', harmful: false, stack: 'single' },
    interception: { cls: 'protection', harmful: false, stack: 'single' }, barrier: { cls: 'protection', harmful: false, stack: 'single' },
    vulnerability: { cls: 'debuff', harmful: true, stack: 'owner' }, exposure: { cls: 'debuff', harmful: true, stack: 'owner' },
    chill: { cls: 'debuff', harmful: true, stack: 'owner', rate: true }, decay: { cls: 'debuff', harmful: true, stack: 'single' },
    corrosion: { cls: 'debuff', harmful: true, stack: 'single' },
    hunt: { cls: 'mark', harmful: true, stack: 'owner' }, target: { cls: 'mark', harmful: true, stack: 'owner' },
    stun: { cls: 'control', harmful: true, stack: 'single', noExpiry: true }, freeze: { cls: 'control', harmful: true, stack: 'single' },
    silence: { cls: 'control', harmful: true, stack: 'single' }, taunt: { cls: 'control', harmful: true, stack: 'single' },
  };
  const DAMAGING = ['burn', 'poison', 'bleed', 'shock'];

  // default magnitude (bp; Empowerment: per mille of Attack) and duration (units) of an effect kind under a profile.
  // The engine and the Combat Lab's explanations both read these, so a profile override changes both (D-055/4E-1V).
  function defaults(P) {
    const ST = P.statuses, BF = P.buffs, CT = P.controls, PR = P.protection;
    const bp = kind => ({ strength: BF.strength_bp, fortification: BF.fortification_bp, precision: BF.precision_bp, focus: BF.focus_bp, evasion: BF.evasion_bp, guard: BF.guard_bp,
      haste: P.timeline.haste_rate_bp, chill: -P.timeline.chill_rate_bp, reflect: BF.reflect_bp, resist: BF.resistance_bp, vulnerability: BF.vulnerability_bp, exposure: BF.exposure_bp,
      decay: BF.decay_heal_mult_bp, corrosion: BF.corrosion_shield_mult_bp, empowerment: BF.empowerment_pm }[kind]);
    const duration = kind => ({ burn: ST.burn.ticks * ST.tick_interval, poison: ST.poison.ticks * ST.tick_interval, shock: ST.shock.ticks * ST.tick_interval, regen: ST.regen.ticks * ST.tick_interval,
      hunt: ST.mark_duration, target: ST.mark_duration, freeze: CT.freeze_duration, silence: CT.silence_duration, taunt: CT.taunt_duration, guard: PR.guard_duration,
      barrier: PR.barrier_duration, interception: PR.interception_duration, empowerment: BF.empowerment_duration, predictive: ST.short_duration }[kind] || ST.default_duration);
    return { bp, duration };
  }
  function install(ctx) {
    const { P, S } = ctx;
    const ST = P.statuses, BF = P.buffs, CT = P.controls, PR = P.protection;
    const IV = ST.tick_interval * ctx.SUB;
    let seq = 0, stackSeq = 0;
    const live = a => a.effects.filter(e => !e.removed);
    const find = (a, kind, pred) => live(a).filter(e => e.kind === kind && (!pred || pred(e)));
    const effExp = (e, st) => st.exp != null ? st.exp : e.shared; // a Poison stack's expiry (own or the ordinary shared one)
    const cohorts = e => { const m = new Map(); for (const st of e.stacks) { const x = effExp(e, st), c = m.get(x) || { expiresAt: x, stacks: 0, raw: 0, carried: st.exp != null }; c.stacks++; c.raw += st.potency; m.set(x, c); } return [...m.values()].sort((a, b) => a.expiresAt - b.expiresAt); };
    const snap = e => ({ iid: e.iid, kind: e.kind, owner: e.owner, potency: e.potency, stacks: e.stacks ? e.stacks.length : null, cohorts: e.stacks ? cohorts(e) : null, schedule: e.schedule ? e.schedule.slice(e.ticksDone) : null, pool: e.pool == null ? null : e.pool, pulses: e.pulses || null, bp: e.bp || null, type: e.type || null, charges: e.charges == null ? null : e.charges, expiresAt: e.expiresAt });
    const { bp: defaultBp, duration: defaultDuration } = defaults(P); // one source, also read by the lab's explanations

    // Poison: one expiry item per distinct cohort expiry (each prunes its stacks; the last removes the effect)
    function schedExpiry(e) {
      if (e.expiresAt == null) return; e.expVer++;
      const times = e.stacks && e.stacks.length ? [...new Set(e.stacks.map(st => effExp(e, st)))].sort((a, b) => a - b) : [e.expiresAt];
      for (const t of times) ctx.push({ t, phase: 1, order: e.n, kind: 'effect_expire', iid: e.iid, ver: e.expVer });
    }
    function poisonExpiry(e) { e.expiresAt = Math.max(...e.stacks.map(st => effExp(e, st))); schedExpiry(e); ensureTick(e); }
    function schedTick(e) { e.tickAt = e.nextTickAt; ctx.push({ t: e.nextTickAt, phase: 0, order: e.n, kind: 'effect_tick', iid: e.iid, ver: e.ver }); }
    // re-arm ticking when a refresh/extension prolongs an effect whose last scheduled tick already ran
    function ensureTick(e) { if (KINDS[e.kind].ticking && !e.removed && e.tickAt == null && e.nextTickAt != null && (e.kind === 'bleed' || e.nextTickAt <= e.expiresAt)) schedTick(e); }
    function create(holder, kind, f) {
      const n = ++seq, e = Object.assign({ iid: 'E' + n, n, kind, holder: holder.id, owner: f.owner || null, source: f.source || null, appliedAt: S.now, ver: 0, expVer: 0, removed: false }, f.fields);
      if (!KINDS[kind].noExpiry && e.expiresAt === undefined) e.expiresAt = S.now + Math.max(1, Math.round((f.duration != null ? f.duration : defaultDuration(kind)) * ctx.SUB));
      holder.effects.push(e); ctx.effIndex.set(e.iid, e);
      if (KINDS[kind].ticking) { e.nextTickAt = S.now + IV; schedTick(e); }
      schedExpiry(e);
      return e;
    }
    function changed(holder, kind) {
      if (KINDS[kind].rate) ctx.recomputeRate(holder);
      if (kind === 'freeze') ctx.syncFreeze(holder);
    }
    function remove(e, reason, extra) {
      if (e.removed) return;
      const holder = ctx.byId[e.holder];
      e.removed = true; e.ver++; e.expVer++;
      ctx.trackControlEnd && ctx.trackControlEnd(e);
      ctx.emit(reason === 'expiry' ? 'status_expire' : 'status_remove', Object.assign({ actor: e.owner, target: e.holder, status: e.kind, iid: e.iid, reason, snapshot: snap(e) }, extra || {}));
      changed(holder, e.kind);
    }

    /* ---------- potency snapshot (spec §5.2): source A incl. Strength, recipient Exposure for harmful statuses ---------- */
    function potencyMilli(owner, holder, coefPm, kind) {
      const bps = [10000 + strongest(owner, 'strength')];
      if (KINDS[kind] && KINDS[kind].harmful) bps.push(10000 + strongest(holder, 'exposure'));
      return dmg.rawMilli(coefPm, owner.atk, bps);
    }

    /* ---------- apply ---------- */
    // opts: { owner (actor id), source, coefPm | potency (milli), stacks, duration (units), bp, type, charges, data, units (bleed raw milli) }
    function apply(holder, kind, opts) {
      if (!KINDS[kind]) throw new Error('unknown effect kind ' + kind);
      if (!holder.alive) return { applied: false, reason: 'defeated' };
      const K = KINDS[kind], owner = opts.owner ? ctx.byId[opts.owner] : null, dur = opts.duration != null ? opts.duration : defaultDuration(kind);
      const until = S.now + Math.max(1, Math.round(dur * ctx.SUB));
      const base = { actor: opts.owner || null, target: holder.id, status: kind, source: opts.source || null };
      const pot = () => opts.potency != null ? opts.potency : potencyMilli(owner, holder, opts.coefPm, kind);
      if (kind === 'stun') {
        if (find(holder, 'stun').length) { ctx.emit('stun_ignored', { actor: holder.id, reason: 'already_pending' }); return { applied: false, reason: 'already_pending' }; }
        const e = create(holder, kind, { owner: opts.owner, source: opts.source, fields: { expiresAt: null } });
        ctx.trackControlStart && ctx.trackControlStart(e);
        ctx.emit('status_apply', Object.assign(base, { iid: e.iid })); ctx.emit('stun_applied', { actor: holder.id });
        return { applied: true, iid: e.iid };
      }
      if (K.stack === 'strongest' || K.stack === 'pulses') {
        // opts.schedule: finite per-tick raw amounts (conversion, D-040): Burn [raw, …], Shock [[pulse raw, …], …]
        // D-057: a finite schedule holds only packets that fit its duration, without trailing zero packets; an empty one is declined
        let sched = opts.schedule || null;
        if (sched) { sched = trimSchedule(sched.slice(0, until >= S.now + IV ? Math.floor((until - S.now - IV) / IV) + 1 : 0));
          if (!sched.length) { ctx.emit('status_ignored', Object.assign({}, base, { reason: 'empty' })); return { applied: false, reason: 'empty' }; } }
        const pulses = K.stack === 'pulses' ? Math.min(ST.shock.max_pulses, sched ? Math.max(1, ...sched.map(x => x.length)) : (opts.pulses || ST.shock.pulses)) : null;
        const cur = find(holder, kind)[0];
        if (!cur) {
          const p = sched ? Math.max(...[].concat(...sched)) : pot();
          const e = create(holder, kind, { owner: opts.owner, source: opts.source, duration: sched ? sched.length * ST.tick_interval : dur, fields: Object.assign({ potency: p, pulses, type: opts.type || (ST[kind] && ST[kind].type) || null, ticksDone: 0 }, sched ? { schedule: sched, scheduleOwner: opts.scheduleOwner || sched.map(() => opts.owner) } : {}) });
          ctx.emit('status_apply', Object.assign(base, { iid: e.iid, potency: p, pulses, expiresAt: e.expiresAt }, sched ? { schedule: sched } : {}));
          return { applied: true, iid: e.iid };
        }
        // D-047: a finite schedule meets an existing instance, or anything meets a scheduled instance → budget-aware merge
        if (sched || cur.schedule) {
          const p = sched ? null : pot(), n = until >= S.now + IV ? Math.floor((until - S.now - IV) / IV) + 1 : 0; // ticks a fresh ordinary instance would get
          const inc = sched || Array.from({ length: n }, () => K.stack === 'pulses' ? Array(pulses).fill(p) : p);
          return mergeSchedule(cur, inc, (opts.scheduleOwner || inc.map(() => opts.owner)).slice(0, inc.length), base);
        }
        const p = pot();
        const strength = x => (x.pulses || 1) * x.potency, incoming = (pulses || 1) * p;
        if (incoming > strength(cur)) { cur.potency = p; cur.pulses = pulses; cur.owner = opts.owner; } // stronger wins (owner too)
        const old = cur.expiresAt; if (until > cur.expiresAt) { cur.expiresAt = until; schedExpiry(cur); ensureTick(cur); }   // never shortens; next tick unchanged
        ctx.emit('status_refresh', Object.assign(base, { iid: cur.iid, potency: cur.potency, pulses: cur.pulses, owner: cur.owner, expiresAt: cur.expiresAt, previousExpiry: old }));
        return { applied: true, iid: cur.iid, refreshed: true };
      }
      if (K.stack === 'stacks') { // Poison (D-010, D-011, D-039)
        // opts.stackList [{ owner, potency }] = individual stacks (copy/transfer: per-stack potency and owner kept);
        // otherwise opts.stacks identical stacks of the snapshot potency
        // stackList entries may carry `dur` (units): their own remaining duration (copy/transfer cohort, D-048)
        const list = opts.stackList ? opts.stackList : (() => { const p = pot(); return Array.from({ length: Math.max(1, opts.stacks || 1) }, () => ({ owner: opts.owner, potency: p })); })();
        let cur = find(holder, 'poison')[0];
        const added = Math.max(0, Math.min(ST.poison.max_stacks - (cur ? cur.stacks.length : 0), list.length));
        const potency = list.every(x => x.potency === list[0].potency) ? list[0].potency : null;
        if (added === 0) { // capped: nothing added → no ordinary refresh, no stack event (D-011); an authored extend/refresh is a separate op
          ctx.emit('status_ignored', Object.assign(base, { iid: cur ? cur.iid : null, reason: 'capped', dropped: list.length, stacks: cur ? cur.stacks.length : 0 }));
          return { applied: false, reason: 'capped', iid: cur ? cur.iid : null, added: 0 };
        }
        const fresh = !cur, acc = list.slice(list.length - added); // cap: the NEWEST entries of the incoming batch are kept (D-049)
        if (!cur) cur = create(holder, kind, { owner: opts.owner, source: opts.source, duration: dur, fields: { stacks: [], shared: null, type: ST.poison.type } });
        const ordinary = acc.filter(x => x.dur == null);
        if (ordinary.length) { const u = S.now + Math.max(1, Math.round(dur * ctx.SUB)); cur.shared = cur.shared == null ? u : Math.max(cur.shared, u); } // ordinary refresh never shortens; carried cohorts untouched
        for (const x of acc) cur.stacks.push({ owner: x.owner, potency: x.potency, n: ++stackSeq, exp: x.dur != null ? S.now + Math.max(1, Math.round(x.dur * ctx.SUB)) : null });
        cur.owner = cur.stacks[0].owner; poisonExpiry(cur);
        ctx.emit(fresh ? 'status_apply' : 'status_stack', Object.assign(base, { iid: cur.iid, added, dropped: list.length - added, stacks: cur.stacks.length, potency, expiresAt: cur.expiresAt, cohorts: cohorts(cur) },
          potency == null ? { potencies: acc.map(x => x.potency) } : {}));
        return { applied: true, iid: cur.iid, added };
      }
      if (K.stack === 'pool') { // Bleed: raw milli → whole units (round half up, min 1), capped at max_pool × holder max HP
        let units = opts.units != null ? opts.units : Math.max(1, Math.round((opts.potency != null ? opts.potency : pot()) / 1000)); // opts.units: exact whole units (copy/transfer)
        let cur = find(holder, 'bleed')[0]; const cap = Math.floor(holder.maxHp * ST.bleed.max_pool_hp_bp / 10000);
        const before = cur ? cur.pool : 0; units = Math.max(0, Math.min(units, cap - before));
        if (!cur) { if (!units) return { applied: false, reason: 'capped' }; cur = create(holder, kind, { owner: opts.owner, source: opts.source, fields: { expiresAt: null, pool: 0, shares: [], type: ST.bleed.type } }); }
        if (units > 0) { const sh = cur.shares.find(s => s.owner === opts.owner); if (sh) sh.units += units; else cur.shares.push({ owner: opts.owner, units }); cur.pool += units; }
        ctx.emit(before === 0 ? 'status_apply' : 'status_stack', Object.assign(base, { iid: cur.iid, added: units, pool: cur.pool }));
        return { applied: units > 0, iid: cur.iid, added: units };
      }
      if (K.stack === 'owner') { // named buffs/marks: per owner (and type); same owner refreshes; strongest applies
        const bp = opts.bp != null ? opts.bp : (defaultBp(kind) || 0), type = K.typed ? opts.type : null;
        const cur = find(holder, kind, e => e.owner === opts.owner && (!K.typed || e.type === type))[0];
        if (cur) { cur.bp = Math.max(cur.bp, bp); const old = cur.expiresAt; cur.expiresAt = Math.max(cur.expiresAt, until); if (cur.expiresAt !== old) schedExpiry(cur);
          ctx.emit('status_refresh', Object.assign(base, { iid: cur.iid, bp: cur.bp, dtype: type, expiresAt: cur.expiresAt })); changed(holder, kind); return { applied: true, iid: cur.iid, refreshed: true }; }
        const e = create(holder, kind, { owner: opts.owner, source: opts.source, duration: dur, fields: { bp, type } });
        ctx.emit('status_apply', Object.assign(base, { iid: e.iid, bp, dtype: type, expiresAt: e.expiresAt })); changed(holder, kind);
        return { applied: true, iid: e.iid };
      }
      // single: one instance; refresh (never shorten) or replace (taunt, interception, empowerment: newest wins)
      const cur = find(holder, kind)[0];
      const fields = { bp: opts.bp != null ? opts.bp : defaultBp(kind), type: opts.type || null, data: opts.data || null,
        charges: kind === 'barrier' ? Math.min(PR.barrier_max_charges, opts.charges || 1) : kind === 'taunt' ? (opts.charges || CT.taunt_charges) : kind === 'interception' ? (opts.charges || 1) : null };
      if (cur && ['taunt', 'interception', 'empowerment', 'predictive'].includes(kind)) remove(cur, 'replacement');
      else if (cur) {
        const old = cur.expiresAt; if (until > cur.expiresAt) { cur.expiresAt = until; schedExpiry(cur); }
        let added = null; if (kind === 'barrier') { const before = cur.charges; cur.charges = Math.min(PR.barrier_max_charges, cur.charges + (opts.charges || 1)); added = cur.charges - before; }
        ctx.emit('status_refresh', Object.assign(base, { iid: cur.iid, expiresAt: cur.expiresAt, previousExpiry: old, charges: cur.charges, added }));
        if (kind === 'barrier' && added > 0) ctx.emit('barrier_gain', { actor: opts.owner || null, target: holder.id, added, charges: cur.charges });
        changed(holder, kind); return { applied: true, iid: cur.iid, refreshed: true };
      }
      const e = create(holder, kind, { owner: opts.owner, source: opts.source, duration: dur, fields });
      ctx.trackControlStart && KINDS[kind].cls === 'control' && ctx.trackControlStart(e);
      ctx.emit('status_apply', Object.assign(base, { iid: e.iid, bp: e.bp, dtype: e.type, charges: e.charges, expiresAt: e.expiresAt, data: e.data }));
      if (kind === 'barrier') ctx.emit('barrier_gain', { actor: opts.owner || null, target: holder.id, added: e.charges, charges: e.charges });
      changed(holder, kind);
      return { applied: true, iid: e.iid };
    }

    /* ---------- queries ---------- */
    function strongest(a, kind, type) { let m = 0; for (const e of live(a)) if (e.kind === kind && (type == null || e.type === type) && e.bp > m) m = e.bp; return m; }
    const has = (a, kind, pred) => find(a, kind, pred).length > 0;
    const marked = (a, opts) => live(a).some(e => (e.kind === 'hunt' || e.kind === 'target') && (!opts || ((!opts.owner || e.owner === opts.owner) && (!opts.kind || e.kind === opts.kind))));
    // free Poison stack slots (side-effect free; a reaction that would only add capped Poison is a no-op, D-011/D-039)
    const poisonRoom = a => { const c = find(a, 'poison')[0]; return ST.poison.max_stacks - (c ? c.stacks.length : 0); };
    const byIid = iid => { for (const a of ctx.actors) for (const e of a.effects) if (e.iid === iid) return e; return null; };

    /* ---------- remaining raw damage budget of a damaging status (spec §4.5) ---------- */
    const ticksUntil = (e, exp) => e.nextTickAt == null || exp == null || e.nextTickAt > exp ? 0 : Math.floor((exp - e.nextTickAt) / IV) + 1;
    function ticksLeft(e) { return ticksUntil(e, e.expiresAt); }
    // raw milli of the i-th tick (0-based since application): a finite schedule (conversion) wins while it lasts
    // a scheduled (finite) instance has NO packets beyond its schedule — no fallback to an ordinary potency (D-047)
    const rawAt = (e, i) => e.schedule ? (i < e.schedule.length ? e.schedule[i] : (e.kind === 'shock' ? [] : 0)) : (e.kind === 'shock' ? Array(e.pulses).fill(e.potency) : e.potency);
    const ownerAt = (e, i) => e.scheduleOwner && i < e.scheduleOwner.length ? e.scheduleOwner[i] : e.owner;
    const packetSum = x => [].concat(x).reduce((a, b) => a + b, 0);
    // D-057 functional-status principle: drop trailing zero packets (an intermediate zero packet stays: it is a real tick)
    function trimSchedule(list) { let n = list.length; while (n > 0 && packetSum(list[n - 1]) <= 0) n--; return list.slice(0, n); }
    // remaining packets of a finite schedule inside its lifetime
    const packetsLeft = e => e.schedule ? e.schedule.slice(e.ticksDone, e.ticksDone + ticksLeft(e)) : null;
    // can this effect still perform its gameplay function? Finite Burn/Shock: a future positive packet; Bleed: a pool;
    // Poison: a stack; charge-based protections: a charge. Conditional, control, buff and mark effects waiting for their
    // trigger are functional. A zero intermediate packet with later positive packets is NOT exhaustion.
    function functional(e) {
      if (e.removed) return false;
      if (e.schedule) return packetsLeft(e).some(x => packetSum(x) > 0);
      if (e.kind === 'bleed') return e.pool > 0;
      if (e.kind === 'poison') return e.stacks.length > 0;
      if (['barrier', 'taunt', 'interception'].includes(e.kind)) return e.charges == null || e.charges > 0;
      return true;
    }
    // generic extension: a finite schedule has no approved extra-packet rule, so a generic extension is declined (D-057)
    const extendable = e => !e.removed && e.expiresAt != null && !e.schedule && functional(e);
    // D-047 merge: position k = the existing instance's k-th upcoming tick (its cadence is kept). At a position held by
    // both, the stronger packet (sum of pulses) wins (ties keep the existing one) — the weaker one is lost, never added;
    // positions only one side has keep that side's packet. Result: a finite schedule; expiry = its last tick; no free tick.
    function mergeSchedule(cur, inc, incOwners, base) {
      const n0 = ticksLeft(cur), len = Math.max(n0, inc.length), merged = [], owners = []; let lost = 0;
      for (let k = 0; k < len; k++) {
        const a = k < n0 ? rawAt(cur, cur.ticksDone + k) : null, b = k < inc.length ? inc[k] : null;
        if (b == null || (a != null && packetSum(b) <= packetSum(a))) { merged.push(a); owners.push(ownerAt(cur, cur.ticksDone + k)); if (b != null) lost += packetSum(b); }
        else { merged.push(b); owners.push(incOwners[k]); if (a != null) lost += packetSum(a); }
      }
      const old = cur.expiresAt;
      const keep = trimSchedule(merged).length; merged.length = keep; owners.length = keep; // D-057: no trailing empty packets
      if (!keep) { remove(cur, 'exhausted'); return { applied: false, reason: 'empty', lost }; }
      cur.schedule = merged; cur.scheduleOwner = owners; cur.ticksDone = 0;
      cur.potency = Math.max(0, ...[].concat(...merged)); if (cur.kind === 'shock') cur.pulses = Math.max(1, ...merged.map(x => x.length));
      cur.owner = owners[0] || cur.owner;
      cur.expiresAt = cur.nextTickAt + (keep - 1) * IV; schedExpiry(cur); ensureTick(cur);
      ctx.emit('status_refresh', Object.assign(base, { iid: cur.iid, merge: 'finite', schedule: merged, lost, potency: cur.potency, owner: cur.owner, expiresAt: cur.expiresAt, previousExpiry: old }));
      return { applied: true, iid: cur.iid, refreshed: true, lost };
    }
    function budget(e) {
      if (e.kind === 'burn' || e.kind === 'shock') { let t = 0; for (let i = 0, n = ticksLeft(e); i < n; i++) t += [].concat(rawAt(e, e.ticksDone + i)).reduce((x, y) => x + y, 0); return t; }
      if (e.kind === 'poison') return e.stacks.reduce((s, x) => s + x.potency * ticksUntil(e, effExp(e, x)), 0); // per cohort
      if (e.kind === 'bleed') { let p = e.pool, t = 0; while (p > 0) { t += p; p = Math.floor(p / 2); } return t * 1000; }
      return 0;
    }

    /* ---------- ticks and expiry (called by the scheduler inside their own roots) ---------- */
    function tick(e) {
      const holder = ctx.byId[e.holder];
      if (e.removed || !holder.alive) return;
      ctx.emit('status_tick', { actor: e.owner, target: e.holder, status: e.kind, iid: e.iid });
      const info = { source: 'status', status: e.kind, iid: e.iid };
      if (e.kind === 'burn') { const i = e.ticksDone++; ctx.ops.statusDamage(ownerAt(e, i), holder, rawAt(e, i), e.type, info); } // a zero-raw scheduled tick deals nothing
      else if (e.kind === 'shock') { const i = e.ticksDone++, r = rawAt(e, i), o = ownerAt(e, i); for (let k = 0; k < r.length && holder.alive; k++) ctx.ops.statusDamage(o, holder, r[k], e.type, Object.assign({ pulse: k }, info, { source: 'pulse' })); }
      else if (e.kind === 'poison') { // one packet per source per activation over the stacks still active (D-009, D-048)
        const by = []; for (const s of e.stacks) { if (effExp(e, s) < S.now) continue; const g = by.find(x => x.owner === s.owner); if (g) g.raw += s.potency; else by.push({ owner: s.owner, raw: s.potency }); }
        for (const g of by) if (holder.alive) ctx.ops.statusDamage(g.owner, holder, g.raw, e.type, info);
      } else if (e.kind === 'bleed') {
        for (const s of e.shares) if (s.units > 0 && holder.alive) ctx.ops.statusDamage(s.owner, holder, s.units * 1000, e.type, info);
        if (!e.removed) { // halve (floor) and re-split the shares by largest remainder (D-009)
          const np = Math.floor(e.pool / 2), alloc = dmg.largestRemainder(np, e.shares.map(s => s.units));
          e.shares.forEach((s, i) => { s.units = alloc[i]; }); e.shares = e.shares.filter(s => s.units > 0); e.pool = np;
          if (np === 0) remove(e, 'depleted');
        }
      } else if (e.kind === 'regen') ctx.ops.heal(e.owner, holder, e.potency, info);
      if (!e.removed && holder.alive) {
        e.nextTickAt += IV;
        // D-057: a finite schedule whose positive packets are all resolved ends now (its natural expiry at this same
        // timestamp, when it coincides, keeps the reason 'expiry'); it never lingers as an empty damaging effect
        if (e.schedule && !functional(e) && e.expiresAt > S.now) { remove(e, 'exhausted'); return; }
        if (e.kind === 'bleed' || e.nextTickAt <= e.expiresAt) schedTick(e);
      }
    }
    // Poison: prune the cohorts whose expiry has come (their last tick at this time already resolved); the effect ends
    // with its last cohort. Other kinds expire whole.
    function expire(e) {
      if (e.removed) return;
      if (e.kind === 'poison') {
        const gone = e.stacks.filter(st => effExp(e, st) <= S.now);
        if (gone.length < e.stacks.length) {
          if (gone.length) { e.stacks = e.stacks.filter(st => effExp(e, st) > S.now); e.owner = e.stacks[0].owner;
            if (!e.stacks.some(st => st.exp == null)) e.shared = null;
            ctx.emit('status_stack_expire', { actor: e.owner, target: e.holder, status: 'poison', iid: e.iid, expired: gone.length, stacks: e.stacks.length, cohorts: cohorts(e) }); }
          return;
        }
      }
      remove(e, 'expiry');
    }

    /* ---------- operations (spec §4.3, §4.5) ---------- */
    const harmful = e => KINDS[e.kind].harmful, beneficial = e => !KINDS[e.kind].harmful;
    function cleanse(holder, n, selector) { // oldest harmful first unless selected; Poison removes the full pool
      const out = []; for (const e of live(holder).filter(e => harmful(e) && KINDS[e.kind].cls !== 'mark' && (!selector || selector(e))).sort((a, b) => a.n - b.n).slice(0, n || 1)) { remove(e, 'cleanse'); out.push(snap(e)); }
      return out;
    }
    function dispel(holder, n, selector) {
      const out = []; for (const e of live(holder).filter(e => beneficial(e) && (!selector || selector(e))).sort((a, b) => a.n - b.n).slice(0, n || 1)) { remove(e, 'dispel'); out.push(snap(e)); }
      return out;
    }
    function consume(e, reason) { const s = Object.assign(snap(e), { budget: budget(e) }); remove(e, reason || 'consume'); return s; }
    function extend(e, units) {
      if (e.removed || e.expiresAt == null) return false;
      if (!extendable(e)) { ctx.emit('status_ignored', { actor: null, target: e.holder, status: e.kind, iid: e.iid, reason: e.schedule ? 'finite_schedule' : 'exhausted' }); return false; } // D-057
      const by = Math.round(units * ctx.SUB);
      if (e.kind === 'poison') { if (e.shared != null) e.shared += by; for (const st of e.stacks) if (st.exp != null) st.exp += by; poisonExpiry(e); } // every cohort moves by the same amount (D-048)
      else { e.expiresAt += by; schedExpiry(e); ensureTick(e); } // ordinary ticking effects gain ticks at their ordinary potency
      ctx.emit('status_extend', { actor: null, target: e.holder, status: e.kind, iid: e.iid, by: Math.round(units * ctx.SUB), expiresAt: e.expiresAt });
      return true;
    }
    // carried copy/transfer payload (D-039): per-stack potencies (floor, min 1 milli), Bleed whole units (floor, min 1),
    // a finite schedule scaled entry by entry (floor; never raised), remaining duration × durationBp (floor, min 1 unit)
    function carried(e, pBp, dBp, owner, stacksBp) {
      const remaining = e.expiresAt == null ? null : Math.max(ctx.SUB, Math.floor((e.expiresAt - S.now) * dBp / 10000));
      const scale = v => Math.max(1, Math.floor(v * pBp / 10000));
      const o = { duration: remaining == null ? null : remaining / ctx.SUB };
      if (e.kind === 'poison') { // NEWEST stacks first when only a share is selected (D-049); each keeps ITS remaining duration (D-048)
        const n = Math.max(1, Math.floor(e.stacks.length * (stacksBp || 10000) / 10000));
        const left = st => Math.max(ctx.SUB, Math.floor((effExp(e, st) - S.now) * dBp / 10000)) / ctx.SUB;
        // D-057: a carried stack that could not reach one tick on the recipient (remaining time < one interval) is not carried
        const list = e.stacks.slice(e.stacks.length - n).map(st => ({ owner: owner || st.owner, potency: scale(st.potency), dur: left(st) })).filter(x => x.dur * ctx.SUB >= IV);
        return list.length ? [Object.assign(o, { stackList: list })] : [];
      }
      if (e.kind === 'bleed') return (owner ? [{ owner, units: e.pool }] : e.shares.map(s => ({ owner: s.owner, units: s.units }))).map(x => Object.assign({}, o, { owner: x.owner, units: Math.max(1, Math.floor(x.units * pBp / 10000)) }));
      if (e.kind === 'burn' || e.kind === 'regen' || e.kind === 'shock') {
        // D-057: a finite schedule carries ONLY its remaining packets — never a fallback to the ordinary potency; an
        // exhausted one carries nothing
        if (e.schedule && !functional(e)) return [];
        if (!e.schedule && (o.duration == null || o.duration * ctx.SUB < IV)) return []; // no tick would fit: nothing to carry
        const sched = e.schedule ? packetsLeft(e).map(r => Array.isArray(r) ? r.map(x => Math.floor(x * pBp / 10000)) : Math.floor(r * pBp / 10000)) : null;
        const sOwner = sched ? sched.map((_, k) => owner || ownerAt(e, e.ticksDone + k)) : null; // copy → copier; transfer → each packet's owner
        return [Object.assign(o, sched ? { schedule: sched, scheduleOwner: sOwner } : { potency: scale(e.potency), pulses: e.pulses }, { type: e.type })];
      }
      return [Object.assign(o, { bp: e.bp, type: e.type, charges: e.charges, data: e.data })];
    }
    // an exhausted effect is never copied, transferred, extended, detonated or converted (D-057): it is removed instead
    function declineExhausted(e, to) {
      ctx.emit('status_ignored', { actor: null, target: to ? to.id : e.holder, status: e.kind, iid: e.iid, reason: 'exhausted' });
      remove(e, 'exhausted'); return { applied: false, reason: 'exhausted' };
    }
    // copy: the original stays; the copier owns every copied stack/share; potency × potencyBp; remaining duration × durationBp
    function copy(e, to, copierId, opts) {
      if (!functional(e)) return declineExhausted(e, to);
      const [o] = carried(e, (opts && opts.potencyBp) || 10000, (opts && opts.durationBp) || 10000, copierId, opts && opts.stacksBp);
      if (!o) { ctx.emit('status_ignored', { actor: copierId, target: to.id, status: e.kind, iid: e.iid, reason: 'no_packets' }); return { applied: false, reason: 'no_packets' }; }
      return apply(to, e.kind, Object.assign(o, { owner: copierId, source: 'copy:' + e.iid }));
    }
    // transfer: removes the original and applies it to the recipient with the SAME owner, potency and remaining duration × ratio
    // (default 75 %); the recipient's first tick is one interval after the transfer (no free bonus tick)
    function transfer(e, to, opts) {
      if (e.removed || !to.alive) return { applied: false };
      if (!functional(e)) return declineExhausted(e, to);
      // ratioBp (default 75 %, spec §4.5) scales potency and duration; potencyBp/durationBp override each (Fluid Motion: 10000)
      const r = (opts && opts.ratioBp) || ST.transfer_ratio_bp, pBp = (opts && opts.potencyBp) || r, dBp = (opts && opts.durationBp) || r, from = ctx.byId[e.holder];
      const parts = carried(e, pBp, dBp, null, null);
      if (!parts.length) { ctx.emit('status_ignored', { actor: e.owner, target: to.id, status: e.kind, iid: e.iid, reason: 'no_packets' }); return { applied: false, reason: 'no_packets' }; } // original kept
      const sn = snap(e); remove(e, 'transfer', { to: to.id });
      let res = null; for (const o of parts) res = apply(to, e.kind, Object.assign({ owner: e.owner, source: 'transfer:' + e.iid }, o)); // stack/share owners kept
      ctx.emit('status_transfer', { actor: e.owner, target: to.id, from: from.id, status: e.kind, iid: e.iid, ratio_bp: r, potency_bp: pBp, duration_bp: dBp, snapshot: sn });
      return res || { applied: false };
    }
    // convert a damaging status into a finite new one: budget × ratio spread over `ticks` (spec §4.5; Burn/Shock targets in 4B)
    function convert(e, toKind, opts) {
      if (!DAMAGING.includes(e.kind)) throw new Error('convert: not a damaging status');
      if (!['burn', 'shock'].includes(toKind)) throw new Error('convert into ' + toKind + ' is not defined yet (normalisation rule open; ENGINE.md §12)');
      // finite raw budget (D-040): total = floor(remaining raw × ratio); split over ticks (Shock: ticks × pulses packets) by
      // largest remainder with equal weights (residual milli to the EARLIEST packets); no minimum potency, so the scheduled
      // raw sum equals the budget exactly. Final mitigated rounding (min 1 per positive packet) is a separate, later step.
      if (!functional(e)) return declineExhausted(e, null);
      const holder = ctx.byId[e.holder], s = consume(e, 'convert'), owner = (opts && opts.owner) || s.owner;
      const total = Math.floor(s.budget * ((opts && opts.ratioBp) || ST.convert_ratio_bp) / 10000), ticks = (opts && opts.ticks) || ST.convert_ticks;
      const per = toKind === 'shock' ? ST.shock.pulses : 1, alloc = dmg.largestRemainder(total, Array(ticks * per).fill(1));
      const schedule = toKind === 'shock' ? Array.from({ length: ticks }, (_, i) => alloc.slice(i * per, (i + 1) * per)) : alloc;
      ctx.emit('status_convert', { actor: owner, target: holder.id, status: s.kind, into: toKind, iid: s.iid, budget: s.budget, total, schedule });
      if (total <= 0) return { applied: false, reason: 'empty' };
      return apply(holder, toKind, { owner, source: 'convert:' + e.iid, schedule, duration: ticks * ST.tick_interval });
    }
    function clearOnDefeat(holder) {
      const list = live(holder).map(snap);
      for (const e of live(holder)) { e.removed = true; e.ver++; e.expVer++; ctx.trackControlEnd && ctx.trackControlEnd(e); }
      if (list.length) ctx.emit('effects_cleared', { actor: holder.id, reason: 'defeat', effects: list });
      for (const k of ['haste', 'chill']) if (list.some(x => x.kind === k)) ctx.recomputeRate(holder);
    }
    return { KINDS, DAMAGING, functional, extendable, packetsLeft, declineExhausted, poisonRoom, cohorts, effExp, apply, remove, find, has, marked, strongest, byIid, tick, expire, budget, ticksLeft, cleanse, dispel, consume, extend, copy, transfer, convert, clearOnDefeat, live, snap, potencyMilli };
  }
  return { install, KINDS, defaults };
});
