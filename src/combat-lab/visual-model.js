/* SnapMon COMBAT LABORATORY — Battle View model (Phase 4E-1V, developer-only, DRAFT presentation).
   Pure, DOM-free and Node-testable. The Battle View is a second PRESENTATION of the same lab session: it reads the
   engine's immutable recorded events and view snapshots and never decides anything (hits, statuses, targets, ticks,
   RNG, capacity or outcomes). Nothing here consumes an engine random stream.

   Sections (the extension points for later art/VFX upgrades — see docs/pve/LAB.md "Battle View"):
   1. ACTOR VISUALS — generic battle-actor descriptors. A logical combat actor (engine id, e.g. "B3") is mapped to an
      independent visual descriptor; the descriptor is presentation-only and carries no stats. It does NOT assume a
      catalogue id, rarity, owner, pixel art or square size: { source, render: 'pixel-sprite' | 'image' | 'placeholder',
      aspect (w/h), anchor {x,y} (0..1, feet point), scale (visual only; a large boss is not a stronger boss), facing,
      pixelated (per asset), label, sub }. The current provider dresses SYNTHETIC test actors in real SnapMon catalogue
      appearances (test assets only — not PvE content, not a final enemy direction); a placeholder provider shows the
      seam for future non-catalogue / non-pixel assets (painted, cut-out, any aspect ratio).
   2. VFX VOCABULARY — one central table: damage-type styles, status visuals (application burst, persistent overlay,
      tick pulse, icon, zone), generic fallbacks. Visuals are chosen by semantic event/effect kind, never per ability.
   3. CUES — one recorded event batch (a playback beat) → a list of transient visual cues with relative timing.
   4. OVERLAY STATE — persistent status visuals reduced from the events of the playback position and reconciled with
      the engine view at every segment end; a visual never outlives the effect and never extends it.
   5. TIMING — cue durations inside the existing beat budget (D-054 pacing); no per-animation extra delays. */
