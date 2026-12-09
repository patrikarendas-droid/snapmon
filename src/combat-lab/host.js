/* SnapMon COMBAT LABORATORY (Phase 4E-1, EXPERIMENTAL, developer-only) — phone UI.
   Loaded lazily by src/ui.js (Settings → Developer & testing) only when DEV_TOOLS is true AND the developer tools are
   unlocked; refuses to open otherwise. Not packaged in a release build (tools/android/build-web.js leaves src/pve/ and
   src/combat-lab/ out without --dev-tools; check-web.js fails if they are there).

   Isolation: one full-screen layer (#clab) with scoped CSS and its own listeners (all removed on exit); the battle lives
   in memory only (no localStorage, no native store, no save field). It runs the shared engine (src/pve) through
   model.js. Presentation is read-only: every decision is resolved completely by the engine first, then the new events
   are played back; speed, skipping and the display state cannot change outcomes, time, RNG or fingerprints (D-045).
   Hunting, recognition, camera, real battles and saves are not touched. */
(function () {
  'use strict';
  const M = () => window.CombatLabModel;
  const VM = () => window.CombatLabVisualModel, BV = () => window.CombatLabBattleView; // Battle View (4E-1V)
  let lastMode = 'battle'; // presentation choice, memory only (Technical View | Battle View); never saved
  let host = null; // the game's small API from ui.js: { devOn, busy, toast, onExit }
  let L = null;    // live lab state; null when closed

  const CSS = `
  .clab{position:fixed;inset:0;z-index:40;background:#0f0d18;color:#f1ecff;font:14px/1.35 var(--font-body,system-ui);display:flex;flex-direction:column;overscroll-behavior:none}
  .clab *{box-sizing:border-box}
  .clab button{font:inherit;color:inherit}
  .clab-top{flex:0 0 auto;display:flex;gap:6px;align-items:center;padding:calc(var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) + 6px) max(8px, var(--safe-area-inset-right, env(safe-area-inset-right, 0px))) 6px max(8px, var(--safe-area-inset-left, env(safe-area-inset-left, 0px)));background:#191428;border-bottom:1px solid #2e2648}
  .clab-btn{min-width:44px;min-height:44px;border-radius:11px;border:1px solid #3a3160;background:#221b38;padding:0 10px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px}
  .clab-btn:active{transform:scale(.97)}
  .clab-btn.cbl-on{border-color:#7cf5d3;color:#7cf5d3}
  .clab-btn.cbl-pri{background:#3b2a7a;border-color:#7d63ff}
  .clab-btn[disabled]{opacity:.45}
  .clab-title{flex:1;min-width:0;line-height:1.15}
  .clab-title b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .clab-title span:not(.clab-badge){display:block;font-size:11.5px;color:#b9b0dd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .clab-badge{display:inline-block;font:700 10px var(--font-body,system-ui);letter-spacing:.08em;color:#1b1206;background:#ffcf5a;border-radius:5px;padding:1px 6px;vertical-align:middle}
  .clab-main{flex:1 1 auto;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:8px max(8px, var(--safe-area-inset-right, env(safe-area-inset-right, 0px))) 8px max(8px, var(--safe-area-inset-left, env(safe-area-inset-left, 0px)))}
  .clab-h{font-size:12px;color:#b9b0dd;margin:8px 2px 4px;display:flex;justify-content:space-between;gap:6px}
  .clab-team{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
  .clab-team.cbl-dense{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))}
  .clab-c{position:relative;border:1px solid #2e2648;border-radius:10px;background:#18142a;padding:6px 7px;min-height:44px;cursor:pointer;text-align:left;width:100%}
  .clab-c.cbl-A{border-left:3px solid #57b6ff} .clab-c.cbl-B{border-left:3px solid #ff6b7d}
  .clab-c.cbl-dead{opacity:.38}
  .clab-c.cbl-act{box-shadow:0 0 0 2px #ffcf5a}
  .clab-c.cbl-tgt{box-shadow:0 0 0 2px #7cf5d3;background:#183029}
  .clab-c.cbl-sel{box-shadow:0 0 0 3px #7cf5d3;background:#1f4a3d}
  .clab-c.cbl-flash{animation:clabFlash .35s ease}
  @keyframes clabFlash{0%{background:#5a2333}100%{background:#18142a}}
  .clab-c .cbl-nm{font-weight:600;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
  .clab-c .cbl-id{font-size:10.5px;color:#9d94c4}
  .clab-bar{position:relative;height:8px;border-radius:4px;background:#2b2442;margin-top:4px;overflow:hidden}
  .clab-bar i{position:absolute;left:0;top:0;bottom:0;background:#56d17b}
  .clab-bar i.cbl-lo{background:#ffb347} .clab-bar i.cbl-crit{background:#ff5d73}
  .clab-bar s{position:absolute;right:0;top:0;bottom:0;background:rgba(124,200,255,.85)}
  .clab-num{font-size:11px;color:#dcd6f5;display:flex;justify-content:space-between;gap:4px;margin-top:2px;flex-wrap:wrap}
  .clab-chips{display:flex;flex-wrap:wrap;gap:3px;margin-top:3px}
  .clab-chip{font-size:10px;border-radius:5px;padding:1px 4px;background:#2b2442;color:#e5defc;white-space:nowrap}
  .clab-chip.cbl-bad{background:#4a1f2c;color:#ffc4cf} .clab-chip.cbl-good{background:#1d3e33;color:#bff7e3} .clab-chip.cbl-res{background:#3e3415;color:#ffe9a6}
  .clab-tl{display:flex;gap:6px;overflow-x:auto;padding:2px 0 4px;-webkit-overflow-scrolling:touch;align-items:stretch}
  .clab-tl span{flex:0 0 auto;font-size:11px;border-radius:7px;padding:3px 6px;background:#221b38;border:1px solid #3a3160;white-space:nowrap}
  .clab-tl span.cbl-A{border-color:#57b6ff} .clab-tl span.cbl-B{border-color:#ff6b7d}
  .clab-chain{border:1px solid #3a3160;border-radius:10px;padding:6px 8px;background:#161127;font-size:12px}
  .clab-chain.cbl-live{border-color:#ffcf5a;background:#2a2112}
  .clab-cap{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .clab-cap b{font-variant-numeric:tabular-nums}
  .clab-log{border:1px solid #2e2648;border-radius:10px;background:#120f1f;font:12px/1.35 ui-monospace,monospace;padding:4px 6px;max-height:40vh;overflow-y:auto;-webkit-overflow-scrolling:touch}
  .clab-log.cbl-full{max-height:none}
  .clab-log div{padding:1px 0;border-bottom:1px solid #1b1630;word-break:break-word}
  .clab-log .cbl-turn{color:#ffe28a} .clab-log .cbl-attack{color:#e8e3ff} .clab-log .cbl-hit{color:#e8e3ff} .clab-log .cbl-crit{color:#ffb347;font-weight:700}
  .clab-log .cbl-miss{color:#9aa2b8} .clab-log .cbl-damage{color:#ff8f9f} .clab-log .cbl-heal{color:#7cf5a0} .clab-log .cbl-overheal{color:#5fc48a}
  .clab-log .cbl-shield,.clab-log .cbl-barrier{color:#8fd0ff} .clab-log .cbl-status{color:#d7b8ff} .clab-log .cbl-reaction{color:#ffcf5a} .clab-log .cbl-skip{color:#8b84a8}
  .clab-log .cbl-energy{color:#c9f07a} .clab-log .cbl-defeat{color:#ff5d73;font-weight:700} .clab-log .cbl-end{color:#7cf5d3;font-weight:700} .clab-log .cbl-chain{color:#ffcf5a;font-weight:700}
  .clab-log .cbl-t{color:#6f6896}
  .clab-log .cbl-turnhdr{color:#ffe28a;font-weight:700;border-top:2px solid #6a5a2a;margin-top:6px;padding-top:4px}
  .clab-log .cbl-turnend{color:#a99d74;border-bottom:2px solid #3a3160;padding-bottom:4px;margin-bottom:2px}
  .clab-log .cbl-extra{color:#ffcf5a;font-style:italic}
  .clab-log .cbl-reaction,.clab-log .cbl-skip{padding-left:12px}
  .clab-turnbar{font-size:12.5px;border-radius:9px;padding:6px 8px;margin-bottom:6px;background:#221b38;border:1px solid #3a3160}
  .clab-turnbar.cbl-wait{background:#173a2e;border-color:#7cf5d3;color:#c8ffe9;font-weight:600}
  .clab-turnbar.cbl-enemy{background:#3a1d26;border-color:#ff6b7d}
  .clab-tlg{flex:0 0 auto;display:flex;flex-direction:column;gap:3px;border:1px dashed #3a3160;border-radius:9px;padding:3px 4px}
  .clab-tlg.cbl-nowg{border:1px solid #ffcf5a}
  .clab-tlg > small{font-size:10px;color:#b9b0dd;white-space:nowrap}
  .clab-tlg > div{display:flex;gap:3px}
  .clab-tlg span{padding:2px 5px}
  .clab-tl .cbl-now{box-shadow:0 0 0 2px #ffcf5a;font-weight:700}
  .clab-tl .cbl-again::after{content:' ↻';color:#ffcf5a}
  .clab-c.cbl-playing{box-shadow:0 0 0 3px #ffcf5a;background:#2a2112}
  .clab-tip{position:fixed;z-index:60;pointer-events:none;background:#0b0a14;color:#f1ecff;border:1px solid #7d63ff;border-radius:10px;padding:8px 10px;font-size:12.5px;line-height:1.35;box-shadow:0 6px 24px rgba(0,0,0,.6);overflow:hidden}
  .clab-tip b{display:block;font-size:13.5px;margin-bottom:3px}
  .clab-tip p{margin:3px 0 0;color:#d9d2f7}
  .clab [data-tip]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
  .clab-dock{flex:0 0 auto;border-top:1px solid #2e2648;background:#191428;padding:6px max(8px, var(--safe-area-inset-right, env(safe-area-inset-right, 0px))) calc(var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)) + 6px) max(8px, var(--safe-area-inset-left, env(safe-area-inset-left, 0px)));max-height:48vh;overflow-y:auto}
  .clab-acts{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px;margin-top:6px}
  .clab-act{min-height:48px;border-radius:10px;border:1px solid #3a3160;background:#221b38;padding:5px 8px;text-align:left;cursor:pointer}
  .clab-act b{display:block;font-size:12.5px} .clab-act span{display:block;font-size:10.5px;color:#b9b0dd}
  .clab-act.cbl-sel{border-color:#7cf5d3;background:#1f3d36}
  .clab-act[data-off]{opacity:.42}
  .clab-why{font-size:12px;color:#d9d2f7;margin-top:5px}
  .clab-slot{margin-top:6px}
  .clab-sloth{display:flex;justify-content:space-between;gap:6px;align-items:baseline;font-size:12.5px}
  .clab-sloth span{font-size:11.5px;border-radius:6px;padding:1px 6px}
  .cbl-slot-ok{background:#1d3e33;color:#bff7e3} .cbl-slot-used{background:#2b2442;color:#b9b0dd} .cbl-slot-off{background:#3a2430;color:#ffc4cf}
  .clab-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .clab-beat{font-size:12.5px;min-height:18px;color:#ffe9a6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .clab-sheet{position:absolute;inset:0;background:rgba(5,4,10,.7);display:flex;align-items:flex-end;z-index:2}
  .clab-sheet > div{width:100%;max-height:85vh;overflow-y:auto;background:#1b1530;border-radius:16px 16px 0 0;border-top:1px solid #4a3f78;padding:12px max(12px, var(--safe-area-inset-right, env(safe-area-inset-right, 0px))) calc(var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)) + 12px) max(12px, var(--safe-area-inset-left, env(safe-area-inset-left, 0px)));user-select:text}
  .clab-sheet h3{margin:0 0 6px;font-size:16px}
  .clab-sheet table{width:100%;border-collapse:collapse;font-size:12px}
  .clab-sheet td,.clab-sheet th{border-bottom:1px solid #2e2648;padding:3px 4px;text-align:left;vertical-align:top}
  .clab-sheet textarea{width:100%;min-height:120px;background:#0f0c19;color:#e5defc;border:1px solid #3a3160;border-radius:8px;font:11px ui-monospace,monospace}
  .clab-opt{display:block;width:100%;text-align:left;margin-top:8px;background:#1d1733;border:1px solid #3a3160;border-radius:12px;padding:10px 12px;cursor:pointer;min-height:44px}
  .clab-opt b{display:block;font-size:15px} .clab-opt span{display:block;font-size:12px;color:#b9b0dd;margin-top:2px} .clab-opt i{display:block;font-style:normal;font-size:11px;color:#ffcf5a;margin-top:3px}
  .clab-p{color:#c9c2e4;font-size:13px;margin:6px 0}
  .clab-input{min-height:44px;border-radius:10px;border:1px solid #3a3160;background:#0f0c19;color:#f1ecff;padding:0 10px;width:130px;font:inherit}
  .clab-ok{color:#7cf5a0;font-weight:700} .clab-bad{color:#ff5d73;font-weight:700}
  .clab-seg{display:inline-flex;border:1px solid #3a3160;border-radius:11px;overflow:hidden}
  .clab-seg button{min-height:44px;padding:0 12px;border:0;background:#221b38;cursor:pointer}
  .clab-seg button.cbl-on{background:#3b2a7a;color:#7cf5d3;font-weight:700}
  .clab-bvmode .clab-log{max-height:24vh}
  `;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = sel => L && L.root.querySelector(sel);
  const tu = t => { const u = t / 1000; return Number.isInteger(u) ? String(u) : u.toFixed(1); };

  /* ---------------- open / close / Back ---------------- */
  function refuse(why) { if (host && host.toast) host.toast(why, 'bad'); return false; }
  function open(api) {
    // the real gate: a release build (DEV_TOOLS false) or locked developer tools can never open the lab
    if (typeof DEV_TOOLS === 'undefined' || DEV_TOOLS !== true) return false;
    if (!api || typeof api.devOn !== 'function' || api.devOn() !== true) return false;
    if (!M() || !window.PVE || !window.PVE.battle) return refuse('Combat Laboratory engine missing from this build.');
    host = api;
    if (L) return true;
    if (api.busy && api.busy()) return refuse('Finish the current hunt or battle first.');
    const style = document.createElement('style'); style.id = 'clab-style'; style.textContent = CSS; document.head.appendChild(style);
    const root = document.createElement('div'); root.id = 'clab'; root.className = 'clab'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Combat Laboratory (experimental)');
    document.body.appendChild(root);
    L = { root, style, listeners: [], screen: 'chooser', s: null, timer: null, playing: null, speed: 1, sel: null, sheet: null, log: [], seed: 1 + Math.floor(Math.random() * 99999), logFull: false, measures: [], mode: lastMode, bv: null, fx: null };
    on(root, 'click', onClick);
    on(document, 'visibilitychange', () => { if (document.hidden && L && L.bv) L.bv.cancel(); }); // transient visuals only; state is re-rendered
    Tip.bind(root);
    showChooser();
    return true;
  }
  function on(el, ev, fn, opt) { el.addEventListener(ev, fn, opt); L.listeners.push([el, ev, fn, opt]); }
  function stopPlayback() { if (L && L.timer) { clearTimeout(L.timer); L.timer = null; } }
  function dropBV() { if (L && L.bv) { L.bv.destroy(); L.bv = null; } }
  function close() {
    if (!L) return;
    stopPlayback(); Tip.hide(); dropBV();
    for (const [el, ev, fn, opt] of L.listeners) el.removeEventListener(ev, fn, opt);
    L.root.remove(); L.style.remove();
    L = null;
    const h = host; if (h && h.onExit) h.onExit();
  }
  // hardware Back: sheet → (target choice) → battle → chooser → leave the lab. Never 'exit'.
  function back() {
    if (!L) return 'handled';
    Tip.hide();
    if (L.sheet) { closeSheet(); return 'handled'; }
    if (L.screen === 'battle' && L.sel && L.sel.action) { L.sel = null; renderDock(); renderTeams(); return 'handled'; }
    if (L.screen !== 'chooser') { stopPlayback(); dropBV(); L.playing = null; showChooser(); return 'handled'; }
    close(); return 'handled';
  }

  /* ---------------- chooser ---------------- */
  function showChooser(msg) {
    stopPlayback(); dropBV(); L.screen = 'chooser'; L.s = null; L.sel = null; L.playing = null;
    const P = M().PRESETS;
    L.root.innerHTML = `<header class="clab-top"><button class="clab-btn" data-c="close" aria-label="Close">‹</button>
        <div class="clab-title"><b>Combat Laboratory <span class="clab-badge">EXPERIMENTAL</span></b><span>engine ${esc(window.PVE.battle.ENGINE_VERSION)} · profile ${esc(M().profile().record.id)}@${esc(M().profile().record.version)}</span></div></header>
      <div class="clab-main" id="clabMain">
        <p class="clab-p">The real PvE engine with <b>synthetic test presets</b>: abstract combatants and lab abilities, not monster builds. You command team A (blue); team B (red) is played by the engine's AI. Nothing here is saved or affects your game.</p>
        ${msg ? `<p class="clab-p clab-bad" id="clabMsg">${esc(msg)}</p>` : ''}
        <div class="clab-row"><span class="clab-p">View</span><span class="clab-seg" role="group" aria-label="Presentation"><button data-c="mode" data-k="battle" class="${L.mode === 'battle' ? 'cbl-on' : ''}" aria-pressed="${L.mode === 'battle'}">Battle View</button><button data-c="mode" data-k="technical" class="${L.mode === 'technical' ? 'cbl-on' : ''}" aria-pressed="${L.mode === 'technical'}">Technical View</button></span></div>
        <p class="clab-p"><small>Both views run the same engine, decisions, replay and diagnostics. Battle View is a draft visual prototype: synthetic test combatants wearing real SnapMon appearances (not PvE builds, not final art).</small></p>
        <div class="clab-row"><label for="clabSeed" class="clab-p">Seed</label><input class="clab-input" id="clabSeed" inputmode="numeric" value="${L.seed}"><button class="clab-btn" data-c="rseed">New seed</button></div>
        ${P.map(p => `<button class="clab-opt" data-c="preset" data-k="${p.id}"><b>${esc(p.title)}</b><span>${esc(p.goal)}</span><i>TEST PRESET · ${p.scenario.teams.A.length} vs ${p.scenario.teams.B.length}</i></button>`).join('')}
        <div class="clab-h">Tools</div>
        <div class="clab-row"><button class="clab-btn" data-c="determinism">Determinism check</button><button class="clab-btn" data-c="importReplay">Replay from clipboard text</button></div>
        <p class="clab-p">The determinism check re-runs ${M().DETERMINISM_CASES.length} fixed battles and compares them with the results Node computed for this build.</p>
      </div>`;
  }
  function readSeed() { const v = parseInt(($('#clabSeed') || {}).value, 10); if (Number.isSafeInteger(v) && v >= 0) L.seed = v; return L.seed; }

  /* ---------------- battle ---------------- */
  function start(presetId, seed, script) {
    stopPlayback();
    let s;
    try { s = script ? M().replaySession(script) : M().createSession({ preset: presetId, seed }); } catch (e) { showChooser('Could not start: ' + e.message); return; }
    L.s = s; L.seed = s.seed; L.screen = 'battle'; L.sel = null; L.tl = s.battle.timeline(12); L.log = []; L.chain = M().chainTracker(); L.inspect = null; L.replayOf = script || null;
    L.view = s.battle.view(); L.disp = dispFrom(L.view); L.nm = M().namer(L.view); L.fx = VM() ? VM().fromView(L.view) : null;
    L.costumes = VM() ? VM().assign(s.preset.id, s.seed, s.preset.scenario) : null; // presentation only; the engine never sees it
    layout();
    if (script) L.s.auto.A = true;
    L.curActor = null; L.curExtra = false;
    advanceLoop();
  }
  // the battle screen for the current presentation mode. Safe to call again at any idle boundary (view switch): it only
  // rebuilds DOM from the lab state; it never touches the session, the engine or the recorded events.
  function layout() {
    const s = L.s; dropBV();
    const battle = L.mode === 'battle' && !!(VM() && BV());
    L.root.innerHTML = `<header class="clab-top"><button class="clab-btn" data-c="back" aria-label="Back to presets">‹</button>
        <div class="clab-title"><b>${esc(s.preset.title)} <span class="clab-badge">TEST PRESET</span></b><span id="clabSub"></span></div>
        <button class="clab-btn" data-c="menu" aria-label="Menu">☰</button></header>
      <div class="clab-main${battle ? ' clab-bvmode' : ''}" id="clabMain">
        ${battle ? `<div id="clabField"></div>
        <div class="clab-h"><span>Chain Capacity</span></div><div class="clab-chain" id="clabChain"></div>
        <div class="clab-h"><span>Next turns</span><span id="clabT"></span></div><div class="clab-tl" id="clabTL"></div>`
        : `<div class="clab-h"><span>Team B (AI)</span><span id="clabBInfo"></span></div><div class="clab-team" id="clabB"></div>
        <div class="clab-h"><span>Next turns</span><span id="clabT"></span></div><div class="clab-tl" id="clabTL"></div>
        <div class="clab-h"><span>Chain Capacity</span></div><div class="clab-chain" id="clabChain"></div>
        <div class="clab-h"><span>Team A (you)</span><span id="clabAInfo"></span></div><div class="clab-team" id="clabA"></div>`}
        <div class="clab-h"><span>Combat log</span><button class="clab-btn" data-c="logFull" style="min-height:32px">Full log</button></div><div class="clab-log" id="clabLog"></div>
      </div>
      <div class="clab-dock" id="clabDock"></div>`;
    if (battle) L.bv = BV().mount($('#clabField'), { view: L.view, costumes: L.costumes });
  }
  const grouped = () => !!L.bv; // Battle View groups one attack's events into one beat (model.plan opts.group)
  // after every decision: let the AI / script decide as long as it is not the player's turn, then play back
  // D-054: the engine resolves every pending automatic decision first (presentation never changes it), but the result is
  // cut into SEGMENTS — one per resolved decision — each with the engine view and forecast taken right after it, so the
  // cards, effects and timeline shown always belong to the playback position, never to later enemy actions.
  function advanceLoop() {
    const s = L.s, segs = [], t0 = performance.now();
    const snap = () => { const ev = M().takeNew(s); if (ev.length) segs.push({ events: ev, view: s.battle.view(), tl: s.battle.timeline(12) }); };
    snap(); // the player's own decision (if any)
    let guard = 0;
    while (s.st.status === 'decision' && guard++ < 5000) {
      const d = M().autoDecision(s); if (!d) break;
      const r = M().decide(s, d); if (!r.ok) { L.log.push({ cls: 'defeat', text: 'decision error: ' + r.error, t: s.battle.view().t }); break; }
      snap();
    }
    L.measures.push({ engineMs: performance.now() - t0, events: segs.reduce((n, x) => n + x.events.length, 0) }); if (L.measures.length > 200) L.measures.shift();
    L.afterView = s.battle.view();
    L.segs = segs; L.segAt = 0; L.beats = []; L.beatAt = 0;
    L.playing = segs.length ? { total: segs.reduce((n, x) => n + M().plan(x.events, L.nm, { group: grouped() }).length, 0), done: 0 } : null;
    if (!L.playing) { L.view = L.afterView; L.disp = dispFrom(L.view); L.tl = s.battle.timeline(12); if (VM()) L.fx = VM().fromView(L.view); if (s.st.status === 'decision') L.curActor = s.st.request.actor; renderAll(); return; }
    nextSegment(); renderAll(); playNext();
  }
  function nextSegment() { const g = L.segs[L.segAt++]; L.seg = g; L.beats = M().plan(g.events, L.nm, { group: grouped() }); L.beatAt = 0; }
  function finishSegment() { if (L.attackStyles) L.attackStyles.clear(); L.view = L.seg.view; L.disp = dispFrom(L.view); L.tl = L.seg.tl; if (VM()) L.fx = VM().fromView(L.view); } // authoritative state at that point
  function playNext() {
    if (!L || !L.playing) return;
    while (L.beatAt >= L.beats.length) { finishSegment(); if (L.segAt >= L.segs.length) return endPlayback(); nextSegment(); renderTeams(); renderTimeline(); renderSub(); }
    const b = L.beats[L.beatAt++]; L.playing.done++; applyBeat(b);
    const delay = b.delay / L.speed;
    if (delay <= 0) return playNext();
    L.timer = setTimeout(playNext, delay);
  }
  function applyBeat(b) {
    const flash = new Set();
    for (const e of b.events) {
      L.chain.feed(e); applyDisp(e); if (L.fx) VM().reduce(L.fx, e);
      if (e.type === 'turn_start') { L.curActor = e.actor; L.curExtra = false; } else if (e.type === 'turn_end') L.curActor = null;
      else if (e.type === 'extra_turn_start') { L.curActor = e.actor; L.curExtra = true; } else if (e.type === 'extra_turn_end') L.curExtra = false;
      const line = M().logLine(e, L.nm);
      if (line) { L.log.push(Object.assign({ t: e.t }, line)); if (e.target) flash.add(e.target); }
      if (e.type === 'root_close' && L.chain.ended && L.chain.ended.length > 0) L.log.push({ t: e.t, cls: 'chain', text: `CHAIN ENDED after ${L.chain.ended.length} reaction${L.chain.ended.length > 1 ? 's' : ''}: ${L.chain.ended.why} · spent A ${e.spentA} / B ${e.spentB}` });
    }
    if (b.compressed) L.log.push({ t: b.events[b.events.length - 1].t, cls: 'chain', text: `… ${b.compressed} more reactions (compressed; chain length ${L.chain.length})` });
    if (L.log.length > 4000) L.log.splice(0, L.log.length - 4000);
    L.beat = b.compressed ? `chain ×${L.chain.length} (fast-forward)` : (b.lines[0] ? b.lines[0].text : '') + (b.lines.length > 1 ? ` (+${b.lines.length - 1})` : '');
    renderTeams(flash); renderChain(); renderLog(); renderDock();
    if (L.bv && !L.skipping) L.bv.play(VM().cuesFor(b.events, { actionOf: id => VM().actionStyle(window.PVE.actions.REGISTRY[id]), attacks: L.attackStyles || (L.attackStyles = new Map()) }), b.compressed ? 0 : VM().windowMs(b.delay, L.speed));
  }
  // Skip: everything already resolved is shown at once — up to the next decision (for the player: their own completed
  // action state, since the engine stops there until End Turn)
  function skipPlayback() {
    stopPlayback(); if (L.bv) L.bv.cancel(); L.skipping = true;
    while (L.playing) { while (L.beatAt < L.beats.length) { L.playing.done++; applyBeat(L.beats[L.beatAt++]); } finishSegment(); if (L.segAt >= L.segs.length) break; nextSegment(); }
    L.skipping = false;
    endPlayback();
  }
  function endPlayback() {
    stopPlayback(); L.playing = null; L.beat = '';
    L.view = L.afterView; L.disp = dispFrom(L.view); L.tl = L.s.battle.timeline(12); if (VM()) L.fx = VM().fromView(L.view); // authoritative engine state
    if (L.s.st.status === 'decision') { L.curActor = L.s.st.request.actor; L.curExtra = !!L.s.st.request.extra; }
    renderAll();
    if (L.s.st.status === 'decision' && M().autoDecision(L.s)) advanceLoop(); // auto-play switched on during playback
  }
  // display state during playback, from event payloads only (hp, shield totals, energy, defeat)
  function dispFrom(v) { const d = {}; for (const a of v.actors) d[a.id] = { hp: a.hp, maxHp: a.maxHp, shield: a.shield, energy: a.energy, alive: a.alive }; return d; }
  function applyDisp(e) {
    const D = L.disp, t = e.target && D[e.target], a = e.actor && D[e.actor];
    if (e.type === 'damage' && t) t.hp = e.hp; else if (e.type === 'heal' && t) t.hp = e.hp;
    else if (e.type === 'shield_gain' && t) t.shield = e.total; else if (e.type === 'shield_absorb' && t) t.shield = e.remaining;
    else if (e.type === 'shield_expire' && t) t.shield = Math.max(0, t.shield - e.points);
    else if ((e.type === 'energy_gain' || e.type === 'energy_spend' || e.type === 'turn_start') && a && e.energy != null) a.energy = e.energy;
    else if (e.type === 'defeat' && a) { a.alive = false; a.hp = 0; a.shield = 0; }
  }

  /* ---------------- rendering ---------------- */
  function renderAll() { renderSub(); renderTeams(); renderTimeline(); renderChain(); renderLog(); renderDock(); }
  function renderSub() {
    const v = L.playing ? L.view : L.afterView || L.view, s = L.s;
    const el = $('#clabSub'); if (el) el.textContent = `seed ${s.seed} · t=${v.units}${L.replayOf ? ' · REPLAY' : ''}${s.auto.A && !L.replayOf ? ' · auto-play' : ''}`;
  }
  const effLabel = e => M().human(e.kind) + (e.stacks ? '×' + e.stacks : '') + (e.pool ? ' ' + e.pool : '') + (e.charges != null && e.kind === 'barrier' ? '×' + e.charges : '');
  function card(a, v) {
    const d = L.disp[a.id] || a, sel = L.sel, isTgt = sel && sel.targetsFlat && sel.targetsFlat.has(a.id), isSel = sel && sel.targets && sel.targets.includes(a.id);
    const pct = Math.max(0, Math.round(100 * d.hp / a.maxHp)), sh = Math.min(100, Math.round(100 * d.shield / a.maxHp));
    const actor = v.pendingActor === a.id, playingNow = L.playing && L.curActor === a.id;
    const remaining = e => e.expiresAt == null ? '∞' : tu(Math.max(0, e.expiresAt - v.t));
    const chips = a.effects.map(e => `<span class="clab-chip ${harmful(e.kind) ? 'cbl-bad' : 'cbl-good'}" data-tip="effect:${a.id}:${e.iid}">${esc(effLabel(e))} ${remaining(e)}</span>`).join('')
      + Object.entries(a.resources || {}).filter(([, n]) => n > 0).map(([k, n]) => `<span class="clab-chip cbl-res" data-tip="res:${a.id}:${k}">${esc(M().human(k))} ${n}</span>`).join('')
      + (a.stunPending ? '<span class="clab-chip cbl-bad">STUN</span>' : '');
    return `<button class="clab-c cbl-${a.side}${d.alive ? '' : ' cbl-dead'}${actor ? ' cbl-act' : ''}${playingNow ? ' cbl-playing' : ''}${isTgt ? ' cbl-tgt' : ''}${isSel ? ' cbl-sel' : ''}" data-c="card" data-id="${a.id}" id="clab-${a.id}">
      <span class="cbl-nm">${esc(a.name)}</span><span class="cbl-id">${a.id} · Spd ${a.speed}${a.rate_bp !== 10000 ? ' (' + a.rate_bp / 100 + '%)' : ''} · gauge ${Math.min(100, Math.floor(a.gauge / 1e9))}%</span>
      <div class="clab-bar"><i class="${pct < 25 ? 'cbl-crit' : pct < 50 ? 'cbl-lo' : ''}" style="width:${pct}%"></i>${sh ? `<s style="width:${sh}%"></s>` : ''}</div>
      <div class="clab-num"><span>HP ${d.hp}/${a.maxHp}${d.shield ? ` · <span data-tip="shield:${a.id}">🛡${d.shield}</span>` : ''}</span><span data-tip="energy:${a.id}">⚡${d.energy}</span></div>
      ${chips ? `<div class="clab-chips">${chips}</div>` : ''}</button>`;
  }
  const HARM = { burn: 1, poison: 1, bleed: 1, shock: 1, vulnerability: 1, exposure: 1, chill: 1, decay: 1, corrosion: 1, hunt: 1, target: 1, stun: 1, freeze: 1, silence: 1, taunt: 1 };
  const harmful = k => !!HARM[k];
  function renderTeams(flash) {
    const v = Object.assign({}, L.playing ? L.view : L.afterView || L.view);
    v.pendingActor = !L.playing && L.s.st.status === 'decision' ? L.s.st.request.actor : null;
    if (L.bv) { L.bv.render({ view: v, disp: L.disp, fx: L.fx || {}, cur: L.playing ? L.curActor : null, pending: v.pendingActor, targets: L.sel && L.sel.targetsFlat, selected: L.sel && L.sel.targets }); return; }
    for (const side of ['A', 'B']) {
      const list = v.actors.filter(a => a.side === side), el = $('#clab' + side); if (!el) continue;
      el.classList.toggle('cbl-dense', list.length > 6);
      el.innerHTML = list.map(a => card(a, v)).join('');
      const alive = list.filter(a => (L.disp[a.id] || a).alive).length; const info = $('#clab' + side + 'Info'); if (info) info.textContent = `${alive}/${list.length} standing`;
    }
    if (flash) for (const id of flash) { const c = $('#clab-' + id); if (c) c.classList.add('cbl-flash'); }
  }
  function renderTimeline() {
    const el = $('#clabTL'); if (!el) return;
    // D-054/D-056: the forecast belongs to the playback position (segment snapshot); grouped by timestamp; same-time
    // groups show the seeded priority already drawn or previewed; ↻ marks a combatant acting again right after itself
    const tl = L.tl || [], v = L.view, nm = id => (v.actors.find(a => a.id === id) || {}).name || id, now = v.t;
    const pend = !L.playing && L.s.st.status === 'decision' ? L.s.st.request : null;
    const groups = []; for (const x of tl) { const g = groups[groups.length - 1]; if (g && g.t === x.t) g.items.push(x); else groups.push({ t: x.t, units: x.units, items: [x], contested: x.contested, first: x.first }); }
    let prev = pend ? pend.actor : null;
    const head = pend && !pend.extra ? `<div class="clab-tlg cbl-nowg"><small>now t=${tu(now)}</small><div><span class="cbl-${pend.actor[0]} cbl-now">${esc(nm(pend.actor))}</span></div></div>` : '';
    el.innerHTML = head + (groups.length ? groups.map(g => `<div class="clab-tlg${g.t === now ? ' cbl-nowg' : ''}"><small>t=${g.units}${g.contested && g.first ? ' · tie: ' + g.first + ' first' : ''}</small><div>${g.items.map(x => { const again = x.actor === prev; prev = x.actor;
      return `<span class="cbl-${x.actor[0]}${again ? ' cbl-again' : ''}">${esc(nm(x.actor))}</span>`; }).join('')}</div></div>`).join('') : '<span>—</span>');
    const t = $('#clabT'); if (t) t.textContent = `now t=${tu(now)} · forecast if nothing changes`;
  }
  function renderChain() {
    const el = $('#clabChain'); if (!el) return;
    const c = L.chain, live = L.playing && c.length > 0 && !c.ended;
    el.classList.toggle('cbl-live', !!live);
    const bud = c.budget;
    el.innerHTML = bud ? `<div class="clab-cap"><span>Team A <b>${c.left.A}</b>/${bud.A}${bud.reserveA ? ' +' + bud.reserveA + ' reserve' : ''}</span><span>Team B <b>${c.left.B}</b>/${bud.B}${bud.reserveB ? ' +' + bud.reserveB + ' reserve' : ''}</span><span>chain length <b>${c.length}</b></span><span>ceiling ${bud.ceiling}</span></div>
      ${c.last ? `<div class="clab-why">Last chain: ${c.last.length} reactions — ended because ${esc(c.last.why)}.</div>` : '<div class="clab-why">No reaction chain yet.</div>'}` : '<div class="clab-why">Budgets appear when the first root opens.</div>';
  }
  function renderLog() {
    const el = $('#clabLog'); if (!el) return;
    const rows = L.logFull ? L.log : L.log.slice(-60);
    el.classList.toggle('cbl-full', L.logFull);
    el.innerHTML = rows.map(r => `<div class="cbl-${r.cls}"><span class="cbl-t">${tu(r.t)}</span> ${esc(r.text)}</div>`).join('');
    el.scrollTop = el.scrollHeight;
  }
  function renderDock() {
    const el = $('#clabDock'); if (!el) return;
    const s = L.s;
    if (L.playing) {
      const cur = L.curActor && (L.view.actors.find(a => a.id === L.curActor) || {}), mine = cur && cur.side === 'A';
      const waitMine = s.st.status === 'decision' && s.st.request.actor[0] === 'A' && !s.auto.A && s.st.request.slot === 'turn';
      el.innerHTML = `<div class="clab-turnbar${cur && !mine ? ' cbl-enemy' : ''}" id="clabTurnbar">${cur ? (L.curExtra ? 'EXTRA action: ' : mine ? 'Your combatant acts: ' : 'Enemy turn: ') + esc(cur.name) : 'Resolving…'}</div>
        <div class="clab-beat" id="clabBeat">${esc(L.beat || 'Playing…')}</div>
        <div class="clab-row" style="margin-top:6px"><span class="clab-p" style="margin:0">Playback ${L.playing.done}/${L.playing.total}</span>
        ${M().PACE.speeds.map(x => `<button class="clab-btn${L.speed === x ? ' cbl-on' : ''}" data-c="speed" data-k="${x}">${x}×</button>`).join('')}
        <button class="clab-btn cbl-pri" data-c="skip">Skip ▸▸</button>${waitMine ? '<button class="clab-btn" data-c="endTurn" disabled id="clabEnd">End turn</button>' : ''}</div>`;
      return;
    }
    if (s.st.status === 'ended') {
      const o = s.st.outcome;
      el.innerHTML = `<div class="clab-beat">${o.type === 'win' ? (o.winner === 'A' ? 'Victory — team A wins' : 'Defeat — team B wins') : o.type.toUpperCase() + (o.reason ? ' (' + esc(o.reason) + ')' : '')} at t=${tu(o.t)}</div>
        <div class="clab-row" style="margin-top:6px"><button class="clab-btn cbl-pri" data-c="restart">Restart (same seed)</button><button class="clab-btn" data-c="newseed">New seed</button><button class="clab-btn" data-c="replay">Replay</button><button class="clab-btn" data-c="export">Copy diagnostics</button></div>`;
      return;
    }
    if (s.st.status !== 'decision') { el.innerHTML = '<div class="clab-beat">…</div>'; return; }
    const req = s.st.request, v = L.afterView || L.view, me = v.actors.find(a => a.id === req.actor);
    const sel = L.sel && L.sel.actor === req.actor && L.sel.slot === req.slot ? L.sel : null;
    const P = M().profile().profile;
    const WHY = { energy: 'not enough Energy', cooldown: 'on cooldown', silenced: 'silenced', no_target: 'no target', slot_used: 'used this turn' };
    const btn = o => {
      const cd = o.cooldownUntil != null && o.cooldownUntil > v.t && o.reason !== 'slot_used' ? ` · cooldown ${tu(o.cooldownUntil - v.t)}` : '';
      const why = !o.legal ? ' · ' + (WHY[o.reason] || o.reason) : '';
      return `<button class="clab-act${sel && sel.action === o.action ? ' cbl-sel' : ''}" data-c="act" data-k="${esc(o.action)}" data-tip="action:${req.actor}:${esc(o.action)}" ${o.legal ? '' : 'aria-disabled="true" data-off="1"'}><b>${esc(M().actionName(o.action))}</b><span>${o.cost ? o.cost + ' Energy' : 'free'}${cd}${why}</span></button>`;
    };
    // slot state (D-046): Available · Used this turn · Unavailable (reason)
    const slotState = k => {
      const list = req.options.filter(o => (o.slot || 'main') === k);
      if (req.used && req.used[k]) return { cls: 'used', text: 'Used this turn' };
      if (!list.length) return { cls: 'off', text: k === 'quick' && req.extra ? 'Not in an extra turn' : 'None equipped' };
      if (list.some(o => o.legal)) return { cls: 'ok', text: 'Available' };
      const rs = [...new Set(list.map(o => WHY[o.reason] || o.reason))];
      return { cls: 'off', text: 'Unavailable · ' + rs.join(', ') };
    };
    const section = (k, title) => {
      const list = req.options.filter(o => (o.slot || 'main') === k), stt = slotState(k);
      return `<div class="clab-slot" data-slot="${k}"><div class="clab-sloth"><b>${title}</b><span class="cbl-slot-${stt.cls}" id="clabSlot-${k}">${esc(stt.text)}</span></div>
        ${list.length ? `<div class="clab-acts">${list.map(btn).join('')}</div>` : ''}</div>`;
    };
    // turn bar (D-054): whose turn, and — once the Main Action is done — that the turn waits for End Turn
    const bar = req.extra ? `<div class="clab-turnbar" id="clabTurnbar">EXTRA action for ${esc(me.name)} — granted inside the current chain (Main Action only; not a normal turn)</div>`
      : req.complete ? `<div class="clab-turnbar cbl-wait" id="clabTurnbar">${esc(me.name)}: turn complete — review the battlefield, then press End turn</div>`
      : req.canEnd ? `<div class="clab-turnbar cbl-wait" id="clabTurnbar">${esc(me.name)}: Main Action done — use the Quick Action or press End turn</div>`
      : `<div class="clab-turnbar" id="clabTurnbar">${esc(me.name)}'s turn — choose the Main Action (and optionally one Quick Action, in any order)</div>`;
    let body = `${bar}<div class="clab-row"><b>${esc(me.name)}</b><span class="clab-p" style="margin:0">⚡${me.energy}/${P.energy.max}</span>
      <span style="flex:1"></span><button class="clab-btn" data-c="auto1">AI move</button>${req.extra ? '' : `<button class="clab-btn${req.canEnd ? ' cbl-pri' : ''}" data-c="endTurn" id="clabEnd" ${req.canEnd ? '' : 'disabled'}>End turn</button>`}</div>`;
    body += `
${section('main', 'Main Actions')}${req.extra ? '' : section('quick', 'Quick Actions')}`;
    if (sel) {
      const opt = req.options.find(o => o.action === sel.action);
      const single = opt.targets.every(t => t.length === 1);
      body += `<div class="clab-why">${esc(M().explain(sel.action))}</div>`;
      if (single && opt.targets.length > 1) body += `<div class="clab-why">${sel.targets ? 'Target: ' + esc(sel.targets.map(id => (v.actors.find(a => a.id === id) || {}).name || id).join(', ')) : 'Tap a highlighted combatant (or pick below).'}</div>
        <div class="clab-row" style="margin-top:4px">${opt.targets.map(t => `<button class="clab-btn${sel.targets && sel.targets[0] === t[0] ? ' cbl-on' : ''}" data-c="tgt" data-k="${t[0]}">${esc((v.actors.find(a => a.id === t[0]) || {}).name || t[0])}</button>`).join('')}</div>`;
      body += `<div class="clab-row" style="margin-top:6px"><button class="clab-btn cbl-pri" data-c="confirm" ${sel.targets ? '' : 'disabled'}>Confirm</button><button class="clab-btn" data-c="cancel">Cancel</button></div>`;
    }
    el.innerHTML = body;
  }

  /* ---------------- interaction ---------------- */
  function chooseAction(id) {
    const req = L.s.st.request, opt = req.options.find(o => o.action === id); if (!opt || !opt.legal) return;
    L.sel = { actor: req.actor, slot: req.slot, action: id, targets: opt.targets.length === 1 ? opt.targets[0] : null };
    L.sel.targetsFlat = opt.targets.every(t => t.length === 1) && opt.targets.length > 1 ? new Set(opt.targets.map(t => t[0])) : null;
    renderDock(); renderTeams();
  }
  function chooseTarget(id) {
    if (!L.sel || !L.sel.targetsFlat || !L.sel.targetsFlat.has(id)) return false;
    L.sel.targets = [id]; renderDock(); renderTeams(); return true;
  }
  function submit(d) {
    const r = M().decide(L.s, d);
    if (!r.ok) { host.toast && host.toast(r.error, 'bad'); return; }
    L.sel = null; advanceLoop();
  }
  function onClick(ev) {
    const t = ev.target.closest('[data-c]'); if (!t || !L) return;
    const c = t.getAttribute('data-c'), k = t.getAttribute('data-k');
    if (c === 'close') return close();
    if (c === 'back') return back();
    if (c === 'rseed') { L.seed = 1 + Math.floor(Math.random() * 99999); const i = $('#clabSeed'); if (i) i.value = L.seed; return; }
    if (c === 'preset') return start(k, readSeed());
    if (c === 'mode') return setMode(k);
    if (c === 'determinism') return runDeterminism();
    if (c === 'importReplay') return importSheet();
    if (c === 'sheetClose') return closeSheet();
    if (c === 'doImport') return doImport();
    if (c === 'copyText') return copyText($('#clabCopyBox').value, 'Copied.');
    if (!L.s) return;
    if (c === 'menu') return menuSheet();
    if (c === 'speed') { L.speed = +k; renderDock(); return; }
    if (c === 'skip') return skipPlayback();
    if (c === 'logFull') { L.logFull = !L.logFull; renderLog(); return; }
    if (c === 'restart') { closeSheet(); return start(L.s.preset.id, L.s.seed); }
    if (c === 'newseed') { closeSheet(); return start(L.s.preset.id, 1 + Math.floor(Math.random() * 99999)); }
    if (c === 'replay') { closeSheet(); return start(null, null, L.s.battle.record()); }
    if (c === 'verify') return verifySheet();
    if (c === 'export') return exportSheet();
    if (c === 'autoA') { L.s.auto.A = !L.s.auto.A; closeSheet(); if (!L.playing) advanceLoop(); return; }
    if (c === 'card') { const id = t.getAttribute('data-id'); if (!L.playing && chooseTarget(id)) return; return inspectSheet(id); }
    if (L.playing || L.s.st.status !== 'decision') return;
    if (c === 'act') return chooseAction(k);
    if (c === 'tgt') return chooseTarget(k);
    if (c === 'cancel') { L.sel = null; renderDock(); renderTeams(); return; }
    if (c === 'confirm' && L.sel && L.sel.targets) return submit({ action: L.sel.action, targets: L.sel.targets });
    if (c === 'endTurn') return submit({ end: true });
    if (c === 'auto1') { const s = L.s, side = s.st.request.actor[0]; const d = s.ai[side](Object.assign({ actorSide: side }, s.st.request), s.battle.view()); return submit(d); }
  }

  // switch Technical ↔ Battle View at a safe boundary (not while playback runs): same session, same events and state
  function setMode(k) {
    if (!L || !['battle', 'technical'].includes(k)) return false;
    if (L.screen === 'chooser') { L.mode = lastMode = k; showChooser(); return true; }
    if (L.playing) { host.toast && host.toast('Switch the view after the playback (or Skip first).', 'bad'); return false; }
    L.mode = lastMode = k; closeSheet(); layout(); L.fx = VM() ? VM().fromView(L.afterView || L.view) : null; renderAll(); return true;
  }

  /* ---------------- sheets ---------------- */
  function sheet(html) { closeSheet(); const d = document.createElement('div'); d.className = 'clab-sheet'; d.id = 'clabSheet'; d.innerHTML = `<div>${html}</div>`; d.addEventListener('click', e => { if (e.target === d) closeSheet(); }); L.root.appendChild(d); L.sheet = d; }
  function closeSheet() { if (L && L.sheet) { L.sheet.remove(); L.sheet = null; } }
  function menuSheet() {
    const s = L.s;
    sheet(`<h3>${esc(s.preset.title)} · seed ${s.seed}</h3><p class="clab-p">${esc(s.preset.goal)}</p>
      <div class="clab-row"><button class="clab-btn" data-c="restart">Restart (same seed)</button><button class="clab-btn" data-c="newseed">New seed</button><button class="clab-btn" data-c="replay">Watch replay</button></div>
      <div class="clab-row" style="margin-top:6px"><button class="clab-btn" data-c="verify">Verify replay</button><button class="clab-btn" data-c="export">Copy diagnostics + replay</button><button class="clab-btn${s.auto.A ? ' cbl-on' : ''}" data-c="autoA">Auto-play team A: ${s.auto.A ? 'on' : 'off'}</button></div>
      <div class="clab-row" style="margin-top:6px"><span class="clab-p" style="margin:0">View</span><span class="clab-seg" role="group" aria-label="Presentation"><button data-c="mode" data-k="battle" class="${L.mode === 'battle' ? 'cbl-on' : ''}" ${L.playing ? 'disabled' : ''}>Battle View</button><button data-c="mode" data-k="technical" class="${L.mode === 'technical' ? 'cbl-on' : ''}" ${L.playing ? 'disabled' : ''}>Technical View</button></span></div>
      ${L.playing ? '<p class="clab-p"><small>The view can be switched at a decision point (after playback, or press Skip first). Switching never changes the battle.</small></p>' : ''}
      <div class="clab-row" style="margin-top:6px"><button class="clab-btn" data-c="back">Presets</button><button class="clab-btn" data-c="sheetClose">Close</button></div>
      <p class="clab-p">Engine time for the last decisions: ${esc(perfText())}</p>`);
  }
  function perfText() { const m = L.measures.slice(-20); if (!m.length) return '—'; const ms = m.map(x => x.engineMs).sort((a, b) => a - b); return `median ${ms[Math.floor(ms.length / 2)].toFixed(1)} ms, max ${ms[ms.length - 1].toFixed(1)} ms over ${m.length} (measured on this device)`; }
  function inspectSheet(id) {
    const v = L.view, a = v.actors.find(x => x.id === id); if (!a) return;
    const nm = L.nm, P = M().profile().profile, st = a.stats, f = M().fmt;
    const stat = (k, label, val) => `<span class="clab-chip" data-tip="stat:${a.id}:${k}">${label} ${val}</span>`;
    const delta = (x, b) => x === b ? '' : ` (${x > b ? '+' : ''}${f(x - b)}; base ${b})`;
    const row = e => `<tr data-tip="effect:${a.id}:${e.iid}"><td><b>${esc(M().human(e.kind))}</b>${e.type ? ' (' + esc(e.type) + ')' : ''}</td><td>${e.expiresAt == null ? 'until consumed / depleted' : tu(Math.max(0, e.expiresAt - v.t)) + ' units left (ends t=' + tu(e.expiresAt) + ')'}${e.cohorts && e.cohorts.length > 1 ? '<br>' + e.cohorts.map(c => `${c.stacks} until t=${tu(c.expiresAt)}`).join(' · ') : ''}</td><td>${esc(e.owner ? nm(e.owner) : '—')}</td><td>${[
      e.stacks ? e.stacks + ' stacks' : '', e.pool ? 'pool ' + e.pool : '', e.potency && e.kind !== 'poison' ? (e.potency / 1000).toFixed(2) + ' raw/tick' : '', e.schedule ? 'finite: ' + e.schedule.length + ' packets left' : '', e.pulses ? e.pulses + ' pulses' : '', e.bp ? (e.bp / 100) + '%' : '', e.charges != null ? e.charges + ' charges' : ''].filter(Boolean).join(', ')}</td></tr>`;
    const acts = a.actions.map(x => { const def = window.PVE.actions.REGISTRY[x]; const until = a.cooldowns[x]; return `<tr data-tip="action:${a.id}:${x}"><td>${esc(M().actionName(x))}<br><small>${def.slot === 'quick' ? 'Quick' : 'Main'}</small></td><td>${def.basic ? 'free' : P.costs[def.cost] + ' Energy'}</td><td>${until != null && until > v.t ? 'ready at t=' + tu(until) : 'ready'}</td><td>${esc(M().explain(x))}</td></tr>`; }).join('');
    sheet(`<h3>${esc(a.name)} · ${a.id} (team ${a.side})</h3>
      <p class="clab-p">HP ${a.hp}/${a.maxHp} · <span data-tip="shield:${a.id}">Shield ${a.shield}</span> · <span data-tip="energy:${a.id}">Energy ${a.energy}/${P.energy.max}</span> · gauge ${Math.floor(a.gauge / 1e9)}%${a.paused ? ' · PAUSED' : ''}${a.stunPending ? ' · STUN pending' : ''}${a.alive ? '' : ' · DEFEATED'}</p>
      <div class="clab-chips" id="clabStats">${stat('attack', 'Attack', f(st.attack.effective) + delta(st.attack.effective, st.attack.base))}${stat('defense', 'Defense', f(st.defense.effective) + delta(st.defense.effective, st.defense.base))}${stat('speed', 'Speed', f(st.speed.effective) + (st.speed.rate_bp !== 10000 ? ` (base ${st.speed.base} × ${st.speed.rate_bp / 100} % rate)` : ''))}${stat('accuracy', 'Hit/avoid/crit', (st.accuracy_bp / 100) + ' / ' + (st.evasion_bp / 100) + ' / ' + (st.crit_bp / 100) + ' %')}</div>
      <p class="clab-p">${esc(M().conditional(a))}</p>
      <h3>Effects</h3>${a.effects.length ? `<table><tr><th>Effect</th><th>Remaining</th><th>Source</th><th>Detail</th></tr>${a.effects.map(row).join('')}</table>` : '<p class="clab-p">none</p>'}
      <p class="clab-p"><small>${esc(M().TIME_NOTE)} Now t=${tu(v.t)}.</small></p>
      <h3>Shield grants</h3>${a.shields.length ? `<table>${a.shields.map(g => `<tr><td>${g.points} points</td><td>from ${esc(nm(g.owner))}</td><td>expires t=${tu(g.expiresAt)}</td></tr>`).join('')}</table>` : '<p class="clab-p">none</p>'}
      <h3>Resources</h3><p class="clab-p">${Object.entries(a.resources).map(([k, n]) => `<span class="clab-chip cbl-res" data-tip="res:${a.id}:${k}">${esc(M().human(k))} ${n}</span>`).join(' ') || 'none'}</p>
      <h3>Passives (synthetic)</h3>${a.passives.length ? `<p class="clab-p">${a.passives.map(x => `<span class="clab-chip" data-tip="passive:${a.id}:${x}">${esc(x.replace(/^lab\.p\./, ''))}</span>`).join(' ')}</p>` : '<p class="clab-p">none</p>'}
      <h3>Actions</h3><table>${acts}</table>
      <p class="clab-p"><small>Hold any stat, effect, action or passive to read what it does.</small></p>
      <div class="clab-row" style="margin-top:8px"><button class="clab-btn" data-c="sheetClose">Close</button></div>`);
  }
  function copyText(text, okMsg) {
    try { navigator.clipboard.writeText(text).then(() => host.toast && host.toast(okMsg || 'Copied.'), () => fallbackCopy(text)); } catch (e) { fallbackCopy(text); }
  }
  function fallbackCopy(text) { const b = $('#clabCopyBox'); if (b) { b.value = text; b.focus(); b.select(); } host.toast && host.toast('Copy failed — select the text and copy it by hand.', 'bad'); }
  function exportSheet() {
    const text = M().exportText(L.s);
    sheet(`<h3>Diagnostics + replay</h3><p class="clab-p">${text.length} characters: compact diagnostics and the deterministic replay record (format snapmon-pve-replay-3). Paste it into “Replay from clipboard text” or <code>node tools/pve/sim.js --replay</code>.</p>
      <textarea id="clabCopyBox" readonly>${esc(text)}</textarea><div class="clab-row" style="margin-top:6px"><button class="clab-btn cbl-pri" data-c="copyText">Copy</button><button class="clab-btn" data-c="sheetClose">Close</button></div>`);
    copyText(text, 'Diagnostics and replay copied.');
  }
  function verifySheet() {
    const rec = L.s.battle.record(), t0 = performance.now(), r = M().verifyReplay(rec), ms = performance.now() - t0;
    sheet(`<h3>Replay check</h3><p class="clab-p">${r.ok ? '<span class="clab-ok">MATCH</span>' : '<span class="clab-bad">MISMATCH</span>'} — the recorded ${rec.decisions.length} decisions re-run from seed ${rec.seed} give fingerprint ${esc(r.fingerprint)} (recorded ${esc(r.expected)}). ${ms.toFixed(0)} ms.${r.error ? ' ' + esc(r.error) : ''}</p><div class="clab-row"><button class="clab-btn" data-c="sheetClose">Close</button></div>`);
  }
  function importSheet() {
    sheet(`<h3>Replay from text</h3><p class="clab-p">Paste an export (diagnostics + replay) or a bare replay record.</p><textarea id="clabImport"></textarea>
      <div class="clab-row" style="margin-top:6px"><button class="clab-btn cbl-pri" data-c="doImport">Watch replay</button><button class="clab-btn" data-c="sheetClose">Close</button></div><p class="clab-p clab-bad" id="clabImportMsg"></p>`);
  }
  function doImport() {
    let rec; try { const x = JSON.parse($('#clabImport').value); rec = x.replay || x; } catch (e) { $('#clabImportMsg').textContent = 'Not JSON.'; return; }
    if (!rec || !/^snapmon-pve-replay-\d$/.test(rec.format || '')) { $('#clabImportMsg').textContent = 'Not a snapmon-pve-replay record.'; return; }
    const chk = M().verifyReplay(rec); if (!chk.ok) { $('#clabImportMsg').textContent = 'Replay does not reproduce here: ' + (chk.error || 'fingerprint ' + chk.fingerprint + ' ≠ ' + chk.expected); return; }
    closeSheet(); start(null, null, rec);
  }
  function runDeterminism() {
    sheet('<h3>Determinism check</h3><p class="clab-p">Running…</p>');
    setTimeout(() => {
      if (!L) return;
      const t0 = performance.now(), r = M().determinism(window.CombatLabExpected), ms = performance.now() - t0;
      L.lastDeterminism = r;
      const all = r.matches === r.total && r.replayOk && r.sameBuild;
      const text = `SnapMon Combat Lab determinism: ${all ? 'MATCH' : 'MISMATCH'} ${r.matches}/${r.total} · engine ${r.engine} · profile ${r.profile_hash} · digest ${r.digest} (Node ${r.expectedDigest}) · ${ms.toFixed(0)} ms · ${navigator.userAgent}`;
      sheet(`<h3>Determinism check</h3>
        <p class="clab-p">${all ? '<span class="clab-ok">MATCH</span>' : '<span class="clab-bad">MISMATCH</span>'} — ${r.matches}/${r.total} recorded battles give exactly the Node results; replays ${r.replayOk ? 'all reproduce' : 'FAIL'}. Digest <b>${esc(r.digest)}</b> (Node: ${esc(r.expectedDigest)}). ${ms.toFixed(0)} ms on this device.</p>
        ${r.sameBuild ? '' : '<p class="clab-p clab-bad">The expected values belong to another engine/profile version.</p>'}
        <table><tr><th>Battle</th><th>Outcome</th><th>Events</th><th>Fingerprint</th><th></th></tr>${r.rows.map(x => `<tr><td>${esc(x.id)}</td><td>${esc(x.outcome)}</td><td>${x.events}</td><td>${esc(x.fingerprint)}</td><td>${x.match ? '<span class="clab-ok">✓</span>' : '<span class="clab-bad">✗ ' + esc(x.expected || 'no expectation') + '</span>'}</td></tr>`).join('')}</table>
        <textarea id="clabCopyBox" readonly>${esc(text)}</textarea>
        <div class="clab-row" style="margin-top:6px"><button class="clab-btn cbl-pri" data-c="copyText">Copy result</button><button class="clab-btn" data-c="sheetClose">Close</button></div>`);
    }, 30);
  }

  /* ---------------- hold-to-read information windows (D-055) ----------------
     A press held HOLD_MS (provisional: 450 ms) on a [data-tip] element shows a floating window anchored at the FIRST
     contact point, extending away from the finger toward the free quadrant; releasing, cancelling, moving more than
     MOVE_PX before recognition (scrolling), Back, backgrounding or teardown hides it. After a shown tip the
     release-generated click is swallowed, so nothing is selected or executed. Short taps keep their normal behaviour. */
  const Tip = (() => {
    const HOLD_MS = 450, MOVE_PX = 10, MARGIN = 6;
    let st = null, el = null, swallow = 0, last = null;
    function insets() { // usable viewport: Capacitor/CSS safe-area insets (status and navigation bars)
      const p = document.createElement('div'); p.style.cssText = 'position:fixed;visibility:hidden;padding:var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) var(--safe-area-inset-right, env(safe-area-inset-right, 0px)) var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)) var(--safe-area-inset-left, env(safe-area-inset-left, 0px))';
      document.body.appendChild(p); const c = getComputedStyle(p), r = { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 }; p.remove(); return r;
    }
    function content(key) {
      const [kind, id, ...rest] = key.split(':'), x = rest.join(':'), v = L && L.view; if (!v) return null;
      const a = v.actors.find(q => q.id === id), name = q => (v.actors.find(z => z.id === q) || {}).name || q;
      if (kind === 'action') { const req = L.s.st.status === 'decision' && L.s.st.request.actor === id ? L.s.st.request : null; return M().tip('action', x, a, { t: v.t, option: req && req.options.find(o => o.action === x) }); }
      if (kind === 'effect') { const e = a && a.effects.find(q => q.iid === x); return e ? M().tip('effect', e, a, { t: v.t, name }) : null; }
      if (kind === 'passive') return M().tip('passive', x, a);
      if (kind === 'stat') return M().tip('stat', x, a, { t: v.t });
      if (kind === 'res') return M().tip('resource', x, a);
      if (kind === 'energy' || kind === 'shield') return M().tip(kind, null, a);
      return null;
    }
    function place(x, y) {
      const vw = window.visualViewport ? window.visualViewport.width : innerWidth, vh = window.visualViewport ? window.visualViewport.height : innerHeight, ins = insets();
      const box = { l: ins.l + MARGIN, t: ins.t + MARGIN, r: vw - ins.r - MARGIN, b: vh - ins.b - MARGIN };
      el.style.maxWidth = Math.min(320, box.r - box.l) + 'px'; el.style.maxHeight = (box.b - box.t) + 'px'; el.style.left = '0px'; el.style.top = '0px';
      const w = el.offsetWidth, h = el.offsetHeight, right = x > (box.l + box.r) / 2, lower = y > (box.t + box.b) / 2;
      // preferred corner at the finger, extending away from it (lower-right press → bottom-right corner, window up-left …)
      let left = right ? x - w : x, top = lower ? y - h : y, flippedX = false, flippedY = false;
      if (left < box.l || left + w > box.r) { const alt = right ? x : x - w; if (alt >= box.l && alt + w <= box.r) { left = alt; flippedX = true; } else left = Math.min(Math.max(left, box.l), box.r - w); }
      if (top < box.t || top + h > box.b) { const alt = lower ? y : y - h; if (alt >= box.t && alt + h <= box.b) { top = alt; flippedY = true; } else top = Math.min(Math.max(top, box.t), box.b - h); }
      el.style.left = left + 'px'; el.style.top = top + 'px';
      return { x, y, left, top, w, h, quadrant: (lower ? 'lower' : 'upper') + '-' + (right ? 'right' : 'left'), flippedX, flippedY, box };
    }
    function show() {
      if (!st || !L) return; const c = content(st.key); if (!c) return;
      el = document.createElement('div'); el.className = 'clab-tip'; el.id = 'clabTip'; el.setAttribute('role', 'tooltip');
      el.innerHTML = `<b>${esc(c.title)}</b>${c.lines.map(l => `<p>${esc(l)}</p>`).join('')}`;
      L.root.appendChild(el); st.shown = true; last = Object.assign({ key: st.key }, place(st.x, st.y));
    }
    function hide() { if (st && st.timer) clearTimeout(st.timer); if (el) { el.remove(); el = null; } st = null; }
    function down(e) {
      const t = e.target.closest && e.target.closest('[data-tip]'); if (!t || (e.pointerType === 'mouse' && e.button !== 0)) return;
      hide(); swallow = 0; st = { key: t.getAttribute('data-tip'), x: e.clientX, y: e.clientY, id: e.pointerId, shown: false };
      st.timer = setTimeout(() => { if (st && !st.shown) show(); }, HOLD_MS);
    }
    function move(e) { if (st && e.pointerId === st.id && !st.shown && Math.hypot(e.clientX - st.x, e.clientY - st.y) > MOVE_PX) hide(); }
    function up(e) { if (!st || e.pointerId !== st.id) return; if (st.shown) swallow = Date.now(); hide(); }
    function cancel(e) { if (st && (!e || e.pointerId === undefined || e.pointerId === st.id)) hide(); } // no click follows a cancel
    function click(e) { if (swallow && Date.now() - swallow < 600) { swallow = 0; e.stopPropagation(); e.preventDefault(); } } // only the click generated by the releasing finger
    function bind(root) {
      on(root, 'pointerdown', down, { passive: true }); on(root, 'pointermove', move, { passive: true });
      on(window, 'pointerup', up, true); on(window, 'pointercancel', cancel, true); on(root, 'click', click, true);
      on(root, 'contextmenu', e => { if (e.target.closest && e.target.closest('[data-tip]')) e.preventDefault(); });
      on(document, 'visibilitychange', () => { if (document.hidden) cancel(); }); on(window, 'blur', () => cancel()); on(root, 'scroll', () => { if (st && !st.shown) hide(); }, true);
    }
    return { bind, hide, state: () => ({ visible: !!el, pending: !!st && !st.shown, last, rect: el ? el.getBoundingClientRect().toJSON() : null }) };
  })();

  window.CombatLab = {
    open, back, close, isOpen: () => !!L,
    // test/diagnostic hooks (read-only views of the lab; they cannot reach the game's save)
    debug: {
      state: () => L && { screen: L.screen, preset: L.s && L.s.preset.id, seed: L.s && L.s.seed, status: L.s && L.s.st.status, request: L.s && L.s.st.request && { actor: L.s.st.request.actor, slot: L.s.st.request.slot, t: L.s.st.request.t, extra: L.s.st.request.extra, used: L.s.st.request.used, canEnd: L.s.st.request.canEnd, complete: L.s.st.request.complete },
        playing: !!L.playing, beats: L.beats ? L.beats.length : 0, beatAt: L.beatAt, sheet: !!L.sheet, sel: L.sel && { action: L.sel.action, targets: L.sel.targets }, log: L.log.length, listeners: L.listeners.length, speed: L.speed, auto: L.s && L.s.auto, chain: L.chain && { length: L.chain.length, left: L.chain.left, last: L.chain.last } },
      start: (p, seed) => L && start(p, seed), decide: d => L && !L.playing && L.s && L.s.st.status === 'decision' && (submit(d), true), view: () => L && L.s && L.s.battle.view(), skip: () => L && L.playing && skipPlayback(), fingerprint: () => L && L.s && L.s.battle.fingerprint(), record: () => L && L.s && L.s.battle.record(),
      determinism: () => L && M().determinism(window.CombatLabExpected), tip: () => Tip.state(),
      mode: () => L && L.mode, setMode: k => L && setMode(k), bv: () => L && L.bv && L.bv.stats(), bvFeedback: () => L && L.bv ? L.bv.feedback() : [], fx: () => L && L.fx && JSON.parse(JSON.stringify(L.fx)), costumes: () => L && L.costumes, segments: () => L && L.segs ? L.segs.length : 0, curActor: () => L && L.curActor, measures: () => L && L.measures.slice(), logTail: n => L && L.log.slice(-(n || 20)),
    },
  };
})();
