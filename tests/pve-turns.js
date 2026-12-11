// PvE engine — normal-turn lifecycle: flexible Main/Quick Action order (D-046) and mandatory End Turn (D-050), engine 0.8.0.
// Every expectation is derived by hand from the spec/profile (P0: A = D = 100, K = 200; basic 0.8A → 53, strike 1.4A
// → 93, jab 0.25A → 17; costs low 2, high 5, Quick 1; cooldown Quick 100; recovery +1 per 100 units).
// Usage: node tests/pve-turns.js
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../src/pve/index.js');
const P0 = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/pve/profiles/p0.json'), 'utf8'));
P0.variance = { damage_bp: 0, heal_bp: 0 }; // D-064: these are hand-computed ARITHMETIC fixtures — explicit zero variance (no draws); the default ±15 % has its own tests (tests/pve-variance.js)
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
// test-only fixtures (Quick Actions that grant Energy / buff / Silence self); the engine registry is not changed
const REG = Object.assign({}, E.actions.REGISTRY, {
  'test.surge': { id: 'test.surge', name: 'Quick: +3 Energy', slot: 'quick', cost: 'bonus_low', cooldown: 'bonus_low', target: 'self', ops: [{ op: 'energy', gain: 3, to: 'self' }] },
  'test.rally': { id: 'test.rally', name: 'Quick: Strength on self', slot: 'quick', cost: 'bonus_low', cooldown: 'bonus_low', target: 'self', ops: [{ op: 'status', kind: 'strength', to: 'self' }] },
  'test.calm': { id: 'test.calm', name: 'Quick: Silence self', slot: 'quick', cost: 'bonus_low', cooldown: 'bonus_low', target: 'self', ops: [{ op: 'status', kind: 'silence', to: 'self' }] },
});
const SLOWBIG = { stats: { speed: 1, hp: 100000 } };
function mk(A, B, o = {}) {
  const sc = { id: 'turns', teams: { A: [Object.assign({ stats: { hp: 100000 } }, A)], B: B || [SLOWBIG] }, labEvents: o.labEvents };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, Object.assign({ hit: { crit_chance_bp: 0 }, technical: { max_time_units: 2000 } }, o.override || {})), seed: o.seed || 1, registry: REG });
  return { b, st: b.advance() };
}
const evs = (b, type, f) => b.events().filter(e => e.type === type && (!f || f(e)));
const endTurn = b => { const r = b.decide({ end: true }); return r.ok ? b.advance() : Object.assign({ refused: r.error }, b.status()); };
const act = (b, action, targets) => { const r = b.decide({ action, targets: targets || b.status().request.options.find(o => o.action === action).targets[0] }); return r.ok ? b.advance() : Object.assign({ refused: r.error }, b.status()); };

