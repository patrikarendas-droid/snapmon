#!/usr/bin/env node
// Phase 4C-A cap experiments (D-084; review §4.3): bounded, reproducible sweeps on the REAL engine with test-only profile
// overrides (normal P0 caps stay unchanged). Measures computation, not balance. Desktop Node only — not phone evidence.
//   node tools/pve/cap-sweep.js [--quick] [--json out.json]
// Sections: Poison (bulk / incremental / distinct cohorts / mixed owners / Feast / battle + replay), Bleed (pool sizes,
// exactness of shares vs BigInt, safe-integer limits), Shock (pulse counts: events, variance draws, time), Relay delta
// networks (2 / 3 / 6 members, overlapping casters, both teams, 50 / 75 %), and a seeded whole-battle comparison.
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../src/pve/index.js');
const ROOT = path.join(__dirname, '../..');
const P0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'));
const args = process.argv.slice(2), QUICK = args.includes('--quick'), jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const ZERO = { variance: { damage_bp: 0, heal_bp: 0 }, hit: { crit_chance_bp: 0 } };
const deep = (a, b) => { const o = JSON.parse(JSON.stringify(a)); for (const k of Object.keys(b)) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? deep(o[k] || {}, b[k]) : b[k]; return o; };
const prof = o => E.profile.resolve(P0, o || null);
const now = () => Number(process.hrtime.bigint()) / 1e6;
const heap = () => process.memoryUsage().heapUsed / 1048576;
const out = { engine: E.battle.ENGINE_VERSION, profile: P0.id + '@' + P0.version, node: process.version, platform: process.platform + ' ' + process.arch, quick: QUICK, sections: {} };
const log = (...a) => console.log(...a);
function bench(fn) { if (global.gc) global.gc(); const h0 = heap(), t0 = now(); const r = fn(); return Object.assign({ ms: +(now() - t0).toFixed(1), heapMB: +(heap() - h0).toFixed(1) }, r); }
// a battle with nobody acting before t = 10 000 (Speed 1) and huge HP; the effect store is driven at a fixed time
function store(over, nB) {
  const slow = { stats: { speed: 1 }, mult_bp: { hp: 1000000 } };
  const b = E.battle.createBattle({ scenario: { id: 'sweep', teams: { A: [slow, slow, slow, slow], B: Array.from({ length: nB || 2 }, () => slow) } }, profile: prof(deep(ZERO, over || {})), seed: 1, log: 'counters' });
  const C = b._ctx; C.S.now = 1000; let pushes = 0; const push = C.push; C.push = it => { pushes++; return push(it); };
  return { b, C, pushes: () => pushes };
}

