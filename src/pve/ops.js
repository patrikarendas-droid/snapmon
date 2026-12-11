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
  function install(ctx) {
    const { P, S, rng } = ctx, FX = () => ctx.effects;
    const id = a => (a && a.id) || a;
    const enemiesOf = a => ctx.actors.filter(x => x.side !== a.side && x.alive);
    const alliesOf = (a, self) => ctx.actors.filter(x => x.side === a.side && x.alive && (self || x !== a));
    const hpPct = a => a.hp * 1000000 / a.maxHp;
    const lowest = list => list.slice().sort((x, y) => hpPct(x) - hpPct(y) || x.order - y.order)[0] || null;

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
    function consumptionBp(a) { // Corrosion raises shield-point consumption (a primary-identity trait value may replace it, D-014; set via actor traits)
      return FX().has(a, 'corrosion') ? (a.traits.corrosion_shield_bp || P.buffs.corrosion_shield_mult_bp) : 10000;
    }
    function shieldGain(ownerId, target, points, info) {
      if (!target.alive || points <= 0) return { actual: 0, overflow: 0 };
      const room = Math.max(0, shieldCap(target) - shieldTotal(target)), actual = Math.min(room, points), overflow = points - actual;
      if (actual > 0) {
        const g = { gid: 'G' + (++S.shieldSeq), n: S.shieldSeq, owner: ownerId, points: actual, effBp: (info && info.effBp) || 10000, expiresAt: S.now + P.protection.shield_lifetime * ctx.SUB };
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
    function absorb(target, amount, attackerId) {
      if (!target.shields.length || amount <= 0) return { left: amount, absorbed: 0 };
      const cons = consumptionBp(target); let left = amount; const grants = [], broken = [];
      for (const g of target.shields) {
        if (left <= 0) break;
        const effCons = Math.max(1, Math.round(cons * 10000 / g.effBp)); // per-grant efficiency (e.g. 11500 → consumption / 1.15)
        const capacity = Math.floor(g.points * 10000 / effCons);
        let block, used;
        if (left >= capacity) { block = capacity; used = g.points; broken.push(g); } else { block = left; used = core.ceilDiv(block * effCons, 10000); }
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
      const ab = absorb(target, left, id(source)); left = ab.left;
      const actual = Math.min(target.hp, left);
      if (actual > 0) {
        target.hp -= actual; target.stats.damageTaken += actual; if (source && ctx.byId[id(source)]) ctx.byId[id(source)].stats.damageDealt += actual;
        ctx.emit('damage', Object.assign({ actor: id(source) || null, target: target.id }, f.attack ? { attack: f.attack, hit: f.hit } : {}, {
          damage_type: f.type, direct: !!f.direct, source: f.source, marked: f.marked }, f.status ? { status: f.status, iid: f.iid } : {}, f.raw_milli != null ? { raw_milli: f.raw_milli } : {}, f.pen_bp != null ? { pen_bp: f.pen_bp } : {},
          { amount, absorbed: ab.absorbed, actual, overkill: left - actual, hp: target.hp }, f.crit != null ? { crit: f.crit } : {}, f.pulse != null ? { pulse: f.pulse } : {}, f.variance_bp != null ? { variance_bp: f.variance_bp } : {}));
      }
      if (target.hp === 0 && target.alive) defeat(target, id(source), f.attack);
      return { actual, absorbed: ab.absorbed };
    }
    function defeat(t, by, attack) {
      t.alive = false; t.ver++; t.readyAt = null;
      ctx.emit('defeat', Object.assign({ actor: t.id, by: by || null }, attack ? { attack } : {}, { marks: FX().live(t).filter(e => e.kind === 'hunt' || e.kind === 'target').map(e => ({ kind: e.kind, owner: e.owner })) }));
      FX().clearOnDefeat(t);
      if (t.shields.length) { t.shields = []; }
    }
    function typeMults(target, type) {
      const out = []; const r = FX().strongest(target, 'resist', type); if (r) out.push(10000 - r);
      if (target.traits.incoming_type_bp && target.traits.incoming_type_bp[type]) out.push(target.traits.incoming_type_bp[type]);
      return out;
    }
    function incomingMults(target, direct) {
      const out = Object.keys(target.incomingMods).sort().map(k => target.incomingMods[k]);
      const v = FX().strongest(target, 'vulnerability'); if (v) out.push(10000 + v);
      if (direct) { const g = FX().strongest(target, 'guard'); if (g) out.push(Math.max(0, 10000 - Math.round(g * (target.traits.guard_mult_bp || 10000) / 10000))); }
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
      const recv = []; const dec = FX().find(target, 'decay')[0]; if (dec) recv.push(dec.bp);
      const vBp = info && info.vary ? varianceBp('heal') : null; // rolled before the cap: overheal accounting uses the rolled amount
      const amount = dmg.healAmount({ rawMilli, varianceBp: vBp || 10000, doneBp, receivedBp: recv }).amount;
      const actual = Math.min(target.maxHp - target.hp, amount), excess = amount - actual;
      target.hp += actual; target.stats.healed += actual; target.stats.overheal += excess; if (src) src.stats.healingDone += actual;
      const inf = Object.assign({}, info || {}, vBp != null ? { raw_milli: rawMilli, variance_bp: vBp } : {}); delete inf.vary;
      if (actual > 0) ctx.emit('heal', Object.assign({ actor: sourceId, target: target.id, amount, actual, excess, hp: target.hp }, inf));
      if (excess > 0) ctx.emit('overheal', Object.assign({ actor: sourceId, target: target.id, excess }, inf)); // explicit even at full HP
      return { actual, excess };
    }
    /* ---------- direct attack (one attack action → one attempt, one packet per successful hit) ---------- */
    function attack(a, targets, hits, opts) {
      const attackId = 'K' + (++S.attackSeq);
      a.stats.attacks++;
      ctx.emit('attack_initiated', { actor: a.id, action: opts.action || null, attack: attackId, called: !!opts.called }); // D-032
      let empowered = false;
      for (const tid of targets) hits.forEach((h, hi) => {
        let t = ctx.byId[tid];
        if (!t.alive) { ctx.emit('effect_skipped', { actor: a.id, target: tid, attack: attackId, hit: hi, reason: 'target_defeated' }); return; }
        if (targets.length === 1) { // interception: one eligible direct single-target hit, once per hit, stable order
          const ic = FX().find(t, 'interception').find(e => e.charges > 0 && e.data && ctx.byId[e.data.protector] && ctx.byId[e.data.protector].alive && e.data.protector !== a.id && e.data.protector !== t.id);
          if (ic) { ic.charges--; ctx.emit('intercept', { actor: ic.data.protector, target: t.id, attacker: a.id, attack: attackId, hit: hi }); if (ic.charges <= 0) FX().remove(ic, 'consume'); t = ctx.byId[ic.data.protector]; }
        }
        const ma = statMods(a), mt = statMods(t), acc = ma.accuracyBp, eva = mt.evasionBp;
        const chance = dmg.hitChanceBp(acc, eva, P.hit.min_hit_bp, P.hit.max_hit_bp);
        if (!rng.chanceBp('combat', chance)) { a.stats.misses++; ctx.emit('avoided', { actor: a.id, target: t.id, attack: attackId, hit: hi, chance_bp: chance }); return; }
        const crit = rng.chanceBp('combat', ma.critBp + (h.critBonusBp || 0));
        a.stats.hits++; if (crit) a.stats.crits++;
        // one roll per successful hit and target (D-064), before Barrier / Shield / HP; mixed type components of the hit share it
        const vBp = (h.coefPm > 0 || FX().find(a, 'empowerment').length) ? varianceBp('damage') : 10000;
        ctx.emit('hit', { actor: a.id, target: t.id, attack: attackId, hit: hi, crit, called: !!opts.called, chance_bp: chance, variance_bp: vBp });
        if (crit) ctx.emit('critical_hit', { actor: a.id, target: t.id, attack: attackId, hit: hi });
        const comps = [{ coefPm: h.coefPm, stat: h.stat === 'defense' ? a.def : a.atk, statBp: h.stat === 'defense' ? ma.defenseBp : ma.attackBp, typeBp: typeMults(t, h.type) }];
        const emp = !empowered && FX().find(a, 'empowerment')[0];
        if (emp) { empowered = true; const et = emp.type || h.type; comps.push({ coefPm: emp.bp, stat: a.atk, statBp: ma.attackBp, typeBp: typeMults(t, et) }); FX().remove(emp, 'consume'); }
        const outMult = []; if (a.traits.corrosion_out_bp && FX().has(a, 'corrosion') && !a.shields.length) outMult.push(a.traits.corrosion_out_bp);
        const q = dmg.directPacket({ components: comps, outgoingBp: Object.keys(a.outgoingMods).sort().map(k => a.outgoingMods[k]), outMultBp: outMult,
          critMultBp: crit ? P.hit.crit_mult_bp + (a.traits.crit_mult_bonus_bp || 0) : 10000, varianceBp: vBp, incomingBp: incomingMults(t, true),
          defense: t.def, defBp: mt.defenseBp, defenseConstant: P.damage.defense_constant, penetrationBp: [h.penBp || 0], minPositive: P.damage.min_positive_damage });
        const r = applyDamage(a, t, q.amount, { type: h.type, direct: true, attack: attackId, hit: hi, crit, source: opts.called ? 'called' : opts.source || 'chosen', raw_milli: q.rawMilli, pen_bp: q.penBp, variance_bp: vBp });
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
        default: throw new Error('unknown selector ' + sel);
      }
    }
    // one attack hit's Attack coefficient: the same rule as actions.hitCoefPm (basic → profile; explicit coef_pm; magnitude key)
    const hitCoef = h => h.basic ? P.basic_attack.coef_pm : h.coef_pm != null ? h.coef_pm : P.magnitudes_pm[h.magnitude];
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
        const to = () => select(o.to, env).filter(x => x && x.alive);
        switch (o.op) {
          case 'attack': attack(a, o.to ? to().map(id) : (env.targets || []).map(id), o.hits.map(h => ({ coefPm: hitCoef(h), type: h.basic ? P.basic_attack.damage_type : h.type, stat: h.stat, penBp: h.pen_bp, critBonusBp: h.crit_bonus_bp })), { action: env.action, called: env.called, source: env.source, onHit: o.on_hit, env }); break;
          // variance (D-064): coefficient damage / recoil / heal roll; amounts taken from a resolved event field never roll
          case 'damage': for (const t of to()) statusDamage(a.id, t, o.field ? fromEv(o, env) * 1000 : dmg.rawMilli(coefOf(o), a.atk, [10000 + FX().strongest(a, 'strength')]), o.type || 'physical', { source: o.source || 'splash', vary: !o.field }); break;
          case 'recoil': statusDamage(a.id, a, dmg.rawMilli(coefOf(o), a.atk, [10000 + FX().strongest(a, 'strength')]), o.type || 'physical', { source: 'recoil', vary: true }); break;
          case 'heal': for (const t of to()) heal(a.id, t, o.field ? fromEv(o, env) * 1000 : dmg.rawMilli(coefOf(o), a.atk, [10000 + FX().strongest(a, 'strength')]), { source: o.source || env.source || 'chosen', vary: !o.field }); break;
          // D-068 (owner, 2026-12-10): a percentage of MISSING HP is exact — no variance roll, no draw (normal modifiers / cap / rounding)
          case 'heal_missing': for (const t of to()) heal(a.id, t, Math.floor((t.maxHp - t.hp) * o.bp / 10000) * 1000, { source: env.source || 'chosen' }); break;
          case 'shield': for (const t of to()) shieldGain(a.id, t, o.field ? fromEv(o, env) : Math.round(dmg.rawMilli(coefOf(o), a.atk, [10000 + FX().strongest(a, 'strength')]) / 1000), { source: env.source }); break;
          case 'barrier': for (const t of to()) FX().apply(t, 'barrier', { owner: a.id, source: env.action, charges: o.charges || 1 }); break;
          case 'status': for (const t of to()) FX().apply(t, o.kind, { owner: a.id, source: env.action || env.source, coefPm: o.coef_pm != null ? o.coef_pm : o.magnitude ? P.magnitudes_pm[o.magnitude] : (P.statuses[o.kind] && P.statuses[o.kind].coef_pm), stacks: o.stacks, duration: o.duration, bp: o.bp, type: o.type, charges: o.charges, pulses: o.pulses, data: o.kind === 'interception' ? { protector: a.id } : o.kind === 'taunt' ? { taunter: a.id } : o.data }); break;
          case 'cleanse': for (const t of to()) FX().cleanse(t, o.n || 1); break;
          case 'dispel': for (const t of to()) FX().dispel(t, o.n || 1); break;
          case 'extend': for (const t of to()) for (const e of FX().find(t, o.kind)) FX().extend(e, o.units || P.statuses.extend_duration); break;
          case 'copy': if (o.chosen) { for (const e of chosenFx(env, o.chosen)) { const src = ctx.byId[e.holder]; const dests = select(o.to || 'all_enemies', env).filter(x => x.alive && x !== src).slice(0, o.count || P.statuses.spread_targets);
              for (const d of dests) FX().copy(e, d, a.id, { potencyBp: o.potency_bp, durationBp: o.duration_bp, stacksBp: o.stacks_bp }); } break; }
            { const src = select(o.from || 'target', env)[0]; if (!src) break; const e = FX().find(src, o.kind)[0]; if (!e) break;
            const dests = select(o.to || 'all_enemies', env).filter(x => x.alive && x !== src).slice(0, o.count || P.statuses.spread_targets);
            for (const d of dests) FX().copy(e, d, a.id, { potencyBp: o.potency_bp, durationBp: o.duration_bp, stacksBp: o.stacks_bp }); break; }
          case 'transfer': if (o.chosen) { const dst = select(o.to || 'target', env)[0]; if (dst) for (const e of chosenFx(env, o.chosen)) FX().transfer(e, dst, { ratioBp: o.ratio_bp, potencyBp: o.potency_bp, durationBp: o.duration_bp }); break; }
            { const src = select(o.from || 'self', env)[0], dst = select(o.to || 'target', env)[0]; if (!src || !dst) break; const e = FX().find(src, o.kind)[0]; if (e) FX().transfer(e, dst, { ratioBp: o.ratio_bp, potencyBp: o.potency_bp, durationBp: o.duration_bp }); break; }
          case 'detonate': for (const t of to()) { const e = FX().find(t, o.kind)[0]; if (!e) continue;
            if (!FX().functional(e)) { FX().declineExhausted(e, null); continue; } // D-057: an exhausted effect is removed, never detonated
            if (FX().budget(e) <= 0) { ctx.emit('effect_skipped', { actor: a.id, target: t.id, status: e.kind, iid: e.iid, reason: 'no_budget' }); continue; } // nothing to release: no consumption
            const s = FX().consume(e, 'consume');
            const raw = Math.floor(s.budget * (o.bp || 10000) / 10000); ctx.emit('detonate', { actor: a.id, target: t.id, status: s.kind, iid: s.iid, budget: s.budget, released: raw });
            statusDamage(a.id, t, raw, e.type || (P.statuses[e.kind] && P.statuses[e.kind].type) || 'physical', { source: 'detonation', status: s.kind, iid: s.iid }); } break;
          case 'convert': for (const t of to()) { const e = FX().find(t, o.kind)[0]; if (e) FX().convert(e, o.into, { owner: a.id, ratioBp: o.ratio_bp }); } break;
          case 'resource': for (const t of to()) gainResource(t, o.name, o.gain, a.id); break;
          case 'spend': if (o.chosen) { const r = env.choice && env.choice.resource; env.spent = r ? spendResource(a, r.name, r.n) : 0; break; } env.spent = spendResource(a, o.name, o.up_to); break;
          case 'energy': for (const t of to()) ctx.gainEnergy(t, o.from_spent ? env.spent || 0 : o.gain, o.why || 'effect'); break;
          case 'energy_transfer': for (const t of to()) { const n = Math.min(o.n, a.energy, ctx.P.energy.max - t.energy); if (n > 0) { a.energy -= n; t.energy += n; ctx.emit('energy_transfer', { actor: a.id, target: t.id, amount: n }); } } break;
          case 'gauge': for (const t of to()) ctx.hooks.shiftGauge(t.id, o.delta, a.id); break;
          case 'call_basic': ctx.chain.enqueueCalled(a, select(o.ally || 'first_other_ally', env)[0], env.target || select('lowest_enemy', env)[0], env); break;
          case 'extra_turn': for (const t of to()) ctx.chain.enqueueExtraTurn(t, env); break;
          default: throw new Error('unknown op ' + o.op);
        }
      }
    }
    /* ---------- resources (spec §4.4: 0..cap, overflow lost, events for positive change only) ---------- */
    const resCap = (a, name) => P.resources.cap + ((a.traits.resource_cap || {})[name] || 0);
    function gainResource(a, name, n, by) {
      if (!P.resources.names.includes(name)) throw new Error('unknown resource ' + name);
      const got = Math.max(0, Math.min(resCap(a, name) - a.res[name], n)); a.stats.resourceOverflow += n - got;
      if (got > 0) { a.res[name] += got; ctx.emit('resource_gain', { actor: by || a.id, target: a.id, resource: name, amount: got, overflow: n - got, value: a.res[name] }); }
      return got;
    }
    function spendResource(a, name, upTo) {
      const n = Math.min(a.res[name], upTo == null ? P.resources.default_spend : upTo === 'all' ? a.res[name] : upTo);
      if (n > 0) { a.res[name] -= n; ctx.emit('resource_spend', { actor: a.id, target: a.id, resource: name, amount: n, value: a.res[name] }); }
      return n;
    }
    function transferResource(from, to, name, n) {
      const moved = Math.max(0, Math.min(n, from.res[name], resCap(to, name) - to.res[name]));
      if (moved > 0) { from.res[name] -= moved; to.res[name] += moved; ctx.emit('resource_transfer', { actor: from.id, target: to.id, resource: name, amount: moved }); }
      return moved;
    }
    return { statMods, attack, statusDamage, heal, shieldGain, shieldExpire, absorb, applyDamage, defeat, runOps, select, gainResource, spendResource, transferResource, shieldTotal, shieldCap, lowest, enemiesOf, alliesOf };
  }
  return { install };
});
