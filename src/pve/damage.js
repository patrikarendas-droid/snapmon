/* SnapMon PvE engine — damage and healing arithmetic (D-034 provisional formula, D-008 composition, D-009 rounding).
   Everything is an exact rational in BigInt; each packet is rounded ONCE, half up. Reviewed at the 4B gate; NOT balance.

   DIRECT HIT (one packet per successful hit):
     packet = Σ_components [ coef_pm/1000 × S × statBp/10000 × Π typeBp/10000 ]          (S = A or D of the attacker)
              × (10000 + Σ outgoing_bp)/10000 × Π outMult_bp/10000 × crit_bp/10000 × Π incoming_bp/10000
              × K / (K + D × defBp/10000 × (10000 − min(10000, Σ pen_bp))/10000)
     statBp = 10000 + Strength (or Fortification for Defense-scaled components); typeBp = per-type multipliers of the
     target (resistance, thematic weakness); incoming = type-independent target multipliers (Vulnerability, Guard,
     lab modifiers); defBp = 10000 + target Fortification. Minimum `minPositive` for a positive eligible packet.
   STATUS / NON-DIRECT PACKET (DoT ticks, pulses, splash, reflection, recoil, detonation):
     packet = raw_milli/1000 × Π typeBp/10000 × Π incoming_bp/10000 × K / (K + D × defBp/10000)     (no crit, no pen)
   HEALING:
     heal = raw_milli/1000 × (10000 + Σ done_bp)/10000 × Π received_bp/10000                          (Decay = 7000)
   VARIANCE (D-064): an eligible packet carries ONE multiplier varianceBp/10000 (uniform integer in [10000 − r, 10000 + r],
   drawn by the caller from the dedicated "variance" stream) inside the same exact product, before the single final
   rounding; the crit multiplier applies to the rolled value; minimum-positive rules apply afterwards as before. */