/* ---------- Poison ---------- */
{ const S = out.sections.poison = { note: 'stacks per target; max_stacks override (test-only); one owner unless stated', rows: [] };
  const sizes = QUICK ? [20, 1000, 10000] : [20, 100, 1000, 10000, 100000];
  for (const N of sizes) {
    const ov = { statuses: { poison: { max_stacks: N } } };
    const bulk = bench(() => { const s = store(ov); s.C.effects.apply(s.C.byId.B1, 'poison', { owner: 'A1', potency: 1000, stacks: N }); return { pushes: s.pushes(), stacks: s.C.effects.find(s.C.byId.B1, 'poison')[0].stacks.length }; });
    const inc = N > 30000 && QUICK ? null : bench(() => { const s = store(ov); for (let i = 0; i < N; i++) s.C.effects.apply(s.C.byId.B1, 'poison', { owner: 'A' + (1 + i % 4), potency: 1000 + (i % 7), stacks: 1 }); return { pushes: s.pushes(), events: s.b.summary().events }; });
    const feast = bench(() => { const s = store(ov); s.C.effects.apply(s.C.byId.B1, 'poison', { owner: 'A1', potency: 1000, stacks: N }); const r = s.C.effects.consumeHarmful(s.C.byId.B1, 3, 'A2'); return { consumed: r.units, left: s.C.effects.find(s.C.byId.B1, 'poison')[0].stacks.length }; });
    const coh = Math.min(N, QUICK ? 1000 : 3000), cohorts = bench(() => { const s = store(ov); const e0 = [];
      for (let i = 0; i < coh; i++) e0.push({ owner: 'A2', potency: 1000, dur: 60 + (i % 300) }); s.C.effects.apply(s.C.byId.B1, 'poison', { owner: 'A2', source: 'copy:x', stackList: e0, duration: 400 });
      return { distinctCohorts: s.C.effects.cohorts(s.C.effects.find(s.C.byId.B1, 'poison')[0]).length, pushes: s.pushes() }; });
    S.rows.push({ max_stacks: N, bulk, incremental4owners: inc, feast3: feast, carriedCohorts: Object.assign({ stacks: coh }, cohorts) });
    log(`poison ${N}: bulk ${bulk.ms} ms / ${bulk.pushes} pushes; incremental ${inc ? inc.ms + ' ms / ' + inc.pushes + ' pushes / ' + inc.events + ' events' : 'skipped'}; ${coh} carried → ${cohorts.distinctCohorts} cohorts ${cohorts.ms} ms; Feast ${feast.ms} ms`);
  }
  // whole battle with a high cap and replay: a stack-heavy duel decided by Poison
  const reg = Object.assign({}, E.actions.REGISTRY, { 'x.toxin': { id: 'x.toxin', name: 'x', slot: 'main', cost: 'free', cooldown: 'free', target: 'enemy', ops: [{ op: 'status', kind: 'poison', stacks: 50, to: 'target' }] } });
  for (const N of [20, 1000, 10000]) {
    const P = prof({ statuses: { poison: { max_stacks: N } } });
    const r = bench(() => { const x = E.sim.run({ scenario: { id: 'pz', teams: { A: [{ actions: ['x.toxin'] }], B: [{ mult_bp: { hp: 3000 } }] } }, profile: P, seed: 4, registry: reg, log: 'summary', policies: { A: 'damage-first', B: 'basic' } });
      const sc = E.sim.scripted(x.record.decisions), rp = E.sim.run({ scenario: x.record.scenario, profile: P, seed: 4, registry: reg, log: 'summary', policies: { A: sc, B: sc } }); // ONE script for both sides, as sim.replay
      return { outcome: x.summary.outcome.type + ':' + x.summary.outcome.winner, t: x.summary.units, events: x.summary.events, fingerprint: x.summary.fingerprint, replayEqual: rp.summary.fingerprint === x.summary.fingerprint, recordBytes: JSON.stringify(x.record).length }; });
    S.rows.push({ battle_max_stacks: N, battle: r }); log(`poison battle cap ${N}: ${r.outcome} at ${r.t}, ${r.events} events, ${r.ms} ms, replay ${r.replayEqual}, record ${r.recordBytes} B`);
  }
}

