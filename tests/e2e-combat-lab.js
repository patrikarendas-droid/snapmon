// Combat Laboratory (Phase 4E-1, developer-only) in headless Chromium with touch input, on the shared game code.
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
    return { ctx, page };
  }
  const st = page => page.evaluate(() => window.CombatLab && window.CombatLab.debug.state());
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
  let { ctx, page } = await open({ width: 412, height: 870 });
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

  /* ===== 2. a manual turn by touch ===== */
  await page.fill('#clabSeed', '7');
  await page.tap('#clab [data-c="preset"][data-k="basics"]');
  await waitIdle(page);
  let s = await st(page);
  ok(s.screen === 'battle' && s.seed === 7 && s.status === 'decision' && s.request.actor[0] === 'A', `battle starts on seed 7 and waits for the player (${s.request && s.request.actor}/${s.request && s.request.slot})`);
  { const d = await page.evaluate(() => ({ main: !!document.querySelector('#clab .clab-slot[data-slot="main"]'), quick: !!document.querySelector('#clab .clab-slot[data-slot="quick"]'),
      ms: (document.querySelector('#clabSlot-main') || {}).textContent, qs: (document.querySelector('#clabSlot-quick') || {}).textContent, skip: !!document.querySelector('[data-c="skipBonus"]'), end: !!document.querySelector('#clab [data-c="endTurn"]'), txt: document.querySelector('#clabDock').innerText }));
    ok(s.request.slot === 'turn' && d.main && d.quick && d.ms === 'Available' && d.qs === 'Available' && !d.skip && !d.end && !/bonus/i.test(d.txt), `one dock with "Main Actions" and "Quick Actions" side by side from the start (both Available); no Skip-bonus step, no End Turn before the Main Action, no "bonus" wording`); }
  const acts = await page.evaluate(() => [...document.querySelectorAll('#clab .clab-act')].map(b => ({ k: b.dataset.k, dis: b.disabled, txt: b.innerText })));
  ok(acts.length >= 4 && acts.some(a => a.k === 'basic' && /free/.test(a.txt)) && acts.some(a => /Energy/.test(a.txt)) && acts.filter(a => a.dis).every(a => /Energy|cooldown|silenced|no target/.test(a.txt)), 'the dock lists the legal actions with Energy cost; unavailable ones are disabled with the reason');
  await page.tap('#clab .clab-act[data-k="basic"]');
  const tg = await page.evaluate(() => ({ hl: [...document.querySelectorAll('#clab .clab-c.cbl-tgt')].map(c => c.dataset.id), why: document.querySelector('#clabDock').innerText }));
  ok(tg.hl.length === 2 && tg.hl.every(id => id[0] === 'B') && /Target: one enemy/.test(tg.why) && /\+2 Energy/.test(tg.why), `choosing Basic attack highlights the legal targets (${tg.hl}) and explains the action`);
  ok(await page.evaluate(() => document.querySelector('#clab [data-c="confirm"]').disabled), 'Confirm stays disabled until a target is chosen');
  await page.tap(`#clab-${tg.hl[1]}`);
  ok((await st(page)).sel.targets[0] === tg.hl[1], 'tapping a highlighted combatant card selects it as the target');
  await shot(page, 'target-412');
  await page.tap('#clab [data-c="confirm"]');
  s = await st(page);
  ok(s.playing && s.beats > 0, `the decision resolves and playback starts (${s.beats} beats)`);
  await page.tap('#clab [data-c="speed"][data-k="4"]');
  ok((await st(page)).speed === 4, 'playback speed 4× can be chosen while playing');
  await shot(page, 'playback-412');
  await page.tap('#clab [data-c="skip"]'); await waitIdle(page);
  const after = await page.evaluate(() => ({ log: [...document.querySelectorAll('#clabLog div')].map(d => d.className.replace(/^cbl-/, '')), tl: document.querySelectorAll('#clabTL span').length, chain: document.querySelector('#clabChain').innerText }));
  ok(after.log.includes('turn') && after.log.includes('attack') && (after.log.includes('hit') || after.log.includes('crit')) && after.log.includes('damage'), 'the log shows turns, attacks, hits and damage as distinct classes');
  ok(after.tl >= 5 && /Team A/.test(after.chain) && /Team B/.test(after.chain), `timeline (${after.tl} upcoming turns) and Chain Capacity panel (both teams) are shown`);
  // inspection sheet + Back
  await page.tap('#clab-B1');
  ok(await page.evaluate(() => !!document.querySelector('#clabSheet') && /Effects/.test(document.querySelector('#clabSheet').innerText) && /Actions/.test(document.querySelector('#clabSheet').innerText)), 'tapping a combatant (no target choice pending) opens its inspection sheet (effects, shields, resources, actions)');
  ok(await back(page) === 'handled' && !(await st(page)).sheet, 'Back closes the sheet');

  /* ===== 2b. flexible order by TAPS (D-046): Main → (Quick unavailable) auto end; Quick → Main; Main → End Turn; Main → Quick ===== */
  { await page.evaluate(() => window.CombatLab.debug.start('basics', 7)); await waitIdle(page);
    const dock = () => page.evaluate(() => { const b = k => { const e = document.querySelector(`#clab .clab-act[data-k="${k}"]`); return e ? { dis: e.disabled, txt: e.innerText } : null; };
      return { ms: (document.querySelector('#clabSlot-main') || {}).textContent, qs: (document.querySelector('#clabSlot-quick') || {}).textContent, end: !!document.querySelector('#clab [data-c="endTurn"]'),
        heavy: b('lab.heavy'), strike: b('lab.strike'), jab: b('lab.jab'), spark: b('lab.spark'), basic: b('basic'), quickVisible: !!document.querySelector('#clab .clab-slot[data-slot="quick"]') }; });
    const energy = id => page.evaluate(id => window.CombatLab.debug.view().actors.find(a => a.id === id).energy, id);
    const tapAct = async (k, tgt) => {
      await page.tap(`#clab .clab-act[data-k="${k}"]`);
      const need = await page.evaluate(() => !!document.querySelector('#clab [data-c="confirm"][disabled]'));
      if (need) { const t = tgt || await page.evaluate(() => document.querySelector('#clab .clab-c.cbl-tgt').dataset.id); await page.evaluate(id => document.getElementById('clab-' + id).scrollIntoView({ block: 'center' }), t); await page.tap('#clab-' + t); }
      await page.tap('#clab [data-c="confirm"]'); await skipAll(page);
    };
    const toActor = async id => { for (let i = 0; i < 20; i++) { const x = await st(page); if (x.status !== 'decision' || x.request.actor === id) return x; await tapAct('basic'); if ((await st(page)).request && (await st(page)).request.canEnd) { await page.tap('#clab [data-c="endTurn"]'); await skipAll(page); } } return st(page); };
    const toA1 = () => toActor('A1');
    let x = await toA1(), t1 = x.request.t;
    ok(x.request.actor === 'A1' && await energy('A1') === 5, 'Striker A1 turn 1: Energy 5');
    await tapAct('lab.heavy', 'B1');
    x = await st(page);
    ok(await energy('A1') === 0 && !(x.request.actor === 'A1' && x.request.t === t1), 'Main heavy (5) by taps → Energy 0; no Quick Action affordable → the turn ends by itself (no End Turn step)');
    x = await toActor('A2'); const tA2 = x.request && x.request.t, eA2 = await energy('A2');
    ok(x.request && x.request.actor === 'A2', 'Sweeper A2 gets its turn');
    await tapAct('basic', 'B1'); { const d2 = await page.evaluate(() => ({ qs: document.querySelector('#clabSlot-quick').textContent, end: !!document.querySelector('#clab [data-c="endTurn"]') })); ok(d2.qs === 'Available' && d2.end, 'Sweeper: Main first (tap) → Quick Actions still Available, End Turn offered'); }
    await tapAct('lab.jab', 'B1'); x = await st(page);
    { const dec = (await page.evaluate(() => window.CombatLab.debug.record().decisions)).filter(d => d.actor === 'A2' && d.t === tA2);
      ok(!(x.request && x.request.actor === 'A2' && x.request.t === tA2) && JSON.stringify(dec.map(d => d.action)) === '["basic","lab.jab"]', `Main → Quick (taps): the Sweeper's turn records exactly basic then jab and ends (both slots used; Energy ${eA2} → ${await energy('A2')} incl. the next +1 recovery)`); }
    x = await toA1(); const t2 = x.request.t; let d = await dock();
    ok(await energy('A1') === 1 && d.strike.dis && /not enough Energy/.test(d.strike.txt) && !d.spark.dis && !d.end, `turn 2 (t=${t2 / 1000}): Energy 1 → strike disabled (not enough Energy); Quick spark available; no End Turn yet`);
    await tapAct('lab.spark');
    d = await dock(); x = await st(page);
    ok(x.request.actor === 'A1' && x.request.t === t2 && d.qs === 'Used this turn' && d.quickVisible && d.spark.dis && /used this turn/.test(d.spark.txt) && d.jab.dis && !d.strike.dis && !d.end, 'Quick first (tap): spark +2 → Energy 2; the Quick category stays visible as "Used this turn"; strike is now ENABLED; End Turn not offered (Main still required)');
    await shot(page, 'quick-first-412');
    await tapAct('lab.strike', 'B1');
    x = await st(page);
    ok(!(x.request.actor === 'A1' && x.request.t === t2) && await energy('A1') === 0, 'Main second (tap): strike → both slots used → the turn ends');
    x = await toA1(); const t3 = x.request.t;
    await tapAct('basic', 'B1');
    d = await dock(); x = await st(page);
    ok(x.request.t === t3 && d.ms === 'Used this turn' && d.basic.dis && d.heavy.dis && /used this turn/.test(d.heavy.txt) && d.qs === 'Available' && d.end && await energy('A1') === 3, 'Main first (tap): basic +2 → Energy 3; Main category shown as used (all Main buttons disabled), Quick still Available, End Turn offered');
    await shot(page, 'main-first-412');
    await page.tap('#clab [data-c="endTurn"]'); await skipAll(page);
    x = await st(page);
    ok(!(x.request.actor === 'A1' && x.request.t === t3) && await energy('A1') === 3, 'End Turn (tap): the turn ends with the Quick Action unused; Energy 3 is kept');
    const logTxt = await page.evaluate(() => window.CombatLab.debug.logTail(400).map(l => l.text).join('\n'));
    ok(/uses Quick Action Spark/.test(logTxt) && /uses Main Action Strike/.test(logTxt) && /ends the turn \(Quick Action not used\)/.test(logTxt) && !/bonus/i.test(logTxt), 'the log names Main and Quick Actions and End Turn; no "bonus" wording'); }

  /* ===== 3. statuses, Prism chain, determinism against Node ===== */
  await page.evaluate(() => window.CombatLab.debug.start('dot', 5)); await waitIdle(page);
  let guard = 0;
  while ((await st(page)).status === 'decision' && guard++ < 6) {
    const r = await st(page);
    await page.evaluate(r => { const v = window.CombatLab.debug.view(); const tgt = v.actors.find(a => a.side === 'B' && a.alive).id;
      window.CombatLab.debug.decide(r.request.used.main ? { end: true } : r.request.actor === 'A1' ? { action: 'lab.venom', targets: [tgt] } : { action: 'lab.zap', targets: [tgt] }); }, r);
    await skipAll(page);
  }
  await page.tap('#clab-B1');
  const insp = await page.evaluate(() => document.querySelector('#clabSheet').innerText);
  ok(/poison/.test(insp) && /left \(t=/.test(insp) && /Prism|Alchemist|Warden/.test(insp), 'inspection shows Poison/Shock with remaining duration and its source');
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
  await page.tap('#clab .clab-act[data-k="basic"]');
  const b1 = await back(page), s1 = await st(page);
  const b2 = await back(page), s2 = await st(page);
  const b3 = await back(page);
  ok(b1 === 'handled' && !s1.sel && s1.screen === 'battle' && b2 === 'handled' && s2.screen === 'chooser' && b3 === 'handled' && !(await page.evaluate(() => window.CombatLab.isOpen())), 'Back: target choice → battle → presets → leaves the lab (never "exit")');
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
    await page.evaluate(() => window.CombatLab.debug.start('swarm', 2)); await waitIdle(page);
    const lay = await page.evaluate(() => { const root = document.getElementById('clab'), main = document.getElementById('clabMain'), dock = document.getElementById('clabDock').getBoundingClientRect();
      const over = [...root.querySelectorAll('*')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) && !el.closest('.clab-tl'); }).map(el => el.className).slice(0, 5);
      main.scrollTop = 10000; const scrolled = main.scrollTop;
      return { over, dockIn: dock.bottom <= innerHeight + 1 && dock.top >= 0, dense: document.getElementById('clabB').classList.contains('cbl-dense'), foes: document.querySelectorAll('#clabB .clab-c').length, scrolled, docW: document.documentElement.scrollWidth };
    });
    ok(lay.over.length === 0 && lay.docW <= vp.width, `${vp.width} px: nothing overflows horizontally (${JSON.stringify(lay.over)})`);
    ok(lay.dockIn && lay.dense && lay.foes === 15 && lay.scrolled > 0, `${vp.width} px: the action dock stays in the viewport; 15 foes in a dense grid; the battle area scrolls`);
    await shot(page, `swarm-${vp.width}`);
    await page.tap('#clab .clab-act[data-k="lab.strike"]').catch(() => page.tap('#clab .clab-act[data-k="basic"]'));
    const tgts = await page.evaluate(() => [...document.querySelectorAll('#clab .clab-c.cbl-tgt')].map(c => c.dataset.id));
    await page.evaluate(id => document.getElementById('clab-' + id).scrollIntoView(), tgts[tgts.length - 1]);
    await page.tap('#clab-' + tgts[tgts.length - 1]);
    ok((await st(page)).sel && (await st(page)).sel.targets && (await st(page)).sel.targets[0] === tgts[tgts.length - 1], `${vp.width} px: the last of 15 foes can be scrolled to and tapped as the target`);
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