/* ---------- both orders, Main only ---------- */
{ const { b, st } = mk({ actions: ['lab.strike', 'lab.jab'] });
  ok(st.request.slot === 'turn' && st.request.t === 100000 && JSON.stringify(st.request.used) === '{"main":false,"quick":false}' && !st.request.canEnd, 'turn 1: one request, both slots free, End Turn not offered before the Main Action');
  let s = act(b, 'lab.strike', ['B1']);
  ok(s.status === 'decision' && s.request.t === 100000 && s.request.used.main && !s.request.used.quick && s.request.canEnd && s.request.options.find(o => o.action === 'lab.jab').legal, 'Main first: the Quick Action stays available at the same time (t=100), End Turn now offered');
  s = act(b, 'lab.jab', ['B1']);
  ok(s.request.t === 100000 && s.request.actor === 'A1' && s.request.complete && s.request.canEnd, 'Quick second: both slots used → the turn is complete but WAITS for End Turn (D-050), still t=100');
  s = endTurn(b); ok(s.request.t === 200000, 'End Turn → the next request is the next turn (t=200)');
  const used = evs(b, 'action_used', e => e.actor === 'A1' && e.t === 100000);
  eq(used.map(e => [e.action, e.slot]), [['lab.strike', 'main'], ['lab.jab', 'quick']], 'action_used records the slot of each action (main, quick)');
  const roots = evs(b, 'root_open', e => e.t === 100000 && ['main', 'quick'].includes(e.kind));
  ok(roots.length === 2 && roots[0].kind === 'main' && roots[1].kind === 'quick' && used[0].root === roots[0].root && used[1].root === roots[1].root && roots[0].root !== roots[1].root, 'each chosen action has its own root (main R, then quick R′)');
  eq(evs(b, 'damage', e => e.target === 'B1').map(e => e.actual), [93, 17], 'strike 1.4A → 93, jab 0.25A → 17');
  ok(evs(b, 'turn_start', e => e.actor === 'A1' && e.t === 100000).length === 1 && evs(b, 'turn_end', e => e.actor === 'A1' && e.t === 100000).length === 1, 'exactly one turn start and one turn end for the normal turn'); }
{ const { b } = mk({ actions: ['lab.strike', 'lab.jab'] });
  const g0 = b.view().actors[0].gauge;
  let s = act(b, 'lab.jab', ['B1']);
  ok(s.request.used.quick && !s.request.used.main && !s.request.canEnd && s.request.t === 100000 && b.view().actors[0].gauge === g0, 'Quick first: the Main Action is still required (no End Turn), same time, gauge untouched between actions');
  s = act(b, 'lab.strike', ['B1']);
  const roots = evs(b, 'root_open', e => e.t === 100000 && ['main', 'quick'].includes(e.kind)).map(e => e.kind);
  eq(roots, ['quick', 'main'], 'Quick → Main: two independent roots in that order');
  ok(s.request.t === 100000 && s.request.complete, 'Quick → Main: complete, waiting for End Turn');
  s = endTurn(b);
  ok(s.request.t === 200000 && b.view().actors[0].energy === 5 - 1 - 2 + 1, 'End Turn; Energy 5 − 1 − 2 = 2, +1 recovery at t=200 = 3 (recovery counted once)');
  ok(evs(b, 'global_recovery').length === 2, 'two recovery boundaries (t=100, t=200): no duplicated recovery for the second action'); }
{ const { b } = mk({ actions: ['lab.strike', 'lab.jab'] });
  act(b, 'lab.strike', ['B1']); const e0 = b.view().actors[0].energy;
  ok(b.decide({ end: true }).ok && evs(b, 'end_turn_chosen').length === 1, 'Main → End Turn: accepted, logged as end_turn_chosen');
  const s = b.advance();
  ok(s.request.t === 200000 && b.view().actors[0].energy === e0 + 1 && !evs(b, 'action_used', e => e.action === 'lab.jab').length, 'unused Energy kept (3 → 4 after recovery); no Quick Action used'); }

/* ---------- Energy and buffs change what is available ---------- */
{ const { b, st } = mk({ actions: ['lab.jab'], energy: 0 }, null, { override: { energy: { recovery: 0 } } });
  ok(st.request.options.find(o => o.action === 'lab.jab').reason === 'energy', 'Energy 0 (no recovery): the Quick jab is unavailable at turn start');
  const s = act(b, 'basic', ['B1']);
  ok(s.request && s.request.t === 100000 && s.request.options.find(o => o.action === 'lab.jab').legal && b.view().actors[0].energy === 2, 'basic Main Action grants +2 → the jab becomes affordable in the same turn');
  act(b, 'lab.jab', ['B1']); ok(b.view().actors[0].energy === 1, 'jab used: Energy 2 − 1 = 1'); }
{ const { b, st } = mk({ actions: ['lab.heavy', 'test.surge'], energy: 2 });
  ok(b.view().actors[0].energy === 3 && st.request.options.find(o => o.action === 'lab.heavy').reason === 'energy', 'Energy 3: heavy (5) unavailable at turn start');
  const s = act(b, 'test.surge');
  ok(b.view().actors[0].energy === 5 && s.request.options.find(o => o.action === 'lab.heavy').legal, 'Quick Action +3 Energy (3 − 1 + 3 = 5) → heavy becomes legal');
  act(b, 'lab.heavy', ['B1']); ok(evs(b, 'damage', e => e.target === 'B1')[0].actual === 143, 'heavy 2.0A with 20 % penetration: 200 × 200 / (200 + 80) = 142.86 → 143'); }
{ const { b } = mk({ actions: ['lab.strike', 'test.rally'] });
  act(b, 'test.rally'); act(b, 'lab.strike', ['B1']);
  ok(evs(b, 'damage', e => e.target === 'B1')[0].actual === 117, 'Quick Strength (+25 %) before the Main Action enhances it: 140 × 1.25 = 175 raw → 116.67 → 117 (93 without)'); }
{ const { b } = mk({ actions: ['lab.strike', 'test.calm'] });
  const s = act(b, 'test.calm');
  ok(s.request.options.find(o => o.action === 'lab.strike').reason === 'silenced' && s.request.options.find(o => o.action === 'basic').legal, 'legality is recalculated after the first action: the Quick Action silences the actor → strike unavailable (silenced), basic still legal'); }

