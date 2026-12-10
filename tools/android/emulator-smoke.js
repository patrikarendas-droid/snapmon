#!/usr/bin/env node
/* Android EMULATOR test of the built debug APK (CI: .github/workflows/android-apk.yml). Drives the real app — real
   Android System WebView, real Capacitor bridge, real SaveStore files, real bundled models — through adb, Android's
   UI automator and Playwright's Android support (the debug build's WebView inspector). This is NOT a phone test: no
   real camera sensor, GPU or phone-specific WebView; the owner's phone checklist in docs/ANDROID.md covers those.

   Runs in AIRPLANE MODE (and the app has no INTERNET permission anyway). Checks, in order:
     install + launch, Capacitor bridge, brand-new player, nothing restored, no network
     → the complete Hybrid engine from the APK + a recognition
     → camera permission: Android's real dialog, "Don't allow" → explanation, then "Allow" → preview (virtual camera)
     → Home with the camera open → resume: camera closed, engine still recognises
     → Back closes the camera / returns to Hunt; double Back leaves the app
     → saves: written to the app's private files; survive force-stop; restored from the files after the WebView's own
       storage is wiped; survive an UPDATE to a newer build (higher versionCode, same key); uninstall + install = clean
     → player data + recovery (when RECOVERY_APK and FORWARD_APK are set): a rich synthetic save; a RECOVERY build made
       from an older verified commit (higher versionCode, same key) installs as an update and keeps all of it; the old
       code saves; the current code (FORWARD_APK, higher again) gets everything back; a lower versionCode is refused
       and the save survives that; after uninstall + clean install the Settings backup code restores everything
     → Village Laboratory (dev-only experiment, step 6e): A/B/C + all interiors, real tap/swipe/Back key, memory, benchmark
     → Combat Laboratory (dev-only, Phase 4E-1, step 6f): determinism = Node, real taps (both orders, End turn, long-press
       information window), replay in Node, Back, timing
   Usage: node tools/android/emulator-smoke.js <apk> [<newer-apk>] <screenshot-dir>
          (env RECOVERY_APK, FORWARD_APK, RECOVERY_COMMIT for the recovery drill)
   Writes <screenshot-dir>/emulator-report.md (every check with its result). */
'use strict';
const { _android: android } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const { checkScreens, seed } = require('../../tests/layout-checks');
const args = process.argv.slice(2);
const outDir = args[args.length - 1], apk = args[0], newer = args.length > 2 ? args[1] : null;
const PKG = 'io.github.patrikarendas.snapmon.dev', ACT = 'io.github.patrikarendas.snapmon.MainActivity';
fs.mkdirSync(outDir, { recursive: true });
const results = [];
const ok = (c, msg) => { results.push([c ? 'PASS' : 'FAIL', msg]); console.log(c ? 'ok  ' : 'FAIL', msg); };
const note = msg => { results.push(['NOTE', msg]); console.log('note', msg); };
const adb = c => execSync('adb ' + c, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const tryAdb = c => { try { return adb(c); } catch (e) { return ''; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = name => { try { fs.writeFileSync(path.join(outDir, name + '.png'), execSync('adb exec-out screencap -p')); } catch (e) {} };
const versionCode = () => +((adb(`shell dumpsys package ${PKG}`).match(/versionCode=(\d+)/) || [])[1] || 0);

let device;
// (re)start the app and attach to its WebView; after the app closed itself, the first handle can still be the old,
// dying WebView, so retry until a live page answers
async function launch() {
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      adb(`shell am start -W -n ${PKG}/${ACT}`);
      await sleep(attempt ? 2000 : 300);
      const webview = await device.webView({ pkg: PKG }, { timeout: 240000 });
      const page = await webview.page();
      await page.waitForFunction(() => window.__snapmon && window.SNAPMON_NATIVE && window.SnapmonNav, null, { timeout: 240000 });
      return page;
    } catch (e) { last = e; await sleep(1500); }
  }
  throw last;
}
async function stop() { adb(`shell am force-stop ${PKG}`); await sleep(1500); }
const state = page => page.evaluate(() => { const s = window.__snapmon.S; return { level: s.level, coins: s.coins, monsters: s.monsters.length, storage: window.SNAPMON_NATIVE.storage.status() }; });
const ready = page => page.evaluate(async () => { const r = await Engine.load(); return { r, st: Engine.status.state, err: Engine.status.error, backends: Engine.status.backends, clip: ClipLens.status.info, lens: Lens.status.sources }; });
const recognise = page => page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d');
  x.fillStyle = '#ddd'; x.fillRect(0, 0, 640, 480); x.fillStyle = '#b22'; x.fillRect(220, 140, 200, 220); x.fillStyle = '#eee'; x.fillRect(240, 160, 160, 30);
  const t = performance.now();
  try { const r = await Engine.recognize(c); return { decision: r.rec.decision, top: r.rec.candidates.slice(0, 3).map(c => c.label), ms: Math.round(performance.now() - t) }; } catch (e) { return { error: String(e.message || e) }; }
});
// Android's permission dialog (permission controller) — tap a button by resource id; returns false if not shown
async function tapPermission(ids, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    tryAdb('shell uiautomator dump /sdcard/ui.xml');
    const xml = tryAdb('shell cat /sdcard/ui.xml');
    for (const id of ids) {
      const m = xml.match(new RegExp(`resource-id="[^"]*:id/${id}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`));
      if (m) { adb(`shell input tap ${(+m[1] + +m[3]) >> 1} ${(+m[2] + +m[4]) >> 1}`); return id; }
    }
    await sleep(700);
  }
  return false;
}
// Android's "isn't responding" (ANR) dialog would swallow key presses: report it as a failure and dismiss it (Wait)
async function anrCheck(where, fatal = true) {
  const xml = tryAdb('shell uiautomator dump /sdcard/ui.xml') && tryAdb('shell cat /sdcard/ui.xml');
  if (/isn.t responding|aerr_wait/.test(xml)) {
    const msg = `Android showed "SnapMon Dev isn't responding" (${where})`;
    fatal ? ok(false, msg) : note(msg); shot('emulator-anr-' + where.replace(/\W+/g, '-'));
    const m = xml.match(/resource-id="android:id\/aerr_wait"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (m) adb(`shell input tap ${(+m[1] + +m[3]) >> 1} ${(+m[2] + +m[4]) >> 1}`);
    await sleep(1000); return true;
  }
  return false;
}
const focus = () => (tryAdb('shell dumpsys window').match(/mCurrentFocus=[^\n]*/) || ['?'])[0];
async function pressBack(page, wait = 700) {
  const before = await page.evaluate(() => window.SNAPMON_NATIVE.storage.status().backPresses).catch(() => -1);
  adb('shell input keyevent KEYCODE_BACK'); await sleep(wait);
  const after = await page.evaluate(() => window.SNAPMON_NATIVE.storage.status()).catch(() => null);
  if (!after || after.backPresses <= before) note(`Back press did not reach the game (${before} → ${after && after.backPresses}); focus: ${focus()}`);
  return after && after.lastBack;
}
const bodyHas = (page, re) => page.evaluate(src => new RegExp(src).test(document.body.innerText), re.source);

// canonical JSON (sorted keys) so saves from different code versions compare field by field
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return '…' + b.slice(Math.max(0, i - 60), i + 60) + '…'; };
// in-page helpers (strings: they run inside the app's WebView, also inside OLDER game code during the recovery drill).
// Fingerprint = the whole save minus what legitimately changes: monster display text (each version refreshes saved
// monsters to its own curated writing), curatedRev, hp + lastTick (time-based regeneration). Locks are compared
// separately: an entry may only be missing once it has expired.
const PAGE_CANON = `const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
  const fp = S => { const c = JSON.parse(JSON.stringify(S)); delete c.lastTick; delete c.hp; delete c.curatedRev; delete c.enc.quiet; delete c.enc.disturbed;
    for (const m of c.monsters) { delete m.name; delete m.lore; for (const a of m.abilities || []) delete a.name; } return canon(c); };`;
