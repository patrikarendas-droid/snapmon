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
  //        Burn / Shock / Regen = TWO components on one instance (D-060): an ORDINARY component (potency, pulses, ordOwner,
  //                 nominal ordExp; strongest wins, duration max) and FINITE contributions `fin` (per upcoming tick, a list
  //                 of { owner, raw } — conversion, carried finite packets, final-tick extension). Finite contributions add
  //                 to one another and to the ordinary component per tick (never strongest-wins, never promoted to the
  //                 ordinary potency). One tick = ONE packet (Shock: one pulse list, summed pulse by pulse), attributed to
  //                 the owner contributing most raw to it. The effect ends after its last functional tick (D-061).
  //        pool = Bleed (wound pool + owner shares, halves after every statuses.bleed.halve_every-th activation)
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
  /* Copy / transfer / Relay eligibility per kind (4C-A4, R4, D-082). Explicit, operation-specific, never inferred.
     APPROVED (R4): Burn / Poison / Bleed copy + transfer, no Relay; Shock copy + transfer + Relay (enemy links); Regeneration
     copy + Relay (ally links), no transfer; Strength / Fortification / Guard / Haste / Evasion / Precision / Focus copy +
     Relay (ally links), no transfer; Vulnerability / Exposure / Decay / Corrosion copy + transfer, no Relay; Freeze / Stun /
     Taunt / Barrier / Interception / Hunt / Target (and links) none. PROVISIONAL classification of unlisted kinds (flagged
     for the 4C-A checkpoint; conservative where charges / relationships are involved): Chill copy + transfer (a harmful
     timed numeric debuff, "harmful timed effect" in Overgrowth / Undertow), no Relay; Silence none (control, like Stun /
     Freeze); Resistance, Reflection, Gauge lock none (owner-specific / protective; conservative); Empowerment, Predictive
     Routing none (single-use charges). Cleanse / dispel / consume / extend keep their own existing rules (unchanged). */
  const ELIGIBILITY = {
    burn: { copy: true, transfer: true, relay: false }, poison: { copy: true, transfer: true, relay: false }, bleed: { copy: true, transfer: true, relay: false },
    shock: { copy: true, transfer: true, relay: 'enemy' }, regen: { copy: true, transfer: false, relay: 'ally' },
    strength: { copy: true, transfer: false, relay: 'ally' }, fortification: { copy: true, transfer: false, relay: 'ally' }, guard: { copy: true, transfer: false, relay: 'ally' },
    haste: { copy: true, transfer: false, relay: 'ally' }, evasion: { copy: true, transfer: false, relay: 'ally' }, precision: { copy: true, transfer: false, relay: 'ally' }, focus: { copy: true, transfer: false, relay: 'ally' },
    vulnerability: { copy: true, transfer: true, relay: false }, exposure: { copy: true, transfer: true, relay: false }, decay: { copy: true, transfer: true, relay: false }, corrosion: { copy: true, transfer: true, relay: false },
    freeze: { copy: false, transfer: false, relay: false }, stun: { copy: false, transfer: false, relay: false }, taunt: { copy: false, transfer: false, relay: false },
    barrier: { copy: false, transfer: false, relay: false }, interception: { copy: false, transfer: false, relay: false }, hunt: { copy: false, transfer: false, relay: false }, target: { copy: false, transfer: false, relay: false },
    chill: { copy: true, transfer: true, relay: false, provisional: true }, silence: { copy: false, transfer: false, relay: false, provisional: true },
    resist: { copy: false, transfer: false, relay: false, provisional: true }, reflect: { copy: false, transfer: false, relay: false, provisional: true }, gauge_lock: { copy: false, transfer: false, relay: false, provisional: true },
    empowerment: { copy: false, transfer: false, relay: false, provisional: true }, predictive: { copy: false, transfer: false, relay: false, provisional: true },
  };
  const eligible = (kind, op) => !!(ELIGIBILITY[kind] && ELIGIBILITY[kind][op]);
  // copy / transfer scale a numeric effect's MAGNITUDE as well as its duration (R4): additive bp values scale directly
  // (sign kept), multiplier bp values (Decay heal ×0.70, Corrosion consumption ×1.25) scale their distance from ×1.00
  const MULT_KINDS = ['decay', 'corrosion'];
  function scaleMagnitude(kind, bp, pBp) {
    if (bp == null || pBp === 10000) return bp;
    const d = MULT_KINDS.includes(kind) ? bp - 10000 : bp, m = Math.sign(d) * Math.max(Math.abs(d) ? 1 : 0, Math.floor(Math.abs(d) * pBp / 10000));
    return MULT_KINDS.includes(kind) ? 10000 + m : m;
  }
  const CONTROL_KINDS = ['stun', 'freeze', 'silence', 'taunt', 'chill'];
  // cleanse / dispel categories (4C-A4): ability text names a category, e.g. Snack Break (Decay), Emergency Repair
  // (Corrosion), Spring Back (movement / control), Handy Solution (beneficial timed effect)
  const CATEGORY = { decay: e => e.kind === 'decay', corrosion: e => e.kind === 'corrosion', control: e => CONTROL_KINDS.includes(e.kind),
    damaging: e => DAMAGING.includes(e.kind), timed: e => e.expiresAt != null };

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
    const effExp = (e, st) => st.exp != null ? st.exp : e.shared; // a Poison stack's NOMINAL expiry (own or the ordinary shared one)
    // D-061: the last tick time at or before x on the effect's tick grid (a ticking effect's cadence never moves)
    const gridAt = (e, x) => e.nextTickAt + Math.floor((x - e.nextTickAt) / IV) * IV;
    const effEnd = (e, st) => gridAt(e, effExp(e, st)); // a Poison stack's FUNCTIONAL end: its last eligible tick
    /* Poison cohort INDEX (4C-A4): the per-stack list stays the lossless record (owner, potency, insertion number, own
       expiry); the index keeps per-cohort totals so an application costs O(added + cohorts), not O(stacks):
       ord = the ordinary stacks (one shared, refreshed expiry), car = carried cohorts by functional end time. */
    function pIndexAdd(e, st) {
      if (st.exp == null) { const o = e.pIdx.ord; o.count++; o.raw += st.potency; if (o.minN == null || st.n < o.minN) o.minN = st.n; return; }
      const T = effEnd(e, st), c = e.pIdx.car.get(T) || { stacks: 0, raw: 0, minN: null }; c.stacks++; c.raw += st.potency; if (c.minN == null || st.n < c.minN) c.minN = st.n; e.pIdx.car.set(T, c);
    }
    function pIndexRebuild(e) { e.pIdx = { ord: { count: 0, raw: 0, minN: null }, car: new Map() }; for (const st of e.stacks) pIndexAdd(e, st); }
    // cohorts by functional end time, oldest first; "carried" = whether the cohort's earliest stack was carried (as before)
    const cohorts = e => {
      if (!e.pIdx) pIndexRebuild(e);
      const m = new Map(); for (const [T, c] of e.pIdx.car) m.set(T, { expiresAt: T, stacks: c.stacks, raw: c.raw, minN: c.minN, carried: true });
      const o = e.pIdx.ord; if (o.count) { const T = gridAt(e, e.shared), c = m.get(T); if (c) { c.carried = c.minN < o.minN; c.stacks += o.count; c.raw += o.raw; } else m.set(T, { expiresAt: T, stacks: o.count, raw: o.raw, minN: o.minN, carried: false }); }
      return [...m.values()].sort((a, b) => a.expiresAt - b.expiresAt).map(c => ({ expiresAt: c.expiresAt, stacks: c.stacks, raw: c.raw, carried: c.carried }));
    };
    const snap = e => Object.assign({ iid: e.iid, kind: e.kind, owner: e.owner, potency: timed(e) ? (ordTicks(e) ? e.potency : null) : e.potency, stacks: e.stacks ? e.stacks.length : null, cohorts: e.stacks ? cohorts(e) : null,
      schedule: timed(e) && hasFin(e) ? packets(e) : null, packets: timed(e) ? packets(e) : null, ordinary: timed(e) && ordTicks(e) ? { potency: e.potency, pulses: e.pulses, owner: e.ordOwner, ticks: ordTicks(e) } : null,
      finite: timed(e) && hasFin(e) ? finRaw(e) : null, pool: e.pool == null ? null : e.pool }, e.kind === 'bleed' ? { phase: e.phase } : {}, { pulses: e.pulses || null, bp: e.bp || null, type: e.type || null, charges: e.charges == null ? null : e.charges, expiresAt: e.expiresAt });
    // Bleed (Option C, 2026-12-10): the pool is dealt at every activation and halves after every H-th one (H =
    // statuses.bleed.halve_every; P0 2 = once per cycle at half-cycle ticks). `phase` = activations already dealt at the
    // CURRENT pool level (0 … H−1); it is deterministic state, carried by copy / transfer onto an empty recipient.
    const H = ST.bleed.halve_every || 1;
    const bleedLeft = e => H - (e.phase || 0); // activations still to come at the current pool
    const { bp: defaultBp, duration: defaultDuration } = defaults(P); // one source, also read by the lab's explanations

    function schedExpiry(e) {
      if (e.expiresAt == null) return;
      if (e.kind === 'poison') { if (e.pIdx) poisonSched(e); return; } // Poison: per cohort, below
      e.expVer++; ctx.push({ t: e.expiresAt, phase: 1, order: e.n, kind: 'effect_expire', iid: e.iid, ver: e.expVer });
    }
    /* Poison: one expiry item per distinct cohort end time (each prunes its stacks; the last removes the effect). The set of
       VALID items is exactly the cohort end times at the last (re)scheduling, as before; an item whose time is still in the
       set is KEPT (not re-pushed), so a long series of applications no longer accumulates stale heap items. */
    function poisonSched(e) {
      const times = new Set(cohorts(e).map(c => c.expiresAt));
      if (!e.pushed) e.pushed = new Map();
      for (const T of [...e.pushed.keys()]) if (!times.has(T)) e.pushed.delete(T);
      for (const T of [...times].sort((a, b) => a - b)) if (!e.pushed.has(T)) { const it = { t: T, phase: 1, order: e.n, kind: 'effect_expire', iid: e.iid, ver: e.expVer, cohort: true }; ctx.push(it); e.pushed.set(T, it); }
    }
    function poisonExpiry(e) { const cs = cohorts(e); e.expiresAt = cs.length ? cs[cs.length - 1].expiresAt : e.expiresAt; poisonSched(e); ensureTick(e); }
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
    // + 4C-A3 modifiers on a FRESH application (never on a copied / transferred snapshot, R12): the source's
    // status_potency_out (Force of Nature: damaging statuses from its chosen actives) and the recipient's status_potency_in
    // (primary-identity weaknesses on Shock / Bleed application, R12)
    function potencyMilli(owner, holder, coefPm, kind, via) {
      const bps = [10000 + strongest(owner, 'strength')];
      if (KINDS[kind] && KINDS[kind].harmful) bps.push(10000 + strongest(holder, 'exposure'));
      const c = { target: holder, via }, out = ctx.ops ? ctx.ops.mods(owner, 'status_potency_out', c).filter(m => !m.kinds || m.kinds.includes(kind)).reduce((x, m) => x + m.bp, 0) : 0;
      if (out) bps.push(10000 + out);
      if (ctx.ops) for (const m of ctx.ops.mods(holder, 'status_potency_in', { source: owner.id })) if (!m.kinds || m.kinds.includes(kind)) bps.push(m.bp);
      return dmg.rawMilli(coefPm, owner.atk, bps);
    }

    /* ---------- apply ---------- */
    // opts: { owner (actor id), source, coefPm | potency (milli), stacks, duration (units), bp, type, charges, data, units (bleed raw milli) }
    function apply(holder, kind, opts) {
      if (!KINDS[kind]) throw new Error('unknown effect kind ' + kind);
      if (!holder.alive) return { applied: false, reason: 'defeated' };
      const K = KINDS[kind], owner = opts.owner ? ctx.byId[opts.owner] : null, carried = /^(copy|transfer|convert|relay):/.test(opts.source || '');
      // duration: authored or default, plus the source's duration modifiers for this kind on a fresh application (Perennial,
      // Banked Heat via main actions, High Resolution marks); a carried copy / transfer keeps its remaining duration as is
      const extra = owner && !carried && ctx.ops ? ctx.ops.mods(owner, 'duration', { target: holder, via: opts.via }).filter(m => !m.kinds || m.kinds.includes(kind)).reduce((x, m) => x + m.units, 0) : 0;
      const dur = (opts.duration != null ? opts.duration : defaultDuration(kind)) + extra;
      const until = S.now + Math.max(1, Math.round(dur * ctx.SUB));
      const base = { actor: opts.owner || null, target: holder.id, status: kind, source: opts.source || null };
      const pot = () => opts.potency != null ? opts.potency : potencyMilli(owner, holder, opts.coefPm, kind, opts.via);
      if (kind === 'stun') {
        if (find(holder, 'stun').length) { ctx.emit('stun_ignored', { actor: holder.id, reason: 'already_pending' }); return { applied: false, reason: 'already_pending' }; }
        const e = create(holder, kind, { owner: opts.owner, source: opts.source, fields: { expiresAt: null } });
        ctx.trackControlStart && ctx.trackControlStart(e);
        ctx.emit('status_apply', Object.assign(base, { iid: e.iid })); ctx.emit('stun_applied', { actor: holder.id });
        return { applied: true, iid: e.iid, changed: true };
      }
      if (K.stack === 'strongest' || K.stack === 'pulses') {
        // ORDINARY part: potency / coefPm (strongest wins, duration max). FINITE part: opts.schedule (per-tick raw: Burn
        // [raw, …], Shock [[pulse raw, …], …]; owners opts.scheduleOwner) or opts.finite (per-tick [{ owner, raw }],
        // carried copy/transfer). Finite packets ADD to whatever the instance already holds at that tick (D-060); they are
        // aligned with the existing cadence, or start one interval from now on a fresh instance (no immediate tick).
        const cur = find(holder, kind)[0], cad = cur ? cur.nextTickAt : S.now + IV;
        const fit = x => x >= cad ? Math.floor((x - cad) / IV) + 1 : 0; // ticks on this cadence up to time x
        let fin = opts.finite ? opts.finite.map(pk => mergeFin([], pk.filter(c => packetSum(c.raw) > 0)))
          : opts.schedule ? opts.schedule.map((r, k) => packetSum(r) > 0 ? [{ owner: (opts.scheduleOwner && opts.scheduleOwner[k]) || opts.owner, raw: Array.isArray(r) ? r.slice() : r }] : []) : null;
        const ordinary = !fin || opts.potency != null || opts.coefPm != null;
        if (fin) { // only packets that fit the finite lifetime; trailing empty packets dropped (D-057)
          const fdur = opts.finDuration != null ? opts.finDuration : dur;
          fin = fin.slice(0, fit(S.now + Math.max(1, Math.round(fdur * ctx.SUB))));
          let n = fin.length; while (n > 0 && !fin[n - 1].length) n--; fin.length = n;
          if (!n) fin = null;
        }
        if (!fin && !ordinary) { ctx.emit('status_ignored', Object.assign({}, base, { reason: 'empty' })); return { applied: false, reason: 'empty' }; }
        const want = ordinary && K.stack === 'pulses' ? (opts.pulses || ST.shock.pulses) : null;
        const p = ordinary ? pot() : null, pulses = want != null ? Math.min(ST.shock.max_pulses, want) : null;
        const clip = want != null && want > pulses ? { clipped_pulses: want - pulses, max_pulses: ST.shock.max_pulses } : {}; // explicit (4C-A4): the profile's pulse limit is reported, never silent
        const nO = ordinary ? fit(until) : 0;
        if (!cur) {
          const n = Math.max(nO, fin ? fin.length : 0);
          if (!n) { ctx.emit('status_ignored', Object.assign({}, base, { reason: 'no_ticks' })); return { applied: false, reason: 'no_ticks' }; } // D-061: no phantom status
          const e = create(holder, kind, { owner: opts.owner, source: opts.source, fields: { potency: nO ? p : 0, pulses: nO ? pulses : null, ordOwner: nO ? opts.owner : null, ordExp: nO ? until : null,
            fin: fin || [], type: opts.type || (ST[kind] && ST[kind].type) || null, expiresAt: cad + (n - 1) * IV } });
          syncOwner(e);
          const delta = deltaOf(e, nO ? { potency: p, pulses, until } : null, fin);
          ctx.emit('status_apply', Object.assign(base, { iid: e.iid, potency: nO ? p : null, pulses: e.pulses, expiresAt: e.expiresAt }, fin ? { schedule: packets(e), finite: finRaw(e) } : {}, clip, { delta }));
          return { applied: true, iid: e.iid, changed: true, delta };
        }
        pruneOrd(cur);
        if (!fin && !(cur.ordExp != null || nO)) { ctx.emit('status_ignored', Object.assign({}, base, { iid: cur.iid, reason: 'no_ticks' })); return { applied: false, reason: 'no_ticks' }; }
        const old = cur.expiresAt, was = [cur.potency, cur.pulses, cur.ordOwner, cur.ordExp]; let added = 0;
        if (ordinary && (cur.ordExp != null || nO)) {
          const strength = x => (x.pulses || 1) * x.potency, incoming = (pulses || 1) * p;
          if (cur.ordExp == null) { cur.potency = p; cur.pulses = pulses; cur.ordOwner = opts.owner; cur.ordExp = until; }
          else { if (incoming > strength(cur)) { cur.potency = p; cur.pulses = pulses; cur.ordOwner = opts.owner; } // stronger wins (owner too) — ORDINARY component only
            if (until > cur.ordExp) cur.ordExp = until; } // never shortens; next tick unchanged
        }
        // finite contributions are stored NORMALIZED: one entry per owner per tick position (Shock: pulse by pulse). Lossless —
        // a tick aggregates per owner anyway (D-065) — and repeated copies can no longer multiply the stored list (4C-A4)
        if (fin) fin.forEach((pk, k) => { while (cur.fin.length <= k) cur.fin.push([]); mergeFin(cur.fin[k], pk); added += pk.reduce((t, c) => t + packetSum(c.raw), 0); });
        refreshEnd(cur);
        const changed = added > 0 || cur.expiresAt !== old || JSON.stringify(was) !== JSON.stringify([cur.potency, cur.pulses, cur.ordOwner, cur.ordExp]); // a real change (4C-A4)
        const ordCh = JSON.stringify(was) !== JSON.stringify([cur.potency, cur.pulses, cur.ordOwner, cur.ordExp]), delta = changed ? deltaOf(cur, ordCh && ordinary ? { potency: p, pulses, until } : null, added > 0 ? fin : null) : null;
        ctx.emit('status_refresh', Object.assign(base, { iid: cur.iid, potency: ordTicks(cur) ? cur.potency : null, pulses: cur.pulses, owner: cur.owner, expiresAt: cur.expiresAt, previousExpiry: old },
          fin ? { merge: 'additive', added, schedule: packets(cur), finite: finRaw(cur) } : {}, clip, changed ? { delta } : { changed: false }));
        return { applied: true, iid: cur.iid, refreshed: true, added, changed, delta };
      }
      if (K.stack === 'stacks') { // Poison (D-010, D-011, D-039)
        // opts.stackList [{ owner, potency }] = individual stacks (copy/transfer: per-stack potency and owner kept);
        // otherwise opts.stacks identical stacks of the snapshot potency
        // stackList entries may carry `dur` (units): their own remaining duration (copy/transfer cohort, D-048)
        let list = opts.stackList ? opts.stackList : (() => { const p = pot(); return Array.from({ length: Math.max(1, opts.stacks || 1) }, () => ({ owner: opts.owner, potency: p })); })();
        let cur = find(holder, 'poison')[0];
        { // D-061: a stack that cannot reach one tick on this pool's cadence (or a fresh one) would be a phantom: not added
          const cad = cur ? cur.nextTickAt : S.now + IV, n0 = list.length;
          list = list.filter(x => S.now + Math.max(1, Math.round((x.dur != null ? x.dur : dur) * ctx.SUB)) >= cad);
          if (!list.length) { ctx.emit('status_ignored', Object.assign(base, { iid: cur ? cur.iid : null, reason: 'no_packets', dropped: n0 })); return { applied: false, reason: 'no_packets' }; }
        }
        const added = Math.max(0, Math.min(ST.poison.max_stacks - (cur ? cur.stacks.length : 0), list.length));
        const potency = list.every(x => x.potency === list[0].potency) ? list[0].potency : null;
        if (added === 0) { // capped: nothing added → no ordinary refresh, no stack event (D-011); an authored extend/refresh is a separate op
          ctx.emit('status_ignored', Object.assign(base, { iid: cur ? cur.iid : null, reason: 'capped', dropped: list.length, stacks: cur ? cur.stacks.length : 0 }));
          return { applied: false, reason: 'capped', iid: cur ? cur.iid : null, added: 0 };
        }
        const fresh = !cur, acc = list.slice(list.length - added); // cap: the NEWEST entries of the incoming batch are kept (D-049)
        if (!cur) { cur = create(holder, kind, { owner: opts.owner, source: opts.source, duration: dur, fields: { stacks: [], shared: null, type: ST.poison.type } }); pIndexRebuild(cur); }
        const ordinary = acc.filter(x => x.dur == null);
        if (ordinary.length) { const u = S.now + Math.max(1, Math.round(dur * ctx.SUB)); cur.shared = cur.shared == null ? u : Math.max(cur.shared, u); } // ordinary refresh never shortens; carried cohorts untouched
        for (const x of acc) { const st = { owner: x.owner, potency: x.potency, n: ++stackSeq, exp: x.dur != null ? S.now + Math.max(1, Math.round(x.dur * ctx.SUB)) : null }; cur.stacks.push(st); pIndexAdd(cur, st); }
        cur.owner = cur.stacks[0].owner; poisonExpiry(cur);
        const delta = { stacks: acc.map(x => ({ owner: x.owner, potency: x.potency, dur: x.dur != null ? x.dur : dur })) }; // the accepted stacks (Relay copies only these, Q1)
        ctx.emit(fresh ? 'status_apply' : 'status_stack', Object.assign(base, { iid: cur.iid, added, dropped: list.length - added, stacks: cur.stacks.length, potency, expiresAt: cur.expiresAt, cohorts: cohorts(cur) },
          potency == null ? { potencies: acc.map(x => x.potency) } : {}, { delta }));
        return { applied: true, iid: cur.iid, added, changed: true, delta };
      }
      if (K.stack === 'pool') { // Bleed: raw milli → whole units (round half up, min 1), capped at max_pool × holder max HP
        let units = opts.units != null ? opts.units : Math.max(1, Math.round((opts.potency != null ? opts.potency : pot()) / 1000)); // opts.units: exact whole units (copy/transfer)
        let cur = find(holder, 'bleed')[0]; const cap = Math.floor(holder.maxHp * ST.bleed.max_pool_hp_bp / 10000);
        const before = cur ? cur.pool : 0, requested = units; units = Math.max(0, Math.min(units, cap - before));
        const dropped = requested - units; // explicit overflow (4C-A4): the gameplay pool cap rejects the excess, never silently
        // a fresh Bleed starts its pair of activations (phase 0) — unless a copy / transfer carries the source's phase onto an
        // EMPTY recipient (so an already dealt first activation is not regained); an existing pool keeps its own phase and clock
        const ph = Number.isSafeInteger(opts.phase) && opts.phase >= 0 && opts.phase < H ? opts.phase : 0;
        if (!cur) { if (!units) { ctx.emit('status_ignored', Object.assign(base, { iid: null, reason: 'capped', dropped })); return { applied: false, reason: 'capped', dropped }; } cur = create(holder, kind, { owner: opts.owner, source: opts.source, fields: { expiresAt: null, pool: 0, shares: [], phase: ph, type: ST.bleed.type } }); }
        if (units > 0) { const sh = cur.shares.find(s => s.owner === opts.owner); if (sh) sh.units += units; else cur.shares.push({ owner: opts.owner, units }); cur.pool += units; }
        ctx.emit(before === 0 ? 'status_apply' : 'status_stack', Object.assign(base, { iid: cur.iid, added: units, pool: cur.pool }, dropped > 0 ? { dropped } : {}, units > 0 ? { delta: { units } } : { changed: false }));
        return { applied: units > 0, iid: cur.iid, added: units, dropped, changed: units > 0 };
      }
      if (K.stack === 'owner') { // named buffs/marks: per owner (and type); same owner refreshes; strongest applies
        const bp = opts.bp != null ? opts.bp : (defaultBp(kind) || 0), type = K.typed ? opts.type : null;
        const cur = find(holder, kind, e => e.owner === opts.owner && (!K.typed || e.type === type))[0];
        if (cur) { const oldBp = cur.bp; cur.bp = Math.max(cur.bp, bp); const old = cur.expiresAt; cur.expiresAt = Math.max(cur.expiresAt, until); if (cur.expiresAt !== old) schedExpiry(cur);
          const ch = cur.bp !== oldBp || cur.expiresAt !== old; // a weaker / shorter same-owner reapplication changes nothing (4C-A4)
          const delta = ch ? { bp, dtype: type, duration: dur } : null;
          ctx.emit('status_refresh', Object.assign(base, { iid: cur.iid, bp: cur.bp, dtype: type, expiresAt: cur.expiresAt }, ch ? { delta } : { changed: false })); changed(holder, kind); return { applied: true, iid: cur.iid, refreshed: true, changed: ch, delta }; }
        const e = create(holder, kind, { owner: opts.owner, source: opts.source, duration: dur, fields: { bp, type } });
        const delta = { bp, dtype: type, duration: dur };
        ctx.emit('status_apply', Object.assign(base, { iid: e.iid, bp, dtype: type, expiresAt: e.expiresAt, delta })); changed(holder, kind);
        return { applied: true, iid: e.iid, changed: true, delta };
      }
      // single: one instance; refresh (never shorten) or replace (taunt, interception, empowerment: newest wins)
      const cur = find(holder, kind)[0];
      const fields = { bp: opts.bp != null ? opts.bp : defaultBp(kind), type: opts.type || null, data: opts.data || null,
        charges: kind === 'barrier' ? Math.min(PR.barrier_max_charges, opts.charges || 1) : kind === 'taunt' ? (opts.charges || CT.taunt_charges) : kind === 'interception' ? (opts.charges || 1) : null };
      if (cur && ['taunt', 'interception', 'empowerment', 'predictive'].includes(kind)) remove(cur, 'replacement');
      else if (cur) {
        const old = cur.expiresAt; if (until > cur.expiresAt) { cur.expiresAt = until; schedExpiry(cur); }
        let added = null; if (kind === 'barrier') { const before = cur.charges; cur.charges = Math.min(PR.barrier_max_charges, cur.charges + (opts.charges || 1)); added = cur.charges - before; }
        const ch = cur.expiresAt !== old || added > 0;
        ctx.emit('status_refresh', Object.assign(base, { iid: cur.iid, expiresAt: cur.expiresAt, previousExpiry: old, charges: cur.charges, added }, ch ? {} : { changed: false }));
        if (kind === 'barrier' && added > 0) ctx.emit('barrier_gain', { actor: opts.owner || null, target: holder.id, added, charges: cur.charges });
        changed(holder, kind); return { applied: true, iid: cur.iid, refreshed: true, changed: ch };
      }
      const e = create(holder, kind, { owner: opts.owner, source: opts.source, duration: dur, fields });
      ctx.trackControlStart && KINDS[kind].cls === 'control' && ctx.trackControlStart(e);
      ctx.emit('status_apply', Object.assign(base, { iid: e.iid, bp: e.bp, dtype: e.type, charges: e.charges, expiresAt: e.expiresAt, data: e.data }));
      if (kind === 'barrier') ctx.emit('barrier_gain', { actor: opts.owner || null, target: holder.id, added: e.charges, charges: e.charges });
      changed(holder, kind);
      return { applied: true, iid: e.iid, changed: true };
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
    function ticksLeft(e) { return timed(e) ? upN(e) : ticksUntil(e, e.expiresAt); }
    const packetSum = x => [].concat(x).reduce((a, b) => a + b, 0);
    /* the accepted DELTA of an application (4C-A6, Q1) — what this application actually added, in carried form, so a Relay
       copies the new contribution only, never the recipient's accumulated instance: an ordinary component that changed the
       instance (potency / pulses and its remaining nominal duration) and / or the finite packets added (per position, from
       the instance's next tick on). null when nothing changed. */
    function deltaOf(e, ord, fin) {
      const d = {};
      if (ord) d.ordinary = { potency: ord.potency, pulses: ord.pulses == null ? null : ord.pulses, duration: Math.max(1, ord.until - S.now) / ctx.SUB };
      if (fin && fin.length) { d.finite = fin.map(pk => pk.map(c => ({ owner: c.owner, raw: Array.isArray(c.raw) ? c.raw.slice() : c.raw }))); d.finDuration = (e.nextTickAt + (fin.length - 1) * IV - S.now) / ctx.SUB; }
      return d.ordinary || d.finite ? d : null;
    }
    /* applyDelta(to, kind, delta, { owner, potencyBp, durationBp, source }) — apply a SCALED copy of an accepted delta (Relay,
       Q1): potencies × potencyBp (floor; min 1 milli / 1 unit), durations × durationBp; magnitudes scale (R4). Owned by `owner`
       (the link owner). Carried: no fresh-application modifiers; returns apply's result (changed / its own delta). */
    function applyDelta(to, kind, delta, o) {
      const pBp = o.potencyBp || 10000, dBp = o.durationBp || 10000, sc = v => Math.max(1, Math.floor(v * pBp / 10000)), du = x => Math.max(1, Math.floor(x * dBp / 10000 * 1000)) / 1000;
      const src = o.source || 'relay', base = { owner: o.owner, source: src };
      if (kind === 'poison') return delta.stacks ? apply(to, kind, Object.assign(base, { duration: du(Math.max(...delta.stacks.map(x => x.dur))), stackList: delta.stacks.map(x => ({ owner: o.owner, potency: sc(x.potency), dur: du(x.dur) })) })) : { applied: false };
      if (kind === 'bleed') return delta.units ? apply(to, kind, Object.assign(base, { units: sc(delta.units) })) : { applied: false };
      if (KINDS[kind].stack === 'strongest' || KINDS[kind].stack === 'pulses') {
        const x = Object.assign({}, base);
        if (delta.ordinary) Object.assign(x, { potency: sc(delta.ordinary.potency), pulses: delta.ordinary.pulses, duration: du(delta.ordinary.duration) });
        if (delta.finite) { const fin = delta.finite.map(pk => pk.map(c => ({ owner: o.owner, raw: Array.isArray(c.raw) ? c.raw.map(v => Math.floor(v * pBp / 10000)) : Math.floor(c.raw * pBp / 10000) })).filter(c => packetSum(c.raw) > 0));
          if (fin.some(pk => pk.length)) Object.assign(x, { finite: fin, finDuration: du(delta.finDuration) }); }
        if (x.potency == null && !x.finite) return { applied: false, reason: 'empty' };
        return apply(to, kind, x);
      }
      if (delta.bp != null || delta.duration != null) return apply(to, kind, Object.assign(base, { bp: scaleMagnitude(kind, delta.bp, pBp), type: delta.dtype || null, duration: du(delta.duration) }));
      return { applied: false };
    }
    // would a scaled delta change the recipient? (side-effect free; a Relay's ready check — a no-op costs nothing, D-011 / Q1)
    function deltaWouldChange(to, kind, delta, o) {
      if (!to.alive || !delta) return false;
      const pBp = o.potencyBp || 10000, dBp = o.durationBp || 10000, sc = v => Math.max(1, Math.floor(v * pBp / 10000)), until = d => S.now + Math.max(1, Math.round(Math.max(1, Math.floor(d * dBp / 10000 * 1000)) / 1000 * ctx.SUB));
      if (kind === 'poison') return !!delta.stacks && poisonRoom(to) > 0;
      if (kind === 'bleed') { const c = find(to, 'bleed')[0]; return !!delta.units && (c ? c.pool : 0) < Math.floor(to.maxHp * ST.bleed.max_pool_hp_bp / 10000); }
      if (KINDS[kind].stack === 'strongest' || KINDS[kind].stack === 'pulses') {
        if (delta.finite && delta.finite.some(pk => pk.some(c => [].concat(c.raw).some(v => Math.floor(v * pBp / 10000) > 0)))) return true;
        if (!delta.ordinary) return false;
        const c = find(to, kind)[0]; if (!c || c.ordExp == null) return true;
        const inc = (delta.ordinary.pulses || 1) * sc(delta.ordinary.potency), cur = (c.pulses || 1) * c.potency;
        return inc > cur || until(delta.ordinary.duration) > c.ordExp;
      }
      if (delta.bp != null || delta.duration != null) { const c = find(to, kind, e => e.owner === o.owner && (!KINDS[kind].typed || e.type === delta.dtype))[0];
        return !c || scaleMagnitude(kind, delta.bp, pBp) > c.bp || until(delta.duration) > c.expiresAt; }
      return false;
    }
    // merge finite components into one entry per owner (Shock: per pulse position), keeping first-appearance order
    function mergeFin(into, pk) {
      for (const c of pk) { const g = into.find(x => x.owner === c.owner);
        if (!g) into.push({ owner: c.owner, raw: Array.isArray(c.raw) ? c.raw.slice() : c.raw });
        else if (Array.isArray(c.raw)) c.raw.forEach((v, i) => { g.raw[i] = (g.raw[i] || 0) + v; }); else g.raw += c.raw; }
      return into;
    }
    // Burn / Shock / Regen components (D-060): ordinary ticks left, finite contributions, upcoming packets
    const timed = e => e.kind === 'burn' || e.kind === 'shock' || e.kind === 'regen';
    const ordTicks = e => e.ordExp == null ? 0 : ticksUntil(e, e.ordExp);
    const hasFin = e => !!(e.fin && e.fin.some(pk => pk.length));
    const upN = e => Math.max(ordTicks(e), e.fin ? e.fin.length : 0);
    const ordPacket = e => e.kind === 'shock' ? Array(e.pulses || 0).fill(e.potency) : e.potency;
    // the components of the k-th upcoming tick: the ordinary one first (while it lasts), then the finite ones in arrival order
    function comps(e, k) { const c = []; if (k < ordTicks(e)) c.push({ owner: e.ordOwner, raw: ordPacket(e), ord: true }); if (e.fin && k < e.fin.length) for (const x of e.fin[k]) c.push(x); return c; }
    // A tick's components (D-065, supersedes the D-060 largest-contributor shortcut): the same owner's contributions are
    // aggregated; each distinct owner keeps ITS OWN packet — Burn / Regen: one packet per owner; Shock: one packet per
    // owner per pulse position (pulse count = the longest component, never multiplied). Stable order: the ordinary
    // component's owner first, then first appearance in the finite order. `raw` = the combined total (display, budget).
    function combine(e, list) {
      const by = []; // [{ owner, raw }] (Shock: raw = pulse list)
      for (const c of list) {
        let g = by.find(x => x.owner === c.owner);
        if (!g) { g = { owner: c.owner, raw: e.kind === 'shock' ? [] : 0 }; by.push(g); }
        if (e.kind === 'shock') c.raw.forEach((v, i) => { g.raw[i] = (g.raw[i] || 0) + v; }); else g.raw += c.raw;
      }
      let raw;
      if (e.kind === 'shock') { raw = Array(Math.max(0, ...by.map(g => g.raw.length))).fill(0); for (const g of by) g.raw.forEach((v, i) => { raw[i] += v; }); }
      else raw = by.reduce((t, g) => t + g.raw, 0);
      return { raw, parts: by, owner: by.length ? by[0].owner : e.owner };
    }
    const packets = e => Array.from({ length: upN(e) }, (_, k) => combine(e, comps(e, k)).raw);
    const finRaw = e => (e.fin || []).reduce((t, pk) => t + pk.reduce((u, c) => u + packetSum(c.raw), 0), 0);
    function pruneOrd(e) { if (e.ordExp != null && !ordTicks(e)) { e.ordExp = null; e.potency = 0; e.pulses = null; e.ordOwner = null; } }
    function syncOwner(e) { if (upN(e)) e.owner = combine(e, comps(e, 0)).owner || e.owner; }
    // D-061: a Burn/Shock/Regen ends with its LAST upcoming tick (no tail after it); returns false when nothing is left
    function refreshEnd(e) {
      const n = upN(e); if (!n) return false;
      const t = e.nextTickAt + (n - 1) * IV; if (t !== e.expiresAt) { e.expiresAt = t; schedExpiry(e); }
      ensureTick(e); syncOwner(e); return true;
    }
    // READ-ONLY inspection projection (Build 39 UI, D-070): exact upcoming BASE packets with their owners, next tick, cohorts,
    // pool and budget. Never mutates, never emits, never draws; not part of any event (fingerprints are unaffected).
    function inspect(e) {
      const o = { iid: e.iid, kind: e.kind, owner: e.owner, type: e.type || null, expiresAt: e.expiresAt, nextTickAt: KINDS[e.kind].ticking ? e.nextTickAt : null, interval: IV };
      if (timed(e)) {
        o.ticks = Array.from({ length: upN(e) }, (_, k) => { const c = combine(e, comps(e, k)); return { at: e.nextTickAt + k * IV, raw: c.raw, parts: c.parts.map(g => ({ owner: g.owner, raw: Array.isArray(g.raw) ? g.raw.slice() : g.raw })) }; });
        o.budget = budget(e); o.ordinary = ordTicks(e) ? { potency: e.potency, pulses: e.pulses, owner: e.ordOwner, ticks: ordTicks(e) } : null; o.finite = hasFin(e) ? finRaw(e) : 0;
        const by = new Map(); for (const t of o.ticks) for (const g of t.parts) by.set(g.owner, (by.get(g.owner) || 0) + packetSum(g.raw)); o.byOwner = [...by].map(([owner, raw]) => ({ owner, raw }));
      } else if (e.kind === 'poison') {
        o.cohorts = cohorts(e).map(c => Object.assign({}, c, { ticks: ticksUntil(e, c.expiresAt) }));
        const by = new Map(); for (const st of e.stacks) { const g = by.get(st.owner) || { owner: st.owner, stacks: 0, perTick: 0, budget: 0 }; g.stacks++; g.perTick += st.potency; g.budget += st.potency * ticksUntil(e, effExp(e, st)); by.set(st.owner, g); }
        o.byOwner = [...by.values()]; o.budget = budget(e); o.stacks = e.stacks.length;
      } else if (e.kind === 'bleed') { o.pool = e.pool; o.shares = e.shares.map(x => ({ owner: x.owner, units: x.units })); o.budget = budget(e); o.phase = e.phase || 0; o.halveEvery = H; o.atPool = bleedLeft(e); o.sequence = bleedSeq(e); }
      else { o.bp = e.bp == null ? null : e.bp; o.charges = e.charges == null ? null : e.charges; }
      return o;
    }
    // remaining packets (combined) inside the lifetime; null for kinds without packets
    const packetsLeft = e => timed(e) ? packets(e) : null;
    // can this effect still perform its gameplay function? Burn/Shock/Regen: an upcoming positive packet; Bleed: a pool;
    // Poison: a stack; charge-based protections: a charge. Conditional, control, buff and mark effects waiting for their
    // trigger are functional. A zero intermediate packet with later positive packets is NOT exhaustion (D-057).
    function functional(e) {
      if (e.removed) return false;
      if (timed(e)) return packets(e).some(x => packetSum(x) > 0);
      if (e.kind === 'bleed') return e.pool > 0;
      if (e.kind === 'poison') return e.stacks.length > 0;
      if (['barrier', 'taunt', 'interception'].includes(e.kind)) return e.charges == null || e.charges > 0;
      return true;
    }
    // D-062 supersedes the D-057 refusal: a functional finite/mixed effect CAN be extended (final-tick rule, see extend)
    const extendable = e => !e.removed && e.expiresAt != null && functional(e);
    // the upcoming Bleed activations in whole units (before rolls / mitigation): the current pool for the activations left
    // at this level, then H at every halved level, e.g. H 2, pool 40, phase 0 → 40 40 20 20 10 10 5 5 2 2 1 1 (156)
    function bleedSeq(e) { const out = []; let p = e.pool, n = bleedLeft(e); while (p > 0) { for (let i = 0; i < n; i++) out.push(p); p = Math.floor(p / 2); n = H; } return out; }
    function budget(e) {
      if (e.kind === 'burn' || e.kind === 'shock') return packets(e).reduce((t, x) => t + packetSum(x), 0);
      if (e.kind === 'poison') return e.stacks.reduce((s, x) => s + x.potency * ticksUntil(e, effExp(e, x)), 0); // per cohort
      if (e.kind === 'bleed') return bleedSeq(e).reduce((t, x) => t + x, 0) * 1000; // phase-aware: the pending activations at each level
      return 0;
    }

    /* ---------- ticks and expiry (called by the scheduler inside their own roots) ---------- */
    function tick(e) {
      const holder = ctx.byId[e.holder];
      if (e.removed || !holder.alive) return;
      const info = { source: 'status', status: e.kind, iid: e.iid };
      if (timed(e)) { // Burn / Shock / Regen: ONE combined packet (D-060), then the next finite position moves up
        // the packet is taken and the cadence moves on BEFORE it resolves, so anything applied meanwhile aligns with the next tick
        const pk = combine(e, comps(e, 0)); if (e.fin && e.fin.length) e.fin.shift(); e.nextTickAt += IV;
        // ONE activation (one tick event, this one root); one packet per owner (Shock: per owner per pulse position),
        // each an eligible variance roll (D-064); zero-raw packets deal nothing and draw nothing
        ctx.emit('status_tick', Object.assign({ actor: pk.owner, target: e.holder, status: e.kind, iid: e.iid }, pk.parts.length > 1 ? { owners: pk.parts.map(g => g.owner) } : {}));
        const vinfo = Object.assign({ vary: true }, info);
        if (e.kind === 'burn') { for (const g of pk.parts) if (holder.alive) ctx.ops.statusDamage(g.owner, holder, g.raw, e.type, vinfo); }
        else if (e.kind === 'shock') { const n = Math.max(0, ...pk.parts.map(g => g.raw.length));
          for (let k = 0; k < n && holder.alive; k++) for (const g of pk.parts) if (holder.alive && g.raw[k] > 0) ctx.ops.statusDamage(g.owner, holder, g.raw[k], e.type, Object.assign({ pulse: k }, vinfo, { source: 'pulse' })); }
        else { for (const g of pk.parts) ctx.ops.heal(g.owner, holder, g.raw, vinfo); }
      } else {
        ctx.emit('status_tick', { actor: e.owner, target: e.holder, status: e.kind, iid: e.iid });
        if (e.kind === 'poison') { // one packet per source per activation over the stacks still active (D-009, D-048)
          const by = []; for (const s of e.stacks) { if (effExp(e, s) < S.now) continue; const g = by.find(x => x.owner === s.owner); if (g) g.raw += s.potency; else by.push({ owner: s.owner, raw: s.potency }); }
          for (const g of by) if (holder.alive) ctx.ops.statusDamage(g.owner, holder, g.raw, e.type, Object.assign({ vary: true }, info)); // one roll per owner packet, not per stack
        } else if (e.kind === 'bleed') {
          for (const s of e.shares) if (s.units > 0 && holder.alive) ctx.ops.statusDamage(s.owner, holder, s.units * 1000, e.type, Object.assign({ vary: true }, info)); // the roll never touches the pool
          if (!e.removed) e.phase = (e.phase || 0) + 1;
          if (!e.removed && e.phase >= H) { // after the H-th activation at this level: halve (floor) and re-split the shares by largest remainder (D-009)
            e.phase = 0; const np = Math.floor(e.pool / 2), alloc = dmg.largestRemainder(np, e.shares.map(s => s.units));
            e.shares.forEach((s, i) => { s.units = alloc[i]; }); e.shares = e.shares.filter(s => s.units > 0); e.pool = np;
            if (np === 0) remove(e, 'depleted');
          }
        }
      }
      if (e.removed || !holder.alive) return;
      if (!timed(e)) e.nextTickAt += IV;
      // D-061: an effect "pops its last damage and then disappears" — after its final functional tick it is removed in
      // this same tick root (before any reaction to that tick), never left as a tail until a later nominal expiry
      if (timed(e)) {
        pruneOrd(e);
        if (!upN(e)) { remove(e, 'expiry'); return; }
        if (!functional(e)) { remove(e, 'exhausted'); return; } // only zero packets left (D-057)
        syncOwner(e);
      } else if (e.kind === 'poison') { // each cohort ends at its own last eligible tick; the remaining cohorts continue
        const gone = e.stacks.filter(st => effEnd(e, st) < e.nextTickAt);
        if (gone.length === e.stacks.length) { remove(e, 'expiry'); return; }
        if (gone.length) pruneStacks(e, gone);
      }
      if (e.kind === 'bleed' || e.nextTickAt <= e.expiresAt) schedTick(e);
    }
    function pruneStacks(e, gone) {
      const g = new Set(gone); e.stacks = e.stacks.filter(st => !g.has(st)); e.owner = e.stacks[0].owner; pIndexRebuild(e); // Set: linear, not quadratic (4C-A4)
      if (!e.stacks.some(st => st.exp == null)) e.shared = null;
      ctx.emit('status_stack_expire', { actor: e.owner, target: e.holder, status: 'poison', iid: e.iid, expired: gone.length, stacks: e.stacks.length, cohorts: cohorts(e) });
    }
    // expiry item (phase 1): the fallback for effects without ticks and for anything a tick did not already end
    function expire(e) {
      if (e.removed) return;
      if (e.kind === 'poison') {
        const gone = e.stacks.filter(st => effEnd(e, st) <= S.now);
        if (gone.length < e.stacks.length) { if (gone.length) pruneStacks(e, gone); return; }
      }
      remove(e, 'expiry');
    }

    /* ---------- operations (spec §4.3, §4.5) ---------- */
    const harmful = e => KINDS[e.kind].harmful, beneficial = e => !KINDS[e.kind].harmful;
    // attr (4C-A5): { by: the removing actor, action: its active } on the removal event (Reassurance, Salvage, Arcane Residue)
    function cleanse(holder, n, selector, attr) { // oldest harmful first unless selected; Poison removes the full pool
      const out = []; for (const e of live(holder).filter(e => harmful(e) && KINDS[e.kind].cls !== 'mark' && (!selector || selector(e))).sort((a, b) => a.n - b.n).slice(0, n || 1)) { remove(e, 'cleanse', attr); out.push(snap(e)); }
      return out;
    }
    function dispel(holder, n, selector, attr) {
      const out = []; for (const e of live(holder).filter(e => beneficial(e) && (!selector || selector(e))).sort((a, b) => a.n - b.n).slice(0, n || 1)) { remove(e, 'dispel', attr); out.push(snap(e)); }
      return out;
    }
    function consume(e, reason) { const s = Object.assign(snap(e), { budget: budget(e) }); remove(e, reason || 'consume'); return s; }
    function extend(e, units) {
      if (e.removed || e.expiresAt == null) return false;
      if (!extendable(e)) { ctx.emit('status_ignored', { actor: null, target: e.holder, status: e.kind, iid: e.iid, reason: 'exhausted' }); return false; } // D-057
      const by = Math.round(units * ctx.SUB), before = e.expiresAt;
      let ticks = null;
      if (e.kind === 'poison') { if (e.shared != null) e.shared += by; for (const st of e.stacks) if (st.exp != null) st.exp += by; pIndexRebuild(e); poisonExpiry(e); } // every cohort moves by the same amount (D-048)
      else if (timed(e) && hasFin(e)) {
        // D-062 (option C): a finite / mixed effect gains whole ticks that repeat its FINAL remaining tick — the same
        // components (owners, pulses), not a maximum, an average or the ordinary potency. A part of an interval adds nothing.
        ticks = Math.floor(by / IV);
        if (!ticks) { ctx.emit('status_ignored', { actor: null, target: e.holder, status: e.kind, iid: e.iid, reason: 'partial_tick', by }); return false; }
        const n = upN(e), last = comps(e, n - 1), finLast = e.fin.length >= n ? e.fin[n - 1] : [];
        while (e.fin.length < n) e.fin.push([]);
        for (let i = 0; i < ticks; i++) e.fin.push(finLast.map(c => ({ owner: c.owner, raw: Array.isArray(c.raw) ? c.raw.slice() : c.raw })));
        if (last.some(c => c.ord)) e.ordExp = e.nextTickAt + (n - 1 + ticks) * IV; // the ordinary share of the final tick continues too
        refreshEnd(e);
      } else if (timed(e)) { const n0 = upN(e); e.ordExp += by; refreshEnd(e); ticks = upN(e) - n0; } // ordinary: nominal duration + ordinary ticks
      else { e.expiresAt += by; schedExpiry(e); }
      ctx.emit('status_extend', Object.assign({ actor: null, target: e.holder, status: e.kind, iid: e.iid, by, expiresAt: e.expiresAt, previousExpiry: before }, ticks != null ? { ticks } : {}, timed(e) && hasFin(e) ? { schedule: packets(e) } : {}));
      return true;
    }
    // carried copy/transfer payload (D-039): per-stack potencies (floor, min 1 milli), Bleed whole units (floor, min 1),
    // finite contributions scaled one by one (floor; never raised), remaining duration × durationBp (floor, min 1 unit): the
    // NOMINAL remaining duration of an ordinary component / Poison stack (unchanged D-039/D-048 rule — the source itself can
    // no longer be copied after its last tick, D-061), the time to the last packet for finite contributions
    function carried(e, pBp, dBp, owner, stacksBp) {
      const left = until => Math.max(ctx.SUB, Math.floor((until - S.now) * dBp / 10000)) / ctx.SUB;
      const scale = v => Math.max(1, Math.floor(v * pBp / 10000));
      if (e.kind === 'poison') { // NEWEST stacks first when only a share is selected (D-049); each keeps ITS remaining duration (D-048)
        const n = Math.max(1, Math.floor(e.stacks.length * (stacksBp || 10000) / 10000));
        // the recipient keeps only stacks that reach one of its ticks (apply, D-061)
        const list = e.stacks.slice(e.stacks.length - n).map(st => ({ owner: owner || st.owner, potency: scale(st.potency), dur: left(effExp(e, st)) }));
        return list.length ? [{ duration: e.expiresAt == null ? null : left(e.expiresAt), stackList: list }] : [];
      }
      const o = { duration: e.expiresAt == null ? null : left(e.expiresAt) };
      if (e.kind === 'bleed') return (owner ? [{ owner, units: e.pool }] : e.shares.map(s => ({ owner: s.owner, units: s.units }))).map(x => Object.assign({}, o, { owner: x.owner, units: Math.max(1, Math.floor(x.units * pBp / 10000)), phase: e.phase || 0 }));
      if (timed(e)) {
        // D-057/D-060: only what is still to come — the ordinary component for its remaining ticks, the finite
        // contributions packet by packet (never a fallback to an ordinary potency); an exhausted effect carries nothing
        if (!functional(e)) return [];
        const out = { type: e.type }, nO = ordTicks(e);
        if (nO) { const d = left(e.ordExp); if (d * ctx.SUB >= IV) Object.assign(out, { potency: scale(e.potency), pulses: e.pulses, duration: d, owner: owner || e.ordOwner }); }
        if (hasFin(e)) {
          const fin = e.fin.map(pk => pk.map(c => ({ owner: owner || c.owner, raw: Array.isArray(c.raw) ? c.raw.map(x => Math.floor(x * pBp / 10000)) : Math.floor(c.raw * pBp / 10000) })));
          Object.assign(out, { finite: fin, finDuration: left(e.nextTickAt + (fin.length - 1) * IV) });
          if (out.potency == null) out.owner = owner || e.owner;
        }
        if (out.potency == null && !out.finite) return []; // no tick would fit: nothing to carry
        if (out.potency == null) delete out.duration;
        return [out];
      }
      return [Object.assign(o, { bp: scaleMagnitude(e.kind, e.bp, pBp), type: e.type, charges: e.charges, data: e.data })];
    }
    // an exhausted effect is never copied, transferred, extended, detonated or converted (D-057): it is removed instead
    function declineExhausted(e, to) {
      ctx.emit('status_ignored', { actor: null, target: to ? to.id : e.holder, status: e.kind, iid: e.iid, reason: 'exhausted' });
      remove(e, 'exhausted'); return { applied: false, reason: 'exhausted' };
    }
    // copy: the original stays; the copier owns every copied stack/share; potency × potencyBp; remaining duration × durationBp
    function copy(e, to, copierId, opts) {
      if (!(opts && opts.force) && !eligible(e.kind, 'copy')) { ctx.emit('status_ignored', { actor: copierId, target: to.id, status: e.kind, iid: e.iid, reason: 'not_copyable' }); return { applied: false, reason: 'not_copyable' }; }
      if (!functional(e)) return declineExhausted(e, to);
      const [o] = carried(e, (opts && opts.potencyBp) || 10000, (opts && opts.durationBp) || 10000, copierId, opts && opts.stacksBp);
      if (!o) { ctx.emit('status_ignored', { actor: copierId, target: to.id, status: e.kind, iid: e.iid, reason: 'no_packets' }); return { applied: false, reason: 'no_packets' }; }
      return apply(to, e.kind, Object.assign(o, { owner: copierId, source: 'copy:' + e.iid }));
    }
    /* transfer (4C-A4, R5): TRANSACTIONAL. The recipient's acceptance is computed first; only what it accepts leaves the
       source, with the SAME owner (stacks / shares keep their owners), remaining duration and potency × ratio (default 75 %
       potency AND duration; Fluid Motion 100 %). Nothing accepted → the source is unchanged and the rejection is reported.
       Poison: the NEWEST stacks the recipient has room for move, the rest stay; Bleed: the largest number of source units
       whose scaled units fit the recipient's pool room moves (shares by largest remainder); other kinds move whole only if
       they change the recipient. initiator = the actor causing it (separate from the status owner). The recipient's first
       tick is one interval after the transfer (no free bonus tick). */
    function transfer(e, to, opts) {
      const initiator = (opts && opts.initiator) || null;
      if (e.removed || !to.alive) return { applied: false, reason: 'invalid' };
      const from = ctx.byId[e.holder];
      const reject = (reason, extra) => { ctx.emit('status_transfer_rejected', Object.assign({ actor: initiator, owner: e.owner, target: to.id, from: from.id, status: e.kind, iid: e.iid, reason }, extra || {})); return { applied: false, reason }; };
      if (!(opts && opts.force) && !eligible(e.kind, 'transfer')) return reject('not_transferable');
      if (!functional(e)) return declineExhausted(e, to);
      const r = (opts && opts.ratioBp) || ST.transfer_ratio_bp, pBp = (opts && opts.potencyBp) || r, dBp = (opts && opts.durationBp) || r;
      const parts = carried(e, pBp, dBp, null, null);
      if (!parts.length) { ctx.emit('status_ignored', { actor: e.owner, target: to.id, status: e.kind, iid: e.iid, reason: 'no_packets' }); return { applied: false, reason: 'no_packets' }; } // original kept
      const sn = snap(e), src = 'transfer:' + e.iid, done = extra => { ctx.emit('status_transfer', Object.assign({ actor: e.owner, initiator, target: to.id, from: from.id, status: e.kind, iid: e.iid, ratio_bp: r, potency_bp: pBp, duration_bp: dBp }, extra, { snapshot: sn })); };
      if (e.kind === 'poison') {
        const list = parts[0].stackList, srcStacks = e.stacks.slice(e.stacks.length - list.length), cur = find(to, 'poison')[0], cad = cur ? cur.nextTickAt : S.now + IV;
        const fits = list.map((x, i) => [x, srcStacks[i]]).filter(([x]) => S.now + Math.max(1, Math.round(x.dur * ctx.SUB)) >= cad); // D-061 phantom rule, as apply does
        const room = Math.max(0, ST.poison.max_stacks - (cur ? cur.stacks.length : 0)), acc = fits.slice(Math.max(0, fits.length - room)); // the NEWEST that fit
        if (!acc.length) return reject(fits.length ? 'capped' : 'no_packets', { requested: list.length, room });
        const res = apply(to, 'poison', { owner: e.owner, source: src, duration: parts[0].duration, stackList: acc.map(([x]) => x) });
        if (!res.applied) return reject(res.reason || 'rejected', { requested: list.length });
        const moved = new Set(acc.map(([, st]) => st));
        if (moved.size === e.stacks.length) remove(e, 'transfer', { to: to.id, initiator });
        else { e.stacks = e.stacks.filter(st => !moved.has(st)); e.owner = e.stacks[0].owner; if (!e.stacks.some(st => st.exp == null)) e.shared = null; pIndexRebuild(e); poisonExpiry(e);
          ctx.emit('status_partial_remove', { actor: initiator, owner: e.owner, target: e.holder, status: 'poison', iid: e.iid, reason: 'transfer', removed: moved.size, stacks: e.stacks.length, cohorts: cohorts(e) }); }
        done({ accepted: { stacks: moved.size }, kept: { stacks: e.removed ? 0 : e.stacks.length } });
        return Object.assign({}, res, { applied: true, accepted: moved.size, kept: e.removed ? 0 : e.stacks.length });
      }
      if (e.kind === 'bleed') {
        const cur = find(to, 'bleed')[0], room = Math.max(0, Math.floor(to.maxHp * ST.bleed.max_pool_hp_bp / 10000) - (cur ? cur.pool : 0));
        const scaled = u => u > 0 ? Math.max(1, Math.floor(u * pBp / 10000)) : 0;
        // the largest k ≤ pool whose moved shares (largest remainder over the source shares) fit the room after scaling
        const split = k => dmg.largestRemainder(k, e.shares.map(x => x.units)), fitsK = k => split(k).reduce((t, u) => t + scaled(u), 0) <= room;
        let lo = 0, hi = e.pool; while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fitsK(mid)) lo = mid; else hi = mid - 1; }
        if (!lo) return reject('capped', { requested: e.pool, room });
        const mv = split(lo), shares = e.shares.map((x, i) => ({ owner: x.owner, units: mv[i] })).filter(x => x.units > 0);
        for (const x of shares) apply(to, 'bleed', { owner: x.owner, source: src, units: scaled(x.units), phase: e.phase || 0 });
        if (lo === e.pool) remove(e, 'transfer', { to: to.id, initiator });
        else { e.shares.forEach((x, i) => { x.units -= mv[i]; }); e.shares = e.shares.filter(x => x.units > 0); e.pool -= lo;
          ctx.emit('status_partial_remove', { actor: initiator, owner: e.owner, target: e.holder, status: 'bleed', iid: e.iid, reason: 'transfer', removed: lo, pool: e.pool }); }
        done({ accepted: { units: lo }, kept: { units: e.removed ? 0 : e.pool } });
        return { applied: true, accepted: lo, kept: e.removed ? 0 : e.pool };
      }
      // whole-instance kinds: move only if the recipient actually changes (ordinary strongest-wins, named buffs / debuffs)
      let res = null, any = false; for (const o of parts) { res = apply(to, e.kind, Object.assign({ owner: e.owner, source: src }, o)); if (res.applied && res.changed !== false) any = true; }
      if (!any) return reject('no_change');
      remove(e, 'transfer', { to: to.id, initiator });
      done({ accepted: { whole: true } });
      return Object.assign({}, res, { applied: true });
    }
    /* partial consumption (4C-A4, R3 / Q10 — Feast): up to n harmful UNITS from a holder, damaging statuses first
       (newest applied first; each Poison stack is one unit, newest stack first; Burn / Bleed / Shock one unit each), then
       other harmful timed effects newest first. Marks are not harmful effects to consume (as cleanse). Returns the removed
       instances (each counts once for "per removed instance" triggers such as Digest). Ordinary cleanse is unchanged. */
    function consumeHarmful(holder, n, by) {
      const out = []; let left = n;
      const pool = live(holder).filter(e => harmful(e) && KINDS[e.kind].cls !== 'mark' && e.expiresAt != null || (e.kind === 'bleed' && !e.removed));
      const order = pool.filter(e => DAMAGING.includes(e.kind)).sort((a, b) => b.n - a.n).concat(pool.filter(e => !DAMAGING.includes(e.kind)).sort((a, b) => b.n - a.n));
      for (const e of order) {
        if (left <= 0) break;
        if (e.kind === 'poison' && e.stacks.length > left) {
          const take = e.stacks.slice().sort((a, b) => b.n - a.n).slice(0, left), t = new Set(take);
          e.stacks = e.stacks.filter(st => !t.has(st)); e.owner = e.stacks[0].owner; if (!e.stacks.some(st => st.exp == null)) e.shared = null; pIndexRebuild(e); poisonExpiry(e);
          ctx.emit('status_partial_remove', { actor: by || null, owner: e.owner, target: holder.id, status: 'poison', iid: e.iid, reason: 'consume', removed: take.length, stacks: e.stacks.length, cohorts: cohorts(e) });
          out.push({ kind: 'poison', iid: e.iid, units: take.length, whole: false }); left -= take.length; continue;
        }
        const units = e.kind === 'poison' ? e.stacks.length : 1;
        remove(e, 'consume', { by: by || null }); out.push({ kind: e.kind, iid: e.iid, units, whole: true }); left -= units;
      }
      return { units: n - left, instances: out };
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
    return { applyDelta, deltaWouldChange, stackEnd: effEnd, ELIGIBILITY, eligible, CATEGORY, scaleMagnitude, consumeHarmful, KINDS, DAMAGING, functional, extendable, packetsLeft, inspect, declineExhausted, poisonRoom, cohorts, effExp, apply, remove, find, has, marked, strongest, byIid, tick, expire, budget, ticksLeft, cleanse, dispel, consume, extend, copy, transfer, convert, clearOnDefeat, live, snap, potencyMilli };
  }
  return { install, KINDS, defaults, ELIGIBILITY, eligible };
});
