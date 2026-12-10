// Combat Laboratory (Phase 4E-1, developer-only) — TECHNICAL VIEW — in headless Chromium with touch input, on the shared game code.
// NOT a phone or Android WebView test (the emulator step and the owner's phone checklist cover those). Covers:
//   • reachable only through Settings → Developer & testing when the tools are unlocked; refused during a battle;
//     refused with DEV_TOOLS forced off even when the lab scripts are injected and opened directly
//   • chooser with synthetic TEST PRESETS; a manual turn by TAP: legal actions (Energy, cooldown, reason), target
//     highlighting, target by tapping the combatant card, Confirm; AI turns; playback with speed + Skip
//   • timeline, Chain Capacity panel, log classes, effect inspection sheet; Prism chain: live budgets, acceleration and
//     compression, "CHAIN ENDED … why"; outcome screen: Restart, New seed, Replay (same fingerprint), Copy diagnostics
//   • the exported replay and the determinism check reproduce the NODE results (same engine, same fingerprints)
//   • layout at 412 / 360 / 320 px: no horizontal overflow, dock inside the viewport, the 15-foe swarm scrolls
//   • hardware Back: sheet → target choice → presets → Settings, never "exit"; teardown leaves no layer/listeners
//   • save isolation: storage and backup code byte-for-byte unchanged by every lab action
// Usage: node tests/e2e-combat-lab.js <index.html URL> <screenshot dir>
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const E = require('../src/pve/index.js'), M = require('../src/combat-lab/model.js'), X = require('../src/combat-lab/expected.js');
const [URL_, outDir0] = process.argv.slice(2);
const URL = URL_ || 'http://localhost:8765/index.html', outDir = path.join(outDir0 || 'shots', 'combat-lab');
fs.mkdirSync(outDir, { recursive: true });
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };

