// Village Laboratory (developer-only experiment) in headless Chromium with real touch input (Chrome DevTools touch
// events → pointer events), on the shared game code. NOT a phone or Android WebView test (the emulator step and the
// owner's phone checklist cover those). Covers:
//   • reachable only through Settings → Developer & testing when the tools are unlocked; refused during a battle or an
//     encounter; refused with DEV_TOOLS forced off even when the lab scripts are loaded and called directly
//   • chooser → A, B and C load offline; each draws a non-blank world; the residents are the exact game sprites (DNA
//     and pixels identical to the game's own renderSprite)
//   • every building in every renderer opens a real interior by a TAP on the building; the door (tap) and hardware
//     Back return to the exterior with the same camera; residents are never duplicated
//   • fixed camera: one-finger drag pans, a tap is not a drag, two-finger pinch zooms about the fingers within limits,
//     a twisting pinch does not rotate, recenter, no page zoom/scroll; 412 and 320 px; Android-style safe-area insets
//   • Back order: card → interior → exterior → chooser → Settings; never "exit"
//   • lifecycle: background/resume pauses and resumes; WebGL context loss and restore in C; WebGL unavailable → C
//     fails into the chooser with a message and A still works; 15 enter/exit cycles and 6 renderer switches leave one
//     canvas, no running loop and no leftover listeners after exit
//   • save isolation: a rich synthetic save, its storage and backup code are byte-for-byte unchanged by every lab
//     action (only the hunter's time-based HP regeneration and the save timestamp are allowed to differ — neither
//     happens here because the hunter is at full HP); a brand-new empty save works too
//   • a short benchmark (A/B/C, same seed/camera/duration) for the report — headless desktop numbers, not phone numbers
// Usage: node tests/e2e-village-lab.js <index.html URL> <screenshot dir>
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const [URL_, outDir0] = process.argv.slice(2);
const URL = URL_ || 'http://localhost:8765/index.html', outDir = path.join(outDir0 || 'shots', 'village-lab');
fs.mkdirSync(outDir, { recursive: true });
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };

// minimal PNG decoder (8-bit RGB/RGBA, non-interlaced: what Chromium screenshots are) to inspect rendered pixels
function decodePNG(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (type === 'IDAT') idat.push(d); p += 12 + len; }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), out = Buffer.alloc(w * h * bpp), stride = w * bpp;
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) { const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      let v = line[x]; if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + x] = v & 255; } }
  return { w, h, bpp, px: out };
}
// how "drawn" a screenshot region is: distinct colours (quantised) and the share of the most common one
function richness(png, x0 = 0, y0 = 0, x1 = png.w, y1 = png.h) {
  const m = new Map(); let n = 0;
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * png.w + x) * png.bpp, k = (png.px[i] >> 3) << 10 | (png.px[i + 1] >> 3) << 5 | (png.px[i + 2] >> 3); m.set(k, (m.get(k) || 0) + 1); n++; }
  return { colors: m.size, top: Math.max(...m.values()) / n };
}

