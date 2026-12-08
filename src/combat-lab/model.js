/* SnapMon COMBAT LABORATORY (Phase 4E-1, developer-only) — model: presets, session, AI, log text, playback pacing,
   chain tracking, export and the determinism check. No DOM; runs in Node (tests/combat-lab.js) and in the WebView.

   It drives the SAME engine as Node (src/pve/*; globalThis.PVE in the WebView). Everything here only READS engine
   output: the engine resolves a decision completely before the playback starts, so playback speed, skipping and the
   display state can never change outcomes, simulated time, random numbers or fingerprints (D-045).
   All presets are SYNTHETIC test presets made of `lab.*` fixture actions/passives — not monster builds (4C/4D).
   State is in memory only: nothing here touches the game save, storage or native bridges. */
(function (root, factory) {
  'use strict';
  const m = factory(() => (typeof module === 'object' && module.exports) ? require('../pve/index.js') : root.PVE,
    () => (typeof module === 'object' && module.exports) ? require('../pve/profile-p0.js') : root.PVE.PROFILE_P0);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.CombatLabModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (getPVE, getP0) {
  'use strict';
  const PVE = () => getPVE();

  /* ---------------- presets (synthetic; player = team A, AI = team B) ---------------- */
  const n = (k, spec) => Array.from({ length: k }, (_, i) => Object.assign({}, spec, { name: spec.name + (k > 1 ? ' ' + (i + 1) : '') }));
  const PRESETS = [
    { id: 'basics', title: 'Basics & Energy', goal: 'Plain hits, Energy costs and refunds, cooldowns; one Main Action and one optional Quick Action per turn, in either order (a Quick spark can pay for a heavy Main Action; sharpen boosts it).',
      scenario: { teams: {
        A: [{ name: 'Striker', actions: ['lab.strike', 'lab.heavy', 'lab.double', 'lab.jab', 'lab.spark'] }, { name: 'Sweeper', actions: ['lab.sweep', 'lab.strike', 'lab.jab', 'lab.sharpen'] }],
        B: [{ name: 'Dummy Brute', actions: ['lab.strike', 'lab.heavy'] }, { name: 'Dummy Scrapper', actions: ['lab.double', 'lab.jab'] }] } } },
    { id: 'speed', title: 'Speed & timeline', goal: 'Fast vs slow combatants; Haste, Chill, advance, gauge lock and Freeze reshape the timeline.',
      scenario: { teams: {
        A: [{ name: 'Quick (Spd 150)', mult_bp: { speed: 15000 }, actions: ['lab.chill', 'lab.freeze', 'lab.strike'] }, { name: 'Tempo (Spd 100)', actions: ['lab.haste', 'lab.push', 'lab.anchor'] }, { name: 'Slow (Spd 80)', mult_bp: { speed: 8000 }, actions: ['lab.heavy', 'lab.strike'] }],
        B: [{ name: 'Racer (Spd 130)', mult_bp: { speed: 13000 }, actions: ['lab.strike', 'lab.chill'] }, { name: 'Plodder (Spd 70)', mult_bp: { speed: 7000, hp: 15000 }, actions: ['lab.heavy', 'lab.haste'] }] } } },
    { id: 'dot', title: 'Damage over time & control', goal: 'Burn, Poison, Bleed, Shock; detonate, convert, spread; Stun, Freeze, Silence, Taunt.',
      scenario: { teams: {
        A: [{ name: 'Alchemist', actions: ['lab.ember', 'lab.venom', 'lab.detonate', 'lab.transmute', 'lab.spread'], passives: ['lab.p.burn_splash'] }, { name: 'Warden', actions: ['lab.rend', 'lab.zap', 'lab.stun', 'lab.silence', 'lab.freeze', 'lab.taunt'] }],
        B: [{ name: 'Target A', actions: ['lab.strike', 'lab.cleanse'] }, { name: 'Target B', actions: ['lab.strike', 'lab.venom'] }, { name: 'Target C', actions: ['lab.heavy'] }] } } },
    { id: 'defense', title: 'Healing, shields & defence', goal: 'Heals and overheal, Regeneration, shields, Guard, Barrier, interception, reflection vs heavy hitters.',
      scenario: { teams: {
        A: [{ name: 'Medic', actions: ['lab.mend', 'lab.ward', 'lab.cleanse'] }, { name: 'Bulwark', actions: ['lab.brace', 'lab.barrier', 'lab.bodyguard', 'lab.prism'] }, { name: 'Hitter', actions: ['lab.strike', 'lab.heavy'] }],
        B: [{ name: 'Crusher', mult_bp: { attack: 14000 }, actions: ['lab.heavy', 'lab.reckless'] }, { name: 'Corroder', actions: ['lab.blight', 'lab.hex', 'lab.strike'] }] } } },
    { id: 'prism', title: 'Prism Circuit chain', goal: 'A finite reaction loop: Hunt a foe, heal the Prism Hunter to full, then strike: lifesteal overheal → Safety Net shield → Gleam → lifesteal … until a Chain Capacity budget runs out. The foes ping back, so both budgets drain.',
      scenario: { chainBonus: { A: 4 }, teams: {
        A: [{ name: 'Prism Hunter', actions: ['lab.hunt', 'lab.strike', 'lab.mend'], passives: ['lab.p.predatory', 'lab.p.gleam'] }, { name: 'Safety Net', actions: ['lab.mend', 'lab.ward', 'lab.prism'], passives: ['lab.p.safety_net', 'lab.p.second_wind'] }, { name: 'Pack Leader', actions: ['lab.pack', 'lab.strike'], passives: ['lab.p.counter'] }],
        B: [{ name: 'Echo', mult_bp: { attack: 3500, hp: 20000 }, actions: ['lab.strike', 'lab.sweep'], passives: ['lab.p.ping', 'lab.p.counter'] }, { name: 'Volley', mult_bp: { attack: 3500, hp: 20000 }, actions: ['lab.strike', 'lab.hunt'], passives: ['lab.p.volley'] }] } } },
    { id: 'boss', title: 'Boss (3 vs 1)', goal: 'Asymmetric: one boss (HP ×4) with a counter, sweep and Stun against three of yours.',
      scenario: { teams: {
        A: [{ name: 'Vanguard', actions: ['lab.strike', 'lab.taunt', 'lab.brace'] }, { name: 'Caster', actions: ['lab.ember', 'lab.venom', 'lab.detonate'] }, { name: 'Support', actions: ['lab.mend', 'lab.ward', 'lab.rally'] }],
        B: [{ name: 'Lab Boss', preset: 'boss', actions: ['lab.sweep', 'lab.heavy', 'lab.stun'], passives: ['lab.p.counter'] }] } } },
    { id: 'swarm', title: 'Swarm (3 vs 15)', goal: 'Asymmetric: fifteen weak foes; area attacks, splash and a long, scrolling roster.',
      scenario: { teams: {
        A: [{ name: 'Sweeper', actions: ['lab.sweep', 'lab.strike'] }, { name: 'Igniter', actions: ['lab.ember', 'lab.spread'], passives: ['lab.p.burn_splash'] }, { name: 'Guard', actions: ['lab.ward', 'lab.brace', 'lab.taunt'] }],
        B: n(15, { name: 'Swarmling', preset: 'swarm', actions: ['lab.jab'] }) } } },
  ];
  PRESETS.forEach(p => { p.scenario.id = 'lab-' + p.id; });
  const presetById = id => PRESETS.find(p => p.id === id) || null;

  /* ---------------- engine access ---------------- */
  let resolved = null;
  function profile() { if (!resolved) resolved = PVE().profile.resolve(getP0()); return resolved; }
  const actionDef = id => PVE().actions.REGISTRY[id];
  const actionName = id => id === 'basic' ? 'Basic attack' : (actionDef(id) ? actionDef(id).name.replace(/^Lab (\w)/, (m, c) => c.toUpperCase()) : id);
  // short explanation of an action, generated from its definition (op list) and the profile — never hand-written numbers
  function explain(id) {
    const d = actionDef(id); if (!d) return '';
    const P = profile().profile, mag = k => (P.magnitudes_pm[k] / 1000) + 'A';
    const ops = d.hits ? [{ op: 'attack', hits: d.hits }] : d.ops, out = [];
    const tgt = { enemy: 'one enemy', enemy_all: 'all enemies', self: 'self', ally: 'a teammate', team: 'a teammate or self', none: '' }[d.target] || d.target;
    for (const o of ops) {
      if (o.op === 'attack') {
        out.push((o.hits.length > 1 ? o.hits.length + ' hits of ' : 'hit ') + o.hits.map(h => h.basic ? (P.basic_attack.coef_pm / 1000) + 'A ' + P.basic_attack.damage_type : mag(h.magnitude) + ' ' + h.type + (h.pen_bp ? ' (' + h.pen_bp / 100 + '% pen.)' : '')).join(' + '));
        for (const x of o.on_hit || []) out.push('on hit: ' + (x.op === 'status' ? x.kind : x.op));
      } else if (o.op === 'status') out.push(o.kind + (o.stacks ? ' ×' + o.stacks : ''));
      else if (o.op === 'heal' || o.op === 'shield' || o.op === 'damage' || o.op === 'recoil') out.push(o.op + ' ' + (o.magnitude ? mag(o.magnitude) : ''));
      else if (o.op === 'barrier') out.push('Barrier ×' + (o.charges || 1));
      else if (o.op === 'gauge') out.push('advance gauge ' + o.delta + '%');
      else if (o.op === 'call_basic') out.push('a teammate makes a basic attack (called; 2 capacity)');
      else if (o.op === 'detonate') out.push('detonate ' + o.kind + ' (' + o.bp / 100 + '% of remaining)');
      else if (o.op === 'convert') out.push('convert ' + o.kind + ' → ' + o.into + ' (60% of remaining, 3 ticks)');
      else if (o.op === 'copy') out.push('copy ' + o.kind + ' to 2 others (' + (o.potency_bp || 10000) / 100 + '%)');
      else if (o.op === 'resource') out.push('+' + o.gain + ' ' + o.name);
      else out.push(o.op);
    }
    return (d.slot === 'quick' ? 'Quick Action. ' : 'Main Action. ') + (tgt ? 'Target: ' + tgt + '. ' : '') + (out.join('; ') || 'no effect') + (id === 'basic' ? '; +2 Energy' : '');
  }
  const cdUnits = (P, def) => P.cooldowns[def.cooldown];

  /* ---------------- session (one battle) ---------------- */
  // AI: the existing legal decision interface (PVE.sim.POLICIES) on the side's own RNG stream
  function makeAI(seed, policy) { const P = profile(); return PVE().sim.POLICIES[policy || 'damage-first']({ rng: new (PVE().core.Rng)(seed), profile: P.profile, registry: PVE().actions.REGISTRY }); }
  function createSession(o) {
    const preset = presetById(o.preset); if (!preset) throw new Error('unknown preset ' + o.preset);
    const scenario = JSON.parse(JSON.stringify(preset.scenario));
    const battle = PVE().battle.createBattle({ scenario, profile: profile(), seed: o.seed, log: 'full' });
    const ai = { A: makeAI(o.seed, o.aiA || 'damage-first'), B: makeAI(o.seed, o.aiB || 'damage-first') };
    const s = { preset, seed: o.seed, battle, ai, seen: 0, auto: { A: !!o.autoA, B: true }, script: o.script || null, scriptAt: 0, st: null };
    s.st = battle.advance();
    return s;
  }
  // events produced since the last call (the playback queue); the engine has already finished resolving them
  function takeNew(s) { const ev = s.battle.events(); const out = ev.slice(s.seen); s.seen = ev.length; return out; }
  const sideOf = (s, id) => id[0];
  // decide for the pending request: scripted (replay) → AI (team B, or A on auto) → null (wait for the player)
  function autoDecision(s) {
    if (s.st.status !== 'decision') return null;
    const req = s.st.request;
    if (s.script) { const d = s.script[s.scriptAt]; return d ? (d.end ? { end: true } : { action: d.action, targets: d.targets }) : null; }
    const side = sideOf(s, req.actor);
    if (!s.auto[side]) return null;
    return s.ai[side](Object.assign({ actorSide: side }, req), s.battle.view());
  }
  function decide(s, d) {
    const r = s.battle.decide(d); if (!r.ok) return r;
    if (s.script) s.scriptAt++;
    s.st = s.battle.advance();
    return r;
  }
  // run every automatic decision until the player must choose or the battle ends; returns the new events
  function runAuto(s, maxSteps) {
    let k = 0;
    while (s.st.status === 'decision' && k++ < (maxSteps || 100000)) {
      const d = autoDecision(s); if (!d) break;
      const r = decide(s, d); if (!r.ok) return { error: r.error };
    }
    return { ok: true };
  }

  /* ---------------- names and log text ---------------- */
  function namer(view) { const m = {}; for (const a of view.actors) m[a.id] = a.name; return id => id ? (m[id] ? m[id] + '·' + id : id) : '—'; }
  const tu = t => (t / 1000).toFixed(t % 1000 ? 1 : 0);
  // { cls, text } for a log line, or null for bookkeeping events; cls ∈ turn attack hit miss crit damage heal overheal
  // shield barrier status reaction skip energy defeat chain end
  function logLine(e, nm) {
    const N = nm, T = e.target ? N(e.target) : '';
    switch (e.type) {
      case 'turn_start': return { cls: 'turn', text: `${N(e.actor)}'s turn (Energy ${e.energy})` };
      case 'turn_skipped': return { cls: 'status', text: `${N(e.actor)} loses the turn (${e.reason || 'Stun'})` };
      case 'extra_turn_start': return { cls: 'turn', text: `${N(e.actor)} takes an EXTRA turn` };
      case 'action_used': return { cls: 'turn', text: `${N(e.actor)} uses ${e.extra ? 'EXTRA ' : ''}${e.slot === 'quick' ? 'Quick' : 'Main'} Action ${actionName(e.action)}${e.targets && e.targets.length ? ' → ' + e.targets.map(N).join(', ') : ''}${e.cost ? ' (−' + e.cost + ' Energy)' : ''}` };
      case 'end_turn_chosen': return { cls: 'turn', text: `${N(e.actor)} ends the turn (Quick Action not used)` };
      case 'attack_initiated': return { cls: 'attack', text: `${N(e.actor)} attacks${e.called ? ' (called attack)' : ''}` };
      case 'hit': return { cls: e.crit ? 'crit' : 'hit', text: `${e.crit ? 'CRITICAL hit' : 'Hit'} on ${T} (${e.chance_bp / 100}% chance)` };
      case 'avoided': return { cls: 'miss', text: `MISS — ${T} avoids (${e.chance_bp / 100}% chance)` };
      case 'intercept': return { cls: 'shield', text: `${N(e.actor)} intercepts the hit aimed at ${T}` };
      case 'damage': return { cls: 'damage', text: `${T} takes ${e.actual} ${e.damage_type}${e.direct ? '' : ' (' + (e.status || e.source) + ')'}${e.absorbed ? ', ' + e.absorbed + ' absorbed' : ''}${e.overkill ? ', overkill ' + e.overkill : ''} → ${e.hp} HP${e.actor ? ' · from ' + N(e.actor) : ''}` };
      case 'heal': return { cls: 'heal', text: `${T} heals ${e.actual}${e.status ? ' (' + e.status + ')' : ''} → ${e.hp} HP` };
      case 'overheal': return { cls: 'overheal', text: `${T} overheal ${e.excess}` };
      case 'shield_gain': return { cls: 'shield', text: `${T} gains ${e.actual} Shield${e.overflow ? ' (' + e.overflow + ' over the cap)' : ''} → ${e.total}` };
      case 'shield_overflow': return { cls: 'shield', text: `${T} Shield is full (${e.amount} lost)` };
      case 'shield_absorb': return { cls: 'shield', text: `${T} Shield absorbs ${e.absorbed} → ${e.remaining} left` };
      case 'shield_break': return { cls: 'shield', text: `${T} Shield grant breaks (by ${N(e.actor)})` };
      case 'shield_expire': return { cls: 'shield', text: `${T} Shield grant expires (${e.points})` };
      case 'barrier_block': return { cls: 'barrier', text: `${T} Barrier blocks ${e.prevented} (${e.charges} left)` };
      case 'barrier_gain': return { cls: 'barrier', text: `${T} gains Barrier (${e.charges})` };
      case 'status_apply': return { cls: 'status', text: `${T} gets ${e.status}${e.stacks ? ' ×' + e.stacks : ''}${e.added && e.status === 'bleed' ? ' (pool ' + e.pool + ')' : ''}${e.actor ? ' from ' + N(e.actor) : ''}` };
      case 'status_stack': return { cls: 'status', text: `${T} ${e.status} +${e.added}${e.stacks != null ? ' → ' + e.stacks + ' stacks' : e.pool != null ? ' → pool ' + e.pool : ''}` };
      case 'status_refresh': return { cls: 'status', text: `${T} ${e.status} refreshed` };
      case 'status_extend': return { cls: 'status', text: `${T} ${e.status} extended to t=${tu(e.expiresAt)}` };
      case 'status_remove': return { cls: 'status', text: `${T} loses ${e.status} (${e.reason})` };
      case 'status_expire': return { cls: 'status', text: `${T} ${e.status} expired` };
      case 'status_transfer': return { cls: 'status', text: `${e.status} moves ${N(e.from)} → ${T}` };
      case 'status_convert': return { cls: 'status', text: `${T} ${e.status} converted → ${e.into} (${(e.total / 1000).toFixed(2)} raw over ${e.schedule.length} ticks)` };
      case 'status_ignored': return { cls: 'skip', text: `${T} ${e.status} not applied (${e.reason})` };
      case 'stun_ignored': return { cls: 'skip', text: `${N(e.actor)} is already stunned` };
      case 'detonate': return { cls: 'damage', text: `${N(e.actor)} detonates ${e.status} on ${T} (${(e.released / 1000).toFixed(1)} raw)` };
      case 'taunt_consumed': return { cls: 'status', text: `Taunt used up (${N(e.actor)} had to target ${N(e.taunter)})` };
      case 'gauge_shift': return { cls: 'status', text: `${T} gauge ${e.delta > 0 ? '+' : ''}${e.delta}%` };
      case 'gauge_shift_blocked': return { cls: 'skip', text: `${T} gauge lock blocks the shift` };
      case 'gauge_paused': return { cls: 'status', text: `${N(e.actor)} is frozen until t=${tu(e.until)}` };
      case 'rate_change': return { cls: 'status', text: `${N(e.actor)} speed now ${e.rate_bp / 100}%` };
      case 'resource_gain': return { cls: 'energy', text: `${N(e.actor || e.target)} +${e.amount} ${e.name}` };
      case 'reaction': return { cls: 'reaction', text: `REACTION ${N(e.actor)}: ${(e.def || '').replace('lab.p.', '').replace('sys.', '')} (cost ${e.cost}${e.discounts && e.discounts.length ? ', discounted' : ''}; team ${e.actor[0]} has ${e.remaining} left)` };
      case 'called_attack': return { cls: 'reaction', text: `CALLED ATTACK ${N(e.ally)} → ${N(e.target)} (cost ${e.cost})` };
      case 'reaction_skip': return { cls: 'skip', text: `skipped ${(e.def || '').replace('lab.p.', '')} of ${N(e.actor)}: ${e.reason === 'capacity' ? 'no Chain Capacity (needs ' + e.cost + ', has ' + e.remaining + ')' : e.reason.replace('_', ' ')}` };
      case 'reserve_release': return { cls: 'reaction', text: `SECOND WIND: ${N(e.actor)} releases +${e.amount} capacity for team ${e.side}` };
      case 'defeat': return { cls: 'defeat', text: `${N(e.actor)} is DEFEATED${e.by ? ' by ' + N(e.by) : ''}` };
      case 'battle_end': return { cls: 'end', text: `Battle over: ${e.outcome}${e.winner ? ' — team ' + e.winner + ' wins' : ''}${e.reason ? ' (' + e.reason + ')' : ''}` };
      default: return null;
    }
  }

  /* ---------------- chain tracking + playback pacing ---------------- */
  // turns an event batch into playback beats. Every displayed event is one beat; bookkeeping events ride along with the
  // next beat. Pacing (approved P0 seed, D-045): reactions 1–3 of a root at normal pace; 4–10 three times faster;
  // beyond 10 a root's further reactions are compressed into one beat each 10 reactions. Pacing reads events only.
  const PACE = { base: 520, fast: 170, compressEvery: 10, after1: 3, after2: 10 };
  function plan(events, nm) {
    const beats = []; let carry = [], reactions = 0, root = null, compressed = null;
    const flushCompressed = () => { if (compressed) { beats.push({ events: compressed.events, lines: compressed.lines, delay: PACE.fast, compressed: compressed.count }); compressed = null; } };
    for (const e of events) {
      if (e.type === 'root_open') { flushCompressed(); root = e.root; reactions = 0; }
      if (e.type === 'reaction' || e.type === 'called_attack') reactions++;
      const line = logLine(e, nm);
      carry.push(e);
      if (!line) { if (e.type === 'root_close') { flushCompressed(); if (beats.length) beats[beats.length - 1].events.push(...carry); else beats.push({ events: carry, lines: [], delay: 0 }); carry = []; } continue; }
      const phase = reactions <= PACE.after1 ? 0 : reactions <= PACE.after2 ? 1 : 2;
      if (phase === 2) {
        if (!compressed) compressed = { events: [], lines: [], count: 0 };
        compressed.events.push(...carry); compressed.lines.push(line); carry = [];
        if (e.type === 'reaction' || e.type === 'called_attack') { compressed.count++; if (compressed.count >= PACE.compressEvery) flushCompressed(); }
        continue;
      }
      beats.push({ events: carry, lines: [line], delay: phase === 0 ? (line.cls === 'turn' ? PACE.base * 0.6 : PACE.base) : PACE.fast, phase }); carry = [];
    }
    flushCompressed();
    if (carry.length) { if (beats.length) beats[beats.length - 1].events.push(...carry); else beats.push({ events: carry, lines: [], delay: 0 }); }
    return beats;
  }
  // chain state while playing: the current root's budgets, spend and chain length (reactions so far), from events only
  function chainTracker() {
    const c = { root: null, kind: null, budget: null, left: { A: null, B: null }, length: 0, last: null, ended: null };
    c.feed = e => {
      if (e.type === 'root_open') { c.root = e.root; c.kind = e.kind; c.length = 0; c.ended = null; c.skip = null;
        const tot = s => e.budget[s].base + e.budget[s].reserves.reduce((x, r) => x + r[1], 0);
        c.budget = { ceiling: e.budget.ceiling, A: e.budget.A.base, B: e.budget.B.base, reserveA: tot('A') - e.budget.A.base, reserveB: tot('B') - e.budget.B.base };
        c.left = { A: e.budget.A.base, B: e.budget.B.base }; }
      else if (e.type === 'reaction' || e.type === 'called_attack') { c.length++; if (e.remaining != null) c.left[e.actor[0]] = e.remaining; else if (e.cost) c.left[e.actor[0]] -= e.cost; }
      else if (e.type === 'reserve_release') c.left[e.side] = e.remaining;
      else if (e.type === 'reaction_skip') c.skip = e;
      else if (e.type === 'root_close') {
        c.left = { A: e.leftA, B: e.leftB };
        if (c.length > 0) c.ended = { length: c.length, spentA: e.spentA, spentB: e.spentB, leftA: e.leftA, leftB: e.leftB,
          why: c.skip && c.skip.reason === 'capacity' ? `team ${c.skip.actor[0]} ran out of Chain Capacity (needed ${c.skip.cost}, had ${c.skip.remaining})`
            : c.skip && c.skip.reason === 'no_effect' ? 'the next reaction would have had no effect'
            : c.skip && c.skip.reason === 'owner_defeated' ? 'the reacting combatant was defeated' : 'no further triggers' };
        c.last = c.ended || c.last;
      }
    };
    return c;
  }

  /* ---------------- export and replay ---------------- */
  function exportText(s) {
    const sum = s.battle.summary(), rec = s.battle.record();
    const diag = { lab: 'snapmon-combat-lab-4E1', preset: s.preset.id, synthetic: true, engine: sum.engine, profile: sum.profile.id + '@' + sum.profile.version, profile_hash: sum.profile.hash,
      seed: s.seed, outcome: sum.outcome, t_units: sum.units, events: sum.events, roots: sum.roots, fingerprint: sum.fingerprint,
      chain: { paid: sum.chain.paid, maxPaidPerRoot: sum.chain.maxPaidPerRoot, maxFanout: sum.chain.maxFanout, skipped: sum.chain.skipped, releases: sum.chain.releases },
      actors: sum.actors.map(a => ({ id: a.id, hp: a.hp, maxHp: a.maxHp, alive: a.alive, turns: a.turns, dealt: a.damageDealt, taken: a.damageTaken, healed: a.healed })) };
    return JSON.stringify({ diagnostics: diag, replay: rec });
  }
  // a replay record from the clipboard/export: checked by the existing engine replay (sim.replay); returns { ok, … }
  function verifyReplay(rec) { return PVE().sim.replay(rec, profile()); }
  function replaySession(rec) {
    if (rec.format !== PVE().battle.REPLAY_FORMAT) throw new Error(verifyReplay(rec).error || 'not a replay record of this engine');
    const id = String(rec.scenario && rec.scenario.id || '').replace(/^lab-/, '');
    return createSession({ preset: id, seed: rec.seed, script: rec.decisions });
  }

  /* ---------------- determinism check (Node ↔ WebView ↔ phone) ---------------- */
  // fixed recorded battles: every preset with fixed seeds, both teams on the existing policies. The expected
  // fingerprints are produced in Node (tools/pve/lab-expected.js → src/combat-lab/expected.js) and compared here.
  const DETERMINISM_CASES = [];
  for (const p of PRESETS) for (const seed of [1, 2]) DETERMINISM_CASES.push({ id: p.id + '#' + seed, preset: p.id, seed, A: seed === 1 ? 'damage-first' : 'random', B: 'random' });
  function runCase(c) {
    const P = profile(), preset = presetById(c.preset);
    const r = PVE().sim.run({ scenario: JSON.parse(JSON.stringify(preset.scenario)), profile: P, seed: c.seed, log: 'summary', policies: { A: c.A, B: c.B } });
    const rep = PVE().sim.replay(r.record, P);
    return { id: c.id, fingerprint: r.summary.fingerprint, outcome: r.summary.outcome.type + (r.summary.outcome.winner ? ':' + r.summary.outcome.winner : ''), events: r.summary.events, replayOk: rep.ok };
  }
  function determinism(expected) {
    const rows = DETERMINISM_CASES.map(c => { const r = runCase(c), x = expected && expected.cases.find(e => e.id === c.id); return Object.assign(r, { expected: x ? x.fingerprint : null, match: !!x && x.fingerprint === r.fingerprint && x.outcome === r.outcome && x.events === r.events }); });
    const P = profile();
    const digest = PVE().core.hashString(rows.map(r => r.id + '=' + r.fingerprint).join('|'));
    const sameBuild = !!expected && expected.engine === PVE().battle.ENGINE_VERSION && expected.profile_hash === P.record.hash;
    return { engine: PVE().battle.ENGINE_VERSION, profile_hash: P.record.hash, sameBuild, rows, matches: rows.filter(r => r.match).length, total: rows.length, replayOk: rows.every(r => r.replayOk), digest: String(digest), expectedDigest: expected ? expected.digest : null };
  }

  return { PRESETS, presetById, profile, actionName, explain, cdUnits, createSession, takeNew, autoDecision, decide, runAuto, namer, logLine, plan, PACE, chainTracker, exportText, verifyReplay, replaySession, DETERMINISM_CASES, runCase, determinism };
});
