/* SnapMon PvE engine — core utilities (Phase 4A). Pure, deterministic, no I/O, no clocks, no Math.random.
   Loaded as a CommonJS module in Node and as a classic script in the WebView (attaches to globalThis.PVE.core).
   Contents: canonical JSON, string hashes (FNV-1a 32 + a second 32-bit lane → 64-bit fingerprints), a counter-based
   seeded RNG with independent named streams, a stable binary heap, and fixed-point time/gauge helpers. */
(function (root, factory) {
  'use strict';
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.core = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------- canonical JSON: object keys sorted recursively; used for hashes and records ---------- */
  function canonical(v) {
    if (v === null || typeof v !== 'object') {
      if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('canonical: non-finite number');
      if (typeof v === 'bigint') return JSON.stringify(v.toString());
      return JSON.stringify(v);
    }
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }

  /* ---------- hashes ---------- */
  // FNV-1a 32 over Unicode code points (same definition as the identity tooling)
  function fnv1a32(s, h = 0x811c9dc5) { for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  // second, independent lane (multiplicative + rotate) so a fingerprint is 64 bits
  function lane2(s, h = 0x9747b28c) { for (const ch of s) { h = Math.imul(h ^ ch.codePointAt(0), 0x5bd1e995) >>> 0; h = ((h << 13) | (h >>> 19)) >>> 0; } return h >>> 0; }
  const hex8 = n => (n >>> 0).toString(16).padStart(8, '0');
  class Fingerprint {
    constructor() { this.a = 0x811c9dc5; this.b = 0x9747b28c; this.n = 0; }
    update(str) { this.a = fnv1a32(str + '\n', this.a); this.b = lane2(str + '\n', this.b); this.n++; return this; }
    digest() { return hex8(this.a) + hex8(this.b); }
  }
  const hashString = s => hex8(fnv1a32(s)) + hex8(lane2(s));

  /* ---------- counter-based RNG with named streams ----------
     A draw is a pure function of (seed, stream, n): mix32(seed, stream hash, n). Streams never influence each other
     (e.g. AI choices cannot shift combat rolls), the whole state is { seed, counters }, and nothing depends on call
     sites outside the engine. */
  function fmix32(h) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
  class Rng {
    constructor(seed, counters) {
      if (!Number.isSafeInteger(seed) || seed < 0) throw new Error('RNG seed must be a non-negative safe integer');
      this.seed = seed; this.counters = Object.assign({}, counters || {}); this.draws = 0;
      this._lo = seed >>> 0; this._hi = Math.floor(seed / 4294967296) >>> 0;
    }
    u32(stream) {
      const n = this.counters[stream] || 0; this.counters[stream] = n + 1; this.draws++;
      let h = fmix32(this._lo ^ 0x9e3779b9);
      h = fmix32((h ^ this._hi) + 0x7f4a7c15 >>> 0);
      h = fmix32(h ^ fnv1a32(stream));
      h = fmix32((h + Math.imul(n >>> 0, 0x27d4eb2f)) >>> 0 ^ Math.floor(n / 4294967296));
      return h;
    }
    // integer in [0, n) without modulo bias beyond 2^-32 (u32 * n / 2^32 is exact in doubles for n < 2^21)
    below(stream, n) { if (!(n >= 1 && n <= 2097152 && Number.isInteger(n))) throw new Error('below: bad range'); return Math.floor(this.u32(stream) * n / 4294967296); }
    // true with probability chanceBp/10000; draws ONLY when 0 < chance < 100 % (reliable and impossible outcomes use no draw)
    chanceBp(stream, chanceBp) { if (chanceBp >= 10000) return true; if (chanceBp <= 0) return false; return this.below(stream, 10000) < chanceBp; }
    state() { return { seed: this.seed, counters: Object.assign({}, this.counters) }; }
  }

  /* ---------- stable binary min-heap ---------- */
  class Heap {
    constructor(cmp) { this.a = []; this.cmp = cmp; }
    get size() { return this.a.length; }
    push(x) { const a = this.a; a.push(x); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (this.cmp(a[i], a[p]) >= 0) break; [a[i], a[p]] = [a[p], a[i]]; i = p; } }
    peek() { return this.a[0]; }
    pop() {
      const a = this.a; if (!a.length) return undefined; const top = a[0], last = a.pop();
      if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && this.cmp(a[l], a[m]) < 0) m = l; if (r < a.length && this.cmp(a[r], a[m]) < 0) m = r;
        if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } }
      return top;
    }
    items() { return this.a.slice(); }
  }

  /* ---------- fixed-point time and gauge (D-002) ----------
     Simulated time t is an integer number of subticks (profile.time.subticks_per_unit per time unit, P0: 1000).
     Gauge is an integer number of points: GAUGE_SCALE points per gauge unit. Per subtick an actor gains
     baseSpeed × rate_bp points, where rate_bp = 10000 means 100 %. With SUB = 1000 this gives exactly
     "effective Speed / 100 gauge per time unit" when GAUGE_SCALE = 1e9 (spec §4.1). */
  const GAUGE_SCALE = 1e9;
  function timeConsts(profile) {
    const SUB = profile.time.subticks_per_unit;
    if (SUB !== 1000) throw new Error('P0 engine expects 1000 subticks per time unit (GAUGE_SCALE is tied to it)');
    return { SUB, THRESHOLD: profile.time.gauge_threshold * GAUGE_SCALE, GAUGE_SCALE };
  }
  // exact ceil(a / b) for non-negative safe integers (the float quotient is only a first guess, corrected exactly)
  function ceilDiv(a, b) {
    if (!(Number.isSafeInteger(a) && Number.isSafeInteger(b) && a >= 0 && b > 0)) throw new Error('ceilDiv: unsafe operands');
    let q = Math.floor(a / b);
    while (q * b < a) q++;
    while (q > 0 && (q - 1) * b >= a) q--;
    return q;
  }
  const units = (sub, SUB = 1000) => (sub / SUB).toFixed(3).replace(/\.?0+$/, '');

  return { canonical, fnv1a32, Fingerprint, hashString, Rng, Heap, GAUGE_SCALE, timeConsts, ceilDiv, units };
});