(async () => {
  const b = await chromium.launch();
  const pageErrors = [];
  async function open(vp, opts = {}) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => {
      window.__ls = 0;
      for (const T of [window, document]) { const add = T.addEventListener.bind(T), rem = T.removeEventListener.bind(T); T.addEventListener = (...a) => { window.__ls++; return add(...a); }; T.removeEventListener = (...a) => { window.__ls--; return rem(...a); }; }
    });
    if (opts.route) await ctx.route(opts.route.re, opts.route.fn);
    const page = await ctx.newPage();
    page.on('pageerror', e => pageErrors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });
    await page.goto(URL); await page.waitForFunction(() => window.__snapmon && window.SnapmonNav);
    const cdp = await ctx.newCDPSession(page);
    return { ctx, page, cdp };
  }
  const st = page => page.evaluate(() => window.CombatLab && window.CombatLab.debug.state());
  // 2026-12-10 (V03–V05): target first, then tap an ability twice (prepare, use); a double tap on a monster inspects it
  const dbl = async (page, sel) => { await page.tap(sel); await page.tap(sel); };
  const back = page => page.evaluate(() => window.SnapmonNav.back());
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, name + '.png') });
  const waitIdle = page => page.waitForFunction(() => { const s = window.CombatLab.debug.state(); return s && !s.playing; }, null, { timeout: 30000 });
  const skipAll = async page => { await page.evaluate(() => window.CombatLab.debug.skip()); await waitIdle(page); };
  const SEED = () => {
    const S = freshState(); S.level = 5; S.coins = 1234; S.hunterName = 'Lab Tester'; S.items.trap = 3;
    for (const [obj, r] of [['mug', 'common'], ['teddy', 'legendary'], ['cat', 'rare']]) { const m = createMonster(S, { obj, rarity: r, word: OBJECTS[obj].name }); m.id = 'seed_' + obj; S.monsters.push(m); recordSighting(S, m); }
    S.hp = hunterStats(S).maxHp; window.__snapmon.S = S; saveState(S); render();
  };
  const SNAP = () => {
    const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = localStorage.getItem(k); }
    const strip = s => { const c = JSON.parse(s); delete c.lastTick; delete c.hp; return JSON.stringify(c); };
    const out = {}; for (const k of Object.keys(ls).sort()) out[k] = k === 'snapmon.save.v1' ? strip(ls[k]) : ls[k];
    const code = exportSave(window.__snapmon.S);
    return JSON.stringify({ keys: Object.keys(ls).sort(), out, code: code.length });
  };

  /* ===== 1. entry and gating (412 px) ===== */
  let { ctx, page, cdp } = await open({ width: 412, height: 870 });
  await page.evaluate(SEED);
  await page.evaluate(() => { window.__snapmon.S.settings.devUnlocked = false; window.__snapmon.actions.settings(); });
  ok(!(await page.$('#combatLabCard')) && await page.evaluate(async () => { window.__snapmon.actions.combatLab(); await new Promise(r => setTimeout(r, 200)); return !window.CombatLab && !window.PVE; }), 'locked developer tools: no Combat Laboratory entry; the action loads nothing (no engine, no lab code)');
  await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; saveState(S); window.__snapmon.actions.settings(); });
  ok(/Combat Laboratory \(EXPERIMENTAL\)/.test(await page.textContent('#combatLabCard')), 'Settings → Developer & testing shows "Combat Laboratory (EXPERIMENTAL)"');
  await page.evaluate(() => { closeSheet(); startBattle(createMonster(window.__snapmon.S, { obj: 'mug', rarity: 'common', word: 'mug' })); window.__snapmon.ui.busy = false; window.__snapmon.actions.combatLab(); });
  await page.waitForTimeout(400);
  ok(!(await page.evaluate(() => window.CombatLab && window.CombatLab.isOpen())), 'the lab does not open during a (hunting) battle');
  await page.evaluate(() => { window.__snapmon.ui.battle = null; document.querySelector('#overlay').innerHTML = ''; render(); window.__snapmon.actions.settings(); });
  await page.evaluate(() => persist(true));
  const snap0 = await page.evaluate(SNAP), ls0 = await page.evaluate(() => window.__ls);
  await page.tap('#combatLabCard [data-act="combatLab"]');
  await page.waitForFunction(() => window.CombatLab && window.CombatLab.isOpen(), null, { timeout: 10000 });
  const chooser = await page.evaluate(() => ({ opts: document.querySelectorAll('#clab [data-c="preset"]').length, txt: document.querySelector('#clab').innerText }));
  ok(chooser.opts === 7 && /synthetic test presets/i.test(chooser.txt) && (chooser.txt.match(/TEST PRESET/g) || []).length === 7 && /Nothing here is saved/.test(chooser.txt), 'chooser: 7 presets, each labelled TEST PRESET; synthetic and memory-only nature stated');
  await shot(page, 'chooser-412');
  // 4E-1V: the chooser offers Battle View (default) and Technical View; this test covers the Technical View
  // (tests/e2e-combat-lab-visual.js covers the Battle View on the same engine)
  ok(await page.evaluate(() => window.CombatLab.debug.mode()) === 'battle' && !!(await page.$('#clab [data-c="mode"][data-k="technical"]')), 'chooser: View choice offered, Battle View by default');
  await page.tap('#clab [data-c="mode"][data-k="technical"]');
  ok(await page.evaluate(() => window.CombatLab.debug.mode()) === 'technical', 'chooser: Technical View selected by touch');

  /* ===== 2. a manual turn by touch ===== */
  await page.fill('#clabSeed', '7');
  await page.tap('#clab [data-c="preset"][data-k="basics"]');
  await waitIdle(page);
  let s = await st(page);
  ok(s.screen === 'battle' && s.seed === 7 && s.status === 'decision' && s.request.actor[0] === 'A', `battle starts on seed 7 and waits for the player (${s.request && s.request.actor}/${s.request && s.request.slot})`);
  { const d = await page.evaluate(() => ({ main: !!document.querySelector('#clab .clab-slot[data-slot="main"]'), quick: !!document.querySelector('#clab .clab-slot[data-slot="quick"]'),
      ms: (document.querySelector('#clabSlot-main') || {}).textContent, qs: (document.querySelector('#clabSlot-quick') || {}).textContent, skip: !!document.querySelector('[data-c="skipBonus"]'), end: !!document.querySelector('#clab [data-c="endTurn"]'), txt: document.querySelector('#clabDock').innerText }));
    ok(s.request.slot === 'turn' && d.main && d.quick && d.ms === 'Available' && d.qs === 'Available' && !d.skip && d.end && !/bonus/i.test(d.txt), `one dock with "Main Actions" and "Quick Actions" side by side from the start (both Available); no Skip-bonus step, End turn present (disabled until the Main Action), no "bonus" wording`); }
  const acts = await page.evaluate(() => [...document.querySelectorAll('#clab .clab-act')].map(b => ({ k: b.dataset.k, dis: !!b.dataset.off, txt: b.innerText })));
  ok(acts.length >= 4 && acts.some(a => a.k === 'basic' && /free/.test(a.txt)) && acts.some(a => /Energy/.test(a.txt)) && acts.filter(a => a.dis).every(a => /Energy|recharging|Silenced|No legal target/i.test(a.txt)), 'the dock lists the legal actions with Energy cost; unavailable ones are disabled with the reason');
  // 2026-12-10 (V03–V05, owner-approved): replaces "choose action → highlighted targets → Confirm"
  await page.tap('#clab .clab-act[data-k="basic"]');
  let h0 = await st(page);
  ok(!h0.playing && !h0.prep && /Select a target first/.test(h0.hint) && !h0.request.used.main, 'target first: tapping Basic attack with no selection only says "Select a target first" (nothing prepared or executed)');
  const tg = { hl: await page.evaluate(() => window.CombatLab.debug.options().find(o => o.action === 'basic').targets.map(t => t[0])) };
  ok(tg.hl.length === 2 && tg.hl.every(id => id[0] === 'B') && /Single enemy/.test((await page.evaluate(() => window.CombatLab.debug.state())) && await page.evaluate(() => window.CombatLabModel.brief('basic').header)), `Basic attack: the engine's legal single-enemy targets (${tg.hl}); its concise description says "Single enemy"`);
  await page.tap(`#clab-${tg.hl[1]}`);
  ok((await st(page)).pick === tg.hl[1] && (await page.evaluate(() => window.CombatLab.debug.states())).basic === 'eligible' && await page.evaluate(id => document.getElementById('clab-' + id).classList.contains('cbl-pick'), tg.hl[1]), 'a single tap on the enemy card selects it at once (cyan ⌖); Basic attack turns eligible (yellow)');
  await page.tap('#clab .clab-act[data-k="basic"]');
  ok((await page.evaluate(() => window.CombatLab.debug.states())).basic === 'prep' && /Tap again to use/.test(await page.textContent('#clab .clab-act[data-k="basic"]')) && !(await st(page)).playing, 'the first tap prepares it (green, "Tap again to use"); nothing is executed yet');
  await shot(page, 'target-412');
  await page.tap('#clab .clab-act[data-k="basic"]');
  s = await st(page);
  ok(s.playing && s.beats > 0, `the decision resolves and playback starts (${s.beats} beats)`);
  await page.tap('#clab [data-c="speed"][data-k="4"]');
  ok((await st(page)).speed === 4, 'playback speed 4× can be chosen while playing');
  await shot(page, 'playback-412');
  await page.tap('#clab [data-c="skip"]'); await waitIdle(page);
  const after = await page.evaluate(() => ({ log: [...document.querySelectorAll('#clabLog div')].map(d => d.className.replace(/^cbl-/, '')), tl: document.querySelectorAll('#clabTL span').length, chain: document.querySelector('#clabChain').innerText }));
  ok(after.log.includes('turn') && after.log.includes('attack') && (after.log.includes('hit') || after.log.includes('crit')) && after.log.includes('damage'), 'the log shows turns, attacks, hits and damage as distinct classes');
  ok(after.tl >= 5 && /Team A/.test(after.chain) && /Team B/.test(after.chain), `timeline (${after.tl} upcoming turns) and Chain Capacity panel (both teams) are shown`);
  // inspection sheet + Back (2026-12-10: a DOUBLE tap inspects; a single tap selects)
  await dbl(page, '#clab-B1');
  ok(await page.evaluate(() => !!document.querySelector('#clabSheet') && /Effects/.test(document.querySelector('#clabSheet').innerText) && /Actions/.test(document.querySelector('#clabSheet').innerText)), 'double-tapping a combatant opens its inspection sheet (effects, shields, resources, actions)');
  ok(await back(page) === 'handled' && !(await st(page)).sheet, 'Back closes the sheet');

  /* ===== 2b. flexible order + MANDATORY End Turn by TAPS (D-046, D-050) ===== */
  { await page.evaluate(() => window.CombatLab.debug.start('basics', 7)); await waitIdle(page);
    const dock = () => page.evaluate(() => { const b = k => { const e = document.querySelector(`#clab .clab-act[data-k="${k}"]`); return e ? { dis: !!e.dataset.off, txt: e.innerText } : null; };
      const end = document.querySelector('#clab [data-c="endTurn"]');
      return { ms: (document.querySelector('#clabSlot-main') || {}).textContent, qs: (document.querySelector('#clabSlot-quick') || {}).textContent, end: !!end, endOn: !!end && !end.disabled, bar: (document.querySelector('#clabTurnbar') || {}).textContent || '',
        heavy: b('lab.heavy'), strike: b('lab.strike'), jab: b('lab.jab'), spark: b('lab.spark'), basic: b('basic'), quickVisible: !!document.querySelector('#clab .clab-slot[data-slot="quick"]') }; });
    const energy = id => page.evaluate(id => window.CombatLab.debug.view().actors.find(a => a.id === id).energy, id);
    const tapAct = async (k, tgt) => { // 2026-12-10: select the target (if the action has one), then tap the ability twice
      const o = await page.evaluate(k => window.CombatLab.debug.options().find(x => x.action === k), k);
      if (o.targets.length && o.targets[0].length === 1) { const t = tgt && o.targets.some(v => v[0] === tgt) ? tgt : o.targets[0][0];
        if ((await st(page)).pick !== t) { await page.evaluate(id => document.getElementById('clab-' + id).scrollIntoView({ block: 'center' }), t); await page.tap('#clab-' + t); } }
      await page.tap(`#clab .clab-act[data-k="${k}"]`); await page.tap(`#clab .clab-act[data-k="${k}"]`); await skipAll(page);
    };
    const tapEnd = async () => { await page.tap('#clab [data-c="endTurn"]'); await skipAll(page); };
    const fresh = (x, id) => x.status === 'decision' && x.request.actor === id && !x.request.used.main && !x.request.used.quick;
    const toActor = async id => { for (let i = 0; i < 30; i++) { const x = await st(page); if (x.status !== 'decision' || fresh(x, id)) return x; if (x.request.used.main) await tapEnd(); else await tapAct('basic'); } return st(page); };
    let x = await toActor('A1'); const t1 = x.request.t; let d = await dock();
    ok(await energy('A1') === 5 && d.end && !d.endOn && /select a target/.test(d.bar) && /^Striker/.test(d.bar), 'turn 1: End turn is visible but DISABLED before the Main Action; the turn bar names the combatant (2026-12-10: and says to select a target first)');
    await tapAct('lab.heavy', 'B1');
    x = await st(page); d = await dock();
    ok(x.request.actor === 'A1' && x.request.t === t1 && x.request.complete && d.endOn && /turn complete/.test(d.bar) && await energy('A1') === 0, 'Main heavy → Energy 0, no Quick Action affordable → the turn does NOT advance: "turn complete", End turn enabled (D-050)');
    await page.waitForTimeout(1500);
    ok((await st(page)).request.t === t1 && (await st(page)).request.actor === 'A1', 'waiting 1.5 s changes nothing: still A1 at the same time (no simulated progress while waiting)');
    await shot(page, 'turn-complete-412');
    await tapEnd();
    x = await toActor('A2'); const tA2 = x.request.t;
    await tapAct('basic', 'B1'); d = await dock();
    ok(d.qs === 'Available' && d.endOn, 'Sweeper: Main first → Quick Actions still Available, End turn enabled');
    await tapAct('lab.jab', 'B1'); x = await st(page); d = await dock();
    ok(x.request.actor === 'A2' && x.request.t === tA2 && x.request.complete && d.endOn && d.ms === 'Used this turn' && d.qs === 'Used this turn', 'Main → Quick: both slots used → the turn waits for End turn (both categories stay visible as used)');
    await tapEnd();
    x = await toActor('A1'); const t2 = x.request.t; d = await dock();
    ok(await energy('A1') === 1 && d.strike.dis && /not enough Energy/i.test(d.strike.txt) && !d.spark.dis && !d.endOn, `turn 2 (t=${t2 / 1000}): Energy 1 → strike unavailable (not enough Energy); Quick spark available; End turn disabled`);
    await tapAct('lab.spark');
    d = await dock(); x = await st(page);
    ok(x.request.actor === 'A1' && x.request.t === t2 && d.qs === 'Used this turn' && d.quickVisible && d.spark.dis && /used this turn/.test(d.spark.txt) && !d.strike.dis && !d.endOn, 'Quick first: spark +2 → Energy 2 → strike ENABLED; Quick shown as used; End turn still disabled (Main required)');
    await shot(page, 'quick-first-412');
    await tapAct('lab.strike', 'B1');
    x = await st(page); d = await dock();
    ok(x.request.actor === 'A1' && x.request.t === t2 && x.request.complete && d.endOn, 'Quick → Main: both used → waits for End turn');
    await tapEnd();
    x = await toActor('A1'); const t3 = x.request.t;
    await tapAct('basic', 'B1');
    d = await dock(); x = await st(page);
    ok(x.request.t === t3 && d.ms === 'Used this turn' && d.basic.dis && d.heavy.dis && /used this turn/.test(d.heavy.txt) && d.qs === 'Available' && d.endOn && await energy('A1') === 3, 'Main first: basic +2 → Energy 3; Main shown as used, Quick still Available, End turn enabled');
    await shot(page, 'main-first-412');
    await tapEnd();
    x = await st(page);
    ok(!(x.request.actor === 'A1' && x.request.t === t3) && await energy('A1') === 3, 'End turn: the turn ends with the Quick Action unused; Energy 3 is kept');
    const logs = await page.evaluate(() => window.CombatLab.debug.logTail(600));
    const logTxt = logs.map(l => l.text).join('\n');
    ok(/uses Quick Action Spark/.test(logTxt) && /uses Main Action Strike/.test(logTxt) && /presses End Turn \(Quick Action not used\)/.test(logTxt) && !/bonus/i.test(logTxt), 'the log names Main and Quick Actions and End Turn; no "bonus" wording');
    ok(logs.some(l => l.cls === 'turnhdr' && /TURN START/.test(l.text)) && logs.some(l => l.cls === 'turnend' && /turn over/.test(l.text)), 'the log separates turns: "▶ … TURN START" and "■ … turn over" lines');
    const dom = await page.evaluate(() => ({ hdr: document.querySelectorAll('#clabLog .cbl-turnhdr').length, end: document.querySelectorAll('#clabLog .cbl-turnend').length }));
    ok(dom.hdr > 0 && dom.end > 0, `turn separators are rendered as distinct log rows (${dom.hdr} starts, ${dom.end} ends)`); }

  /* ===== 2c. playback: slower pace, segments, End turn disabled while playing, Skip stops at the player's state ===== */
  { const P = await page.evaluate(() => window.CombatLabModel.PACE);
    ok(P.base === 1040 && P.fast === 340 && JSON.stringify(P.speeds) === '[0.5,1,2,4]', 'default pacing halved (520 → 1040 ms, 170 → 340 ms); speeds 0.5× / 1× / 2× / 4×');
    await page.evaluate(() => window.CombatLab.debug.start('basics', 11)); await waitIdle(page);
    let x = await st(page); while (x.request.actor[0] !== 'A' || x.request.used.main) { await page.evaluate(() => { const D = window.CombatLab.debug, r = D.state().request, v = D.view(); D.decide(r.used.main ? { end: true } : { action: 'basic', targets: [v.actors.find(a => a.side === 'B' && a.alive).id] }); }); await page.evaluate(() => window.CombatLab.debug.skip()); await waitIdle(page); x = await st(page); }
    const me = x.request.actor, t0 = x.request.t;
    await page.evaluate(() => { const D = window.CombatLab.debug, r = D.state().request, v = D.view(); D.decide({ action: 'basic', targets: [v.actors.find(a => a.side === 'B' && a.alive).id] }); });
    const p1 = await page.evaluate(() => ({ playing: window.CombatLab.debug.state().playing, end: (b => b && b.disabled)(document.querySelector('#clab [data-c="endTurn"]')), half: !!document.querySelector('#clab [data-c="speed"][data-k="0.5"]') }));
    ok(p1.playing && p1.end === true && p1.half, 'while the own action plays back, End turn is shown DISABLED; a 0.5× option exists');
    await page.tap('#clab [data-c="skip"]'); await waitIdle(page);
    x = await st(page);
    ok(x.request.actor === me && x.request.t === t0 && x.request.used.main, 'Skip resolves to the player\'s own completed action state (same combatant, same time), not the next combatant');
    await page.tap('#clab [data-c="endTurn"]');
    const segs = await page.evaluate(() => window.CombatLab.debug.segments());
    const mid = await page.evaluate(() => ({ cur: window.CombatLab.debug.curActor(), bar: (document.querySelector('#clabTurnbar') || {}).textContent }));
    ok(segs >= 1 && /turn|Resolving|action|acts/i.test(mid.bar), `after End turn the following turns play in ${segs} segment(s) with a turn bar ("${mid.bar}")`);
    await page.evaluate(() => window.CombatLab.debug.skip()); await waitIdle(page); }

  /* ===== 2d. effective stats, readable names, grouped timeline ===== */
  { await page.evaluate(() => window.CombatLab.debug.start('basics', 7)); await waitIdle(page);
    let x = await st(page); while (!(x.request.actor === 'A2' && !x.request.used.main)) { await page.evaluate(() => { const D = window.CombatLab.debug, r = D.state().request, v = D.view(); D.decide(r.used.main ? { end: true } : { action: 'basic', targets: [v.actors.find(a => a.side === 'B' && a.alive).id] }); }); await page.evaluate(() => window.CombatLab.debug.skip()); await waitIdle(page); x = await st(page); }
    await page.tap('#clab-A2'); await page.tap('#clab .clab-act[data-k="lab.sharpen"]'); await page.tap('#clab .clab-act[data-k="lab.sharpen"]'); await skipAll(page); // self: select A2 itself
    await page.waitForTimeout(350); await dbl(page, '#clab-A2');
    const sh = await page.evaluate(() => ({ stats: document.querySelector('#clabStats').innerText, txt: document.querySelector('#clabSheet').innerText }));
    ok(/Attack 125 \(\+25; base 100\)/.test(sh.stats) && /Speed 100/.test(sh.stats), `inspection shows effective Attack with base and modifier: "${sh.stats.split('\n')[0]}"`);
    ok(/Strength/.test(sh.txt) && !/\bstrength\b/.test(sh.txt.replace(/Strength/g, '')) && /not seconds/.test(sh.txt) && /ends t=/.test(sh.txt), 'effects use readable names (Strength), explain simulated time and show the end time');
    await shot(page, 'inspect-effective-412'); await back(page);
    const tl = await page.evaluate(() => [...document.querySelectorAll('#clabTL .clab-tlg')].map(g => ({ label: g.querySelector('small').textContent, n: g.querySelectorAll('span').length, now: g.classList.contains('cbl-nowg') })));
    ok(tl.length >= 3 && tl.every(g => /t=/.test(g.label) && g.n >= 1) && tl.some(g => g.n >= 2) && tl[0].now, `timeline grouped by timestamp (${tl.map(g => g.label + '×' + g.n).join(' | ')}); the current turn group is marked`);
    ok(tl.some(g => /tie: [AB] first/.test(g.label)), 'a same-time group shows its seeded tie priority'); }

  /* ===== 2e. hold-to-read tooltips: four quadrants anchored at the finger, release dismisses, no accidental action ===== */
  { const hold = async (sel, dx = 0.5, dy = 0.5, ms = 700) => {
      const r = await page.evaluate(s => { const e = document.querySelector(s); e.scrollIntoView({ block: 'nearest' }); return e.getBoundingClientRect().toJSON(); }, sel);
      const p = { x: Math.round(r.x + r.width * dx), y: Math.round(r.y + r.height * dy) };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
      await page.waitForTimeout(ms); const t = await page.evaluate(() => window.CombatLab.debug.tip());
      return { p, t };
    };
    const release = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // short tap still selects (no tooltip)
    let x = await st(page); const sel0 = x.sel;
    const off = await page.evaluate(() => { const b = [...document.querySelectorAll('#clab .clab-act')].find(e => e.dataset.off); return b ? b.dataset.k : null; });
    const live = await page.evaluate(() => { const b = [...document.querySelectorAll('#clab .clab-act')].find(e => !e.dataset.off); return b.dataset.k; });
    let h = await hold(`#clab .clab-act[data-k="${live}"]`, 0.85, 0.5);
    await shot(page, 'tooltip-action-412');
    const vis = h.t.visible, last = h.t.last; await release(); await page.waitForTimeout(150);
    const after = await page.evaluate(() => ({ tip: window.CombatLab.debug.tip(), sel: window.CombatLab.debug.state().sel, playing: window.CombatLab.debug.state().playing }));
    ok(vis && last && Math.abs((last.quadrant.startsWith('lower') ? last.top + last.h : last.top) - h.p.y) <= 1, `long-press on an action shows its window anchored at the finger (${last && last.quadrant})`);
    ok(!after.tip.visible && !after.sel && !after.playing, 'releasing the finger hides it immediately; the swallowed click selects or executes nothing');
    if (off) { h = await hold(`#clab .clab-act[data-k="${off}"]`); const okOff = h.t.visible; const txt = await page.evaluate(() => (document.querySelector('#clabTip') || {}).innerText || ''); await release();
      ok(okOff && /Unavailable now/.test(txt), 'an unavailable (disabled) action is still inspectable and says why'); }
    // four quadrants: synthetic anchors via a hidden probe target in each corner region
    const W = await page.evaluate(() => innerWidth), H = await page.evaluate(() => innerHeight), quads = {};
    for (const [qx, qy] of [[0.2, 0.25], [0.8, 0.25], [0.2, 0.8], [0.8, 0.8]]) {
      await page.evaluate(([qx, qy]) => { let p = document.getElementById('tipProbe'); if (!p) { p = document.createElement('span'); p.id = 'tipProbe'; p.setAttribute('data-tip', 'stat:A1:attack'); p.style.cssText = 'position:fixed;width:40px;height:40px;z-index:70;background:transparent'; document.getElementById('clab').appendChild(p); }
        p.style.left = (innerWidth * qx - 20) + 'px'; p.style.top = (innerHeight * qy - 20) + 'px'; }, [qx, qy]);
      h = await hold('#tipProbe'); const L2 = h.t.last, R = h.t.rect; if (qx === 0.8 && qy === 0.8) await shot(page, 'tooltip-lower-right-412'); await release(); await page.waitForTimeout(100);
      const inside = R && R.left >= 0 && R.top >= 0 && R.right <= W && R.bottom <= H;
      const corner = L2.quadrant === 'upper-left' ? [R.left, R.top] : L2.quadrant === 'upper-right' ? [R.right, R.top] : L2.quadrant === 'lower-left' ? [R.left, R.bottom] : [R.right, R.bottom];
      quads[L2.quadrant] = inside && Math.abs(corner[0] - h.p.x) <= 1.5 && Math.abs(corner[1] - h.p.y) <= 1.5;
    }
    ok(['upper-left', 'upper-right', 'lower-left', 'lower-right'].every(q => quads[q]), `all four quadrants: the window's matching corner sits exactly at the finger and the window extends away from it, inside the screen (${JSON.stringify(quads)})`);
    // edge: a press at the very bottom-right corner is clamped inside the usable screen
    await page.evaluate(() => { const p = document.getElementById('tipProbe'); p.style.left = (innerWidth - 42) + 'px'; p.style.top = (innerHeight - 42) + 'px'; });
    h = await hold('#tipProbe', 0.9, 0.9); await release();
    ok(h.t.rect && h.t.rect.left >= 0 && h.t.rect.top >= 0 && h.t.rect.right <= W && h.t.rect.bottom <= H, 'a press at the screen corner keeps the window fully inside the screen');
    // a drag before recognition cancels (scrolling works)
    await page.evaluate(() => { const p = document.getElementById('tipProbe'); p.style.left = '100px'; p.style.top = (innerHeight / 2) + 'px'; });
    const pr = await page.evaluate(() => document.getElementById('tipProbe').getBoundingClientRect().toJSON());
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pr.x + 10, y: pr.y + 10, id: 1 }] });
    for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pr.x + 10, y: pr.y + 10 - i * 8, id: 1 }] });
    await page.waitForTimeout(700); const dr = await page.evaluate(() => window.CombatLab.debug.tip()); await release();
    ok(!dr.visible && !dr.pending, 'moving the finger before the hold is recognised cancels the window (normal scrolling)');
    // touch cancellation hides
    h = await hold('#tipProbe'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await page.waitForTimeout(100);
    ok(h.t.visible && !(await page.evaluate(() => window.CombatLab.debug.tip())).visible, 'touch cancellation hides the window');
    await page.evaluate(() => document.getElementById('tipProbe').remove()); }

  /* ===== 3. statuses, Prism chain, determinism against Node ===== */
  await page.evaluate(() => window.CombatLab.debug.start('dot', 5)); await waitIdle(page);
  let guard = 0;
  while ((await st(page)).status === 'decision' && guard++ < 6) {
    const r = await st(page);
    await page.evaluate(r => { const v = window.CombatLab.debug.view(); const tgt = v.actors.find(a => a.side === 'B' && a.alive).id;
      window.CombatLab.debug.decide(r.request.used.main ? { end: true } : r.request.actor === 'A1' ? { action: 'lab.venom', targets: [tgt] } : { action: 'lab.zap', targets: [tgt] }); }, r);
    await skipAll(page);
  }
  await dbl(page, '#clab-B1');
  const insp = await page.evaluate(() => document.querySelector('#clabSheet').innerText);
  ok(/Poison/.test(insp) && /cycles? left \(ends t=/.test(insp) && /Prism|Alchemist|Warden/.test(insp) && /Remaining BASE damage|remaining BASE damage/.test(insp), 'inspection shows Poison/Shock (readable names) with remaining duration in cycles (2026-12-10), end time, its source and the exact remaining base damage');
  await shot(page, 'inspect-412'); await back(page);

  // Prism Circuit: mark, heal to full, strike → a long chain with live budgets, acceleration, compression and the end reason
  await page.evaluate(() => window.CombatLab.debug.start('prism', 1)); await waitIdle(page);
  let sawLive = false, sawCompressed = false, endLine = null; guard = 0;
  while ((await st(page)).status === 'decision' && guard++ < 120 && !endLine) {
    await page.evaluate(() => { const D = window.CombatLab.debug, r = D.state().request, v = D.view(), me = v.actors.find(a => a.id === r.actor);
      if (r.used && r.used.main) return D.decide({ end: true });
      if (r.actor !== 'A1') return D.decide({ action: 'basic', targets: [v.actors.find(a => a.side === 'B' && a.alive).id] });
      const mk = v.actors.find(a => a.side === 'B' && a.alive && a.effects.some(e => e.kind === 'hunt'));
      if (me.hp < me.maxHp) return D.decide({ action: 'lab.mend', targets: ['A1'] });
      return D.decide(mk ? { action: 'lab.strike', targets: [mk.id] } : { action: 'lab.hunt', targets: [v.actors.find(a => a.side === 'B' && a.alive).id] }); });
    for (let i = 0; i < 400; i++) { const x = await page.evaluate(() => ({ live: !!document.querySelector('#clabChain.cbl-live'), s: window.CombatLab.debug.state(), log: window.CombatLab.debug.logTail(400).map(l => l.text) }));
      if (x.live) sawLive = true; if (x.log.some(t => /more reactions \(compressed/.test(t))) sawCompressed = true;
      const e = x.log.find(t => /^CHAIN ENDED after (\d+)/.test(t) && +t.match(/after (\d+)/)[1] >= 15); if (e) endLine = e;
      if (!x.s.playing) break; if (sawLive && i === 3) await shot(page, 'chain-live-412'); await page.waitForTimeout(60); }
  }
  ok(sawLive, 'during the reaction chain the Chain Capacity panel is live (budgets and chain length update)');
  ok(sawCompressed && !!endLine && /ran out of Chain Capacity/.test(endLine), `a long chain is compressed after 10 reactions and the log says why it ended: "${endLine}"`);

  // determinism check in the browser = Node results
  await page.evaluate(() => window.CombatLab.back()); // to presets
  await page.tap('#clab [data-c="determinism"]');
  await page.waitForFunction(() => /MATCH|MISMATCH/.test((document.querySelector('#clabSheet') || {}).innerText || ''), null, { timeout: 60000 });
  const det = await page.evaluate(() => window.CombatLab.debug.determinism());
  ok(det.matches === det.total && det.total === X.cases.length && det.digest === X.digest && det.replayOk, `determinism check in Chromium: ${det.matches}/${det.total} battles give the Node fingerprints (digest ${det.digest})`);
  await shot(page, 'determinism-412'); await back(page);

  /* ===== 4. full battle, outcome actions, replay, export → Node ===== */
  await page.evaluate(() => window.CombatLab.debug.start('boss', 3)); await waitIdle(page);
  await page.tap('#clab [data-c="menu"]'); await page.tap('#clab [data-c="autoA"]');
  for (let i = 0; i < 40 && ((await st(page)).status !== 'ended' || (await st(page)).playing); i++) await skipAll(page);
  s = await st(page);
  const endTxt = await page.textContent('#clabDock');
  ok(s.status === 'ended' && /Restart/.test(endTxt) && /New seed/.test(endTxt) && /Replay/.test(endTxt) && /Copy diagnostics/.test(endTxt), 'auto-play finishes the battle; the outcome dock offers Restart, New seed, Replay and Copy diagnostics');
  await shot(page, 'outcome-412');
  const fp1 = await page.evaluate(() => window.CombatLab.debug.fingerprint()), rec1 = await page.evaluate(() => window.CombatLab.debug.record());
  const node = E.sim.replay(rec1, M.profile());
  ok(node.ok && node.fingerprint === fp1, `the browser battle's replay record reproduces the same fingerprint in Node (${fp1})`);
  await page.tap('#clab [data-c="replay"]'); for (let i = 0; i < 40 && ((await st(page)).status !== 'ended' || (await st(page)).playing); i++) await skipAll(page);
  ok(await page.evaluate(() => window.CombatLab.debug.fingerprint()) === fp1 && /REPLAY/.test(await page.textContent('#clabSub')), 'Replay re-runs the recorded decisions to the same fingerprint');
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.tap('#clab [data-c="export"]');
  const exported = JSON.parse(await page.evaluate(() => document.querySelector('#clabCopyBox').value));
  ok(exported.diagnostics.synthetic && exported.diagnostics.fingerprint === fp1 && E.sim.replay(exported.replay, M.profile()).ok, 'Copy diagnostics: compact diagnostics + replay record; the copied replay verifies in Node');
  await back(page);
  await page.tap('#clab [data-c="restart"]'); await waitIdle(page);
  ok((await st(page)).seed === 3 && (await st(page)).preset === 'boss', 'Restart keeps the preset and the seed');
  await page.tap('#clab [data-c="menu"]'); await page.tap('#clab [data-c="newseed"]'); await waitIdle(page);
  ok((await st(page)).seed !== 3, 'New seed starts a different seed');

  /* ===== 5. Back order, teardown, save isolation ===== */
  await page.evaluate(() => window.CombatLab.debug.start('basics', 9)); await waitIdle(page);
  await page.tap('#clab-B1'); await page.tap('#clab .clab-act[data-k="basic"]'); // a PREPARED action (2026-12-10: replaces the pending target choice)
  const b0 = (await st(page)).prep;
  const b1 = await back(page), s1 = await st(page);
  const b2 = await back(page), s2 = await st(page);
  const b3 = await back(page);
  ok(b0 && b1 === 'handled' && !s1.prep && s1.pick === 'B1' && s1.screen === 'battle' && b2 === 'handled' && s2.screen === 'chooser' && b3 === 'handled' && !(await page.evaluate(() => window.CombatLab.isOpen())), 'Back: prepared action (cancelled, the selection stays) → battle → presets → leaves the lab (never "exit")');
  ok(await page.evaluate(() => !!document.querySelector('#sheet').innerHTML), 'leaving the lab returns to Settings');
  ok(await page.evaluate(() => !document.getElementById('clab') && !document.getElementById('clab-style')) && await page.evaluate(() => window.__ls) === ls0, 'teardown: no lab layer, no lab style, no leftover window/document listeners');
  { const snap1 = await page.evaluate(SNAP); const A = JSON.parse(snap0), B = JSON.parse(snap1);
    const diff = Object.keys(Object.assign({}, A.out, B.out)).filter(k => A.out[k] !== B.out[k]);
    ok(snap1 === snap0, 'save isolation: storage and backup code unchanged by every lab action' + (diff.length ? ' — differs: ' + diff.join(', ') + ' ' + (diff[0] ? JSON.stringify([String(A.out[diff[0]]).slice(0, 300), String(B.out[diff[0]]).slice(0, 300)]) : '') : '')); }
  await ctx.close();

  /* ===== 6. layout: 360 and 320 px, swarm ===== */
  for (const vp of [{ width: 360, height: 740 }, { width: 320, height: 568 }]) {
    ({ ctx, page } = await open(vp));
    await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; window.__snapmon.actions.settings(); });
    await page.tap('#combatLabCard [data-act="combatLab"]'); await page.waitForFunction(() => window.CombatLab && window.CombatLab.isOpen());
    await page.evaluate(() => { window.CombatLab.debug.setMode('technical'); window.CombatLab.debug.start('swarm', 2); }); await waitIdle(page);
    const lay = await page.evaluate(() => { const root = document.getElementById('clab'), main = document.getElementById('clabMain'), dock = document.getElementById('clabDock').getBoundingClientRect();
      const over = [...root.querySelectorAll('*')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) && !el.closest('.clab-tl'); }).map(el => el.className).slice(0, 5);
      main.scrollTop = 10000; const scrolled = main.scrollTop;
      return { over, dockIn: dock.bottom <= innerHeight + 1 && dock.top >= 0, dense: document.getElementById('clabB').classList.contains('cbl-dense'), foes: document.querySelectorAll('#clabB .clab-c').length, scrolled, docW: document.documentElement.scrollWidth };
    });
    ok(lay.over.length === 0 && lay.docW <= vp.width, `${vp.width} px: nothing overflows horizontally (${JSON.stringify(lay.over)})`);
    ok(lay.dockIn && lay.dense && lay.foes === 15 && lay.scrolled > 0, `${vp.width} px: the action dock stays in the viewport; 15 foes in a dense grid; the battle area scrolls`);
    await shot(page, `swarm-${vp.width}`);
    const tgts = await page.evaluate(() => window.CombatLab.debug.options().find(o => o.action === 'lab.strike').targets.map(t => t[0]));
    await page.evaluate(id => document.getElementById('clab-' + id).scrollIntoView(), tgts[tgts.length - 1]);
    await page.tap('#clab-' + tgts[tgts.length - 1]);
    ok((await st(page)).pick === tgts[tgts.length - 1] && (await page.evaluate(() => window.CombatLab.debug.states()))['lab.strike'] === 'eligible', `${vp.width} px: the last of 15 foes can be scrolled to and tapped as the target (Strike becomes eligible)`);
    await shot(page, `swarm-target-${vp.width}`);
    await ctx.close();
  }

  /* ===== 7. release configuration ===== */
  ({ ctx, page } = await open({ width: 412, height: 870 }, { route: { re: /\/src\/game\.js$/, fn: async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace(/^const DEV_TOOLS = true;$/m, 'const DEV_TOOLS = false;') }); } } }));
  const rel = await page.evaluate(async () => {
    const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true;
    window.__snapmon.actions.settings(); const card = !!document.querySelector('#combatLabCard');
    window.__snapmon.actions.combatLab(); await new Promise(r => setTimeout(r, 300)); const loaded = !!window.CombatLab;
    for (const f of ['pve/core.js', 'pve/profile.js', 'pve/damage.js', 'pve/actions.js', 'pve/effects.js', 'pve/ops.js', 'pve/chain.js', 'pve/passives.js', 'pve/battle.js', 'pve/sim.js', 'pve/scenarios.js', 'pve/profile-p0.js', 'combat-lab/model.js', 'combat-lab/expected.js', 'combat-lab/host.js'])
      await new Promise(r => { const s = document.createElement('script'); s.src = 'src/' + f; s.onload = r; s.onerror = r; document.head.appendChild(s); });
    const forced = window.CombatLab.open({ devOn: () => true, busy: () => false, toast: () => {}, onExit: () => {} });
    return { DEV_TOOLS, card, loaded, forced, open: window.CombatLab.isOpen(), layer: !!document.getElementById('clab') };
  });
  ok(rel.DEV_TOOLS === false && !rel.card && !rel.loaded && rel.forced === false && !rel.open && !rel.layer, `release configuration (DEV_TOOLS false): no entry, nothing loads, and the lab refuses even when injected and opened directly (${JSON.stringify(rel)})`);
  await ctx.close();

  ok(pageErrors.length === 0, 'no page errors' + (pageErrors.length ? ': ' + pageErrors.slice(0, 5).join(' | ') : ''));
  await b.close();
  console.log(errors.length ? `\n${errors.length} Combat Laboratory browser check(s) FAILED` : '\nall Combat Laboratory browser checks passed');
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
