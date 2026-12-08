#!/usr/bin/env node
// PvE engine diagnostics D1–D5 (Phase 4B). SYNTHETIC lab loadouts only: these numbers characterise the ENGINE (cost of
// roots, reaction volume, determinism), not game balance — the family/group registry (4C) does not exist yet.
//   node --expose-gc tools/pve/diagnostics.js [--seeds 1..60] [--json out.json]
// Wall-clock time and memory are measured here, outside the engine.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const E = require('../../src/pve/index.js');
const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
if (opt.child) { // D5 helper: print one fingerprint from a fresh process
  const sc = JSON.parse(opt.child), P = E.profile.resolve(require('../../content/pve/profiles/p0.json'));
  console.log(E.sim.run({ scenario: sc, profile: P, seed: Number(opt.seed), log: 'counters', policies: { A: 'random', B: 'random' } }).summary.fingerprint); process.exit(0);
}
const P = E.profile.resolve(JSON.parse(fs.readFileSync(path.join(__dirname, '../../content/pve/profiles/p0.json'), 'utf8')));
const [s0, s1] = String(opt.seeds || '1..60').split('..').map(Number);
const LOADOUT = {
  plain: { actions: [], passives: [] },
  status: { actions: ['lab.ember', 'lab.venom', 'lab.rend', 'lab.zap'], passives: ['lab.p.burn_splash'] },
  reactive: { actions: ['lab.mend', 'lab.ward', 'lab.hunt', 'lab.pack'], passives: ['lab.p.counter', 'lab.p.predatory', 'lab.p.safety_net', 'lab.p.gleam', 'lab.p.second_wind'] },
  control: { actions: ['lab.freeze', 'lab.stun', 'lab.silence', 'lab.taunt', 'lab.chill'], passives: [] },
};
const team = (n, l, extra) => Array.from({ length: n }, () => Object.assign({ actions: LOADOUT[l].actions, passives: LOADOUT[l].passives }, extra || {}));
const SCEN = [];
for (const l of Object.keys(LOADOUT)) for (const [a, b] of [[1, 1], [3, 3], [5, 5]]) SCEN.push({ id: `${l} ${a}v${b}`, loadout: l, teams: { A: team(a, l), B: team(b, l) } });
for (const l of ['plain', 'status', 'reactive']) SCEN.push({ id: `${l} 3v15`, loadout: l, teams: { A: team(3, l), B: team(15, l, { preset: 'swarm' }) } });
const tier = id => { const d = E.actions.REGISTRY[id]; return d.basic ? 'basic' : d.cost; };
const rows = [], t0all = Date.now();
const gc = () => { if (global.gc) global.gc(); };
gc(); const heap0 = process.memoryUsage().heapUsed;
for (const sc of SCEN) {
  const acc = { n: 0, units: 0, roots: {}, paidA: 0, paidB: 0, maxFan: 0, maxQueue: 0, maxPaidRoot: 0, skips: {}, events: 0, ms: 0, eGain: 0, eSpent: 0, eOver: 0, tiers: {}, actions: 0, basic: 0, maxWait: 0, minShare: Infinity, control: 0, actorUnits: 0, starving: 0, outcomes: {} };
  for (let s = s0; s <= s1; s++) {
    const t = process.hrtime.bigint(), r = E.sim.run({ scenario: sc, profile: P, seed: s, log: 'counters', policies: { A: 'random', B: 'random' } }); acc.ms += Number(process.hrtime.bigint() - t) / 1e6;
    const m = r.summary, u = Math.max(1, m.t / 1000); acc.n++; acc.units += u; acc.events += m.events; acc.outcomes[m.outcome.type] = (acc.outcomes[m.outcome.type] || 0) + 1;
    for (const [k, v] of Object.entries(m.rootsByKind)) acc.roots[k] = (acc.roots[k] || 0) + v;
    acc.paidA += m.chain.paid.A; acc.paidB += m.chain.paid.B; acc.maxFan = Math.max(acc.maxFan, m.chain.maxFanout); acc.maxQueue = Math.max(acc.maxQueue, m.chain.maxQueue);
    acc.maxPaidRoot = Math.max(acc.maxPaidRoot, m.chain.maxPaidPerRoot.A, m.chain.maxPaidPerRoot.B);
    for (const [k, v] of Object.entries(m.chain.skipped)) acc.skips[k] = (acc.skips[k] || 0) + v;
    const specs = [...sc.teams.A, ...sc.teams.B];
    m.actors.forEach((a, i) => {
      acc.eGain += a.energyGained; acc.eSpent += a.energySpent; acc.eOver += a.energyOverflow; acc.maxWait = Math.max(acc.maxWait, a.maxWait / 1000);
      for (const [id, c] of Object.entries(a.actions)) { acc.tiers[tier(id)] = (acc.tiers[tier(id)] || 0) + c; acc.actions += c; if (id === 'basic') acc.basic += c; }
      const speed = specs[i].preset ? 100 : 100, ideal = Math.floor(m.t / 1000 * speed / 10000);
      if (a.alive && ideal >= 3) acc.minShare = Math.min(acc.minShare, a.turns / ideal);
      acc.control += Object.values(a.controlTime).reduce((x, y) => x + y, 0) / 1000; acc.actorUnits += u;
      if (a.maxWait / 1000 > 300) acc.starving++;
    });
  }
  const per100 = x => +(100 * x / acc.units).toFixed(2);
  rows.push({ scenario: sc.id, battles: acc.n, outcomes: acc.outcomes, mean_units: +(acc.units / acc.n).toFixed(1),
    D1: { roots_per_100: Object.fromEntries(Object.entries(acc.roots).map(([k, v]) => [k, per100(v)])), paid_per_100: { A: per100(acc.paidA), B: per100(acc.paidB) }, max_fanout_per_root: acc.maxFan, max_queue: acc.maxQueue, max_paid_one_side_one_root: acc.maxPaidRoot, skipped: acc.skips },
    D2: { energy_gain_per_100: per100(acc.eGain), energy_spent_per_100: per100(acc.eSpent), energy_overflow_share: +(acc.eOver / Math.max(1, acc.eGain + acc.eOver)).toFixed(3), action_tiers: acc.tiers, basic_share: +(acc.basic / Math.max(1, acc.actions)).toFixed(3) },
    D3: { max_wait_units: acc.maxWait, min_turn_share_living: acc.minShare === Infinity ? null : +acc.minShare.toFixed(3), control_uptime_share: +(acc.control / acc.actorUnits).toFixed(4), actors_waiting_over_300: acc.starving },
    perf: { ms_per_battle: +(acc.ms / acc.n).toFixed(2), events_per_battle: Math.round(acc.events / acc.n) } });
}
// D4: logging levels and replay; D5: repeat and fresh-process reproducibility
const d45 = { battles: 0, logMismatch: 0, replayFail: 0, repeatMismatch: 0, processMismatch: 0 };
for (const sc of SCEN.filter(x => /3v3|3v15/.test(x.id))) for (let s = s0; s < s0 + 5; s++) {
  const f = E.sim.run({ scenario: sc, profile: P, seed: s, log: 'full', policies: { A: 'random', B: 'random' } });
  const su = E.sim.run({ scenario: sc, profile: P, seed: s, log: 'summary', policies: { A: 'random', B: 'random' } });
  const c = E.sim.run({ scenario: sc, profile: P, seed: s, log: 'counters', policies: { A: 'random', B: 'random' } });
  const again = E.sim.run({ scenario: sc, profile: P, seed: s, log: 'full', policies: { A: 'random', B: 'random' } });
  d45.battles++;
  if (f.summary.fingerprint !== su.summary.fingerprint || f.summary.fingerprint !== c.summary.fingerprint || JSON.stringify(f.summary.outcome) !== JSON.stringify(c.summary.outcome)) d45.logMismatch++;
  if (!E.sim.replay(f.record, P).ok) d45.replayFail++;
  if (JSON.stringify(f.battle.events()) !== JSON.stringify(again.battle.events())) d45.repeatMismatch++;
  if (s === s0) { const child = execFileSync(process.execPath, [__filename, '--child', JSON.stringify({ id: sc.id, teams: sc.teams }), '--seed', String(s)], { encoding: 'utf8' }).trim(); if (child !== c.summary.fingerprint) d45.processMismatch++; }
}
gc(); const heap1 = process.memoryUsage().heapUsed;
const out = { engine: E.battle.ENGINE_VERSION, profile: P.record, seeds: [s0, s1], rows, D4_D5: d45, total_seconds: +((Date.now() - t0all) / 1000).toFixed(1), heap_growth_mb: +((heap1 - heap0) / 1048576).toFixed(1) };
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(out, null, 2));
console.log(`engine ${out.engine} · profile ${P.record.id}@${P.record.version} · seeds ${s0}..${s1} · random vs random · SYNTHETIC loadouts`);
console.log('scenario         units  roots/100u (turn_start tick recovery)  paid/100u A|B  maxFan maxQ maxPaid  E gain/spent/100u  overflow  basic%  maxWait  minShare  ctrl%  ms/battle');
for (const r of rows) console.log(`${r.scenario.padEnd(16)} ${String(r.mean_units).padStart(6)}  ${String(r.D1.roots_per_100.turn_start || 0).padStart(10)} ${String(r.D1.roots_per_100.tick || 0).padStart(6)} ${String(r.D1.roots_per_100.recovery || 0).padStart(8)}       ${(r.D1.paid_per_100.A + '|' + r.D1.paid_per_100.B).padStart(12)}  ${String(r.D1.max_fanout_per_root).padStart(6)} ${String(r.D1.max_queue).padStart(4)} ${String(r.D1.max_paid_one_side_one_root).padStart(7)}  ${(r.D2.energy_gain_per_100 + '/' + r.D2.energy_spent_per_100).padStart(17)}  ${String(r.D2.energy_overflow_share).padStart(8)}  ${String((100 * r.D2.basic_share).toFixed(0)).padStart(5)}  ${String(r.D3.max_wait_units).padStart(7)}  ${String(r.D3.min_turn_share_living).padStart(8)}  ${String((100 * r.D3.control_uptime_share).toFixed(1)).padStart(5)}  ${String(r.perf.ms_per_battle).padStart(9)}`);
console.log(`D4/D5: ${d45.battles} battles × (full/summary/counters, replay, repeat, fresh process) → log mismatches ${d45.logMismatch}, replay failures ${d45.replayFail}, repeat mismatches ${d45.repeatMismatch}, cross-process mismatches ${d45.processMismatch}`);
console.log(`total ${out.total_seconds} s · heap growth over the whole run ${out.heap_growth_mb} MB ${global.gc ? '(after forced GC)' : '(run with node --expose-gc for a retention figure)'}`);