const SEED_RICH = `() => { ${PAGE_CANON}
  const S = window.__snapmon.S, now = Date.now();
  Object.assign(S, { level: 9, xp: 777, coins: 12345, rp: 31, equipped: 'pistol', hunterName: 'Zoë Test-Hunter' });
  S.mats = { scrap: 21, goo: 13, ecto: 8, prism: 3 }; S.items = { potion: 7, greater: 2, strength: 1, defense: 1, antidote: 4, enhancer: 2, trap: 11, smoke: 3 };
  S.weapons = { sword: 3, pistol: 2, wand: 1, dagger: 0 }; S.charms = { fang: true, battery: true, slipper: true }; S.charmSlots = ['fang', 'battery'];
  S.research = { capture2: 1, medic: 1, spectral: 1, analysis: 1 }; S.questsClaimed = { q_test: now - 5e6 }; S.achievements = { a_test: now - 4e6 };
  S.monsters = []; S.dex = {};
  for (const [obj, rarity, variant] of [['mug', 'common', null], ['apple', 'uncommon', 'spectral'], ['dog', 'rare', 'mutated'], ['lamp', 'epic', 'shiny'], ['cactus', 'legendary', null], ['umbrella', 'common', null]]) {
    const m = createMonster(S, { obj, rarity, variant, word: obj }); recordSighting(S, m);
    m.id = 'm' + (S.nextId++); m.caughtAt = now - 3600e3 * S.nextId; m.level = 2 + S.nextId; m.xp = 5 * S.nextId; S.dex[m.species].caught++; S.monsters.push(m);
  }
  S.monsters[2].nick = 'Old nickname'; S.companion = S.monsters[3].id;
  Object.assign(S.stats, { photos: 40, encounters: 19, wins: 9, losses: 2, captures: 6, battles: 18 });
  S.enc.quiet = { mug: now + 19 * 60e3 }; S.enc.disturbed = { mouse: now + 59 * 60e3, x_light_switch: now + 50 * 60e3 };
  persist(true);
  return { fp: fp(S), monsters: S.monsters.length, level: S.level, hunter: S.hunterName, locks: { quiet: S.enc.quiet, disturbed: S.enc.disturbed } }; }`;
const READ_RICH = `want => { ${PAGE_CANON}
  const S = window.__snapmon.S, now = Date.now();
  const same = (w, g) => Object.keys(w).every(k => g && (g[k] === w[k] || (w[k] <= now && !(k in g))));
  return { fp: fp(S), hunter: S.hunterName, blocked: typeof saveBlocked !== 'undefined' && !!saveBlocked,
    locksOk: !!want && (same(want.quiet, S.enc.quiet) && same(want.disturbed, S.enc.disturbed)),
    build: ((window.SNAPMON_NATIVE || {}).build || {}).versionName || '' }; }`;

