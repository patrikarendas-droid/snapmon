// Combat Laboratory — BATTLE VIEW (Phase 4E-1V, developer-only) in headless Chromium with touch input, on the shared
// game code and the same engine as the Technical View. NOT a phone or Android WebView test. Covers:
//   • Battle View is the default view; synthetic actors wear real catalogue appearances (pixel sprites rendered by the
//     game's own makeDNA/renderSprite into a lab-local cache) with a visible "not final art" note
//   • a manual turn by TAP on the battlefield (choose action → tap the highlighted enemy → Confirm), draft animations
//     (bounded transient pool), overlays = engine state at rest, Skip and hidden-page cancel every transient visual
//   • playback integrity: the same decisions give the same fingerprint in Battle View, Technical View and Node
//   • switching views at rest keeps the session; hold-to-read tooltips on status icons; reduced motion
//   • layout at 412 / 360 / 320 px (boss + 15-foe swarm): no horizontal overflow, field and dock visible
//   • a placeholder (non-catalogue, non-pixel) descriptor renders through the same seam
//   • Back + teardown leave no layer, style or listener; save isolation: storage + backup code unchanged
// Usage: node tests/e2e-combat-lab-visual.js <index.html URL> <screenshot dir>
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const E = require('../src/pve/index.js'), M = require('../src/combat-lab/model.js');
const [URL_, outDir0] = process.argv.slice(2);
const URL = URL_ || 'http://localhost:8765/index.html', outDir = path.join(outDir0 || 'shots', 'combat-lab-visual');
fs.mkdirSync(outDir, { recursive: true });
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };

(async () => {
  const b = await chromium.launch();
  const pageErrors = [];
  async function open(vp, opts = {}) {
    const ctx = await b.newContext(Object.assign({ viewport: vp, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, opts.ctx || {}));
    await ctx.addInitScript(() => {
      window.__ls = 0;
      for (const T of [window, document]) { const add = T.addEventListener.bind(T), rem = T.removeEventListener.bind(T); T.addEventListener = (...a) => { window.__ls++; return add(...a); }; T.removeEventListener = (...a) => { window.__ls--; return rem(...a); }; }
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => pageErrors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });
    await page.goto(URL); await page.waitForFunction(() => window.__snapmon && window.SnapmonNav);
    const cdp = await ctx.newCDPSession(page);
    return { ctx, page, cdp };
  }
  const st = page => page.evaluate(() => window.CombatLab && window.CombatLab.debug.state());
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, name + '.png') });
  const waitIdle = page => page.waitForFunction(() => { const s = window.CombatLab.debug.state(); return s && !s.playing; }, null, { timeout: 60000 });
  const skipAll = async page => { await page.evaluate(() => window.CombatLab.debug.skip()); await waitIdle(page); };
  const openLab = async page => {
    await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; window.__snapmon.actions.settings(); });
    await page.tap('#combatLabCard [data-act="combatLab"]');
    await page.waitForFunction(() => window.CombatLab && window.CombatLab.isOpen(), null, { timeout: 10000 });
  };
  const SNAP = () => {
    const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = localStorage.getItem(k); }
    const strip = s => { const c = JSON.parse(s); delete c.lastTick; delete c.hp; return JSON.stringify(c); };
    const out = {}; for (const k of Object.keys(ls).sort()) out[k] = k === 'snapmon.save.v1' ? strip(ls[k]) : ls[k];
    return JSON.stringify({ keys: Object.keys(ls).sort(), out, code: exportSave(window.__snapmon.S).length });
  };
  const SEED = () => {
    const S = freshState(); S.level = 5; S.coins = 777; S.hunterName = 'Visual Tester';
    for (const [obj, r] of [['mug', 'common'], ['teddy', 'legendary']]) { const m = createMonster(S, { obj, rarity: r, word: OBJECTS[obj].name }); m.id = 'seed_' + obj; S.monsters.push(m); }
    S.hp = hunterStats(S).maxHp; window.__snapmon.S = S; saveState(S); render();
  };
  const fieldInfo = page => page.evaluate(() => {
    const f = document.getElementById('cbvField'); if (!f) return null;
    const cards = [...f.querySelectorAll('.cbv-a')], imgs = [...f.querySelectorAll('.cbv-img')];
    return { cards: cards.length, ids: cards.map(c => c.dataset.id), imgsOk: imgs.filter(i => i.complete && i.naturalWidth > 0).length, px: f.querySelectorAll('.cbv-img.cbv-px').length,
      note: (f.querySelector('.cbv-note') || {}).textContent || '', subs: [...f.querySelectorAll('.cbv-sub')].map(s => s.textContent),
      ovs: [...f.querySelectorAll('.cbv-ov[data-kind]')].map(o => o.closest('.cbv-a').dataset.id + ':' + o.dataset.kind).sort(),
      bars: [...f.querySelectorAll('.cbv-bar')].filter(x => x.getBoundingClientRect().height >= 4).length };
  });

  /* ===== 1. default view, costumes, field ===== */
  let { ctx, page, cdp } = await open({ width: 412, height: 870 });
  await page.evaluate(SEED);
  await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; saveState(S); persist(true); });
  const snap0 = await page.evaluate(SNAP), ls0 = await page.evaluate(() => window.__ls);
  await openLab(page);
  ok(await page.evaluate(() => window.CombatLab.debug.mode()) === 'battle' && /Battle View/.test(await page.textContent('#clab')), 'Battle View is the default presentation; the chooser offers the View choice');
  await page.fill('#clabSeed', '7');
  await page.tap('#clab [data-c="preset"][data-k="basics"]'); await waitIdle(page);
  let fi = await fieldInfo(page);
  ok(fi && fi.cards === 4 && fi.imgsOk === 4 && fi.px === 4, `battlefield shows 4 actors with rendered pixel sprites (${fi && fi.imgsOk} loaded)`);
  ok(/real SnapMon appearances/.test(fi.note) && /not PvE builds or final art/.test(fi.note), 'the field says these are synthetic test combatants wearing real appearances, not final art');
  ok(fi.subs.every(s => / · (Common|Uncommon|Rare|Epic|Legendary)$/.test(s)), `each actor names its catalogue appearance + rarity (${fi.subs.join(' | ')})`);
  ok(fi.bars === 4, 'every actor shows an HP bar');
  const cost = await page.evaluate(() => window.CombatLab.debug.costumes());
  ok(Object.values(cost).every(c => c.source === 'snapmon-catalogue' && c.obj), 'costumes come from the catalogue appearance provider');
  // 2026-12-10 (V11): the in-page "Next turns" timeline is replaced by the pinned turn strip above the actions
  ok(await page.evaluate(() => { const st = document.getElementById('clabStrip'), main = document.getElementById('clabMain'); return !!document.getElementById('cbv-style') && !!st && !main.contains(st) && !document.getElementById('clabTL') && !!document.getElementById('clabChain') && !!document.getElementById('clabLog'); }), 'battle layout: field + chain + log in the scrolling area; the turn order is a pinned strip outside it (no duplicate timeline)');
  await shot(page, 'battle-basics-412');

  /* ===== 2. a manual turn by tap on the battlefield, draft animations, bounded pool ===== */
  // 2026-12-10 (V03–V05): target first on the battlefield, then tap the ability twice (replaces action → target → Confirm)
  await page.tap('#clab .clab-act[data-k="basic"]');
  const hl = await page.evaluate(() => window.CombatLab.debug.options().find(o => o.action === 'basic').targets.map(t => t[0]));
  ok(hl.length === 2 && hl.every(id => id[0] === 'B') && /Select a target first/.test((await page.evaluate(() => window.CombatLab.debug.state())).hint), `Basic attack needs a selected enemy (${hl}); without one it only says "Select a target first"`);
  await page.tap('#cbvField .cbv-a[data-id="B1"]');
  const seld = await page.evaluate(() => [...document.querySelectorAll('#cbvField .cbv-a.cbv-sel')].map(c => c.dataset.id));
  ok(seld.length === 1 && seld[0] === 'B1' && (await page.evaluate(() => window.CombatLab.debug.states())).basic === 'eligible', 'tapping an enemy on the field selects it as the target (cyan ⌖); Basic attack turns eligible');
  await page.tap('#clab .clab-act[data-k="basic"]'); await page.tap('#clab .clab-act[data-k="basic"]');
  let maxT = 0, maxA = 0, sawNum = false, shotMid = false;
  for (let i = 0; i < 40; i++) {
    const s = await page.evaluate(() => ({ bv: window.CombatLab.debug.bv(), playing: window.CombatLab.debug.state().playing, num: !!document.querySelector('#cbvFx .cbv-t-num') }));
    maxT = Math.max(maxT, s.bv.transient); maxA = Math.max(maxA, s.bv.animations); sawNum = sawNum || s.num;
    if (s.num && !shotMid) { await shot(page, 'battle-hit-412'); shotMid = true; }
    if (!s.playing) break; await page.waitForTimeout(60);
  }
  ok(maxT > 0 && sawNum, `the attack plays a draft animation with floating damage numbers (max ${maxT} transient elements)`);
  ok(maxT <= 64 && maxA <= 200, `transient visuals stay bounded (pool ≤ 64; seen ${maxT}, ${maxA} animations)`);
  await waitIdle(page); await page.waitForTimeout(2300); // V01: the last feedback lives 2 s (wall clock)
  let bvs = await page.evaluate(() => window.CombatLab.debug.bv());
  ok(bvs.transient === 0 && bvs.timers === 0 && bvs.animations === 0, 'at rest no transient element, timer or animation is left');

  /* ===== 2b. V01 transient feedback lifecycle (wall clock): readable to 1 s, fade by 2 s, removed; independent cues ===== */
  // sampler: every 40 ms the live semantic feedback (age, computed opacity, slot, rect) + loose particles, grouped per element
  const SAMPLE = ms => { window.__sample = new Promise(res => { const g = new Map(), t0 = performance.now(); let parts = 0, maxLive = 0; const through = [];
    const iv = setInterval(() => { const now = performance.now(), fb = window.CombatLab.debug.bvFeedback(); parts += document.querySelectorAll('#cbvFx .cbv-t-p').length; maxLive = Math.max(maxLive, fb.length);
      for (const f of fb) { const born = Math.round(now - f.age), k = String(f.fid); /* one group per element (stable id from the view) */ const x = g.get(k) || { cue: f.cue, actor: f.actor, text: f.text, born, s: [] }; x.s.push([f.age, f.opacity, f.slot, f.rect]); g.set(k, x);
        if (!through.length && f.rect.width) { const el = document.elementFromPoint(f.rect.x + f.rect.width / 2, f.rect.y + f.rect.height / 2); through.push(!!(el && el.closest && el.closest('.cbv-t'))); } }
      if (now - t0 > ms) { clearInterval(iv); res({ groups: [...g.values()], parts, maxLive, through }); } }, 40); }); };
  const NUMCUES = ['dmg', 'crit', 'miss', 'heal', 'absorb', 'energy', 'overheal', 'block', 'label'];
  const life = groups => { const read = groups.filter(x => NUMCUES.includes(x.cue)), bad = [];
    for (const x of read) { const hold = x.s.filter(v => v[0] >= 700 && v[0] <= 950), mid = x.s.filter(v => v[0] >= 1400 && v[0] <= 1600);
      if (hold.some(v => v[1] < 0.95)) bad.push(x.text + ' not fully visible near 1 s'); if (mid.some(v => v[1] <= 0.2 || v[1] >= 0.8)) bad.push(x.text + ' not mid-fade near 1.5 s');
      if (x.s.some(v => v[0] > 2150)) bad.push(x.text + ' still shown after 2.15 s'); }
    const full = read.filter(x => x.s.some(v => v[0] >= 700 && v[0] <= 950) && x.s.some(v => v[0] >= 1400 && v[0] <= 1600) && x.s.some(v => v[0] >= 1850));
    return { read: read.length, full: full.length, bad }; };
  { await page.evaluate(() => window.CombatLab.debug.start('basics', 7)); await waitIdle(page);
    await page.tap('#cbvField .cbv-a[data-id="B1"]'); await page.tap('#clab .clab-act[data-k="lab.double"]');
    await page.evaluate(SAMPLE, 3600); await page.tap('#clab .clab-act[data-k="lab.double"]'); // second tap uses it; V02: the second hit lands ~0.7 s later
    const r = await page.evaluate(() => window.__sample), L1 = life(r.groups);
    ok(L1.full >= 2 && !L1.bad.length, `damage numbers: fully visible at ~0.7–0.95 s, mid-fade at ~1.5 s, removed by ~2 s (${L1.full} sampled through their whole life)` + (L1.bad.length ? ' — ' + L1.bad.slice(0, 3).join('; ') : ''));
    const nb = r.groups.filter(x => x.actor === 'B1' && ['dmg', 'crit', 'miss'].includes(x.cue));
    const pos = nb.map(x => ({ slot: x.s[0][2], r: x.s[x.s.length - 1][3] }));
    const c = await page.evaluate(() => { const q = document.querySelector('#cbvField .cbv-a[data-id="B1"] .cbv-spr').getBoundingClientRect(); return q.x + q.width / 2; });
    const apart = pos.every((p, i) => pos.every((q, j) => i === j || Math.abs(p.r.y - q.r.y) >= 10 || Math.abs(p.r.x - q.r.x) >= 14));
    ok(nb.length >= 2 && new Set(pos.map(p => p.slot)).size === pos.length && apart && pos.every(p => Math.abs(p.r.x + p.r.width / 2 - c) <= 48),
      `two quick hits (Double) on one target stack in separate slots, readable and near the sprite (${pos.map(p => 'slot ' + p.slot).join(', ')})`);
    ok(r.through.length && r.through.every(x => !x), 'feedback never intercepts touches (the point under a number hits the battlefield, not the number)');
    await page.tap('#clab [data-c="endTurn"]').catch(() => {}); await skipAll(page).catch(() => {}); }
  { // auto-play across many beats and turns at 1×: earlier cues are never cut short by later beats
    await page.evaluate(() => window.CombatLab.debug.start('dot', 3)); await waitIdle(page);
    await page.evaluate(SAMPLE, 5200); await page.tap('#clab [data-c="menu"]'); await page.tap('#clab [data-c="autoA"]');
    const r = await page.evaluate(() => window.__sample), L2 = life(r.groups);
    const read = r.groups.filter(x => NUMCUES.includes(x.cue));
    const overlap = read.some(a => read.some(b => b.born - a.born >= 400 && a.s[a.s.length - 1][0] >= b.born - a.born + 100));
    const kinds = [...new Set(r.groups.map(x => x.cue))].sort();
    ok(!L2.bad.length && L2.full >= 2, `over several beats and turns every sampled cue keeps its own 1 s + 1 s life (${L2.full} complete, ${read.length} readable cues)` + (L2.bad.length ? ' — ' + L2.bad.slice(0, 3).join('; ') : ''));
    ok(overlap, 'a cue from a later beat appears while an earlier one is still showing (no cancellation at beat / turn boundaries)');
    ok(kinds.includes('dmg') && kinds.some(k => !NUMCUES.includes(k)), `numbers and bursts both follow the lifecycle (cues seen: ${kinds.join(' ')})`);
    ok(r.maxLive <= 64, `bounded: at most ${r.maxLive} live feedback elements (cap 64)`);
    await page.evaluate(() => window.CombatLab.debug.skip());
    const after = await page.evaluate(() => ({ fb: window.CombatLab.debug.bvFeedback().length, bv: window.CombatLab.debug.bv() }));
    ok(after.fb === 0 && after.bv.transient === 0 && after.bv.timers === 0, 'Skip clears every live feedback element at once (no late callbacks)'); await waitIdle(page); }
  { // added 2026-12-10 (Option C): half-cycle periodic ticks in the Battle View — a status-only DoT on B1 (Shock from the
    // Warden or Poison from the Alchemist: no accuracy roll) has 6 / 8 upcoming packets over its 3 / 4 cycles, and the next
    // playback shows its tick numbers on B1 at separate beats that overlap on screen, each with the unchanged 1 s + 1 s life
    await page.evaluate(() => window.CombatLab.debug.start('dot', 3)); await waitIdle(page);
    const who = await page.evaluate(() => window.CombatLab.debug.state().request.actor), act = who === 'A2' ? 'lab.zap' : 'lab.venom', kind = act === 'lab.zap' ? 'shock' : 'poison';
    await page.evaluate(a => window.CombatLab.debug.decide({ action: a, targets: ['B1'] }), act);
    await page.waitForFunction(() => { const s = window.CombatLab.debug.state(); return !s.playing && s.request && s.request.used && s.request.used.main; }, null, { timeout: 15000 }); await page.waitForTimeout(2300); // its own playback done, cues gone
    const eff = await page.evaluate(k => { const v = window.CombatLab.debug.view(), b = v.actors.find(x => x.id === 'B1'), e = b.effects.find(x => x.kind === k); return e && { n: e.kind === 'poison' ? null : e.packets.length, exp: e.expiresAt, t: v.t, cohorts: e.cohorts }; }, kind);
    ok(eff && (kind === 'shock' ? eff.n === 6 && eff.exp - eff.t === 300000 : eff.cohorts && eff.cohorts[0].expiresAt - eff.t === 400000),
      `${kind} applied in the WebView engine: ${kind === 'shock' ? '6 half-cycle packets over 3 cycles' : 'ends after 4 cycles (8 half-cycle ticks)'} (${JSON.stringify(eff)})`);
    // auto-play from here (everyone acts at t=100 before the first tick at 150); a TICK number on B1 is a damage number born
    // together with the poison / shock burst of that tick (an application burst carries a label and no number)
    await page.waitForTimeout(2300); await page.evaluate(SAMPLE, 14000); await page.tap('#clab [data-c="menu"]'); await page.tap('#clab [data-c="autoA"]'); await page.tap('#clab [data-c="speed"][data-k="2"]').catch(() => {}); // 2×: the wall-clock life is unchanged
    const r = await page.evaluate(() => window.__sample), burst = kind === 'shock' ? 'spark' : 'splash', bursts = r.groups.filter(x => x.actor === 'B1' && x.cue === burst);
    const onB1 = r.groups.filter(x => x.actor === 'B1' && x.cue === 'dmg' && bursts.some(z => Math.abs(z.born - x.born) <= 60)).sort((a, b) => a.born - b.born), L3 = life(onB1);
    const gaps = onB1.slice(1).map((x, i) => x.born - onB1[i].born), overlapB1 = onB1.some((a, i) => onB1.slice(i + 1).some(b => b.born - a.born >= 300 && a.s[a.s.length - 1][0] >= b.born - a.born));
    ok(onB1.length >= 2 && gaps.some(g => g >= 300) && overlapB1 && !L3.bad.length, `half-cycle ticks: ${onB1.length} tick numbers on B1 at separate beats (gaps ${gaps.join('/')} ms) overlap on screen and keep their 1 s + 1 s life (2× playback; Chromium, not a phone)` + (L3.bad.length ? ' — ' + L3.bad.slice(0, 2).join('; ') : ''));
    await skipAll(page).catch(() => {}); }
  for (const sp of ['4', '0.5']) { // wall-clock life, independent of the playback speed
    await page.evaluate(() => window.CombatLab.debug.start('basics', 5)); await waitIdle(page);
    await page.tap('#clab [data-c="auto1"]'); await page.tap(`#clab [data-c="speed"][data-k="${sp}"]`); // speed buttons exist during playback
    await page.evaluate(SAMPLE, 3000);
    const r = await page.evaluate(() => window.__sample), Lx = life(r.groups);
    ok(!Lx.bad.length && Lx.full >= 1, `speed ${sp}×: the same 1 s + 1 s wall-clock life (${Lx.full} complete)` + (Lx.bad.length ? ' — ' + Lx.bad.slice(0, 3).join('; ') : ''));
    await skipAll(page).catch(() => {}); // back to 1× reliably: the speed buttons exist only while playback runs
    await page.evaluate(() => window.CombatLab.debug.start('basics', 5)); await waitIdle(page); await page.tap('#clab [data-c="auto1"]'); await page.tap('#clab [data-c="speed"][data-k="1"]'); await skipAll(page); }
  { // restart clears the old battle's feedback
    await page.evaluate(() => window.CombatLab.debug.start('basics', 7)); await waitIdle(page); await page.tap('#clab [data-c="auto1"]'); await page.waitForTimeout(400);
    // the old battle's own elements (the new battle may already show its first spotlight)
    const r = await page.evaluate(() => { const old = [...document.querySelectorAll('#cbvFx .cbv-t')]; window.CombatLab.debug.start('basics', 7); return { before: old.length, left: old.filter(e => e.isConnected).length }; });
    ok(r.before > 0 && r.left === 0, `restart clears the old battle's feedback (${r.before} old elements → ${r.left} left)`); await waitIdle(page); }

  /* ===== 2c. V02: the two hits of Double are distinct impacts ~700 ms apart at 1× (scaled by speed); HP updates per hit ===== */
  // observable evidence: the times B1's HP text changes on the battlefield (MutationObserver), and the HP shown at each change
  const WATCH = () => { const el = document.querySelector('#cbvField .cbv-a[data-id="B1"] .cbv-num'); window.__hp = []; const t0 = performance.now();
    const read = () => { const m = /^(\d+)\//.exec(el.textContent); if (m && (!window.__hp.length || window.__hp[window.__hp.length - 1].hp !== +m[1])) window.__hp.push({ t: performance.now() - t0, hp: +m[1] }); };
    read(); new MutationObserver(read).observe(el, { childList: true, characterData: true, subtree: true }); };
  const doubleRun = async () => {
    await page.evaluate(() => window.CombatLab.debug.start('basics', 7)); await waitIdle(page);
    await page.evaluate(WATCH);
    await page.tap('#cbvField .cbv-a[data-id="B1"]'); await page.tap('#clab .clab-act[data-k="lab.double"]'); await page.tap('#clab .clab-act[data-k="lab.double"]');
    await waitIdle(page); await page.waitForTimeout(200);
    const hp = await page.evaluate(() => window.__hp);
    const dmg = await page.evaluate(() => window.CombatLab.debug.logTail(40).filter(l => /Dummy Brute·B1 takes/.test(l.text)).map(l => +/takes (\d+)/.exec(l.text)[1]));
    return { hp, dmg };
  };
  { const r1 = await doubleRun(), ch = r1.hp.slice(1), gap = ch.length === 2 ? ch[1].t - ch[0].t : null;
    ok(ch.length === 2 && gap >= 550 && gap <= 950, `1×: B1's HP changes twice, ${gap == null ? '?' : Math.round(gap)} ms apart (target 700 ms)`);
    ok(r1.dmg.length === 2 && ch.length === 2 && ch[0].hp === r1.hp[0].hp - r1.dmg[0] && ch[1].hp === ch[0].hp - r1.dmg[1], `each impact shows only its own hit: ${r1.hp[0].hp} → ${ch[0] && ch[0].hp} (−${r1.dmg[0]}) → ${ch[1] && ch[1].hp} (−${r1.dmg[1]})`);
    // 2×: set the speed during one playback (it persists for the lab session), then the same Double
    await page.evaluate(() => window.CombatLab.debug.start('basics', 7)); await waitIdle(page); await page.tap('#clab [data-c="auto1"]'); await page.tap('#clab [data-c="speed"][data-k="2"]'); await skipAll(page);
    const r2 = await doubleRun(), ch2 = r2.hp.slice(1), gap2 = ch2.length === 2 ? ch2[1].t - ch2[0].t : null;
    ok(ch2.length === 2 && gap2 >= 250 && gap2 <= 520, `2×: the impact interval scales with the speed (${gap2 == null ? '?' : Math.round(gap2)} ms, target 350)`);
    await page.evaluate(() => window.CombatLab.debug.start('basics', 7)); await waitIdle(page); await page.tap('#clab [data-c="auto1"]'); await page.tap('#clab [data-c="speed"][data-k="1"]'); await skipAll(page); }

  /* ===== 3. DoT preset: overlays at rest = engine state; Skip cancels; tooltips on status icons ===== */
  await page.evaluate(() => window.CombatLab.debug.start('dot', 5)); await waitIdle(page);
  await page.tap('#clab [data-c="menu"]'); await page.tap('#clab [data-c="autoA"]');
  let skipChecked = false, statusShot = false;
  for (let i = 0; i < 60; i++) {
    const s = await st(page); if (s.status === 'ended' && !s.playing) break;
    if (s.playing && !skipChecked) {
      await page.waitForTimeout(250);
      if ((await page.evaluate(() => window.CombatLab.debug.bv().transient)) > 0) {
        await page.evaluate(() => window.CombatLab.debug.skip()); await waitIdle(page);
        bvs = await page.evaluate(() => window.CombatLab.debug.bv());
        ok(bvs.transient === 0 && bvs.timers === 0 && bvs.animations === 0, 'Skip cancels every transient animation, timer and element at once');
        skipChecked = true;
      }
    }
    const idle = await page.evaluate(() => { const s = window.CombatLab.debug.state(); return !s.playing; });
    if (idle) {
      const cmp = await page.evaluate(() => { const v = window.CombatLab.debug.view(), want = []; for (const a of v.actors) if (a.alive) for (const k of new Set(a.effects.map(e => e.kind))) want.push(a.id + ':' + k);
        const got = [...document.querySelectorAll('#cbvField .cbv-ov[data-kind]')].map(o => o.closest('.cbv-a').dataset.id + ':' + o.dataset.kind);
        return { want: want.sort(), got: got.sort() }; });
      const ovOk = cmp.got.every(x => cmp.want.includes(x)) && cmp.want.every(x => cmp.got.includes(x) || cmp.got.filter(g => g.startsWith(x.split(':')[0] + ':')).length >= 5);
      if (!ovOk) { ok(false, `overlays at rest match the engine state (want ${cmp.want} got ${cmp.got})`); break; }
      if (cmp.want.length && !statusShot) { await shot(page, 'battle-status-412'); statusShot = true; }
    }
    await page.waitForTimeout(120);
    if ((await st(page)).playing) await skipAll(page);
  }
  ok(skipChecked, 'Skip was exercised during an animated beat');
  ok(statusShot, 'persistent status overlays appeared and matched the engine state at every rest point');
  // view switch at rest: same session, same state
  const fpBattle = await page.evaluate(() => window.CombatLab.debug.fingerprint()), tB = await page.evaluate(() => window.CombatLab.debug.view().t);
  await page.tap('#clab [data-c="menu"]'); await page.tap('#clab [data-c="mode"][data-k="technical"]');
  ok(await page.evaluate(() => window.CombatLab.debug.mode()) === 'technical' && !!(await page.$('#clabTL')) && !(await page.$('#cbvField')) && await page.evaluate(() => window.CombatLab.debug.fingerprint()) === fpBattle && await page.evaluate(() => window.CombatLab.debug.view().t) === tB,
    'switching to Technical View at rest keeps the same session and state (no battlefield, same fingerprint)');
  await page.evaluate(() => window.CombatLab.debug.setMode('battle'));

  /* ===== 4. playback integrity: Battle View = Technical View = Node ===== */
  const runAuto = async (mode, preset, seed) => {
    await page.evaluate(([m, p, sd]) => { window.CombatLab.debug.setMode(m); window.CombatLab.debug.start(p, sd); }, [mode, preset, seed]); await waitIdle(page);
    await page.tap('#clab [data-c="menu"]'); await page.tap('#clab [data-c="autoA"]');
    for (let i = 0; i < 80 && ((await st(page)).status !== 'ended' || (await st(page)).playing); i++) { await page.waitForTimeout(i % 4 ? 30 : 400); if ((await st(page)).playing) await skipAll(page); }
    return page.evaluate(() => ({ fp: window.CombatLab.debug.fingerprint(), rec: window.CombatLab.debug.record(), st: window.CombatLab.debug.state().status }));
  };
  for (const [p, sd] of [['prism', 2], ['boss', 4]]) {
    const vb = await runAuto('battle', p, sd), vt = await runAuto('technical', p, sd);
    const node = E.sim.replay(vb.rec, M.profile());
    ok(vb.st === 'ended' && vb.fp === vt.fp && node.ok && node.fingerprint === vb.fp, `${p} seed ${sd}: Battle View, Technical View and Node give the same fingerprint (${vb.fp})`);
  }
  await page.evaluate(() => window.CombatLab.debug.setMode('battle'));

  /* ===== 5. hold-to-read on a status icon ===== */
  { await page.evaluate(() => window.CombatLab.debug.start('dot', 5)); await waitIdle(page);
    let found = null;
    for (let i = 0; i < 12 && !found; i++) {
      found = await page.evaluate(() => { const e = document.querySelector('#cbvField .cbv-ic[data-tip]'); return e ? e.getAttribute('data-tip') : null; });
      if (found) break;
      const s = await st(page); if (s.status !== 'decision') break;
      await page.tap('#clab [data-c="auto1"]'); await waitIdle(page);
    }
    ok(!!found, `a status icon on the field carries a tooltip (${found})`);
    if (found) {
      const r = await page.evaluate(sel => { const e = document.querySelector(sel); e.scrollIntoView({ block: 'nearest' }); return e.getBoundingClientRect().toJSON(); }, `#cbvField .cbv-ic[data-tip="${found}"]`);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), id: 1 }] });
      await page.waitForTimeout(300); const early = await page.evaluate(() => window.CombatLab.debug.tip());
      await page.waitForTimeout(400); const t = await page.evaluate(() => window.CombatLab.debug.tip()); const txt = await page.evaluate(() => (document.querySelector('#clabTip') || {}).innerText || '');
      await shot(page, 'battle-tooltip-412');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(100);
      ok(!early.visible && t.visible && /t=|time units|ends|Finite|potency|per tick|raw/i.test(txt), `holding (450 ms) a status icon opens its complete explanation ("${txt.split('\n')[0]}")`);
      ok(!(await page.evaluate(() => window.CombatLab.debug.tip())).visible && !(await page.$('#clabSheet')), 'release hides it; the swallowed click opens nothing');
    }
    // hidden page cancels transient visuals
    const s = await st(page);
    if (s.status === 'decision') { await page.tap('#clab [data-c="auto1"]'); await page.waitForTimeout(200);
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
      const h = await page.evaluate(() => window.CombatLab.debug.bv());
      await page.evaluate(() => { delete document.hidden; });
      ok(h.transient === 0 && h.timers === 0 && h.animations === 0, 'a hidden page cancels all transient visuals immediately');
      await waitIdle(page); }
  }

  /* ===== 6. Back, teardown, save isolation ===== */
  await page.evaluate(() => window.SnapmonNav.back());
  ok((await st(page)).screen === 'chooser', 'Back from the battlefield returns to the presets');
  await page.evaluate(() => window.SnapmonNav.back()); await page.waitForTimeout(200);
  ok(await page.evaluate(() => !document.getElementById('clab') && !document.getElementById('clab-style') && !document.getElementById('cbvField') && !document.querySelector('.cbv-t')) && await page.evaluate(() => window.__ls) === ls0,
    'teardown: no lab layer, no battlefield, no transient element, no leftover window/document listeners');
  ok(await page.evaluate(SNAP) === snap0, 'save isolation: storage and backup code unchanged by every Battle View action');
  await ctx.close();

  /* ===== 7. layout 412 / 360 / 320, boss + swarm; reduced motion at 320 ===== */
  for (const vp of [{ width: 412, height: 870 }, { width: 360, height: 740 }, { width: 320, height: 568 }]) {
    const reduce = vp.width === 320;
    ({ ctx, page } = await open(vp, reduce ? { ctx: { reducedMotion: 'reduce' } } : {}));
    await openLab(page);
    for (const p of ['boss', 'swarm']) {
      await page.evaluate(p => window.CombatLab.debug.start(p, 2), p); await waitIdle(page);
      const lay = await page.evaluate(() => { const root = document.getElementById('clab'), f = document.getElementById('cbvField').getBoundingClientRect(), dock = document.getElementById('clabDock').getBoundingClientRect();
        const over = [...root.querySelectorAll('*')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) && !el.closest('.clab-tl') && !el.closest('#cbvFx') && !el.closest('.clab-strip'); }) /* the strip scrolls horizontally (like .clab-tl); it is checked below */.map(el => el.className).slice(0, 5);
        const cards = [...document.querySelectorAll('#cbvField .cbv-a')].map(c => c.getBoundingClientRect()), inside = cards.every(r => r.left >= f.left - 1 && r.right <= f.right + 1);
        const sr = document.getElementById('clabStrip').getBoundingClientRect(), main = document.getElementById('clabMain');
        main.scrollTop = 10000; const sr2 = document.getElementById('clabStrip').getBoundingClientRect(); main.scrollTop = 0;
        const chips = document.querySelectorAll('#clabStrip .clab-sc').length, cyc = document.querySelectorAll('#clabStrip .clab-cyc').length, now = document.querySelectorAll('#clabStrip .clab-sc.cbl-now').length;
        return { over, inside, n: cards.length, fieldH: f.height, dockTop: dock.top, h: innerHeight, sw: document.documentElement.scrollWidth, w: innerWidth,
          strip: { l: sr.left, r: sr.right, b: sr.bottom, h: sr.height, moved: Math.abs(sr2.top - sr.top), chips, cyc, now } }; });
      ok(lay.over.length === 0 && lay.sw <= lay.w && lay.inside, `${vp.width}px ${p}: no horizontal overflow; all ${lay.n} actors inside the field` + (lay.over.length ? ' — ' + lay.over.join(', ') : ''));
      ok(lay.strip.l >= -1 && lay.strip.r <= lay.w + 1 && lay.strip.h <= 44 && lay.strip.b <= lay.dockTop + 1 && lay.strip.moved < 1 && lay.strip.chips >= 5 && lay.strip.cyc >= 1 && lay.strip.now === 1,
        `${vp.width}px ${p}: the turn strip (${lay.strip.chips} turns, ${lay.strip.cyc} cycle marks, current actor marked) fits the width, is ${Math.round(lay.strip.h)} px tall, sits right above the actions and stays put while the battle area scrolls`);
      ok(lay.fieldH > 150 && lay.fieldH < lay.h * 0.8 && lay.dockTop < lay.h, `${vp.width}px ${p}: field ${Math.round(lay.fieldH)} px leaves the action dock on screen`);
      await shot(page, `battle-${p}-${vp.width}`);
      if (p === 'swarm' && !reduce) { // a 15-target sweep: bounded feedback; every live number stays inside the field near its target
        await page.tap('#clab .clab-act[data-k="lab.sweep"]').catch(() => {}); await page.tap('#clab .clab-act[data-k="lab.sweep"]').catch(() => {}); // group action: no selection, two taps
        let maxT = 0, outside = 0, far = 0, shotDone = false; const hitB = new Set();
        for (let i = 0; i < 25; i++) {
          const s = await page.evaluate(() => { const f = document.getElementById('cbvField').getBoundingClientRect(), fb = window.CombatLab.debug.bvFeedback();
            const sprite = id => { const r = document.querySelector(`#cbvField .cbv-a[data-id="${id}"] .cbv-spr`).getBoundingClientRect(); return r.x + r.width / 2; };
            return { t: window.CombatLab.debug.bv().transient, out: fb.filter(x => x.rect.right > f.right + 1 || x.rect.left < f.left - 1).length,
              far: fb.filter(x => x.actor && x.cue === 'dmg' && Math.abs(x.rect.x + x.rect.width / 2 - sprite(x.actor)) > 48).length, n: fb.filter(x => x.cue === 'dmg').length, who: fb.filter(x => ['dmg', 'crit', 'miss', 'block'].includes(x.cue) && x.actor[0] === 'B').map(x => x.actor) }; });
          maxT = Math.max(maxT, s.t); outside += s.out; far += s.far; s.who.forEach(a => hitB.add(a));
          if (s.n >= 4 && !shotDone) { await shot(page, `battle-swarm-hits-${vp.width}`); shotDone = true; }
          await page.waitForTimeout(100);
        }
        const st2 = await page.evaluate(() => window.CombatLab.debug.bv());
        ok(maxT <= 64 && outside === 0 && far === 0 && hitB.size === 15, `${vp.width}px swarm sweep: all ${hitB.size} hit enemies show their number; at most ${maxT} transient elements (cap 64; ${st2.evicted} evicted), every number inside the field and within 48 px of its target`);
        await skipAll(page).catch(() => {});
      }
    }
    if (reduce) {
      await page.tap('#clab [data-c="auto1"]'); let maxA = 0, bob = 0;
      for (let i = 0; i < 30; i++) { const s = await page.evaluate(() => ({ a: window.CombatLab.debug.bv().animations, p: window.CombatLab.debug.state().playing })); maxA = Math.max(maxA, s.a); if (!s.p) break; await page.waitForTimeout(80); }
      bob = await page.evaluate(() => document.querySelectorAll('#cbvField .cbv-bob').length);
      ok(bob === 0 && maxA <= 64, `reduced motion: no idle bob (max ${maxA} simple hold + fade animations)`);
      await waitIdle(page); await page.evaluate(SAMPLE, 2600); await page.tap('#clab [data-c="auto1"]');
      const rr = await page.evaluate(() => window.__sample), Lr = life(rr.groups);
      ok(rr.parts === 0 && !Lr.bad.length && Lr.full >= 1, `reduced motion: feedback is a static hold + fade with the same 1 s + 1 s life, no particles (${Lr.full} complete)` + (Lr.bad.length ? ' — ' + Lr.bad.slice(0, 3).join('; ') : ''));
      await waitIdle(page);
    }
    await ctx.close();
  }

  /* ===== 8. the descriptor seam: a placeholder (non-catalogue, non-pixel) actor ===== */
  ({ ctx, page } = await open({ width: 360, height: 740 }));
  await openLab(page);
  const ph = await page.evaluate(() => {
    const BV = window.CombatLabBattleView, VM = window.CombatLabVisualModel, host = document.createElement('div'); document.body.appendChild(host);
    const view = { t: 0, actors: [{ id: 'A1', side: 'A', name: 'Hero', hp: 10, maxHp: 10, energy: 0, alive: true, effects: [], shield: 0 }, { id: 'B1', side: 'B', name: 'Test creature', hp: 10, maxHp: 10, energy: 0, alive: true, effects: [], shield: 0 }] };
    const inst = BV.mount(host, { view, costumes: { A1: { source: 'snapmon-catalogue', obj: 'owl', rarity: 'epic', role: 'hero', scale: 1, label: 'Hero' }, B1: { source: 'placeholder', label: 'Test creature', aspect: 1.5, scale: 1 } } });
    const st = inst.stats(); const img = host.querySelector('[data-id="B1"] .cbv-img');
    const r = { a: st.descriptors.A1, b: st.descriptors.B1, px: img.classList.contains('cbv-px'), svg: /^data:image\/svg/.test(img.getAttribute('src')) };
    inst.destroy(); host.remove(); return r;
  });
  ok(ph.a.source === 'snapmon-catalogue' && ph.b.source === 'placeholder' && !ph.b.pixelated && !ph.px && ph.svg, 'a placeholder actor (vector, not pixelated) renders through the same descriptor seam beside a catalogue sprite');
  await ctx.close();

  ok(pageErrors.length === 0, 'no page errors' + (pageErrors.length ? ': ' + pageErrors.slice(0, 5).join(' | ') : ''));
  await b.close();
  console.log(errors.length ? `\n${errors.length} Battle View browser check(s) FAILED` : '\nall Battle View browser checks passed');
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
