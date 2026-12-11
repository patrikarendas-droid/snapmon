#!/usr/bin/env node
// V01 lifecycle check (tools/android/v01-lifecycle.js, used by the emulator test) proven against injected faults in the
// real Battle View (headless Chromium): it must PASS a correct lifecycle — also when the first frame after the hit is
// rendered 300 ms late (the CI-emulator situation that the old creation-anchored check reported as "visible after
// 2.15 s") — and it must FAIL a wrong animation duration, a lifecycle that starts late, a fade that starts late and a cue
// that is never removed. Faults are injected only into this test page (Element.prototype.animate wrapper for the view's
// semantic feedback); the game code is unchanged.
// Usage: node tests/e2e-v01-lifecycle.js [url]
'use strict';
const { chromium } = require('playwright');
const V = require('../tools/android/v01-lifecycle.js');
const URL = process.argv[2] || 'http://localhost:8765/index.html';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

// fault injection (init script; runs before the game). Only the view's semantic feedback (el._kind === 'semantic').
function inject(fault) {
  const orig = Element.prototype.animate; let once = false;
  Element.prototype.animate = function (frames, opts) {
    if (this._kind !== 'semantic' || fault === 'none') return orig.call(this, frames, opts);
    if (fault === 'duration') return orig.call(this, frames, Object.assign({}, opts, { duration: opts.duration * 1.2 }));
    if (fault === 'lateFade') return orig.call(this, frames.map(f => f.offset === 0.5 ? Object.assign({}, f, { offset: 0.65 }) : f), opts);
    const a = orig.call(this, frames, opts);
    if (fault === 'jank' && !once && this.classList.contains('cbv-t-num')) { once = true; const e = performance.now() + 300; while (performance.now() < e) { /* main thread busy: the next frame is 300 ms late */ } }
    if (fault === 'lateStart') { a.pause(); setTimeout(() => a.play(), 300); }
    if (fault === 'noCleanup') Object.defineProperty(a, 'onfinish', { set() {}, get() { return null; } });
    return a;
  };
}

async function scenario(b, fault) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript(inject, fault);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL); await page.waitForFunction(() => window.__snapmon && window.SnapmonNav);
  await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; window.__snapmon.actions.settings(); });
  await page.tap('#combatLabCard [data-act="combatLab"]'); await page.waitForFunction(() => window.CombatLab && window.CombatLab.isOpen());
  await page.evaluate(() => { window.CombatLab.debug.setMode('battle'); window.CombatLab.debug.start('basics', 7); });
  await page.waitForFunction(() => !window.CombatLab.debug.state().playing, null, { timeout: 60000 });
  const t = await page.evaluate(() => window.CombatLab.debug.options().find(o => o.action === 'basic').targets.map(x => x[0])[0]);
  await page.tap(`#cbvField .cbv-a[data-id="${t}"]`); await page.tap('#clab .clab-act[data-k="basic"]');
  await page.evaluate(V.sampler, { ms: 4200, read: V.READABLE });
  await page.tap('#clab .clab-act[data-k="basic"]');
  const w = await (await page.waitForFunction(V.collect, null, { timeout: 15000, polling: 100 })).jsonValue();
  await ctx.close();
  return Object.assign(V.evaluate(w), { errs });
}

(async () => {
  const b = await chromium.launch();
  try {
    const n = await scenario(b, 'none');
    ok(n.read >= 1 && n.full >= 1 && !n.bad.length && !n.errs.length, `correct lifecycle passes: ${V.summary(n)}` + (n.bad.length ? ' — ' + n.bad.slice(0, 3).join('; ') : ''));
    const j = await scenario(b, 'jank');
    ok(j.read >= 1 && j.full >= 1 && !j.bad.length && j.latency.max >= 250, `first frame 300 ms late (CI-emulator situation): passes, the latency is measured (${j.latency.max} ms) — ${V.summary(j)}` + (j.bad.length ? ' — ' + j.bad.slice(0, 3).join('; ') : ''));
    ok(j.fromCreation.over > 0 && j.fromCreation.max > V.REQ.gone, `…where the old creation-anchored measure reports it "visible after 2.15 s" (${j.fromCreation.over} sample(s), last seen ${j.fromCreation.max} ms after creation): the run 48 / run 48821252945 false failure`);
    const expect = [['duration', /lifecycle duration 2400 ms/, 'a 20 % longer animation (2.4 s)'], ['lateStart', /after the first frame scheduled once it was rendered/, 'a lifecycle started 300 ms late'],
      ['lateFade', /not mid-fade near 1\.5 s/, 'a fade that starts at 1.3 s instead of 1 s'], ['noCleanup', /never removed|not removed after 2\.15 s/, 'a cue that is never removed (invisible, left in the DOM)']];
    for (const [f, re, what] of expect) {
      const r = await scenario(b, f), hit = r.bad.filter(x => re.test(x));
      ok(hit.length > 0, `detects ${what}: ${hit.length ? hit[0] : 'NOT DETECTED — ' + (r.bad[0] || V.summary(r))}`);
    }
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'all V01 lifecycle checks passed');
  process.exit(fails ? 1 : 0);
})();
