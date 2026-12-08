#!/usr/bin/env node
// Side-bias report for the PvE engine (D-035 evidence). Runs mirror and asymmetric scenarios, each also with the two
// teams swapped, over the same seeds and policies, and prints win counts per side. It measures bias; it enforces nothing.
//   node tools/pve/bias-report.js [--engine <dir with index.js>] [--seeds 1..300] [--json out.json]
// --engine lets the same report run against an older engine checkout (e.g. a git worktree of commit 73dca32).
'use strict';
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
const engineDir = path.resolve(opt.engine || path.join(__dirname, '../../src/pve'));
const E = require(path.join(engineDir, 'index.js'));
const profileFile = path.resolve(opt.profile || path.join(engineDir, '../../content/pve/profiles/p0.json'));
const P = E.profile.resolve(JSON.parse(fs.readFileSync(profileFile, 'utf8')));
const [s0, s1] = String(opt.seeds || '1..300').split('..').map(Number);
const swap = sc => ({ id: sc.id + ' (swapped)', teams: { A: sc.teams.B, B: sc.teams.A } });
const B = E.scenarios.BUILTIN;
const close = { id: '2 sturdy vs 3', teams: { A: [{ mult_bp: { hp: 15000, attack: 12500 } }, { mult_bp: { hp: 15000, attack: 12500 } }], B: [{}, {}, {}] } }; // a near-even asymmetric matchup
const cases = [['2 sturdy vs 3', close], ['2 sturdy vs 3 swapped', swap(close)], ['duel', B.duel], ['2v2', B['2v2']], ['3v3', B['3v3']], ['3v3-lab', B['3v3-lab']], ['3v1-boss', B['3v1-boss']], ['3v1-boss swapped', swap(B['3v1-boss'])], ['5v10', B['5v10']], ['5v10 swapped', swap(B['5v10'])]];
const rows = [];
for (const pol of ['random', 'damage-first']) for (const [name, sc] of cases) {
  const c = { A: 0, B: 0, draw: 0, other: 0 };
  for (let s = s0; s <= s1; s++) { const r = E.sim.run({ scenario: sc, profile: P, seed: s, log: 'counters', policies: { A: pol, B: pol } }); const o = r.summary.outcome; if (o && o.type === 'win') c[o.winner]++; else if (o && o.type === 'draw') c.draw++; else c.other++; }
  const n = s1 - s0 + 1, pA = c.A / n, se = Math.sqrt(pA * (1 - pA) / n);
  rows.push({ policy: pol, scenario: name, A: c.A, B: c.B, draw: c.draw, other: c.other, A_pct: +(100 * pA).toFixed(1), ci95: +(196 * se).toFixed(1) });
}
console.log(`engine ${E.battle.ENGINE_VERSION} · profile ${P.record.id}@${P.record.version} · seeds ${s0}..${s1} · both sides use the same policy`);
console.log('policy        scenario              A wins  B wins  draws  other   A %  (±95 %)');
for (const r of rows) console.log(`${r.policy.padEnd(13)} ${r.scenario.padEnd(20)} ${String(r.A).padStart(6)} ${String(r.B).padStart(7)} ${String(r.draw).padStart(6)} ${String(r.other).padStart(6)} ${String(r.A_pct).padStart(5)}  ±${r.ci95}`);
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify({ engine: E.battle.ENGINE_VERSION, seeds: [s0, s1], rows }, null, 2));