/* ---------- one per slot; refused reuse; invalid choices ---------- */
{ const { b } = mk({ actions: ['lab.strike', 'lab.double', 'lab.jab', 'test.rally'], energy: 10 });
  let s = act(b, 'lab.jab', ['B1']);
  ok(s.request.options.filter(o => o.slot === 'quick').every(o => !o.legal && o.reason === 'slot_used'), 'two Quick Actions equipped: after one, every Quick option is shown as slot_used');
  const fp = b.fingerprint(), n = b.events().length, en = b.view().actors[0].energy;
  ok(!b.decide({ action: 'test.rally' }).ok && !b.decide({ action: 'lab.jab', targets: ['B1'] }).ok && b.fingerprint() === fp && b.events().length === n && b.view().actors[0].energy === en, 'reusing the Quick slot is refused with no side effect (fingerprint, events, Energy unchanged)');
  s = act(b, 'lab.strike', ['B1']);
  ok(s.request.t === 100000 && s.request.complete && s.request.options.every(o => !o.legal), 'two Main Actions equipped: after one Main (+ Quick) nothing is legal; the turn waits for End Turn'); }
{ const { b } = mk({ actions: ['lab.strike', 'lab.double', 'lab.jab'], energy: 10 });
  act(b, 'lab.strike', ['B1']);
  const fp = b.fingerprint(), u = JSON.stringify(b.status().request.used);
  ok(!b.decide({ action: 'lab.double', targets: ['B1'] }).ok && !b.decide({ action: 'basic', targets: ['B1'] }).ok && b.fingerprint() === fp && JSON.stringify(b.status().request.used) === u, 'a second Main Action (or basic) in the same turn is refused; nothing changes');
  ok(b.status().request.options.filter(o => o.slot === 'main').every(o => o.reason === 'slot_used'), 'all Main options show slot_used after the Main Action'); }
{ const { b } = mk({ actions: ['lab.strike', 'lab.jab'] });
  const fp = b.fingerprint();
  ok(!b.decide({ action: 'lab.strike', targets: ['A1'] }).ok && !b.decide({ action: 'lab.strike' }).ok && !b.decide({ end: true }).ok && b.fingerprint() === fp && JSON.stringify(b.status().request.used) === '{"main":false,"quick":false}' && b.view().actors[0].energy === 5, 'invalid choices (wrong target, no target, End Turn first) consume no Energy and no slot'); }

