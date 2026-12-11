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
  const POLICIES = {
    // always the basic action on the lowest-HP enemy; never uses a Quick Action
    basic: () => (req, view) => req.slot === 'turn' && req.used.main ? { end: true } : { action: 'basic', targets: lowestHp(req.options.find(o => o.action === 'basic').targets, view) },
    // the highest total authored coefficient (hits × targets; profile magnitude or explicit coef_pm); ties by action id. Same habits as before D-046: a damaging
    // Quick Action is used first when legal, then the best Main Action; after the Main Action a Quick Action that has
    // become legal and is damaging is used, otherwise the turn ends
    'damage-first': (ctx) => (req, view) => {
      const hitsOf = def => def.hits || ((def.ops || []).find(o => o.op === 'attack') || { hits: [] }).hits;
      const coef = h => actions.hitCoefPm(h, ctx.profile) || 0; // explicit authored coef_pm counts like a magnitude (4C-A1); no new tactics
      const score = o => hitsOf(ctx.registry[o.action]).reduce((s, h) => s + coef(h), 0) * (o.targets[0] ? o.targets[0].length : 0);
      const best = list => list.slice().sort((x, y) => score(y) - score(x) || (x.action < y.action ? -1 : 1))[0];
      const legal = req.options.filter(o => o.legal), quick = best(legal.filter(o => o.slot === 'quick')), main = best(legal.filter(o => o.slot === 'main'));
      const pick = o => ({ action: o.action, targets: lowestHp(o.targets, view) });
      if (req.slot !== 'turn') return pick(main);
      if (quick && score(quick) > 0 && (quickFirst(req) || req.used.main)) return pick(quick);
      if (!req.used.main) return pick(main);
      return { end: true };
    },
    // uniformly random legal (action, targets) pair from the side's own stream; after the Main Action, End Turn counts as one option
    random: (ctx) => (req) => {
      const pairs = []; if (req.canEnd) pairs.push({ end: true });
      for (const o of req.options) if (o.legal) for (const t of o.targets) pairs.push({ action: o.action, targets: t });
      return pairs[ctx.rng.below('ai:' + req.actorSide, pairs.length)];
    },
  };
  // scripted decisions (replay or fixtures): consumed in order; a mismatch stops the run as unresolved
  function scripted(list) { let i = 0; return (req) => { const d = list[i++]; if (!d) return { __error: 'script exhausted' }; if (d.actor !== req.actor || d.slot !== req.slot) return { __error: `script expects ${d.actor}/${d.slot}, engine asks ${req.actor}/${req.slot}` }; return d.end ? { end: true } : { action: d.action, targets: d.targets }; }; }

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
  // replay(record, profile) → { ok, fingerprint, expected, summary }
  function replay(rec, profile, log) {
    if (rec.format === 'snapmon-pve-replay-1') return { ok: false, error: `replay recorded with engine ${rec.engine} (format snapmon-pve-replay-1: mandatory bonus-before-main turns); engine ${B.ENGINE_VERSION} uses flexible Main/Quick Actions (D-046), so its decisions cannot be re-run faithfully` };
    if (rec.format === 'snapmon-pve-replay-2') return { ok: false, error: `replay recorded with engine ${rec.engine} (format snapmon-pve-replay-2: automatic turn end, alternating tie priority); engine ${B.ENGINE_VERSION} needs an explicit End Turn decision (D-050) and draws tie priority per contested timestamp (D-053), so its decisions cannot be re-run faithfully` };
    if (rec.format !== B.REPLAY_FORMAT) throw new Error('not a replay record');
    if (rec.engine !== B.ENGINE_VERSION) return { ok: false, error: `engine ${rec.engine} ≠ ${B.ENGINE_VERSION}: a replay only reproduces on the exact engine that recorded it (rules changed in between, e.g. 0.10.0 additive conversion / end after the final tick / final-tick extension, 0.11.0 damage and healing variance and per-owner tick packets, 0.12.0 exact missing-HP healing, 0.13.0 Bleed halving phase (Option C cadence)); record it again on this build` };
    if (rec.profile.hash !== profile.record.hash) return { ok: false, error: 'profile hash differs' };
    const script = scripted(rec.decisions); // one script for both sides, in recorded order
    const r = run({ scenario: rec.scenario, profile, seed: rec.seed, log: log || 'summary', policies: { A: script, B: script } });
    return { ok: !r.error && r.summary.fingerprint === rec.fingerprint, error: r.error || null, fingerprint: r.summary.fingerprint, expected: rec.fingerprint, summary: r.summary };
  }
  return { run, replay, POLICIES, scripted, lowestHp };
});
