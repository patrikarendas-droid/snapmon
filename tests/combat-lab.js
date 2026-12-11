// Combat Laboratory (Phase 4E-1, developer-only) — model tests in Node: generated profile/expectation files in sync,
// synthetic presets, AI on the legal decision interface, playback pacing (D-045: normal → faster after 3 → compressed
// after 10 reactions), chain tracking and termination reason, log coverage, export + replay, the determinism check, and
// that presentation can never change the engine (same fingerprints with and without playback, frozen events).
// Usage: node tests/combat-lab.js
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const E = require('../src/pve/index.js'), M = require('../src/combat-lab/model.js'), X = require('../src/combat-lab/expected.js');
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const deepFreeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };

/* ---------- generated files ---------- */
ok(JSON.stringify(require('../src/pve/profile-p0.js')) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'))), 'src/pve/profile-p0.js carries exactly content/pve/profiles/p0.json');
for (const t of ['build-profile-js.js', 'lab-expected.js']) {
  let ok1 = true; try { execFileSync(process.execPath, [path.join(ROOT, 'tools/pve', t), '--check'], { stdio: 'pipe' }); } catch (e) { ok1 = false; }
  ok(ok1, `tools/pve/${t} --check: the generated file is up to date`);
}
ok(M.profile().record.hash === E.profile.resolve(JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8'))).record.hash, 'the lab resolves the same profile hash as Node tools');

/* ---------- presets: synthetic, finite, AI-legal ---------- */
const REG = E.actions.REGISTRY, PAS = E.passives.LAB;
ok(M.PRESETS.length >= 6 && M.PRESETS.length <= 8, `a manageable preset set (${M.PRESETS.length})`);
const allSpecs = M.PRESETS.flatMap(p => [...p.scenario.teams.A, ...p.scenario.teams.B]);
ok(allSpecs.every(s => (s.actions || []).every(a => REG[a] && REG[a].lab) && (s.passives || []).every(p => PAS[p])), 'every preset uses only synthetic lab.* fixture actions and lab.p.* passives (no registry abilities, no monsters)');
ok(M.PRESETS.every(p => p.scenario.id === 'lab-' + p.id && p.goal && p.title), 'every preset has an id, a title and a goal text');
const cover = { speed: allSpecs.some(s => s.mult_bp && s.mult_bp.speed), dot: ['lab.ember', 'lab.venom', 'lab.rend', 'lab.zap'].every(a => allSpecs.some(s => (s.actions || []).includes(a))),
  control: ['lab.stun', 'lab.freeze', 'lab.silence', 'lab.taunt'].every(a => allSpecs.some(s => (s.actions || []).includes(a))),
  defense: ['lab.mend', 'lab.ward', 'lab.barrier', 'lab.prism', 'lab.bodyguard'].every(a => allSpecs.some(s => (s.actions || []).includes(a))),
  prism: ['lab.p.predatory', 'lab.p.safety_net', 'lab.p.gleam'].every(p => allSpecs.some(s => (s.passives || []).includes(p))),
  boss: allSpecs.some(s => s.preset === 'boss'), swarm: M.presetById('swarm').scenario.teams.B.length >= 12, timeline: ['lab.haste', 'lab.chill', 'lab.push', 'lab.anchor'].every(a => allSpecs.some(s => (s.actions || []).includes(a))) };
ok(Object.values(cover).every(Boolean), 'presets cover basics, Speed + timeline manipulation, DoT + control, healing/shields/defence, the Prism Circuit chain, a boss and a swarm ' + JSON.stringify(cover));
for (const p of M.PRESETS) {
  let fine = true;
  for (const seed of [11, 12, 13]) { const s = M.createSession({ preset: p.id, seed, autoA: true }); const r = M.runAuto(s); if (r.error || s.st.status !== 'ended' || !['win', 'draw'].includes(s.st.outcome.type)) fine = false; }
  ok(fine, `${p.id}: AI vs AI (existing damage-first policy, legal decisions only) ends in a win/draw for seeds 11–13`);
}
{ const s = M.createSession({ preset: 'basics', seed: 3 });
  ok(s.st.status === 'decision' && s.st.request.actor[0] === 'A' && M.autoDecision(s) === null, 'team A waits for the player (no automatic decision); team B is decided by the AI');
  const fp = s.battle.fingerprint(), bad = M.decide(s, { action: 'lab.heavy', targets: ['A1'] });
  ok(!bad.ok && s.st.status === 'decision' && s.battle.fingerprint() === fp && !s.st.request.used.main, 'an illegal choice is refused by the engine and changes nothing (no slot used)');
  ok(s.st.request.slot === 'turn' && s.st.request.options.some(o => o.slot === 'main' && o.legal) && s.st.request.options.some(o => o.slot === 'quick'), 'D-046: the first request already offers Main and Quick Actions together'); }

/* ---------- presentation never changes the engine ---------- */
{ // the same decisions with the full presentation path (plan, tracker, log text on frozen events) vs a bare engine run
  const play = (present) => { const s = M.createSession({ preset: 'prism', seed: 4, autoA: true }); const fp = []; const ch = M.chainTracker();
    let k = 0; while (s.st.status === 'decision' && k++ < 10000) { M.decide(s, M.autoDecision(s)); const ev = M.takeNew(s); if (present) { deepFreeze(ev); const nm = M.namer(s.battle.view()); M.plan(ev, nm).forEach(b => b.events.forEach(e => { ch.feed(e); M.logLine(e, nm); })); } fp.push(s.battle.fingerprint()); }
    return { fp, events: s.battle.events().length, out: JSON.stringify(s.battle.summary().outcome) }; };
  const a = play(true), b = play(false);
  ok(JSON.stringify(a) === JSON.stringify(b), `presentation (planning, chain tracking, log text) reads frozen events only: identical per-decision fingerprints (${a.fp.length}), event counts and outcome`);
  const r = E.sim.run({ scenario: JSON.parse(JSON.stringify(M.presetById('prism').scenario)), profile: M.profile(), seed: 4, policies: { A: 'damage-first', B: 'damage-first' } });
  ok(r.summary.fingerprint === a.fp[a.fp.length - 1], 'the lab session gives exactly the fingerprint of tools/pve sim.run with the same policies and seed (same engine as Node)'); }

/* ---------- pacing ---------- */
{ const ev = [{ type: 'root_open', root: 'R1', t: 0, budget: { ceiling: 32, A: { base: 8, reserves: [] }, B: { base: 8, reserves: [] } } }];
  for (let i = 1; i <= 25; i++) ev.push({ type: 'reaction', root: 'R1', t: 0, actor: 'A1', def: 'lab.p.x', cost: 1, remaining: 8 - i }, { type: 'damage', root: 'R1', t: 0, actor: 'A1', target: 'B1', actual: 1, hp: 100 - i, damage_type: 'physical', direct: false, source: 'reaction' });
  ev.push({ type: 'reaction_skip', root: 'R1', t: 0, actor: 'A1', def: 'lab.p.x', reason: 'capacity', cost: 1, remaining: 0 }, { type: 'root_close', root: 'R1', t: 0, spentA: 25, spentB: 0, leftA: 0, leftB: 8 });
  deepFreeze(ev);
  const beats = M.plan(ev, id => id), P = M.PACE;
  const flat = beats.flatMap(b => b.events);
  ok(flat.length === ev.length && flat.every((e, i) => e === ev[i]), 'every event is in exactly one beat, in engine order');
  const reacBeat = beats.filter(b => b.lines && b.lines.some(l => l.cls === 'reaction'));
  ok(reacBeat.slice(0, 3).every(b => b.delay === P.base) && reacBeat.slice(3, 10).every(b => b.delay === P.fast), 'reactions 1–3 at normal pace, 4–10 faster');
  const comp = beats.filter(b => b.compressed);
  ok(comp.length === 2 && comp[0].compressed === 10 && comp[1].compressed === 5 && comp.every(b => b.delay === P.fast), 'beyond 10 reactions the chain is compressed: 10 per beat, remainder 5 (15 reactions after the 10th)');
  const ch = M.chainTracker(); for (const e of ev) ch.feed(e);
  ok(ch.ended && ch.ended.length === 25 && /team A ran out of Chain Capacity \(needed 1, had 0\)/.test(ch.ended.why), 'the chain tracker reports length 25 and why it ended (team A out of capacity)'); }
{ // real Prism chain in the engine: tracker length = reaction events of that root; termination reason from the engine's skip
  const s = M.createSession({ preset: 'prism', seed: 1 }); s.auto = { A: false, B: true };
  let best = null, n = 0; const ch = M.chainTracker();
  while (s.st.status === 'decision' && n++ < 400) {
    const r = s.st.request, v = s.battle.view(), me = v.actors.find(a => a.id === r.actor); let d;
    if (r.used && r.used.main) d = { end: true }; // D-050: a completed turn ends only through End Turn
    else if (r.actor === 'A1') { const mk = v.actors.find(a => a.side === 'B' && a.alive && a.effects.some(e => e.kind === 'hunt')); const act = me.hp < me.maxHp ? 'lab.mend' : !mk ? 'lab.hunt' : 'lab.strike'; const o = r.options.find(x => x.action === act && x.legal) || r.options[0]; d = { action: o.action, targets: act === 'lab.mend' ? ['A1'] : act === 'lab.strike' ? [mk.id] : o.targets[0] }; }
    else d = M.autoDecision(Object.assign(s, { auto: { A: r.actor[0] === 'A', B: true } }));
    s.auto = { A: false, B: true };
    M.decide(s, d);
    const ev = M.takeNew(s); let root = [];
    for (const e of ev) { ch.feed(e); if (e.type === 'root_open') root = []; root.push(e); if (e.type === 'root_close' && ch.ended && (!best || ch.ended.length > best.len)) best = { len: ch.ended.length, why: ch.ended.why, count: root.filter(x => x.type === 'reaction' || x.type === 'called_attack').length, skip: root.filter(x => x.type === 'reaction_skip').pop() }; }
  }
  ok(best && best.len >= 15 && best.len === best.count, `Prism Circuit preset (player marks, heals to full, strikes): a long finite chain of ${best && best.len} reactions; tracker length = engine reaction events`);
  ok(best && best.skip && best.skip.reason === 'capacity' && best.why.includes('ran out of Chain Capacity'), 'that chain ends because a team ran out of Chain Capacity, and the lab says so'); }

/* ---------- log text covers what the presets emit ---------- */
{ const BOOK = new Set(['battle_start', 'root_open', 'root_close', 'turn_batch', 'turn_order_skip', 'turn_end', 'action_resolved', 'status_tick', 'energy_gain', 'energy_spend', 'global_recovery', 'effects_cleared', 'critical_hit', 'lab_event', 'lab_event_skipped', 'extra_turn_end', 'gauge_resumed', 'effect_skipped', 'energy_transfer', 'resource_spend', 'resource_transfer']);
  const seen = new Set(), missing = new Set();
  for (const p of M.PRESETS) for (const seed of [1, 2, 3]) { const s = M.createSession({ preset: p.id, seed, autoA: true }); M.runAuto(s); const nm = M.namer(s.battle.view()); for (const e of s.battle.events()) { seen.add(e.type); if (!BOOK.has(e.type) && !M.logLine(e, nm)) missing.add(e.type); } }
  ok(missing.size === 0, `every non-bookkeeping event type the presets produce has a log line (${seen.size} types seen)` + (missing.size ? ': missing ' + [...missing].join(', ') : ''));
  const nm = id => id, L = e => M.logLine(e, nm).cls;
  ok(L({ type: 'attack_initiated', actor: 'A1' }) === 'attack' && L({ type: 'hit', target: 'B1', chance_bp: 9000 }) === 'hit' && L({ type: 'hit', target: 'B1', chance_bp: 9000, crit: true }) === 'crit' && L({ type: 'avoided', target: 'B1', chance_bp: 9000 }) === 'miss'
    && L({ type: 'damage', target: 'B1', actual: 3, hp: 1, damage_type: 'fire' }) === 'damage' && L({ type: 'heal', target: 'A1', actual: 2, hp: 5 }) === 'heal' && L({ type: 'overheal', target: 'A1', excess: 4 }) === 'overheal'
    && L({ type: 'shield_gain', target: 'A1', actual: 5, total: 5 }) === 'shield' && L({ type: 'status_apply', target: 'B1', status: 'burn' }) === 'status' && L({ type: 'reaction', actor: 'A1', def: 'x', cost: 1, remaining: 3 }) === 'reaction',
    'the log distinguishes attacks, hits, critical hits, misses, damage, healing, overheal, shields, statuses and reactions'); }

/* ---------- export, replay ---------- */
{ const s = M.createSession({ preset: 'dot', seed: 21, autoA: true }); M.runAuto(s);
  const x = JSON.parse(M.exportText(s));
  ok(x.diagnostics.synthetic === true && x.diagnostics.fingerprint === s.battle.fingerprint() && x.diagnostics.seed === 21 && x.replay.format === 'snapmon-pve-replay-4', 'export = compact diagnostics (synthetic, seed, fingerprint, chain stats) + the replay record');
  ok(M.verifyReplay(x.replay).ok, 'the exported replay reproduces in the existing engine replay (sim.replay)');
  const r = M.replaySession(x.replay); M.runAuto(r);
  ok(r.st.status === 'ended' && r.battle.fingerprint() === x.replay.fingerprint, '“Watch replay” re-runs the recorded decisions to the same fingerprint');
  const s2 = M.createSession({ preset: 'dot', seed: 21, autoA: true }); M.runAuto(s2);
  ok(s2.battle.fingerprint() === s.battle.fingerprint(), 'restart with the same seed and the same decisions gives the same battle'); }

{ // flexible order in the lab: a Quick spark pays for heavy; End Turn is recorded and replayed
  const s = M.createSession({ preset: 'basics', seed: 5 }); let k = 0, sawEnd = false, sawQuickFirst = false;
  while (s.st.status === 'decision' && k++ < 400) {
    const r = s.st.request;
    if (r.actor[0] !== 'A') break;
    const o = n => r.options.find(x => x.action === n && x.legal);
    let d;
    if (!r.used.main && !r.used.quick && o('lab.spark')) { d = { action: 'lab.spark', targets: o('lab.spark').targets[0] }; sawQuickFirst = true; }
    else if (!r.used.main) { const m = o('lab.heavy') || o('basic') || o('lab.sweep'); d = { action: m.action, targets: m.targets[0] }; }
    else { d = { end: true }; sawEnd = true; }
    M.decide(s, d); M.runAuto(s, 0); s.auto = { A: false, B: true }; let g = 0; while (s.st.status === 'decision' && s.st.request.actor[0] === 'B' && g++ < 50) M.decide(s, M.autoDecision(s));
  }
  const rec = s.battle.record();
  ok(sawQuickFirst && sawEnd && rec.decisions.some(d => d.end) && M.verifyReplay(rec).ok, 'lab session with Quick-first turns and End Turn: recorded (end decisions) and verified by replay');
  const r = M.replaySession(rec); M.runAuto(r);
  ok(r.battle.fingerprint() === rec.fingerprint, 'watching that replay reproduces the fingerprint (End Turn decisions replayed)');
  let threw = ''; try { M.replaySession(Object.assign({}, rec, { format: 'snapmon-pve-replay-1', engine: '0.6.0-4E1' })); } catch (e) { threw = e.message; }
  ok(/bonus-before-main/.test(threw), 'a build-31 lab replay is refused with an explanation: ' + threw); }

/* ---------- determinism check ---------- */
{ const r = M.determinism(X);
  ok(r.sameBuild && r.matches === r.total && r.total === M.DETERMINISM_CASES.length && r.replayOk && r.digest === X.digest, `determinism check in Node: ${r.matches}/${r.total} match, replays reproduce, digest ${r.digest}`);
  const bad = JSON.parse(JSON.stringify(X)); bad.cases[3].fingerprint = '0000000000000000';
  const rb = M.determinism(bad);
  ok(rb.matches === r.total - 1 && !rb.rows[3].match, 'a wrong expected fingerprint is reported as a mismatch for that battle only'); }

/* ---------- D-054 pacing and turn separation; D-055 hold-to-read content (from engine/profile data) ---------- */
{ ok(M.PACE.base === 1040 && M.PACE.fast === 340 && JSON.stringify(M.PACE.speeds) === '[0.5,1,2,4]' && M.PACE.after1 === 3 && M.PACE.after2 === 10, 'pacing: 1040 / 340 ms (half of build 34), acceleration after 3 and compression after 10 reactions kept');
  const nm = id => id;
  ok(M.logLine({ type: 'turn_start', actor: 'A1', energy: 5 }, nm).cls === 'turnhdr' && M.logLine({ type: 'turn_end', actor: 'A1' }, nm).cls === 'turnend' && M.logLine({ type: 'extra_turn_start', actor: 'A1' }, nm).cls === 'extra', 'turn start / turn end / extra action have their own log classes (visual separators)');
  // 2026-12-10 (D-069): the hold window is now the CONCISE player tooltip; these checks keep testing the detailed reference,
  // unchanged, which moved to tip('actionFull') / tip('effectFull') (inspection, Help); concise checks follow below
  const s = M.createSession({ preset: 'basics', seed: 7 }), v = s.battle.view(), a = v.actors[0];
  const ta = M.tip('actionFull', 'lab.heavy', a, { t: v.t, option: s.st.request.options.find(o => o.action === 'lab.heavy') });
  ok(/^Main Action \(exactly one per turn\) · 5 Energy · cooldown 200 time units · target: one enemy/.test(ta.lines[0]) && ta.lines.some(l => /2A \(200 % of the user's Attack\) physical, ignores 20 % of Defense/.test(l)) && ta.lines.some(l => /^(Available now|Unavailable now)/.test(l)), 'action window: category, cost, cooldown, scaling, current availability');
  const tq = M.tip('actionFull', 'lab.spark', a, { t: v.t }); ok(/^Quick Action \(at most one per turn, before or after the Main Action\) · 1 Energy/.test(tq.lines[0]) && /^\+2 Energy for the user/.test(tq.lines[1]), 'Quick Action window says Quick Action and what it does');
  ok(M.human('gauge_lock') === 'Gauge Lock' && M.human('strength') === 'Strength' && /Attack \+25 % for 200 time units/.test(M.effectInfo('strength')), 'readable effect names and purposes from the profile (Strength +25 %)');
  const tp = M.tip('passive', 'lab.p.volley'); ok(/Trigger:/.test(tp.lines[0]) && /cost: 2/.test(tp.lines[2]), 'passive window: trigger, effect and Chain Capacity cost');
  const tsp = M.tip('stat', 'speed', a, { t: 0 }); ok(/not seconds/.test(tsp.lines[1]), 'speed window explains simulated time units'); }

/* ---------- isolation ---------- */
{ // every class the lab styles is lab-prefixed and unknown to the game's stylesheet (no style leaks either way)
  const host = fs.readFileSync(path.join(ROOT, 'src/combat-lab/host.js'), 'utf8'), css = host.slice(host.indexOf('const CSS = `'), host.indexOf('`;', host.indexOf('const CSS = `')));
  const cls = [...new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]))].filter(c => !/^\d/.test(c));
  const game = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const clash = cls.filter(c => !/^(clab|cbl)-/.test(c) && c !== 'clab' || new RegExp('\\.' + c.replace(/-/g, '\\-') + '(?![\\w-])').test(game));
  ok(cls.length > 30 && clash.length === 0, `all ${cls.length} lab CSS classes are prefixed clab-/cbl- and none is styled by the game` + (clash.length ? ': ' + clash.join(', ') : '')); }
{ // 4E-1V Battle View stylesheet: every class prefixed cbv- and unknown to the game
  const bv = fs.readFileSync(path.join(ROOT, 'src/combat-lab/battleview.js'), 'utf8'), css = bv.slice(bv.indexOf('const CSS = `'), bv.indexOf('`;', bv.indexOf('const CSS = `')));
  const cls = [...new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]))].filter(c => !/^\d/.test(c));
  const game = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const clash = cls.filter(c => !/^cbv-/.test(c) || new RegExp('\\.' + c.replace(/-/g, '\\-') + '(?![\\w-])').test(game));
  ok(cls.length > 30 && clash.length === 0, `all ${cls.length} Battle View CSS classes are prefixed cbv- and none is styled by the game` + (clash.length ? ': ' + clash.join(', ') : '')); }
{ const files = fs.readdirSync(path.join(ROOT, 'src/combat-lab')).map(f => 'src/combat-lab/' + f);
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const bad = files.filter(f => /localStorage|sessionStorage|indexedDB|SaveStore|saveState|persist\(|__snapmon|SNAPMON_NATIVE|Capacitor|fetch\(|XMLHttpRequest|\bS\.(monsters|coins|items|settings)/.test(src(f)));
  ok(files.length === 5 && bad.length === 0, `the lab files (${files.length}) never touch storage, the save, native bridges or the network` + (bad.length ? ': ' + bad.join(', ') : ''));
  ok(!/Math\.random|Date\.now|performance\./.test(src('src/combat-lab/model.js')), 'the model uses no Math.random or clocks (only the host UI picks a fresh seed and times the engine)');
  ok(/if \(typeof DEV_TOOLS === 'undefined' \|\| DEV_TOOLS !== true\) return false;\s*\n\s*if \(!api \|\| typeof api\.devOn !== 'function' \|\| api\.devOn\(\) !== true\) return false;/.test(fs.readFileSync(path.join(ROOT, 'src/combat-lab/host.js'), 'utf8')), 'the host refuses to open unless DEV_TOOLS is true and the developer tools are unlocked'); }

/* ---------- self-contained tooltips (owner-approved 2026-12-09): every action/effect/passive explained from the profile ---------- */
{ const E = require('../src/pve/index.js'), P0 = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../content/pve/profiles/p0.json'), 'utf8'));
  const bad = t => /undefined|NaN|\[object|null/.test(t);
  const ids = Object.keys(E.actions.REGISTRY), problems = [];
  for (const id of ids) { const t = M.tip('actionFull', id, null, {}); const text = [t.title, ...t.lines].join(' ');
    if (bad(text) || t.lines.length < 3 || !/Energy|free/.test(t.lines[0]) || !/target:/.test(t.lines[0])) problems.push(id); }
  ok(!problems.length, `every registry action (${ids.length}) has a complete tooltip: category, cost, cooldown, target and what each op does (problems: ${problems.join(', ') || 'none'})`);
  const chill = M.tip('actionFull', 'lab.chill', null, {}).lines.join(' '), freeze = M.tip('actionFull', 'lab.freeze', null, {}).lines.join(' ');
  ok(/−25 %/.test(chill) && /200 time units/.test(chill) && !/−-/.test(chill), 'Chill explains the real effect: action-gauge progression −25 % for 200 time units (no "−-25" sign error)');
  ok(/pauses for 100 time units/.test(freeze) && /not reset/.test(freeze) && /cooldown 200/.test(freeze) && /5 Energy/.test(freeze), 'Freeze: pauses the gauge for 100 time units, gauge kept; 5 Energy, cooldown 200');
  const kinds = Object.keys(E.effects.KINDS).filter(k => M.effectText(k, M.profile().profile) === M.human(k));
  ok(!kinds.length, 'every effect kind has a real explanation (no bare name): ' + (kinds.join(', ') || 'all ' + Object.keys(E.effects.KINDS).length));
  const pas = Object.keys(E.passives.LAB).filter(k => !M.passiveInfo(k));
  ok(!pas.length, 'every synthetic passive has trigger/effect/cost text');
  const over = E.profile.resolve(P0, { timeline: { chill_rate_bp: -5000 }, statuses: { default_duration: 300 }, controls: { freeze_duration: 150 }, costs: { low: 3 } });
  const c2 = M.tip('actionFull', 'lab.chill', null, { profile: over }).lines.join(' '), f2 = M.tip('actionFull', 'lab.freeze', null, { profile: over }).lines.join(' ');
  ok(/−50 %/.test(c2) && /300 time units/.test(c2) && /3 Energy/.test(c2) && /pauses for 150/.test(f2), 'a profile override changes the tooltip numbers (Chill −50 % for 300, cost 3; Freeze 150): no stale constants');
  const b = E.battle.createBattle({ scenario: { teams: { A: [{}], B: [{}] }, labEvents: [{ at: 0, op: 'status', actor: 'B1', kind: 'burn', owner: 'A1', params: { schedule: [5000, 5000, 4000] } }] }, profile: M.profile(), seed: 1 });
  b.advance(); const vv = b.view(), e = vv.actors[1].effects[0], et = M.tip('effectFull', e, null, { t: vv.t }).lines.join(' ');
// 2026-12-10 Option C (owner): P0 ticks every 50 units with doubled tick counts; expectations below recomputed by hand for the new cadence
  // schedule [5, 5, 4] from t=0 ticks at 50 / 100 / 150 (was 100 / 200 / 300): at t=100 one packet is left
  ok(vv.t === 100000 && /Finite: 1 tick left \(4 raw\)/.test(et) && /ends after the last one/.test(et), 'a live finite Burn tooltip lists its remaining packets and says it ends after the last one');
  // 2026-12-09 (D-060…D-062): conversion and extension explained from the real data
  const tm = M.tip('actionFull', 'lab.transmute', null, {}).lines.join(' ');
  ok(/Consumes the target's Poison \(all of its stacks\)/.test(tm) && /converts 60 % of its REMAINING raw damage \(damage not dealt yet\) into Burn over 6 ticks/.test(tm) && /Adds that damage to any existing Burn/.test(tm) && /Energy/.test(tm) && /target: one enemy/.test(tm) && /cooldown/.test(tm),
    'conversion tooltip: source consumed (all stacks), the actual 60 % of REMAINING raw damage, 6 ticks (Option C; was 3), additive with an existing Burn, plus cost/target');
  const o2 = E.profile.resolve(P0, { statuses: { convert_ratio_bp: 5000, convert_ticks: 4 } });
  ok(/converts 50 % of its REMAINING raw damage \(damage not dealt yet\) into Burn over 4 ticks/.test(M.tip('actionFull', 'lab.transmute', null, { profile: o2 }).lines.join(' ')), 'a profile override changes the conversion rate and tick count in the tooltip (50 %, 4 ticks)');
  const P = M.profile().profile, xb = M.opText({ op: 'extend', kind: 'burn', units: 200 }, P, { target: 'enemy' }), xs = M.opText({ op: 'extend', kind: 'shock', units: 75 }, P, { target: 'enemy' }), xp = M.opText({ op: 'extend', kind: 'poison', units: 100 }, P, { target: 'enemy' });
  ok(/4 more ticks that repeat its LAST scheduled tick/.test(xb) && /ordinary potency/.test(xb) && /cannot be extended or revived/.test(xb), 'extension tooltip: an ordinary Burn gains ordinary ticks; one with converted damage gains 4 ticks for 200 units (Option C, 50-unit ticks; was 2) repeating its last scheduled tick; no revival');
  ok(/1 more tick that repeat/.test(xs) && /and pulses/.test(xs) && /part of a tick left over adds nothing/.test(xs) && /each stack keeps its own expiry/.test(xp), 'Shock 75 → 1 tick at 50-unit ticks (was 150 at 100; pulses kept; the leftover part adds nothing); Poison extends every stack');
  const b2 = E.battle.createBattle({ scenario: { teams: { A: [{}, {}], B: [{}] }, labEvents: [{ at: 0, op: 'status', actor: 'B1', kind: 'burn', owner: 'A2', params: { potency: 100000 } }, { at: 0, op: 'status', actor: 'B1', kind: 'burn', owner: 'A1', params: { schedule: [30000, 30000, 30000] } }] }, profile: M.profile(), seed: 1 });
  b2.advance(); const v2 = b2.view(), e2 = v2.actors.find(a => a.id === 'B1').effects[0], et2 = M.tip('effectFull', e2, null, { t: v2.t }).lines.join(' ');
  // ordinary 100 raw for 300 units = ticks 50…300; finite [30, 30, 30] at 50 / 100 / 150: at t=100 → 130, 100, 100, 100
  ok(/Finite: 4 ticks left \(130, 100, 100, 100 raw\), incl\. 30 raw of converted \/ carried damage added to the ordinary 100 raw per tick/.test(et2), 'a mixed Burn tooltip shows the combined upcoming packets and the finite part added to the ordinary potency');
  const un = M.tip('actionFull', 'lab.heavy', null, { t: 0, option: { legal: false, reason: 'energy' } }).lines.join(' ');
  ok(/Unavailable now: not enough Energy/.test(un), 'unavailable actions explain why');
  // D-064 variance ranges, computed from the profile (no sampling): per hit / per target / per tick, labelled as base before mitigation
  const tb = M.tip('actionFull', 'basic', null, {}).lines.join(' '), td = M.tip('actionFull', 'lab.double', null, {}).lines.join(' '), ts = M.tip('actionFull', 'lab.sweep', null, {}).lines.join(' ');
  ok(/Each hit rolls ×85 %–115 % independently: 80 raw base → 68–92 raw at Attack 100, before Defense/.test(tb) && /A crit multiplies the rolled damage/.test(tb), 'basic attack: 80 raw base → 68–92 raw (×85–115 %) at Attack 100, before Defense; crit applies to the rolled value');
  ok(/Each hit \(all 2\) rolls ×85 %–115 % independently: 60 raw base → 51–69 raw/.test(td) && /Each hit on each target rolls/.test(ts), 'Double explains a roll per hit; Sweep a roll per hit on each target');
  ok(/Each tick \(one packet per owner\) rolls ×85 %–115 % independently: 25 raw base → 21\.25–28\.75 raw/.test(M.effectText('burn', M.profile().profile)) && /each owner's combined packet \(not each stack\)/.test(M.effectText('poison', M.profile().profile)), 'Burn ticks 25 raw → 21.25–28.75; Poison rolls per owner packet, not per stack');
  ok(/exact \(base budget, no roll\)/.test(tm + M.tip('actionFull', 'lab.transmute', null, {}).lines.join(' ')) && /no variance roll/.test(M.opText({ op: 'detonate', kind: 'burn' }, M.profile().profile, { target: 'enemy' })), 'conversion and detonation say they are exact (base budget, no roll)');
  const pv = E.profile.resolve(P0, { variance: { damage_bp: 1000, heal_bp: 0 } });
  ok(/×90 %–110 %.*72–88 raw/.test(M.tip('actionFull', 'basic', null, { profile: pv }).lines.join(' ')) && /fixed \(no variance/.test(M.opText({ op: 'heal', magnitude: 'ordinary' }, pv.profile, { target: 'ally' })), 'a profile override changes the ranges (±10 % → 72–88); zero heal variance reads "fixed"');
  // a Build 36 (engine 0.9.0-4E1) replay is refused with an explanation, never misrepresented
  const s36 = M.createSession({ preset: 'basics', seed: 1, autoA: true }); M.runAuto(s36); const r36 = Object.assign(s36.battle.record(), { engine: '0.9.0-4E1' }), v36 = M.verifyReplay(r36);
  const r38 = Object.assign(s36.battle.record(), { engine: '0.10.0-4E1' }), v38 = M.verifyReplay(r38), cur = E.battle.ENGINE_VERSION;
  ok(!v36.ok && v36.error.startsWith('engine 0.9.0-4E1 ≠ ' + cur) && /exact engine/.test(v36.error) && !v38.ok && v38.error.startsWith('engine 0.10.0-4E1 ≠ ' + cur) && /variance/.test(v38.error),
    `Build 36 (0.9.0) and Build 38 (0.10.0) replays are refused on engine ${cur} with an explanation`); }

/* ---------- Build 39 refinement (owner-approved 2026-12-10): concise tooltips, Combat Cycles, potency tiers, inspection, Help ---------- */
{ const E = require('../src/pve/index.js'), P0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/pve/profiles/p0.json'), 'utf8')), P = M.profile().profile;
  const ids = Object.keys(E.actions.REGISTRY), BOILER = /cooldown|time units|t=\d|crit|variance|±|accuracy|evasion|Defense reduces|Silenced|Taunted|roll/i, bad = [];
  for (const id of ids) { const b = M.brief(id), t = M.tip('action', id, null, {}), text = t.lines.join(' '); // the synthetic names are kept as-is (they can mention mechanics)
    if (!b || !/^(Main|Quick) Action · (Single enemy|All enemies|Self|Single ally|Single ally or self|No target)$/.test(b.header) || !/^(Free|\d+ Energy)$/.test(b.cost) || b.text.length < 12 || b.unknownOps.length || BOILER.test(text.replace(/Defense\./, '').replace(/ignoring \d+% of the target's Defense/, ''))) bad.push(id); }
  ok(!bad.length, `concise tooltip for all ${ids.length} actions: slot · target category, cost, a specific description, no generic boilerplate (cooldown, time units, crit, variance, restrictions)` + (bad.length ? ' — ' + bad.join(', ') : ''));
  eq(M.brief('lab.double').text, 'Strikes the target twice, dealing 60% of Attack as Physical damage with each hit.', 'Double reads exactly like the owner\'s illustration (numbers from the profile)');
  ok(M.brief('lab.double').header === 'Main Action · Single enemy' && M.brief('lab.double').cost === '2 Energy', 'Double: "Main Action · Single enemy", "2 Energy"');
  ok(/200% of Attack as Physical damage, ignoring 20% of the target's Defense\./.test(M.brief('lab.heavy').text), 'Heavy: 200% of Attack, ignoring 20% of Defense');
  eq(M.brief('lab.transmute').text, "Consumes the target's Poison, converting 60% of its remaining base damage into Burn over 3 cycles. Adds to any existing Burn.", 'Transmute: exact ratio, base damage, 3 cycles, additive');
  ok(M.brief('lab.transmute').footers.length === 1 && /^Burn: Deals Fire damage every half-cycle/.test(M.brief('lab.transmute').footers[0]), 'Transmute explains Burn once in a footer (Option C: every half-cycle)');
  ok(/If it lands, it applies Medium Burn for 3 cycles\./.test(M.brief('lab.ember').text) && /Each landed hit|If it lands/.test(M.brief('lab.rend').text), 'on-hit effects say they need the hit to land (once for a single hit)');
  ok(M.brief('lab.sweep').header === 'Main Action · All enemies' && /to every enemy/.test(M.brief('lab.sweep').text) && M.brief('lab.spark').header === 'Quick Action · Self' && /^Gains 2 Energy\.$/.test(M.brief('lab.spark').text), 'Sweep: All enemies; Spark: Quick · Self, "Gains 2 Energy."');
  ok(/Grants \+2 Energy/.test(M.brief('basic').text) && M.brief('basic').cost === 'Free', 'Basic attack: Free, grants +2 Energy');
  const over = E.profile.resolve(P0, { magnitudes_pm: { ordinary: 700 }, statuses: { convert_ratio_bp: 5000, convert_ticks: 4 } });
  ok(/dealing 70% of Attack/.test(M.brief('lab.double', over).text) && /converting 50% .* over 2 cycles/.test(M.brief('lab.transmute', over).text), 'a profile override changes the concise numbers (70%, 50% over 4 ticks = 2 cycles at 50-unit ticks): no hand-coded copies');
  const fl = []; ok(/no short description yet/.test(M.opBrief({ op: 'mystery_op' }, P, { target: 'enemy' }, fl)) && fl[0] === 'mystery_op', 'an unknown op is flagged and described truthfully, never silently omitted');
  ok(!/cooldown/i.test(M.tip('action', 'lab.heavy', null, { option: { legal: false, reason: 'cooldown', cooldownUntil: 300000 }, t: 100000 }).lines.join(' ').replace('still recharging', '')) && /Unavailable now: still recharging/.test(M.tip('action', 'lab.heavy', null, { option: { legal: false, reason: 'cooldown' } }).lines.join(' ')), 'an unavailable action says why, without cooldown numbers');
  // Combat Cycles (D-073): 100 units; fractions natural; never "time units" in concise text
  eq([50, 100, 150, 200, 25, 300].map(M.cyc), ['half a cycle', '1 cycle', '1.5 cycles', '2 cycles', 'a quarter of a cycle', '3 cycles'], 'cycle conversion: 50 → half a cycle, 100 → 1 cycle, 150 → 1.5 cycles, 200 → 2 cycles, 25 → a quarter, 300 → 3 cycles');
  ok(M.CYCLE_UNITS === 100 && /fills 25% slower/.test(M.effectBrief('chill', P)) && /Applies Freeze for 1 cycle/.test(M.brief('lab.freeze').text), 'Freeze 100 units = 1 cycle; Chill −25 %');
  ok(M.effectLive({ kind: 'stun' }, 0) === 'Until its next normal turn is skipped.' && /until it closes/.test(M.effectLive({ kind: 'bleed', pool: 12 }, 0)) && /lets the target block the next direct hit within 2 cycles/i.test(M.brief('lab.barrier').text), 'non-time statuses: Stun until its turn is skipped, Bleed until the wound closes, one Barrier charge "blocks the next direct hit within 2 cycles"');
  // potency tiers (D-072): provisional bands on the authored base coefficient
  const tiers = ['burn', 'poison', 'shock', 'bleed', 'regen'].map(k => [k, M.potencyTier(k, P, {}).tier, M.potencyTier(k, P, {}).value]);
  eq(tiers, [['burn', 'Medium', 250], ['poison', 'Medium', 100], ['shock', 'Medium', 240], ['bleed', 'Medium', 350], ['regen', 'Medium', 250]], 'all current fixture potencies are Medium (Burn 250/tick, Poison 100/stack, Shock 3×80, Bleed 350 pool, Regen 250/tick per mille of Attack)');
  ok(M.potencyTier('burn', P, { coef_pm: 100 }).tier === 'Low' && M.potencyTier('burn', P, { coef_pm: 400 }).tier === 'High' && M.potencyTier('burn', P, { coef_pm: 600 }).tier === 'Extreme' && M.potencyTier('shock', P, { pulses: 6 }).tier === 'High' && M.potencyTier('strength', P, {}) === null,
    'bands: Burn 100 Low / 400 High / 600 Extreme; Shock counts pulses (6 × 80 = 480 High); non-periodic effects have no tier');
  // exact inspection lines from the read-only projection (no draws)
  const b2 = E.battle.createBattle({ scenario: { teams: { A: [{}, {}], B: [{}] }, labEvents: [{ at: 0, op: 'status', actor: 'B1', kind: 'burn', owner: 'A2', params: { potency: 100000 } }, { at: 0, op: 'status', actor: 'B1', kind: 'burn', owner: 'A1', params: { schedule: [30000, 30000, 30000] } },
    { at: 0, op: 'status', actor: 'B1', kind: 'poison', owner: 'A1', params: { potency: 10000, stacks: 2 } }, { at: 0, op: 'status', actor: 'B1', kind: 'bleed', owner: 'A2', params: { units: 40 } }] }, profile: M.profile(), seed: 1 });
  b2.advance(); const rng0 = JSON.stringify(b2._ctx.rng.state()), ins = b2.inspect(), nm = id => id, t0 = ins.t;
  const L1 = M.inspectLines(ins.actors.B1.find(x => x.kind === 'burn'), P, t0, nm).join(' '), L2 = M.inspectLines(ins.actors.B1.find(x => x.kind === 'poison'), P, t0, nm).join(' '), L3 = M.inspectLines(ins.actors.B1.find(x => x.kind === 'bleed'), P, t0, nm).join(' ');
  // the battle has advanced to t=100: the first tick of each effect has resolved
// 2026-12-10 Option C (owner): P0 ticks every 50 units with doubled tick counts; expectations below recomputed by hand for the new cadence
  // at t=100 two half-cycle ticks have resolved: Burn 130 + 100 + 100 + 100 = 430; Poison 2 × 10 × 6 = 120; Bleed 40 dealt twice, halved to 20 → 20 20 10 10 5 5 2 2 1 1 = 76
  ok(/Remaining BASE damage: 430 raw over 4 ticks \(next in half a cycle, ends in 2 cycles\)/.test(L1) && /130 \(A2 100 \+ A1 30\), 100, 100, 100 raw/.test(L1) && /A2 85–115 raw; A1 25\.5–34\.5 raw/.test(L1) && /Ordinary 100 raw per tick \(A2, 4 ticks\) \+ 30 raw of converted/.test(L1) && /Base credit by owner: A2 400, A1 30 raw/.test(L1), 'mixed Burn inspection at t=100: base 430 over 4 ticks, per tick per owner (A2 100 + A1 30), exact rolled raw ranges per owner packet, ordinary + finite parts, credit A2 400 / A1 30');
  ok(/2 stacks; remaining BASE damage 120 raw \(next tick in half a cycle\)/.test(L2) && /2 stacks: 6 ticks left, ends in 3 cycles/.test(L2) && /A1 2 stacks = 20 raw → 17–23/.test(L2) && /Wound pool 20 \(A2 20\); remaining BASE damage 76 raw as 20, 20, 10, 10, 5, 5, 2, 2, 1, 1/.test(L3) && /Next activation \(in half a cycle\): 20; it deals 20 twice before the wound halves/.test(L3), 'Poison at t=100: 2 stacks × 10 raw × 6 ticks = 120, per-owner packet 20 raw → 17–23; Bleed: pool 40 dealt twice then halved to 20, base 76 raw as 20, 20, 10, 10, 5, 5, 2, 2, 1, 1 with its phase');
  const h = M.help(); ok(JSON.stringify(b2._ctx.rng.state()) === rng0 && h.sections.some(x => /One Combat Cycle = 100 units/.test(x.lines.join(' '))) && h.sections.some(x => /healing a percentage of missing HP/.test(x.lines.join(' '))) && h.reference.length === ids.length && h.reference.every(r => r.lines.length >= 2),
    'Help: the cycle clock, variance (missing-HP healing exact), a detailed reference for every action; inspection and Help draw no RNG'); }

console.log(errors.length ? `\n${errors.length} Combat Laboratory check(s) FAILED` : '\nall Combat Laboratory checks passed');
process.exit(errors.length ? 1 : 0);
