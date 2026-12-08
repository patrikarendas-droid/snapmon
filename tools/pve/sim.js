#!/usr/bin/env node
// Headless PvE Combat Laboratory runner (Phase 4A). The engine is pure; this CLI only reads files, measures wall-clock
// time OUTSIDE the engine and writes results.
//   node tools/pve/sim.js --list
//   node tools/pve/sim.js --scenario duel --seed 7 [--policy A=damage-first,B=random] [--log full|summary|counters]
//                         [--profile content/pve/profiles/p0.json] [--override '{"hit":{"crit_chance_bp":0}}']
//                         [--events] [--timeline] [--out run.json] [--record replay.json]
//   node tools/pve/sim.js --scenario 3v3 --seeds 1..1000 [--csv out.csv]     batch: aggregate table
//   node tools/pve/sim.js --replay replay.json                               re-run a record and compare fingerprints
// A scenario may also be a path to a JSON file with { id, teams: { A: [...], B: [...] }, labEvents? }.
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../src/pve/index.js');
const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) { const a = args[i]; if (!a.startsWith('--')) continue; const k = a.slice(2); const v = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; opt[k] = v; }
const ROOT = path.join(__dirname, '..', '..');
const fail = m => { console.error('error: ' + m); process.exit(2); };
const now = () => Number(process.hrtime.bigint()) / 1e6;

if (opt.list) { for (const k of E.scenarios.names) console.log(k.padEnd(18) + E.scenarios.BUILTIN[k].note); console.log('policies: ' + Object.keys(E.sim.POLICIES).join(', ')); process.exit(0); }
const profile = E.profile.resolve(JSON.parse(fs.readFileSync(path.resolve(ROOT, opt.profile || 'content/pve/profiles/p0.json'), 'utf8')), opt.override ? JSON.parse(opt.override) : null);

if (opt.replay) {
  const rec = JSON.parse(fs.readFileSync(opt.replay, 'utf8'));
  const t0 = now(), r = E.sim.replay(rec, profile), ms = now() - t0;
  console.log(r.ok ? `REPLAY OK fingerprint ${r.fingerprint} (${ms.toFixed(1)} ms)` : `REPLAY MISMATCH ${r.error || ''} got ${r.fingerprint} expected ${r.expected}`);
  process.exit(r.ok ? 0 : 1);
}
const scName = opt.scenario || 'duel';
const scenario = E.scenarios.BUILTIN[scName] || (fs.existsSync(scName) ? JSON.parse(fs.readFileSync(scName, 'utf8')) : fail('unknown scenario ' + scName));
const policies = { A: 'damage-first', B: 'damage-first' };
if (typeof opt.policy === 'string') for (const kv of opt.policy.split(',')) { const [s, p] = kv.split('='); if (!['A', 'B'].includes(s) || !E.sim.POLICIES[p]) fail('bad --policy ' + kv); policies[s] = p; }
const log = typeof opt.log === 'string' ? opt.log : 'summary';

if (opt.seeds) {
  const m = String(opt.seeds).match(/^(\d+)\.\.(\d+)$/); if (!m) fail('--seeds a..b');
  const rows = [], agg = { A: 0, B: 0, draw: 0, stalemate: 0, unresolved: 0, error: 0 }; let ms = 0, sumT = 0;
  for (let s = +m[1]; s <= +m[2]; s++) {
    const t0 = now(), r = E.sim.run({ scenario, profile, seed: s, log: 'counters', policies }); ms += now() - t0;
    const o = r.summary.outcome || {}; const k = r.error ? 'error' : o.type === 'win' ? o.winner : o.type; agg[k]++; sumT += r.summary.t;
    rows.push([s, k, r.summary.units, r.summary.events, r.summary.roots, r.summary.fingerprint, ...r.summary.actors.map(a => a.turns)]);
  }
  const n = rows.length;
  console.log(`${scenario.id} × ${n} seeds  profile ${profile.record.id}@${profile.record.version} (${profile.record.hash})  policies A=${policies.A} B=${policies.B}`);
  console.log(`A wins ${agg.A}  B wins ${agg.B}  draws ${agg.draw}  stalemates ${agg.stalemate}  unresolved ${agg.unresolved}  errors ${agg.error}`);
  console.log(`mean simulated duration ${(sumT / n / 1000).toFixed(1)} units · wall-clock ${ms.toFixed(0)} ms total, ${(ms / n).toFixed(2)} ms/battle (measured outside the engine)`);
  if (opt.csv) { fs.writeFileSync(opt.csv, ['seed,result,units,events,roots,fingerprint,' + rows[0].slice(6).map((_, i) => 'turns_' + i).join(','), ...rows.map(r => r.join(','))].join('\n') + '\n'); console.log('wrote ' + opt.csv); }
  process.exit(agg.error ? 1 : 0);
}

const seed = opt.seed != null ? Number(opt.seed) : 1;
const t0 = now(), r = E.sim.run({ scenario, profile, seed, log: opt.events ? 'full' : log, policies }), ms = now() - t0;
const s = r.summary;
if (opt.events) for (const e of r.battle.events()) { const { seq, t, type, root, ...rest } = e; console.log(`${String(seq).padStart(5)} t=${E.core.units(t).padStart(8)} ${String(root || '-').padEnd(6)} ${type.padEnd(17)} ${JSON.stringify(rest)}`); }
console.log(`${scenario.id} seed ${seed}: ${s.outcome ? s.outcome.type + (s.outcome.winner ? ' ' + s.outcome.winner : '') + (s.outcome.reason ? ' (' + s.outcome.reason + ')' : '') : 'no outcome'}${r.error ? ' ERROR ' + r.error : ''}`);
console.log(`simulated ${s.units} units · ${s.events} events · ${s.roots} roots · rng draws ${s.rngDraws} · fingerprint ${s.fingerprint} · wall-clock ${ms.toFixed(1)} ms (outside the engine)`);
console.log('actor  hp/max      turns  maxWait  dealt  taken  hits miss crit  E+  E-  Eoverflow');
for (const a of s.actors) console.log(`${a.id.padEnd(6)} ${(a.hp + '/' + a.maxHp).padEnd(11)} ${String(a.turns).padStart(5)} ${E.core.units(a.maxWait).padStart(8)} ${String(a.damageDealt).padStart(6)} ${String(a.damageTaken).padStart(6)} ${String(a.hits).padStart(5)} ${String(a.misses).padStart(4)} ${String(a.crits).padStart(4)} ${String(a.energyGained).padStart(3)} ${String(a.energySpent).padStart(3)} ${String(a.energyOverflow).padStart(9)}`);
if (opt.timeline && !s.outcome) console.log('timeline: ' + JSON.stringify(r.battle.timeline()));
if (opt.out) { fs.writeFileSync(opt.out, JSON.stringify(Object.assign({ wallclock_ms: +ms.toFixed(2) }, s), null, 2)); console.log('wrote ' + opt.out); }
if (opt.record) { fs.writeFileSync(opt.record, JSON.stringify(r.record, null, 1)); console.log('wrote ' + opt.record); }
process.exit(r.error || (s.outcome && s.outcome.type === 'unresolved') ? 1 : 0);