(function (root, factory) {
  'use strict';
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.CombatLabVisualModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------- local presentation hash (never an engine stream) ---------------- */
  function hash(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }

  /* ================= 1. ACTOR VISUALS ================= */
  // A small stable pool of REAL catalogue appearances (object id + rarity) used as costumes for synthetic test actors.
  // Chosen for distinct silhouettes; their curated names are read at render time from the game's own curated data.
  const POOL = {
    hero: [['owl', 'epic'], ['cactus', 'rare'], ['teapot', 'rare'], ['guitar', 'epic'], ['umbrella', 'uncommon'], ['robot_toy', 'rare'], ['dog', 'uncommon'], ['lamp', 'rare']],
    foe: [['toaster', 'rare'], ['scissors', 'uncommon'], ['frog', 'rare'], ['candle', 'uncommon'], ['clock', 'epic'], ['mushroom', 'rare'], ['backpack', 'uncommon'], ['kettle', 'rare']],
    boss: [['cake', 'legendary'], ['toaster', 'legendary']],
    minion: [['sock', 'common'], ['banana', 'common'], ['mushroom', 'common'], ['candle', 'common'], ['key', 'common']],
  };
  // role is presentation only: derived from the scenario shape, never from stats
  function roleOf(spec, side, count) { if (spec && spec.preset === 'boss') return 'boss'; if (spec && spec.preset === 'swarm') return 'minion'; return side === 'A' ? 'hero' : 'foe'; }
  const SCALE = { hero: 1, foe: 1, boss: 1.6, minion: 0.62 };
  /* assign(presetId, seed, scenario) → { [actorId]: costume }. Deterministic in (preset, seed, slot); uses a LOCAL hash,
     never engine RNG; it cannot change actor identity, stats or the fingerprint (the engine never sees it). */
  function assign(presetId, seed, scenario) {
    const out = {};
    for (const side of ['A', 'B']) {
      const list = (scenario && scenario.teams && scenario.teams[side]) || [];
      const used = new Set();
      list.forEach((spec, i) => {
        const role = roleOf(spec, side, list.length), pool = POOL[role];
        let k = (hash(presetId + '|' + side + '|' + (seed >>> 0)) + i) % pool.length;
        if (role !== 'minion') for (let n = 0; n < pool.length && used.has(k); n++) k = (k + 1) % pool.length;
        used.add(k);
        const [obj, rarity] = pool[k];
        out[side + (i + 1)] = { source: 'snapmon-catalogue', obj, rarity, role, scale: SCALE[role], facing: side === 'A' ? 'up' : 'down', label: spec.name || side + (i + 1) };
      });
    }
    return out;
  }
  // a generic placeholder descriptor for a NON-catalogue actor (any aspect ratio, non-pixel vector art). Demonstrates the
  // seam for future illustrated / cut-out enemies; it is NOT final enemy art and defines no enemy.
  function placeholder(opts) {
    const o = Object.assign({ aspect: 1.5, color: '#8a7cff', label: 'Placeholder', anchor: { x: 0.5, y: 0.95 }, scale: 1 }, opts || {});
    const w = Math.round(100 * o.aspect), h = 100;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><ellipse cx="${w / 2}" cy="${h * 0.95}" rx="${w * 0.38}" ry="${h * 0.05}" fill="rgba(0,0,0,.35)"/>`
      + `<path d="M${w * 0.12} ${h * 0.9} Q${w * 0.1} ${h * 0.3} ${w / 2} ${h * 0.12} Q${w * 0.9} ${h * 0.3} ${w * 0.88} ${h * 0.9} Z" fill="${o.color}" stroke="#1b1630" stroke-width="3"/>`
      + `<circle cx="${w * 0.4}" cy="${h * 0.42}" r="${h * 0.06}" fill="#fff"/><circle cx="${w * 0.6}" cy="${h * 0.42}" r="${h * 0.06}" fill="#fff"/></svg>`;
    return { source: 'placeholder', render: 'image', src: 'data:image/svg+xml;utf8,' + encodeURIComponent(svg), aspect: o.aspect, anchor: o.anchor, scale: o.scale, facing: 'down', pixelated: false, label: o.label, sub: 'placeholder (not final art)' };
  }
  // geometry of a descriptor inside a cell: the drawn box (px) and its anchor / centre points — works for any aspect
  function boxFor(desc, cellW, cellH) {
    const aspect = desc.aspect || 1, s = desc.scale || 1;
    let h = Math.min(cellH, cellW / aspect) * Math.min(1, s), w = h * aspect;
    return { w, h, ax: (desc.anchor ? desc.anchor.x : 0.5) * w, ay: (desc.anchor ? desc.anchor.y : 1) * h };
  }

  /* ================= 2. VFX VOCABULARY ================= */
  const TYPE = { // damage-type styles (only types the engine reports)
    physical: { color: '#f4ead2', style: 'melee' }, fire: { color: '#ff8a3d', style: 'bolt' }, frost: { color: '#9fdcff', style: 'bolt' },
    electric: { color: '#ffe55c', style: 'bolt' }, toxic: { color: '#8dff6a', style: 'bolt' }, sonic: { color: '#9fe7ff', style: 'wave' },
    radiant: { color: '#fff3a0', style: 'beam' }, arcane: { color: '#c48bff', style: 'bolt' },
  };
  // status visuals: icon + short text (accessible backup), application burst, persistent overlay (zone/class), tick pulse
  // zone: body (over the sprite, translucent) · feet (aura) · head (badge above) · ring (outline around)
  const S = (icon, short, color, zone, ov, burst, harmful) => ({ icon, short, color, zone, overlay: ov, burst, harmful });
  const STATUS = {
    burn: S('🔥', 'Burn', '#ff7a2f', 'feet', 'flames', 'flame', true), poison: S('☠', 'Poison', '#7dff5a', 'body', 'fumes', 'splash', true),
    shock: S('⚡', 'Shock', '#ffe55c', 'body', 'arcs', 'spark', true), bleed: S('🩸', 'Bleed', '#ff4d5e', 'head', 'drop', 'pulse', true),
    regen: S('✚', 'Regen', '#6dffa8', 'feet', 'glow', 'leaf', false), freeze: S('❄', 'Freeze', '#bfeaff', 'body', 'ice', 'frost', true),
    chill: S('❅', 'Chill', '#8fc8ff', 'feet', 'haze', 'motes', true), stun: S('✦', 'Stun', '#ffe08a', 'head', 'stars', 'stars', true),
    silence: S('🔇', 'Silence', '#c9b8ff', 'head', 'seal', 'seal', true), taunt: S('◎', 'Taunt', '#ff6b7d', 'ring', 'target', 'pulse', true),
    gauge_lock: S('⚓', 'Lock', '#9fd0ff', 'head', 'anchor', 'pulse', false), barrier: S('⬡', 'Barrier', '#7cf5ff', 'ring', 'hex', 'shield', false),
    guard: S('⛨', 'Guard', '#a8d4ff', 'head', 'badge', 'shield', false), interception: S('⇄', 'Bodyguard', '#a8d4ff', 'head', 'badge', 'shield', false),
    reflect: S('⟲', 'Reflect', '#d6b8ff', 'ring', 'mirror', 'shield', false), haste: S('»', 'Haste', '#ffd36b', 'feet', 'aura', 'rise', false),
    strength: S('⬆', 'Strength', '#ffb36b', 'feet', 'aura', 'rise', false), fortification: S('⛊', 'Fortify', '#a8c8ff', 'feet', 'aura', 'rise', false),
    precision: S('⌖', 'Precision', '#e6e6ff', 'feet', 'aura', 'rise', false), focus: S('✧', 'Focus', '#ffe8a8', 'feet', 'aura', 'rise', false),
    evasion: S('≈', 'Evasion', '#c8f2ff', 'feet', 'aura', 'rise', false), resist: S('◈', 'Resist', '#b8ffd8', 'feet', 'aura', 'rise', false),
    empowerment: S('✧', 'Empower', '#ffcf5a', 'head', 'badge', 'rise', false), predictive: S('⌁', 'Predict', '#9ff7ff', 'head', 'badge', 'rise', false),
    vulnerability: S('⬇', 'Vulnerable', '#ff9fb0', 'feet', 'wisp', 'sink', true), exposure: S('◌', 'Exposed', '#ffb08a', 'feet', 'wisp', 'sink', true),
    decay: S('✕', 'Decay', '#b89f7a', 'feet', 'wisp', 'sink', true), corrosion: S('⌬', 'Corrode', '#c6ff4a', 'feet', 'wisp', 'sink', true),
    hunt: S('⌖', 'Hunted', '#ff5d73', 'head', 'mark', 'pulse', true), target: S('⊕', 'Target', '#ff5d73', 'head', 'mark', 'pulse', true),
  };
  const GENERIC = { harmful: S('▼', 'Debuff', '#ff9fb0', 'feet', 'wisp', 'sink', true), good: S('▲', 'Buff', '#bff7e3', 'feet', 'aura', 'rise', false) };
  function statusVisual(kind, harmful) { return STATUS[kind] || (harmful ? GENERIC.harmful : GENERIC.good); }
  // persistent layers drawn on a sprite at once (the rest stay readable as icons); priority = list order below
  const OVERLAY_PRIORITY = ['freeze', 'burn', 'poison', 'shock', 'chill', 'bleed', 'regen', 'stun', 'silence', 'taunt', 'barrier', 'reflect', 'gauge_lock', 'guard', 'interception', 'hunt', 'target', 'haste', 'strength', 'vulnerability', 'decay', 'corrosion', 'exposure', 'fortification', 'precision', 'focus', 'evasion', 'resist', 'empowerment', 'predictive'];
  const MAX_OVERLAYS = 5;
  const NUM = { dmg: '#ff8f9f', crit: '#ffb347', heal: '#7cf5a0', overheal: '#b8ffcf', absorb: '#8fd0ff', miss: '#c9c2e4', block: '#7cf5ff', energy: '#c9f07a' };

  /* ================= 4. OVERLAY STATE (persistent status visuals) ================= */
  // state: { [actorId]: { [iid]: { kind, stacks } } }. Reduced from the recorded events at the playback position;
  // fromView() rebuilds it from an engine snapshot (segment end, Skip, view switch, replay) — the authority.
  function fromView(view) { const st = {}; for (const a of view.actors) { st[a.id] = {}; if (a.alive) for (const e of a.effects) st[a.id][e.iid] = { kind: e.kind, stacks: e.stacks || null }; } return st; }
  function reduce(st, e) {
    const at = id => (st[id] = st[id] || {});
    switch (e.type) {
      case 'status_apply': case 'status_stack': case 'status_refresh': if (e.target && e.iid) at(e.target)[e.iid] = { kind: e.status, stacks: e.stacks != null ? e.stacks : (at(e.target)[e.iid] || {}).stacks || null }; break;
      case 'status_stack_expire': if (e.target && at(e.target)[e.iid]) at(e.target)[e.iid].stacks = e.stacks; break;
      case 'status_remove': case 'status_expire': if (e.target) delete at(e.target)[e.iid]; break;
      case 'effects_cleared': st[e.actor] = {}; break;
      case 'defeat': st[e.actor] = {}; break;
    }
    return st;
  }
  // overlays to draw for one actor: one per distinct kind (never one per Poison stack), bounded, by priority
  function overlaysOf(entries) {
    const kinds = [...new Set(Object.values(entries || {}).map(x => x.kind))];
    kinds.sort((a, b) => (OVERLAY_PRIORITY.indexOf(a) + 1 || 99) - (OVERLAY_PRIORITY.indexOf(b) + 1 || 99));
    return kinds.slice(0, MAX_OVERLAYS);
  }

  /* ================= 3. CUES (transient, per beat) ================= */
  // info: { actionOf(id) → { target, hits:[{type}], melee } } (from the action registry); returns ordered cues with `at`
  // (0..1 of the beat's animation window). Pure: the cue list depends only on the events.
  // V01 (owner, 2026-12-09): wall-clock life of short over-sprite feedback — entrance, readable to 1,000 ms, fade to 0 by 2,000 ms
  const FEEDBACK_LIFE = { enter: 180, hold: 1000, fade: 1000 };
  const MAX_NUMBERS = 24; // per beat: a whole 15-target sweep shows every number (V01: routine hits are not dropped); the log keeps everything
  function cuesFor(events, info) {
    const out = []; let n = 0, impactAt = 0.3, attack = null; const seen = new Set(); // attacks whose motion this beat already shows
    const num = (target, text, cls, at) => { if (n++ < MAX_NUMBERS) out.push({ type: 'number', target, text, cls, at }); };
    for (const e of events) {
      switch (e.type) {
        case 'turn_start': out.push({ type: 'spotlight', actor: e.actor, at: 0 }); break;
        case 'action_used': { const a = info && info.actionOf ? info.actionOf(e.action) : null; attack = { actor: e.actor, targets: e.targets || [], style: a ? a.style : 'cast', color: a ? a.color : '#fff', aoe: a && a.aoe };
          if (!a || !a.attack) out.push({ type: 'cast', actor: e.actor, targets: e.targets || [], color: a ? a.color : '#c9b8ff', at: 0 }); break; }
        case 'attack_initiated': { // a called attack has no action_used: its target comes from its own hit / avoided event
          const own = events.filter(x => x.attack === e.attack && (x.type === 'hit' || x.type === 'avoided')).map(x => x.target);
          const st = attack && attack.actor === e.actor && !e.called ? attack : { actor: e.actor, targets: own, style: 'melee', color: TYPE.physical.color };
          if (!st.targets.length) st.targets = own;
          out.push({ type: st.style === 'melee' ? 'lunge' : 'projectile', actor: e.actor, targets: st.targets, color: st.color, aoe: !!st.aoe, called: !!e.called, at: 0 }); impactAt = st.style === 'melee' ? 0.28 : 0.38;
          if (info && info.attacks) info.attacks.set(e.attack, { style: st.style, color: st.color, aoe: !!st.aoe }); // V02: later hits of this attack reuse its style
          seen.add(e.attack); break; }
        case 'hit': // V02: a later hit of a multi-hit attack is its own impact beat — replay the attack's motion for it
          if (e.attack && !seen.has(e.attack) && info && info.attacks && info.attacks.has(e.attack)) { const st = info.attacks.get(e.attack); seen.add(e.attack);
            out.push({ type: st.style === 'melee' ? 'lunge' : 'projectile', actor: e.actor, targets: [e.target], color: st.color, aoe: false, at: 0 }); impactAt = st.style === 'melee' ? 0.28 : 0.38; }
          break;
        case 'avoided': if (e.attack && !seen.has(e.attack) && info && info.attacks && info.attacks.has(e.attack)) { const st = info.attacks.get(e.attack); seen.add(e.attack);
            out.push({ type: st.style === 'melee' ? 'lunge' : 'projectile', actor: e.actor, targets: [e.target], color: st.color, aoe: false, at: 0 }); impactAt = st.style === 'melee' ? 0.28 : 0.38; }
          num(e.target, 'MISS', 'miss', impactAt); out.push({ type: 'dodge', actor: e.target, at: impactAt }); break;
        case 'critical_hit': out.push({ type: 'critflash', actor: e.target, at: impactAt }); break;
        case 'intercept': out.push({ type: 'cast', actor: e.actor, targets: [e.target], color: STATUS.interception.color, at: 0.1 }); break;
        case 'barrier_block': num(e.target, 'BLOCKED', 'block', impactAt); out.push({ type: 'burst', actor: e.target, kind: 'shield', color: STATUS.barrier.color, at: impactAt }); break;
        case 'damage': {
          const st = e.status && STATUS[e.status], color = st ? st.color : (TYPE[e.damage_type] || TYPE.physical).color;
          if (!e.direct) out.push({ type: 'burst', actor: e.target, kind: st ? st.burst : e.source === 'detonation' ? 'blast' : 'hit', color, strong: e.status === 'shock' || e.source === 'detonation', at: e.direct ? impactAt : 0.15 });
          out.push({ type: 'shake', actor: e.target, strong: !!e.crit, at: e.direct ? impactAt : 0.15 });
          num(e.target, '−' + e.actual + (e.crit ? '!' : ''), e.crit ? 'crit' : 'dmg', e.direct ? impactAt : 0.15);
          if (e.absorbed) num(e.target, '🛡' + e.absorbed, 'absorb', (e.direct ? impactAt : 0.15) + 0.05);
          break; }
        case 'shield_absorb': if (!events.some(x => x.type === 'damage' && x.target === e.target && x.seq > e.seq && x.absorbed)) { num(e.target, '🛡−' + e.absorbed, 'absorb', impactAt); out.push({ type: 'burst', actor: e.target, kind: 'shield', color: NUM.absorb, at: impactAt }); } break;
        case 'shield_break': out.push({ type: 'burst', actor: e.target, kind: 'shatter', color: NUM.absorb, at: impactAt + 0.05 }); break;
        case 'shield_gain': num(e.target, '+' + e.actual + ' 🛡', 'absorb', 0.25); out.push({ type: 'burst', actor: e.target, kind: 'shield', color: NUM.absorb, at: 0.2 }); break;
        case 'heal': num(e.target, '+' + e.actual, 'heal', 0.25); out.push({ type: 'burst', actor: e.target, kind: 'leaf', color: NUM.heal, at: 0.2 }); break;
        case 'overheal': num(e.target, '+' + e.excess + ' over', 'overheal', 0.4); break;
        case 'status_apply': case 'status_stack': case 'status_refresh': { const v = statusVisual(e.status, true); out.push({ type: 'burst', actor: e.target, kind: v.burst, color: v.color, label: v.icon, at: 0.35 }); break; }
        case 'status_tick': { const v = statusVisual(e.status, true); out.push({ type: 'pulse', actor: e.target, kind: e.status, color: v.color, at: 0 }); break; }
        case 'status_remove': if (['cleanse', 'dispel'].includes(e.reason)) num(e.target, (statusVisual(e.status).icon) + ' removed', 'miss', 0.3); break;
        case 'detonate': out.push({ type: 'burst', actor: e.target, kind: 'blast', color: (STATUS[e.status] || {}).color || '#ffb347', strong: true, at: 0.1 }); break;
        case 'defeat': out.push({ type: 'defeat', actor: e.actor, at: 0.45 }); break;
        case 'reaction': case 'called_attack': out.push({ type: 'react', actor: e.type === 'called_attack' ? e.ally : e.actor, at: 0 }); break;
        case 'energy_gain': if (e.why === 'effect') num(e.actor, '+' + e.amount + '⚡', 'energy', 0.3); break;
        case 'gauge_shift': out.push({ type: 'burst', actor: e.target, kind: e.after > e.before ? 'rise' : 'sink', color: '#ffd36b', at: 0.3 }); break;
        case 'gauge_paused': out.push({ type: 'burst', actor: e.actor, kind: 'frost', color: STATUS.freeze.color, at: 0.3 }); break;
      }
    }
    return out;
  }
  // visual style of an action definition (registry or future authored ability): from its ops/damage types only
  function actionStyle(def) {
    if (!def) return null; const ops = def.hits ? [{ op: 'attack', hits: def.hits }] : (def.ops || []), at = ops.find(o => o.op === 'attack');
    if (!at) { const st = ops.find(o => o.op === 'status' || o.op === 'heal' || o.op === 'shield'); const v = st && st.op === 'status' ? statusVisual(st.kind) : null;
      return { attack: false, style: 'cast', color: v ? v.color : st && st.op === 'heal' ? NUM.heal : st && st.op === 'shield' ? NUM.absorb : '#c9b8ff', aoe: def.target === 'enemy_all' }; }
    const type = at.hits[0].basic ? 'physical' : at.hits[0].type, T = TYPE[type] || TYPE.physical;
    return { attack: true, style: T.style, color: T.color, aoe: def.target === 'enemy_all', type };
  }
  // which actors a cue list touches (bounded rendering checks in tests)
  const touched = cues => [...new Set(cues.flatMap(c => [c.actor, c.target, ...(c.targets || [])].filter(Boolean)))];

  /* ================= 5. TIMING ================= */
  // the animation window of a beat: inside the beat's own delay (no extra waiting); short beats get short cues
  function windowMs(beatDelay, speed) { const d = (beatDelay || 0) / (speed || 1); return Math.max(0, Math.min(d * 0.85, 720 / (speed || 1))); }

  return { hash, actionStyle, POOL, SCALE, assign, placeholder, boxFor, TYPE, STATUS, GENERIC, statusVisual, OVERLAY_PRIORITY, MAX_OVERLAYS, NUM, fromView, reduce, overlaysOf, cuesFor, touched, MAX_NUMBERS, FEEDBACK_LIFE, windowMs };
});