/* ---------- Bleed ---------- */
{ const S = out.sections.bleed = { note: 'pool in whole units; max_pool_hp_bp override; activations until removal; exactness vs BigInt', rows: [] };
  const LR = E.damage.largestRemainder;
  const bigLR = (total, w) => { const W = w.reduce((s, x) => s + BigInt(x), 0n), T = BigInt(total); const base = w.map(x => T * BigInt(x) / W); let left = T - base.reduce((s, x) => s + x, 0n);
    const rem = w.map((x, i) => T * BigInt(x) - base[i] * W), idx = w.map((_, i) => i).sort((a, b) => (rem[b] > rem[a] ? 1 : rem[b] < rem[a] ? -1 : a - b)); for (const i of idx) { if (left <= 0n) break; base[i]++; left--; } return base.map(Number); };
  for (const pool of [1000, 1e6, 1e9, 2 ** 40, 2 ** 48, 2 ** 53 + 2]) {
    const shares = [Math.floor(pool * 0.5), Math.floor(pool * 0.3)], w = [shares[0], shares[1], pool - shares[0] - shares[1]];
    const half = Math.floor(pool / 2), a = LR(half, w), x = bigLR(half, w), exact = JSON.stringify(a) === JSON.stringify(x), conserved = a.reduce((s, v) => s + v, 0) === half;
    let run = null;
    if (pool <= 2 ** 48) run = bench(() => { const s = store({ statuses: { bleed: { max_pool_hp_bp: 2000000000 } } }); // test-only cap: 200 000 × max HP (6e8) = 1.2e14 units
      try { s.C.effects.apply(s.C.byId.B1, 'bleed', { owner: 'A1', units: pool }); const e = s.C.effects.find(s.C.byId.B1, 'bleed')[0]; return { stored: e ? e.pool : 0, budgetSafe: Number.isSafeInteger(s.C.effects.budget(e)), activations: s.C.effects.inspect(e).sequence.length }; }
      catch (err) { return { error: err.message.slice(0, 80) }; } });
    S.rows.push({ pool, sharesExactVsBigInt: exact, conserved, safeTotalTimesWeight: Number.isSafeInteger(half * w[0]), store: run });
    log(`bleed pool ${pool}: shares exact ${exact}, conserved ${conserved}, total×weight safe ${Number.isSafeInteger(half * w[0])}; ${run ? JSON.stringify(run) : 'not stored (beyond 2^48)'}`);
  }
  // damage packet arithmetic: units × 1000 milli must stay a safe integer
  S.packetLimitUnits = Math.floor(Number.MAX_SAFE_INTEGER / 1000);
  log(`bleed: a packet of u units is u × 1000 milli → safe while u ≤ ${S.packetLimitUnits}`);
}

/* ---------- Shock ---------- */
{ const S = out.sections.shock = { note: 'ordinary pulses per application; max_pulses override (test-only); one 6-tick application on a big target', rows: [] };
  for (const pulses of [12, 13, 24, 48]) {
    const r = bench(() => { const b = E.battle.createBattle({ scenario: { id: 'sh', teams: { A: [{ stats: { speed: 1 } }], B: [{ stats: { speed: 1 }, mult_bp: { hp: 1000000 } }] },
      labEvents: [{ at: 1, op: 'status', actor: 'B1', kind: 'shock', owner: 'A1', params: { coefPm: P0.statuses.shock.coef_pm, pulses } }] }, profile: prof({ statuses: { shock: { max_pulses: 64 } } }), seed: 3, log: 'full' });
      b.advance(); const ev = b.events(); return { pulseDamageEvents: ev.filter(e => e.type === 'damage' && e.source === 'pulse').length, varianceDraws: (b.summary().rng.counters.variance || 0), events: ev.length }; });
    S.rows.push(Object.assign({ pulses }, r)); log(`shock ${pulses} pulses: ${r.pulseDamageEvents} pulse damage events, ${r.varianceDraws} variance draws, ${r.events} events, ${r.ms} ms`);
  }
}