/* ---------- no / unavailable Quick Actions ---------- */
{ const { b } = mk({ actions: ['lab.strike'] });
  const s = act(b, 'lab.strike', ['B1']);
  ok(s.request.t === 100000 && s.request.complete && s.request.canEnd && !evs(b, 'turn_end', e => e.actor === 'A1').length, 'no Quick Action equipped: after the Main Action the turn is complete and waits for End Turn (D-050 supersedes the D-046 automatic end)');
  // nothing moves while the player waits: repeated advance / view / timeline change no time, event, RNG or fingerprint
  const fp = b.fingerprint(), n = b.events().length, draws = b.summary().rngDraws;
  for (let i = 0; i < 5; i++) { b.advance(); b.view(); b.timeline(10); b.status(); }
  ok(b.status().request.t === 100000 && b.fingerprint() === fp && b.events().length === n && b.summary().rngDraws === draws && evs(b, 'global_recovery').length === 1, 'waiting for End Turn: repeated advance/view/timeline → no simulated time, events, draws or fingerprint change');
  ok(endTurn(b).request.t === 200000 && evs(b, 'turn_end', e => e.actor === 'A1').length === 1, 'End Turn: exactly one turn end, then the next turn'); }
{ const { b, st } = mk({ actions: ['lab.jab'] }, null, { labEvents: [{ at: 50, op: 'status', actor: 'A1', kind: 'silence', owner: 'B1', params: { duration: 1000 } }] });
  ok(st.request.options.find(o => o.action === 'lab.jab').reason === 'silenced', 'Quick Action unavailable at turn start (silenced)');
  const s = act(b, 'basic', ['B1']);
  ok(s.request.t === 100000 && s.request.complete && s.request.canEnd, '…and still unavailable after the Main Action → complete, waiting for End Turn'); }

/* ---------- Stun, defeat, battle end, target defeated ---------- */
{ const { b } = mk({ actions: ['lab.strike', 'lab.jab'] }, null, { labEvents: [{ at: 50, op: 'stun', actor: 'A1' }] });
  ok(b.status().request.t === 200000 && evs(b, 'turn_skipped', e => e.actor === 'A1').length === 1 && evs(b, 'turn_end', e => e.actor === 'A1' && e.t === 100000).length === 1, 'Stun: the turn at t=100 is skipped (no request), exactly one turn end'); }
{ const { b } = mk({ actions: ['lab.jab', 'lab.strike'] }, [{ stats: { speed: 1, hp: 10 } }, SLOWBIG]);
  const s = act(b, 'lab.jab', ['B1']);
  ok(evs(b, 'defeat', e => e.actor === 'B1').length === 1 && s.request.t === 100000 && s.request.options.find(o => o.action === 'lab.strike').targets.every(t => t[0] !== 'B1'), 'Quick Action defeats B1 → the Main Action may only target a living enemy (B2)'); }
{ const { b } = mk({ actions: ['lab.strike', 'lab.jab'] }, [{ stats: { speed: 1, hp: 50 } }, SLOWBIG]);
  const s = act(b, 'lab.strike', ['B1']);
  ok(s.request.canEnd && JSON.stringify(s.request.options.find(o => o.action === 'lab.jab').targets) === '[["B2"]]', 'Main Action defeats B1 → the Quick Action may target B2 only'); }
{ const { b } = mk({ actions: ['lab.jab', 'lab.strike'] }, [{ stats: { speed: 1, hp: 10 } }]);
  const s = act(b, 'lab.jab', ['B1']);
  ok(s.status === 'ended' && s.outcome.winner === 'A' && !b.status().request, 'Quick Action wins the battle → no further decision is requested'); }
{ const { b } = mk({ stats: { hp: 30 }, actions: ['lab.reckless', 'lab.jab'] });
  const s = act(b, 'lab.reckless', ['B1']);
  ok(s.status === 'ended' && s.outcome.winner === 'B', 'the actor dies to its own recoil during the Main Action → battle over, no Quick request'); }