(function (root, factory) {
  'use strict';
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.damage = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const B = x => { if (!Number.isSafeInteger(x)) throw new Error('damage: non-integer input ' + x); return BigInt(x); };
  const roundHalfUp = (a, b) => (2n * a + b) / (2n * b);
  const prod = (list, start) => (list || []).reduce((p, m) => { if (m < 0) throw new Error('damage: negative multiplier'); return p * B(m); }, start);
  const pow = n => { let r = 1n; for (let i = 0; i < n; i++) r *= 10000n; return r; };

  // exact Σ components as a fraction num/den (den is a common power of 10)
  function componentsSum(components) {
    let maxTypes = 0; for (const c of components) maxTypes = Math.max(maxTypes, (c.typeBp || []).length);
    let num = 0n; const den = 1000n * 10000n * pow(maxTypes);
    for (const c of components) {
      const t = (c.typeBp || []).length;
      num += B(c.coefPm) * B(c.stat) * B(c.statBp == null ? 10000 : c.statBp) * prod(c.typeBp, 1n) * pow(maxTypes - t);
    }
    return { num, den };
  }
  /**
   * Direct-hit packet. q: { components:[{coefPm, stat, statBp?, typeBp?:[]}], outgoingBp?:[], outMultBp?:[], critMultBp?,
   *   incomingBp?:[], defense, defBp?, defenseConstant, penetrationBp?:[], minPositive? }
   */
  // q.exact (4C-A3): EXACT derived raw components [{ rawMilli, typeBp?:[] }] — amounts taken from resolved events or stored
  // budgets (Survival Surge's 50 % of the actual heal, Improvised Strike's 15 % of the current shield, a consumed status
  // budget). They join the same packet and take every multiplier EXCEPT the variance roll (D-064: never a second roll on
  // a resolved / derived amount); the coefficient components roll once as before. With no exact components the formula is
  // unchanged.
  function directPacket(q) {
    const c = componentsSum(q.components);
    const out = (q.outgoingBp || []).reduce((s, x) => s + x, 0);
    const pen = Math.min(10000, Math.max(0, (q.penetrationBp || []).reduce((s, x) => s + x, 0)));
    const K = B(q.defenseConstant), defBp = B(q.defBp == null ? 10000 : q.defBp);
    // raw = fresh × variance + exact, as one exact fraction (exact parts on the same denominator, one unit of variance = 10000)
    let rawNum = c.num * B(q.varianceBp || 10000), rawDen = c.den * 10000n;
    for (const x of q.exact || []) {
      const t = (x.typeBp || []).length, xn = B(x.rawMilli) * prod(x.typeBp, 1n), xd = 1000n * pow(t);
      rawNum = rawNum * xd + xn * rawDen; rawDen = rawDen * xd;
    }
    let num = rawNum * B(Math.max(0, 10000 + out)) * prod(q.outMultBp, 1n) * B(q.critMultBp || 10000) * prod(q.incomingBp, 1n) * K * 100000000n;
    let den = rawDen * 10000n * pow((q.outMultBp || []).length) * 10000n * pow((q.incomingBp || []).length) * (K * 100000000n + B(q.defense) * defBp * B(10000 - pen));
    let amount = Number(roundHalfUp(num, den));
    const exactPos = (q.exact || []).some(x => x.rawMilli > 0);
    const positive = (c.num > 0n || exactPos) && 10000 + out > 0 && (q.outMultBp || []).every(m => m > 0) && (q.incomingBp || []).every(m => m > 0);
    if (positive && amount < (q.minPositive || 0)) amount = q.minPositive;
    const exactMilli = (q.exact || []).reduce((s, x) => s + x.rawMilli, 0);
    return { amount, rawMilli: Number(c.num * 1000n / c.den) + exactMilli, penBp: pen };
  }
  // status / non-direct packet from a raw amount in 1/1000 damage units
  function statusPacket(q) {
    const K = B(q.defenseConstant), defBp = B(q.defBp == null ? 10000 : q.defBp);
    const num = B(q.rawMilli) * B(q.varianceBp || 10000) * prod(q.typeBp, 1n) * prod(q.incomingBp, 1n) * K * 10000n;
    const den = 1000n * 10000n * pow((q.typeBp || []).length) * pow((q.incomingBp || []).length) * (K * 10000n + B(q.defense) * defBp);
    let amount = Number(roundHalfUp(num, den));
    if (q.rawMilli > 0 && amount < (q.minPositive || 0) && (q.typeBp || []).every(m => m > 0) && (q.incomingBp || []).every(m => m > 0)) amount = q.minPositive;
    return { amount };
  }
  function healAmount(q) {
    const done = (q.doneBp || []).reduce((s, x) => s + x, 0);
    const num = B(q.rawMilli) * B(q.varianceBp || 10000) * B(Math.max(0, 10000 + done)) * prod(q.receivedBp, 1n);
    const den = 1000n * 10000n * 10000n * pow((q.receivedBp || []).length);
    return { amount: Number(roundHalfUp(num, den)) };
  }
  // raw milli = coef_pm × stat × Π bp/10000, rounded half up to whole milli (sub-damage precision; documented)
  function rawMilli(coefPm, stat, bps) {
    const num = B(coefPm) * B(stat) * prod(bps, 1n), den = pow((bps || []).length);
    return Number(roundHalfUp(num, den));
  }
  // 4A-compatible single-component wrapper
  function directDamage(q) {
    const r = directPacket({ components: [{ coefPm: q.coefPm, stat: q.stat }], outgoingBp: q.outgoingBp, incomingBp: q.incomingBp, penetrationBp: q.penetrationBp,
      critMultBp: q.critMultBp, defense: q.defense, defenseConstant: q.defenseConstant, minPositive: q.minPositive });
    return { amount: r.amount, rawMilli: q.coefPm * q.stat, penBp: r.penBp };
  }
  const hitChanceBp = (accBp, evaBp, minBp, maxBp) => Math.max(minBp, Math.min(maxBp, accBp - evaBp));
  // integer largest-remainder allocation of `total` over weights (ties: earlier entry first) — D-009
  function largestRemainder(total, weights) {
    const W = weights.reduce((s, w) => s + w, 0); if (W <= 0) return weights.map(() => 0);
    const base = weights.map(w => Math.floor(total * w / W)), rem = weights.map((w, i) => total * w - base[i] * W);
    let left = total - base.reduce((s, x) => s + x, 0);
    const idx = weights.map((_, i) => i).sort((a, b) => rem[b] - rem[a] || a - b);
    for (const i of idx) { if (left <= 0) break; base[i]++; left--; }
    return base;
  }
  return { directPacket, statusPacket, healAmount, rawMilli, directDamage, hitChanceBp, roundHalfUp, largestRemainder };
});