(async () => {
  tryAdb(`uninstall ${PKG}`);
  tryAdb('shell cmd connectivity airplane-mode enable');
  note('airplane mode: ' + (tryAdb('shell settings get global airplane_mode_on') === '1' ? 'on' : 'could not be switched on (the app has no INTERNET permission anyway)'));
  adb(`install ${apk}`);
  [device] = await android.devices();
  ok(!!device, 'emulator found: Android ' + tryAdb('shell getprop ro.build.version.release') + ', WebView ' + ((tryAdb('shell dumpsys package com.google.android.webview').match(/versionName=(\S+)/) || [])[1] || '?'));
  const dump = adb(`shell dumpsys package ${PKG}`);
  ok(versionCode() > 0, `installed ${PKG} (versionCode ${versionCode()})`);
  const requested = ((dump.split('requested permissions:')[1] || '').split(/install permissions:|runtime permissions:|User 0:/)[0]).match(/android\.permission\.\w+/g) || [];
  ok(requested.length === 1 && requested[0] === 'android.permission.CAMERA', `requested permissions: ${requested.join(', ')}`);

  // 1. fresh install
  let page = await launch();
  let s = await state(page);
  ok(await page.evaluate(() => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && Platform.name === 'android' && Platform.assets.bundled), 'Capacitor bridge initialised (native Android platform, bundled assets)');
  ok(s.level === 1 && s.monsters === 0 && s.coins === 40, `fresh install: brand-new player (level ${s.level}, ${s.monsters} monsters, ${s.coins} coins)`);
  ok(s.storage.nativeKeys === 0 && s.storage.restored === 0 && !s.storage.hydrateError, `nothing restored on a fresh install (${s.storage.nativeKeys} save files)`);
  const net = await page.evaluate(async () => { try { await fetch('https://example.com/', { mode: 'no-cors', cache: 'no-store' }); return 'reachable'; } catch (e) { return 'blocked'; } });
  ok(net === 'blocked', `no network access from the app (${net})`);
  ok(await page.evaluate(() => !document.querySelector('[data-act="engineDownload"]') && snapState() !== 'download'), 'no download notice');
  shot('emulator-1-start');

  // The emulator has no real GPU: TF.js's WebGL backend runs on SwiftShader (software) and compiles its shaders on the
  // page's main thread, which took > 3 min and triggered Android's "isn't responding" in CI run 4. For the emulator
  // the detector/classifier therefore use TF.js's CPU backend (the developer "Force CPU" switch: the same weights; the
  // engine's own fallback when WebGL fails). The WebGL path is checked on the phone. TinyCLIP is WASM either way.
  await page.evaluate(() => { const S0 = window.__snapmon.S; S0.settings.devUnlocked = true; S0.settings.forceCPU = true; persist(true); return window.SNAPMON_NATIVE.storage.flush(); });
  // an ANR left over from the first launch's automatic engine start on the software GPU is an emulator observation
  await anrCheck('first launch: automatic engine start on the emulator\'s software WebGL — watch the first start on the phone', false);
  await stop();
  page = await launch();
  ok(await page.evaluate(() => Lens.CFG.forceCPU === true), 'emulator: detector/classifier on the TF.js CPU backend (same weights; the emulator GPU is software-only — WebGL is a phone check)');

  // 2. the full Hybrid engine from the APK, offline
  const t0 = Date.now();
  const eng = await ready(page);
  // with the CPU backend the emulator's slow CPU can still keep the page busy for tens of seconds (seen once, CI run 10)
  await anrCheck('engine load on the emulator CPU backend — watch the first start on the phone', false);
  ok(eng.r && eng.st === 'ready', `recognition engine ready offline in ${((Date.now() - t0) / 1000).toFixed(1)} s (${JSON.stringify(eng.backends)}) ${eng.err || ''}`);
  ok(eng.clip && eng.clip.backend === 'wasm' && eng.clip.threads === 1 && eng.clip.labels > 2000, `TinyCLIP: WASM, 1 thread, ${eng.clip && eng.clip.labels} labels, ${eng.clip && eng.clip.modelBytes} model bytes`);
  ok(eng.lens && eng.lens.classifier === 'app' && eng.lens.detector === 'app', 'detector + classifier loaded from the APK');
  let rec = await recognise(page);
  ok(!rec.error && rec.decision, `a picture is recognised on the device: ${rec.error || `${rec.decision} [${rec.top.join(', ')}] in ${rec.ms} ms`}`);

  // 3. camera permission: Android's real dialog
  await page.evaluate(() => { window.__snapmon.actions.openCamera(); });
  const denied = await tapPermission(['permission_deny_button', 'permission_deny_and_dont_ask_again_button']);
  if (!denied) note('camera permission dialog did not appear (cannot test denial on this image)');
  else {
    await page.waitForFunction(() => /Camera permission is off/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
    ok(await bodyHas(page, /Camera permission is off/) && await bodyHas(page, /Android Settings/), '"Don\'t allow" on Android\'s dialog → explanation pointing to Android settings, no crash');
    shot('emulator-2-camera-denied');
    await page.evaluate(() => { document.querySelector('#overlay').innerHTML = ''; render(); });
  }
  await page.evaluate(() => { window.__snapmon.actions.openCamera(); });
  const allowed = await tapPermission(['permission_allow_foreground_only_button', 'permission_allow_button', 'permission_allow_one_time_button']);
  if (!allowed) { note('second permission dialog not shown; granting with pm grant'); tryAdb(`shell pm grant ${PKG} android.permission.CAMERA`); await page.evaluate(() => { document.querySelector('#overlay').innerHTML = ''; window.__snapmon.actions.openCamera(); }); }
  ok(/android\.permission\.CAMERA: granted=true/.test(adb(`shell dumpsys package ${PKG}`)), `camera permission granted (${allowed || 'pm grant'})`);
  const preview = await page.waitForFunction(() => { const v = document.querySelector('#camVideo'); return v && v.videoWidth > 0; }, null, { timeout: 20000 }).then(() => true, () => false);
  if (preview) {
    note('virtual camera preview runs: ' + await page.evaluate(() => { const v = document.querySelector('#camVideo'); return v.videoWidth + 'x' + v.videoHeight + ', zoom ' + JSON.stringify(Platform.camera.zoomInfo()); }));
    shot('emulator-3-camera');
    // 4. Home with the camera open → resume
    adb('shell input keyevent KEYCODE_HOME'); await sleep(2500);
    adb(`shell am start -W -n ${PKG}/${ACT}`); await sleep(2000);
    ok(!(await page.evaluate(() => Platform.camera.isOpen())) && !(await page.$('#camVideo')), 'Home while the camera is open → the camera is stopped; after resume it is closed');
    await page.waitForFunction(() => Engine.status.state === 'ready', null, { timeout: 60000 }).catch(() => {});
    rec = await recognise(page);
    ok(!rec.error && rec.decision, `after background/resume the engine still recognises (${rec.error || rec.ms + ' ms'})`);
    await page.evaluate(() => { window.__snapmon.actions.openCamera(); });
    await page.waitForFunction(() => Platform.camera.isOpen(), null, { timeout: 20000 }).catch(() => {});
    adb('shell input keyevent KEYCODE_BACK'); await sleep(1000);
    ok(!(await page.evaluate(() => Platform.camera.isOpen())), 'hardware Back closes the camera');
  } else note('no camera preview in this emulator image (virtual camera unavailable): preview, Home-with-camera and Back-closes-camera need the phone');

  // 5. hardware Back navigation
  await anrCheck('before Back tests');
  await page.evaluate(() => { document.querySelector('#overlay').innerHTML = ''; render(); window.__snapmon.actions.settings(); });
  await pressBack(page);
  ok(await page.evaluate(() => !document.querySelector('#sheet').innerHTML), 'Back closes an open sheet (Settings)');
  await page.evaluate(() => window.__snapmon.actions.tab('dex'));
  await pressBack(page);
  ok(await page.evaluate(() => window.__snapmon.ui.tab === 'hunt'), 'Back on another tab returns to Hunt');

  // 6. layout in the real WebView with the real Android status/navigation bars (phone bug of build 9: the HUD covered
  //    the top of every screen). Every main tab and sub-page: nothing under the HUD, every control hittable, page end
  //    clears the tab bar; then a REAL touch (adb input tap) on "Shop & Craft", the control that was unreachable.
  {
    const coinsBefore = await page.evaluate(() => window.__snapmon.S.coins);
    await page.evaluate(() => { document.querySelector('#overlay').innerHTML = ''; closeSheet(); });
    await page.evaluate(seed); // five test monsters so the monster grid / sheet exist (emulator test install only)
    const geo = await page.evaluate(() => ({ top: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-top')) || 0,
      bottom: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-bottom')) || 0, w: innerWidth, h: innerHeight, dpr: devicePixelRatio }));
    note(`WebView ${geo.w}x${geo.h} CSS px at ${geo.dpr}x; Android status bar ${geo.top} px, navigation bar ${geo.bottom} px (Capacitor insets)`);
    // Capacitor draws the page under the system bars and passes their sizes as --safe-area-inset-* only with Android
    // System WebView >= 140 (the owner's phone). With an older WebView (the emulator image ships 113) it pads the
    // WebView below the bars instead and the insets are 0, so the phone's condition is ALSO checked with the phone's
    // insets emulated in this real WebView (set exactly as Capacitor sets them).
    const wvMajor = +((tryAdb('shell dumpsys package com.google.android.webview').match(/versionName=(\d+)/) || [])[1] || 0);
    if (wvMajor >= 140) ok(geo.top > 0, `WebView ${wvMajor}: edge-to-edge, the status bar inset reaches the page (${geo.top} px) — the phone's condition`);
    else note(`WebView ${wvMajor} < 140: Capacitor keeps the page below the system bars here (inset ${geo.top} px); the phone's insets are emulated below`);
    const layout = async (tag, insetTop) => {
      const res = await checkScreens(page, tag, insetTop, 800, name => (name === 'gear-arsenal' || name === 'hunt') && shot(`emulator-layout-${tag}-${name}`));
      const bad = res.filter(r => !r[0]);
      ok(!bad.length, `${tag}: layout on every main tab and sub-page (${res.length} checks${bad.length ? '; failed: ' + bad.slice(0, 3).map(r => r[1]).join(' | ') : ''})`);
    };
    await layout('real-insets', geo.top);
    if (geo.top === 0) {
      await page.evaluate(() => { const d = document.documentElement.style; d.setProperty('--safe-area-inset-top', '48px'); d.setProperty('--safe-area-inset-bottom', '24px'); });
      await layout('emulated-phone-insets-48-24', 48);
    }
    await page.evaluate(() => { window.__snapmon.actions.tab('gear'); window.__snapmon.actions.gearTab('arsenal'); window.scrollTo(0, 0); });
    await sleep(800);
    const g = await page.evaluate(() => { const r = e => e.getBoundingClientRect(); const hud = r(document.querySelector('.topbar')), b = r(document.querySelector('[data-act="gearTab"][data-arg="shop"]'));
      return { hudBottom: hud.bottom, top: b.top, x: b.left + b.width / 2, y: b.top + b.height / 2, dpr: devicePixelRatio }; });
    ok(g.top >= g.hudBottom - 0.5, `"Shop & Craft" lies below the HUD at scroll 0 (button top ${Math.round(g.top)}, HUD bottom ${Math.round(g.hudBottom)} CSS px)`);
    // screen position of the WebView from Android's UI dump (0,0 when edge-to-edge), then CSS px x devicePixelRatio
    tryAdb('shell uiautomator dump /sdcard/ui.xml');
    const wv = (tryAdb('shell cat /sdcard/ui.xml').match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]/) || [0, 0, 0]).slice(1).map(Number);
    note(`WebView on screen at ${wv[0]},${wv[1]} px; tapping Shop & Craft at ${Math.round(wv[0] + g.x * g.dpr)},${Math.round(wv[1] + g.y * g.dpr)}`);
    adb(`shell input tap ${Math.round(wv[0] + g.x * g.dpr)} ${Math.round(wv[1] + g.y * g.dpr)}`); await sleep(1000);
    ok(await page.evaluate(() => window.__snapmon.ui.gearTab === 'shop'), 'a real touch on "Shop & Craft" at scroll 0 opens the shop');
    shot('emulator-layout-gear-shop');
    await page.evaluate(c => { window.__snapmon.S.coins = c; window.__snapmon.actions.tab('hunt'); }, coinsBefore);
  }

  // 6b. combat log in the real WebView: open it in a battle, hardware Back closes it and the battle continues
  {
    await page.evaluate(() => { document.querySelector('#overlay').innerHTML = ''; closeSheet(); window.__snapmon.S.hunterName = 'Alex';
      const m = createMonster(window.__snapmon.S, { obj: 'mug', rarity: 'common', word: 'mug' }); m.stats.hp = 999; startBattle(m); });
    await page.waitForFunction(() => window.__snapmon.ui.battle && !window.__snapmon.ui.busy, null, { timeout: 20000 });
    await page.evaluate(() => window.__snapmon.actions.bAttack());
    await page.waitForFunction(() => !window.__snapmon.ui.busy, null, { timeout: 30000 });
    await page.evaluate(() => window.__snapmon.actions.combatLog());
    const rows = await page.evaluate(() => [...document.querySelectorAll('#clList .cl-row')].map(r => r.textContent));
    ok(rows.length >= 3 && rows.some(r => /Alex attacks/.test(r)) && rows.some(r => /−\d+ HP/.test(r)), `combat log opens in a real battle (${rows.length} rows, hunter name, signed HP)`);
    adb('shell input keyevent KEYCODE_BACK'); await sleep(900);
    ok(!(await page.$('#clList')) && await page.evaluate(() => !!window.__snapmon.ui.battle && !!document.querySelector('#battleRoot')), 'hardware Back closes the combat log and returns to the same battle');
    await page.evaluate(() => { window.__snapmon.ui.battle = null; document.querySelector('#overlay').innerHTML = ''; window.__snapmon.ui.busy = false; render(); });
  }

  // 6c. special-variant glow in the real Android WebView (build 20): canvas blur support, a halo that fades into
  //     transparency around a crisp sprite, and screenshots of collection cards and a battle with all four variants
  {
    const fx = await page.evaluate(async () => {
      const S = window.__snapmon.S, add = [];
      for (const obj of ['toilet', 'phone']) for (const v of [null, 'spectral', 'mutated', 'shiny']) { const m = createMonster(S, { obj, rarity: 'rare', variant: v, word: obj }); m.id = 'vfx_' + obj + '_' + (v || 'normal'); S.monsters.push(m); add.push(m.id); }
      const filter = 'filter' in document.createElement('canvas').getContext('2d');
      const m = S.monsters.find(x => x.id === 'vfx_toilet_spectral');
      const img = new Image(); img.src = spriteURL(m.dna, 3); await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let soft = 0, solid = 0;
      for (let i = 3; i < d.length; i += 4) { if (d[i] >= 250) solid++; else if (d[i] >= 8) soft++; }
      // alpha along the middle row from the left edge towards the sprite: the halo must rise gradually
      const y = c.height >> 1, row = []; for (let x = 0; x < c.width >> 1; x += 3) row.push(d[(y * c.width + x) * 4 + 3]);
      return { add, filter, w: img.width, soft, solid, row };
    });
    note(`canvas filter (blur) supported by this Android WebView: ${fx.filter}; Spectral image ${fx.w}px, ${fx.soft} soft glow pixels, ${fx.solid} solid pixels; edge-to-sprite alpha ${fx.row.slice(0, 14).join(',')}`);
    const rise = fx.row.findIndex(a => a > 0), firstSolid = fx.row.findIndex(a => a >= 250);
    ok(fx.w === 156 && fx.soft > 800 && rise >= 0 && firstSolid > rise + 1, 'variant glow in the real WebView: a soft halo fades in before the crisp rim (not a hard-edged border)');
    await page.evaluate(() => { document.querySelector('#overlay').innerHTML = ''; closeSheet(); window.__snapmon.actions.tab('dex'); window.__snapmon.actions.dexView('captured'); window.scrollTo(0, 0); });
    await sleep(1200); shot('emulator-variants-collection');
    await page.evaluate(() => { window.scrollTo(0, 500); }); await sleep(700); shot('emulator-variants-collection-2');
    await page.evaluate(() => { startBattle(window.__snapmon.S.monsters.find(x => x.id === 'vfx_phone_shiny')); });
    await page.waitForFunction(() => window.__snapmon.ui.battle && !window.__snapmon.ui.busy, null, { timeout: 20000 }); await sleep(900);
    shot('emulator-variants-battle-prismatic');
    await page.evaluate(ids => { window.__snapmon.ui.battle = null; document.querySelector('#overlay').innerHTML = ''; window.__snapmon.ui.busy = false;
      const S = window.__snapmon.S; S.monsters = S.monsters.filter(m => !ids.includes(m.id)); window.__snapmon.actions.tab('hunt'); render(); }, fx.add);
  }

  // 6d. battle-screen flash (build 21 fix) in the real Android WebView: a sustained battle with forced critical hits
  //     (screen shakes) and multi-hit attacks; the battle overlay's opacity is sampled on every animation frame and
  //     must stay 1 (build 20: the shake restarted the overlay's fade-in, opacity fell to 0 for ~0.2 s)
  {
    await page.evaluate(() => { document.querySelector('#overlay').innerHTML = ''; closeSheet();
      const S = window.__snapmon.S; S.weapons = { ...S.weapons, pistol: 1 }; S.equipped = 'pistol';
      const m = createMonster(S, { obj: 'teddy', rarity: 'legendary', variant: 'shiny', word: 'teddy' }); m.stats.hp = 5000; startBattle(m); window.__snapmon.ui.busy = false;
      const ov = document.querySelector('#overlay .overlay'); window.__fl = { ov, min: 1, n: 0, replaced: 0, run: true };
      (function tick() { const F = window.__fl, cur = document.querySelector('#overlay .overlay'); if (cur !== F.ov) F.replaced++; if (cur) { F.min = Math.min(F.min, +getComputedStyle(cur).opacity); F.n++; } if (F.run) requestAnimationFrame(tick); })(); });
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => { window.__snapmon.setRNG(() => 0.01); window.__snapmon.actions.bAttack(); });
      await page.waitForFunction(() => !window.__snapmon.ui.busy || !window.__snapmon.ui.battle, null, { timeout: 30000 });
      if (i === 2) shot('emulator-battle-after-crits');
    }
    await sleep(1000);
    const F = await page.evaluate(() => { const F = window.__fl; F.run = false; const B = window.__snapmon.ui.battle;
      return { min: F.min, n: F.n, replaced: F.replaced, crits: B ? B.log.entries.filter(e => e.crit).length : -1, energy: (document.querySelector('#henTxt') || {}).textContent, want: B ? `${B.hero.energy}/${MECH.energy.max} energy` : '' }; });
    note(`battle flash check: ${F.n} frames sampled, ${F.crits} critical hits, minimum overlay opacity ${F.min}`);
    ok(F.n > 100 && F.crits > 0 && F.min === 1 && F.replaced === 0, 'no battle-screen flash in the real WebView: overlay opacity stays 1 on every frame through critical-hit shakes');
    ok(F.energy === F.want, `the energy number matches the engine in the real WebView (${F.energy})`);
    await page.evaluate(() => { window.__snapmon.ui.battle = null; document.querySelector('#overlay').innerHTML = ''; window.__snapmon.ui.busy = false; window.__snapmon.actions.tab('hunt'); render(); });
  }

  // 6e. Village Laboratory (developer-only experiment, feature/android-village-lab) in the real Android WebView:
  //     Settings → Developer & testing → Village Laboratory; A, B and C draw; a REAL touch (adb input tap) on a building
  //     opens its interior in each; all nine interiors are visited; the hardware Back key goes interior → exterior →
  //     chooser → Settings; a real one-finger swipe pans; a benchmark with the same workload for A/B/C; process memory
  //     (PSS) before / during / after; recognition still works afterwards; the save is untouched. Emulator numbers
  //     (SwiftShader software GPU) are NOT phone numbers; two-finger pinch cannot be done with adb input (browser test).
  {
    const pss = () => { const m = tryAdb(`shell dumpsys meminfo ${PKG}`).match(/TOTAL PSS:\s+(\d+)|\n\s+TOTAL\s+(\d+)/); return m ? Math.round(+(m[1] || m[2]) / 1024) : null; };
    await page.evaluate(() => { document.querySelector('#overlay').innerHTML = ''; closeSheet(); const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; persist(true); });
    const fpSave = () => page.evaluate(() => { const c = JSON.parse(JSON.stringify(window.__snapmon.S)); delete c.lastTick; delete c.hp; return JSON.stringify(c); });
    const fp0 = await fpSave(), mem0 = pss(), rec0 = await recognise(page);
    await page.evaluate(() => window.__snapmon.actions.settings());
    await page.click('#villageLabCard [data-act="villageLab"]');
    await page.waitForFunction(() => window.VillageLab && window.VillageLab.isOpen(), null, { timeout: 30000 }).catch(() => {});
    ok(await page.evaluate(() => !!(window.VillageLab && window.VillageLab.isOpen())), 'Village Laboratory opens from Settings → Developer & testing in the real app');
    shot('emulator-lab-chooser');
    tryAdb('shell uiautomator dump /sdcard/ui.xml');
    const wv = (tryAdb('shell cat /sdcard/ui.xml').match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]/) || [0, 0, 0]).slice(1).map(Number);
    const dpr = await page.evaluate(() => devicePixelRatio);
    const realTap = (x, y) => adb(`shell input tap ${Math.round(wv[0] + x * dpr)} ${Math.round(wv[1] + y * dpr)}`);
    const memDuring = {}, lab = {};
    for (const k of ['A', 'B', 'C']) {
      const t0 = Date.now(), entered = await page.evaluate(k => window.VillageLab.debug.enter(k), k);
      if (!entered) { const msg = await page.evaluate(() => (document.querySelector('#vlabMsg') || {}).textContent || ''); ok(false, `${k} starts in the real WebView (${msg})`); continue; }
      await sleep(2500); await anrCheck('lab ' + k, false);
      shot(`emulator-lab-${k}-exterior`);
      const f = await page.evaluate(() => window.VillageLab.debug.frameStats()), d = await page.evaluate(() => window.VillageLab.debug.diag());
      // a real swipe pans (one finger)
      const c0 = await page.evaluate(() => window.VillageLab.debug.state().cam);
      adb(`shell input swipe ${Math.round(wv[0] + 260 * dpr)} ${Math.round(wv[1] + 520 * dpr)} ${Math.round(wv[0] + 180 * dpr)} ${Math.round(wv[1] + 420 * dpr)} 400`); await sleep(900);
      const c1 = await page.evaluate(() => window.VillageLab.debug.state().cam);
      // a real tap on the cottage
      await page.evaluate(() => window.VillageLab.debug.setCam(window.VillageLab.debug.home()));
      const bp = await page.evaluate(() => { const b = window.VL.BUILDINGS[0]; const v = window.VillageLab.debug.renderer().project('exterior', b.x + b.w / 2, b.y + b.h - 0.6, 1); window.VillageLab.debug.setCam({ x: v.x, y: v.y }); return window.VillageLab.debug.project('exterior', b.x + b.w / 2, b.y + b.h - 0.6, 1); });
      await sleep(300); realTap(bp.x, bp.y); await sleep(1500);
      const tapped = (await page.evaluate(() => window.VillageLab.debug.state().scene)) === 'cottage';
      shot(`emulator-lab-${k}-cottage`);
      for (const room of ['workshop', 'kitchen']) { await page.evaluate(id => window.VillageLab.debug.scene(id), room); await sleep(1400); shot(`emulator-lab-${k}-${room}`); }
      memDuring[k] = pss();
      const b1 = await pressBack(page, 1000), s1 = await page.evaluate(() => window.VillageLab.debug.state());
      const b2 = await pressBack(page, 1000), s2 = await page.evaluate(() => window.VillageLab.debug.state());
      lab[k] = { loadMs: d.timings.init, firstFrameMs: d.timings.first, fps: f.fps, medianMs: f.medianMs, p95Ms: f.p95Ms, stats: d.renderer_stats, wallMs: Date.now() - t0 };
      note(`lab ${k} in the emulator WebView (SwiftShader, NOT a phone): load ${d.timings.init} ms, first frame ${d.timings.first} ms, ${f.fps} fps over ${f.windowMs} ms (median ${f.medianMs} / p95 ${f.p95Ms} ms), ${JSON.stringify(d.renderer_stats)}, process PSS ${memDuring[k]} MB`);
      ok(Math.hypot(c1.x - c0.x, c1.y - c0.y) > 10 && c1.zoom === c0.zoom, `${k}: a real one-finger swipe pans the fixed camera in the real WebView`);
      ok(tapped, `${k}: a REAL touch on the cottage opens its interior; workshop and kitchen interiors visited`);
      ok(b1 === 'handled' && s1.scene === 'exterior' && b2 === 'handled' && s2.chooser, `${k}: the hardware Back key goes interior → exterior → chooser (never leaves the app)`);
    }
    const bench = await page.evaluate(() => window.VillageLab.debug.benchmark({ secs: 3 }));
    fs.writeFileSync(path.join(outDir, 'village-lab-emulator-benchmark.json'), JSON.stringify({ note: 'Android 14 emulator, SwiftShader software GPU, WebView 113 — NOT phone measurements', lab, memMB: { before: mem0, during: memDuring }, bench }, null, 1));
    note(`lab benchmark (emulator, same seed/camera/duration): ${bench ? bench.results.map(r => r.error ? r.renderer + ' ' + r.error : `${r.renderer} ${r.scenes.map(x => x.scene[0] + ':' + x.fps).join(' ')}`).join(' | ') : 'not run'}`);
    const b3 = await pressBack(page, 1000);
    ok(b3 === 'handled' && await page.evaluate(() => !window.VillageLab.isOpen() && !document.getElementById('vlab') && /Settings/.test(document.querySelector('#sheet').textContent)), 'the hardware Back key on the chooser leaves the lab and returns to Settings');
    await page.evaluate(() => closeSheet()); await sleep(1500);
    const mem1 = pss(), rec1 = await recognise(page), fp1 = await fpSave();
    note(`process memory (PSS): ${mem0} MB before the lab, ${JSON.stringify(memDuring)} MB inside, ${mem1} MB after leaving; recognition ${rec0.ms} ms before, ${rec1.ms} ms after`);
    ok(!rec1.error && rec1.decision, `recognition still works after the lab in the real WebView (${rec1.ms} ms; before ${rec0.ms} ms)`);
    ok(fp1 === fp0, 'the save is unchanged by the lab (everything but the time-based HP and timestamp)');
    await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devOpen = false; persist(true); });
  }

  // 6f. Combat Laboratory (developer-only, Phase 4E-1) in the real Android WebView: Settings → Developer & testing →
  //     Combat Laboratory; the determinism check (fixed recorded battles) must give EXACTLY the fingerprints Node computes
  //     now with the same engine; a recorded lab battle replays to the same fingerprint in Node; one turn by REAL taps
  //     (action, target card, Confirm); playback; the hardware Back key goes target choice → battle → presets → Settings;
  //     engine time per decision measured in the WebView; the save is untouched. Emulator ≠ phone.
  {
    const LM = require('../../src/combat-lab/model.js'), PE = require('../../src/pve/index.js');
    const nodeDet = LM.determinism(require('../../src/combat-lab/expected.js'));
    await page.evaluate(() => { document.querySelector('#overlay').innerHTML = ''; closeSheet(); const S = window.__snapmon.S; S.settings.devUnlocked = true; S.settings.devOpen = true; persist(true); });
    const fpSave = () => page.evaluate(() => { const c = JSON.parse(JSON.stringify(window.__snapmon.S)); delete c.lastTick; delete c.hp; return JSON.stringify(c); });
    const fp0 = await fpSave();
    await page.evaluate(() => window.__snapmon.actions.settings());
    await page.click('#combatLabCard [data-act="combatLab"]');
    await page.waitForFunction(() => window.CombatLab && window.CombatLab.isOpen(), null, { timeout: 30000 }).catch(() => {});
    ok(await page.evaluate(() => !!(window.CombatLab && window.CombatLab.isOpen())), 'Combat Laboratory opens from Settings → Developer & testing in the real app');
    shot('emulator-combat-lab-chooser');
    const t0 = Date.now(), wv = await page.evaluate(() => { const t = performance.now(), r = window.CombatLab.debug.determinism(); r.ms = performance.now() - t; return r; });
    await anrCheck('combat lab determinism', false);
    ok(wv.matches === wv.total && wv.replayOk && wv.digest === nodeDet.digest && wv.rows.every((r, i) => r.fingerprint === nodeDet.rows[i].fingerprint && r.events === nodeDet.rows[i].events),
      `determinism: ${wv.matches}/${wv.total} recorded battles in the Android WebView give exactly the Node fingerprints and event counts (digest ${wv.digest} = Node ${nodeDet.digest})`);
    note(`combat lab determinism check in the emulator WebView: ${wv.ms.toFixed(0)} ms for ${wv.total} full battles + replays (wall ${Date.now() - t0} ms; emulator, NOT a phone)`);
    // a battle with real taps
    // the real-tap checks below use the Technical View (4E-1V made the Battle View the default; it has its own section)
    await page.evaluate(() => { window.CombatLab.debug.setMode('technical'); window.CombatLab.debug.start('basics', 7); }); await sleep(1500);
    await page.evaluate(() => window.CombatLab.debug.skip()); await sleep(300);
    tryAdb('shell uiautomator dump /sdcard/ui.xml');
    const wvb = (tryAdb('shell cat /sdcard/ui.xml').match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]/) || [0, 0, 0]).slice(1).map(Number);
    const dpr = await page.evaluate(() => devicePixelRatio);
    const realTap = async sel => { const r = await page.evaluate(sel => { const e = document.querySelector(sel); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, sel); adb(`shell input tap ${Math.round(wvb[0] + r.x * dpr)} ${Math.round(wvb[1] + r.y * dpr)}`); await sleep(700); };
    const settle = async () => { for (let i = 0; i < 20; i++) { const x = await page.evaluate(() => { window.CombatLab.debug.skip(); return window.CombatLab.debug.state(); }); if (!x.playing) return x; await sleep(200); } };
    const fresh = x => x.status === 'decision' && x.request.actor === 'A1' && !x.request.used.main && !x.request.used.quick;
    const toA1 = async () => { for (let i = 0; i < 30; i++) { const x = await settle(); if (x.status !== 'decision' || fresh(x)) return x;
      await page.evaluate(() => { const D = window.CombatLab.debug, r = D.state().request, v = D.view(); D.decide(r.used.main ? { end: true } : { action: 'basic', targets: [v.actors.find(a => a.side === 'B' && a.alive).id] }); }); } };
    const dock = () => page.evaluate(() => { const e = document.querySelector('#clab [data-c="endTurn"]'); return { qs: (document.querySelector('#clabSlot-quick') || {}).textContent, ms: (document.querySelector('#clabSlot-main') || {}).textContent, end: !!e, endOn: !!e && !e.disabled, bar: (document.querySelector('#clabTurnbar') || {}).textContent || '', skip: !!document.querySelector('[data-c="skipBonus"]') }; });
    // Build 39 (V03–V05): target first, then the ability twice (prepare, use) — every step a REAL adb tap
    const states = () => page.evaluate(() => window.CombatLab.debug.states());
    // D-046 + D-050 by REAL taps: Quick first (spark on Striker itself) → Main (basic on a tapped enemy) → turn complete, waits → End turn
    let x = await toA1(); const tq = x.request.t; let dk = await dock();
    ok(x.request.slot === 'turn' && dk.qs === 'Available' && dk.ms === 'Available' && dk.end && !dk.endOn && !dk.skip, 'unified dock in the real WebView: Main and Quick Actions Available; End turn visible but disabled before the Main Action');
    await realTap('#clab-A1'); const sp1 = (await states())['lab.spark'];
    await realTap('#clab .clab-act[data-k="lab.spark"]'); const sp2 = (await states())['lab.spark'];
    await realTap('#clab .clab-act[data-k="lab.spark"]'); x = await settle(); dk = await dock();
    ok(sp1 === 'eligible' && sp2 === 'prep' && x.request.actor === 'A1' && x.request.t === tq && x.request.used.quick && !x.request.used.main && dk.qs === 'Used this turn' && !dk.endOn, 'REAL taps: select Striker itself → Spark eligible → prepared → used (Quick first, "Used this turn"); End turn still disabled (Main required)');
    shot('emulator-combat-lab-quick-first');
    const tg = await page.evaluate(() => window.CombatLab.debug.options().find(o => o.action === 'basic').targets.map(t => t[0]));
    await realTap('#clab-' + tg[tg.length - 1]);
    const pk = await page.evaluate(() => window.CombatLab.debug.state()), bs = (await states()).basic;
    await realTap('#clab .clab-act[data-k="basic"]'); const prp = await page.evaluate(() => window.CombatLab.debug.state());
    ok(tg.length >= 1 && pk.pick === tg[tg.length - 1] && bs === 'eligible' && prp.prep && prp.prep.action === 'basic' && prp.prep.targets[0] === tg[tg.length - 1] && !prp.playing, `a REAL tap selects the enemy (${pk.pick}); Basic attack turns eligible; a REAL tap prepares it (nothing executed yet)`);
    shot('emulator-combat-lab-target');
    await realTap('#clab .clab-act[data-k="basic"]');
    const played = await page.evaluate(() => window.CombatLab.debug.state());
    ok((played.log > 2 || played.playing) && played.request.used.main !== false, 'the second REAL tap on the prepared ability uses it (Main Action resolves and plays back)');
    x = await settle(); await sleep(2000); const x2 = await page.evaluate(() => window.CombatLab.debug.state()); dk = await dock();
    ok(x.request.actor === 'A1' && x.request.t === tq && x.request.complete && x2.request.t === tq && dk.endOn && /turn complete/.test(dk.bar), 'Quick → Main: both slots used → the turn WAITS (2 s later still the same turn); "turn complete", End turn enabled (D-050)');
    shot('emulator-combat-lab-turn-complete');
    await realTap('#clab [data-c="endTurn"]'); x = await settle();
    ok(!(x.request && x.request.actor === 'A1' && x.request.t === tq), 'a REAL tap on End turn ends the completed turn');
    // a REAL long press (finger held 1.6 s) on an action shows its information window; releasing hides it; nothing is chosen
    x = await toA1();
    const lp = await page.evaluate(() => { const e = document.querySelector('#clab .clab-act[data-k="lab.strike"]'); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x + b.width * 0.7, y: b.y + b.height / 2 }; });
    const px = Math.round(wvb[0] + lp.x * dpr), py = Math.round(wvb[1] + lp.y * dpr);
    const hold = require('child_process').spawn('adb', ['shell', 'input', 'swipe', String(px), String(py), String(px), String(py), '1600']);
    await sleep(1000); const during = await page.evaluate(() => window.CombatLab.debug.tip());
    shot('emulator-combat-lab-tooltip');
    await new Promise(r => hold.on('close', r)); await sleep(400);
    const afterLp = await page.evaluate(() => ({ tip: window.CombatLab.debug.tip(), st: window.CombatLab.debug.state() }));
    ok(during.visible && during.last && /lab\.strike/.test(during.last.key), 'a REAL long press on an action shows its information window while the finger is down');
    ok(!afterLp.tip.visible && !afterLp.st.prep && !afterLp.st.playing && !afterLp.st.request.used.main, 'releasing hides it immediately; nothing was prepared or executed');
    { const t2 = await page.evaluate(() => window.CombatLab.debug.options().find(o => o.action === 'basic').targets.map(t => t[0])); if ((await page.evaluate(() => window.CombatLab.debug.state().pick)) !== t2[0]) await realTap('#clab-' + t2[0]); }
    await realTap('#clab .clab-act[data-k="basic"]'); await realTap('#clab .clab-act[data-k="basic"]'); x = await settle(); const tm = x.request && x.request.t; dk = await dock();
    ok(x.request && x.request.actor === 'A1' && x.request.used.main && dk.endOn && dk.ms === 'Used this turn', 'REAL taps: Main Action first → End turn enabled, Main shown as used');
    await realTap('#clab [data-c="endTurn"]'); x = await settle();
    ok(!(x.request && x.request.actor === 'A1' && x.request.t === tm), 'a REAL tap on End turn ends the turn with the Quick Action unused');
    await sleep(1500); shot('emulator-combat-lab-playback');
    // the rest of the battle on auto, then the record replays in Node to the same fingerprint
    await page.evaluate(() => { const D = window.CombatLab.debug; document.querySelector('#clab [data-c="menu"]').click(); document.querySelector('#clab [data-c="autoA"]').click(); });
    for (let i = 0; i < 60; i++) { const x = await page.evaluate(() => { window.CombatLab.debug.skip(); return window.CombatLab.debug.state(); }); if (x.status === 'ended' && !x.playing) break; await sleep(250); }
    const fpW = await page.evaluate(() => window.CombatLab.debug.fingerprint()), recW = await page.evaluate(() => window.CombatLab.debug.record());
    const nodeRep = PE.sim.replay(recW, LM.profile());
    ok(nodeRep.ok && nodeRep.fingerprint === fpW, `the battle played in the WebView replays in Node to the same fingerprint (${fpW})`);
    const meas = await page.evaluate(() => window.CombatLab.debug.measures());
    const ms = meas.map(m => m.engineMs).sort((a, b) => a - b);
    note(`combat lab engine time per decision in the emulator WebView: median ${ms[ms.length >> 1].toFixed(1)} ms, max ${ms[ms.length - 1].toFixed(1)} ms over ${ms.length} decisions (the auto-played remainder is one long decision; emulator, NOT a phone)`);
    // 4E-1V Battle View in the real WebView: catalogue sprites render, a REAL tap on an enemy on the field targets it,
    // the attack animates, the same engine gives the same fingerprint (presentation only)
    await page.evaluate(() => { window.CombatLab.debug.setMode('battle'); window.CombatLab.debug.start('basics', 7); }); x = await settle();
    const bvF = await page.evaluate(() => { const f = document.getElementById('cbvField'); return f ? { n: f.querySelectorAll('.cbv-a').length, imgs: [...f.querySelectorAll('.cbv-img')].filter(i => i.complete && i.naturalWidth > 0).length } : null; });
    ok(bvF && bvF.n === 4 && bvF.imgs === 4, `Battle View in the real WebView: 4 actors with rendered catalogue sprites (${bvF && bvF.imgs})`);
    x = await toA1();
    // pinned turn strip (V11) in the real WebView: current actor marked, cycle marks, right above the actions
    const strip = await page.evaluate(() => { const s = document.getElementById('clabStrip'), r = s.getBoundingClientRect(), d = document.getElementById('clabDock').getBoundingClientRect(); return { chips: s.querySelectorAll('.clab-sc').length, now: s.querySelectorAll('.clab-sc.cbl-now').length, cyc: s.querySelectorAll('.clab-cyc').length, above: r.bottom <= d.top + 1, h: r.height }; });
    ok(strip.chips >= 5 && strip.now === 1 && strip.cyc >= 1 && strip.above && strip.h <= 44, `Battle View: the pinned turn strip shows ${strip.chips} turns, the current actor and ${strip.cyc} cycle mark(s) right above the actions (${Math.round(strip.h)} px)`);
    { const t3 = await page.evaluate(() => window.CombatLab.debug.options().find(o => o.action === 'basic').targets.map(t => t[0])); await realTap(`#cbvField .cbv-a[data-id="${t3[0]}"]`); }
    await realTap('#clab .clab-act[data-k="basic"]');
    const selB = await page.evaluate(() => window.CombatLab.debug.state());
    ok(selB.pick && selB.pick[0] === 'B' && selB.prep && selB.prep.action === 'basic' && selB.prep.targets[0] === selB.pick, 'Battle View: a REAL tap on an enemy on the battlefield selects it; a REAL tap prepares Basic attack on it');
    // V01 evidence in the real WebView: an in-page sampler (started before the tap, so adb latency cannot miss the cues)
    await page.evaluate(() => { window.__emu = { n: new Set(), hold: [], mid: [], over: 0, maxT: 0 }; const t0 = performance.now();
      const iv = setInterval(() => { const D = window.CombatLab.debug, fb = D.bvFeedback(), w = window.__emu; w.maxT = Math.max(w.maxT, D.bv().transient);
        // readable cues (numbers / labels) must be fully visible near 1 s; bursts settle at 0.55 by design, so only the fade is checked for them
        const READ = ['dmg', 'crit', 'miss', 'heal', 'absorb', 'energy', 'overheal', 'block', 'label'];
        for (const f of fb) { w.n.add(f.cue + f.actor + f.text + Math.round((performance.now() - f.age) / 50)); const rd = READ.includes(f.cue);
          if (rd && f.age >= 700 && f.age <= 950) w.hold.push(f.opacity); if (rd && f.age >= 1400 && f.age <= 1600) w.mid.push(f.opacity); if (f.age > 2150 && f.opacity > 0.02) w.over++; }
        if (performance.now() - t0 > 3200) clearInterval(iv); }, 50); });
    await realTap('#clab .clab-act[data-k="basic"]'); await sleep(350); shot('emulator-combat-lab-battle-view');
    await sleep(3000); const emu = await page.evaluate(() => ({ n: window.__emu.n.size, hold: window.__emu.hold, mid: window.__emu.mid, over: window.__emu.over, maxT: window.__emu.maxT }));
    const bvMax = emu.maxT;
    ok(emu.n > 0 && emu.hold.length && emu.hold.every(o => o >= 0.95) && emu.mid.length && emu.mid.every(o => o > 0.2 && o < 0.8) && emu.over === 0,
      `V01 in the Android WebView: ${emu.n} feedback cue(s) sampled — numbers fully visible near 1 s (${emu.hold.length} samples, min ${emu.hold.length ? Math.min(...emu.hold).toFixed(2) : '–'}), mid-fade near 1.5 s (${emu.mid.length}, ${emu.mid.length ? Math.min(...emu.mid).toFixed(2) + '–' + Math.max(...emu.mid).toFixed(2) : '–'}), visible after 2.15 s: ${emu.over} (emulator, NOT a phone)`);
    x = await settle(); await sleep(2400); const bvRest = await page.evaluate(() => window.CombatLab.debug.bv()); // V01: feedback lives 2 s (wall clock)
    ok(bvMax <= 64 && bvRest.transient === 0 && bvRest.timers === 0, `Battle View: transient visuals bounded (max ${bvMax}) and gone at rest`);
    // V02 in the real WebView: Double's two hits update B1's HP as two separate impacts ~700 ms apart at 1× (observed HP text)
    await page.evaluate(() => window.CombatLab.debug.start('basics', 7));
    for (let i = 0; i < 40 && (await page.evaluate(() => window.CombatLab.debug.state().playing)); i++) await sleep(150);
    const v02 = await page.evaluate(() => new Promise(res => { const el = document.querySelector('#cbvField .cbv-a[data-id="B1"] .cbv-num'), seen = [], t0 = performance.now();
      const read = () => { const m = /^(\d+)\//.exec(el.textContent); if (m && (!seen.length || seen[seen.length - 1].hp !== +m[1])) seen.push({ t: performance.now() - t0, hp: +m[1] }); };
      read(); const mo = new MutationObserver(read); mo.observe(el, { childList: true, characterData: true, subtree: true });
      window.CombatLab.debug.decide({ action: 'lab.double', targets: ['B1'] });
      setTimeout(() => { mo.disconnect(); res({ seen, speed: window.CombatLab.debug.state().speed }); }, 3000); }));
    const ch = v02.seen.slice(1), gapV = ch.length === 2 ? Math.round(ch[1].t - ch[0].t) : null;
    ok(ch.length === 2 && gapV >= 500 && gapV <= 1200, `V02 in the Android WebView: Double updates B1's HP in two impacts ${gapV == null ? '(' + ch.length + ' changes)' : gapV + ' ms apart'} (target 700 ms at ${v02.speed}×; emulator, NOT a phone)`);
    x = await settle();
    // double tap → inspection (V03). adb `input tap` takes ~0.5 s per tap, so an OS-level double tap cannot be scripted
    // within 300 ms; the two taps are sent as touch events through the WebView's DevTools input (still the real WebView)
    { let dbl = null; try { const cdp = await page.context().newCDPSession(page);
        const r = await page.evaluate(() => { const e = document.querySelector('#cbvField .cbv-a[data-id="B2"]'); e.scrollIntoView({ block: 'center' }); return e.getBoundingClientRect().toJSON(); });
        const pt = [{ x: r.x + r.width / 2, y: r.y + r.height / 3, id: 1 }], one = () => [cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt }), cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })];
        await sleep(400); // let the programmatic scroll finish first (a person does not tap mid-scroll)
        const d0 = await page.evaluate(() => { window.__clabClicks = []; window.__clabUps = []; document.addEventListener('click', () => window.__clabClicks.push(Math.round(performance.now())), true); document.addEventListener('pointerup', e => window.__clabUps.push(Math.round(e.timeStamp)), true); return window.CombatLab.debug.record().decisions.length; });
        // both taps are queued at once (no DevTools round trip between them; each round trip costs ~0.25 s on the emulator)
        await Promise.all([...one(), ...one()]); await sleep(1500);
        dbl = await page.evaluate(d0 => ({ sheet: window.CombatLab.debug.state().sheet, pick: window.CombatLab.debug.state().pick, same: window.CombatLab.debug.record().decisions.length === d0, clicksMsApart: window.__clabClicks.slice(1).map((t, i) => t - window.__clabClicks[i]), inputMsApart: window.__clabUps.slice(1).map((t, i) => t - window.__clabUps[i]) }), d0);
        await page.evaluate(() => { if (window.CombatLab.debug.state().sheet) window.SnapmonNav.back(); }); // only close what opened
      } catch (e) { dbl = { error: String(e.message || e) }; }
      ok(dbl && dbl.sheet && dbl.pick === 'B2' && dbl.same, `double tap on a monster in the Android WebView opens its inspection without executing anything (${JSON.stringify(dbl)}; DevTools touch input, not adb)`); }
    await page.evaluate(() => { document.querySelector('#clab [data-c="menu"]').click(); document.querySelector('#clab [data-c="autoA"]').click(); });
    for (let i = 0; i < 60; i++) { const y = await page.evaluate(() => { window.CombatLab.debug.skip(); return window.CombatLab.debug.state(); }); if (y.status === 'ended' && !y.playing) break; await sleep(250); }
    const fpB = await page.evaluate(() => window.CombatLab.debug.fingerprint()), recB = await page.evaluate(() => window.CombatLab.debug.record());
    const nodeB = PE.sim.replay(recB, LM.profile());
    ok(nodeB.ok && nodeB.fingerprint === fpB, `a Battle View battle in the WebView replays in Node to the same fingerprint (${fpB})`);
    fs.writeFileSync(path.join(outDir, 'combat-lab-emulator.json'), JSON.stringify({ note: 'Android emulator WebView — NOT phone measurements', determinism: { ms: wv.ms, digest: wv.digest, matches: wv.matches, total: wv.total }, decisions: meas }, null, 1));
    shot('emulator-combat-lab-outcome');
    const b1 = await pressBack(page, 900), s1 = await page.evaluate(() => window.CombatLab.debug.state());
    const b2 = await pressBack(page, 900);
    ok(b1 === 'handled' && s1 && s1.screen === 'chooser' && b2 === 'handled' && await page.evaluate(() => !window.CombatLab.isOpen() && !document.getElementById('clab') && /Settings/.test(document.querySelector('#sheet').textContent)), 'the hardware Back key goes battle → presets → Settings (never leaves the app)');
    await page.evaluate(() => closeSheet()); await sleep(500);
    ok(await fpSave() === fp0, 'the save is unchanged by the Combat Laboratory');
    await page.evaluate(() => { const S = window.__snapmon.S; S.settings.devOpen = false; persist(true); });
  }

  // 7. saves
  await page.evaluate(() => { window.__snapmon.S.coins = 4242; persist(true); return window.SNAPMON_NATIVE.storage.flush(); });
  s = await state(page);
  ok(s.storage.written > 0 && s.storage.failures === 0, `saves written to the app's files (${s.storage.written} written, ${s.storage.failures} failed)`);
  const files = tryAdb(`shell run-as ${PKG} ls files/snapmon-store`);
  ok(/k_[0-9a-f]+\.json/.test(files), `save files exist in the app's private storage (${files.split(/\s+/).filter(Boolean).length} files)`);
  const first = await pressBack(page, 400);
  adb('shell input keyevent KEYCODE_BACK'); await sleep(2500);
  if (first !== 'armed') note('first Back on Hunt returned ' + first);
  ok(!new RegExp(`(mResumedActivity|topResumedActivity)[^\\n]*${PKG.replace(/\./g, '\\.')}`).test(tryAdb('shell dumpsys activity activities')), 'double Back on Hunt leaves the app');
  // Android keeps the finished app's process (and its old WebView handle) alive: stop it, then reopen
  await stop();
  page = await launch();
  ok((await state(page)).coins === 4242, 'progress kept after leaving with double Back and reopening');
  await stop();
  page = await launch();
  ok((await state(page)).coins === 4242, 'progress kept after force-stop');
  await stop();
  // wipe ALL of the WebView's own data (localStorage, IndexedDB, caches); the app's files/ directory stays
  const wvBefore = tryAdb(`shell run-as ${PKG} ls app_webview/Default`).split(/\s+/).filter(Boolean);
  tryAdb(`shell run-as ${PKG} rm -rf app_webview`);
  const wvAfter = tryAdb(`shell run-as ${PKG} ls app_webview`);
  ok(wvBefore.length > 0 && !wvAfter, `WebView data wiped (had: ${wvBefore.slice(0, 6).join(', ')})`);
  page = await launch();
  s = await state(page);
  ok(s.coins === 4242 && s.storage.restored > 0, `progress restored from the app's files after the WebView storage was wiped (${s.coins} coins, ${s.storage.restored} keys restored)`);
  await stop();
  const before = versionCode();
  if (newer) {
    adb(`install -r ${newer}`);
    ok(versionCode() > before, `update installed over the old build (versionCode ${before} → ${versionCode()}, same signing key)`);
  } else { adb(`install -r ${apk}`); note('no newer APK given: reinstalled the same build over itself'); }
  page = await launch();
  ok((await state(page)).coins === 4242, 'progress kept after the update');
  ok(await page.evaluate(() => Engine.load()), 'engine starts after the update');
  shot('emulator-4-after-update');

  // 8. player data and code recovery (docs/RECOVERY.md), synthetic data only
  const RECOVERY = process.env.RECOVERY_APK, FORWARD = process.env.FORWARD_APK;
  let backupCode = null, want = null;
  if (RECOVERY && FORWARD && fs.existsSync(RECOVERY) && fs.existsSync(FORWARD)) {
    want = await page.evaluate(`(${SEED_RICH})()`);
    await page.evaluate(() => window.SNAPMON_NATIVE.storage.flush());
    ok(want.monsters >= 6, `rich synthetic save written (${want.monsters} monsters of every rarity/variant, level ${want.level}, hunter "${want.hunter}", 3 hidden locks)`);
    // the backup code exactly as the player gets it: Settings → Back up your progress
    await page.evaluate(() => window.__snapmon.actions.settings());
    backupCode = await page.$eval('#exportBox', e => e.value);
    await page.evaluate(() => closeSheet());
    ok(/^SNAPMON1:/.test(backupCode) && backupCode.length > 2000, `backup code from Settings (${backupCode.length} characters)`);
    await stop();
    // RECOVERY: an APK built from an OLDER verified commit with a HIGHER versionCode, same package and key
    const vc0 = versionCode();
    adb(`install -r ${RECOVERY}`);
    ok(versionCode() > vc0, `recovery build (older code ${process.env.RECOVERY_COMMIT || '?'}) installs as an ordinary UPDATE (versionCode ${vc0} → ${versionCode()})`);
    page = await launch();
    let got = await page.evaluate(`(${READ_RICH})(${JSON.stringify(want.locks)})`);
    ok(/recovery-drill/.test(got.build) && !got.blocked, `the recovery build runs (${got.build}) and loads the save (not refused)`);
    ok(got.fp === want.fp && got.locksOk, `the older code sees every field of the save (collection, encyclopedia, level/XP, coins, items, gear, research, companion, hunter name, locks)${got.fp === want.fp ? '' : ' — differs: ' + firstDiff(want.fp, got.fp)}`);
    await page.evaluate(() => { window.__snapmon.S.coins += 1; persist(true); return window.SNAPMON_NATIVE.storage.flush(); });
    await stop();
    // FORWARD again: the current code (an even higher versionCode)
    adb(`install -r ${FORWARD}`);
    page = await launch();
    got = await page.evaluate(`(${READ_RICH})(${JSON.stringify(want.locks)})`);
    const wantPlus = JSON.parse(want.fp); wantPlus.coins += 1;
    ok(!got.blocked && got.fp === canon(wantPlus) && got.locksOk && got.hunter === want.hunter, `back on the current code (versionCode ${versionCode()}): everything kept, incl. the old code's change, hunter name and locks`);
    await stop();
    // Android refuses a LOWER versionCode over a newer one; the installed app and its save stay as they were
    const vcNow = versionCode();
    let refused = '';
    try { adb(`install -r ${apk}`); } catch (e) { refused = String(e.stderr || e.message); }
    ok(/DOWNGRADE/i.test(refused) && versionCode() === vcNow, `installing an OLDER versionCode over it is refused by Android (${(refused.match(/INSTALL_FAILED_\w+/) || ['?'])[0]})`);
    page = await launch();
    got = await page.evaluate(`(${READ_RICH})(${JSON.stringify(want.locks)})`);
    ok(got.fp === canon(wantPlus), 'the refused downgrade changed nothing: the save is intact');
  } else note('recovery drill skipped: RECOVERY_APK / FORWARD_APK not given');
  await stop();
  adb(`uninstall ${PKG}`);
  adb(`install ${apk}`);
  page = await launch();
  s = await state(page);
  ok(s.coins === 40 && s.level === 1 && s.storage.nativeKeys === 0, `uninstall + install starts clean again (${s.coins} coins, ${s.storage.nativeKeys} save files)`);
  if (backupCode) {
    // the last line of defence after an uninstall: the off-device backup code, pasted into Settings → Restore
    await page.evaluate(() => window.__snapmon.actions.settings());
    // (evaluate, not fill/click: on a fresh install the emulator's first automatic engine start can keep the page busy)
    const restored = await page.evaluate(code => { document.querySelector('#importBox').value = code; window.__snapmon.actions.importSave(); return window.SNAPMON_NATIVE.storage.flush().then(() => window.__snapmon.S.monsters.length); }, backupCode);
    note(`backup code pasted into Settings → Restore on the clean install (${restored} monsters restored)`);
    await stop();
    page = await launch();
    const got = await page.evaluate(`(${READ_RICH})(${JSON.stringify(want.locks)})`);
    ok(got.fp === want.fp && got.locksOk && got.hunter === want.hunter, `after uninstall + clean install, the backup code (Settings → Restore) brings back the whole save and it survives a restart${got.fp === want.fp ? '' : ' — differs: ' + firstDiff(want.fp, got.fp)}`);
  }

  await device.close();
  tryAdb('shell cmd connectivity airplane-mode disable');
  const fails = results.filter(r => r[0] === 'FAIL').length;
  fs.writeFileSync(path.join(outDir, 'emulator-report.md'), '| Result | Check (Android emulator, real APK) |\n|---|---|\n' + results.map(r => `| ${r[0]} | ${r[1].replace(/\|/g, '/')} |`).join('\n') + '\n');
  console.log(fails ? `\n${fails} FAILED` : '\nemulator test passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e); shot('emulator-error');
  fs.writeFileSync(path.join(outDir, 'emulator-report.md'), '| Result | Check |\n|---|---|\n' + results.map(r => `| ${r[0]} | ${r[1]} |`).join('\n') + `\n| FAIL | aborted: ${String(e.message || e).split('\n')[0]} |\n`);
  process.exit(1);
});