/* ---------- extra turns, called attacks, paused roots ---------- */
{ const { b } = mk({ actions: ['lab.jab', 'lab.strike'], passives: ['lab.p.encore'] }, [{ stats: { speed: 1, hp: 10 } }, SLOWBIG]);
  let s = act(b, 'lab.jab', ['B1']);
  const c = b._ctx, root = c.S.root;
  ok(s.request.extra && s.request.slot === 'main' && root && root.kind === 'quick' && JSON.stringify(c.S.turn.used) === '{"main":false,"quick":true}', 'Quick Action kills B1 → encore grants an extra turn inside the quick root; the normal turn keeps used = {main:false, quick:true}');
  const left = c.S.root.budget.A.remaining;
  s = act(b, 'basic', ['B2']);
  ok(s.request && !s.request.extra && s.request.slot === 'turn' && s.request.used.quick && !s.request.used.main && s.request.t === 100000, 'after the extra turn the paused root resumes and closes; the normal turn continues: Quick still used, Main still required');
  const extraEv = evs(b, 'action_used', e => e.extra)[0];
  ok(extraEv.root === root.id && left < 8, `the extra action stays in the originating root (${root.id}); its budget was not refreshed (team A had ${left} of 8 left)`);
  s = act(b, 'lab.strike', ['B2']); s = endTurn(b);
  ok(evs(b, 'turn_start', e => e.actor === 'A1' && e.t === 100000).length === 1 && evs(b, 'turn_end', e => e.actor === 'A1' && e.t === 100000).length === 1, 'the extra turn did not add a normal turn start/end'); }
{ const sc = { id: 'call', teams: { A: [{ actions: ['lab.pack', 'lab.jab'], energy: 10, stats: { hp: 100000 } }, { stats: { speed: 1, hp: 100000 } }], B: [SLOWBIG] } };
  const b = E.battle.createBattle({ scenario: sc, profile: E.profile.resolve(P0, { hit: { crit_chance_bp: 0 } }), seed: 1, registry: REG });
  b.advance(); const s = act(b, 'lab.pack', ['B1']);
  const call = evs(b, 'called_attack')[0], mainRoot = evs(b, 'root_open', e => e.kind === 'main')[0];
  ok(call && call.root === mainRoot.root && s.request.used.main && !s.request.used.quick && s.request.options.find(o => o.action === 'lab.jab').legal, 'a called attack resolves inside the Main root; it neither uses nor resets a slot (Quick still open)');
  act(b, 'lab.jab', ['B1']);
  const qRoot = evs(b, 'root_open', e => e.kind === 'quick')[0];
  ok(qRoot.budget.A.base === 8 && evs(b, 'root_close', e => e.root === mainRoot.root)[0].spentA === 2, 'the Quick Action opens its own root with a fresh budget (independent chosen action); the Main root had spent 2 on the call'); }

