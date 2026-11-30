/* SnapMon VILLAGE LABORATORY (EXPERIMENTAL, developer-only) — host: chooser, camera/touch controls, lifecycle,
   hardware Back, diagnostics and benchmark. Loaded lazily by src/ui.js (Settings → Developer & testing) only when
   DEV_TOOLS is true AND the developer tools are unlocked; refuses to open otherwise. Not packaged in a release build
   (tools/android/build-web.js leaves src/village-lab/ out without --dev-tools; check-web.js fails if it is there).

   Isolation: a separate full-screen layer (#vlab) with scoped CSS, its own listeners (all removed on exit), one
   renderer at a time (disposed on switch/exit), state in memory only (no localStorage, no native store, no save
   field). The residents are fixtures made by the game's generator through adapter.js; the real save is never read
   or written. Recognition, camera, battles and saves are not touched.

   Renderer interface (render-a.js, render-b.js, render-c.js):
     init() → Promise · setScene(id) → Promise · view(id) → { bounds, home, fit } (view units = "art pixels")
     frame(state) · pick(sx, sy, cam) → { type: building|door|resident|item, id, label } · resize(w, h)
     stats() · suspend() · resume() · dispose() · project(sceneId, x, y, z) → view units (tests/cards) */
(function () {
  'use strict';
  const VL = window.VL = window.VL || {};
  VL.renderers = VL.renderers || {};
  const BASE = (document.currentScript && document.currentScript.src || '').replace(/host\.js(\?.*)?$/, '') || 'src/village-lab/';
  const DPR_CAP = 2; // the same pixel-ratio cap for A, B and C (reported in diagnostics)

  const RENDERERS = {
    A: { name: 'A · Top-down 2D', title: 'Classic top-down 2D pixel village', tech: 'Canvas2D · pixel tiles & sprites · y-sorted', file: 'render-a.js', deps: ['art2d.js'] },
    B: { name: 'B · Angled 2.5D', title: 'Angled 2.5D village (pixel isometric)', tech: 'Canvas2D · 2:1 dimetric projection · depth-sorted layers', file: 'render-b.js', deps: ['art2d.js'] },
    C: { name: 'C · 3D + pixel monsters', title: 'Genuine 3D environment, 2D pixel monsters', tech: 'WebGL2 · Three.js 0.170 · orthographic camera · billboards', file: 'render-c.js', module: true, deps: ['art2d.js'] },
  };
  VL.RENDERER_INFO = RENDERERS;

  let host = null;   // the game's small API (from ui.js): { devOn, busy, toast, onExit }
  let L = null;      // live lab state; null when closed
  const loaded = {};

  const CSS = `
  .vlab{position:fixed;inset:0;z-index:40;background:#0d1410;color:#f1ecff;font:15px/1.4 var(--font-body,system-ui);overscroll-behavior:none;touch-action:none;user-select:none;-webkit-user-select:none}
  .vlab *{box-sizing:border-box}
  .vlab-stage{position:absolute;inset:0;overflow:hidden;touch-action:none}
  .vlab-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;image-rendering:pixelated}
  .vlab-fade{position:absolute;inset:0;background:#05070a;opacity:0;pointer-events:none;transition:opacity .18s ease}
  .vlab-fade.on{opacity:1}
  .vlab-top{position:absolute;left:0;right:0;top:0;display:flex;gap:8px;align-items:center;padding:calc(var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) + 8px) max(10px, var(--safe-area-inset-right, env(safe-area-inset-right, 0px))) 8px max(10px, var(--safe-area-inset-left, env(safe-area-inset-left, 0px)));background:linear-gradient(rgba(8,10,14,.78),rgba(8,10,14,0));pointer-events:none}
  .vlab-top > *{pointer-events:auto}
  .vlab-btn{min-width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(20,18,32,.78);color:#f1ecff;font:600 14px var(--font-body,system-ui);display:inline-grid;place-items:center;padding:0 10px;cursor:pointer}
  .vlab-btn:active{transform:scale(.96)}
  .vlab-btn.on{border-color:#7cf5d3;color:#7cf5d3}
  .vlab-title{flex:1;min-width:0;line-height:1.15;text-shadow:0 1px 2px #000}
  .vlab-title b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .vlab-title span{font-size:12px;color:#c9c2e4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
  .vlab-tip{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)) + 14px);background:rgba(16,14,26,.86);border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:8px 14px;font-size:13px;white-space:nowrap;max-width:calc(100% - 24px);overflow:hidden;text-overflow:ellipsis;pointer-events:none;transition:opacity .3s}
  .vlab-card{position:absolute;left:12px;right:12px;bottom:calc(var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)) + 58px);max-width:420px;margin:0 auto;background:rgba(22,18,36,.94);border:1px solid var(--rc,#7cf5d3);border-radius:16px;padding:12px 14px;display:flex;gap:12px;align-items:center}
  .vlab-card img{width:64px;height:64px;image-rendering:pixelated;flex:0 0 auto;object-fit:contain}
  .vlab-card b{font-size:16px} .vlab-card p{margin:2px 0 0;font-size:12.5px;color:#c9c2e4}
  .vlab-diag{position:absolute;left:8px;top:calc(var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) + 62px);background:rgba(0,0,0,.72);border-radius:10px;padding:8px 10px;font:11px/1.35 ui-monospace,monospace;color:#c8ffe9;white-space:pre;pointer-events:auto;max-width:calc(100% - 16px);overflow:hidden}
  .vlab-chooser{position:absolute;inset:0;overflow-y:auto;touch-action:pan-y;background:radial-gradient(120% 60% at 50% -10%,#24402e 0%,transparent 60%),#0d1410;padding:calc(var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) + 16px) max(16px, var(--safe-area-inset-right, env(safe-area-inset-right, 0px))) calc(var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)) + 24px) max(16px, var(--safe-area-inset-left, env(safe-area-inset-left, 0px)));user-select:text}
  .vlab-chooser h2{font:700 22px var(--font-display,monospace);margin:0}
  .vlab-badge{display:inline-block;font:700 11px var(--font-body,system-ui);letter-spacing:.1em;color:#1b1206;background:#ffcf5a;border-radius:6px;padding:2px 7px;margin-left:6px;vertical-align:middle}
  .vlab-chooser p{color:#c9c2e4;font-size:13.5px;margin:8px 0}
  .vlab-opt{display:block;width:100%;text-align:left;margin-top:12px;background:#17231c;border:1px solid #2f4a37;border-radius:16px;padding:14px;color:inherit;font:inherit;cursor:pointer;min-height:44px}
  .vlab-opt b{font-size:16px;display:block} .vlab-opt span{font-size:12.5px;color:#a9c4b0;display:block;margin-top:3px}
  .vlab-opt i{font-style:normal;font-size:12px;color:#ffcf5a;display:block;margin-top:6px}
  .vlab-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:14px}
  .vlab-seg button{min-height:44px;min-width:56px}
  .vlab-msg{margin-top:12px;border-left:3px solid #ff5d73;padding:6px 10px;font-size:13px;color:#ffd2d9;background:rgba(255,93,115,.08)}
  .vlab-bench{margin-top:10px;font:11.5px/1.4 ui-monospace,monospace;white-space:pre-wrap;background:#0a0f0c;border:1px solid #2f4a37;border-radius:10px;padding:8px;color:#c8ffe9;max-height:40vh;overflow:auto}
  `;

  /* ---------------- open / close ---------------- */
  function refuse(why) { if (host && host.toast) host.toast(why, 'bad'); return false; }
  function open(api) {
    // the real gate: a release build (DEV_TOOLS false) or locked developer tools can never open the lab, whatever calls this
    if (typeof DEV_TOOLS === 'undefined' || DEV_TOOLS !== true) return false;
    if (!api || typeof api.devOn !== 'function' || api.devOn() !== true) return false;
    host = api;
    if (L) return true;
    if (api.busy && api.busy()) return refuse('Finish the current hunt or battle first.');
    const style = document.createElement('style'); style.id = 'vlab-style'; style.textContent = CSS; document.head.appendChild(style);
    const root = document.createElement('div'); root.id = 'vlab'; root.className = 'vlab'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Village Laboratory (experimental)');
    root.innerHTML = `<div class="vlab-stage" id="vlabStage"></div><div class="vlab-fade" id="vlabFade"></div>
      <header class="vlab-top" id="vlabTop" hidden>
        <button class="vlab-btn" data-vl="back" aria-label="Back">‹</button>
        <div class="vlab-title"><b id="vlabName"></b><span id="vlabScene"></span></div>
        <button class="vlab-btn" data-vl="recenter" aria-label="Recenter camera">⌖</button>
        <button class="vlab-btn" data-vl="time" aria-label="Time of day" id="vlabTime">☀</button>
        <button class="vlab-btn" data-vl="diag" aria-label="Diagnostics" id="vlabDiagBtn">ⓘ</button>
      </header>
      <div class="vlab-diag" id="vlabDiag" hidden></div>
      <div class="vlab-card" id="vlabCard" hidden></div>
      <div class="vlab-tip" id="vlabTip" style="opacity:0"></div>
      <div class="vlab-chooser" id="vlabChooser"></div>`;
    document.body.appendChild(root);
    L = { root, style, stage: root.querySelector('#vlabStage'), listeners: [], renderer: null, key: null, scene: 'exterior', cams: {}, cam: null,
      sim: new VL.Sim({ seed: 20261130, count: 10 }), count: 10, time: 'day', diag: false, running: false, raf: 0, last: 0,
      frames: [], cpu: [], timings: {}, msg: '', bench: null, card: null, highlight: null, gesture: null, settle: null, busy: false, opened: performance.now(), fling: null };
    on(root, 'click', onClick);
    on(document, 'visibilitychange', onVisibility);
    on(window, 'resize', onResize);
    on(root, 'contextmenu', e => e.preventDefault());
    showChooser();
    return true;
  }
  function on(el, ev, fn, opt) { el.addEventListener(ev, fn, opt); L.listeners.push([el, ev, fn, opt]); }
  function close() {
    if (!L) return;
    stopLoop(); disposeRenderer();
    for (const [el, ev, fn, opt] of L.listeners) el.removeEventListener(ev, fn, opt);
    L.root.remove(); L.style.remove();
    L = null;
    VL.releaseSprites && VL.releaseSprites();
    const h = host; if (h && h.onExit) h.onExit();
  }
  // hardware Back while the lab is open: card → interior → exterior → chooser → leave the lab. Never 'exit'.
  function back() {
    if (!L) return 'handled';
    if (L.busy) return 'handled';
    if (L.card) { hideCard(); return 'handled'; }
    if (L.renderer && L.scene !== 'exterior') { goScene('exterior'); return 'handled'; }
    if (L.renderer) { showChooser(); return 'handled'; }
    close(); return 'handled';
  }

  /* ---------------- chooser ---------------- */
  function showChooser(msg) {
    stopLoop(); disposeRenderer();
    if (msg) L.msg = msg;
    L.root.querySelector('#vlabTop').hidden = true; L.root.querySelector('#vlabDiag').hidden = true; hideCard();
    const ch = L.root.querySelector('#vlabChooser'); ch.hidden = false;
    const opt = k => `<button class="vlab-opt" data-vl="enter" data-k="${k}"><b>${RENDERERS[k].title}</b><span>${RENDERERS[k].tech}</span>${L.timings[k] ? `<i>last load ${L.timings[k].init} ms · first frame ${L.timings[k].first} ms</i>` : ''}</button>`;
    ch.innerHTML = `<h2>Village Laboratory<span class="vlab-badge">EXPERIMENTAL</span></h2>
      <p>Three ways to draw the same small village: the same layout, the same ten SnapMon residents (exact game monsters), the same three enterable buildings. Compare look, feel and smoothness. Prototype art, not final design.</p>
      <p>Nothing here is saved and nothing affects your game: no rewards, no items, no monsters added. Drag to pan, pinch to zoom, tap a building to go inside, tap a monster to say hi.</p>
      ${L.msg ? `<div class="vlab-msg" id="vlabMsg">${esc(L.msg)}</div>` : ''}
      ${opt('A')}${opt('B')}${opt('C')}
      <div class="vlab-row"><span class="small">Residents (stress test):</span><span class="vlab-seg">${[10, 25, 50].map(n => `<button class="vlab-btn ${L.count === n ? 'on' : ''}" data-vl="count" data-n="${n}">${n}</button>`).join(' ')}</span></div>
      <div class="vlab-row"><button class="vlab-btn" data-vl="bench">Run benchmark (A, B, C · ~1 min)</button><button class="vlab-btn" data-vl="exit">Exit lab</button></div>
      ${L.bench ? `<div class="vlab-bench" id="vlabBench">${esc(benchText(L.bench))}</div><div class="vlab-row"><button class="vlab-btn" data-vl="copybench">Copy results (numbers only)</button></div>` : ''}`;
    L.msg = '';
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------------- renderers ---------------- */
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onload = res; s.onerror = () => rej(new Error('missing ' + src)); document.head.appendChild(s); });
  }
  async function loadRenderer(k) {
    const R = RENDERERS[k];
    if (!VL.renderers[k]) {
      for (const d of R.deps || []) { if (!loaded[d]) loaded[d] = loadScript(BASE + d).catch(e => { delete loaded[d]; throw e; }); await loaded[d]; }
      if (!loaded[k]) loaded[k] = (R.module ? import(BASE + R.file) : loadScript(BASE + R.file)).catch(e => { delete loaded[k]; throw e; });
      await loaded[k];
    }
    if (!VL.renderers[k]) throw new Error('renderer ' + k + ' did not register');
    return VL.renderers[k];
  }
  function ctxFor() {
    return { stage: L.stage, sim: () => L.sim, model: VL, fixtures: VL.fixtureMonsters(), sprite: VL.fixtureSprite, emote: VL.emote,
      dpr: () => Math.min(DPR_CAP, window.devicePixelRatio || 1), contextLost: onContextLost, contextRestored: onContextRestored };
  }
  async function enter(k) {
    if (L.busy) return;
    L.busy = true;
    stopLoop(); disposeRenderer();
    const ch = L.root.querySelector('#vlabChooser');
    ch.querySelectorAll('button').forEach(b => { b.disabled = true; });
    const t0 = performance.now();
    let r = null;
    try {
      const make = await loadRenderer(k);
      r = make(ctxFor());
      await r.init();
      L.renderer = r; L.key = k; L.scene = 'exterior'; L.cams = {};
      await r.setScene('exterior');
      onResize();
      L.cam = homeCam('exterior');
    } catch (e) {
      try { r && r.dispose(); } catch (er) {}
      L.renderer = null; L.key = null; L.busy = false;
      const why = String(e && e.message || e);
      showChooser(k === 'C' && /webgl|context|gl/i.test(why)
        ? `C could not start: WebGL2 is not available on this device (${why}). A and B still work. Nothing else was affected.`
        : `${RENDERERS[k].name} could not start: ${why}`);
      return false;
    }
    const init = Math.round(performance.now() - t0);
    ch.hidden = true; L.root.querySelector('#vlabTop').hidden = false;
    updateTitle(); setTimeVisual();
    L.frames = []; L.cpu = [];
    const tf = performance.now();
    drawOnce();
    L.timings[k] = { init, first: Math.round(performance.now() - tf), cold: !L.timings[k] };
    L.timings[k].scenes = {};
    L.busy = false;
    startLoop();
    tip('Drag to pan · pinch to zoom · tap a building to enter');
    return true;
  }
  function disposeRenderer() {
    if (!L || !L.renderer) return;
    try { L.renderer.dispose(); } catch (e) { console.warn('[village-lab] dispose', e); }
    L.renderer = null; L.key = null;
    L.stage.innerHTML = '';
  }
  function updateTitle() {
    L.root.querySelector('#vlabName').textContent = RENDERERS[L.key].name;
    L.root.querySelector('#vlabScene').textContent = (L.scene === 'exterior' ? 'Village' : VL.sceneName(L.scene) + ' (inside)') + ` · ${L.sim.agents.length} residents`;
  }

  /* ---------------- scenes / transitions ---------------- */
  async function goScene(id) {
    if (!L.renderer || L.busy || id === L.scene) return;
    L.busy = true; hideCard();
    const fade = L.root.querySelector('#vlabFade'); fade.classList.add('on');
    await wait(180);
    if (!L) return;
    if (!L.renderer) { L.busy = false; fade.classList.remove('on'); return; }
    L.cams[L.scene] = { ...L.cam };
    const t0 = performance.now();
    try { await L.renderer.setScene(id); } catch (e) { L.busy = false; fade.classList.remove('on'); tip('Could not open: ' + (e.message || e)); return; }
    const ms = Math.round(performance.now() - t0), rec = L.timings[L.key] && L.timings[L.key].scenes;
    if (rec) { rec[id] = rec[id] || { cold: ms, warm: [] }; if (rec[id].seen) rec[id].warm.push(ms); rec[id].seen = true; }
    L.scene = id; L.cam = L.cams[id] ? { ...L.cams[id] } : homeCam(id); clampCam();
    updateTitle(); drawOnce();
    fade.classList.remove('on');
    L.busy = false;
    if (id !== 'exterior') tip('Tap the door or press Back to go outside');
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ---------------- camera: fixed angle; pan, pinch-zoom, bounds, pixel-snapped rest zoom ---------------- */
  function size() { const r = L.stage.getBoundingClientRect(); return { w: Math.max(1, r.width), h: Math.max(1, r.height) }; }
  function limits(id) {
    const v = L.renderer.view(id), { w, h } = size(), bw = v.bounds.x1 - v.bounds.x0, bh = v.bounds.y1 - v.bounds.y0;
    const fit = id === 'exterior' ? Math.max(w / bw, h / bh) * 1.0001 : Math.min(w / bw, h / bh) * 0.92;
    return { min: Math.min(fit, 1.2), max: 6, v };
  }
  function homeCam(id) {
    const { min, max, v } = limits(id), { w } = size();
    let z = v.home.zoom ? v.home.zoom : Math.max(min, Math.min(max, w / (v.home.span || 300)));
    z = snapZoom(Math.max(min, Math.min(max, z)), min, max);
    return clampCam({ x: v.home.x, y: v.home.y, zoom: z });
  }
  // pixel renderers rest at a zoom where one art pixel is a whole number of device pixels (crisp pixel grid)
  function snapZoom(z, min, max) {
    if (!L.renderer || !L.renderer.pixelArt) return z;
    const d = Math.min(DPR_CAP, window.devicePixelRatio || 1), n = Math.max(1, Math.round(z * d));
    let s = n / d; if (s < min) s = Math.ceil(min * d) / d; if (s > max) s = Math.floor(max * d) / d;
    return s;
  }
  function clampCam(c = L.cam) {
    if (!c || !L.renderer) return c;
    const { min, max, v } = limits(L.scene), { w, h } = size(), b = v.bounds;
    c.zoom = Math.max(min * 0.9, Math.min(max * 1.1, c.zoom));
    const hw = w / 2 / c.zoom, hh = h / 2 / c.zoom;
    c.x = b.x1 - b.x0 <= 2 * hw ? (b.x0 + b.x1) / 2 : Math.max(b.x0 + hw, Math.min(b.x1 - hw, c.x));
    c.y = b.y1 - b.y0 <= 2 * hh ? (b.y0 + b.y1) / 2 : Math.max(b.y0 + hh, Math.min(b.y1 - hh, c.y));
    return c;
  }
  function zoomAbout(fx, fy, z) {
    const { w, h } = size(), c = L.cam, vx = c.x + (fx - w / 2) / c.zoom, vy = c.y + (fy - h / 2) / c.zoom;
    c.zoom = z; c.x = vx - (fx - w / 2) / z; c.y = vy - (fy - h / 2) / z; clampCam();
  }
  function settleZoom() {
    if (!L.renderer) return;
    const { min, max } = limits(L.scene), target = snapZoom(Math.max(min, Math.min(max, L.cam.zoom)), min, max);
    if (Math.abs(target - L.cam.zoom) < 1e-3) { L.cam.zoom = target; clampCam(); return; }
    const { w, h } = size();
    L.settle = { from: L.cam.zoom, to: target, t0: performance.now(), fx: w / 2, fy: h / 2 };
  }

  /* ---------------- touch / pointer input ---------------- */
  const P = new Map();
  function stagePos(e) { const r = L.stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function bindInput() {
    const s = L.stage;
    on(s, 'pointerdown', e => {
      if (!L.renderer || L.busy) return;
      s.setPointerCapture && s.setPointerCapture(e.pointerId);
      const p = stagePos(e); P.set(e.pointerId, p);
      L.settle = null; L.fling = null;
      if (P.size === 1) L.gesture = { mode: 'tap', sx: p.x, sy: p.y, t0: performance.now(), lx: p.x, ly: p.y, vx: 0, vy: 0, lt: performance.now(), multi: false };
      else if (P.size === 2) { const [a, b] = [...P.values()]; L.gesture = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: L.cam.zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, multi: true }; }
      e.preventDefault();
    }, { passive: false });
    on(s, 'pointermove', e => {
      if (!P.has(e.pointerId) || !L.gesture) return;
      const p = stagePos(e); P.set(e.pointerId, p);
      const g = L.gesture, now = performance.now();
      if (g.mode === 'pinch' && P.size >= 2) {
        const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const { min, max } = limits(L.scene);
        // pan with the fingers' midpoint, then zoom about it (no rotation: the angle between the fingers is ignored)
        L.cam.x -= (mx - g.mx) / L.cam.zoom; L.cam.y -= (my - g.my) / L.cam.zoom;
        zoomAbout(mx, my, Math.max(min * 0.9, Math.min(max * 1.1, g.z0 * d / g.d0)));
        g.mx = mx; g.my = my;
      } else if (g.mode !== 'pinch') {
        const dx = p.x - g.lx, dy = p.y - g.ly;
        if (g.mode === 'tap' && Math.hypot(p.x - g.sx, p.y - g.sy) > 9) g.mode = 'drag';
        if (g.mode === 'drag') {
          L.cam.x -= dx / L.cam.zoom; L.cam.y -= dy / L.cam.zoom; clampCam();
          const dt = Math.max(1, now - g.lt); g.vx = 0.7 * g.vx + 0.3 * (dx / dt); g.vy = 0.7 * g.vy + 0.3 * (dy / dt); g.lt = now;
        }
        g.lx = p.x; g.ly = p.y;
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e, cancel) => {
      if (!P.has(e.pointerId)) return;
      const p = stagePos(e); P.delete(e.pointerId);
      const g = L.gesture; if (!g) return;
      if (P.size === 0) {
        if (!cancel && g.mode === 'tap' && !g.multi && performance.now() - g.t0 < 600) onTap(p.x, p.y);
        else if (g.mode === 'drag' && Math.hypot(g.vx, g.vy) > 0.25 && performance.now() - g.lt < 80) L.fling = { vx: g.vx, vy: g.vy, t: performance.now() };
        L.gesture = null; settleZoom();
      } else if (P.size === 1 && g.mode === 'pinch') {
        // one finger lifted after a pinch: continue as a drag (never as a tap)
        const q = [...P.values()][0]; L.gesture = { mode: 'drag', sx: q.x, sy: q.y, lx: q.x, ly: q.y, vx: 0, vy: 0, lt: performance.now(), multi: true, t0: 0 };
      }
    };
    on(s, 'pointerup', e => end(e, false));
    on(s, 'pointercancel', e => end(e, true));
    on(s, 'wheel', e => { if (!L.renderer) return; e.preventDefault(); const p = stagePos(e), { min, max } = limits(L.scene); zoomAbout(p.x, p.y, Math.max(min, Math.min(max, L.cam.zoom * Math.exp(-e.deltaY * 0.0015)))); clearTimeout(L.wheelT); L.wheelT = setTimeout(settleZoom, 160); }, { passive: false });
    // no browser zoom/scroll gestures while the lab is open (iOS-style gesture events are harmless no-ops on Android)
    on(s, 'gesturestart', e => e.preventDefault(), { passive: false });
    on(s, 'dblclick', e => e.preventDefault());
  }
  function onTap(x, y) {
    if (!L.renderer || L.busy) return;
    const hit = L.renderer.pick(x, y, L.cam);
    if (!hit) { hideCard(); return; }
    if (hit.type === 'building') { tip(`Entering ${VL.sceneName(hit.id)}…`); goScene(hit.id); }
    else if (hit.type === 'door') goScene('exterior');
    else if (hit.type === 'resident') { const a = L.sim.poke(hit.id); if (a) showCard(a); }
    else if (hit.type === 'item') { L.highlight = { id: hit.id, t: performance.now() }; tip(hit.label); }
  }
  function showCard(a) {
    const f = VL.fixtureMonsters()[a.fi], el = L.root.querySelector('#vlabCard'), spr = VL.fixtureSprite(a.fi, 4);
    el.style.setProperty('--rc', f.rarityColor);
    el.innerHTML = `<img alt="" src="${spr.canvas.toDataURL()}"><div><b>${esc(f.name)}</b><p>${esc(f.objName)} · <span style="color:${f.rarityColor}">${esc(f.rarityName)}</span>${f.variant ? ' · ' + esc(f.variantName) : ''}${f.family ? ' · ' + esc(f.family) : ''}</p><p>Lab resident (read-only demo, not in your collection).</p></div>`;
    el.hidden = false; L.card = a.id;
  }
  function hideCard() { if (!L) return; const el = L.root.querySelector('#vlabCard'); if (el) el.hidden = true; L.card = null; }
  function tip(text) { const el = L.root.querySelector('#vlabTip'); el.textContent = text; el.style.opacity = 1; clearTimeout(L.tipT); L.tipT = setTimeout(() => { if (L) el.style.opacity = 0; }, 2600); }

  /* ---------------- frame loop ---------------- */
  function startLoop() { if (!L || L.running || !L.renderer || document.hidden) return; L.running = true; L.last = 0; L.raf = requestAnimationFrame(loop); }
  function stopLoop() { if (!L) return; L.running = false; if (L.raf) cancelAnimationFrame(L.raf); L.raf = 0; }
  function state(dt, now) { return { cam: L.cam, scene: L.scene, sim: L.sim, t: now / 1000, dt, time: L.time, highlight: L.highlight, size: size(), dpr: Math.min(DPR_CAP, window.devicePixelRatio || 1) }; }
  function drawOnce() { if (L.renderer) L.renderer.frame(state(0, performance.now())); }
  function loop(ts) {
    if (!L || !L.running) return;
    const c0 = performance.now(), dt = L.last ? Math.min(0.1, (ts - L.last) / 1000) : 1 / 60;
    if (L.last) { L.frames.push(ts - L.last); if (L.frames.length > 600) L.frames.shift(); }
    L.last = ts;
    if (L.settle) { const s = L.settle, k = Math.min(1, (performance.now() - s.t0) / 160); zoomAbout(s.fx, s.fy, s.from + (s.to - s.from) * (1 - Math.pow(1 - k, 3))); if (k >= 1) { L.cam.zoom = s.to; clampCam(); L.settle = null; } }
    if (L.fling) { const f = L.fling; L.cam.x -= f.vx * dt * 1000 / L.cam.zoom; L.cam.y -= f.vy * dt * 1000 / L.cam.zoom; clampCam(); f.vx *= Math.pow(0.004, dt); f.vy *= Math.pow(0.004, dt); if (Math.hypot(f.vx, f.vy) < 0.02) L.fling = null; }
    L.sim.advance(dt);
    if (L.renderer) L.renderer.frame(state(dt, ts));
    L.cpu.push(performance.now() - c0); if (L.cpu.length > 600) L.cpu.shift();
    if (L.diag && (!L.diagT || ts - L.diagT > 500)) { L.diagT = ts; renderDiag(); }
    L.raf = requestAnimationFrame(loop);
  }

  /* ---------------- lifecycle ---------------- */
  function onVisibility() {
    if (!L) return;
    if (document.hidden) { stopLoop(); L.gesture = null; P.clear(); if (L.renderer && L.renderer.suspend) L.renderer.suspend(); }
    else { if (L.renderer && L.renderer.resume) L.renderer.resume(); onResize(); startLoop(); }
  }
  function onResize() { if (!L || !L.renderer) return; const { w, h } = size(); L.renderer.resize(w, h); if (L.cam) clampCam(); }
  function onContextLost() {
    if (!L) return;
    stopLoop(); L.lostAt = performance.now();
    tip('Graphics context lost — restoring…');
    clearTimeout(L.lostT);
    L.lostT = setTimeout(() => { if (L && L.lostAt) { L.lostAt = 0; showChooser('C lost its graphics context and it was not restored. The game is unaffected; you can enter C again.'); } }, 3000);
  }
  function onContextRestored() { if (!L) return; L.lostAt = 0; clearTimeout(L.lostT); tip('Graphics restored'); startLoop(); }

  /* ---------------- diagnostics + benchmark ---------------- */
  const pct = (arr, p) => { if (!arr.length) return 0; const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
  // the sample window is the last 2 seconds of frames (or fewer frames right after a change)
  function frameStats(windowMs = 2000) {
    let acc = 0, n = 0; const fr = [];
    for (let i = L.frames.length - 1; i >= 0 && acc < windowMs; i--) { acc += L.frames[i]; fr.push(L.frames[i]); n++; }
    const cpu = L.cpu.slice(-n);
    return { windowMs: Math.round(acc), frames: n, fps: acc ? +(n * 1000 / acc).toFixed(1) : 0, medianMs: +pct(fr, 0.5).toFixed(2), p95Ms: +pct(fr, 0.95).toFixed(2), worstMs: +pct(fr, 1).toFixed(1),
      over33: fr.filter(x => x > 33.4).length, cpuMedianMs: +pct(cpu, 0.5).toFixed(2), cpuP95Ms: +pct(cpu, 0.95).toFixed(2) };
  }
  function diagData() {
    const f = frameStats(), r = L.renderer, { w, h } = size(), dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
    const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    return { renderer: L.key, scene: L.scene, residents: L.sim.agents.length, inScene: L.sim.agents.filter(a => a.scene === L.scene).length, viewport: `${Math.round(w)}x${Math.round(h)} css @${dpr} (device ${window.devicePixelRatio || 1})`,
      zoom: +L.cam.zoom.toFixed(3), frame: f, timings: L.timings[L.key], renderer_stats: r && r.stats ? r.stats() : {}, jsHeapMB: mem, time: L.time };
  }
  function renderDiag() {
    const el = L.root.querySelector('#vlabDiag'); if (!el || !L.renderer) return;
    const d = diagData(), f = d.frame, t = d.timings || {};
    el.textContent = `${RENDERERS[d.renderer].name} · ${d.scene} · ${d.inScene}/${d.residents} residents
${f.fps} fps over ${f.windowMs} ms (${f.frames} frames)
frame interval median ${f.medianMs} · p95 ${f.p95Ms} · worst ${f.worstMs} ms · >33 ms: ${f.over33}
JS work per frame median ${f.cpuMedianMs} · p95 ${f.cpuP95Ms} ms
load ${t.init} ms · first frame ${t.first} ms
${Object.entries(t.scenes || {}).map(([k, v]) => `${k}: first ${v.cold} ms${v.warm.length ? ' · again ' + v.warm.slice(-3).join('/') + ' ms' : ''}`).join('\n')}
${Object.entries(d.renderer_stats).map(([k, v]) => k + ' ' + v).join(' · ')}
${d.viewport} · zoom ${d.zoom}${d.jsHeapMB != null ? ` · JS heap ${d.jsHeapMB} MB (estimate, not process memory)` : ' · JS heap: unavailable'}`;
  }
  function benchText(b) {
    const lines = [`Benchmark ${b.at} · ${b.viewport} · ${b.residents} residents · ${b.secs}s per scene · seed ${b.seed}`, 'renderer scene        fps   median  p95   worst  JS(med/p95)  entry ms'];
    for (const r of b.results) {
      if (r.error) { lines.push(`${r.renderer}: ${r.error}`); continue; }
      lines.push(`${r.renderer} load ${r.init} ms, first frame ${r.first} ms`);
      for (const s of r.scenes) lines.push(`${r.renderer}  ${s.scene.padEnd(10)} ${String(s.fps).padStart(5)} ${String(s.medianMs).padStart(7)} ${String(s.p95Ms).padStart(5)} ${String(s.worstMs).padStart(6)}  ${s.cpuMedianMs}/${s.cpuP95Ms}  ${s.entryMs != null ? s.entryMs : ''}${s.warmMs != null ? ' (again ' + s.warmMs + ')' : ''}  ${Object.entries(s.stats || {}).map(([k, v]) => k + ' ' + v).join(', ')}`);
    }
    lines.push('Desktop/emulator numbers are not phone measurements.');
    return lines.join('\n');
  }
  // the same workload for every renderer: fixed seed, home camera of each scene, same duration, same residents
  async function benchmark(opts = {}) {
    if (!L || L.busy) return null;
    const secs = opts.secs || 4, keys = opts.renderers || ['A', 'B', 'C'], n = opts.count || L.count, { w, h } = size();
    const out = { at: new Date().toISOString(), viewport: `${Math.round(w)}x${Math.round(h)} css @${Math.min(DPR_CAP, window.devicePixelRatio || 1)}`, residents: n, secs, seed: 20261130, results: [] };
    for (const k of keys) {
      L.sim = new VL.Sim({ seed: 20261130, count: n }); L.count = n;
      const ok = await enter(k);
      if (!ok) { out.results.push({ renderer: k, error: 'could not start' }); continue; }
      const res = { renderer: k, init: L.timings[k].init, first: L.timings[k].first, scenes: [] };
      for (const sc of ['exterior', 'cottage', 'workshop', 'kitchen', 'exterior', 'cottage']) {
        let entryMs = null, warmMs = null;
        if (sc !== L.scene) { const t0 = performance.now(); await goScene(sc); entryMs = Math.round(performance.now() - t0 - 180); }
        L.cam = homeCam(sc); L.frames = []; L.cpu = [];
        await wait(secs * 1000);
        const f = frameStats(secs * 1000 + 500);
        const seenBefore = res.scenes.some(s => s.scene === sc);
        if (seenBefore) warmMs = entryMs;
        res.scenes.push({ scene: sc, ...f, entryMs: seenBefore ? null : entryMs, warmMs, stats: L.renderer.stats() });
      }
      out.results.push(res);
      showChooser();
    }
    L.bench = out; showChooser();
    return out;
  }

  /* ---------------- buttons ---------------- */
  function onClick(e) {
    const b = e.target.closest('[data-vl]'); if (!b || !L) return;
    const act = b.dataset.vl;
    if (act === 'enter') enter(b.dataset.k);
    else if (act === 'exit') close();
    else if (act === 'back') back();
    else if (act === 'recenter') { if (L.renderer) { L.cam = homeCam(L.scene); L.fling = null; L.settle = null; } }
    else if (act === 'diag') { L.diag = !L.diag; b.classList.toggle('on', L.diag); L.root.querySelector('#vlabDiag').hidden = !L.diag; if (L.diag) renderDiag(); }
    else if (act === 'time') { L.time = L.time === 'day' ? 'dusk' : L.time === 'dusk' ? 'night' : 'day'; setTimeVisual(); }
    else if (act === 'count') { L.count = +b.dataset.n; L.sim = new VL.Sim({ seed: 20261130, count: L.count }); showChooser(); }
    else if (act === 'bench') benchmark();
    else if (act === 'copybench') { try { navigator.clipboard.writeText(JSON.stringify(L.bench)); tip('Benchmark numbers copied'); } catch (er) {} }
  }
  function setTimeVisual() { const el = L.root.querySelector('#vlabTime'); if (el) el.textContent = L.time === 'day' ? '☀' : L.time === 'dusk' ? '◐' : '☾'; }

  // the input listeners belong to the stage and are bound once per lab session
  const _open = open;
  function openAndBind(api) { const was = !!L; const ok = _open(api); if (ok && !was && L) bindInput(); return ok; }

  window.VillageLab = {
    open: openAndBind, back, close, isOpen: () => !!L,
    // test/diagnostic hooks (read-only views; they cannot reach the game's save)
    debug: {
      state: () => L && { renderer: L.key, scene: L.scene, busy: L.busy, cam: L.cam && { ...L.cam }, residents: L.sim.agents.length, running: L.running, listeners: L.listeners.length, card: L.card, time: L.time, chooser: !L.root.querySelector('#vlabChooser').hidden },
      enter: k => L && enter(k), scene: id => L && goScene(id), diag: () => L && L.renderer && diagData(), benchmark, sim: () => L && L.sim,
      project: (sceneId, x, y, z = 0) => { if (!L || !L.renderer) return null; const v = L.renderer.project(sceneId, x, y, z), { w, h } = size(); return { x: (v.x - L.cam.x) * L.cam.zoom + w / 2, y: (v.y - L.cam.y) * L.cam.zoom + h / 2 }; },
      limits: () => L && L.renderer && (({ min, max }) => ({ min, max }))(limits(L.scene)), setCam: c => { if (L) { L.cam = { ...L.cam, ...c }; clampCam(); } }, frameStats: () => L && frameStats(),
      home: () => L && L.renderer && homeCam(L.scene), renderer: () => L && L.renderer, frames: () => L ? L.frames.length : 0,
    },
  };
})();
