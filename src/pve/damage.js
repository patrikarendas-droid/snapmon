/* SnapMon PvE engine — provisional direct damage (D-034; reviewed at the 4B gate; NOT permanent balance).
     damage = roundHalfUp( coef_pm/1000 × S × (10000 + Σ out_bp)/10000 × Π (in_bp/10000) × crit_bp/10000
                           × K / (K + D × (10000 − min(10000, Σ pen_bp))/10000) ),  minimum `minPositive` when coef × S > 0
   S = the scaling stat (A for P0), D = the target's current Defense, K = profile.damage.defense_constant (200).
   Evaluated as ONE exact rational in BigInt and rounded once, so every runtime (Node, Android WebView) agrees. */
(function (root, factory) {
  'use strict';
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.damage = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const B = x => { if (!Number.isSafeInteger(x)) throw new Error('damage: non-integer input ' + x); return BigInt(x); };
  // a/b rounded half up (a, b ≥ 0, b > 0)
  const roundHalfUp = (a, b) => (2n * a + b) / (2n * b);
  /**
   * @param {object} q { coefPm, stat, defense, defenseConstant, outgoingBp: [], incomingBp: [], penetrationBp: [], critMultBp, minPositive }
   * @returns {{ amount:number, rawMilli:number, penBp:number, num:string, den:string }}
   */
  function directDamage(q) {
    const out = (q.outgoingBp || []).reduce((s, x) => s + x, 0);
    const pen = Math.min(10000, Math.max(0, (q.penetrationBp || []).reduce((s, x) => s + x, 0)));
    const ins = q.incomingBp || [];
    let num = B(q.coefPm) * B(q.stat) * B(10000 + out) * B(q.critMultBp || 10000) * B(q.defenseConstant) * 10000n;
    let den = 1000n * 10000n * 10000n * (B(q.defenseConstant) * 10000n + B(q.defense) * B(10000 - pen));
    for (const m of ins) { if (m < 0) throw new Error('damage: negative multiplier'); num *= B(m); den *= 10000n; }
    if (num < 0n) num = 0n;
    let amount = Number(roundHalfUp(num, den));
    const positive = q.coefPm > 0 && q.stat > 0 && 10000 + out > 0 && ins.every(m => m > 0);
    if (positive && amount < (q.minPositive || 0)) amount = q.minPositive;
    return { amount, rawMilli: q.coefPm * q.stat, penBp: pen, num: num.toString(), den: den.toString() };
  }
  // hit chance in bp, clamped (spec §4.2: clamp(accuracy − evasion, 5 %, 100 %))
  const hitChanceBp = (accBp, evaBp, minBp, maxBp) => Math.max(minBp, Math.min(maxBp, accBp - evaBp));
  return { directDamage, hitChanceBp, roundHalfUp };
});