(async () => {
  const b = await chromium.launch();
  const pageErrors = [];
  async function open(vp, opts = {}) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => {
      // count lab frame-loop callbacks and net window/document listeners (teardown checks)
      const raf = window.requestAnimationFrame.bind(window); window.__labRaf = 0;
      window.requestAnimationFrame = cb => raf(t => { if (cb && cb.name === 'loop') window.__labRaf++; cb(t); });
      window.__ls = 0;
      for (const T of [window, document]) { const add = T.addEventListener.bind(T), rem = T.removeEventListener.bind(T); T.addEventListener = (...a) => { window.__ls++; return add(...a); }; T.removeEventListener = (...a) => { window.__ls--; return rem(...a); }; }
    });
    if (opts.route) await ctx.route(opts.route.re, opts.route.fn);
    const page = await ctx.newPage();
    page.on('pageerror', e => pageErrors.push(e.message));
    // (the WebGL-unavailable check makes Three.js log "Error creating WebGL context" on purpose)
    page.on('console', m => { if (m.type() === 'error' && !/GPU stall|GL Driver|Error creating WebGL context/.test(m.text())) pageErrors.push('console: ' + m.text()); });
    await page.goto(URL); await page.waitForFunction(() => window.__snapmon && window.SnapmonNav);
    const cdp = await ctx.newCDPSession(page);
    return { ctx, page, cdp };
  }
  const touch = (cdp, type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i + 1 })) });
  // returns the camera as it was under the finger just before release (a release may add a short fling)
  async function drag(cdp, a, bb, steps = 10, page) { await touch(cdp, 'touchStart', [a]); for (let i = 1; i <= steps; i++) await touch(cdp, 'touchMove', [{ x: a.x + (bb.x - a.x) * i / steps, y: a.y + (bb.y - a.y) * i / steps }]); const cam = page ? (await page.evaluate(() => window.VillageLab.debug.state().cam)) : null; await touch(cdp, 'touchEnd', []); return cam; }
  async function pinch(cdp, c, d0, d1, steps = 10, twist = 0) {
    const at = (d, ang) => [{ x: c.x - Math.cos(ang) * d / 2, y: c.y - Math.sin(ang) * d / 2 }, { x: c.x + Math.cos(ang) * d / 2, y: c.y + Math.sin(ang) * d / 2 }];
    await touch(cdp, 'touchStart', at(d0, 0)); for (let i = 1; i <= steps; i++) await touch(cdp, 'touchMove', at(d0 + (d1 - d0) * i / steps, twist * i / steps)); await touch(cdp, 'touchEnd', []);
  }
  const st = page => page.evaluate(() => window.VillageLab && window.VillageLab.debug.state());
  const waitScene = (page, id) => page.waitForFunction(id => { const s = window.VillageLab.debug.state(); return s && s.scene === id && !s.busy; }, id, { timeout: 15000 });
  const shot = async (page, name) => { const buf = await page.screenshot({ path: path.join(outDir, name + '.png') }); return decodePNG(buf); };
  const back = page => page.evaluate(() => window.SnapmonNav.back());

  // a rich synthetic save (no personal data): collection of every rarity/variant, coins, items, hunter name, sightings
  const SEED = () => {
    const S = freshState(); S.level = 7; S.xp = 40; S.coins = 4321; S.hunterName = 'Lab Tester'; S.items.trap = 9; S.items.potion = 4;
    for (const [obj, r, v] of [['mug', 'common', null], ['teddy', 'legendary', 'shiny'], ['bus', 'rare', 'mutated'], ['scissors', 'epic', 'spectral'], ['cat', 'uncommon', null], ['phone', 'rare', null]]) {
      const m = createMonster(S, { obj, rarity: r, variant: v, word: OBJECTS[obj].name }); m.id = 'seed_' + obj; S.monsters.push(m); recordSighting(S, m);
    }
    S.hp = hunterStats(S).maxHp; window.__snapmon.S = S; saveState(S); render();
  };
  // everything the game keeps in storage + the backup code, minus what time may legitimately change
  const SNAP = () => {
    const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = localStorage.getItem(k); }
    const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
    const strip = s => { const c = JSON.parse(s); delete c.lastTick; delete c.hp; return canon(c); };
    const out = {}; for (const k of Object.keys(ls).sort()) out[k] = k === 'snapmon.save.v1' ? strip(ls[k]) : ls[k];
    const code = exportSave(window.__snapmon.S), dec = JSON.parse(decodeURIComponent(escape(atob(code.split(':')[1] || ''))) || '{}');
    return { keys: Object.keys(ls).sort(), storage: canon(out), backup: (() => { try { delete dec.lastTick; delete dec.hp; return canon(dec); } catch (e) { return code.length; } })(), hp: window.__snapmon.S.hp };
  };

  /* ===== 1. entry, gating, chooser (412 px) ===== */
  let { ctx, page, cdp } = await open({ width: 412, height: 870 });
  await page.evaluate(SEED);
  await page.evaluate(() => { window.__snapmon.S.settings.devUnlocked = false; window.__snapmon.actions.settings(); });
  ok(!(await page.$('#villageLabCard')) && await page.evaluate(() => { window.__snapmon.actions.villageLab(); return !window.VillageLab; }), 'locked developer tools: no Village Laboratory entry, and the action does nothing (no lab code loaded)');
  await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; saveState(S); window.__snapmon.actions.settings(); });
  ok(!!(await page.$('#villageLabCard')) && /Village Laboratory \(EXPERIMENTAL\)/.test(await page.textContent('#villageLabCard')), 'Settings → Developer & testing shows "Village Laboratory (EXPERIMENTAL)"');
  // refused while a battle runs
  await page.evaluate(() => { closeSheet(); startBattle(createMonster(window.__snapmon.S, { obj: 'mug', rarity: 'common', word: 'mug' })); window.__snapmon.ui.busy = false; window.__snapmon.actions.villageLab(); });
  await page.waitForTimeout(400);
  ok(!(await page.evaluate(() => window.VillageLab && window.VillageLab.isOpen())), 'the lab does not open during a battle');
  await page.evaluate(() => { window.__snapmon.ui.battle = null; document.querySelector('#overlay').innerHTML = ''; window.__snapmon.ui.busy = false; render(); persist(true); window.__snapmon.actions.settings(); });
  // the reference snapshot: taken now, before the lab is first opened
  const before = await page.evaluate(SNAP);
  const ls0 = await page.evaluate(() => window.__ls);
  await page.tap('#villageLabCard [data-act="villageLab"]');
  await page.waitForFunction(() => window.VillageLab && window.VillageLab.isOpen(), null, { timeout: 10000 });
  const ch = await page.evaluate(() => [...document.querySelectorAll('.vlab-opt')].map(e => e.dataset.k).join(''));
  ok(ch === 'ABC' && await page.evaluate(() => !document.querySelector('#sheet').innerHTML), 'tapping it opens the chooser with A, B and C (Settings sheet closed underneath)');
  await shot(page, 'chooser-412');

  /* ===== 2. each renderer: load, world drawn, exact sprites, all three interiors by tap, door + Back ===== */
  const ROOMS = ['cottage', 'workshop', 'kitchen'];
  const results = {};
  for (const k of ['A', 'B', 'C']) {
    await page.tap(`.vlab-opt[data-k="${k}"]`);
    await page.waitForFunction(k => { const s = window.VillageLab.debug.state(); return s && s.renderer === k && s.running; }, k, { timeout: 20000 });
    await page.waitForTimeout(800);
    let png = await shot(page, `${k}-exterior`);
    let rich = richness(png, 0, 140, png.w, png.h - 140);
    ok(rich.colors > 120 && rich.top < 0.5, `${k}: the village is drawn (${rich.colors} colours, largest colour ${Math.round(rich.top * 100)}% of the view)`);
    if (k === 'A') {
      const same = await page.evaluate(() => {
        const F = window.VL.fixtureMonsters();
        return F.every((f, i) => {
          const X = window.VL.FIXTURES[i], m = createMonster({ level: 8 }, { obj: X.obj, rarity: X.rarity, variant: X.variant, word: OBJECTS[X.obj].name, rng: mulberry(X.seed) });
          if (JSON.stringify(m.dna) !== JSON.stringify(f.dna) || m.name !== f.name) return false;
          const a = window.VL.fixtureSprite(i, 4).canvas, b2 = renderSprite(document.createElement('canvas'), m.dna, 4, { fx: true });
          const da = a.getContext('2d').getImageData(0, 0, a.width, a.height).data, db = b2.getContext('2d').getImageData(0, 0, b2.width, b2.height).data;
          return da.length === db.length && da.every((v, j) => v === db[j]);
        });
      });
      ok(same, 'the residents are the exact game monsters: same DNA and name as the generator, pixel-identical to the game\'s own sprite renderer (incl. variant glow)');
    }
    // all three buildings: tap the building, check the interior, come back (door tap, then hardware Back)
    for (const [ri, id] of ROOMS.entries()) {
      const camBefore = (await st(page)).cam;
      const bd = await page.evaluate(id => window.VL.BUILDINGS.find(o => o.id === id), id);
      await page.evaluate(([x, y]) => window.VillageLab.debug.setCam({ x, y }), Object.values(await page.evaluate(([x, y]) => { const v = window.VillageLab.debug.renderer().project('exterior', x, y, 1); return [v.x, v.y]; }, [bd.x + bd.w / 2, bd.y + bd.h - 0.6])));
      const camTap = (await st(page)).cam;
      const p = await page.evaluate(([x, y]) => window.VillageLab.debug.project('exterior', x, y, 1.0), [bd.x + bd.w / 2, bd.y + bd.h - 0.6]);
      await page.touchscreen.tap(p.x, p.y);
      await waitScene(page, id).catch(() => {});
      let s = await st(page);
      ok(s.scene === id, `${k}: tapping the ${id} opens its interior`);
      await page.waitForTimeout(600);
      png = await shot(page, `${k}-${id}`);
      rich = richness(png, 0, 140, png.w, png.h - 140);
      const inside = await page.evaluate(id => window.VillageLab.debug.sim().agents.filter(a => a.scene === id).length, id);
      ok(rich.colors > 35 && rich.top < 0.8 && inside >= 1, `${k}: ${id} interior drawn (${rich.colors} colours) with ${inside} resident(s) inside`);
      // a furniture tap shows its name
      const item = await page.evaluate(id => window.VL.INTERIORS[id].items.find(o => !o.walk && !o.wall && o.kind !== 'rug' && o.kind !== 'plant'), id);
      const ip = await page.evaluate(([id, x, y, z]) => window.VillageLab.debug.project(id, x, y, z), [id, item.x + item.w / 2, item.y + item.h / 2, item.z * 0.7]);
      // keep the residents of this room out of the way of the furniture tap (test setup only)
      await page.evaluate(id => { const p = window.VL.INTERIORS[id].points[0]; window.VillageLab.debug.sim().agents.filter(a => a.scene === id).forEach(a => { a.x = p.x; a.y = p.y; a.path = null; a.state = 'idle'; a.timer = 20; }); }, id);
      await page.touchscreen.tap(ip.x, ip.y); await page.waitForTimeout(250);
      const tipText = await page.textContent('#vlabTip');
      if (ri === 0) ok(/[A-Za-z]/.test(tipText) && (await st(page)).scene === id, `${k}: tapping furniture in the ${id} names it ("${tipText}") and stays inside`);
      if (ri < 2) { // leave by tapping the door
        const dp = await page.evaluate(id => { const I = window.VL.INTERIORS[id]; return window.VillageLab.debug.project(id, I.door.x, I.h - 0.15, 0); }, id);
        await page.touchscreen.tap(dp.x, dp.y);
      } else ok(await back(page) === 'handled', `${k}: hardware Back inside the ${id} is handled`);
      await waitScene(page, 'exterior').catch(() => {});
      s = await st(page);
      ok(s.scene === 'exterior' && Math.abs(s.cam.x - camTap.x) < 1e-6 && Math.abs(s.cam.y - camTap.y) < 1e-6 && Math.abs(s.cam.zoom - camTap.zoom) < 1e-6, `${k}: ${ri < 2 ? 'tapping the door' : 'Back'} returns to the same exterior view (camera restored)`);
      void camBefore;
    }
    // camera controls
    const lim = await page.evaluate(() => window.VillageLab.debug.limits());
    await page.evaluate(() => window.VillageLab.debug.setCam({ zoom: 1.5 }));
    await page.evaluate(() => window.VillageLab.debug.setCam(window.VillageLab.debug.home()));
    let c0 = (await st(page)).cam;
    let c1 = await drag(cdp, { x: 220, y: 500 }, { x: 160, y: 420 }, 10, page);
    await page.waitForTimeout(100);
    ok(c1.zoom === c0.zoom && Math.abs((c1.x - c0.x) * c0.zoom - 60) < 10 && Math.abs((c1.y - c0.y) * c0.zoom - 80) < 12 /* Chrome holds back the first few px of a touch move (touch slop) */ && (await st(page)).scene === 'exterior' && !(await st(page)).card, `${k}: a one-finger drag pans the camera with the finger (Δ ${((c1.x - c0.x) * c0.zoom).toFixed(0)}, ${((c1.y - c0.y) * c0.zoom).toFixed(0)} px) and is not a tap`);
    await page.waitForTimeout(600);
    c0 = (await st(page)).cam;
    const focal = { x: 206, y: 470 };
    const wBefore = { x: c0.x + (focal.x - 206) / c0.zoom, y: c0.y + (focal.y - 435) / c0.zoom };
    await pinch(cdp, focal, 120, 200, 10);
    c1 = (await st(page)).cam;
    const wAfter = { x: c1.x + (focal.x - 206) / c1.zoom, y: c1.y + (focal.y - 435) / c1.zoom };
    ok(c1.zoom > c0.zoom * 1.25 && Math.hypot(wAfter.x - wBefore.x, wAfter.y - wBefore.y) * c1.zoom < 8, `${k}: a two-finger pinch zooms in (×${(c1.zoom / c0.zoom).toFixed(2)}) about the fingers (focal drift ${(Math.hypot(wAfter.x - wBefore.x, wAfter.y - wBefore.y) * c1.zoom).toFixed(1)} px)`);
    await pinch(cdp, focal, 60, 400, 12, 1.2);
    await page.waitForFunction(max => window.VillageLab.debug.state().cam.zoom <= max + 1e-6, lim.max, { timeout: 3000 }).catch(() => {});
    c1 = (await st(page)).cam;
    ok(c1.zoom <= lim.max + 1e-6, `${k}: zoom-in is bounded (max ${lim.max}, now ${c1.zoom.toFixed(2)}); a twisting pinch does not rotate (no rotation exists)`);
    for (let i = 0; i < 3; i++) await pinch(cdp, focal, 400, 60, 10);
    await page.waitForTimeout(500);
    c1 = (await st(page)).cam;
    ok(c1.zoom >= lim.min - 1e-6, `${k}: zoom-out is bounded (min ${lim.min.toFixed(3)}, now ${c1.zoom.toFixed(3)})`);
    ok(await page.evaluate(() => (window.visualViewport ? window.visualViewport.scale : 1) === 1 && window.scrollX === 0 && window.scrollY === 0), `${k}: no page zoom or scroll leaks from the gestures`);
    await page.tap('[data-vl="recenter"]'); await page.waitForTimeout(100);
    const home = await page.evaluate(() => window.VillageLab.debug.home());
    c1 = (await st(page)).cam;
    ok(Math.abs(c1.x - home.x) < 1e-6 && Math.abs(c1.y - home.y) < 1e-6 && Math.abs(c1.zoom - home.zoom) < 1e-6, `${k}: recenter returns to the home view`);
    if (k !== 'C') ok(await page.evaluate(() => { const z = window.VillageLab.debug.state().cam.zoom * Math.min(2, devicePixelRatio); return Math.abs(z - Math.round(z)) < 1e-6; }), `${k}: at rest the pixel grid is whole (one art pixel = a whole number of device pixels)`);
    // a resident: tap → read-only card; Back closes the card first
    const a = await page.evaluate(() => { const s = window.VillageLab.debug.state(), A = window.VillageLab.debug.sim().agents.filter(a => a.scene === 'exterior'); const r = A[0]; r.state = 'idle'; r.timer = 30; r.path = null; r.vx = r.vy = 0; return { id: r.id, x: r.x, y: r.y, fi: r.fi }; });
    await page.evaluate(a => { const v = window.VillageLab.debug.renderer().project('exterior', a.x, a.y, 0); window.VillageLab.debug.setCam({ x: v.x, y: v.y }); }, a);
    const sp = await page.evaluate(a => { const s = window.VL.fixtureSprite(a.fi, 4), p = window.VillageLab.debug.project('exterior', a.x, a.y, 0), z = window.VillageLab.debug.state().cam.zoom; return { x: p.x, y: p.y - (s.footY - s.top) * z / 2 }; }, a);
    await page.touchscreen.tap(sp.x, sp.y); await page.waitForTimeout(250);
    const card = await page.evaluate(() => { const c = document.querySelector('#vlabCard'); return c && !c.hidden ? c.textContent : ''; });
    const want = await page.evaluate(a => window.VL.fixtureMonsters()[a.fi].name, a);
    ok(card.includes(want) && /not in your collection/.test(card), `${k}: tapping a resident shows its read-only card (${want})`);
    ok(await back(page) === 'handled' && !(await st(page)).card && (await st(page)).renderer === k, `${k}: Back closes the card first`);
    results[k] = await page.evaluate(() => window.VillageLab.debug.diag());
    ok(await back(page) === 'handled' && (await st(page)).chooser && !(await st(page)).running, `${k}: Back on the exterior returns to the chooser and stops the frame loop`);
  }

  /* ===== 3. lifecycle: background/resume, repeated cycles, switching, WebGL loss + unavailable ===== */
  await page.tap('.vlab-opt[data-k="A"]'); await page.waitForFunction(() => window.VillageLab.debug.state().running);
  const hide = h => page.evaluate(h => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await page.evaluate(() => window.VillageLab.debug.scene('workshop')); await waitScene(page, 'workshop');
  const camW = (await st(page)).cam;
  await hide(true); await page.waitForTimeout(300);
  const r0 = await page.evaluate(() => window.__labRaf); await page.waitForTimeout(500); const r1 = await page.evaluate(() => window.__labRaf);
  ok(!(await st(page)).running && r1 === r0, 'in the background the lab stops drawing (no frame-loop callbacks)');
  await hide(false); await page.waitForTimeout(400);
  const sB = await st(page);
  ok(sB.running && sB.scene === 'workshop' && sB.cam.x === camW.x && sB.cam.zoom === camW.zoom, 'back in the foreground it resumes in the same room with the same camera');
  await page.evaluate(() => window.VillageLab.debug.scene('exterior')); await waitScene(page, 'exterior');
  // 15 enter/exit cycles + 6 renderer switches
  const nAgents = (await st(page)).residents;
  for (let i = 0; i < 15; i++) { await page.evaluate(id => window.VillageLab.debug.scene(id), ROOMS[i % 3]); await waitScene(page, ROOMS[i % 3]); await page.evaluate(() => window.VillageLab.debug.scene('exterior')); await waitScene(page, 'exterior'); }
  for (const k of ['B', 'C', 'A', 'C', 'B', 'A']) { await page.evaluate(k => window.VillageLab.debug.enter(k), k); await page.waitForFunction(k => window.VillageLab.debug.state().renderer === k, k); await page.evaluate(() => window.VillageLab.debug.scene('kitchen')); await waitScene(page, 'kitchen'); }
  const after = await page.evaluate(() => ({ canvases: document.querySelectorAll('#vlabStage canvas').length, agents: window.VillageLab.debug.sim().agents.length, ids: new Set(window.VillageLab.debug.sim().agents.map(a => a.id)).size, listeners: window.VillageLab.debug.state().listeners }));
  ok(after.canvases === 1 && after.agents === nAgents && after.ids === nAgents, `15 enter/exit cycles + 6 renderer switches: one canvas, ${after.agents} residents (no duplicates)`);
  // C: context loss + restore
  await page.evaluate(() => window.VillageLab.debug.enter('C')); await page.waitForFunction(() => window.VillageLab.debug.state().renderer === 'C' && window.VillageLab.debug.state().running);
  await page.evaluate(() => { window.__cCanvas = document.querySelector('#vlabStage canvas'); window.VillageLab.debug.renderer().loseContextForTest(); });
  await page.waitForTimeout(150);
  ok(!(await st(page)).running, 'C: a lost WebGL context pauses drawing (with a message)');
  await page.waitForFunction(() => window.VillageLab.debug.state() && window.VillageLab.debug.state().running, null, { timeout: 5000 }).catch(() => {});
  const fr0 = await page.evaluate(() => window.VillageLab.debug.frames()); await page.waitForTimeout(700); const fr1 = await page.evaluate(() => window.VillageLab.debug.frames());
  const pngR = await shot(page, 'C-after-context-restore'), rr = richness(pngR, 0, 140, pngR.w, pngR.h - 140);
  ok((await st(page)).running && (fr1 > fr0 || fr1 >= 590) && rr.colors > 100, `C: after the context is restored it draws again (${rr.colors} colours) without reloading the app`);
  await page.evaluate(() => window.VillageLab.debug.enter('A')); await page.waitForFunction(() => window.VillageLab.debug.state().renderer === 'A');
  ok(await page.evaluate(() => window.__cCanvas.getContext('webgl2') === null || window.__cCanvas.getContext('webgl2').isContextLost()) && await page.evaluate(() => !document.body.contains(window.__cCanvas)), 'leaving C destroys its WebGL context and removes its canvas');
  // WebGL unavailable → C fails gracefully into the chooser
  await page.evaluate(() => { window.VillageLab.back(); window.__gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return /webgl/.test(t) ? null : window.__gc.call(this, t, o); }; });
  await page.tap('.vlab-opt[data-k="C"]'); await page.waitForTimeout(1500);
  const msg = await page.evaluate(() => (document.querySelector('#vlabMsg') || {}).textContent || '');
  ok((await st(page)).chooser && /C could not start/.test(msg) && /A and B still work/.test(msg), `WebGL unavailable: C returns to the chooser with an explanation ("${msg.slice(0, 70)}…")`);
  await page.evaluate(() => { HTMLCanvasElement.prototype.getContext = window.__gc; });
  await page.tap('.vlab-opt[data-k="A"]'); await page.waitForFunction(() => window.VillageLab.debug.state().running);
  ok((await st(page)).renderer === 'A', '…and A still works afterwards');

  /* ===== 4. benchmark (same workload for A/B/C; headless desktop numbers) ===== */
  await page.evaluate(() => window.VillageLab.back());
  const bench = await page.evaluate(() => window.VillageLab.debug.benchmark({ secs: 2 }));
  ok(bench && bench.results.length === 3 && bench.results.every(r => !r.error && r.scenes.length === 6 && r.scenes.every(s => s.fps > 0)), 'benchmark runs A, B and C through the exterior and all interiors with the same seed, camera and duration');
  fs.writeFileSync(path.join(outDir, 'benchmark-headless.json'), JSON.stringify({ note: 'headless Chromium on a CI/desktop CPU with SwiftShader GL — NOT phone measurements', bench, diag: results }, null, 1));
  // stress: 50 residents
  await page.tap('[data-vl="count"][data-n="50"]');
  await page.tap('.vlab-opt[data-k="B"]'); await page.waitForFunction(() => window.VillageLab.debug.state().running);
  await page.waitForTimeout(1500);
  ok((await st(page)).residents === 50, 'stress setting: 50 residents load');
  await shot(page, 'B-stress-50');
  await page.evaluate(() => window.VillageLab.back());
  await page.tap('[data-vl="count"][data-n="10"]');

  /* ===== 5. Back to the game; teardown; save isolation ===== */
  ok(await back(page) === 'handled' && !(await page.evaluate(() => window.VillageLab.isOpen())) && /Settings/.test(await page.evaluate(() => document.querySelector('#sheet').textContent)), 'Back on the chooser leaves the lab and returns to Settings (the screen it was opened from)');
  await page.waitForTimeout(300);
  const ra = await page.evaluate(() => window.__labRaf); await page.waitForTimeout(600); const rb = await page.evaluate(() => window.__labRaf);
  ok(rb === ra, 'after leaving, no lab frame loop runs');
  ok(await page.evaluate(() => !document.getElementById('vlab') && !document.getElementById('vlab-style')) && await page.evaluate(ls0 => window.__ls === ls0, ls0), 'after leaving, the lab layer, its styles and all its window/document listeners are gone');
  const afterSnap = await page.evaluate(SNAP);
  ok(afterSnap.keys.join() === before.keys.join() && afterSnap.storage === before.storage && afterSnap.backup === before.backup && afterSnap.hp === before.hp, `the save, all stored game data and the backup code are unchanged by every lab action (${before.keys.length} storage keys compared; HP ${afterSnap.hp}/${before.hp})`);
  ok(await page.evaluate(() => window.__snapmon.S.monsters.length) === 6 && await page.evaluate(() => (window.__snapmon.S.items.trap === 9 && window.__snapmon.S.coins === 4321)), 'no monsters, items or coins were added or used');
  ok(await back(page) === 'handled' && await back(page) === 'armed', 'the normal Back behaviour of the game continues afterwards (Settings closes, then the exit warning)');
  await ctx.close();

  /* ===== 6. 320 px, safe-area insets, fresh empty save, release configuration ===== */
  ({ ctx, page, cdp } = await open({ width: 320, height: 640 }));
  await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; document.documentElement.style.setProperty('--safe-area-inset-top', '32px'); document.documentElement.style.setProperty('--safe-area-inset-bottom', '24px'); window.__snapmon.actions.villageLab(); });
  await page.waitForFunction(() => window.VillageLab && window.VillageLab.isOpen());
  ok(await page.evaluate(() => [...document.querySelectorAll('.vlab-opt, .vlab-chooser .vlab-btn')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.height >= 44; })), '320 px: chooser fits the width, every button is at least 44 px tall');
  await shot(page, 'chooser-320');
  for (const k of ['A', 'B', 'C']) {
    await page.evaluate(k => window.VillageLab.debug.enter(k), k); await page.waitForFunction(k => window.VillageLab.debug.state().renderer === k && window.VillageLab.debug.state().running, k);
    await page.waitForTimeout(500);
    const top = await page.evaluate(() => { const r = [...document.querySelectorAll('.vlab-top .vlab-btn')].map(e => e.getBoundingClientRect()); return { minTop: Math.min(...r.map(x => x.top)), maxRight: Math.max(...r.map(x => x.right)), minH: Math.min(...r.map(x => x.height)) }; });
    ok(top.minTop >= 32 && top.maxRight <= 320.5 && top.minH >= 44, `320 px, ${k}: the top bar stays below the status-bar inset (${top.minTop}px) and inside the screen; 44 px targets`);
    await shot(page, `${k}-exterior-320`);
    await page.evaluate(() => window.VillageLab.debug.scene('cottage')); await waitScene(page, 'cottage'); await page.waitForTimeout(400); await shot(page, `${k}-cottage-320`);
  }
  ok(await page.evaluate(() => window.__snapmon.S.monsters.length === 0 && window.VillageLab.debug.sim().agents.length === 10), 'a brand-new empty save works: the residents are fixtures, not the player\'s monsters');
  // resize (orientation change) keeps the view valid
  await page.setViewportSize({ width: 640, height: 320 }); await page.waitForTimeout(400);
  const rs = await page.evaluate(() => { const c = document.querySelector('#vlabStage canvas'); return { w: c.width, cw: c.clientWidth, running: window.VillageLab.debug.state().running }; });
  ok(rs.running && rs.cw === 640 && rs.w === 1280, `a resize (rotation) re-sizes the canvas and keeps drawing (${rs.w}px backing store)`);
  await ctx.close();

  // release configuration: DEV_TOOLS forced false in game.js; even with the lab scripts loaded by hand and called directly, it refuses
  ({ ctx, page } = await open({ width: 412, height: 870 }, { route: { re: /\/src\/game\.js$/, fn: async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace(/^const DEV_TOOLS = true;$/m, 'const DEV_TOOLS = false;') }); } } }));
  const rel = await page.evaluate(async () => {
    const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true;
    window.__snapmon.actions.settings(); const card = !!document.querySelector('#villageLabCard');
    window.__snapmon.actions.villageLab(); await new Promise(r => setTimeout(r, 300)); const loaded = !!window.VillageLab;
    for (const f of ['model.js', 'px.js', 'adapter.js', 'host.js']) await new Promise(r => { const s = document.createElement('script'); s.src = 'src/village-lab/' + f; s.onload = r; s.onerror = r; document.head.appendChild(s); });
    const forced = window.VillageLab.open({ devOn: () => true, busy: () => false, toast: () => {}, onExit: () => {} });
    return { DEV_TOOLS, card, loaded, forced, open: window.VillageLab.isOpen(), layer: !!document.getElementById('vlab') };
  });
  ok(rel.DEV_TOOLS === false && !rel.card && !rel.loaded && rel.forced === false && !rel.open && !rel.layer, `release configuration (DEV_TOOLS false): no entry, the action loads nothing, and the lab refuses even when its scripts are injected and opened directly with a forced flag (${JSON.stringify(rel)})`);
  await ctx.close();

  ok(pageErrors.length === 0, `no page errors (${pageErrors.slice(0, 3).join(' | ')})`);
  await b.close();
  console.log(errors.length ? `\n${errors.length} FAILED` : '\nall village lab browser checks passed');
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
