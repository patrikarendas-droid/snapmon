// Combat Laboratory — Build 39 interaction (V03–V11, owner-approved 2026-12-10) in headless Chromium with REAL touch input.
// NOT a phone test. Covers: target-first single tap (enemy / ally / self) with no double-tap delay, double tap = inspection
// (also during playback, displayed state only), slow taps / different monsters / drags / nested holds are not double taps,
// the four ability states (neutral, eligible, prepared, unavailable) with exactly one execution on the second tap, self and
// group target modes, cancellation by retargeting / another ability / Back, no execution during playback, long press in
// every state, selection persistence and clearing on DISPLAYED defeat, the cooldown bar from displayed time, the pinned
// turn strip with cycle marks / ties / skipped cycles, Combat Help, reduced motion, and that none of it draws RNG.
// Usage: node tests/e2e-combat-lab-ui.js <index.html URL> <screenshot dir>
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const E = require('../src/pve/index.js'), M = require('../src/combat-lab/model.js');
const [URL_, outDir0] = process.argv.slice(2);
const URL = URL_ || 'http://localhost:8765/index.html', outDir = path.join(outDir0 || 'shots', 'combat-lab-ui');
fs.mkdirSync(outDir, { recursive: true });
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };

(async () => {
  const b = await chromium.launch(), pageErrors = [];
  async function open(vp, opts = {}) {
    const ctx = await b.newContext(Object.assign({ viewport: vp, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, opts.ctx || {}));
    const page = await ctx.newPage();
    page.on('pageerror', e => pageErrors.push(e.message)); page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });
    await page.goto(URL); await page.waitForFunction(() => window.__snapmon && window.SnapmonNav);
    await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; window.__snapmon.actions.combatLab(); });
    await page.waitForFunction(() => window.CombatLab && window.CombatLab.isOpen());
    return { ctx, page, cdp: await ctx.newCDPSession(page) };
  }
  const D = (page, fn, arg) => page.evaluate(fn, arg);
  const st = page => D(page, () => window.CombatLab.debug.state());
  const states = page => D(page, () => window.CombatLab.debug.states());
  const decisions = page => D(page, () => window.CombatLab.debug.record().decisions.length);
  const rng = page => D(page, () => window.CombatLab.debug.rng());
  const waitIdle = page => page.waitForFunction(() => { const s = window.CombatLab.debug.state(); return s && !s.playing; }, null, { timeout: 60000 });
  const skipAll = async page => { await D(page, () => window.CombatLab.debug.skip()); await waitIdle(page); };
  const shot = (page, n) => page.screenshot({ path: path.join(outDir, n + '.png') });
  const card = id => `#cbvField .cbv-a[data-id="${id}"]`, act = k => `#clab .clab-act[data-k="${k}"]`;
  const start = async (page, p, seed, mode) => { await D(page, ([p, seed, mode]) => { window.CombatLab.debug.setMode(mode || 'battle'); window.CombatLab.debug.start(p, seed); }, [p, seed, mode]); await waitIdle(page); await page.waitForTimeout(350); };

  let { ctx, page, cdp } = await open({ width: 360, height: 780 });

  /* ===== 1. single tap selects at once; double tap inspects; never executes ===== */
  await start(page, 'basics', 7);
  const rng0 = await rng(page);
  let t0 = Date.now(); await page.tap(card('B1')); const dt = Date.now() - t0;
  let s = await st(page);
  ok(s.pick === 'B1' && !s.sheet && await D(page, () => document.querySelector('#cbvField .cbv-a[data-id="B1"]').classList.contains('cbv-sel')), `a single tap selects the enemy at once (no double-tap wait; tap round trip ${dt} ms) and marks it cyan`);
  await page.tap(card('B1'));
  s = await st(page);
  ok(s.sheet && s.pick === 'B1' && await decisions(page) === 0, 'a second tap on the SAME monster within 300 ms opens its inspection; nothing is executed');
  await D(page, () => window.SnapmonNav.back());
  await page.waitForTimeout(400); await page.tap(card('B2')); await page.waitForTimeout(400); await page.tap(card('B2'));
  ok((await st(page)).pick === 'B2' && !(await st(page)).sheet, 'two SLOW taps (400 ms apart) only select; no inspection');
  await page.tap(card('B1')); await page.tap(card('A1'));
  ok((await st(page)).pick === 'A1' && !(await st(page)).sheet, 'quick taps on DIFFERENT monsters select the last one; no inspection');
  await page.tap(card('A2')); await page.waitForTimeout(50);
  { const r = await D(page, () => document.querySelector('#clabMain').getBoundingClientRect().toJSON()); // a drag on the battle area between two taps cancels the gesture history
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + 40, y: r.y + 300, id: 2 }] });
    for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: r.x + 40, y: r.y + 300 - i * 12, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); }
  await page.tap(card('A2'));
  ok(!(await st(page)).sheet && (await st(page)).pick === 'A2', 'a cancelled pointer / drag between two taps resets the gesture: the next tap only selects');
  // added 2026-12-10 after CI run 40: a scroll NOT made by the finger (re-render, anchoring, programmatic) between the
  // two taps must not swallow the double tap
  await page.waitForTimeout(400); await page.tap(card('B2'));
  await D(page, () => { const m = document.querySelector('#clabMain'); m.scrollTop += 3; m.dispatchEvent(new Event('scroll')); });
  await page.tap(card('B2'));
  ok((await st(page)).sheet && (await st(page)).pick === 'B2', 'a layout / programmatic scroll between two quick taps keeps the double tap (inspection opens)');
  await D(page, () => window.SnapmonNav.back());
  // added 2026-12-10 after CI run 41: a slow device (the first tap's handler + re-render blocks ~450 ms) must not turn a
  // real double tap into two single taps — taps are timed by their input, not by when the handler runs
  await page.waitForTimeout(400);
  { const r = await D(page, () => document.querySelector('#clab [data-c="card"][data-id="B1"]').getBoundingClientRect().toJSON()), pt = [{ x: r.x + r.width / 2, y: r.y + r.height / 3, id: 3 }];
    await D(page, () => { const busy = () => { window.removeEventListener('click', busy); const t = performance.now(); while (performance.now() - t < 450); }; window.addEventListener('click', busy); /* runs AFTER the lab's own handler, like a slow re-render */ });
    await Promise.all([0, 1].flatMap(() => [cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt }), cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]));
    await page.waitForTimeout(800); }
  ok((await st(page)).sheet && (await st(page)).pick === 'B1' && await decisions(page) === 0, 'a slow first-tap render (450 ms busy) still lets a quick double tap open the inspection (timed by input)');
  await D(page, () => window.SnapmonNav.back());
  ok(await rng(page) === rng0, 'selection and inspection drew no RNG');

  /* ===== 2. four ability states, two-tap execution, self and group modes ===== */
  await start(page, 'basics', 7);
  let x = await states(page);
  ok(Object.values(x).every(v => v === 'neutral'), 'no selection: every legal ability is neutral (not highlighted)');
  await page.tap(act('lab.double'));
  ok(/Select a target first/.test((await st(page)).hint) && !(await st(page)).prep, 'a targeted ability without a selection: a small "Select a target first" message; nothing auto-selected or prepared');
  await page.tap(card('B1')); x = await states(page);
  ok(x['lab.double'] === 'eligible' && x.basic === 'eligible' && x['lab.spark'] === 'mismatch', 'enemy selected: enemy abilities eligible (yellow); the self-only Spark is not');
  await page.tap(act('lab.spark'));
  ok(/select Striker itself/.test((await st(page)).hint), `Spark with an enemy selected explains the mismatch: "${(await st(page)).hint}"`);
  await page.tap(act('lab.double')); await page.waitForTimeout(80);
  const prepCss = await D(page, () => { const b = document.querySelector('#clab .clab-act[data-k="lab.double"]'); return { anim: getComputedStyle(b, '::after').animationName, txt: b.innerText, pressed: b.getAttribute('aria-pressed'), h: b.getBoundingClientRect().height }; });
  ok((await states(page))['lab.double'] === 'prep' && /Tap again to use/.test(prepCss.txt) && prepCss.anim === 'clabCharge' && prepCss.pressed === 'true', 'first tap prepares Double: green, "Tap again to use", a pulsing charge glow, aria-pressed');
  await shot(page, 'prepared-360');
  await page.tap(act('lab.heavy'));
  x = await states(page); ok(x['lab.heavy'] === 'prep' && x['lab.double'] === 'eligible', 'preparing another ability replaces the preparation');
  await page.tap(card('B2'));
  ok(!(await st(page)).prep && (await states(page))['lab.heavy'] === 'eligible', 'selecting a different monster cancels the preparation');
  await page.tap(act('lab.double')); await page.waitForTimeout(400); await page.tap(card('B2'));
  ok((await st(page)).prep && (await st(page)).prep.action === 'lab.double', 're-tapping the same selected monster keeps the preparation');
  // long press in the prepared state shows the tooltip and changes nothing
  const hold = async (sel, ms = 700) => { const r = await D(page, s => { const e = document.querySelector(s); e.scrollIntoView({ block: 'nearest' }); return e.getBoundingClientRect().toJSON(); }, sel);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1 }] }); await page.waitForTimeout(ms);
    const t = await D(page, () => ({ tip: window.CombatLab.debug.tip(), txt: (document.querySelector('#clabTip') || {}).innerText || '' }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(150); return t; };
  let h = await hold(act('lab.double'));
  ok(h.tip.visible && /Strikes the target twice, dealing 60% of Attack as Physical damage with each hit/.test(h.txt) && /Main Action · Single enemy/.test(h.txt) && !/cooldown|time units/i.test(h.txt) && (await st(page)).prep && (await st(page)).prep.action === 'lab.double' && await decisions(page) === 0,
    'long press on the PREPARED ability: the concise tooltip (Main Action · Single enemy, Strikes the target twice …), no cooldown or time-unit boilerplate; release keeps it prepared and executes nothing');
  h = await hold(act('lab.spark'));
  ok(h.tip.visible && /Quick Action · Self/.test(h.txt) && (await st(page)).prep && (await st(page)).prep.action === 'lab.double', 'long press on a MISMATCHED ability shows its tooltip without cancelling the preparation');
  // second tap executes exactly once, even with rapid extra taps
  await page.tap(act('lab.double')); for (let i = 0; i < 3; i++) await page.tap('#clabDock').catch(() => {});
  ok(await decisions(page) === 1 && (await st(page)).playing, 'the second tap uses it exactly once (rapid extra taps during playback do nothing)');
  const recD = await D(page, () => window.CombatLab.debug.record().decisions[0]);
  ok(recD.action === 'lab.double' && JSON.stringify(recD.targets) === '["B2"]', 'the executed decision is Double on the selected B2 (exact target vector)');
  // during playback: no ability buttons; selection and inspection still work (displayed state only)
  await page.waitForTimeout(250);
  ok(!(await D(page, () => !!document.querySelector('#clab .clab-act'))), 'during playback no ability can be tapped (no queueing)');
  // wait until the FIRST impact of Double is displayed (the second lands ~700 ms later)
  for (let i = 0; i < 60; i++) { const q = await D(page, () => window.CombatLab.debug.shown('B2')); if (q && q.hp < 600) break; await page.waitForTimeout(20); }
  const shownHp = (await D(page, () => window.CombatLab.debug.shown('B2'))).hp, finalHp = await D(page, () => window.CombatLab.debug.view().actors.find(a => a.id === 'B2').hp);
  await page.tap(card('B2')); await page.tap(card('B2'));
  const sheetHp = await D(page, () => { const m = /HP (\d+)\/(\d+)/.exec(document.querySelector('#clabSheet').innerText); return m ? +m[1] : null; });
  const note = await D(page, () => /Playback in progress/.test(document.querySelector('#clabSheet').innerText));
  ok(sheetHp === shownHp && sheetHp > finalHp && note, `double tap DURING playback inspects the displayed state: HP ${sheetHp} as shown (the engine already knows ${finalHp}; not revealed), with a playback note`);
  await D(page, () => window.SnapmonNav.back()); await skipAll(page);
  // self: the acting monster must be selected; group: no selection, exact engine vector
  await page.tap(act('lab.spark')); ok(/select Striker itself/.test((await st(page)).hint), 'after the Main Action, Spark still needs Striker itself');
  await page.tap(card('A1')); x = await states(page);
  ok(x['lab.spark'] === 'eligible' && x['lab.jab'] === 'mismatch', 'selecting the acting monster makes Spark eligible (Jab now mismatched)');
  await page.tap(act('lab.spark')); await page.tap(act('lab.spark')); await skipAll(page);
  { const d1 = (await D(page, () => window.CombatLab.debug.record().decisions))[1]; ok(d1 && d1.action === 'lab.spark' && JSON.stringify(d1.targets) === '["A1"]', 'Spark executes on A1 itself'); }
  await page.tap('#clab [data-c="endTurn"]'); await skipAll(page);
  await start(page, 'swarm', 2);
  x = await states(page);
  ok(x['lab.sweep'] === 'eligible' && x.basic === 'neutral' && !(await st(page)).pick, 'swarm: Sweep (all enemies) is eligible without any selection');
  await page.tap(card('B3')); x = await states(page);
  ok(x['lab.sweep'] === 'eligible', 'a selected enemy does not change the group action');
  await page.tap(act('lab.sweep')); await page.tap(card('B4'));
  ok(!(await st(page)).prep, 'selecting a different monster cancels even a prepared GROUP action');
  await page.tap(act('lab.sweep')); await page.tap(act('lab.sweep'));
  const sw = (await D(page, () => window.CombatLab.debug.record().decisions))[0];
  ok(sw.action === 'lab.sweep' && sw.targets.length === 15, `Sweep uses the engine's exact 15-target vector (${sw.targets.length})`);
  await skipAll(page);

  /* ===== 3. Back cancels preparation first; view switch keeps the selection ===== */
  await start(page, 'basics', 7);
  await page.tap(card('B1')); await page.tap(act('basic'));
  let b1 = await D(page, () => window.SnapmonNav.back()), s1 = await st(page);
  ok(b1 === 'handled' && !s1.prep && s1.pick === 'B1' && s1.screen === 'battle', 'Back cancels the prepared action first (selection kept, still in battle)');
  await D(page, () => window.CombatLab.debug.setMode('technical'));
  ok((await st(page)).pick === 'B1' && await D(page, () => document.getElementById('clab-B1').classList.contains('cbl-pick')), 'switching to the Technical View keeps the selection (cyan marker on the card)');
  await page.tap('#clab-B2'); await page.tap('#clab-B2');
  ok((await st(page)).sheet && (await st(page)).pick === 'B2', 'Technical View: the same single tap selects, double tap inspects');
  await D(page, () => window.SnapmonNav.back());
  await page.focus('#clab-B1'); await page.keyboard.press('i');
  ok((await st(page)).sheet, 'keyboard: I on a focused monster opens its inspection (accessible equivalent of double tap)');
  await D(page, () => window.SnapmonNav.back()); await D(page, () => window.CombatLab.debug.setMode('battle'));

  /* ===== 4. cooldown bar from displayed simulation time ===== */
  await start(page, 'basics', 7);
  ok(!(await D(page, () => !!document.querySelector('#clab .clab-act[data-k="lab.heavy"] .clab-cd'))), 'Heavy ready at the start: no cooldown bar');
  await page.tap(card('B1')); await page.tap(act('lab.heavy')); await page.tap(act('lab.heavy')); await skipAll(page);
  await page.tap('#clab [data-c="endTurn"]'); await skipAll(page);
  for (let i = 0; i < 20 && !((await st(page)).request && (await st(page)).request.actor === 'A1'); i++) { await D(page, () => { const D = window.CombatLab.debug, r = D.state().request, v = D.view(); D.decide(r.used.main ? { end: true } : { action: 'basic', targets: [v.actors.find(a => a.side === 'B' && a.alive).id] }); }); await skipAll(page); }
  const cd1 = await D(page, () => { const b = document.querySelector('#clab .clab-act[data-k="lab.heavy"]'), i = b.querySelector('.clab-cd'); return { w: i ? parseFloat(i.style.width) : null, left: i ? +i.dataset.cd : null, state: b.dataset.state, txt: b.innerText }; });
  const now1 = await D(page, () => window.CombatLab.debug.now()), opt1 = await D(page, () => window.CombatLab.debug.options().find(o => o.action === 'lab.heavy'));
  ok(cd1.w === Math.round(100 * (opt1.cooldownUntil - now1) / 200000) && cd1.w === 50 && cd1.state === 'off', `next turn: Heavy's bar shows the remaining ${cd1.left / 1000} of 200 units = ${cd1.w}% (from cooldownUntil and the displayed time), alongside the other restriction ("${cd1.txt.split('\n')[1]}")`);
  await page.waitForTimeout(1500);
  ok((await D(page, () => parseFloat(document.querySelector('#clab .clab-act[data-k="lab.heavy"] .clab-cd').style.width))) === 50, 'waiting 1.5 s in real time changes nothing (no wall-clock countdown)');
  await page.tap(card('B1'));
  ok((await D(page, () => parseFloat(document.querySelector('#clab .clab-act[data-k="lab.heavy"] .clab-cd').style.width))) === 50, 'a selection change keeps the bar exact');

  /* ===== 5. selection persists across turns, clears only when the DISPLAYED playback shows the defeat ===== */
  await start(page, 'basics', 3);
  await page.tap(card('B1'));
  await D(page, () => { document.querySelector('#clab [data-c="menu"]').click(); document.querySelector('#clab [data-c="autoA"]').click(); });
  let leaks = 0, cleared = false, persisted = 0;
  for (let i = 0; i < 1200; i++) {
    const q = await D(page, () => ({ pick: window.CombatLab.debug.state().pick, shown: window.CombatLab.debug.shown('B1'), playing: window.CombatLab.debug.state().playing, status: window.CombatLab.debug.state().status }));
    if (q.pick === null && q.shown && q.shown.alive) leaks++;
    if (q.pick === 'B1') persisted++;
    if (q.pick === null && q.shown && !q.shown.alive) cleared = true;
    if (cleared || (q.status === 'ended' && !q.playing)) break;
    await D(page, () => { window.CombatLab.debug.state().speed !== 4 && document.querySelector('#clab [data-c="speed"][data-k="4"]') && document.querySelector('#clab [data-c="speed"][data-k="4"]').click(); });
    await page.waitForTimeout(25);
  }
  ok(persisted > 5 && cleared && leaks === 0, `the selection stays through turns and playback (${persisted} samples) and clears exactly when B1's defeat is displayed — never earlier (${leaks} early clears)`);
  await skipAll(page).catch(() => {});

  /* ===== 6. pinned turn strip: forecast order, cycle marks (a boundary closes its cycle), ties, skipped cycles ===== */
  await start(page, 'speed', 4);
  const fc = await D(page, () => window.CombatLab.debug.forecast());
  const strip = await D(page, () => [...document.querySelectorAll('#clabStrip > *')].map(e => e.classList.contains('clab-cyc') ? 'C:' + e.textContent : e.classList.contains('clab-sg') ? 'G:' + [...e.querySelectorAll('.clab-sc')].map(c => c.dataset.sid).join(',') : 'A:' + e.dataset.sid + (e.classList.contains('cbl-now') ? '*' : '')));
  const now = await D(page, () => window.CombatLab.debug.now()), cur = (await st(page)).request.actor;
  { const cyOf = t => Math.max(1, Math.ceil(t / 100000)), exp = ['C:C' + cyOf(now), 'A:' + cur + '*']; let pc = cyOf(now);
    const list = fc.filter(x => !(x.actor === cur && x.t === now));
    for (let i = 0; i < list.length;) { const t = list[i].t, g = []; while (i < list.length && list[i].t === t) g.push(list[i++].actor); const c = cyOf(t); if (c !== pc) { exp.push('C:' + (c - pc > 1 ? 'C' + (pc + 1) + '–' + c : 'C' + c)); pc = c; } exp.push(g.length > 1 ? 'G:' + g.join(',') : 'A:' + g[0]); }
    ok(JSON.stringify(strip) === JSON.stringify(exp), `the strip is exactly the conditional forecast with the current actor first and cycle marks recomputed independently (${strip.slice(0, 8).join(' ')} …)`); }
  const synth = await D(page, () => window.CombatLab.debug.stripHtml([{ actor: 'B1', t: 100000 }, { actor: 'A1', t: 150000 }, { actor: 'A2', t: 200000 }, { actor: 'B2', t: 200000, contested: true, first: 'B' }, { actor: 'B2', t: 200000 }, { actor: 'A1', t: 520000 }], 100000, 'A1'));
  const labels = [...synth.matchAll(/data-cyc="(\d+)"(?: data-skip="(\d+)")?>([^<]+)</g)].map(m => m[3]);
  // hand: t=100 → C1; 150, 200 → C2; 520 → C6 (500 < t ≤ 600) with cycles 3, 4, 5 passing without a turn → "C3–6", 3 skipped
  ok(JSON.stringify(labels) === '["C1","C2","C3–6"]' && /data-skip="3"/.test(synth) && /class="clab-sg"/.test(synth) && /cbl-again/.test(synth),
    `synthetic forecast: t=100 stays in C1 (a boundary closes its cycle), 150 and 200 are C2, a same-time group is one bracket, a turn at 520 after three empty cycles shows "C3–6", a repeated actor is marked ↻ (${labels.join(' ')})`);
  ok(await rng(page) === await rng(page) && JSON.stringify(await D(page, () => window.CombatLab.debug.forecast())) === JSON.stringify(fc), 'the strip and forecast draw no RNG and are stable while waiting');
  await shot(page, 'strip-speed-360');

  /* ===== 7. Combat Help: organized, searchable, Back closes ===== */
  await page.tap('#clab [data-c="menu"]'); await page.tap('#clab [data-c="help"]');
  const hs = await D(page, () => ({ n: document.querySelectorAll('#clabSheet details[data-help]').length, txt: document.querySelector('#clabSheet').innerText }));
  ok(hs.n >= 6 + 41 && /One Combat Cycle = 100 units/.test(hs.txt), `Combat Help: rule sections + a detailed reference for every action (${hs.n} sections), the cycle clock explained once`);
  await page.fill('#clabHelpQ', 'missing HP');
  const vis = await D(page, () => [...document.querySelectorAll('#clabSheet details[data-help]')].filter(d => d.style.display !== 'none').map(d => d.dataset.help));
  ok(vis.includes('damage') && vis.length < 10, `searching "missing HP" filters to the matching sections (${vis.join(', ')})`);
  ok(await D(page, () => window.SnapmonNav.back()) === 'handled' && !(await st(page)).sheet, 'Back closes Help');
  await ctx.close();

  /* ===== 8. reduced motion: the prepared state is static, still distinct ===== */
  ({ ctx, page, cdp } = await open({ width: 320, height: 640 }, { ctx: { reducedMotion: 'reduce' } }));
  await start(page, 'basics', 7);
  await page.tap(card('B1')); await page.tap(act('basic')); await page.waitForTimeout(80);
  const rm = await D(page, () => { const b = document.querySelector('#clab .clab-act[data-k="basic"]'); return { anim: getComputedStyle(b, '::after').animationName, op: getComputedStyle(b, '::after').opacity, state: b.dataset.state }; });
  ok(rm.state === 'prep' && rm.anim === 'none' && +rm.op > 0.5, 'reduced motion: the prepared glow is static (no animation) but clearly visible');
  const lay = await D(page, () => ({ sw: document.documentElement.scrollWidth, w: innerWidth, dock: document.getElementById('clabDock').getBoundingClientRect().bottom <= innerHeight + 1 }));
  ok(lay.sw <= lay.w && lay.dock, '320 px: no horizontal overflow; the dock stays on screen');
  await shot(page, 'prepared-reduced-320');
  await ctx.close();

  ok(pageErrors.length === 0, 'no page errors' + (pageErrors.length ? ': ' + pageErrors.slice(0, 5).join(' | ') : ''));
  await b.close();
  console.log(errors.length ? `\n${errors.length} Combat Laboratory UI check(s) FAILED` : '\nall Combat Laboratory UI checks passed');
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
