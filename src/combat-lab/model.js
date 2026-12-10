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
  // short explanation of an action (one line): the full self-contained description joined (see describeAction below)
  function explain(id, prof) { const d = describeAction(id, prof); return d ? d.summary : ''; }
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
  // D-064 diagnostics: base raw and the roll of an eligible packet; derived / exact packets say nothing
  const roll = e => e.variance_bp != null && e.raw_milli != null ? ` [base ${(e.raw_milli / 1000).toFixed(e.raw_milli % 1000 ? 2 : 0)} raw ×${(e.variance_bp / 100).toFixed(2)} %]` : '';
  function logLine(e, nm) {
    const N = nm, T = e.target ? N(e.target) : '';
    switch (e.type) {
      case 'turn_start': return { cls: 'turnhdr', text: `▶ ${N(e.actor)} — TURN START (Energy ${e.energy})` };
      case 'turn_end': return { cls: 'turnend', text: `■ ${N(e.actor)} — turn over` };
      case 'turn_skipped': return { cls: 'status', text: `${N(e.actor)} loses the turn (${e.reason || 'Stun'})` };
      case 'extra_turn_start': return { cls: 'extra', text: `↳ ${N(e.actor)} gets an EXTRA action (granted inside the current chain; not a normal turn)` };
      case 'action_used': return { cls: 'turn', text: `${N(e.actor)} uses ${e.extra ? 'EXTRA ' : ''}${e.slot === 'quick' ? 'Quick' : 'Main'} Action ${actionName(e.action)}${e.targets && e.targets.length ? ' → ' + e.targets.map(N).join(', ') : ''}${e.cost ? ' (−' + e.cost + ' Energy)' : ''}` };
      case 'end_turn_chosen': return { cls: 'turn', text: `${N(e.actor)} presses End Turn${e.quick_unused ? ' (Quick Action not used)' : ''}` };
      case 'attack_initiated': return { cls: 'attack', text: `${N(e.actor)} attacks${e.called ? ' (called attack)' : ''}` };
      case 'hit': return { cls: e.crit ? 'crit' : 'hit', text: `${e.crit ? 'CRITICAL hit' : 'Hit'} on ${T} (${e.chance_bp / 100}% chance)` };
      case 'avoided': return { cls: 'miss', text: `MISS — ${T} avoids (${e.chance_bp / 100}% chance)` };
      case 'intercept': return { cls: 'shield', text: `${N(e.actor)} intercepts the hit aimed at ${T}` };
      case 'damage': return { cls: 'damage', text: `${T} takes ${e.actual} ${e.damage_type}${e.direct ? '' : ' (' + (e.status || e.source) + ')'}${e.absorbed ? ', ' + e.absorbed + ' absorbed' : ''}${e.overkill ? ', overkill ' + e.overkill : ''} → ${e.hp} HP${e.actor ? ' · from ' + N(e.actor) : ''}${roll(e)}` };
      case 'heal': return { cls: 'heal', text: `${T} heals ${e.actual}${e.status ? ' (' + e.status + ')' : ''} → ${e.hp} HP${roll(e)}` };
      case 'overheal': return { cls: 'overheal', text: `${T} overheal ${e.excess}${roll(e)}` };
      case 'shield_gain': return { cls: 'shield', text: `${T} gains ${e.actual} Shield${e.overflow ? ' (' + e.overflow + ' over the cap)' : ''} → ${e.total}` };
      case 'shield_overflow': return { cls: 'shield', text: `${T} Shield is full (${e.amount} lost)` };
      case 'shield_absorb': return { cls: 'shield', text: `${T} Shield absorbs ${e.absorbed} → ${e.remaining} left` };
      case 'shield_break': return { cls: 'shield', text: `${T} Shield grant breaks (by ${N(e.actor)})` };
      case 'shield_expire': return { cls: 'shield', text: `${T} Shield grant expires (${e.points})` };
      case 'barrier_block': return { cls: 'barrier', text: `${T} Barrier blocks ${e.prevented} (${e.charges} left)` };
      case 'barrier_gain': return { cls: 'barrier', text: `${T} gains Barrier (${e.charges})` };
      case 'status_apply': return { cls: 'status', text: `${T} gets ${e.status}${e.stacks ? ' ×' + e.stacks : ''}${e.added && e.status === 'bleed' ? ' (pool ' + e.pool + ')' : ''}${e.actor ? ' from ' + N(e.actor) : ''}` };
      case 'status_stack': return { cls: 'status', text: `${T} ${e.status} +${e.added}${e.stacks != null ? ' → ' + e.stacks + ' stacks' : e.pool != null ? ' → pool ' + e.pool : ''}` };
      case 'status_refresh': return { cls: 'status', text: e.merge === 'additive' ? `${T} ${e.status}: +${fmtNum(e.added / 1000)} raw added (${e.schedule.map(x => fmtNum([].concat(x).reduce((a, b) => a + b, 0) / 1000)).join(' / ')} per tick)` : `${T} ${e.status} refreshed` };
      case 'status_extend': return { cls: 'status', text: `${T} ${e.status} extended${e.ticks != null ? ' by ' + e.ticks + ' tick' + (e.ticks === 1 ? '' : 's') : ''} to t=${tu(e.expiresAt)}` };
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
  // provisional presentation tuning (D-054): half of build 34's speed (520 → 1040 ms, 170 → 340 ms); 0.5× / 1× / 2× / 4×
  // impact (V02, provisional): the interval between the successive hits of ONE multi-hit attack in the Battle View at 1×
  const PACE = { base: 1040, fast: 340, impact: 700, compressEvery: 10, after1: 3, after2: 10, speeds: [0.5, 1, 2, 4] };
  // opts.group (Battle View, 4E-1V): the events of ONE attack (action_used + attack_initiated + its hits/misses/
  // direct damage, the attacker's shield absorption) share one beat, so an area attack on 15 targets is one readable
  // moment instead of 30 beats. Order and content of the events are unchanged; only the beat boundaries differ.
  function plan(events, nm, opts) {
    const group = !!(opts && opts.group);
    const beats = []; let carry = [], reactions = 0, root = null, compressed = null, grp = null;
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
      if (group) {
        const key = e.attack || null, joins = grp && grp.beat === beats[beats.length - 1] && grp.phase === phase && (
          (key && key === grp.attack) || (e.type === 'attack_initiated' && !grp.attack && grp.actor === e.actor && !e.called) ||
          ((e.type === 'shield_absorb' || e.type === 'shield_break') && grp.attack && e.actor === grp.actor));
        if (joins) {
          // V02: a new authored hit index of the SAME attack starts its own impact beat (events and order unchanged); the
          // previous impact then waits PACE.impact (scaled like other accelerated beats), the last one the attack's own delay.
          // An area hit (same index on several targets) stays one beat; the engine resolves target by target, so a multi-hit
          // area attack shows its hits in that order.
          if (e.hit != null && e.attack && e.attack === grp.attack && grp.hit != null && e.hit !== grp.hit) {
            grp.beat.delay = phase === 0 ? PACE.impact : Math.round(PACE.impact * PACE.fast / PACE.base);
            const nb = { events: carry, lines: [line], delay: grp.delay0, phase, impact: e.hit };
            beats.push(nb); grp.beat = nb; grp.hit = e.hit; carry = []; continue;
          }
          if (e.hit != null && e.attack && e.attack === grp.attack && grp.hit == null) grp.hit = e.hit;
          grp.beat.events.push(...carry); grp.beat.lines.push(line); if (e.type === 'attack_initiated') grp.attack = e.attack; carry = []; continue; }
      }
      beats.push({ events: carry, lines: [line], delay: phase === 0 ? (/^turn/.test(line.cls) ? PACE.base * 0.6 : PACE.base) : PACE.fast, phase }); carry = [];
      grp = group && (e.type === 'action_used' || e.type === 'attack_initiated') ? { beat: beats[beats.length - 1], actor: e.actor, attack: e.type === 'attack_initiated' ? e.attack : null, phase, hit: null, delay0: beats[beats.length - 1].delay } : (group && grp && grp.beat === beats[beats.length - 1] ? grp : null);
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

  /* ---------------- readable names and hold-to-read information (D-055) ---------------- */
  // Everything is derived from the profile, the action/passive definitions and the engine view; nothing invents numbers.
  const NAMES = { gauge_lock: 'Gauge Lock', hunt: 'Hunt mark', target: 'Target mark', resist: 'Resistance', predictive: 'Predictive Routing', interception: 'Interception (bodyguard)', reflect: 'Reflection', regen: 'Regeneration', empowerment: 'Empowerment' };
  const human = k => NAMES[k] || String(k).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const pct = bp => (bp / 100).toFixed(bp % 100 ? 1 : 0) + ' %';
  const TIME_NOTE = 'Time is simulated combat time in units, not seconds; Speed 100 fills the action gauge once every 100 units.';
  /* ---- ONE explanation source (D-055 amended 2026-12-09, owner: self-contained tooltips). Everything below is computed
     from the resolved profile (P), the engine's own default tables (PVE.effects.defaults) and the action/passive
     definitions; it works for any profile override and for future registry actions built from the same op vocabulary.
     Both the Technical View and the Battle View read it. ---- */
  const A = pm => fmtNum(pm / 1000) + 'A';                         // per mille of Attack → "1.4A"
  const ofAtk = pm => `${A(pm)} (${fmtNum(pm / 10)} % of the user's Attack)`;
  const fmtNum = x => Number.isInteger(x) ? String(x) : String(+x.toFixed(3));
  const units = u => `${fmtNum(u)} time units`;
  // D-064 variance text: the exact BASE range (no sampling, no draw) of `pm` per mille of Attack at Attack `atk`, before
  // the target's Defense / resistances / shields (they are applied after the roll, then the packet is rounded once)
  const fmtR = milli => fmtNum(milli / 1000);
  function varies(P, kind, pm, what, atk) {
    const r = kind === 'heal' ? P.variance.heal_bp : P.variance.damage_bp, S = atk || P.stats.attack, base = pm * S; // raw milli
    if (!r) return `${what}: fixed (no variance in this profile).`;
    return `${what} rolls ×${pct(10000 - r)}–${pct(10000 + r)} independently: ${fmtR(base)} raw base → ${fmtR(base * (10000 - r) / 10000)}–${fmtR(base * (10000 + r) / 10000)} raw at Attack ${S}, before ${kind === 'heal' ? 'healing modifiers' : 'Defense, resistances and shields'}.`;
  }
  const P_ = prof => (prof || profile()).profile;
  const defaultsOf = P => PVE().effects.defaults(P);
  // what an effect kind does, with its magnitude/duration under profile P. o: the authored op/opts (coefPm, stacks,
  // duration, bp, type, charges) when known; otherwise the profile defaults.
  function effectText(kind, P, o) {
    o = o || {}; const ST = P.statuses, BF = P.buffs, CT = P.controls, PR = P.protection, D = defaultsOf(P);
    const dur = o.duration != null ? o.duration : D.duration(kind), bp = o.bp != null ? o.bp : D.bp(kind);
    const coef = k => o.coef_pm != null ? o.coef_pm : o.magnitude ? P.magnitudes_pm[o.magnitude] : ST[k].coef_pm;
    const per = `every ${ST.tick_interval} units`;
    switch (kind) {
      case 'burn': return `Burn: ${A(coef('burn'))} fire damage ${per} for ${units(dur)} (${Math.floor(dur / ST.tick_interval)} ticks, potency fixed when applied). ${varies(P, 'damage', coef('burn'), 'Each tick (one packet per owner)')} The stored potency and budget stay fixed. Damage over time ignores accuracy and crits. A stronger Burn replaces a weaker one; reapplying never shortens it. Converted damage is ADDED to a Burn as extra packets (never lost to a stronger Burn). It ends right after its last tick.`;
      case 'poison': return `Poison${o.stacks ? ' ×' + o.stacks : ''}: each stack deals ${A(coef('poison'))} toxic damage ${per} for ${units(dur)} (${Math.floor(dur / ST.tick_interval)} ticks). ${varies(P, 'damage', coef('poison'), 'Each tick, each owner\'s combined packet (not each stack)')} Stacks add up (max ${ST.poison.max_stacks}); new stacks refresh the shared duration; copied stacks keep their own remaining time. Each stack ends right after its last tick.`;
      case 'bleed': return `Bleed: adds a wound pool of ${A(coef('bleed'))}; ${per} it deals the whole pool as physical damage; ${(ST.bleed.halve_every || 1) > 1 ? 'after every ' + ST.bleed.halve_every + ' activations at the same level (every ' + (ST.bleed.halve_every * ST.tick_interval) + ' units)' : 'after each activation'} the pool halves (rounded down) until it reaches 0 (it is removed right after its last positive activation). Pool cap ${fmtNum(ST.bleed.max_pool_hp_bp / 100)} % of max HP. Each tick's packet per owner rolls ×${pct(10000 - P.variance.damage_bp)}–${pct(10000 + P.variance.damage_bp)}; the pool and its halving are not changed by the roll.`;
      case 'shock': return `Shock: ${o.pulses || ST.shock.pulses} separate electric pulses of ${A(coef('shock'))} each ${per} for ${units(dur)} (${Math.floor(dur / ST.tick_interval)} ticks). Each pulse is its own damage packet (one per owner). ${varies(P, 'damage', coef('shock'), 'Each pulse')} Converted damage is added pulse by pulse. It ends right after its last tick.`;
      case 'regen': return `Regeneration: heals ${A(coef('regen'))} ${per} for ${units(dur)} (${Math.floor(dur / ST.tick_interval)} ticks). ${varies(P, 'heal', coef('regen'), 'Each tick')} The strongest Regeneration applies. It keeps ticking at full HP (the excess is overheal) and ends right after its last tick.`;
      case 'strength': return `Strength: Attack +${pct(bp)} for ${units(dur)} (raises direct damage, damage-over-time potency, healing and shields; the strongest Strength applies).`;
      case 'fortification': return `Fortification: Defense +${pct(bp)} for ${units(dur)}.`;
      case 'precision': return `Precision: hit chance +${pct(bp)} for ${units(dur)}.`;
      case 'focus': return `Focus: critical-hit chance +${pct(bp)} for ${units(dur)}.`;
      case 'evasion': return `Evasion: chance to avoid direct hits +${pct(bp)} for ${units(dur)}.`;
      case 'guard': return `Guard: DIRECT damage taken −${pct(bp)} for ${units(dur)} (not damage over time).`;
      case 'haste': return `Haste: action-gauge progression +${pct(bp)} for ${units(dur)} — turns come sooner.`;
      case 'chill': return `Chill: action-gauge progression −${pct(bp)} for ${units(dur)} — turns come later; the gauge already filled is kept.`;
      case 'reflect': return `Reflection: for ${units(dur)}, returns ${pct(bp)} of the direct HP damage taken to the attacker (a paid reaction, 1 Chain Capacity).`;
      case 'resist': return `Resistance${o.type ? ' (' + o.type + ')' : ''}: damage of that type −${pct(bp)} for ${units(dur)}.`;
      case 'vulnerability': return `Vulnerability: takes +${pct(bp)} damage from every source for ${units(dur)}.`;
      case 'exposure': return `Exposure: damage-over-time applied to it is ${pct(bp)} stronger (fixed when applied) for ${units(dur)}.`;
      case 'decay': return `Decay: healing received ×${pct(bp)} for ${units(dur)}.`;
      case 'corrosion': return `Corrosion: Shield points are consumed ×${pct(bp)} as fast for ${units(dur)}.`;
      case 'empowerment': return `Empowerment${o.type ? ' (' + o.type + ')' : ''}: the next landed direct hit within ${units(dur)} adds ${ofAtk(bp)}; it is used up by that hit.`;
      case 'predictive': return `Predictive Routing: the next paid reaction of this combatant within ${units(dur)} costs 1 less Chain Capacity.`;
      case 'gauge_lock': return `Gauge Lock: for ${units(dur)}, delays (gauge reductions) from others are blocked; advances still work.`;
      case 'interception': return `Interception: for ${units(dur)} (${o.charges || 1} use), the user (protector) takes the next single-target direct hit aimed at this teammate instead.`;
      case 'barrier': return `Barrier ×${o.charges || 1}: each charge blocks one whole direct hit before Shield and HP (max ${PR.barrier_max_charges} charges, ${units(dur)}). Damage over time is not blocked.`;
      case 'hunt': return `Hunt mark: marks the target for ${units(dur)}; some abilities react to marked targets (e.g. lifesteal).`;
      case 'target': return `Target mark: marks the target for ${units(dur)}; some abilities react to marked targets.`;
      case 'stun': return 'Stun: the target\'s next normal turn is skipped (the Stun lasts until that turn).';
      case 'freeze': return `Freeze: the action gauge pauses for ${units(dur)}, then progression resumes from where it was (accumulated gauge is not reset).`;
      case 'silence': return `Silence: for ${units(dur)} only the basic attack can be used (no other Main Actions and no Quick Actions).`;
      case 'taunt': return `Taunt: for ${units(dur)} or ${o.charges || CT.taunt_charges} use, the target's single-target offensive actions must target the caster; area actions are free. Using such an action on the caster uses it up.`;
      default: return human(kind);
    }
  }
  const TARGETS = { enemy: 'one enemy', enemy_all: 'all enemies', self: 'self', ally: 'one teammate (not self)', team: 'one teammate or self', none: 'no target' };
  const SEL = { target: 'the target', self: 'the user', all_enemies: 'every enemy', all_allies: 'every teammate', lowest_enemy: 'the enemy with the lowest HP %', other_enemy: 'another enemy', lowest_ally: 'the teammate with the lowest HP %', attacker: 'the attacker', victim: 'the damaged combatant', lowest_marked_enemy: 'the lowest-HP marked enemy (or lowest enemy)' };
  // one op → one sentence (generic over the op vocabulary of src/pve/ops.js)
  function opText(o, P, d) {
    const to = SEL[o.to || 'target'] || o.to, mag = o.coef_pm != null ? o.coef_pm : P.magnitudes_pm[o.magnitude] != null ? P.magnitudes_pm[o.magnitude] : (P.lab.magnitudes_pm || {})[o.magnitude];
    switch (o.op) {
      case 'attack': {
        const hs = o.hits.map(h => h.basic ? `${ofAtk(P.basic_attack.coef_pm)} ${P.basic_attack.damage_type}` : `${ofAtk(P.magnitudes_pm[h.magnitude])} ${h.type}${h.pen_bp ? ', ignores ' + pct(h.pen_bp) + ' of Defense' : ''}`);
        const tgt = d.target === 'enemy_all' ? 'every enemy' : 'the target';
        const out = [`Direct attack on ${tgt}: ${hs.length > 1 ? hs.length + ' separate hits of ' + (new Set(hs).size === 1 ? hs[0] : hs.join(' + ')) : hs[0]}. Each hit can miss (base hit chance ${pct(P.hit.accuracy_bp)} − target evasion) or crit (${pct(P.hit.crit_chance_bp)} base chance, ×${fmtNum(P.hit.crit_mult_bp / 10000)} damage); Defense reduces it.`];
        const pms = o.hits.map(h => h.basic ? P.basic_attack.coef_pm : P.magnitudes_pm[h.magnitude]);
        out.push(new Set(pms).size === 1 ? varies(P, 'damage', pms[0], `Each hit${o.hits.length > 1 ? ' (all ' + o.hits.length + ')' : ''}${d.target === 'enemy_all' ? ' on each target' : ''}`) + ' A crit multiplies the rolled damage.'
          : pms.map((pm, k) => varies(P, 'damage', pm, `Hit ${k + 1}${d.target === 'enemy_all' ? ' on each target' : ''}`)).join(' ') + ' A crit multiplies the rolled damage.');
        for (const x of o.on_hit || []) out.push('On each landed hit: ' + opText(Object.assign({ to: 'target' }, x), P, d));
        return out.join(' ');
      }
      case 'status': return `${effectText(o.kind, P, o)}${o.to && o.to !== 'target' ? ' (on ' + to + ')' : ''}`;
      case 'heal': return `Heals ${to} for ${ofAtk(mag)}; healing above max HP is overheal (it can trigger reactions). ${o.field ? 'The amount comes from a resolved event: exact, no roll.' : varies(P, 'heal', mag, 'The heal')}`;
      case 'heal_missing': return `Heals ${to} for ${pct(o.bp)} of missing HP — exact: no variance roll (healing modifiers, the HP cap and rounding still apply).`;
      case 'shield': return `Gives ${to} ${ofAtk(mag)} Shield points: they absorb damage before HP (total cap ${pct(P.protection.shield_cap_hp_bp)} of max HP; each grant lasts ${units(P.protection.shield_lifetime)}).`;
      case 'barrier': return effectText('barrier', P, o);
      case 'damage': return `Deals ${ofAtk(mag)} ${o.type || 'physical'} non-direct damage to ${to} (no accuracy roll, no crit). ${o.field ? 'The amount comes from a resolved event: exact, no roll.' : varies(P, 'damage', mag, 'The packet')}`;
      case 'recoil': return `The user takes ${ofAtk(mag)} ${o.type || 'physical'} recoil damage. ${varies(P, 'damage', mag, 'The packet')}`;
      case 'gauge': return o.delta > 0 ? `Advances ${to}'s action gauge by ${o.delta} % (a turn sooner; no banked turns).` : `Delays ${to}'s action gauge by ${-o.delta} % (blocked by Gauge Lock).`;
      case 'call_basic': return `The first other living teammate immediately makes a basic attack on the same target (a called attack: it costs ${P.chain.cost_called} Chain Capacity and grants no Energy).`;
      case 'detonate': return `Consumes the target's ${human(o.kind)} and deals ${pct(o.bp || 10000)} of its remaining raw damage at once as non-direct ${o.kind} damage. Nothing happens if the target has no ${human(o.kind)} with damage left. Exact: it releases the remaining BASE budget, no variance roll.`;
      case 'convert': { const T = P.statuses.convert_ticks, pul = o.into === 'shock' ? ` of ${P.statuses.shock.pulses} pulses each` : '';
        return `Consumes ${to}'s ${human(o.kind)} (${o.kind === 'poison' ? 'all of its stacks' : 'the whole effect'}) and converts ${pct(o.ratio_bp || P.statuses.convert_ratio_bp)} of its REMAINING raw damage (damage not dealt yet) into ${human(o.into)} over ${T} ticks${pul}, the first one ${units(P.statuses.tick_interval)} later. Adds that damage to any existing ${human(o.into)} (it is never lost to a stronger one); nothing happens without remaining damage. The conversion itself is exact (base budget, no roll); the new ticks roll when they hit, so the realised total can differ from the budget.`; }
      case 'copy': return `Copies the target's ${human(o.kind)} to up to ${o.count || P.statuses.spread_targets} other enemies at ${pct(o.potency_bp || 10000)} potency with its remaining duration (owned by the user). A finite ${human(o.kind)} copies only its remaining packets; an exhausted one is not copied.`;
      case 'transfer': return `Moves ${human(o.kind)} from ${SEL[o.from || 'self']} to ${to} at ${pct(o.ratio_bp || P.statuses.transfer_ratio_bp)} potency and remaining duration.`;
      case 'extend': { const u = o.units || P.statuses.extend_duration, n = Math.floor(u / P.statuses.tick_interval);
        if (o.kind === 'poison') return `Extends every Poison stack on ${to} by ${units(u)} (each stack keeps its own expiry; more ticks at the same potency). An expired effect cannot be extended.`;
        return `Extends ${to}'s ${human(o.kind)} by ${units(u)}: an ordinary ${human(o.kind)} gains ticks at its ordinary potency; a ${human(o.kind)} holding converted damage gains ${n} more tick${n === 1 ? '' : 's'} that repeat its LAST scheduled tick (same potency${o.kind === 'shock' ? ' and pulses' : ''})${u % P.statuses.tick_interval ? '; the part of a tick left over adds nothing' : ''}. An expired effect cannot be extended or revived.`; }
      case 'cleanse': return `Removes the ${o.n > 1 ? o.n + ' oldest harmful effects' : 'oldest harmful effect'} from ${to} (marks are not removed; Poison goes as a whole).`;
      case 'dispel': return `Removes the ${o.n > 1 ? o.n + ' oldest beneficial effects' : 'oldest beneficial effect'} from ${to}.`;
      case 'resource': return `+${o.gain} ${human(o.name)} for ${to} (cap ${P.resources.cap}; overflow is lost).`;
      case 'spend': return `Spends up to ${o.up_to == null ? P.resources.default_spend : o.up_to} ${human(o.name)}.`;
      case 'energy': return `+${o.gain} Energy for ${to} (max ${P.energy.max}).`;
      case 'energy_transfer': return `Gives up to ${o.n} of the user's Energy to ${to}.`;
      case 'extra_turn': return `${to} gets an extra Main Action inside the current chain.`;
      default: return o.op;
    }
  }
  // complete, self-contained description of an action: { title, header, lines[], restrictions[], summary }
  function describeAction(id, prof) {
    const d = actionDef(id); if (!d) return null;
    const P = P_(prof), cost = P.costs[d.cost], cd = P.cooldowns[d.cooldown];
    const ops = d.hits ? [{ op: 'attack', hits: d.hits }] : d.ops;
    const header = `${d.slot === 'quick' ? 'Quick Action (at most one per turn, before or after the Main Action)' : 'Main Action (exactly one per turn)'} · ${cost ? cost + ' Energy' : 'free'} · ${cd ? 'cooldown ' + units(cd) : 'no cooldown'} · target: ${TARGETS[d.target] || d.target}`;
    const lines = ops.length ? ops.map(o => opText(o, P, d)) : ['No combat effect (test fixture: it only spends the action).'];
    if (d.basic) lines.push(`When chosen it also grants +${P.energy.basic_attack_gain} Energy after the attack resolves (hit or miss).`);
    const restrictions = [];
    if (!d.basic) restrictions.push('Not usable while Silenced.');
    const single = d.target === 'enemy' && ops.some(o => ['attack', 'damage', 'status', 'detonate'].includes(o.op));
    if (single || d.basic) restrictions.push('While Taunted, a single-target offensive action must target the taunter.');
    if (d.taunt) restrictions.push('The target must then attack the user (Taunt).');
    return { title: actionName(id), header, lines, restrictions, summary: (d.slot === 'quick' ? 'Quick Action. ' : 'Main Action. ') + 'Target: ' + (TARGETS[d.target] || d.target) + '. ' + lines.join(' ') };
  }
  // compat: plain effect description by kind (profile defaults)
  function effectInfo(kind, prof) { return effectText(kind, P_(prof)); }
  // synthetic passives: trigger, effect and cost computed from the profile (no hand-written numbers)
  function passiveInfo(key, prof) {
    const P = P_(prof), m = k => ofAtk(P.magnitudes_pm[k] != null ? P.magnitudes_pm[k] : P.lab.magnitudes_pm[k]);
    const X = {
      'sys.reflect': ['When this combatant takes direct HP damage while it has Reflection', 'returns that share of the HP damage to the attacker as non-direct damage', P.chain.cost_default],
      'lab.p.counter': ["When an enemy's direct hit damages the owner", `hits back for ${m('minor')} physical (non-direct)`, P.chain.cost_default],
      'lab.p.predatory': ['When the owner damages a MARKED target', `heals the owner for ${pct(P.lab.predatory_bp)} of the HP damage dealt (lifesteal)`, P.chain.cost_default],
      'lab.p.safety_net': ['When a teammate (or the owner) is overhealed', `turns ${pct(P.lab.safety_net_bp)} of the overheal into Shield on that teammate`, P.chain.cost_default],
      'lab.p.gleam': ['When the owner gains Shield', `hits the lowest marked enemy for ${m('gleam')} radiant`, P.chain.cost_default],
      'lab.p.burn_splash': ["When the owner's Burn damages an enemy", `splashes ${m('minor')} fire onto another enemy`, P.chain.cost_default],
      'lab.p.momentum': ["After the owner's attacking action", '+1 Momentum', P.chain.cost_default], 'lab.p.storage': ["When the owner is overhealed or its Shield absorbs", '+1 Essence', P.chain.cost_default],
      'lab.p.ping': ['When an enemy damages the owner', `answers with a tiny ${m('tiny')} sonic packet`, P.chain.cost_default],
      'lab.p.nova': ["After the owner's attacking action", `hits ALL enemies for ${m('minor')} arcane`, P.chain.cost_multi],
      'lab.p.encore': ['When the owner defeats an enemy', 'grants the owner an extra Main Action inside the same chain', P.chain.cost_default],
      'lab.p.volley': ['When an enemy damages the owner', `hits ALL enemies for ${m('minor')} arcane (priority 1)`, P.chain.cost_multi],
      'lab.p.martyr': ['When the owner is hit', `the owner takes ${m('heavy')} recoil (test fixture)`, P.chain.cost_default],
      'lab.p.toxic_touch': ["When the owner's direct hit lands", 'adds 1 Poison stack (skipped without cost if the target is capped)', P.chain.cost_default],
      'lab.p.second_wind': ['Root start (flag)', `reserves +${P.chain.second_wind_reserve} extra Chain Capacity for its team, released when the team's budget reaches 0`, 0],
      'lab.p.neural': ['Discount flag', 'reaction costs reduced by the neural discount', 0], 'lab.p.optimized': ['Discount flag', 'reaction costs reduced by the optimized discount', 0],
    };
    return X[key] || null;
  }
  const PASSIVE_INFO = new Proxy({}, { get: (t, k) => passiveInfo(k), has: (t, k) => !!passiveInfo(k) });
  const RES_INFO = { charge: 'Charge', momentum: 'Momentum', growth: 'Growth', essence: 'Essence', resonance: 'Resonance' };
  // tooltip: { title, lines[] } for kind action | effect | passive | stat | resource | energy | shield
  function tip(kind, key, actor, ctx) {
    const P = P_(ctx && ctx.profile), now = ctx && ctx.t != null ? ctx.t : 0;
    if (kind === 'action') { // concise, player-facing (D-069): no cooldown, no generic boilerplate
      const b = brief(key, ctx && ctx.profile); if (!b) return null;
      const o = ctx && ctx.option;
      const why = o && !o.legal ? ({ energy: 'not enough Energy', cooldown: 'still recharging', silenced: 'silenced', no_target: 'no legal target', slot_used: 'that slot was already used this turn' }[o.reason] || o.reason) : null;
      return { title: b.title, lines: [b.header, b.cost, b.text, ...b.footers, why ? 'Unavailable now: ' + why + '.' : ''].filter(Boolean) };
    }
    if (kind === 'effect') { // concise chip window: what it does + remaining cycles (exact numbers: inspection)
      const e = key, t = potencyTier(e.kind, P, {});
      return { title: human(e.kind), lines: [effectBrief(e.kind, P, { bp: e.bp || undefined, type: e.type }), effectLive(e, now), 'Double-tap the monster for exact numbers.'].filter(Boolean) };
    }
    if (kind === 'actionFull') {
      const dsc = describeAction(key, ctx && ctx.profile); if (!dsc) return null;
      const o = ctx && ctx.option;
      const why = o && !o.legal ? ({ energy: 'not enough Energy', cooldown: 'on cooldown', silenced: 'silenced', no_target: 'no legal target', slot_used: 'that slot was already used this turn' }[o.reason] || o.reason) : null;
      return { title: dsc.title, lines: [dsc.header, ...dsc.lines, ...dsc.restrictions,
        o ? (o.legal ? 'Available now.' : 'Unavailable now: ' + why + (o.cooldownUntil && o.cooldownUntil > now ? ' (ready at t=' + (o.cooldownUntil / 1000) + ')' : '') + '.') : '', TIME_NOTE].filter(Boolean) };
    }
    if (kind === 'effectFull') {
      const e = key, left = e.expiresAt == null ? 'until consumed / depleted' : ((e.expiresAt - now) / 1000) + ' units left (ends t=' + (e.expiresAt / 1000) + ')';
      const detail = [e.stacks ? e.stacks + ' stacks' : '', e.pool ? 'pool ' + e.pool : '', e.potency && e.kind !== 'poison' ? (e.potency / 1000) + ' raw per tick' : '', e.pulses ? e.pulses + ' pulses' : '', e.bp ? pct(e.bp) : '', e.charges != null ? e.charges + ' charges' : '', e.type ? e.type : ''].filter(Boolean).join(' · ');
      const coh = e.cohorts && e.cohorts.length > 1 ? 'Stacks by expiry: ' + e.cohorts.map(c => `${c.stacks} until t=${c.expiresAt / 1000}`).join(', ') : '';
      const sum = x => fmtNum([].concat(x).reduce((a, b) => a + b, 0) / 1000);
      const fin = e.packets && e.packets.length ? `${e.finite ? 'Finite: ' : ''}${e.packets.length} tick${e.packets.length === 1 ? '' : 's'} left (${e.packets.map(sum).join(', ')} raw)${e.finite ? `, incl. ${fmtNum(e.finite / 1000)} raw of converted / carried damage${e.ordinary ? ' added to the ordinary ' + fmtNum(e.ordinary.potency / 1000) + ' raw per tick' : ''}` : ''}; it ends after the last one. These are BASE amounts; each packet rolls ×${pct(10000 - P.variance.damage_bp)}–${pct(10000 + P.variance.damage_bp)} when it resolves.` : '';
      return { title: human(e.kind), lines: [effectText(e.kind, P, { bp: e.bp || undefined, type: e.type, charges: e.charges }), detail, fin, left, e.owner ? 'Source: ' + (ctx && ctx.name ? ctx.name(e.owner) : e.owner) : '', coh].filter(Boolean) };
    }
    if (kind === 'passive') { const x = passiveInfo(key, ctx && ctx.profile); return { title: key.replace(/^lab\.p\./, '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) + ' (passive, synthetic)', lines: x ? [`Trigger: ${x[0]}.`, `Effect: ${x[1]}.`, x[2] ? `Chain Capacity cost: ${x[2]} per activation (paid by the owner's team).` : 'Costs no Chain Capacity.'] : [key] }; }
    if (kind === 'stat') {
      const st = actor.stats, mods = (actor.effects || []);
      const who = k => mods.filter(e => e.kind === k).map(e => human(e.kind) + ' ' + pct(e.bp)).join(', ');
      if (key === 'attack') return { title: 'Attack', lines: [`Effective ${fmt(st.attack.effective)} (base ${st.attack.base}${st.attack.bp !== 10000 ? '; ' + (st.attack.bp > 10000 ? '+' : '') + pct(st.attack.bp - 10000) + ' from ' + (who('strength') || 'modifiers') : ''}).`, 'Scales direct damage, damage-over-time potency, healing and shields. "1.4A" = 1.4 × Attack.'] };
      if (key === 'defense') return { title: 'Defense', lines: [`Effective ${fmt(st.defense.effective)} (base ${st.defense.base}${st.defense.bp !== 10000 ? '; +' + pct(st.defense.bp - 10000) + ' from ' + (who('fortification') || 'modifiers') : ''}).`, `Damage taken = raw × ${P.damage.defense_constant} / (${P.damage.defense_constant} + Defense); penetration ignores part of it.`, conditional(actor)] };
      if (key === 'speed') return { title: 'Speed', lines: [`Effective gauge speed ${fmt(st.speed.effective)} (base ${st.speed.base} × rate ${pct(st.speed.rate_bp)}${st.speed.rate_bp !== 10000 ? ' from ' + ([who('haste'), who('chill')].filter(Boolean).join(', ') || 'modifiers') : ''}).`, TIME_NOTE] };
      if (key === 'accuracy') return { title: 'Hit, avoid, critical', lines: [`Accuracy ${pct(st.accuracy_bp)}, evasion ${pct(st.evasion_bp)}, critical chance ${pct(st.crit_bp)} (actual hit chance depends on the target).`] };
    }
    if (kind === 'energy') return { title: 'Energy', lines: [`${actor.energy} of ${P.energy.max}. Starts at ${P.energy.start}; +${P.energy.recovery} for everyone every ${P.time.recovery_interval} units; +${P.energy.basic_attack_gain} after a chosen basic attack. Actions spend it.`] };
    if (kind === 'shield') return { title: 'Shield', lines: [`${actor.shield} points (cap = max HP). Absorbs damage before HP; each grant expires after ${P.protection.shield_lifetime} units.`] };
    if (kind === 'resource') return { title: RES_INFO[key] || human(key), lines: [`${actor.resources[key] || 0} of ${P.resources.cap}. A lab resource gained and spent by specific abilities; overflow above the cap is lost.`] };
    return null;
  }
  /* ================= PLAYER-FACING LAYER (Build 39 refinement, D-069…D-074) =================
     Three layers (permanent philosophy, D-071): WHAT does it do (concise hold tooltip: brief / effectBrief), WHAT is
     happening now (inspection: inspectLines from the engine's read-only projection), HOW exactly does it work (Help +
     the detailed reference describeAction / effectText). One data-driven source for both views; numbers come from the
     action definitions, the profile and effects.defaults — never from a second table. */
  // Combat Cycle (D-073): exactly 100 simulated time units = the time an unmodified Speed 100 combatant needs to fill its
  // gauge from zero. Presentation only: no engine time changes.
  const CYCLE_UNITS = 100;
  function cyc(u) {
    const n = u / CYCLE_UNITS;
    if (n === 0.5) return 'half a cycle';
    if (n === 0.25) return 'a quarter of a cycle';
    return `${fmtNum(+n.toFixed(3))} cycle${n === 1 ? '' : 's'}`;
  }
  // Option C (2026-12-10): P0 ticks every 50 units = "every half-cycle" (twice per cycle); other intervals stay exact
  const everyTick = P => { const u = P.statuses.tick_interval; return u === CYCLE_UNITS ? 'every cycle' : u * 2 === CYCLE_UNITS ? 'every half-cycle' : u * 4 === CYCLE_UNITS ? 'every quarter-cycle' : `every ${cyc(u)}`; };
  // how often a Bleed wound halves, in words (statuses.bleed.halve_every activations per halving)
  const halveWords = P => { const ST = P.statuses, u = ST.tick_interval * (ST.bleed.halve_every || 1); return u === CYCLE_UNITS ? 'once per cycle' : 'every ' + cyc(u); };
  const PCT = bp => fmtNum(bp / 100) + '%', PM = pm => fmtNum(pm / 10) + '%'; // concise style: "60%"
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const TYPE = t => cap(String(t || 'physical'));
  // provisional potency classification of periodic effects (D-072): PRESENTATION bands on the AUTHORED base coefficient
  // (per mille of the scaling stat), not on current Attack, buffs, RNG or accumulated totals. NOT balance; P0 values are
  // unchanged. Metric per kind: Burn per tick, Poison per stack per tick, Shock per tick (pulses × pulse), Bleed initial
  // wound pool, Regeneration per tick. cuts = lower bounds of Medium / High / Extreme.
  const POTENCY_BANDS = {
    burn: { metric: 'per tick', cuts: [150, 350, 600] },
    poison: { metric: 'per stack per tick', cuts: [60, 150, 250] },
    shock: { metric: 'per tick (pulses × pulse)', cuts: [150, 350, 600] },
    bleed: { metric: 'initial wound pool', cuts: [200, 500, 900] },
    regen: { metric: 'per tick', cuts: [150, 350, 600] },
  };
  const TIERS = ['Low', 'Medium', 'High', 'Extreme'];
  function potencyTier(kind, P, o) {
    const B = POTENCY_BANDS[kind]; if (!B) return null; o = o || {};
    const ST = P.statuses, base = o.coef_pm != null ? o.coef_pm : o.magnitude ? P.magnitudes_pm[o.magnitude] : ST[kind].coef_pm;
    if (base == null) return null; // dynamic or unknown potency: no invented tier
    const v = kind === 'shock' ? base * (o.pulses || ST.shock.pulses) : base;
    return { tier: TIERS[B.cuts.filter(c => v >= c).length], value: v, metric: B.metric };
  }
  // what a named effect does, in one sentence (footer of the concise tooltip; also the start of a status chip window)
  function effectBrief(kind, P, o) {
    o = o || {}; const D = defaultsOf(P), bp = o.bp != null ? o.bp : D.bp(kind), CT = P.controls, PR = P.protection, ST = P.statuses, ev = everyTick(P);
    const B = {
      burn: `Deals Fire damage ${ev}. A stronger Burn replaces a weaker one; converted Burn damage adds to it.`,
      poison: `Deals Toxic damage ${ev}. Additional stacks increase its damage (up to ${ST.poison.max_stacks}).`,
      bleed: (ST.bleed.halve_every || 1) > 1 ? `Deals its whole wound as Physical damage ${ev}; the wound halves ${halveWords(P)} (after every ${ST.bleed.halve_every === 2 ? 'second' : ST.bleed.halve_every + 'th'} hit) until it closes.` : `Deals its whole wound as Physical damage ${ev}, then the wound halves until it closes.`,
      shock: `Deals ${ST.shock.pulses} separate Electric pulses ${ev}.`,
      regen: `Heals ${ev}, even at full HP.`,
      strength: `+${PCT(bp)} Attack.`, fortification: `+${PCT(bp)} Defense.`, precision: `+${PCT(bp)} hit chance.`, focus: `+${PCT(bp)} critical-hit chance.`,
      evasion: `+${PCT(bp)} chance to avoid direct hits.`, guard: `Takes ${PCT(bp)} less direct damage (not damage over time).`,
      haste: `Its turn gauge fills ${PCT(bp)} faster.`, chill: `Its turn gauge fills ${PCT(Math.abs(bp))} slower; progress already made is kept.`,
      reflect: `Returns ${PCT(bp)} of the direct damage it takes to the attacker.`, resist: `Takes ${PCT(bp)} less damage of that type.`,
      vulnerability: `Takes ${PCT(bp)} more damage from every source.`, exposure: `Damage over time applied to it is ${PCT(bp)} stronger.`,
      decay: `Healing it receives is reduced to ${PCT(bp)}.`, corrosion: `Its Shield is used up ${fmtNum(bp / 10000)}× as fast.`,
      empowerment: `Its next landed hit deals an extra ${PM(bp)} of Attack.`, predictive: 'Its next paid reaction costs 1 less Chain Capacity.',
      gauge_lock: 'Its turn gauge cannot be delayed.', interception: 'The protector takes the next direct hit aimed at it.',
      barrier: 'Each charge blocks one whole direct hit.', hunt: 'A mark: some abilities and passives react to marked targets.',
      target: 'A mark: some abilities and passives react to marked targets.', stun: 'Skips its next normal turn.',
      freeze: 'Its turn gauge stops, keeping its progress, then resumes.', silence: 'Can only use Basic attack.',
      taunt: 'Its single-target attacks must target the taunter.',
    }[kind];
    return B ? `${human(kind)}: ${B}` : `${human(kind)}: see the full reference.`;
  }
  // concise status application phrase (verb-less object: "Medium Burn for 3 cycles")
  function statusPhrase(o, P, self) {
    const D = defaultsOf(P), CT = P.controls, PR = P.protection, k = o.kind, dur = o.duration != null ? o.duration : D.duration(k), t = potencyTier(k, P, o);
    const it = self ? 'itself' : 'the target';
    if (k === 'stun') return self ? 'stuns itself' : 'stuns the target (it skips its next normal turn)';
    if (k === 'bleed') return `inflicts a ${t ? t.tier + ' ' : ''}Bleed on ${it}`;
    if (k === 'taunt') { const n = o.charges || CT.taunt_charges; return `taunts the target: its next ${n === 1 ? 'single-target attack' : n + ' single-target attacks'} within ${cyc(dur)} must target the user`; }
    if (k === 'barrier') { const n = o.charges || 1; return n === 1 ? `lets ${it} block the next direct hit within ${cyc(dur)}` : `gives ${it} ${n} Barrier charges for ${cyc(dur)}`; }
    if (k === 'interception') return `protects the target: the user takes the next direct hit on it within ${cyc(dur)}`;
    if (k === 'empowerment') return `empowers ${self ? 'its' : "the target's"} next landed hit within ${cyc(dur)} (+${PM(o.bp != null ? o.bp : D.bp(k))} of Attack${o.type ? ' as ' + TYPE(o.type) : ''})`;
    if (k === 'predictive') return `makes ${self ? 'its' : "the target's"} next paid reaction within ${cyc(dur)} cost 1 less Chain Capacity`;
    const stacks = o.stacks > 1 ? ` (${o.stacks} stacks)` : '';
    const good = !KINDS_HARM[k];
    return `${good ? (self ? 'grants itself' : 'grants the target') : (self ? 'applies to itself' : 'applies')} ${t ? t.tier + ' ' : ''}${human(k)}${stacks} for ${cyc(dur)}`;
  }
  const KINDS_HARM = { burn: 1, poison: 1, bleed: 1, shock: 1, vulnerability: 1, exposure: 1, chill: 1, decay: 1, corrosion: 1, hunt: 1, target: 1, stun: 1, freeze: 1, silence: 1, taunt: 1 };
  const TIMES = n => n === 2 ? 'twice' : n === 3 ? 'three times' : n + ' times';
  const TCAT = { enemy: 'Single enemy', enemy_all: 'All enemies', self: 'Self', ally: 'Single ally', team: 'Single ally or self', none: 'No target' };
  const WHO = (to, d) => ({ target: d.target === 'self' ? 'itself' : 'the target', self: 'itself', all_enemies: 'every enemy', all_allies: 'every teammate', lowest_enemy: 'the weakest enemy', other_enemy: 'another enemy', attacker: 'the attacker', victim: 'the victim' }[to || 'target'] || (to || 'the target'));
  const POSS = (to, d) => { const w = WHO(to, d); return w === 'itself' ? 'its own' : w + "'s"; };
  // ONE op → one concise sentence; unknown ops are flagged (unknownOps) and described truthfully, never omitted
  function opBrief(o, P, d, flags) {
    const mag = o.coef_pm != null ? o.coef_pm : o.magnitude ? P.magnitudes_pm[o.magnitude] : null, self = (o.to || 'target') === 'self' || (d.target === 'self' && (o.to || 'target') === 'target');
    switch (o.op) {
      case 'attack': {
        const hs = o.hits.map(h => ({ pm: h.coef_pm != null ? h.coef_pm : h.basic ? P.basic_attack.coef_pm : P.magnitudes_pm[h.magnitude], type: h.basic ? P.basic_attack.damage_type : h.type, pen: h.pen_bp || 0, stat: h.stat === 'defense' ? 'Defense' : 'Attack' }));
        const aoe = d.target === 'enemy_all', who = aoe ? 'every enemy' : 'the target', same = hs.every(h => h.pm === hs[0].pm && h.type === hs[0].type && h.pen === hs[0].pen && h.stat === hs[0].stat);
        const pen = h => h.pen ? `, ignoring ${PCT(h.pen)} of ${aoe ? 'their' : "the target's"} Defense` : '';
        let s = hs.length === 1 ? `Deals ${PM(hs[0].pm)} of ${hs[0].stat} as ${TYPE(hs[0].type)} damage${aoe ? ' to every enemy' : ''}${pen(hs[0])}.`
          : same ? `Strikes ${who} ${TIMES(hs.length)}, dealing ${PM(hs[0].pm)} of ${hs[0].stat} as ${TYPE(hs[0].type)} damage with each hit${pen(hs[0])}.`
          : `Strikes ${who} ${TIMES(hs.length)}: ${hs.map((h, i) => `hit ${i + 1} deals ${PM(h.pm)} of ${h.stat} as ${TYPE(h.type)} damage${pen(h)}`).join('; ')}.`;
        const on = (o.on_hit || []).map(x => opBrief(Object.assign({ to: 'target' }, x), P, Object.assign({}, d, { target: 'enemy' }), flags).replace(/\.$/, '')).map(x => x.charAt(0).toLowerCase() + x.slice(1));
        if (on.length) s += hs.length === 1 && !aoe ? ` If it lands, it ${on.join(' and ')}.` : ` Each landed hit ${on.join(' and ')}.`;
        if (d.basic) s += ` Grants +${P.energy.basic_attack_gain} Energy.`;
        return s;
      }
      case 'status': return cap(statusPhrase(o, P, self)) + '.';
      case 'barrier': return cap(statusPhrase(Object.assign({ kind: 'barrier', duration: P.protection.barrier_duration }, o), P, self)) + '.';
      case 'heal': return o.field ? `Heals ${WHO(o.to, d)} by an amount taken from the triggering event.` : `Heals ${WHO(o.to, d)} for ${PM(mag)} of Attack.`;
      case 'heal_missing': return `Heals ${WHO(o.to, d)} for ${PCT(o.bp)} of ${self ? 'its' : 'their'} missing HP.`;
      case 'shield': return `Gives ${WHO(o.to, d)} a Shield of ${PM(mag)} of Attack for ${cyc(P.protection.shield_lifetime)}.`;
      case 'damage': return o.field ? `Deals damage taken from the triggering event to ${WHO(o.to, d)}.` : `Deals ${PM(mag)} of Attack as ${TYPE(o.type)} damage to ${WHO(o.to, d)}.`;
      case 'recoil': return `The user takes ${PM(mag)} of Attack as ${TYPE(o.type)} recoil damage.`;
      case 'call_basic': return 'Another teammate immediately makes a Basic attack on the same target.';
      case 'detonate': return `Consumes ${POSS(o.to, d)} ${human(o.kind)} and deals ${PCT(o.bp || 10000)} of its remaining base damage at once.`;
      case 'convert': return `Consumes ${POSS(o.to, d)} ${human(o.kind)}, converting ${PCT(o.ratio_bp || P.statuses.convert_ratio_bp)} of its remaining base damage into ${human(o.into)} over ${cyc(P.statuses.convert_ticks * P.statuses.tick_interval)}. Adds to any existing ${human(o.into)}.`;
      case 'copy': { const n = o.count || P.statuses.spread_targets; return `Copies ${POSS(o.from || 'target', d)} ${human(o.kind)} to up to ${n} other ${n === 1 ? 'enemy' : 'enemies'} at ${PCT(o.potency_bp || 10000)} potency, with its remaining duration.`; }
      case 'transfer': return `Moves ${POSS(o.from || 'self', d)} ${human(o.kind)} to ${WHO(o.to || 'target', d)} at ${PCT(o.ratio_bp || P.statuses.transfer_ratio_bp)} potency and remaining duration.`;
      case 'extend': { const u = o.units || P.statuses.extend_duration;
        return o.kind === 'poison' ? `Extends every Poison stack on ${WHO(o.to, d)} by ${cyc(u)}.` : `Extends ${POSS(o.to, d)} ${human(o.kind)} by ${cyc(u)}; converted ${human(o.kind)} repeats its last scheduled tick.`; }
      case 'cleanse': return `Removes ${POSS(o.to, d)} ${o.n > 1 ? o.n + ' oldest harmful effects' : 'oldest harmful effect'} (marks stay).`;
      case 'dispel': return `Removes ${POSS(o.to, d)} ${o.n > 1 ? o.n + ' oldest beneficial effects' : 'oldest beneficial effect'}.`;
      case 'resource': return self ? `Gains ${o.gain} ${human(o.name)}.` : `Gives ${WHO(o.to, d)} ${o.gain} ${human(o.name)}.`;
      case 'spend': return `Spends up to ${o.up_to == null ? P.resources.default_spend : o.up_to} ${human(o.name)}.`;
      case 'energy': return self ? `Gains ${o.gain} Energy.` : `Gives ${WHO(o.to, d)} ${o.gain} Energy.`;
      case 'energy_transfer': return `Gives up to ${o.n} of its Energy to ${WHO(o.to, d)}.`;
      case 'gauge': return o.delta > 0 ? `Advances ${POSS(o.to, d)} turn gauge by ${o.delta}%.` : `Delays ${POSS(o.to, d)} turn gauge by ${-o.delta}%.`;
      case 'extra_turn': return `Grants ${WHO(o.to, d)} an extra Main Action.`;
      default: if (flags) flags.push(o.op); return `Also performs “${o.op}” (no short description yet — see the full reference).`;
    }
  }
  // named effects an action applies or manipulates (footers, once each)
  function namedKinds(ops) {
    const out = [];
    const add = k => { if (k && !out.includes(k)) out.push(k); };
    for (const o of ops) { if (o.op === 'status') add(o.kind); if (o.op === 'barrier') add('barrier'); if (o.op === 'convert') add(o.into); if (['detonate', 'copy', 'transfer', 'extend'].includes(o.op)) add(o.kind); if (o.on_hit) for (const k of namedKinds(o.on_hit)) add(k); }
    return out;
  }
  // concise player-facing action description: { title, header, cost, text, footers, unknownOps }
  function brief(id, prof) {
    const d = actionDef(id); if (!d) return null;
    const P = P_(prof), ops = d.hits ? [{ op: 'attack', hits: d.hits }] : d.ops, flags = [], cost = P.costs[d.cost];
    const text = ops.length ? ops.map(o => opBrief(o, P, d, flags)).join(' ') : 'No combat effect (test fixture: it only spends the action).';
    return { title: actionName(id), header: `${d.slot === 'quick' ? 'Quick Action' : 'Main Action'} · ${TCAT[d.target] || d.target}`, cost: cost ? `${cost} Energy` : 'Free',
      text, footers: namedKinds(ops).map(k => effectBrief(k, P)), unknownOps: flags };
  }
  // live chip window: what it does + how long it still lasts, in cycles (exact numbers: inspection)
  function effectLive(e, now) {
    const left = u => cyc(Math.max(0, u) / 1000);
    if (e.kind === 'stun') return 'Until its next normal turn is skipped.';
    if (e.kind === 'bleed') return `Wound ${e.pool}: until it closes.`;
    const ends = e.expiresAt == null ? 'until used up' : `ends in ${left(e.expiresAt - now)}`;
    if (e.packets && e.packets.length) return `${e.packets.length} tick${e.packets.length === 1 ? '' : 's'} left · ${ends}.`;
    if (e.stacks) return `${e.stacks} stack${e.stacks === 1 ? '' : 's'} · ${ends}.`;
    if (e.charges != null) return `${e.charges} charge${e.charges === 1 ? '' : 's'} · ${ends}.`;
    return cap(ends) + '.';
  }
  // exact inspection lines from battle.inspect() entries (no draws): base packets per owner, ticks, cohorts, pools, ranges
  function inspectLines(x, P, now, name) {
    const r = P.variance.damage_bp, rh = P.variance.heal_bp, raw = m => fmtNum(m / 1000), heal = x.kind === 'regen', vr = heal ? rh : r;
    const rng = m => vr ? `${raw(m * (10000 - vr) / 10000)}–${raw(m * (10000 + vr) / 10000)}` : raw(m);
    const sum = v => [].concat(v).reduce((a, b) => a + b, 0), nm = id => (name ? name(id) : id);
    const out = [];
    if (x.ticks) {
      if (!x.ticks.length) return ['No ticks left.'];
      const nx = x.ticks[0];
      out.push(`Remaining BASE ${heal ? 'healing' : 'damage'}: ${raw(x.budget || x.ticks.reduce((a, t) => a + sum(t.raw), 0))} raw over ${x.ticks.length} tick${x.ticks.length === 1 ? '' : 's'} (next in ${cyc((nx.at - now) / 1000)}, ends in ${cyc((x.ticks[x.ticks.length - 1].at - now) / 1000)}).`);
      out.push('Ticks: ' + x.ticks.map(t => raw(sum(t.raw)) + (t.parts.length > 1 ? ' (' + t.parts.map(g => nm(g.owner) + ' ' + raw(sum(g.raw))).join(' + ') + ')' : '')).join(', ') + ' raw.');
      out.push(`Next tick, per owner packet${x.kind === 'shock' ? ' and pulse' : ''}: ` + nx.parts.map(g => `${nm(g.owner)} ${x.kind === 'shock' ? g.raw.map(p => rng(p)).join(' / ') : rng(g.raw)} raw`).join('; ') + ` (rolled ×${fmtNum((10000 - vr) / 100)}–${fmtNum((10000 + vr) / 100)}%, before ${heal ? 'healing modifiers' : 'Defense, resistances, Vulnerability and Shield'}).`);
      if (x.ordinary && x.finite) out.push(`Ordinary ${raw(x.ordinary.potency)} raw per tick (${nm(x.ordinary.owner)}, ${x.ordinary.ticks} ticks) + ${raw(x.finite)} raw of converted / carried damage.`);
      if (x.byOwner && x.byOwner.length > 1) out.push('Base credit by owner: ' + x.byOwner.map(g => `${nm(g.owner)} ${raw(g.raw)}`).join(', ') + ' raw.');
    } else if (x.kind === 'poison') {
      out.push(`${x.stacks} stack${x.stacks === 1 ? '' : 's'}; remaining BASE damage ${raw(x.budget)} raw (next tick in ${cyc((x.nextTickAt - now) / 1000)}).`);
      for (const c of x.cohorts) out.push(`${c.stacks} stack${c.stacks === 1 ? '' : 's'}${c.carried ? ' (carried)' : ''}: ${c.ticks} tick${c.ticks === 1 ? '' : 's'} left, ends in ${cyc((c.expiresAt - now) / 1000)}.`);
      out.push('Per tick, one packet per owner: ' + x.byOwner.map(g => `${nm(g.owner)} ${g.stacks} stack${g.stacks === 1 ? '' : 's'} = ${raw(g.perTick)} raw → ${rng(g.perTick)}`).join('; ') + ' (before mitigation).');
    } else if (x.kind === 'bleed') {
      // the engine's phase-aware sequence (Option C: H activations per pool level); older projections had none
      const full = x.sequence || (() => { const q = []; let p = x.pool; while (p > 0) { q.push(p); p = Math.floor(p / 2); } return q; })(), seq = full.slice(0, 12);
      out.push(`Wound pool ${x.pool} (${x.shares.map(s => nm(s.owner) + ' ' + s.units).join(', ')}); remaining BASE damage ${raw(x.budget)} raw as ${seq.join(', ')}${full.length > seq.length ? ', …' : ''} (each packet per owner rolls ×${fmtNum((10000 - vr) / 100)}–${fmtNum((10000 + vr) / 100)}%, before mitigation).`);
      if (x.halveEvery > 1) out.push(x.atPool === 1 ? `Next activation (in ${cyc((x.nextTickAt - now) / 1000)}): ${x.pool}, then the wound halves.` : `Next activation (in ${cyc((x.nextTickAt - now) / 1000)}): ${x.pool}; it deals ${x.pool} ${x.atPool === 2 ? 'twice' : x.atPool + ' times'} before the wound halves.`);
    } else {
      out.push(x.expiresAt == null ? 'Until used up.' : `Ends in ${cyc((x.expiresAt - now) / 1000)} (t=${fmtNum(x.expiresAt / 1000)}).`);
      if (x.charges != null) out.push(`${x.charges} charge${x.charges === 1 ? '' : 's'}.`);
    }
    return out;
  }
  // Combat Help / technical reference (D-071): organized, searchable sections; numbers from the profile
  function help(prof) {
    const P = P_(prof), ST = P.statuses, r = P.variance.damage_bp, rh = P.variance.heal_bp;
    const S = [
      { id: 'cycles', title: 'Combat cycles and turns', lines: [
        `One Combat Cycle = ${CYCLE_UNITS} units of simulated combat time: the time an unmodified Speed 100 combatant needs to fill its turn gauge from zero. Speed 50 needs two cycles, Speed 200 half a cycle.`,
        'A cycle is not a round and not a number of turns: faster and slower combatants act at different rates, and Haste, Chill, Freeze or gauge shifts change turn timing. It is not real seconds either.',
        `Periodic effects tick ${everyTick(P)} counted from when they were applied, so different effects can tick at different moments within a cycle. A status lasting "3 cycles" gets ${Math.round(3 * CYCLE_UNITS / P.statuses.tick_interval)} ticks when freshly applied (${P.statuses.tick_interval * 2 === CYCLE_UNITS ? 'one every half-cycle, i.e. twice per cycle' : 'one ' + everyTick(P)}); it ends right after its last tick.`,
        'The turn strip above the actions shows the forecast if nothing changes; faint marks (C1, C2 …) separate global cycles at multiples of 100 units. A turn exactly on a boundary closes that cycle (t=100 is still cycle 1); a range like C4–5 means a cycle passed without a turn in the strip.',
        `Time in the Technical View and the log is shown in exact units (t=…).`] },
      { id: 'actions', title: 'Actions, slots and targeting', lines: [
        'A normal turn: exactly one Main Action and at most one Quick Action, in either order, then End turn. Extra actions granted inside a chain are Main Actions only.',
        'Tap a monster to select it as the target (cyan). Abilities that can use it light up yellow. Tap one to prepare it (green, "Tap again to use"), tap it again to use it. Area and no-target abilities need no selection but still two taps. Self abilities need the acting monster itself to be selected.',
        'Double-tap a monster to inspect it. Hold any ability, effect or stat to read what it does; releasing never uses anything.',
        `Energy: starts at ${P.energy.start}, max ${P.energy.max}, +${P.energy.recovery} for everyone every ${cyc(P.time.recovery_interval)}, +${P.energy.basic_attack_gain} after a chosen Basic attack. Cooldowns are counted in cycles of simulated time; the faint bar on an ability shows the part still to recharge.`,
        'Silence: only Basic attack. Taunt: single-target offensive actions must target the taunter (Quick Actions included).'] },
      { id: 'damage', title: 'Hits, damage and healing', lines: [
        `Direct hits roll to hit (base ${PCT(P.hit.accuracy_bp)} accuracy minus the target's evasion, at least ${PCT(P.hit.min_hit_bp)}) and to crit (${PCT(P.hit.crit_chance_bp)} base, ×${fmtNum(P.hit.crit_mult_bp / 10000)} damage).`,
        `Defense reduces damage: damage × ${P.damage.defense_constant} / (${P.damage.defense_constant} + Defense). Resistances, Vulnerability, Guard and Shield apply afterwards; every positive packet deals at least ${P.damage.min_positive_damage}.`,
        `Variance: each landed hit on each target, each damage-over-time packet (per owner; each Shock pulse) and each authored heal or Regeneration tick rolls once between ×${fmtNum((10000 - r) / 100)}% and ×${fmtNum((10000 + r) / 100)}% (healing ±${fmtNum(rh / 100)}%). Exact, never rolled: healing a percentage of missing HP, reflection, lifesteal, detonation, conversion and stored budgets.`,
        'Damage over time ignores accuracy and crits. Several owners in one tick each deal their own packet.'] },
      { id: 'effects', title: 'Effects: stacking, potency and expiry', lines: [
        'Burn and Regeneration: the stronger application replaces a weaker one; reapplying never shortens it. Shock: the stronger pulse packet wins. Poison: stacks add up (max ' + ST.poison.max_stacks + '), each stack group keeps its own end. ' + ((ST.bleed.halve_every || 1) > 1 ? `Bleed: a wound pool dealt in full ${everyTick(P)} that halves ${halveWords(P)} (after every ${ST.bleed.halve_every} hits at the same size); adding to a Bleed never restarts that rhythm.` : 'Bleed: a wound pool that halves every tick.'),
        'Potency tiers (Low / Medium / High / Extreme) describe the authored base strength of a periodic effect; they are provisional presentation bands, not balance.',
        'An effect that can no longer do anything is removed at once; a periodic effect deals its last tick and then disappears.'] },
      { id: 'manip', title: 'Conversion, copy, transfer, extension, detonation', lines: [
        `Conversion consumes the source and turns ${PCT(ST.convert_ratio_bp)} of its remaining BASE damage into a new effect over ${cyc(ST.convert_ticks * ST.tick_interval)} (${ST.convert_ticks} ticks); it adds to an existing one. The realised damage can differ (variance).`,
        `Transfer moves an effect at ${PCT(ST.transfer_ratio_bp)} potency and remaining duration; copy keeps the original. Carried converted damage adds at the recipient.`,
        `Extension adds time: +1 cycle adds ${Math.floor(CYCLE_UNITS / ST.tick_interval)} tick${Math.floor(CYCLE_UNITS / ST.tick_interval) === 1 ? '' : 's'} (half a cycle adds ${Math.floor(CYCLE_UNITS / 2 / ST.tick_interval)}); on converted damage the added ticks repeat the last scheduled tick. Bleed has no duration and cannot be extended. Detonation releases a share of the remaining base damage at once, exactly (for Bleed: every pending activation at every wound size).`] },
      { id: 'chain', title: 'Chain Capacity and reactions', lines: [
        `Each team has its own reaction budget per root (base ${P.chain.base}, ceiling ${P.chain.ceiling}). Reactions spend it; when it runs out the chain ends. Second Wind can release a reserve once.`] },
    ];
    const ref = Object.keys(PVE().actions.REGISTRY).map(id => { const x = describeAction(id, prof); return { id: 'ref:' + id, title: x.title, lines: [x.header, ...x.lines, ...x.restrictions] }; });
    return { sections: S, reference: ref };
  }
  const fmt = x => Number.isInteger(x) ? String(x) : x.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  // conditional modifiers that have no single universal effective value
  function conditional(actor) {
    const out = (actor.effects || []).filter(e => ['vulnerability', 'guard', 'resist', 'exposure', 'decay', 'corrosion', 'reflect', 'evasion'].includes(e.kind)).map(e => human(e.kind) + (e.type ? ' (' + e.type + ')' : '') + ': ' + effectInfo(e.kind));
    return out.length ? 'Conditional: ' + out.join(' ') : 'No conditional defensive modifiers.';
  }

  return { CYCLE_UNITS, cyc, POTENCY_BANDS, potencyTier, effectBrief, opBrief, brief, effectLive, inspectLines, help, PRESETS, presetById, profile, human, effectInfo, effectText, opText, describeAction, passiveInfo, tip, conditional, fmt, TIME_NOTE, PASSIVE_INFO, actionName, explain, cdUnits, createSession, takeNew, autoDecision, decide, runAuto, namer, logLine, plan, PACE, chainTracker, exportText, verifyReplay, replaySession, DETERMINISM_CASES, runCase, determinism };
});
