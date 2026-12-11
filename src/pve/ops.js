/* SnapMon PvE engine — reusable effect operations and the damage / healing / protection pipeline (Phase 4B).
   Actions and reactions are lists of ops; 4C composes the authored abilities from the same vocabulary.
   Direct-hit order (spec §4.2): validate target → interception → accuracy → crit → modifiers/defense → Guard/resistance
   → Barrier (eligible direct hit) → Shield (oldest grant first) → HP. Events keep the facts separate (D-032):
   attack_initiated (attempt) · hit / avoided · critical_hit · barrier_block · shield_absorb (+ shield_break per exhausted
   grant) · damage (positive HP loss only) · defeat. Non-direct packets (DoT, pulse, splash, reflection, recoil,
   detonation) never roll accuracy or crit and are never blocked by Barrier. */
(function (root, factory) {
  'use strict';
  const req = n => (typeof module === 'object' && module.exports) ? require('./' + n + '.js') : root.PVE[n];
  const m = factory(req('core'), req('damage'));
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.ops = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (core, dmg) {
  'use strict';
  /* ---------- combatant-scoped modifiers (4C-A3, R11): namespaced, reusable, no object-specific code ----------
     A modifier is { id (namespaced: '<family>.<package>.trait.<slug>', see src/pve/registry.js), hook, bp?, n?, units?, type?,
     kinds?, resource?, when?: { condition: value, … } }. Hooks and their EXACT place in the pipeline (named order:
     SOURCE modifiers → RECIPIENT modifiers → PROTECTION):
       source  — outgoing_raw (additive outgoing bucket, conditional), out_mult (multiplier), crit_chance (+bp), crit_mult (+bp),
                 penetration (+bp), status_potency_out (+bp on fresh damaging / listed statuses), duration (+units per kind),
                 heal_done (+bp, conditional on the recipient), advance_mult (×bp on own active advances), recoil_mult (×bp),
                 shield_absorption_given (×bp absorption of grants to OTHER teammates)
       recipient — type_taken (×bp for a damage type), status_potency_in (×bp on fresh applications of listed kinds, never
                 again on copies / transfers), heal_received (×bp, conditional), delay_taken (×bp), guard_mult (×bp of
                 Guard), intercepted_mult (×bp on hits it intercepts)
       protection — corrosion_consumption (replaces the ordinary Corrosion consumption), shield_consumption (×bp on shields
                 held), resource_cap (+n), gauge_rate (+bp rate while `when` holds, e.g. Momentum > 0)
     Conditions (`when`, all must hold, evaluated at the event: before impact for hits): target_marked, target_hunt,
     target_target, target_exposed, target_controlled, target_below_half, target_shielded, self_below_half, self_shielded,
     self_unshielded, self_corroded, self_not_hasted, resource_gt { name: n }, single_hit, type, via ('chosen'), to_others,
     own_source, source_kind. The old ad-hoc actor `traits` keys (4B) map onto the same hooks unchanged. */
  const HOOKS = ['routine_activations', 'outgoing_raw', 'out_mult', 'crit_chance', 'crit_mult', 'penetration', 'status_potency_out', 'duration', 'heal_done', 'advance_mult', 'recoil_mult',
    'shield_absorption_given', 'type_taken', 'status_potency_in', 'heal_received', 'delay_taken', 'guard_mult', 'intercepted_mult', 'corrosion_consumption', 'shield_consumption', 'resource_cap', 'gauge_rate'];
  const CONDS = ['target_marked', 'target_hunt', 'target_target', 'target_exposed', 'target_controlled', 'target_below_half', 'target_shielded', 'self_below_half', 'self_shielded', 'self_unshielded',
    'self_corroded', 'self_not_hasted', 'resource_gt', 'single_hit', 'type', 'via', 'to_others', 'own_source', 'source_kind'];
  function normalizeModifiers(spec) {
    const out = [];
    for (const m of spec.modifiers || []) {
      if (!m || typeof m.id !== 'string' || !m.id.includes('.') || !HOOKS.includes(m.hook)) throw new Error(`modifier ${m && m.id}: needs a namespaced id and a hook (${HOOKS.join(', ')})`);
      for (const k of Object.keys(m.when || {})) if (!CONDS.includes(k)) throw new Error(`modifier ${m.id}: unknown condition ${k}`);
      if (m.bp != null && !Number.isSafeInteger(m.bp)) throw new Error(`modifier ${m.id}: bp must be an integer`);
      out.push(Object.assign({}, m));
    }
    const t = spec.traits || {}; // 4B trait keys → the same hooks (identical behaviour)
    if (t.corrosion_shield_bp) out.push({ id: 'trait.corrosion_shield_bp', hook: 'corrosion_consumption', bp: t.corrosion_shield_bp });
    if (t.corrosion_out_bp) out.push({ id: 'trait.corrosion_out_bp', hook: 'out_mult', bp: t.corrosion_out_bp, when: { self_corroded: true, self_unshielded: true } });
    if (t.guard_mult_bp) out.push({ id: 'trait.guard_mult_bp', hook: 'guard_mult', bp: t.guard_mult_bp });
    if (t.crit_mult_bonus_bp) out.push({ id: 'trait.crit_mult_bonus_bp', hook: 'crit_mult', bp: t.crit_mult_bonus_bp });
    if (t.delay_taken_bp) out.push({ id: 'trait.delay_taken_bp', hook: 'delay_taken', bp: t.delay_taken_bp });
    for (const [type, bp] of Object.entries(t.incoming_type_bp || {})) out.push({ id: 'trait.incoming_type_bp.' + type, hook: 'type_taken', type, bp });
    for (const [resource, n] of Object.entries(t.resource_cap || {})) out.push({ id: 'trait.resource_cap.' + resource, hook: 'resource_cap', resource, n });
    return out;
  }
  function install(ctx) {
    const { P, S, rng } = ctx, FX = () => ctx.effects;
    const id = a => (a && a.id) || a;
    const enemiesOf = a => ctx.actors.filter(x => x.side !== a.side && x.alive);
    const alliesOf = (a, self) => ctx.actors.filter(x => x.side === a.side && x.alive && (self || x !== a));
    const hpPct = a => a.hp * 1000000 / a.maxHp;
    const lowest = list => list.slice().sort((x, y) => hpPct(x) - hpPct(y) || x.order - y.order)[0] || null;
    const CONTROL = ['stun', 'freeze', 'silence', 'taunt'];
    // conditions of a modifier / an authored bonus, evaluated on the facts of THIS event (c: { self, target, type, singleHit, via, source, kind })
    function holds(when, c) {
      for (const [k, v] of Object.entries(when || {})) {
        const t = c.target, me = c.self;
        const r = k === 'target_marked' ? !!t && FX().marked(t) : k === 'target_hunt' ? !!t && FX().has(t, 'hunt') : k === 'target_target' ? !!t && FX().has(t, 'target')
          : k === 'target_exposed' ? !!t && FX().has(t, 'exposure') : k === 'target_controlled' ? !!t && CONTROL.some(x => FX().has(t, x)) : k === 'target_below_half' ? !!t && t.hp * 2 < t.maxHp
          : k === 'target_shielded' ? !!t && shieldTotal(t) > 0 : k === 'self_below_half' ? me.hp * 2 < me.maxHp : k === 'self_shielded' ? shieldTotal(me) > 0 : k === 'self_unshielded' ? shieldTotal(me) === 0
          : k === 'self_corroded' ? FX().has(me, 'corrosion') : k === 'self_not_hasted' ? !FX().has(me, 'haste') : k === 'resource_gt' ? Object.entries(v).every(([n, x]) => me.res[n] > x)
          : k === 'single_hit' ? !!c.singleHit : k === 'type' ? c.type === v : k === 'via' ? c.via === v : k === 'to_others' ? !!t && t !== me : k === 'own_source' ? c.source === me.id : k === 'source_kind' ? c.kind === v : false;
        if (k === 'resource_gt' || k === 'type' || k === 'via' || k === 'source_kind') { if (!r) return false; } else if (r !== v) return false;
      }
      return true;
    }
    const mods = (a, hook, c) => (a && a.mods ? a.mods.filter(m => m.hook === hook && holds(m.when, Object.assign({ self: a }, c || {}))) : []);
    const addBp = (a, hook, c) => mods(a, hook, c).reduce((x, m) => x + m.bp, 0);
    const addN = (a, hook, c) => mods(a, hook, c).reduce((x, m) => x + (m.n || 0), 0);
    const multBps = (a, hook, c) => mods(a, hook, c).map(m => m.bp);
    const authored = (list, c) => (list || []).filter(b => holds(b.when, c)).reduce((x, b) => x + (b.bp || 0), 0); // authored conditional bonuses on a hit / heal

    /* ---------- stat modifiers: the ONE source used by attacks and by the lab's effective-stat display (D-052) ---------- */
    function statMods(a) {
      return { attackBp: 10000 + FX().strongest(a, 'strength'), defenseBp: 10000 + FX().strongest(a, 'fortification'),
        accuracyBp: a.accuracyBp + FX().strongest(a, 'precision'), evasionBp: a.evasionBp + FX().strongest(a, 'evasion'), critBp: a.critChanceBp + FX().strongest(a, 'focus') };
    }
    /* ---------- variance (D-064): ONE roll per eligible positive damage / heal packet ----------
       uniform integer multiplier in [10000 − r, 10000 + r] (inclusive, 2r + 1 values) from the dedicated "variance"
       stream (never "combat", "ai:*" or "tiebreak"); r = 0 → 10000 and NO draw. Callers decide eligibility: authored
       base damage / healing (direct hits, DoT ticks and pulses, coefficient splash / recoil / heals, Regeneration) rolls;
       amounts derived from resolved damage / healing or exact stored budgets (reflection, lifesteal, detonation,
       event-field amounts, lab fixture packets) never roll. */
    function varianceBp(kind) {
      const r = kind === 'heal' ? P.variance.heal_bp : P.variance.damage_bp;
      return r > 0 ? 10000 - r + rng.below('variance', 2 * r + 1) : 10000;
    }

    /* ---------- protection ---------- */
    const shieldTotal = a => a.shields.reduce((s, g) => s + g.points, 0);
    const shieldCap = a => Math.floor(a.maxHp * P.protection.shield_cap_hp_bp / 10000);
    // shield-point consumption of a holder as exact factors (bp): Corrosion (a primary-identity value REPLACES the ordinary
    // one, D-014 / R12), then the holder's shield_consumption modifiers (Structural Integrity), then a per-hit factor
    // (Seismic Strike). The grant's own absorption efficiency divides it (absorb). No ratio is rounded (Q9).
    function consumptionBps(a, extraBp) {
      const out = [];
      if (FX().has(a, 'corrosion')) { const r = mods(a, 'corrosion_consumption'); out.push(r.length ? r[r.length - 1].bp : P.buffs.corrosion_shield_mult_bp); }
      out.push(...multBps(a, 'shield_consumption'));
      if (extraBp) out.push(extraBp);
      return out;
    }
    function shieldGain(ownerId, target, points, info) {
      if (!target.alive || points <= 0) return { actual: 0, overflow: 0 };
      const room = Math.max(0, shieldCap(target) - shieldTotal(target)), actual = Math.min(room, points), overflow = points - actual;
      if (actual > 0) {
        // absorption efficiency of THIS grant (bp): an explicit fixture value, times the grantor's shield_absorption_given
        // modifiers for grants to other teammates (Made for a Purpose +30 % = 13000, Q9) — exact, kept per grant
        const giver = ctx.byId[ownerId], effs = [(info && info.effBp) || 10000].concat(giver ? multBps(giver, 'shield_absorption_given', { target }) : []);
        const eff = effs.filter(x => x !== 10000), effBp = eff.length === 0 ? 10000 : eff.length === 1 ? eff[0] : eff; // one factor, or the exact list of factors
        const g = { gid: 'G' + (++S.shieldSeq), n: S.shieldSeq, owner: ownerId, points: actual, effBp, expiresAt: S.now + P.protection.shield_lifetime * ctx.SUB };
        target.shields.push(g);
        ctx.push({ t: g.expiresAt, phase: 1, order: g.n, kind: 'shield_expire', actor: null, holder: target.id, gid: g.gid });
        target.stats.shieldGained += actual;
        ctx.emit('shield_gain', Object.assign({ actor: ownerId, target: target.id, gid: g.gid, amount: points, actual, overflow, total: shieldTotal(target) }, info && info.source ? { source: info.source } : {}));
      } else if (overflow > 0) ctx.emit('shield_overflow', { actor: ownerId, target: target.id, amount: overflow });
      return { actual, overflow };
    }
    function shieldExpire(holderId, gid) {
      const a = ctx.byId[holderId], g = a.shields.find(x => x.gid === gid); if (!g) return;
      a.shields = a.shields.filter(x => x !== g);
      ctx.emit('shield_expire', { actor: g.owner, target: a.id, gid, points: g.points }); // expiry is not a break
    }
    // absorb `amount` damage with the oldest grants first; returns { left, absorbed, grants }
    function absorb(target, amount, attackerId, extraConsBp) {
      if (!target.shields.length || amount <= 0) return { left: amount, absorbed: 0 };
      const cons = consumptionBps(target, extraConsBp); let left = amount; const grants = [], broken = [];
      for (const g of target.shields) {
        if (left <= 0) break;
        // exact consumption per absorbed point: Π cons / 10000^n ÷ (efficiency / 10000); efficiency may be a list of factors
        const effs = Array.isArray(g.effBp) ? g.effBp : [g.effBp];
        let rn = 1n, rd = 1n; for (const c of cons) { rn *= BigInt(c); rd *= 10000n; } for (const e of effs) { rn *= 10000n; rd *= BigInt(e); }
        const capacity = Number(BigInt(g.points) * rd / rn);
        let block, used;
        if (left >= capacity) { block = capacity; used = g.points; broken.push(g); } else { block = left; used = Number((BigInt(block) * rn + rd - 1n) / rd); }
        g.points -= used; left -= block; grants.push({ gid: g.gid, owner: g.owner, absorbed: block, consumed: used });
        if (g.points <= 0 && !broken.includes(g)) broken.push(g); // a partial absorption that uses the last point (efficiency > 100 %) is a break too
      }
      target.shields = target.shields.filter(g => g.points > 0 && !broken.includes(g));
      const absorbed = amount - left;
      target.stats.absorbed += absorbed;
      // positive absorption only: the event lists the grants that actually absorbed (attribution); a grant whose capacity
      // under the current consumption is 0 (e.g. 1 point under Corrosion) is exhausted by the packet without absorbing
      if (absorbed > 0) ctx.emit('shield_absorb', { actor: attackerId, target: target.id, absorbed, grants: grants.filter(x => x.absorbed > 0), remaining: shieldTotal(target) });
      for (const g of broken) ctx.emit('shield_break', { actor: attackerId, target: target.id, gid: g.gid, owner: g.owner, absorbed: grants.find(x => x.gid === g.gid).absorbed });
      return { left, absorbed };
    }
    /* ---------- damage application (after mitigation) ---------- */
    function applyDamage(source, target, amount, f) {
      if (!target.alive) return { actual: 0 };
      target.hist.taken = f.type; // history (4C-A3): the type of the last damage packet that reached this combatant, Barrier-blocked included (Adapt)
      f = Object.assign({}, f, { marked: FX().marked(target) }); // event-time mark state (e.g. lifesteal on marked targets, even on a killing blow)
      let left = amount;
      if (f.direct) { // Barrier: one charge prevents the whole eligible direct hit (before Shield; no absorb event)
        const b = FX().find(target, 'barrier')[0];
        if (b && b.charges > 0 && amount > 0) {
          b.charges--; ctx.emit('barrier_block', { actor: id(source), target: target.id, attack: f.attack || null, hit: f.hit == null ? null : f.hit, prevented: amount, charges: b.charges });
          if (b.charges === 0) FX().remove(b, 'consume');
          return { actual: 0, blocked: true };
        }
      }
      const ab = absorb(target, left, id(source), f.consumption_bp); left = ab.left; delete f.consumption_bp;
      const actual = Math.min(target.hp, left), hpBefore = target.hp;
      if (actual > 0) {
        target.hp -= actual; target.stats.damageTaken += actual; if (source && ctx.byId[id(source)]) ctx.byId[id(source)].stats.damageDealt += actual;
        ctx.emit('damage', Object.assign({ actor: id(source) || null, target: target.id }, f.attack ? { attack: f.attack, hit: f.hit } : {}, {
          damage_type: f.type, direct: !!f.direct, source: f.source, marked: f.marked }, f.status ? { status: f.status, iid: f.iid } : {}, f.raw_milli != null ? { raw_milli: f.raw_milli } : {}, f.pen_bp != null ? { pen_bp: f.pen_bp } : {},
          { amount, absorbed: ab.absorbed, actual, overkill: left - actual, hp: target.hp }, f.crit != null ? { crit: f.crit } : {}, f.pulse != null ? { pulse: f.pulse } : {}, f.variance_bp != null ? { variance_bp: f.variance_bp } : {},
          crossings(target, hpBefore)));
      }
      if (target.hp === 0 && target.alive) defeat(target, id(source), f.attack);
      return { actual, absorbed: ab.absorbed };
    }
    // HP thresholds crossed DOWNWARD by one damage packet (4C-A5; Stress Response: 75 / 50 / 25 %): before > t, after ≤ t
    const THRESHOLDS = [7500, 5000, 2500];
    function crossings(t, before) {
      const c = THRESHOLDS.filter(x => before * 10000 > x * t.maxHp && t.hp * 10000 <= x * t.maxHp).map(x => x / 100);
      return c.length ? { crossed: c } : {};
    }
    function defeat(t, by, attack) {
      t.alive = false; t.ver++; t.readyAt = null;
      // per-owner Poison snapshot BEFORE the effects are cleared (Colonize evidence, R14): each owner's remaining stacks with
      // their potency and functional end (the last tick they would still have dealt; already delivered ticks excluded)
      const p = FX().find(t, 'poison')[0], poison = p ? (() => { const by = []; for (const st of p.stacks) { const end = FX().stackEnd(p, st); if (end < S.now || (end === S.now && p.nextTickAt > S.now)) continue;
        let g = by.find(x => x.owner === st.owner); if (!g) by.push(g = { owner: st.owner, stacks: [] }); g.stacks.push({ potency: st.potency, ends: end }); } return by.length ? { poison: by } : {}; })() : {};
      ctx.emit('defeat', Object.assign({ actor: t.id, by: by || null }, attack ? { attack } : {}, { marks: FX().live(t).filter(e => e.kind === 'hunt' || e.kind === 'target').map(e => ({ kind: e.kind, owner: e.owner })) }, poison));
      FX().clearOnDefeat(t);
      if (ctx.onDefeat) ctx.onDefeat(t); // routines / links (4C-A6)
      if (t.shields.length) { t.shields = []; }
    }
    function typeMults(target, type) {
      const out = []; const r = FX().strongest(target, 'resist', type); if (r) out.push(10000 - r);
      out.push(...mods(target, 'type_taken').filter(m => m.type === type).map(m => m.bp)); // primary weakness (R12) / 4B trait key
      return out;
    }
    function incomingMults(target, direct) {
      const out = Object.keys(target.incomingMods).sort().map(k => target.incomingMods[k]);
      const v = FX().strongest(target, 'vulnerability'); if (v) out.push(10000 + v);
      if (direct) { const g = FX().strongest(target, 'guard'); if (g) out.push(Math.max(0, 10000 - Math.round(g * multBps(target, 'guard_mult').reduce((x, m) => x * m / 10000, 10000) / 10000))); }
      return out;
    }
    // non-direct packet: DoT tick, pulse, splash, reflection, recoil, detonation
    // info.vary === true: an eligible authored packet (one variance roll, D-064); otherwise exact (derived / fixture)
    function statusDamage(sourceId, target, rawMilli, type, info) {
      if (!target.alive || rawMilli <= 0) return { actual: 0 };
      const vBp = info && info.vary ? varianceBp('damage') : null;
      const q = dmg.statusPacket({ rawMilli, varianceBp: vBp || 10000, typeBp: typeMults(target, type), incomingBp: incomingMults(target, false), defense: target.def,
        defBp: statMods(target).defenseBp, defenseConstant: P.damage.defense_constant, minPositive: P.damage.min_positive_damage });
      const f = Object.assign({ type, direct: false, raw_milli: rawMilli }, info, vBp != null ? { variance_bp: vBp } : {}); delete f.vary;
      return applyDamage(sourceId, target, q.amount, f);
    }
    /* ---------- healing ---------- */
    function heal(sourceId, target, rawMilli, info) {
      if (!target.alive || rawMilli <= 0) return { actual: 0, excess: 0 };
      const src = ctx.byId[sourceId], doneBp = src ? Object.keys(src.healDoneMods || {}).sort().map(k => src.healDoneMods[k]) : [];
      const kind = info && info.kind || (info && info.status) || null, cIn = { target, source: sourceId, kind };
      if (src) { const d = addBp(src, 'heal_done', cIn) + authored(info && info.bonus, Object.assign({ self: src }, cIn)); if (d) doneBp.push(d); } // source (Rich Soil, Restful Presence; authored bonuses)
      const recv = []; const dec = FX().find(target, 'decay')[0]; if (dec) recv.push(dec.bp);
      recv.push(...multBps(target, 'heal_received', { source: sourceId, kind })); // recipient (Deep Roots: own Regen; Living Response: own lifesteal)
      const vBp = info && info.vary ? varianceBp('heal') : null; // rolled before the cap: overheal accounting uses the rolled amount
      const amount = dmg.healAmount({ rawMilli, varianceBp: vBp || 10000, doneBp, receivedBp: recv }).amount;
      const actual = Math.min(target.maxHp - target.hp, amount), excess = amount - actual;
      target.hp += actual; target.stats.healed += actual; target.stats.overheal += excess; if (src) src.stats.healingDone += actual;
      const inf = Object.assign({}, info || {}, vBp != null ? { raw_milli: rawMilli, variance_bp: vBp } : {}); delete inf.vary; delete inf.bonus;
      if (actual > 0) ctx.emit('heal', Object.assign({ actor: sourceId, target: target.id, amount, actual, excess, hp: target.hp }, inf));
      if (excess > 0) ctx.emit('overheal', Object.assign({ actor: sourceId, target: target.id, excess }, inf)); // explicit even at full HP
      return { actual, excess };
    }
    /* ---------- direct attack (one attack action → one attempt, one packet per successful hit) ---------- */
    const env0 = opts => (opts && opts.env) || {};
    function attack(a, targets, hits, opts) {
      const attackId = 'K' + (++S.attackSeq);
      a.stats.attacks++;
      const tauntedBy = env0(opts).tauntedBy || null;
      ctx.emit('attack_initiated', Object.assign({ actor: a.id, action: opts.action || null, attack: attackId, called: !!opts.called }, tauntedBy ? { taunted_by: tauntedBy } : {})); // D-032; taunted_by = Q4 evidence
      let empowered = false;
      for (const tid of targets) hits.forEach((h, hi) => {
        let t = ctx.byId[tid];
        if (!t.alive) { ctx.emit('effect_skipped', { actor: a.id, target: tid, attack: attackId, hit: hi, reason: 'target_defeated' }); return; }
        let intercepted = false;
        if (targets.length === 1) { // interception: one eligible direct single-target hit, once per hit, stable order
          const ic = FX().find(t, 'interception').find(e => e.charges > 0 && e.data && ctx.byId[e.data.protector] && ctx.byId[e.data.protector].alive && e.data.protector !== a.id && e.data.protector !== t.id);
          if (ic) { ic.charges--; ctx.emit('intercept', { actor: ic.data.protector, target: t.id, attacker: a.id, attack: attackId, hit: hi }); if (ic.charges <= 0) FX().remove(ic, 'consume'); t = ctx.byId[ic.data.protector]; intercepted = true; }
        }
        const ma = statMods(a), mt = statMods(t), acc = ma.accuracyBp, eva = mt.evasionBp;
        // the facts of this hit BEFORE impact (marks, shield, HP) for every conditional bonus and modifier (4C-A3)
        const c = { self: a, target: t, type: h.type, singleHit: targets.length === 1 && hits.length === 1, via: opts.source || 'chosen' };
        const chance = h.reliable ? 10000 : dmg.hitChanceBp(acc, eva, P.hit.min_hit_bp, P.hit.max_hit_bp); // reliable: cannot miss, no draw (Trick Shot)
        // event-time evidence (4C-A5): the facts BEFORE impact — primary damage type, the target's marks, the previous landed
        // direct type on the target (Rapid Adjustment), the Taunt in force when the attack was chosen (Q4)
        const evid = Object.assign({ damage_type: h.type, marks: FX().live(t).filter(e => e.kind === 'hunt' || e.kind === 'target').map(e => ({ kind: e.kind, owner: e.owner })) }, tauntedBy ? { taunted_by: tauntedBy } : {});
        const record = { target: t.id, landed: false, marked: evid.marks.length > 0, raw_milli: 0 }; (env0(opts).hits = env0(opts).hits || []).push(record); // per-hit evidence for later ops (4C-A7)
        if (!rng.chanceBp('combat', chance)) { a.stats.misses++; ctx.emit('avoided', Object.assign({ actor: a.id, target: t.id, attack: attackId, hit: hi, chance_bp: chance }, evid)); return; }
        record.landed = true;
        const crit = rng.chanceBp('combat', ma.critBp + (h.critBonusBp || 0) + authored(h.critBonus, c) + addBp(a, 'crit_chance', c));
        a.stats.hits++; if (crit) a.stats.crits++;
        // one roll per successful hit and target (D-064), before Barrier / Shield / HP; mixed type components of the hit share it
        const units = h.perUnit ? Math.min(env0(opts).spent || 0, h.perUnit.max == null ? Infinity : h.perUnit.max) : 0, coefA = (h.coefPm || 0) + (h.perUnit ? h.perUnit.coef_pm * units : 0);
        const vBp = (coefA > 0 || h.defPm > 0 || FX().find(a, 'empowerment').length) ? varianceBp('damage') : 10000; // exact-only packets never roll
        ctx.emit('hit', Object.assign({ actor: a.id, target: t.id, attack: attackId, hit: hi, crit, called: !!opts.called, chance_bp: chance, variance_bp: vBp }, evid, { prev_type: t.hist.landed[1] }));
        if (crit) ctx.emit('critical_hit', { actor: a.id, target: t.id, attack: attackId, hit: hi });
        const comps = [{ coefPm: coefA, stat: h.stat === 'defense' ? a.def : a.atk, statBp: h.stat === 'defense' ? ma.defenseBp : ma.attackBp, typeBp: typeMults(t, h.type) }];
        if (h.defPm) comps.push({ coefPm: h.defPm, stat: a.def, statBp: ma.defenseBp, typeBp: typeMults(t, h.type) }); // Defense-scaled component (Impact 0.5D, Seismic Strike 1.0D)
        // exact derived components (no variance): a share of the attacker's current shield (Improvised Strike) or of a resolved
        // amount carried in the action's environment (Survival Surge: 50 % of the actual heal), in whole milli (floor)
        const exact = (h.flat || []).map(x => ({ rawMilli: Math.floor((x.from === 'shield' ? shieldTotal(a) : (env0(opts)[x.from] || 0)) * 1000 * x.bp / 10000), typeBp: typeMults(t, h.type) })).filter(x => x.rawMilli > 0);
        const emp = !empowered && FX().find(a, 'empowerment')[0];
        if (emp) { empowered = true; const et = emp.type || h.type; comps.push({ coefPm: emp.bp, stat: a.atk, statBp: ma.attackBp, typeBp: typeMults(t, et) }); FX().remove(emp, 'consume'); }
        const outMult = multBps(a, 'out_mult', c); // e.g. a primary weakness while Corroded and unshielded (R12)
        const raw = authored(h.bonus, c) + addBp(a, 'outgoing_raw', c); // authored conditional raw bonuses (+25 % vs marked) and source raw modifiers: additive outgoing bucket
        const incoming = incomingMults(t, true); if (intercepted) incoming.push(...multBps(t, 'intercepted_mult', c)); // True Protector: before its own mitigation
        const q = dmg.directPacket({ components: comps, exact, outgoingBp: Object.keys(a.outgoingMods).sort().map(k => a.outgoingMods[k]).concat(raw ? [raw] : []), outMultBp: outMult,
          critMultBp: crit ? P.hit.crit_mult_bp + addBp(a, 'crit_mult', c) : 10000, varianceBp: vBp, incomingBp: incoming,
          defense: t.def, defBp: mt.defenseBp, defenseConstant: P.damage.defense_constant, penetrationBp: [(h.penBp || 0) + authored(h.penBonus, c) + addBp(a, 'penetration', c)], minPositive: P.damage.min_positive_damage });
        t.hist.landed = [t.hist.landed[1], h.type]; // history (4C-A3): primary types of the last two landed direct hits on t (Rapid Adjustment)
        const r = applyDamage(a, t, q.amount, Object.assign({ type: h.type, direct: true, attack: attackId, hit: hi, crit, source: opts.called ? 'called' : opts.source || 'chosen', raw_milli: q.rawMilli, pen_bp: q.penBp, variance_bp: vBp }, h.consumptionBp ? { consumption_bp: h.consumptionBp } : {}));
        // the RESOLVED raw of this hit before mitigation: the coefficient part with this hit's variance roll, plus exact parts unrolled
        // (base for exact derived splash / recoil; Q13 alternatives at the checkpoint)
        { const ex = exact.reduce((s, x) => s + x.rawMilli, 0); record.raw_milli = Math.floor((q.rawMilli - ex) * vBp / 10000) + ex; record.unrolled_milli = q.rawMilli; } record.alive = t.alive;
        if (opts.onHit && t.alive) runOps(opts.onHit, Object.assign({}, opts.env, { target: t, hitResult: r }));
      });
      return attackId;
    }
    /* ---------- selectors and the op interpreter ---------- */
    function select(sel, env) {
      const a = env.actor;
      // staged choice (4C-A2): 'role:<id>' = the monsters the decision chose for that role, in the chosen order
      if (typeof sel === 'string' && sel.startsWith('role:')) return ((env.choice && env.choice.roles && env.choice.roles[sel.slice(5)]) || []).map(x => ctx.byId[x]).filter(Boolean);
      switch (sel || 'target') {
        case 'target': return env.target ? [env.target] : [];
        case 'targets': return (env.targets || []).map(x => ctx.byId[id(x)]);
        case 'self': return [a];
        case 'attacker': return env.ev && env.ev.actor && ctx.byId[env.ev.actor] ? [ctx.byId[env.ev.actor]] : [];
        case 'victim': return env.ev && env.ev.target && ctx.byId[env.ev.target] ? [ctx.byId[env.ev.target]] : [];
        case 'lowest_enemy': return [lowest(enemiesOf(a))].filter(Boolean);
        case 'lowest_marked_enemy': { const m = enemiesOf(a).filter(x => FX().marked(x)); return [lowest(m.length ? m : enemiesOf(a))].filter(Boolean); }
        case 'other_enemy': return [lowest(enemiesOf(a).filter(x => !env.target || x.id !== env.target.id))].filter(Boolean);
        case 'all_enemies': return enemiesOf(a);
        case 'all_allies': return alliesOf(a, true);
        case 'lowest_ally': return [lowest(alliesOf(a, true))].filter(Boolean);
        case 'first_other_ally': return alliesOf(a, false).slice(0, 1);
        // R2: the OTHER living ally with the highest effective Attack (Strength etc. included), stable actor order on ties;
        // Stunned / Frozen allies are not eligible (Silence is)
        case 'strongest_ally': { const l = alliesOf(a, false).filter(x => !FX().has(x, 'stun') && !FX().has(x, 'freeze'));
          return l.sort((x, y) => y.atk * statMods(y).attackBp - x.atk * statMods(x).attackBp || x.order - y.order).slice(0, 1); }
        default:
          // R13 (4C-A7): 'additional:N' = up to N OTHER living enemies than env.target, lowest HP % first, stable actor order on ties
          // (actor order = id order within a side); 'additional_linked:N' puts the target's linked partners (the actor's links
          // first, then others in caster order) before the HP order (Chain Signal priority)
          if (/^additional(_linked)?:\d+$/.test(sel)) {
            const n = +sel.split(':')[1], tid = env.target && env.target.id;
            let pool = enemiesOf(a).filter(x => x.id !== tid).sort((x, y) => hpPct(x) - hpPct(y) || x.order - y.order);
            if (sel.startsWith('additional_linked') && tid && ctx.linksOf) { const pref = ctx.linksOf(tid).sort((x, y) => (x.caster === a.id ? 0 : 1) - (y.caster === a.id ? 0 : 1)).map(l => l.partner);
              const first = []; for (const p of pref) { const x = pool.find(y => y.id === p); if (x && !first.includes(x)) first.push(x); } pool = first.concat(pool.filter(x => !first.includes(x))); }
            return pool.slice(0, n);
          }
          throw new Error('unknown selector ' + sel);

      }
    }
    // one attack hit's Attack coefficient: the same rule as actions.hitCoefPm (basic → profile; explicit coef_pm; magnitude key)
    const hitCoef = h => h.basic ? P.basic_attack.coef_pm : h.coef_pm != null ? h.coef_pm : P.magnitudes_pm[h.magnitude];
    const perUnitCoef = (o, env) => o.per_unit ? o.per_unit.coef_pm * Math.min(env.spent || 0, o.per_unit.max == null ? Infinity : o.per_unit.max) : 0; // per gross unit spent (R10)
    const coefOf = o => { const c = o.coef_pm != null ? o.coef_pm : P.magnitudes_pm[o.magnitude] != null ? P.magnitudes_pm[o.magnitude] : P.lab.magnitudes_pm[o.magnitude]; if (!Number.isSafeInteger(c)) throw new Error('unknown magnitude ' + o.magnitude); return c; };
    // the effect instances a staged choice selected for status requirement `req` (still live and on the chosen holder)
    const chosenFx = (env, req) => ((env.choice && env.choice.status) || []).filter(x => x.req === req).map(x => FX().byIid(x.iid)).filter(e => e && !e.removed && ctx.byId[e.holder].alive);
    const fromEv = (o, env) => Math.floor(((env.ev && env.ev[o.field]) || 0) * (o.bp || 10000) / 10000);
    function runOps(list, env) {
      for (const o of list || []) {
        const a = env.actor; if (!a.alive && o.op !== 'recoil') return;
        // staged choice gates (4C-A2): an op runs only in its chosen mode / when its effect was chosen
        if (o.mode && !(env.choice && env.choice.mode === o.mode)) continue;
        if (o.effect && !(env.choice && (env.choice.effects || []).includes(o.effect))) continue;
        // hit-evidence gate (4C-A7, R9 / Q3): if_hit = { landed: true, marked: true } → only when the action's FIRST hit landed
        // (Barrier / shield prevention still landed) and its target was marked before that hit; a miss → no linked effect
        if (o.if_hit) { const h = (env.hits || [])[0]; if (!h || (o.if_hit.landed && !h.landed) || (o.if_hit.marked && !h.marked)) continue; }
        const to = () => select(o.to, env).filter(x => x && x.alive);
        switch (o.op) {
          case 'attack': attack(a, o.to ? to().map(id) : (env.targets || []).map(id), o.hits.map(h => ({ coefPm: hitCoef(h), type: h.basic ? P.basic_attack.damage_type : h.type, stat: h.stat, penBp: h.pen_bp, critBonusBp: h.crit_bonus_bp,
            defPm: h.def_pm, perUnit: h.per_unit, flat: h.flat, bonus: h.bonus, penBonus: h.pen_bonus, critBonus: h.crit_bonus, reliable: !!h.reliable, consumptionBp: h.consumption_bp })), { action: env.action, called: env.called, source: env.source, onHit: o.on_hit, env }); break;
          // variance (D-064): coefficient damage / recoil / heal roll; amounts taken from a resolved event field never roll
          // from_hit: an EXACT share of the action's first hit's resolved raw (no second variance roll, D-064) — splash / recoil
          // derived from the main packet; Detonation's full formula (Q13) is confirmed at the checkpoint
          case 'damage': if (o.from_hit) { const h = (env.hits || [])[0]; if (h && h.landed) for (const t of (o.to === 'self' ? [a] : to())) statusDamage(a.id, t, Math.floor(h.raw_milli * o.from_hit / 10000), o.type || 'physical', { source: o.source || 'splash' }); break; }
            for (const t of to()) statusDamage(a.id, t, o.field ? fromEv(o, env) * 1000 : dmg.rawMilli(coefOf(o), a.atk, [10000 + FX().strongest(a, 'strength')]), o.type || 'physical', { source: o.source || 'splash', vary: !o.field }); break;
          case 'recoil': statusDamage(a.id, a, dmg.rawMilli(coefOf(o), a.atk, [10000 + FX().strongest(a, 'strength')].concat(multBps(a, 'recoil_mult', { target: a }))), o.type || 'physical', { source: 'recoil', vary: true }); break;
          case 'heal': for (const t of to()) { const r = heal(a.id, t, o.field ? fromEv(o, env) * 1000 : dmg.rawMilli(coefOf(o) + perUnitCoef(o, env), a.atk, [10000 + FX().strongest(a, 'strength')]), Object.assign({ source: o.source || env.source || 'chosen', vary: !o.field }, o.bonus ? { bonus: o.bonus } : {}, o.kind ? { kind: o.kind } : {})); if (o.save_as) env[o.save_as] = (env[o.save_as] || 0) + r.actual; } break;
          // D-068 (owner, 2026-12-10): a percentage of MISSING HP is exact — no variance roll, no draw (normal modifiers / cap / rounding)
          case 'heal_missing': for (const t of to()) { const r = heal(a.id, t, Math.floor((t.maxHp - t.hp) * o.bp / 10000) * 1000, { source: env.source || 'chosen' }); if (o.save_as) env[o.save_as] = (env[o.save_as] || 0) + r.actual; } break; // save_as: the ACTUAL heal for a later exact component (Survival Surge)
          case 'shield': for (const t of to()) shieldGain(a.id, t, o.field ? fromEv(o, env) : Math.round(dmg.rawMilli(coefOf(o) + perUnitCoef(o, env), a.atk, [10000 + FX().strongest(a, 'strength')]) / 1000), { source: env.source }); break;
          case 'barrier': for (const t of to()) FX().apply(t, 'barrier', { owner: a.id, source: env.action, charges: o.charges || 1 }); break;
          case 'status': for (const t of to()) FX().apply(t, o.kind, { owner: a.id, source: env.action || env.source, coefPm: o.coef_pm != null ? o.coef_pm : o.magnitude ? P.magnitudes_pm[o.magnitude] : (P.statuses[o.kind] && P.statuses[o.kind].coef_pm), stacks: o.stacks, duration: o.duration, bp: o.bp, type: o.type, charges: o.charges, pulses: o.pulses, via: env.source || null, data: o.kind === 'interception' ? { protector: a.id } : o.kind === 'taunt' ? { taunter: a.id } : o.data }); break;
          case 'cleanse': for (const t of to()) FX().cleanse(t, o.n || 1, o.category ? FX().CATEGORY[o.category] : null, { by: a.id, action: env.action || null }); break; // category (4C-A4): decay / corrosion / control / damaging / timed
          case 'dispel': for (const t of to()) FX().dispel(t, o.n || 1, o.category ? FX().CATEGORY[o.category] : null, { by: a.id, action: env.action || null }); break;
          case 'consume_harmful': for (const t of to()) { const r = FX().consumeHarmful(t, o.n || 3, a.id); env.consumed = (env.consumed || 0) + r.units; env.consumedInstances = (env.consumedInstances || 0) + r.instances.length; } break; // Feast (R3 / Q10)
          case 'extend': for (const t of to()) for (const e of FX().find(t, o.kind)) FX().extend(e, o.units || P.statuses.extend_duration); break;
          case 'copy': if (o.chosen) { for (const e of chosenFx(env, o.chosen)) { const src = ctx.byId[e.holder]; const dests = select(o.to || 'all_enemies', env).filter(x => x.alive && x !== src).slice(0, o.count || P.statuses.spread_targets);
              for (const d of dests) FX().copy(e, d, a.id, { potencyBp: o.potency_bp, durationBp: o.duration_bp, stacksBp: o.stacks_bp }); } break; }
            { const src = select(o.from || 'target', env)[0]; if (!src) break; const e = FX().find(src, o.kind)[0]; if (!e) break;
            const dests = select(o.to || 'all_enemies', env).filter(x => x.alive && x !== src).slice(0, o.count || P.statuses.spread_targets);
            for (const d of dests) FX().copy(e, d, a.id, { potencyBp: o.potency_bp, durationBp: o.duration_bp, stacksBp: o.stacks_bp }); break; }
          case 'transfer': if (o.chosen) { const dst = select(o.to || 'target', env)[0]; if (dst) for (const e of chosenFx(env, o.chosen)) FX().transfer(e, dst, { ratioBp: o.ratio_bp, potencyBp: o.potency_bp, durationBp: o.duration_bp, initiator: a.id }); break; }
            { const src = select(o.from || 'self', env)[0], dst = select(o.to || 'target', env)[0]; if (!src || !dst) break; const e = FX().find(src, o.kind)[0]; if (e) FX().transfer(e, dst, { ratioBp: o.ratio_bp, potencyBp: o.potency_bp, durationBp: o.duration_bp, initiator: a.id }); break; }
          case 'detonate': for (const t of to()) { const e = FX().find(t, o.kind)[0]; if (!e) continue;
            if (!FX().functional(e)) { FX().declineExhausted(e, null); continue; } // D-057: an exhausted effect is removed, never detonated
            if (FX().budget(e) <= 0) { ctx.emit('effect_skipped', { actor: a.id, target: t.id, status: e.kind, iid: e.iid, reason: 'no_budget' }); continue; } // nothing to release: no consumption
            const s = FX().consume(e, 'consume');
            const raw = Math.floor(s.budget * (o.bp || 10000) / 10000); ctx.emit('detonate', { actor: a.id, target: t.id, status: s.kind, iid: s.iid, budget: s.budget, released: raw });
            statusDamage(a.id, t, raw, e.type || (P.statuses[e.kind] && P.statuses[e.kind].type) || 'physical', { source: 'detonation', status: s.kind, iid: s.iid }); } break;
          case 'convert': for (const t of to()) { const e = FX().find(t, o.kind)[0]; if (e) FX().convert(e, o.into, { owner: a.id, ratioBp: o.ratio_bp }); } break;
          case 'resource': for (const t of to()) gainResource(t, o.name, o.gain, a.id); break;
          case 'spend': if (o.chosen) { const r = env.choice && env.choice.resource; env.spent = r ? spendResource(a, r.name, r.n) : 0; break; } env.spent = spendResource(a, o.name, o.up_to); break;
          case 'energy': for (const t of to()) ctx.gainEnergy(t, o.from_spent ? env.spent || 0 : o.gain, o.why || 'effect', a.id); break;
          // a transfer moves only what the source has after costs and the recipient can hold; the recipient's ACTUAL gain is also an
          // energy_gain (by = the source) so gain reactions see one event family (4C-A5; Hydration, High Octane); nothing for 0
          case 'energy_transfer': for (const t of to()) { const n = Math.min(o.n, a.energy, ctx.P.energy.max - t.energy); if (n > 0) { a.energy -= n; t.energy += n; t.stats.energyGained += n; ctx.emit('energy_transfer', { actor: a.id, target: t.id, amount: n }); ctx.emit('energy_gain', { actor: t.id, amount: n, energy: t.energy, why: 'transfer', by: a.id }); } } break;
          case 'gauge': for (const t of to()) ctx.hooks.shiftGauge(t.id, o.delta > 0 && env.source === 'chosen' ? o.delta * multBps(a, 'advance_mult', { target: t }).reduce((x, m) => x * m / 10000, 1) : o.delta, a.id, env.source || null); break; // Weightless: own active advances
          case 'call_basic': ctx.chain.enqueueCalled(a, select(o.ally || 'first_other_ally', env)[0], env.target || select('lowest_enemy', env)[0], env, { excludeControlled: !!o.exclude_controlled }); break;
          case 'extra_turn': for (const t of to()) ctx.chain.enqueueExtraTurn(t, env); break;
          // routine (R7): routine: 'offense' (on the target) | 'repair' (on the caster); potency snapshotted NOW (Attack incl. Strength, Q15).
          // (field `routine`, not `mode`: `mode` gates an op to a chosen choice mode)
          case 'routine': { const t = o.routine === 'repair' ? a : to()[0]; if (!t) break; ctx.installRoutine(a, { mode: o.routine || 'offense', target: t.id, type: o.type, activations: o.activations, raw: dmg.rawMilli(coefOf(o), a.atk, [10000 + FX().strongest(a, 'strength')]) }); break; }
          // link (R8): exactly two distinct living monsters of one side (normally from a staged choice role)
          case 'link': { const pair = to(); if (pair.length === 2 && pair[0] !== pair[1] && pair[0].side === pair[1].side) ctx.installLink(a, pair[0], pair[1], o.duration || 300); break; }
          default: throw new Error('unknown op ' + o.op);
        }
      }
    }
    /* ---------- resources (spec §4.4: 0..cap, overflow lost, events for positive change only) ---------- */
    const resCap = (a, name) => P.resources.cap + mods(a, 'resource_cap').filter(m => m.resource === name).reduce((x, m) => x + m.n, 0);
    // resource-keyed gauge rate (Acceleration +30 % while Momentum > 0, R12): re-evaluated whenever the actor's resources
    // change; a rate_change event only when the modifier switches (combatants without such modifiers are untouched)
    function refreshResourceRate(a) {
      for (const m of a.mods.filter(x => x.hook === 'gauge_rate')) {
        const on = holds(m.when, { self: a }), key = 'mod:' + m.id, cur = a.rateMods[key];
        if (on && cur !== m.bp) ctx.hooks.setRateMod(a.id, key, m.bp); else if (!on && cur != null) ctx.hooks.setRateMod(a.id, key, null);
      }
    }
    function gainResource(a, name, n, by) {
      if (!P.resources.names.includes(name)) throw new Error('unknown resource ' + name);
      const got = Math.max(0, Math.min(resCap(a, name) - a.res[name], n)); a.stats.resourceOverflow += n - got;
      if (got > 0) { a.res[name] += got; ctx.emit('resource_gain', { actor: by || a.id, target: a.id, resource: name, amount: got, overflow: n - got, value: a.res[name] }); refreshResourceRate(a); }
      return got;
    }
    function spendResource(a, name, upTo) {
      const n = Math.min(a.res[name], upTo == null ? P.resources.default_spend : upTo === 'all' ? a.res[name] : upTo);
      if (n > 0) { a.res[name] -= n; ctx.emit('resource_spend', { actor: a.id, target: a.id, resource: name, amount: n, value: a.res[name] }); refreshResourceRate(a); }
      return n;
    }
    function transferResource(from, to, name, n) {
      const moved = Math.max(0, Math.min(n, from.res[name], resCap(to, name) - to.res[name]));
      if (moved > 0) { from.res[name] -= moved; to.res[name] += moved; ctx.emit('resource_transfer', { actor: from.id, target: to.id, resource: name, amount: moved }); refreshResourceRate(from); refreshResourceRate(to); }
      return moved;
    }
    return { holds, mods, addBp, addN, multBps, refreshResourceRate, statMods, attack, statusDamage, heal, shieldGain, shieldExpire, absorb, applyDamage, defeat, runOps, select, gainResource, spendResource, transferResource, shieldTotal, shieldCap, lowest, enemiesOf, alliesOf };
  }
  return { install, normalizeModifiers, HOOKS, CONDS };
});