/* ---------- AI and replay ---------- */
{ const P = E.profile.resolve(P0); let bad = 0, n = 0, ends = 0, quickAfterMain = 0, quickFirst = 0;
  const sc = { id: 'ai', teams: { A: [{ actions: ['lab.strike', 'lab.heavy', 'lab.jab', 'lab.predict'] }, { actions: ['lab.sweep', 'lab.jab'] }], B: [{ actions: ['lab.double', 'lab.jab'] }, { actions: ['lab.strike', 'lab.jab'] }] } };
  for (const pol of ['basic', 'damage-first', 'random']) for (let seed = 1; seed <= 20; seed++) {
    const r = E.sim.run({ scenario: sc, profile: P, seed, policies: { A: pol, B: pol }, maxDecisions: 5000 }); n++;
    if (r.error || !['win', 'draw'].includes(r.summary.outcome.type)) bad++;
    const d = r.record.decisions; ends += d.filter(x => x.end).length;
    for (let i = 1; i < d.length; i++) if (d[i].actor === d[i - 1].actor && d[i].t === d[i - 1].t && d[i].action === 'lab.jab') { const prev = REG[d[i - 1].action]; if (prev && prev.slot === 'main') quickAfterMain++; }
    for (let i = 0; i < d.length - 1; i++) if (d[i].action === 'lab.jab' && d[i + 1].actor === d[i].actor && d[i + 1].t === d[i].t) quickFirst++;
    if (!E.sim.replay(r.record, P).ok) bad++;
  }
  ok(bad === 0, `AI policies basic / damage-first / random finish ${n} battles legally, without decision loops, and every record replays`);
  ok(ends > 0 && quickAfterMain > 0 && quickFirst > 0, `the policies use both orders and End Turn (Quick first ${quickFirst}, Quick after Main ${quickAfterMain}, End Turn ${ends})`); }
{ const P = E.profile.resolve(P0), sc = { id: 'rp', teams: { A: [{ actions: ['lab.strike', 'lab.jab'] }], B: [{ actions: ['lab.double', 'lab.jab'] }] } };
  const r = E.sim.run({ scenario: sc, profile: P, seed: 9, policies: { A: 'random', B: 'random' } });
  ok(r.record.format === 'snapmon-pve-replay-4' && r.record.engine === E.battle.ENGINE_VERSION && E.sim.replay(r.record, P).ok, 'replay format snapmon-pve-replay-4 (End Turn decisions, seeded tie draws, staged choices since 4C-A2) reproduces the fingerprint');
  { const r3 = Object.assign({}, r.record, { format: 'snapmon-pve-replay-3', engine: '0.13.0-4E1' }), rr3 = E.sim.replay(r3, P);
    ok(!rr3.ok && /snapmon-pve-replay-3/.test(rr3.error) && /convertReplay/.test(rr3.error) && /reproduces only on engine 0\.13\.0-4E1/.test(rr3.error), `a replay-3 record is not silently replayed: "${rr3.error}"`);
    const cv = E.sim.convertReplay(r3), rerun = E.sim.rerun(cv, P);
    ok(cv.format === 'snapmon-pve-replay-4' && cv.converted_from === 'snapmon-pve-replay-3' && JSON.stringify(cv.decisions) === JSON.stringify(r3.decisions) && /reproduces only on engine 0\.13\.0-4E1/.test(cv.note), 'convertReplay: replay-3 decisions become replay-4 decisions unchanged, labelled with the recording engine');
    ok(rerun.completed && !rerun.reproduced && /not a reproduction/.test(rerun.label), 'rerun of a converted record completes but is labelled a new result, not a reproduction (different recording engine)'); }
  const r2 = E.sim.run({ scenario: sc, profile: P, seed: 9, policies: { A: 'random', B: 'random' } });
  ok(r2.summary.fingerprint === r.summary.fingerprint, 'same seed, same policies → same fingerprint');
  const old = Object.assign({}, r.record, { format: 'snapmon-pve-replay-1', engine: '0.6.0-4E1' }), rr = E.sim.replay(old, P);
  ok(!rr.ok && /bonus-before-main/.test(rr.error) && /D-046/.test(rr.error), `a build-31 replay (format -1) is rejected with an explanation: "${rr.error}"`);
  const r34 = E.sim.replay(Object.assign({}, r.record, { format: 'snapmon-pve-replay-2', engine: '0.7.0-4E1' }), P);
  ok(!r34.ok && /D-050/.test(r34.error) && /D-053/.test(r34.error), `a build-34 replay (format -2) is rejected with an explanation: "${r34.error}"`); }

/* ---------- D-051 (Q11): ordinary Taunt can be satisfied by a single-target offensive Quick Action, in either order ---------- */
for (const order of ['quick-first', 'main-first']) {
  const { b } = mk({ actions: ['lab.strike', 'lab.jab'] }, [SLOWBIG, SLOWBIG], { labEvents: [{ at: 10, op: 'ops', actor: 'B2', target: 'A1', ops: [{ op: 'status', kind: 'taunt', to: 'target' }] }] });
  let s = b.status();
  ok(JSON.stringify(s.request.options.find(o => o.action === 'lab.strike').targets) === '[["B2"]]' && JSON.stringify(s.request.options.find(o => o.action === 'lab.jab').targets) === '[["B2"]]', `${order}: taunted by B2 → strike and jab may only target B2`);
  if (order === 'quick-first') { s = act(b, 'lab.jab', ['B2']); ok(evs(b, 'taunt_consumed').length === 1 && JSON.stringify(s.request.options.find(o => o.action === 'lab.strike').targets) === '[["B1"],["B2"]]', 'Quick jab on B2 consumes the Taunt → the Main strike may now target B1'); }
  else { s = act(b, 'lab.strike', ['B2']); ok(evs(b, 'taunt_consumed').length === 1 && JSON.stringify(s.request.options.find(o => o.action === 'lab.jab').targets) === '[["B1"],["B2"]]', 'Main strike on B2 consumes the Taunt → the Quick jab may now target B1'); }
}

console.log(errors.length ? `\n${errors.length} PvE turn check(s) FAILED` : '\nall PvE turn checks passed');
process.exit(errors.length ? 1 : 0);
