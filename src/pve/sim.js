/* SnapMon PvE engine — policies, battle runner and replay (Phase 4A).
   Policies see only the public decision request and battle view, choose a legal option, and draw randomness only from
   their own RNG stream ("ai:<side>") so they can never shift combat rolls. A replay re-runs the recorded decisions on
   the same engine/profile/scenario/seed and must reproduce the fingerprint exactly. */
(function (root, factory) {
  'use strict';
  const req = n => (typeof module === 'object' && module.exports) ? require('./' + n + '.js') : root.PVE[n];
  const m = factory(req('core'), req('battle'), req('actions'));
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.sim = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (core, B, actions) {
  'use strict';
  const hpPct = (a) => a.hp * 1000000 / a.maxHp; // comparison only (no rounding issue: exact for integer HP)
  // default target choice: lowest HP percentage, then stable actor order (spec §4.5)
  function lowestHp(options, view) {
    const ord = Object.fromEntries(view.actors.map((a, i) => [a.id, i])), act = Object.fromEntries(view.actors.map(a => [a.id, a]));
    return options.slice().sort((x, y) => {
      if (x.length !== 1 || y.length !== 1) return 0;
      return hpPct(act[x[0]]) - hpPct(act[y[0]]) || ord[x[0]] - ord[y[0]];
    })[0];
  }
  // D-046 turn model: a normal-turn request (slot 'turn') offers Main and Quick options together (option.slot), with
  // req.used and req.canEnd; { end: true } ends the turn after the Main Action. Extra turns ask slot 'main' only.
  // Every policy always returns a legal choice, so a turn always finishes (no repeated optional requests).
  const quickFirst = (req) => req.slot === 'turn' && !req.used.main; // nothing of the Main slot chosen yet
  // staged choices (4C-A2): simple, deterministic defaults — no new tactics. Roles take the lowest HP % eligible monsters
  // first (stable actor order), as many as allowed (Rally Cry's AI default: up to 2, Q14); newest effect instances first;
  // the first available resource at the largest allowed amount; the first mode / effects that admit a valid choice.
  function choiceByHp(spec, view) {
    const ord = Object.fromEntries(view.actors.map((a, i) => [a.id, i])), act = Object.fromEntries(view.actors.map(a => [a.id, a]));
    const byHp = l => l.slice().sort((x, y) => (Array.isArray(x) ? 0 : hpPct(act[x]) - hpPct(act[y]) || ord[x] - ord[y]));
    return B.constructChoice(spec, Object.assign({}, B.DEFAULT_CHOOSER, { pick: (l, k) => byHp(l).slice(0, k) }));
  }
  // uniformly random valid choice from the side's own AI stream (never "combat" / "variance" / "tiebreak")
  function choiceRandom(spec, rng, stream) {
    const shuffle = l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rng.below(stream, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return B.constructChoice(spec, { modes: shuffle, effects: (l, k) => shuffle(l).slice(0, k), pick: (l, k) => shuffle(l).slice(0, k), count: (lo, hi, n) => { const top = Math.min(hi, n); return top < lo ? top : lo + rng.below(stream, top - lo + 1); }, iids: shuffle });
  }
  const POLICIES = {
    // always the basic action on the lowest-HP enemy; never uses a Quick Action
    basic: () => (req, view) => req.slot === 'turn' && req.used.main ? { end: true } : { action: 'basic', targets: lowestHp(req.options.find(o => o.action === 'basic').targets, view) },
    // (a staged-choice option counts its offensive role as one target: score = coefficient of its hits)
    // the highest total authored coefficient (hits × targets; profile magnitude or explicit coef_pm); ties by action id. Same habits as before D-046: a damaging
    // Quick Action is used first when legal, then the best Main Action; after the Main Action a Quick Action that has
    // become legal and is damaging is used, otherwise the turn ends
    'damage-first': (ctx) => (req, view) => {
      const hitsOf = def => def.hits || ((def.ops || []).find(o => o.op === 'attack') || { hits: [] }).hits;
      const coef = h => actions.hitCoefPm(h, ctx.profile) || 0; // explicit authored coef_pm counts like a magnitude (4C-A1); no new tactics
      const score = o => hitsOf(ctx.registry[o.action]).reduce((s, h) => s + coef(h), 0) * (o.choice ? 1 : o.targets[0] ? o.targets[0].length : 0);
      const best = list => list.slice().sort((x, y) => score(y) - score(x) || (x.action < y.action ? -1 : 1))[0];
      const legal = req.options.filter(o => o.legal), quick = best(legal.filter(o => o.slot === 'quick')), main = best(legal.filter(o => o.slot === 'main'));
      const pick = o => o.choice ? { action: o.action, choice: choiceByHp(o.choice, view) } : { action: o.action, targets: lowestHp(o.targets, view) };
      if (req.slot !== 'turn') return pick(main);
      if (quick && score(quick) > 0 && (quickFirst(req) || req.used.main)) return pick(quick);
      if (!req.used.main) return pick(main);
      return { end: true };
    },
    // uniformly random legal (action, targets) pair from the side's own stream; after the Main Action, End Turn counts as one option
    random: (ctx) => (req) => {
      const pairs = []; if (req.canEnd) pairs.push({ end: true });
      for (const o of req.options) if (o.legal) { if (o.choice) pairs.push({ action: o.action, spec: o.choice }); else for (const t of o.targets) pairs.push({ action: o.action, targets: t }); }
      const p = pairs[ctx.rng.below('ai:' + req.actorSide, pairs.length)];
      return p.spec ? { action: p.action, choice: choiceRandom(p.spec, ctx.rng, 'ai:' + req.actorSide) } : p; // a staged choice: one option, then a random valid choice
    },
  };
  // scripted decisions (replay or fixtures): consumed in order; a mismatch stops the run as unresolved
  function scripted(list) { let i = 0; return (req) => { const d = list[i++]; if (!d) return { __error: 'script exhausted' }; if (d.actor !== req.actor || d.slot !== req.slot) return { __error: `script expects ${d.actor}/${d.slot}, engine asks ${req.actor}/${req.slot}` }; return d.end ? { end: true } : d.choice ? { action: d.action, choice: d.choice } : { action: d.action, targets: d.targets }; }; }

  /**
   * run({ scenario, profile (resolved), seed, policies: { A, B } (names or functions), log, maxDecisions })
   * @returns {{ battle, summary, record }}
   */
  function run(o) {
    const battle = B.createBattle({ scenario: o.scenario, profile: o.profile, seed: o.seed, log: o.log, registry: o.registry });
    const registry = o.registry || actions.REGISTRY;
    const aiRng = new core.Rng(o.seed); // the AI streams ("ai:A", "ai:B") never touch the engine's combat streams
    const pol = {};
    for (const side of ['A', 'B']) { const p = (o.policies || {})[side] || 'damage-first'; pol[side] = typeof p === 'function' ? p : POLICIES[p] ? POLICIES[p]({ rng: aiRng, profile: o.profile.profile, registry }) : null; if (!pol[side]) throw new Error('unknown policy ' + p); }
    let st = battle.advance(), n = 0; const max = o.maxDecisions || 1000000;
    while (st.status === 'decision') {
      if (++n > max) return { battle, error: 'max decisions', summary: battle.summary(), record: battle.record() };
      const view = battle.view(), side = view.actors.find(a => a.id === st.request.actor).side;
      const d = pol[side](Object.assign({ actorSide: side }, st.request), view);
      if (d && d.__error) return { battle, error: d.__error, summary: battle.summary(), record: battle.record() };
      const r = battle.decide(d);
      if (!r.ok) return { battle, error: 'policy chose an illegal action: ' + r.error, summary: battle.summary(), record: battle.record() };
      st = battle.advance();
    }
    return { battle, summary: battle.summary(), record: battle.record() };
  }
  // replay-3 → replay-4 (4C-A2): -3 decisions ({ action, targets } / { end }) are valid -4 decisions unchanged. Converting
  // keeps them readable and re-runnable; it does NOT make the historical result reproducible: that needs the recording
  // engine and profile (the record keeps both and says so).
  function convertReplay(rec) {
    if (!rec || rec.format !== 'snapmon-pve-replay-3') throw new Error('convertReplay: only snapmon-pve-replay-3 records are converted');
    return Object.assign({}, rec, { format: B.REPLAY_FORMAT, converted_from: 'snapmon-pve-replay-3', decisions: rec.decisions.map(d => Object.assign({}, d)),
      note: `decisions converted from replay-3; the recorded result (fingerprint ${rec.fingerprint}) reproduces only on engine ${rec.engine} with profile hash ${rec.profile && rec.profile.hash}` });
  }
  // rerun(record, profile): re-execute the recorded decisions on THIS engine and profile regardless of the recording
  // engine; reports whether the historical fingerprint was reproduced instead of claiming it (labelled, never silent).
  function rerun(rec, profile, log) {
    const script = scripted(rec.decisions);
    const r = run({ scenario: rec.scenario, profile, seed: rec.seed, log: log || 'summary', policies: { A: script, B: script } });
    const same = rec.engine === B.ENGINE_VERSION && rec.profile && rec.profile.hash === profile.record.hash;
    return { completed: !r.error, error: r.error || null, reproduced: !r.error && same && r.summary.fingerprint === rec.fingerprint, fingerprint: r.summary.fingerprint, recorded: rec.fingerprint,
      label: same ? 'same engine and profile' : `decisions re-run on engine ${B.ENGINE_VERSION} / profile ${profile.record.hash} (recorded with ${rec.engine} / ${rec.profile && rec.profile.hash}): a new result, not a reproduction`, summary: r.summary };
  }
  // replay(record, profile) → { ok, fingerprint, expected, summary }
  function replay(rec, profile, log) {
    if (rec.format === 'snapmon-pve-replay-1') return { ok: false, error: `replay recorded with engine ${rec.engine} (format snapmon-pve-replay-1: mandatory bonus-before-main turns); engine ${B.ENGINE_VERSION} uses flexible Main/Quick Actions (D-046), so its decisions cannot be re-run faithfully` };
    if (rec.format === 'snapmon-pve-replay-2') return { ok: false, error: `replay recorded with engine ${rec.engine} (format snapmon-pve-replay-2: automatic turn end, alternating tie priority); engine ${B.ENGINE_VERSION} needs an explicit End Turn decision (D-050) and draws tie priority per contested timestamp (D-053), so its decisions cannot be re-run faithfully` };
    if (rec.format === 'snapmon-pve-replay-3') return { ok: false, error: `replay recorded with engine ${rec.engine} (format snapmon-pve-replay-3, decisions { action, targets }); engine ${B.ENGINE_VERSION} records format ${B.REPLAY_FORMAT} (staged choices, 4C-A2). Its decisions convert (sim.convertReplay) and can be re-run (sim.rerun), but the recorded result reproduces only on engine ${rec.engine}` };
    if (rec.format !== B.REPLAY_FORMAT) throw new Error('not a replay record');
    if (rec.engine !== B.ENGINE_VERSION) return { ok: false, error: `engine ${rec.engine} ≠ ${B.ENGINE_VERSION}: a replay only reproduces on the exact engine that recorded it (rules changed in between, e.g. 0.10.0 additive conversion / end after the final tick / final-tick extension, 0.11.0 damage and healing variance and per-owner tick packets, 0.12.0 exact missing-HP healing, 0.13.0 Bleed halving phase (Option C cadence), 0.14.0 staged choices and replay-4 (4C-A2), 0.15.0 component / modifier hooks and exact shield ratios (4C-A3), 0.16.0 transactional transfer, eligibility, Poison cohort index (4C-A4), 0.17.0 event-time provenance (4C-A5), 0.18.0 routines, links, Relay deltas, reaction scopes (4C-A6), 0.19.0 additional targets, splash, called-attack eligibility, hit gates (4C-A7)); record it again on this build` };
    if (rec.profile.hash !== profile.record.hash) return { ok: false, error: 'profile hash differs' };
    const script = scripted(rec.decisions); // one script for both sides, in recorded order
    const r = run({ scenario: rec.scenario, profile, seed: rec.seed, log: log || 'summary', policies: { A: script, B: script } });
    return { ok: !r.error && r.summary.fingerprint === rec.fingerprint, error: r.error || null, fingerprint: r.summary.fingerprint, expected: rec.fingerprint, summary: r.summary };
  }
  return { run, replay, convertReplay, rerun, POLICIES, scripted, lowestHp, choiceByHp, choiceRandom };
});