/* ---------- Relay delta networks (test-local Relay shape; the passive itself is 4C-B) ---------- */
{ const S = out.sections.relay = { note: 'test-local Relay fixture: broadened trigger, delta-only applyDelta, deltaWouldChange no-op skip; finite Shock 144 000 milli into the first node', rows: [] };
  const X = E.effects.ELIGIBILITY;
  const relay = (id, bp) => ({ id, on: ['status_apply', 'status_refresh', 'status_stack'], when: (ev, o, ctx) => { if (!ev.delta) return null; const src = ctx.byId[ev.actor]; if (!src || src.side !== o.side) return null;
      const l = ctx.linkOf(o.id); if (!l || (l.a !== ev.target && l.b !== ev.target)) return null; const r = X[ev.status] && X[ev.status].relay; if (!r || (r === 'ally') !== (l.side === o.side)) return null; return { ev, partner: l.a === ev.target ? l.b : l.a }; },
    ready: (p, o, ctx) => ctx.effects.deltaWouldChange(ctx.byId[p.partner], p.ev.status, p.ev.delta, { owner: o.id, potencyBp: bp, durationBp: 5000 }),
    run: (p, o, ctx) => ctx.effects.applyDelta(ctx.byId[p.partner], p.ev.status, p.ev.delta, { owner: o.id, potencyBp: bp, durationBp: 5000, source: 'relay:' + p.ev.iid }) });
  const PAS = Object.assign({}, E.passives.LAB, { 'sw.relay50': relay('sw.relay50', 5000), 'sw.relay75': relay('sw.relay75', 7500) });
  function net(n, bp, linkSpec, bothTeams) {
    const pid = bp === 5000 ? 'sw.relay50' : 'sw.relay75', slow = { stats: { speed: 1 }, mult_bp: { hp: 1000000 } };
    const casters = Array.from({ length: Math.max(1, linkSpec.length) }, () => Object.assign({ passives: [pid] }, slow));
    const b = E.battle.createBattle({ scenario: { id: 'net', teams: { A: casters, B: Array.from({ length: n }, () => Object.assign({ passives: bothTeams ? [pid] : [] }, slow)) } }, profile: prof(ZERO), seed: 1, passives: PAS, log: 'full' });
    const C = b._ctx, by = C.byId, Sx = C.S; Sx.now = 10000;
    linkSpec.forEach(([x, y], i) => C.installLink(by['A' + (i + 1)], by['B' + x], by['B' + y], 300));
    if (bothTeams) C.installLink(by.B1, by.A1, by['A' + Math.min(2, casters.length)] || by.A1, 300);
    Sx.root = { id: 'Rs', kind: 'timer', t: Sx.now }; Sx.rootEvents = 0; Sx.pkt = []; C.chain.openBudgets(Sx.root);
    const fin = Array.from({ length: 6 }, () => [{ owner: 'A1', raw: [8000, 8000, 8000] }]);
    const t0 = now(); C.effects.apply(by.B1, 'shock', { owner: 'A1', source: 'lab', finite: fin, finDuration: 300 }); C.chain.flush(); C.chain.drain(); const ms = +(now() - t0).toFixed(2);
    const holders = C.actors.filter(a => a.side === 'B'), total = holders.reduce((t, h) => t + (C.effects.find(h, 'shock')[0] ? C.effects.budget(C.effects.find(h, 'shock')[0]) : 0), 0);
    const comps = holders.reduce((t, h) => t + (C.effects.find(h, 'shock')[0] ? C.effects.find(h, 'shock')[0].fin.reduce((u, pk) => u + pk.length, 0) : 0), 0);
    const ev = b.events(); Sx.root = null;
    return { members: n, links: linkSpec.length, potency_bp: bp, amplification: +(total / 144000).toFixed(3), paidA: C.chain.stats.paid.A, skipped: ev.filter(e => e.type === 'reaction_skip').length, storedEntries: comps, events: ev.length, ms };
  }
  const specs = [['2 members', 2, [[1, 2]]], ['3 members, chain', 3, [[1, 2], [2, 3]]], ['3 members, triangle (3 casters)', 3, [[1, 2], [2, 3], [3, 1]]], ['6 members, ring (6 casters)', 6, [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1]]],
    ['6 members, star + overlap (3 casters on 1–2)', 6, [[1, 2], [1, 2], [1, 2], [1, 3], [1, 4], [1, 5]]]];
  for (const [label, n, ls] of specs) for (const bp of [5000, 7500]) { const r = net(n, bp, ls, false); S.rows.push(Object.assign({ label }, r)); log(`relay ${label} @${bp / 100}%: ×${r.amplification}, paid ${r.paidA}, skipped ${r.skipped}, stored entries ${r.storedEntries}, ${r.ms} ms`); }
  const both = net(3, 7500, [[1, 2], [2, 3]], true); S.rows.push(Object.assign({ label: 'both teams linked' }, both)); log(`relay both teams @75%: ×${both.amplification}, paid ${both.paidA}`);
}

if (jsonOut) { fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1)); log('wrote ' + jsonOut); }
