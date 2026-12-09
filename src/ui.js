/* SNAPMON — user interface: screens, photo flow, discovery, battle playback, collection, gear, research, settings. */
'use strict';

let S = loadState();
const ui = { tab: 'hunt', dexView: 'captured', fR: 'all', fF: 'all', gearTab: 'arsenal', labTab: 'research', battle: null, busy: false, pending: null, lastSightings: [] };
const $ = sel => document.querySelector(sel);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wait = ms => new Promise(r => setTimeout(r, ms));
const fmtDate = t => t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
let saveTimer = null;
function persist(now) {
  clearTimeout(saveTimer); if (now) saveState(S); else saveTimer = setTimeout(() => saveState(S), 250);
}
SFX.setMuted(S.settings.muted);

const ICON = {
  hunt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  dex: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/><circle cx="12" cy="8.5" r="1.6" fill="currentColor"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14.5 4.5 19.5 4.5 19.5 9.5 9 20l-3-3z"/><path d="M5 14l5 5M3.5 20.5l2-2"/></svg>',
  lab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 15h9"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
  gallery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.5"/></svg>',
  live: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/></svg>',
};

/* ---------- toasts ---------- */
function toast(msg, kind = '') {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg;
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), 3200);
}

/* ---------- helpers for sprites ---------- */
// variant sprites carry a transparent margin for their rim (sprites.js VFX_PAD); class vfx scales them back to size
const pxCls = dna => 'px' + (hasVfx(dna) ? ' vfx' : '');
function spriteHTML(dna, { size = 160, rarity = 'common', variant = null, cls = '' } = {}) {
  const tier = RARITY[rarity].tier;
  // Prismatic: crisp pixel sparkles in rainbow tints that twinkle in steps (no blur); otherwise the rarity sparks
  const sparks = variant === 'shiny' ? [0, 1, 2, 3, 4, 5].map(i => `<i class="spark px4 t${i % 3}" style="left:${[6, 84, 14, 78, 46, 90][i]}%;top:${[12, 20, 58, 66, 4, 44][i]}%;animation-delay:${(i * 0.37).toFixed(2)}s"></i>`).join('')
    : tier >= 3 ? [0, 1, 2, 3, 4].map(i => `<i class="spark" style="left:${10 + i * 19}%;top:${20 + (i % 3) * 22}%;animation-delay:${i * 0.45}s"></i>`).join('') : '';
  return `<div class="sprite ${variant || ''} ${dna.shape === 'cloth' || dna.shape === 'key' || variant === 'spectral' ? 'hover' : ''} ${cls}" style="--rc:${RARITY[rarity].color};width:${size}px;max-width:100%">
    ${tier >= 2 || variant ? '<i class="aura"></i>' : ''}${sparks}<img class="${pxCls(dna)}" alt="" src="${spriteURL(dna, 5)}" style="width:100%"></div>`;
}
const rarityChip = r => `<span class="chip r" style="color:${RARITY[r].color}">${RARITY[r].name.toUpperCase()}</span>`;
const famChip = f => `<span class="chip" style="color:${FAMILIES[f].color}">${FAMILIES[f].glyph} ${FAMILIES[f].name}</span>`;
const varChip = v => v ? `<span class="chip" style="color:var(--violet)">${variantLabel(v)}</span>` : '';
// monsters always show their official (curated) name; a `nick` stored by older versions stays in the save untouched but
// is no longer shown or editable (renaming was removed)
function monsterTitle(m) { return esc(m.name); }
function catLabel(m) { return m.obj && OBJECTS[m.obj] ? esc(OBJECTS[m.obj].name) : m.cat === 'other' && m.word ? `“${esc(m.word)}”` : esc(CATEGORY[m.cat].name); }
// honest description of how specific a monster's look is (see objectTier in objects.js)
function designLine(obj) {
  const o = OBJECTS[obj], t = objectTier(o);
  if (!o) return 'Generic oddity design.';
  return { dedicated: `Specific ${esc(o.name.toLowerCase())} design.`, composed: `${esc(o.name)} design built from shared parts.`,
    related: `Shares the ${esc(visualSource(o).name.toLowerCase())} design.`, family: `General ${esc(CATEGORY[o.cat].name.split(' /')[0].toLowerCase())} design (no specific ${esc(o.name.toLowerCase())} look yet).` }[t];
}

/* ---------- top bar & tabs ---------- */
function renderTop() {
  regen(S);
  const hs = hunterStats(S), need = xpFor(S.level), hpPct = S.hp / hs.maxHp * 100;
  $('#topbar').innerHTML = `
    <div class="lvl-badge" aria-label="${esc(hunterName(S))}, level ${S.level}"><div><span>LV</span><b>${S.level}</b></div></div>
    <div class="bars">
      <div class="bar-row"><span class="lbl">HP</span><div class="bar hp ${hpPct > 40 ? 'ok' : ''}"><i style="width:${hpPct}%"></i></div><span class="val">${S.hp}/${hs.maxHp}</span></div>
      <div class="bar-row"><span class="lbl">XP</span><div class="bar xp"><i style="width:${S.xp / need * 100}%"></i></div><span class="val">${S.xp}/${need}</span></div>
    </div>
    <div class="top-right">
      <div class="wallet"><span class="c">${S.coins}¢</span><span class="r">${S.rp} RP</span></div>
      <button class="icon-btn" data-act="mute" aria-label="${S.settings.muted ? 'Unmute sound' : 'Mute sound'}">${S.settings.muted ? ICON.mute : ICON.sound}</button>
      <button class="icon-btn guide-btn" data-act="guide" aria-label="Guide: how to play">?</button>
      <button class="icon-btn" data-act="settings" aria-label="Settings and save data">${ICON.cog}</button>
    </div>`;
}
function claimableQuests() { return activeQuests(S).filter(q => questProgress(S, q) >= q.target).length; }
function renderTabs() {
  const tabs = [['hunt', 'Hunt'], ['dex', 'Monsters'], ['gear', 'Gear'], ['lab', 'Lab']];
  const dot = { lab: claimableQuests() > 0 || RESEARCH.some(r => !S.research[r.id] && S.rp >= r.cost && (!r.req || S.research[r.req])) };
  $('#tabs').innerHTML = tabs.map(([id, label]) => `<button class="${ui.tab === id ? 'on' : ''}" data-act="tab" data-arg="${id}" aria-current="${ui.tab === id}">${ICON[id]}${label}${dot[id] ? '<i class="dot"></i>' : ''}</button>`).join('');
}
function render() {
  renderTop(); renderTabs();
  const el = $('#screen');
  el.innerHTML = ({ hunt: huntScreen, dex: dexScreen, gear: gearScreen, lab: labScreen })[ui.tab]();
  el.classList.remove('screen-enter'); void el.offsetWidth; el.classList.add('screen-enter');
}

/* ---------- HUNT ---------- */
function huntScreen() {
  const hs = hunterStats(S), low = S.hp < hs.maxHp * 0.35;
  const quests = activeQuests(S);
  const ghost = S.monsters.length ? S.monsters[S.monsters.length - 1].dna : null;
  const live = false;
  return `${saveBlockedHTML()}
  <section class="viewfinder" id="vf">
    ${live ? '<video id="liveVideo" autoplay playsinline muted></video>' : ''}
    ${ghost && !live ? `<img class="vf-ghost ${pxCls(ghost)}" alt="" src="${spriteURL(ghost, 3)}">` : ''}
    <i class="vf-corner tl"></i><i class="vf-corner tr"></i><i class="vf-corner bl"></i><i class="vf-corner br"></i><i class="vf-sweep"></i>
    ${live ? '' : `<div class="vf-center"><div><h1>Monsters hide <em>in plain sight</em></h1>
      <p>${S.stats.photos === 0 ? 'Photograph a real object near you — a mug, a shoe, a plant — and the Spirit Lens will reveal what lives inside it.' : 'Explore. Unusual objects hide unusual monsters.'}</p></div></div>`}
    <div class="vf-hud"><span class="rec">SPIRIT CAM</span><span>${S.stats.photos} SNAPS · ${Object.keys(S.dex).length} OBJECTS</span></div>
  </section>
  <div class="shutter-row">
    <button class="side-btn" data-act="tab" data-arg="dex"><span class="ic">${ICON.dex}</span>Monsters</button>
    ${snapButtonHTML()}
    <button class="side-btn" data-act="tab" data-arg="lab"><span class="ic">${ICON.lab}</span>Orders</button>
  </div>
  ${lensChipHTML()}
  ${godModeOn(S) ? '<div class="test-banner" style="text-align:center">GOD MODE IS ON · developer · your HP cannot drop in battles</div>' : ''}
  ${low ? `<div class="card warn row"><div class="grow"><b>You're badly hurt.</b><div class="small muted">Monsters hit hard. Heal up before your next hunt — you also recover slowly over time.</div></div>
    ${S.items.potion ? `<button class="btn small" data-act="quickHeal">Drink potion (${S.items.potion})</button>` : `<button class="btn small" data-act="tab" data-arg="gear">Shop</button>`}</div>` : ''}
  <section class="card">
    <div class="section-title"><h2>Hunter's orders</h2><span class="small muted">${Object.keys(S.questsClaimed).length}/${QUESTS.length} done</span></div>
    ${quests.length ? quests.map(questHTML).join('') : '<p class="muted">Every order is complete. You are a legend of the hunt.</p>'}
  </section>
  ${ui.lastSightings.length ? `<section class="stack"><div class="section-title"><h2>Recent sightings</h2></div>
    <div class="sightings">${ui.lastSightings.map(s => `<div class="sighting"><img class="${pxCls(s.dna)}" alt="" src="${spriteURL(s.dna, 3)}">${esc(s.name.split(',')[0])}<br><span style="color:${RARITY[s.rarity].color}">${s.outcome}</span></div>`).join('')}</div></section>` : ''}
  <p class="notice">Your photos stay on this phone. The Spirit Lens recognises objects on-device, then the image is thrown away.</p>`;
}
function saveBlockedHTML() {
  if (!saveBlocked) return '';
  const why = saveBlocked.reason === 'newer' ? `Your saved progress was made by a newer SNAPMON (save format ${saveBlocked.version}) than this one (format ${SAVE_VERSION}). This usually means the game was rolled back to an older version.`
    : 'Your saved progress could not be read.';
  return `<div class="card warn stack"><b>Saved progress not loaded</b><p class="small" style="margin:0">${why} It has <b>not</b> been changed or deleted: this session will not save over it. Open Settings to copy it as a backup code.</p></div>`;
}
function questHTML(q) {
  const p = questProgress(S, q), done = p >= q.target;
  const rw = Object.entries(q.reward).map(([k, v]) => rewardLabel(k, v)).join(', ');
  return `<div class="quest"><h3>${esc(q.name)}</h3>${done ? `<button class="btn small primary" data-act="claim" data-arg="${q.id}">Claim</button>` : `<span class="small muted num">${p}/${q.target}</span>`}
    <p>${esc(q.desc)} <span style="color:var(--flash)">· ${esc(rw)}</span></p><div class="bar"><i style="width:${p / q.target * 100}%"></i></div></div>`;
}

/* ---------- photo flow ---------- */
/* ---------- live camera (the only way to hunt: no gallery, no file upload) ---------- */
async function openCamera() {
  closeSheet();
  if (ui.cameraOpening || Platform.camera.isOpen()) return; // double taps
  // first hunt on this phone: say once what will be downloaded (this is information, not a choice of recogniser)
  if (snapState() === 'download' && !ui.engineNoticeOk) return showEngineNotice();
  // the camera opens only with a ready engine; "Snap another" buttons on result screens wait on the loading screen
  if (!Engine.ready()) { if (Engine.status.state === 'failed') return showEngineFailed(null, Engine.status.kind); return showEngineLoading(openCamera); }
  ui.cameraOpening = true; ui.snapping = false;
  const t0 = performance.now(), blocks = watchMainThread();
  $('#overlay').innerHTML = `<div class="overlay camera"><div class="overlay-inner cam-inner">
    <div class="sheet-head"><h2>Spirit Camera</h2><button class="btn small ghost" data-act="camClose">Close</button></div>
    <div class="cam-frame" id="camFrame"><video id="camVideo" autoplay playsinline muted></video><i class="vf-corner tl"></i><i class="vf-corner tr"></i><i class="vf-corner bl"></i><i class="vf-corner br"></i><i class="vf-sweep"></i>
      <div class="cam-status" id="camStatus"><span><i class="spin"></i> Starting camera…</span></div></div>
    <div class="zoom-row" id="zoomRow" hidden><button class="btn small ghost" data-act="camZoom" data-arg="-" aria-label="Zoom out">−</button>
      <input type="range" id="zoomRange" aria-label="Zoom" min="1" max="3" step="0.1" value="1"><button class="btn small ghost" data-act="camZoom" data-arg="+" aria-label="Zoom in">+</button><span class="small num" id="zoomVal">1.0×</span></div>
    <p class="small" id="camLensHint" style="text-align:center;margin:0;color:var(--flash)" hidden></p>
    <p class="muted small" style="text-align:center;margin:0">Fill the frame with one real object. The photo is analysed on this phone and never saved.</p>
    <div class="cam-controls"><button class="shutter" id="camShutter" data-act="camSnap" aria-label="Take photo" disabled>SNAP</button></div>
  </div></div>`;
  const v = $('#camVideo');
  try {
    await Platform.camera.open(v); // resolves once the preview is really showing frames
    ui.cameraOpening = false;
    if ($('#camVideo') !== v) { Platform.camera.close(v); return; } // closed (or reopened) while starting
    const st = $('#camStatus'); if (st) st.remove();
    syncShutter();
    setupZoom(v);
    ui.camStartMs = Math.round(performance.now() - t0);
    setTimeout(() => { ui.camLongestBlock = blocks.stop(); }, 1500);
  } catch (e) { ui.cameraOpening = false; blocks.stop(); Platform.camera.close(v); if ($('#camVideo') === v) showCameraError(e); }
}
/* Main-thread blocks while the camera starts (Chrome's Long Tasks API). A frozen or blank viewfinder for about a second
   means something held the main thread; the longest block is shown in the developer panel next to the camera time. */
function watchMainThread() {
  let longest = 0, obs = null;
  try { obs = new PerformanceObserver(list => { for (const e of list.getEntries()) longest = Math.max(longest, Math.round(e.duration)); }); obs.observe({ type: 'longtask', buffered: false }); } catch (e) { obs = null; }
  return { stop() { try { obs && obs.disconnect(); } catch (e) {} obs = null; return longest; } };
}
// zoom controls: buttons, slider and two-finger pinch on the viewfinder; hidden if the camera offers no zoom at all
function setupZoom(v) {
  const z = Platform.camera.zoomInfo(), row = $('#zoomRow'), range = $('#zoomRange'), frame = $('#camFrame');
  if (!row || !z || z.max <= z.min) return;
  Object.assign(range, { min: z.min, max: z.max, step: z.step, value: z.value });
  row.hidden = false; row.dataset.kind = z.kind;
  let busy = false, want = null;
  const apply = async val => {
    want = val; if (busy) return; busy = true;
    try { while (want != null) { const x = want; want = null; const got = await Platform.camera.setZoom(x, v); range.value = got; $('#zoomVal').textContent = (got / z.min).toFixed(1) + '×'; } }
    catch (e) { /* the camera refused this zoom level: keep the previous one */ }
    busy = false;
  };
  ui.camZoom = { info: z, apply, get value() { return +range.value; } };
  range.addEventListener('input', () => apply(+range.value));
  let pinch = null;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  frame.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: dist(e.touches), z: +range.value }; }, { passive: true });
  frame.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { e.preventDefault(); apply(pinch.z * dist(e.touches) / pinch.d); } }, { passive: false });
  frame.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });
}
function showCameraError(e) {
  const d = Platform.camera.describe(e);
  $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="justify-content:center;text-align:center;gap:14px">
    <h2 style="font-size:26px">${esc(d.title)}</h2><p>${esc(d.text)}</p>
    <p class="small muted">Hunting needs the live camera. Saved photos cannot be used.</p>
    <button class="btn primary block" data-act="openCamera">Try again</button>
    <button class="btn ghost block" data-act="closeOverlay">Back</button></div></div>`;
}
function closeCamera() { Platform.camera.close($('#camVideo')); ui.camZoom = null; ui.cameraOpening = false; $('#overlay').innerHTML = ''; render(); }
function camSnap() {
  const v = $('#camVideo'); if (!v || !v.videoWidth || ui.snapping || !Engine.ready()) return; // one shot, ready engine only
  ui.snapping = true; const btn = $('#camShutter'); if (btn) btn.disabled = true;
  SFX.shutter();
  const tSnap = performance.now();
  const canvas = Platform.camera.capture(v); // exactly the region the viewfinder shows (including zoom)
  v.pause(); ui.camZoom = null; // the stream stops once the next screen is on screen (recognizeFlow), never before
  beginIdentify(canvas, canvas.toDataURL('image/jpeg', 0.85), tSnap);
}

// Android app only: which APK this is (the website shows nothing here)
function nativeBuildLine() {
  const n = window.SNAPMON_NATIVE; if (!n || !n.build) return '';
  const b = n.build, st = n.storage && n.storage.status ? n.storage.status() : null;
  return `<p class="small muted">Android app ${esc(b.versionName || '')}${b.devTools ? ' · DEVELOPMENT BUILD' : ''}${st && st.failures ? ` · ${st.failures} save copies failed (${esc(st.lastError)})` : ''}</p>
    <button class="btn small ghost" data-act="licences">Open-source licences</button>`;
}
// Android app only: the third-party notices packaged with the APK (THIRD_PARTY_NOTICES.md + font licences)
async function showLicences() {
  let text = 'The licence list could not be read.';
  try { text = await (await fetch('THIRD_PARTY_NOTICES.md')).text(); } catch (e) {}
  openSheet(`<div class="sheet-head"><h2>Licences</h2><button class="btn small ghost" data-act="settings">Back</button></div>
    <pre class="small" style="white-space:pre-wrap;word-break:break-word;margin:0">${esc(text)}</pre>`);
}
/* ---------- the recognition engine: one-time notice, progress, status ---------- */
const MB = b => Math.max(1, Math.round(b / 1048576));
async function showEngineNotice() {
  const bytes = await Engine.downloadBytes();
  $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="justify-content:center;gap:14px">
    <h2 style="font-size:26px">One-time download</h2>
    <p>SNAPMON recognises objects with AI that runs <b>on this phone</b>. Its recognition engine (up to about <b>${MB(bytes)} MB</b>) downloads once and stays saved for next time. Parts you already have are not downloaded again.</p>
    <p class="small muted">Photos are never uploaded to any AI service. Wi-Fi is recommended. While it downloads you can keep using the rest of the game.</p>
    <button class="btn primary block" data-act="engineDownload">Download now (${MB(bytes)} MB)</button>
    <button class="btn ghost block" data-act="closeOverlay">Not now</button></div></div>`;
}
function engineProgressHTML() {
  const E = Engine.status, pct = E.total ? Math.min(100, Math.round(E.loaded / E.total * 100)) : 0;
  return `<div class="stack" id="engineProgress" style="gap:6px"><div class="bar xp"><i style="width:${pct}%"></i></div>
    <div class="small muted">${E.state === 'ready' ? 'Recognition engine ready.' : esc(E.stage || 'Starting…')} ${E.total ? `· ${MB(E.loaded)} / ${MB(E.total)} MB` : ''}</div></div>`;
}
// loading screen used before the first hunt; continues with next() once the engine is ready
async function showEngineLoading(next) {
  $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="justify-content:center;gap:14px">
    <h2 style="font-size:26px">Preparing the recognition engine</h2>
    ${engineProgressHTML()}
    <p class="small muted">Recognition runs on this phone. This happens once; next time it starts from the saved copy.</p>
    <button class="btn ghost block" data-act="closeOverlay">Continue in the background</button></div></div>`;
  const ok = await Engine.load();
  if (!$('#engineProgress')) return; // player left the screen; loading carries on
  if (ok) { S.settings.engineCached = true; persist(); next(); } else showEngineFailed(null, Engine.status.kind);
}
function engineStatusLine() {
  const E = Engine.status;
  if (E.state === 'ready') return `Ready · ${E.backends.lens === 'webgl' ? 'GPU' : 'CPU'} detector, ${E.backends.clip === 'webgpu' ? 'GPU' : 'CPU'} vocabulary model.`;
  if (E.state === 'loading') return `Loading: ${esc(E.stage)}${E.total ? ` (${MB(E.loaded)} / ${MB(E.total)} MB)` : ''}.`;
  if (E.state === 'failed') return `Could not start: ${esc(E.error)}.`;
  if (Platform.assets.bundled) return 'Built into the app; starts when you open the game.';
  return S.settings.engineCached ? 'Saved on this phone; starts when you open the game.' : 'Not downloaded yet.';
}
/* SNAP only works when the Spirit Lens (the recognition engine) is ready. While it loads, wakes up, re-checks itself
   after the app was in the background, or has failed, the button is really disabled (not just dimmed). Before the very
   first download it opens the one-time download notice instead (no capture can start without the engine). */
function snapState() {
  const E = Engine.status;
  if (Engine.ready()) return 'ready';
  if (E.state === 'failed') return 'failed';
  if (E.state === 'idle' && !S.settings.engineCached && !Platform.assets.bundled) return 'download'; // the Android app has it built in
  return 'waking';
}
function snapButtonHTML() {
  const st = snapState(), off = st === 'waking' || st === 'failed';
  const label = { ready: 'Open the Spirit Camera', download: 'Download the Spirit Lens to start hunting', waking: 'SNAP is unavailable while the Spirit Lens wakes up', failed: 'SNAP is unavailable: the Spirit Lens could not start' }[st];
  return `<button class="shutter ${off ? 'waiting' : ''}" id="huntSnap" data-act="openCamera" aria-label="${label}" ${off ? 'disabled aria-disabled="true"' : ''}>${st === 'waking' ? '<span class="waking">WAKING</span>' : 'SNAP'}</button>`;
}
// the camera's own shutter: needs live frames AND a ready engine
function syncShutter() {
  const btn = $('#camShutter'); if (!btn) return;
  const v = $('#camVideo'), frames = !!(v && v.videoWidth && !$('#camStatus'));
  btn.disabled = !(frames && Engine.ready()) || !!ui.snapping;
  const hint = $('#camLensHint'); if (hint) { const waiting = frames && !Engine.ready(); hint.hidden = !waiting; hint.textContent = Engine.status.state === 'failed' ? 'The Spirit Lens could not start. Close the camera and tap Retry.' : 'Spirit Lens waking up… SNAP unlocks in a moment.'; }
}
function lensChipHTML() {
  const E = Engine.status;
  const dot = E.state === 'ready' ? 'var(--good)' : E.state === 'failed' ? 'var(--danger)' : 'var(--flash)';
  const pct = E.total ? ' ' + Math.round(E.loaded / E.total * 100) + '%' : '';
  const txt = E.state === 'ready' ? 'Spirit Lens ready' : E.state === 'loading' ? 'Spirit Lens loading' + pct : E.state === 'failed' ? 'Spirit Lens could not start' : S.settings.engineCached ? 'Spirit Lens asleep' : 'Spirit Lens not downloaded';
  const btn = E.state === 'failed' ? '<button class="btn small" data-act="lensPrepare">Retry</button>' : '';
  return `<div class="lens-chip" id="lensChip"><i style="background:${dot}" class="${E.state === 'loading' ? 'pulse' : ''}"></i><span class="grow">${txt}</span>${btn}</div>`;
}
Engine.onChange(() => {
  const chip = $('#lensChip'); if (chip) chip.outerHTML = lensChipHTML();
  const snap = $('#huntSnap'); if (snap) snap.outerHTML = snapButtonHTML();
  syncShutter();
  const pr = $('#engineProgress'); if (pr) pr.outerHTML = engineProgressHTML();
  const st = $('#lensStatus'); if (st) st.textContent = lensStatusText().replace(/&[a-z]+;/g, '');
  // Settings: only the engine row and the developer readouts change; the sheet itself is never rebuilt for progress
  if (!ui.engineRowQueued && $('#engineRow')) {
    ui.engineRowQueued = true;
    requestAnimationFrame(() => {
      ui.engineRowQueued = false;
      // keep what the player is looking at in place: the row never shrinks while Settings is open, and when it grows
      // while scrolled out of view above, the sheet scrolls by the same amount
      const row = $('#engineRow');
      if (row) {
        const sh = row.closest('.sheet'), h0 = row.offsetHeight, above = sh && row.getBoundingClientRect().top < sh.getBoundingClientRect().top;
        row.style.minHeight = h0 + 'px'; row.innerHTML = engineRowHTML();
        const d = row.offsetHeight - h0; if (above && d > 0) sh.scrollTop += d;
      }
      const b = $('#devBackends'); if (b) b.textContent = backendsText();
      const l = $('#devLoadMs'); if (l) l.textContent = loadTimesText();
    });
  }
});

/* ---------- recognition flow: photo → Hybrid engine → (pick among AI suggestions) → encounter scan ----------
   There is no manual entry: only objects the engine actually recognised can be hunted. */
function beginIdentify(img, url, tSnap = performance.now()) {
  const hash = Photo.analyze(img).hash; // whole-photo similarity fingerprint (repeat-photo detection)
  ui.pending = { img, url, hash, thumb: S.settings.keepPhotos ? Photo.thumbnail(img) : null, rec: null, t0: Date.now(), tSnap };
  recognizeFlow();
}
/* v0.4.4: the Analysing screen (with the photo just taken) must be ON SCREEN before recognition starts. With the
   detector on the CPU backend, recognition holds the page's main thread for about a second; started straight after
   the shutter (as before), the browser could not paint in between, so the camera area went blank (white or black)
   for that second. Now: decode the photo, let two frames be painted, and only then stop the camera and recognise.
   The scan sweep and spinner are compositor animations, so they keep moving even while the CPU detector works. */
async function paintFirst(p) {
  const img = $('#lensFrame img');
  if (img && img.decode) { try { await Promise.race([img.decode(), wait(300)]); } catch (e) {} }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  p.paintMs = Math.round(performance.now() - (p.tSnap || performance.now()));
}
function lensFrame(p, extra = '') {
  return `<div class="photo-frame" id="lensFrame"><img alt="Your photo" src="${p.url}">${extra}<i class="vf-corner tl"></i><i class="vf-corner tr"></i><i class="vf-corner bl"></i><i class="vf-corner br"></i></div>`;
}
function lensStatusText() {
  const E = Engine.status;
  if (E.state === 'loading') return `Starting the recognition engine: ${esc(E.stage)}${E.total ? ` (${MB(E.loaded)} / ${MB(E.total)} MB)` : ''}…`;
  if (E.state === 'ready') return 'Looking for objects… (runs on this phone)';
  return '';
}
const devOn = () => DEV_TOOLS && !!S.settings.devUnlocked; // DEV_TOOLS=false (game.js) removes all developer tools from a release build
async function recognizeFlow() {
  const p = ui.pending; if (!p) return;
  $('#overlay').innerHTML = `<div class="overlay scanning"><div class="overlay-inner" style="justify-content:center">
    <div class="sheet-head"><h2>Spirit Lens</h2><button class="btn small ghost" data-act="cancelPhoto">Cancel</button></div>
    ${lensFrame(p, '<i class="vf-sweep"></i><div class="scan-hud"><div class="lens-tag"><i class="spin"></i> ANALYSING <span id="lensClock">0.0s</span></div></div>')}
    <p class="muted" style="text-align:center" id="lensStatus">${lensStatusText()}</p></div></div>`;
  const clock = setInterval(() => { const el = $('#lensClock'); if (!el || ui.pending !== p) return clearInterval(clock); el.textContent = ((Date.now() - p.t0) / 1000).toFixed(1) + 's'; }, 100);
  const fail = kind => { clearInterval(clock); if (ui.pending === p) showEngineFailed(p, kind); };
  await paintFirst(p);
  Platform.camera.close(); // the photo is on screen now; release the camera
  if (ui.pending !== p) return clearInterval(clock);
  persist(true); // save progress before the memory-heavy part (Android may stop a page that runs out of memory)
  if (Engine.status.state !== 'ready') {
    const ok = await Engine.load();
    if (ui.pending !== p) return clearInterval(clock);
    if (!ok) return fail(Engine.status.kind);
  }
  let r; const blocks = watchMainThread();
  try { r = await Engine.recognize(p.img); }
  catch (e) { blocks.stop(); return fail(e.kind); }
  ui.snapTimes = { paintMs: p.paintMs, recognizeBlockMs: blocks.stop() };
  clearInterval(clock);
  if (ui.pending !== p) return;
  p.rec = r.rec; p.clip = r.clip; p.prodOnly = { decision: r.prodOnly.decision, reason: r.prodOnly.reason, top: ftTop(r.prodOnly) }; p.prodCands = r.prodOnly.candidates;
  if (!S.settings.engineCached) { S.settings.engineCached = true; persist(); }
  if (devOn() && S.settings.fieldTest) return showFieldTest(p);
  if (p.rec.decision === 'unknown') return showUnknown(p);
  if (p.rec.decision === 'auto') return showIdentified(p, 0);
  showChoices(p);
}
/* ---------- field test (developer mode) ----------
   Records what each model said and the tester's verdict in a SEPARATE store (snapmon.fieldtest.v1). Nothing here ever
   feeds back into recognition, and a field-test photo never creates an encounter. */
const FT_KEY = 'snapmon.fieldtest.v1';
const ftLoad = () => { try { return JSON.parse(Platform.storage.get(FT_KEY) || '[]'); } catch (e) { return []; } };
// "new" = logged after the newest entry already copied out, so each field-test round can be sent on its own
const ftNew = () => { const after = +(Platform.storage.get(FT_KEY + '.copied') || 0); return ftLoad().filter(e => e.t > after); };
const ftSave = list => Platform.storage.set(FT_KEY, JSON.stringify(list.slice(-500)));
function ftTop(rec) { return (rec.candidates || []).slice(0, 3).map(c => ({ obj: c.obj, label: c.label, conf: +c.conf.toFixed(3) })); }
function showFieldTest(p) {
  const rec = p.rec, clip = p.clip, hybrid = true; // Hybrid is the standard; the other two are shown for comparison only
  const prodRec = p.prodOnly || { decision: rec.decision, reason: rec.reason, top: ftTop(rec) }, prodTop = prodRec.top;
  const colour = colourDiagnostics(p);
  const clipTop = clip ? clip.regions[0].ranked.slice(0, 3).map(x => ({ obj: x.obj, label: x.label, p: +x.p.toFixed(3) })) : null;
  p.ft = { v: 2, t: Date.now(), prod: { decision: prodRec.decision, reason: prodRec.reason, top: prodTop, ms: rec.debug && rec.debug.times && rec.debug.times.total },
    clip: clip ? { accepted: clip.regions[0].accepted, why: clip.regions[0].why, top: clipTop, ms: clip.totalMs, inferMs: clip.inferMs, backend: clip.backend } : p.clipError ? { error: p.clipError } : null,
    hybrid: hybrid ? { decision: rec.decision, reason: rec.reason, top: ftTop(rec), ms: rec.debug.engine && rec.debug.engine.totalMs } : null,
    engine: { id: Engine.ID, backends: Engine.status.backends }, colour: colour && colour.log, marks: {} };
  const nm = x => esc(x.obj && OBJECTS[x.obj] ? OBJECTS[x.obj].name : x.label);
  // verdict buttons match what the lens did: an answer is right / in the list / wrong; no answer is rightly unknown or a miss
  const ANSWERED = [['top1', 'Right'], ['top3', 'Right one is in the list'], ['wrong', 'Wrong']];
  const UNANSWERED = [['rejected_ok', 'Rightly unknown'], ['missed_guess', 'Missed, but its best guess was right'], ['rejected_bad', 'Missed']];
  const markRow = (model, label, answered) => `<div class="stack" style="gap:6px"><b class="small">${label}</b><div class="row wrap">${(answered ? ANSWERED : UNANSWERED)
    .map(([k, l]) => `<button class="fchip" data-act="ftMark" data-arg="${model}:${k}">${l}</button>`).join('')}</div></div>`;
  $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="gap:12px">
    <div class="sheet-head"><h2>Field test</h2><button class="btn small ghost" data-act="cancelPhoto">Close</button></div>
    <p class="small muted" style="margin:0">No monster is created in field-test mode. Your answers are stored separately and are never used for recognition.</p>
    <div class="photo-frame" id="lensFrame"></div>
    <div class="card small stack" style="gap:4px"><b>Detector + classifier alone</b> <span class="muted">${esc(prodRec.decision)} (${esc(prodRec.reason)}) · ${p.ft.prod.ms || '?'} ms</span>
      <div>${prodTop.length ? prodTop.map((x, i) => `${i + 1}. ${nm(x)} <span class="muted">${Math.round(x.conf * 100)}%</span>`).join('<br>') : '<span class="muted">nothing accepted</span>'}</div></div>
    ${clipTop ? `<div class="card small stack" style="gap:4px"><b>TinyCLIP alone</b> <span class="muted">${clip.regions[0].accepted ? 'accepted' : 'rejected: ' + esc(clip.regions[0].why)} · ${clip.totalMs} ms · ${esc(clip.backend)}</span>
      <div>${clipTop.map((x, i) => `${i + 1}. ${nm(x)} <span class="muted">score ${(x.p * 100).toFixed(1)}</span>`).join('<br>')}</div></div>` : p.clipError ? `<div class="card small">Experimental lens failed: ${esc(p.clipError)}</div>` : ''}
    ${hybrid ? `<div class="card small stack" style="gap:4px"><b>Hybrid (what a player gets)</b> <span class="muted">${esc(rec.decision)} (${esc(rec.reason)}) · ${p.ft.hybrid.ms || '?'} ms · ${esc(Object.values(Engine.status.backends).join(' + '))}</span>
      <div>${p.ft.hybrid.top.length ? p.ft.hybrid.top.map((x, i) => `${i + 1}. ${nm(x)}`).join('<br>') : '<span class="muted">nothing</span>'}</div></div>` : ''}
    ${colour ? colour.html : ''}
    ${hybrid ? markRow('hybrid', 'Hybrid verdict', rec.decision !== 'unknown') : ''}${markRow('prod', 'Detector + classifier verdict', prodRec.decision !== 'unknown')}${clipTop ? markRow('clip', 'TinyCLIP verdict', clip.regions[0].accepted) : ''}
    ${colour ? `<div class="stack" style="gap:6px"><b class="small">Colour verdict</b><div class="row wrap">${[['right', 'Colours match the object'], ['background', 'Background leaked in'], ['wrong', 'Wrong colours']].map(([k, l]) => `<button class="fchip" data-act="ftMark" data-arg="colour:${k}">${l}</button>`).join('')}</div></div>` : ''}
    <input class="search" id="ftTruth" maxlength="60" placeholder="What was it really? (optional, for the test log only)" autocomplete="off">
    <button class="btn primary block" data-act="ftSave">Save result &amp; take another</button>
    ${debugHTML(rec)}
  </div></div>`;
  drawDetections(p);
}
// Answered: right / list / wrong. Not answered: rightly unknown / missed. v1 entries (before the verdict fix) used
// 'rejected_ok' for some wrong answers too, so those are counted from the logged decision, not the verdict.
/* Colour diagnostics for the field test: which region was used, which pixels counted as the object (cyan) and which
   were rejected as background (dimmed), the extracted swatches, and the monster those colours produce. */
function colourDiagnostics(p) {
  const c = p.rec.candidates[0]; if (!c) return null;
  const pal = Photo.palette(p.img, c.box, { mask: true }); if (!pal) return null;
  const o = OBJECTS[c.obj];
  const dna = makeDNA({ obj: c.obj, cat: o ? o.cat : 'other', rarity: 'common', seed: 12345, photo: { hue: pal.primary[0], sat: pal.primary[1] / 100, lit: pal.primary[2] / 100, pal } });
  // preview: the downscaled photo with the sampled object pixels highlighted
  const w = p.img.width, h = p.img.height, k = Math.min(1, 160 / Math.max(w, h)), cv = document.createElement('canvas');
  cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  const g = cv.getContext('2d');
  const sx = cv.width / pal.mask.w, sy = cv.height / pal.mask.h, st = pal.mask.step;
  g.drawImage(p.img, 0, 0, w, h, 0, 0, cv.width, cv.height); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = 'rgba(80,240,220,0.9)'; for (const [x, y] of pal.mask.obj) g.fillRect(x * sx, y * sy, st * sx, st * sy);
  g.fillStyle = 'rgba(255,90,110,0.55)'; for (const [x, y] of pal.mask.bg) g.fillRect(x * sx, y * sy, st * sx, st * sy);
  if (c.box) { g.strokeStyle = '#ffcf5a'; g.lineWidth = 2; g.strokeRect(c.box[0] * cv.width, c.box[1] * cv.height, c.box[2] * cv.width, c.box[3] * cv.height); }
  const sw = (lab, hex) => hex ? `<span class="swatch" style="background:${hex}"></span>${lab}` : '';
  const S_ = pal.swatches;
  return {
    log: { primary: S_.primary, secondary: S_.secondary, highlight: S_.highlight, shadow: S_.shadow, conf: pal.conf, method: pal.method, objectShare: pal.fgShare, ms: pal.ms },
    html: `<div class="card small stack" style="gap:6px"><b>Colours (${esc(pal.conf)}, ${esc(pal.method)}, ${pal.ms} ms)</b>
      <div class="row" style="align-items:flex-start;gap:10px"><img src="${cv.toDataURL()}" alt="colour sampling" style="width:55%;border-radius:8px;image-rendering:pixelated">
        <div class="stack" style="gap:4px">${spriteHTML(dna, { size: 96 })}</div></div>
      <div class="row wrap" style="gap:10px">${sw('primary', S_.primary)} ${sw('secondary', S_.secondary)} ${sw('highlight', S_.highlight)} ${sw('shadow', S_.shadow)}</div>
      <span class="muted">Cyan: pixels used as the object · red: rejected as background · yellow: selected region. Object pixels ${Math.round(pal.fgShare * 100)}% of the region.</span></div>`,
  };
}
function ftStats(list) {
  const blank = () => ({ n: 0, answered: 0, right: 0, inList: 0, unknownOk: 0, missed: 0, ms: [] }), m = { prod: blank(), clip: blank(), hybrid: blank() };
  for (const e of list) for (const k of ['prod', 'clip', 'hybrid']) {
    const v = e.marks && e.marks[k], r = e[k]; if (!v || !r) continue; const s = m[k]; s.n++;
    const answered = k === 'clip' ? r.accepted : r.decision !== 'unknown';
    if (answered) { s.answered++; if (v === 'top1') s.right++; if (v === 'top1' || v === 'top3') s.inList++; }
    else if (v === 'rejected_ok') s.unknownOk++; else s.missed++;
    if (r.ms) s.ms.push(r.ms);
  }
  return m;
}
function ftSummaryHTML() {
  const list = ftLoad(), st = ftStats(list), pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
  const row = (k, l) => { const s = st[k], ms = s.ms; if (!s.n) return ''; return `<tr><td>${l}</td><td>${s.n}</td><td>${pct(s.right, s.answered)}</td><td>${pct(s.inList, s.answered)}</td><td>${s.unknownOk} / ${s.missed}</td><td>${ms.length ? ms.sort((a, b) => a - b)[ms.length >> 1] + ' / ' + ms[ms.length - 1] : '–'}</td></tr>`; };
  return `<div class="debug small"><table><tr><th></th><th>photos</th><th>right when it answered</th><th>right one in list</th><th>right unknown / missed</th><th>ms median / worst</th></tr>${row('prod', 'Production')}${row('clip', 'Experimental')}${row('hybrid', 'Hybrid')}</table></div>
    <p class="small muted" style="margin:0">${list.length} field-test photos logged on this phone.</p>`;
}

// recognition timings per backend combination (every hunt), so TinyCLIP's CPU time can be measured on a real phone
function perfHTML() {
  const log = Engine.perfLog(), groups = {};
  for (const e of log) { const k = `${e.backends.lens === 'webgl' ? 'GPU' : 'CPU'} detector + ${e.backends.clip === 'webgpu' ? 'GPU' : 'CPU'} TinyCLIP`; (groups[k] = groups[k] || []).push(e); }
  const q = (a, f) => { a = a.filter(x => x != null).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * f))] : '–'; };
  const rows = Object.entries(groups).map(([k, l]) => `<tr><td>${k}</td><td>${l.length}</td><td>${q(l.map(e => e.clipInferMs), .5)} / ${q(l.map(e => e.clipInferMs), .9)}</td><td>${q(l.map(e => e.clipMs), .5)}</td><td>${q(l.map(e => e.ms), .5)} / ${q(l.map(e => e.ms), .9)}</td></tr>`).join('');
  return `<div class="debug small"><b>Recognition timings (ms, every hunt)</b>${rows ? `<table><tr><th></th><th>photos</th><th>TinyCLIP model median / p90</th><th>TinyCLIP total median</th><th>whole engine median / p90</th></tr>${rows}</table>` : '<p class="muted" style="margin:4px 0 0">No photos recognised yet.</p>'}</div>
    <div class="row wrap"><button class="btn small grow" data-act="perfExport">Copy timings (${log.length})</button><button class="btn small" data-act="perfClear">Clear timings</button></div>
    <div class="row wrap"><button class="btn small grow" data-act="rejExport">Copy "Wrong object" reports (${rejLog().length})</button></div>`;
}

const ENGINE_FAIL = "SnapMon's recognition engine couldn't run on this device. Please check for system updates or try again.";
function showEngineFailed(p, kind) {
  const E = Engine.status;
  const msg = {
    download: ['The recognition engine could not download', 'SNAPMON recognises objects on your phone, but its models must be downloaded once. The download failed or was interrupted. Check your connection and try again; nothing broken is kept.'],
    offline: ['You are offline', 'The recognition engine has to be downloaded once. Connect to the internet and try again. After that it works offline.'],
    timeout: ['Recognition took too long', 'The recognition engine did not finish in time. Close other apps, then try again.'],
    memory: ['Not enough memory', ENGINE_FAIL + ' Closing other apps may help.'],
    unsupported: ['This browser cannot run the recognition engine', ENGINE_FAIL],
    crash: ['The recognition engine stopped', ENGINE_FAIL],
    busy: ['Still thinking', 'The engine was busy with another photo. Try again.'],
  }[kind] || ['The recognition engine could not run', ENGINE_FAIL];
  $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="justify-content:center;text-align:center;gap:14px">
    <h2 style="font-size:26px">${msg[0]}</h2><p>${msg[1]}</p>
    <p class="small muted">No monster was created${p ? ' and the photo was not stored' : ''}. Your collection, gear and settings still work.</p>
    ${S.settings.debugLens ? `<p class="small muted" style="word-break:break-word">Details: ${esc(kind || '')} · ${esc(E.error || '')}</p>` : ''}
    <button class="btn primary block" data-act="${p ? 'lensRetry' : 'engineDownload'}">Try again</button>
    <button class="btn ghost block" data-act="${p ? 'cancelPhoto' : 'closeOverlay'}">Back</button></div></div>`;
}
function showUnknown(p) {
  const reason = p.rec.reason;
  S.stats.unrecognized = (S.stats.unrecognized || 0) + 1; persist();
  SFX.nothing();
  const msg = reason === 'person' ? ['Just a human', 'Humans are (mostly) not monsters. Point the lens at an object.']
    : reason === 'scene' ? ['Too much going on', 'That looks like a place, not an object. Get closer to one thing.']
    : ['Unknown object', 'No supernatural signature detected.'];
  $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="justify-content:center;text-align:center;gap:14px">
    ${lensFrame(p)}
    <h2 style="font-size:28px;color:var(--muted)">${msg[0]}</h2>
    <p style="font-size:17px">${msg[1]}</p>
    <p class="small muted">Tips: fill the frame with a single object, use good light, and hold steady. Everyday things work best: food, furniture, gadgets, pets, plants.</p>
    ${debugHTML(p.rec)}
    <button class="btn primary block" data-act="openCamera">Take another photo</button>
    <button class="btn ghost block" data-act="cancelPhoto">Back</button></div></div>`;
}
function candLine(c) {
  const o = OBJECTS[c.obj], name = o ? o.name : CATEGORY[c.cat].name;
  const same = o && o.name.toLowerCase() === String(c.label).toLowerCase();
  // a rule-5 suggestion carries a raw CLIP share, not a confidence, so it shows no percentage
  const score = c.src === 'clip' && /^(5|5b|6|alt)$/.test(String(c.rule)) ? 'second opinion' : Math.round(c.conf * 100) + '%';
  return `<b>${esc(same ? o.name : c.label)}</b> <span class="muted">${same ? '' : '· ' + esc(name) + ' '}· ${score}</span>`;
}
/* An identification is never committed by itself: the player looks at it as long as they like and then explicitly
   taps "Scan for monsters" (the only way to reach the encounter roll) or "Wrong object". There is no timer. */
function showIdentified(p, i) {
  const c = p.rec.candidates[i];
  SFX.click();
  $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="justify-content:center;gap:14px" id="identRoot">
    <div class="sheet-head"><h2>Object identified</h2><button class="btn small ghost" data-act="cancelPhoto">Cancel</button></div>
    <div class="photo-frame" id="lensFrame"></div>
    <div class="card ident"><div class="grow">${candLine(c)}<div class="bar"><i style="width:${c.conf * 100}%"></i></div></div></div>
    <div class="row"><button class="btn primary grow" data-act="pickCand" data-arg="${i}">Scan for monsters</button><button class="btn" data-act="wrongObject" data-arg="${i}">Wrong object</button></div>
    ${debugHTML(p.rec)}
  </div></div>`;
  drawDetections(p, i);
}
/* "Wrong object": nothing is rolled or created for a rejected identification. The player may pick one of the other
   objects the models themselves proposed for THIS photo (never free text, never arbitrary objects), or retake it. */
const REJ_KEY = 'snapmon.rejections.v1', ALT_MIN = 0.05, ALT_MAX = 4;
const rejLog = () => { try { return JSON.parse(Platform.storage.get(REJ_KEY) || '[]'); } catch (e) { return []; } };
function altCandidates(p) {
  const out = [], seen = new Set(p.rejected || []), add = c => { if (!c || !c.obj || !OBJECTS[c.obj] || seen.has(c.obj) || out.length >= ALT_MAX) return; seen.add(c.obj); out.push(c); };
  for (const c of p.rec.candidates) add(c);
  for (const c of p.prodCands || []) if (c.conf >= Lens.CFG.MIN_CONF) add(c);
  for (const r of (p.clip && p.clip.regions) || []) for (const x of r.ranked || []) if (x.p >= ALT_MIN) add({ label: x.label, obj: x.obj, cat: OBJECTS[x.obj] && OBJECTS[x.obj].cat, conf: x.p, box: r.box, src: 'clip', rule: 'alt' });
  return out;
}
function wrongObject(p, rejectedObjs) {
  p.rejected = [...new Set([...(p.rejected || []), ...rejectedObjs])];
  p.rejections = (p.rejections || 0) + 1;
  try { // local developer/field-test feedback only; photos are never stored or sent anywhere
    const log = JSON.parse(Platform.storage.get(REJ_KEY) || '[]');
    log.push({ t: Date.now(), v: GAME_VERSION, engine: Engine.ID, rejected: rejectedObjs, decision: p.rec.decision, reason: p.rec.reason, round: p.rejections,
      shown: p.rec.candidates.slice(0, 4).map(c => ({ obj: c.obj, conf: +(+c.conf).toFixed(3), src: c.src })) });
    Platform.storage.set(REJ_KEY, JSON.stringify(log.slice(-300)));
  } catch (e) {}
  // one round of alternatives per photo; rejecting those too means: retake
  const alts = p.rejections > 1 ? [] : altCandidates(p);
  p.alts = alts;
  $('#overlay').innerHTML = alts.length ? `<div class="overlay"><div class="overlay-inner" style="gap:12px">
    <div class="sheet-head"><h2>Which one is it?</h2><button class="btn small ghost" data-act="cancelPhoto">Cancel</button></div>
    <p class="muted small" style="margin:0">These are the other possibilities the lens found in this photo. If none of them is right, take another photo.</p>
    <div class="photo-frame" id="lensFrame"></div>
    <div class="stack">${alts.map((c, i) => `<button class="list-item cand" data-act="pickAlt" data-arg="${i}" style="text-align:left">
      <span class="num-badge">${i + 1}</span><span class="grow">${candLine(c)}</span></button>`).join('')}</div>
    <button class="btn primary block" data-act="retakePhoto">None of these: retake photo</button>
  </div></div>` : `<div class="overlay"><div class="overlay-inner" style="justify-content:center;text-align:center;gap:14px">
    <div class="photo-frame" id="lensFrame"></div>
    <h2 style="font-size:26px">SnapMon couldn't identify this object</h2>
    <p>The lens has no other credible suggestion for this photo. Try again: get closer, fill the frame with the object, and use good light.</p>
    <button class="btn primary block" data-act="retakePhoto">Retake photo</button>
    <button class="btn ghost block" data-act="cancelPhoto">Back</button></div></div>`;
  drawDetections(p, -1);
}
function showChoices(p) {
  const rec = p.rec, multi = rec.reason === 'multiple';
  $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="gap:12px">
    <div class="sheet-head"><h2>${multi ? 'Several objects detected' : rec.reason === 'disagree' ? 'The lenses disagree' : rec.reason === 'second-opinion' ? 'Could it be this?' : 'The lens has a few ideas'}</h2><button class="btn small ghost" data-act="cancelPhoto">Cancel</button></div>
    <p class="muted small" style="margin:0">${multi ? 'Which one are you hunting?' : 'It is not completely sure. Which of these did you photograph?'} Every option comes from the lens's own analysis of your photo.</p>
    <div class="photo-frame" id="lensFrame"></div>
    <div class="stack">${rec.candidates.map((c, i) => `<button class="list-item cand" data-act="pickCand" data-arg="${i}" style="text-align:left">
      <span class="num-badge">${i + 1}</span><span class="grow">${candLine(c)}</span></button>`).join('')}</div>
    <button class="btn block" data-act="wrongObject" data-arg="all">Wrong object: none of these</button>
    ${debugHTML(rec)}
  </div></div>`;
  drawDetections(p);
}
function drawDetections(p, only) {
  const frame = $('#lensFrame'); if (!frame) return;
  const img = p.rec.image, c = document.createElement('canvas');
  c.width = img.width; c.height = img.height; c.className = 'det-canvas';
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
  const lw = Math.max(2, img.width / 160);
  p.rec.candidates.forEach((cd, i) => {
    if (!cd.box || (only != null && i !== only)) return;
    const [x, y, w, h] = cd.box.map((v, k) => v * (k % 2 ? img.height : img.width));
    ctx.strokeStyle = '#7cf5d3'; ctx.lineWidth = lw; ctx.setLineDash([lw * 3, lw * 2]); ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]); ctx.fillStyle = '#7cf5d3'; const s = Math.max(18, img.width / 18);
    ctx.fillRect(x, y, s * 1.1, s * 1.1); ctx.fillStyle = '#062019'; ctx.font = `700 ${s * 0.8}px sans-serif`; ctx.fillText(String(i + 1), x + s * 0.3, y + s * 0.85);
  });
  frame.appendChild(c);
}
function debugHTML(rec) {
  if (!S.settings.debugLens || !rec) return '';
  const d = rec.debug, pct = v => (v * 100).toFixed(1) + '%', T = d.times || {};
  const rows = (arr, f) => arr.length ? arr.map(f).join('') : '<tr><td colspan="3" class="muted">none</td></tr>';
  return `<details class="debug" open><summary>Recognition debug</summary>
    <div class="small">Decision: <b>${esc(d.decision)}</b> (${esc(d.reason)}) · thresholds: recognise ≥ ${pct(d.thresholds.min)}, auto ≥ ${pct(d.thresholds.auto)}, boxes ≥ ${pct(d.thresholds.detMin)}</div>
    <div class="small">Time: <b>${T.total} ms</b> total (lens start-up ${T.lensLoad} ms) · detect ${T.detect ?? '–'} ms · classify ${T.classify ?? '–'} ms · crops ${T.crops ?? '–'} ms · backend ${esc(d.backend)} · models: ${esc(Object.entries(d.sources).map(([k, v]) => k + '=' + v).join(', '))}</div>
    <table><tr><th colspan="3">Whole photo (MobileNet top 5)</th></tr>${rows(d.full, r => `<tr><td>${esc(r.label)}</td><td>${pct(r.prob)}</td><td>${esc(r.map)}</td></tr>`)}
    <tr><th colspan="3">Detected objects (COCO-SSD)</th></tr>${rows(d.detections, r => `<tr><td>${esc(r.label)}</td><td>${pct(r.score)}</td><td>${esc(r.map)}</td></tr>`)}
    <tr><th colspan="3">Crop refinement</th></tr>${rows(d.crops, r => `<tr><td>${esc(r.box)} → ${esc(r.label)}</td><td>${pct(r.prob)}</td><td>${esc(r.map)}</td></tr>`)}
    <tr><th colspan="3">Merged candidates</th></tr>${rows(d.candidates, r => `<tr><td>${esc(r.label)}</td><td>${pct(r.conf)}</td><td>${esc(r.obj || '?')} · ${esc(r.src)}</td></tr>`)}</table>${clipDebugHTML()}</details>`;
}
function cancelPhoto() {
  if (Platform.camera.isOpen() && !$('#camVideo')) Platform.camera.close(); // cancelled before the camera was released
  if (ui.pending && ui.pending.url && ui.pending.url.startsWith('blob:')) URL.revokeObjectURL(ui.pending.url);
  ui.pending = null; $('#overlay').innerHTML = ''; render();
}

// TinyCLIP details (debug info). CLIP scores are raw similarities turned into vocabulary softmax shares;
// the "calibrated" column comes from the benchmark's reliability table and is blank where none exists.
function clipDebugHTML() {
  const p = ui.pending; if (!p || (!p.clip && !p.clipError)) return '';
  if (p.clipError) return `<div class="small" style="margin-top:8px;color:var(--danger)">TinyCLIP: ${esc(p.clipError)}</div>`;
  const c = p.clip, info = ClipLens.status.info || {}, pct = v => (v * 100).toFixed(1) + '%';
  return `<table><tr><th colspan="4">TinyCLIP (${esc(info.name || '')} · ${esc(c.backend)} · ${c.totalMs} ms · loaded in ${info.loadMs} ms · ${((info.modelBytes + info.vocabBytes) / 1048576).toFixed(1)} MB)</th></tr>
    <tr><td class="muted">region</td><td class="muted">top object</td><td class="muted">score / margin</td><td class="muted">calibrated · verdict</td></tr>
    ${c.regions.map(r => `<tr><td>${esc(r.cls)}</td><td>${esc(r.best.obj ? OBJECTS[r.best.obj].name : r.best.label)}<br><span class="muted">${r.ranked.slice(1, 3).map(x => esc(x.obj ? OBJECTS[x.obj].name : x.label) + ' ' + pct(x.p)).join(', ')}</span></td><td>${pct(r.best.p)} / ${pct(r.margin)}</td><td>${r.calibrated != null ? pct(r.calibrated) : 'n/a'} · ${r.accepted ? '<b style="color:var(--good)">accepted</b>' : esc(r.why)}</td></tr>`).join('')}</table>`;
}

async function scan(i) {
  const p = ui.pending; if (!p || !p.rec || p.scanning) return;
  const c = typeof i === 'object' ? i : p.rec.candidates[+i]; if (!c) return;
  if ((p.rejected || []).includes(c.obj)) return; // a rejected identification never leads to an encounter
  p.scanning = true;
  // colour from the chosen object (palette with background suppression), fingerprint from the whole photo
  const photo = { ...Photo.analyze(p.img, c.box), hash: p.hash, pal: Photo.palette(p.img, c.box), engine: Engine.ID };
  $('#overlay').innerHTML = `<div class="overlay scanning"><div class="overlay-inner" style="justify-content:center">
    <h2 style="text-align:center">Scanning for supernatural activity…</h2>
    <div class="photo-frame"><img alt="" src="${p.url}"><i class="vf-sweep"></i>
      <div class="scan-hud">${SCAN_READOUTS.slice(0, 4).map((r, k) => `<div class="meter"><span>${r}</span><i><b id="mt${k}"></b></i><span id="mv${k}">0.0</span></div>`).join('')}</div></div>
    <p class="muted" style="text-align:center">Target: <b style="color:var(--text)">${esc(c.label)}</b> <span class="small">(${c.rule === 'alt' || /^(5|5b|6)$/.test(String(c.rule)) ? 'your pick from the lens\'s suggestions' : Math.round(c.conf * 100) + '% sure'})</span></p>
  </div></div>`;
  SFX.scan();
  const result = resolvePhoto(S, c.obj, photo, { label: c.label, aspect: c.aspect, conf: c.conf });
  const strength = result.encounter ? 0.55 + RARITY[result.monster.rarity].tier * 0.11 : 0.25;
  for (let step = 0; step < 6; step++) {
    await wait(220);
    for (let i = 0; i < 4; i++) {
      const v = Math.min(1, Math.random() * 0.5 + strength * (step / 5) + (Math.random() - 0.5) * 0.2);
      const b = $('#mt' + i), t = $('#mv' + i); if (b) b.style.width = (v * 100) + '%'; if (t) t.textContent = (v * 9.9).toFixed(1);
    }
  }
  await wait(250);
  if (p.url && p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
  const thumb = p.thumb; ui.pending = null;
  if (!result.encounter) {
    SFX.nothing(); persist(true); // a new quiet lock is saved at once (force-closing cannot undo it)
    $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="justify-content:center;text-align:center;gap:18px">
      <h2 style="font-size:28px;color:var(--muted)">${result.disturbed ? 'Recently disturbed' : result.quiet ? 'Still quiet' : result.dup ? 'Already scanned' : 'All quiet'}</h2>
      <p style="font-size:18px">${esc(result.line)}</p>
      <p class="small muted" id="quietHint">Try another object, or come back to this one later. You never know what might move in while you’re gone.</p>
      <button class="btn primary block" data-act="openCamera">Snap another object</button>
      <button class="btn ghost" data-act="closeOverlay">Back</button></div></div>`;
    render(); return;
  }
  const m = result.monster; if (thumb) m.thumb = thumb;
  const seen = recordSighting(S, m);
  persist(true); // the encounter (and its object lock) is saved before the monster is even shown
  showDiscovery(m, seen);
}

/* ---------- discovery ---------- */
function showDiscovery(m, seen) {
  const r = RARITY[m.rarity], tier = r.tier;
  if (tier >= 4) SFX.legendary(); else if (tier >= 2 || m.variant) SFX.rare(); else SFX.encounter();
  const analysis = !!S.research.analysis;
  $('#overlay').innerHTML = `<div class="overlay discovery" style="--rc:${r.color}">
    ${tier >= 1 ? '<div class="disc-rays"></div>' : ''}${tier >= 2 ? '<div class="disc-flash"></div>' : ''}
    <div class="overlay-inner" style="justify-content:center;align-items:center;position:relative">
      <p class="small" style="letter-spacing:.2em;color:var(--ecto)">${m.first ? 'YOUR FIRST MONSTER!' : 'SUPERNATURAL ACTIVITY DETECTED'}</p>
      <div class="disc-sprite">${spriteHTML(m.dna, { size: 220, rarity: m.rarity, variant: m.variant })}</div>
      <div class="rarity-banner" style="color:${r.color}">${r.name.toUpperCase()}${m.variant ? ' · ' + variantLabel(m.variant).toUpperCase() : ''}</div>
      <h1 class="disc-name">${esc(m.name)}</h1>
      <div class="row wrap" style="justify-content:center">${famChip(familyOf(m))}<span class="chip">Lv ${m.level}</span><span class="chip">from ${m.label ? esc(m.label) : catLabel(m)}</span></div>
      ${seen.isNew ? `<span class="new-tag">NEW SPECIES · +${seen.rp} RP</span>` : ''}
      <p class="muted lore lore-${m.rarity}" style="max-width:36ch">${esc(loreOf(m))}</p>
      ${analysis ? `<p class="small muted num">HP ${m.stats.hp} · ATK ${m.stats.atk} · DEF ${m.stats.def} · SPD ${m.stats.spd} · weak to ${FAMILIES[m.fam].weak.map(e => ELEMENTS[e].name).join(', ')}</p>` : ''}
      <div class="stack" style="width:100%;max-width:340px">
        <button class="btn primary block" data-act="fight" style="font-size:18px;min-height:56px">Fight!</button>
        <button class="btn ghost block" data-act="ignore">Let it slip away</button>
      </div>
    </div></div>`;
  if (tier >= 3) { const o = shakeTarget(); if (o) o.classList.add('shake'); }
  ui.discovered = m;
  ui.lastSightings = [{ dna: m.dna, name: m.name, rarity: m.rarity, outcome: 'sighted' }, ...ui.lastSightings].slice(0, 8);
}

/* ---------- combat log (src/combatlog.js) ----------
   A sheet over the battle (or over the result screen): newest entries visible on open; when new entries arrive while it
   is open, it only follows them if the player was already at the bottom. Close button, backdrop or Android Back close
   it and return to the battle. */
const CL_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" style="vertical-align:-2px"><path d="M3 2h10v12H3zM5 5h6v1.4H5zm0 3h6v1.4H5zm0 3h4v1.4H5z"/></svg>';
const currentLog = () => (ui.battle && ui.battle.log) || ui.lastLog;
function combatLogSheet() {
  const log = currentLog(); if (!log) return;
  openSheet(`<div class="sheet-head"><h2>Combat log</h2><button class="btn small ghost" data-act="closeSheet">Close</button></div>
    <p class="small muted" style="margin:0">Every action of this battle, oldest first. Damage shows the HP lost, the type and its icon; statuses show their name and icon.</p>
    <ol class="cl-list" id="clList" aria-live="polite">${CombatLog.html(log)}</ol>`, 'combatlog');
  const sh = $('#sheet .sheet'); if (sh) sh.scrollTop = sh.scrollHeight;
}
function refreshCombatLog() {
  const list = $('#clList'), sh = $('#sheet .sheet'); if (!list || !sh || sh.dataset.key !== 'combatlog') return;
  const atEnd = sh.scrollHeight - sh.scrollTop - sh.clientHeight < 40;
  list.innerHTML = CombatLog.html(currentLog());
  if (atEnd) sh.scrollTop = sh.scrollHeight; // reviewing older entries: stay where the player is
}

/* ---------- battle ---------- */
function startBattle(m) {
  const B = newBattle(S, m); ui.battle = B; ui.busy = false; // developer God Mode, if on, is decided by newBattle itself
  CombatLog.create(B, { god: godOn(B) }); ui.lastLog = null; // this battle's own history (memory only)
  B.disp = { hero: B.hero.hp, enemy: B.enemy.hp };
  renderBattle();
  if (B.enemyFirst) { ui.busy = true; setLog(`${B.enemy.name} is faster and strikes first!`); setTimeout(() => runEnemy(), 700); }
  else setLog(`What will you do?`);
}
function statusChips(u) {
  const names = { poison: 'POISON', burn: 'BURN', stun: 'STUN', defdown: 'DEF↓', atkup: 'ATK↑', defup: 'DEF↑', immune: 'IMMUNE' };
  return Object.keys(u.status).map(s => `<span class="st ${s}">${names[s] || s}</span>`).join('');
}
function renderBattle() {
  const B = ui.battle, m = B.m, W = WEAPONS[B.weapon], comp = companionOf(S);
  const cap = captureChance(S, B), analysis = !!S.research.analysis;
  const god = godOn(B), owned = !!ownedCopy(S, m); // this object + rarity + variant is already in the collection
  const capTxt = analysis ? Math.round(cap * 100) + '%' : cap > 0.6 ? 'High' : cap > 0.3 ? 'Medium' : 'Low';
  const hunter = renderHunter(document.createElement('canvas'), B.weapon, 6).toDataURL();
  $('#overlay').innerHTML = `<div class="overlay battle"><div class="overlay-inner" id="battleRoot">
    ${god ? '<p class="test-banner" id="godBanner" style="text-align:center;margin:0">GOD MODE · HP PROTECTED</p>' : ''}
    <div class="arena" id="arena" style="--fc:${FAMILIES[m.fam].color}">
      <div class="hp-card foe-card"><div class="nm"><span>${esc(B.enemy.name.split(',')[0])}</span><span class="lv">Lv ${m.level}</span></div>
        <div class="row" style="gap:2px 6px;flex-wrap:wrap"><span class="chip r" style="color:${RARITY[m.rarity].color};font-size:9.5px;padding:1px 6px">${RARITY[m.rarity].name.toUpperCase()}</span><span class="small" style="color:${FAMILIES[familyOf(m)].color};white-space:nowrap">${FAMILIES[familyOf(m)].glyph} ${FAMILIES[familyOf(m)].name}</span>${m.variant ? `<span class="small" style="color:var(--violet);white-space:nowrap">${variantLabel(m.variant)}</span>` : ''}</div>
        <div class="bar hp ok"><i id="ehp" style="width:${B.disp.enemy / B.enemy.maxHp * 100}%"></i></div>
        ${analysis ? `<div class="small muted num" id="ehpTxt">${B.disp.enemy}/${B.enemy.maxHp}</div>` : ''}
        <div class="st-row" id="est">${statusChips(B.enemy)}</div></div>
      <div class="foe" id="foe">${spriteHTML(m.dna, { size: 400, rarity: m.rarity, variant: m.variant })}<i class="plat"></i></div>
      <div class="hero" id="hero"><img class="hunter px" alt="Your hunter" src="${hunter}">${comp ? `<img class="comp ${pxCls(comp.dna)}" alt="" src="${spriteURL(comp.dna, 3)}">` : ''}<i class="plat"></i></div>
      <div class="hp-card hero-card"><div class="nm"><span>${esc(B.hero.name)}</span><span class="lv">Lv ${S.level}</span></div>
        <div class="bar hp ok"><i id="hhp" style="width:${B.disp.hero / B.hero.maxHp * 100}%"></i></div>
        <div class="small muted num" id="hhpTxt">${B.disp.hero}/${B.hero.maxHp} HP</div>
        <div class="bar en" title="Energy"><i id="hen" style="width:${B.hero.energy / MECH.energy.max * 100}%"></i></div>
        <div class="small muted num" id="henTxt">${energyText(B)}</div>
        <div class="st-row" id="hst">${statusChips(B.hero)}</div></div>
    </div>
    <div class="battle-log"><span id="blog" class="grow">…</span><button class="btn small ghost cl-open" data-act="combatLog" aria-label="Open the combat log">${CL_ICON} Log</button></div>
    <div class="actions ${ui.busy ? 'busy' : ''}" id="actions">
      <button class="act attack" data-act="bAttack">Attack<small>${esc(W.name.split(' ').slice(-1)[0])} · ${ELEMENTS[W.el].name}</small></button>
      <button class="act special" data-act="bSpecial" ${B.hero.energy < W.special.cost ? 'disabled' : ''}>${esc(W.special.name)}<small>${W.special.cost} energy</small></button>
      <button class="act" data-act="bItems">Items<small>${BATTLE_ITEMS.reduce((a, k) => a + (S.items[k] || 0), 0)} in bag</small></button>
      ${owned ? `<button class="act capture unavail" data-act="bCapture" aria-disabled="true" aria-label="Capture unavailable: already in your collection">Capture<small>Already owned</small></button>`
        : `<button class="act capture" data-act="bCapture" ${S.items.trap ? '' : 'disabled'}>Capture<small>${S.items.trap} traps · ${capTxt}</small></button>`}
      <button class="act" data-act="bFlee">Flee<small>${analysis ? Math.round(fleeChance(S, B) * 100) + '%' : 'escape'}</small></button>
      <button class="act" data-act="bInfo">Intel<small>${analysis ? 'full scan' : 'basic'}</small></button>
    </div>
  </div></div>`;
}
// the hunter's energy as the engine holds it (whole numbers, clamped 0..max by the engine; specials cost from it)
const energyText = B => `${Math.round(B.hero.energy)}/${MECH.energy.max} energy`;
function setLog(msg) { const el = $('#blog'); if (el) el.textContent = msg; }
function refreshBattleBars() {
  const B = ui.battle; if (!B) return;
  const e = $('#ehp'), h = $('#hhp'), en = $('#hen'), ht = $('#hhpTxt'), et = $('#ehpTxt');
  if (e) { e.style.width = (B.disp.enemy / B.enemy.maxHp * 100) + '%'; e.parentElement.classList.toggle('ok', B.disp.enemy > B.enemy.maxHp * 0.35); }
  if (h) { h.style.width = (B.disp.hero / B.hero.maxHp * 100) + '%'; h.parentElement.classList.toggle('ok', B.disp.hero > B.hero.maxHp * 0.35); }
  if (ht) ht.textContent = `${B.disp.hero}/${B.hero.maxHp} HP`;
  if (et) et.textContent = `${B.disp.enemy}/${B.enemy.maxHp}`;
  if (en) en.style.width = (B.hero.energy / MECH.energy.max * 100) + '%';
  const ent = $('#henTxt'); if (ent) ent.textContent = energyText(B);
  const es = $('#est'), hs = $('#hst'); if (es) es.innerHTML = statusChips(B.enemy); if (hs) hs.innerHTML = statusChips(B.hero);
}
function refreshActions() {
  const B = ui.battle; if (!B || B.over) return;
  const a = $('#actions'); if (!a) return;
  a.classList.toggle('busy', ui.busy);
  const sp = a.querySelector('[data-act="bSpecial"]'); if (sp) sp.disabled = B.hero.energy < WEAPONS[B.weapon].special.cost;
  const cap = captureChance(S, B), analysis = !!S.research.analysis;
  const c = a.querySelector('[data-act="bCapture"]');
  if (c && c.classList.contains('unavail')) { /* already owned: stays unavailable for the whole battle */ }
  else if (c) { c.disabled = !S.items.trap; c.querySelector('small').textContent = `${S.items.trap} traps · ${analysis ? Math.round(cap * 100) + '%' : cap > 0.6 ? 'High' : cap > 0.3 ? 'Medium' : 'Low'}`; }
  const it = a.querySelector('[data-act="bItems"] small'); if (it) it.textContent = `${BATTLE_ITEMS.reduce((x, k) => x + (S.items[k] || 0), 0)} in bag`;
}
function arenaPoint(who) {
  const ar = $('#arena'), el = who === 'enemy' ? $('#foe') : $('#hero');
  if (!ar || !el) return { x: 0, y: 0 };
  const a = ar.getBoundingClientRect(), b = el.getBoundingClientRect();
  return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height * 0.45 };
}
function floatText(who, text, cls = '', color = '') {
  const ar = $('#arena'); if (!ar) return;
  const p = arenaPoint(who), el = document.createElement('div');
  el.className = 'float ' + cls; el.textContent = text; if (color) el.style.color = color;
  el.style.left = (p.x + (Math.random() * 30 - 15)) + 'px'; el.style.top = (p.y - 20) + 'px';
  ar.appendChild(el); setTimeout(() => el.remove(), 1000);
}
function spawnFx(kind) {
  const ar = $('#arena'); if (!ar) return 0;
  const from = arenaPoint('hero'), to = arenaPoint('enemy'), el = document.createElement('div');
  el.className = 'fx ' + kind;
  if (kind === 'bullet' || kind === 'orb' || kind === 'trap') {
    el.style.left = (from.x + 30) + 'px'; el.style.top = (from.y - 10) + 'px';
    el.style.setProperty('--dx', (to.x - from.x - 40) + 'px'); el.style.setProperty('--dy', (to.y - from.y) + 'px');
    if (kind === 'bullet') el.style.transform = `rotate(${Math.atan2(to.y - from.y, to.x - from.x)}rad)`;
    if (kind === 'trap') { el.style.transition = 'transform .45s cubic-bezier(.3,.7,.4,1)'; ar.appendChild(el); requestAnimationFrame(() => { el.style.transform = `translate(${to.x - from.x - 40}px, ${to.y - from.y + 30}px) rotate(540deg)`; }); return el; }
  } else if (kind === 'bolt') { el.style.left = (to.x - 30) + 'px'; const f = document.createElement('div'); f.className = 'arena-flash'; ar.appendChild(f); setTimeout(() => f.remove(), 320); }
  else if (kind === 'hex') { el.textContent = '✕'; el.style.left = (to.x - 14) + 'px'; el.style.top = (to.y - 24) + 'px'; }
  else if (kind === 'impact') { el.style.left = (to.x - 35) + 'px'; el.style.top = (to.y - 35) + 'px'; }
  else { el.style.left = (to.x - ar.clientWidth * 0.23) + 'px'; el.style.top = (to.y - ar.clientWidth * 0.23) + 'px'; }
  ar.appendChild(el); setTimeout(() => el.remove(), 600);
  return el;
}
function heroImpact() {
  const ar = $('#arena'); if (!ar) return;
  const p = arenaPoint('hero'), el = document.createElement('div'); el.className = 'fx impact';
  el.style.left = (p.x - 35) + 'px'; el.style.top = (p.y - 35) + 'px'; ar.appendChild(el); setTimeout(() => el.remove(), 400);
}
/* Screen shake target (build 21 fix): ALWAYS the overlay's inner content, never the .overlay element itself. The
   .overlay carries its own one-off `fadeIn` (opacity 0 → 1). Adding .shake replaced that animation, and removing .shake
   700 ms later made Chromium start `fadeIn` again: the whole battle went transparent for ~0.2 s and the Hunt screen
   flashed through (owner's phone video, build 20; reproduced in Chromium by sampling the overlay's opacity). */
const shakeTarget = () => document.querySelector('#overlay .overlay > .overlay-inner');
function anim(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 700); }
const STATUS_NAME = { poison: 'Poisoned', burn: 'Burning', stun: 'Stunned', defdown: 'Defense down', atkup: 'Attack up', defup: 'Defense up', immune: 'Immune' };

async function play(events) {
  const B = ui.battle;
  let lastFx = 'slash';
  for (const e of events) {
    if (!ui.battle) return;
    switch (e.t) {
      case 'act': {
        const actor = e.who === 'hero' ? B.hero.name : B.enemy.name.split(',')[0], me = B.hero.name;
        if (e.who === 'hero') {
          setLog(e.name === 'Attack' ? `${me} attacks with the ${WEAPONS[B.weapon].name}!` : e.name === 'Flee' ? `${me} tries to run…` : e.fx === 'item' ? `${me} uses ${e.name}.` : e.fx === 'trap' ? `${me} hurls a Snap Trap!` : `${me} unleashes ${e.name}!`);
          if (e.fx === 'trap') break;
          if (e.fx && e.fx !== 'item') { anim($('#hero'), 'lunge-r'); lastFx = e.fx; await wait(e.special ? 320 : 180); }
          else await wait(350);
        } else {
          setLog(e.ability ? `${actor} uses ${e.name}!` : `${actor} attacks!`);
          if (e.ultimate) anim(shakeTarget(), 'shake');
          anim($('#foe'), 'lunge-l'); await wait(e.ability ? 420 : 260);
        }
        break;
      }
      case 'hit': {
        if (e.who === 'enemy') {
          spawnFx(lastFx); SFX.hit(lastFx); await wait(lastFx === 'orb' ? 300 : 120);
          B.disp.enemy = Math.max(0, B.disp.enemy - e.dmg);
          anim($('#foe img'), 'hitflash');
          floatText('enemy', (e.crit ? 'CRIT ' : '') + e.dmg, e.crit ? 'crit' : '', e.eff > 1 ? '#ffe55c' : e.eff < 1 ? '#a0a0b8' : '#fff');
          if (e.crit) anim(shakeTarget(), 'shake');
        } else {
          heroImpact(); SFX.hurt();
          B.disp.hero = Math.max(0, B.disp.hero - e.dmg); // God Mode: dmg 0, nothing is lost
          anim($('#hero img'), 'hitflash');
          floatText('hero', e.god ? 'BLOCKED' : (e.crit ? 'CRIT ' : '') + e.dmg, e.crit ? 'crit' : '', e.god ? '#ffcf5a' : '#ff8a9a');
          if (e.crit) anim(shakeTarget(), 'shake');
        }
        refreshBattleBars(); await wait(380); break;
      }
      case 'miss': SFX.miss(); floatText(e.who, 'MISS', '', '#a0a0b8'); setLog(e.who === 'enemy' ? 'Missed!' : `${B.hero.name} dodged it!`); await wait(380); break;
      case 'heal': SFX.heal(); B.disp[e.who] = Math.min(B[e.who].maxHp, B.disp[e.who] + e.amt); floatText(e.who, '+' + e.amt, '', '#7dff9a'); refreshBattleBars(); await wait(380); break;
      case 'status': SFX.status(); floatText(e.who, STATUS_NAME[e.s] || e.s, '', '#d6a2ff'); refreshBattleBars(); await wait(360); break;
      case 'dot': B.disp[e.who] = Math.max(0, B.disp[e.who] - e.dmg); floatText(e.who, e.god ? 'BLOCKED' : e.dmg, '', (CombatLog.FX[e.s] || CombatLog.FX.burn).color); setLog(e.god ? `God Mode blocks the ${e.s} damage.` : `${e.who === 'hero' ? B.hero.name : B.enemy.name.split(',')[0]} takes ${e.s} damage.`); refreshBattleBars(); await wait(420); break;
      case 'expire': refreshBattleBars(); break;
      case 'text': setLog(e.msg); await wait(e.stun ? 650 : 520); break;
      case 'capture': await captureAnim(e.ok); break;
      case 'end': break;
    }
  }
  B.disp.hero = B.hero.hp; B.disp.enemy = B.enemy.hp; refreshBattleBars();
}
async function captureAnim(ok) {
  const trap = spawnFx('trap'); const foe = $('#foe img');
  await wait(480);
  if (foe) { foe.style.transition = 'transform .3s, opacity .3s'; foe.style.transform = 'scale(.1)'; foe.style.opacity = '0'; }
  await wait(380);
  const shakes = ok ? 3 : 1 + Math.floor(Math.random() * 2);
  for (let i = 0; i < shakes; i++) { SFX.trap(); anim(trap, 'wobble'); setLog('…'.repeat(i + 1)); await wait(620); }
  if (ok) { SFX.capture(); setLog(`Gotcha! ${ui.battle.enemy.name.split(',')[0]} was captured!`); if (trap) trap.style.boxShadow = '0 0 40px #7cf5d3, 0 0 80px #fff'; await wait(900); }
  else {
    SFX.breakfree(); if (trap) trap.remove();
    if (foe) { foe.style.transform = ''; foe.style.opacity = ''; setTimeout(() => { if (foe) foe.style.transition = ''; }, 350); }
    setLog('Argh! It broke free!'); await wait(650);
  }
  if (trap && trap.parentElement) setTimeout(() => trap.remove(), 200);
}

async function battleAction(kind, arg) {
  const B = ui.battle; if (!B || ui.busy || B.over) return;
  let ev; const before = { heroEnergy: B.hero.energy };
  if (kind === 'attack') ev = heroStrike(B, S, false);
  else if (kind === 'special') { if (B.hero.energy < WEAPONS[B.weapon].special.cost) return toast('Not enough energy yet — basic attacks charge it.'); ev = heroStrike(B, S, true); }
  else if (kind === 'capture') { const r = attemptCapture(B, S); if (r.owned) return toast(r.msg); if (!r.used) return toast('You are out of Snap Traps. Craft or buy more in Gear.', 'bad'); ev = r.ev; }
  else if (kind === 'flee') ev = attemptFlee(B, S);
  else if (kind === 'item') { const r = useItem(B, S, arg); closeSheet(); if (!r.ok) return toast(r.ev[0] ? r.ev[0].msg : 'You cannot use that right now.'); ev = r.ev; }
  CombatLog.ingest(B, ev, before); refreshCombatLog();
  ui.busy = true; refreshActions();
  await play(ev);
  if (B.over) return endBattle();
  await runEnemy();
}
async function runEnemy() {
  const B = ui.battle; if (!B) return;
  ui.busy = true; refreshActions();
  for (let guard = 0; guard < 6; guard++) {
    const eev = enemyTurn(B); CombatLog.ingest(B, eev); refreshCombatLog();
    await play(eev);
    if (B.over) return endBattle();
    const st = heroTurnStart(B); CombatLog.ingest(B, st.ev); refreshCombatLog();
    await play(st.ev);
    if (B.over) return endBattle();
    if (!st.skip) break;
  }
  B.turn++; CombatLog.nextTurn(B); refreshCombatLog(); ui.busy = false; refreshActions(); setLog('Your move.');
}
async function endBattle() {
  const B = ui.battle;
  await wait(400);
  if (B.result === 'victory') { SFX.victory(); const f = $('#foe img'); if (f) { f.style.transition = 'transform .6s, opacity .6s, filter .6s'; f.style.filter = 'brightness(3)'; f.style.opacity = '0'; f.style.transform = 'translateY(-20px) scale(.6)'; } await wait(650); }
  else if (B.result === 'defeat') { SFX.defeat(); await wait(500); }
  ui.lastLog = B.log || null; // "View combat log" on the result screen (memory only, replaced by the next battle)
  const sum = finishBattle(S, B);
  if (sum.levelUps.length) setTimeout(() => SFX.levelup(), 400);
  persist(true);
  const s0 = ui.lastSightings[0]; if (s0 && s0.dna === B.m.dna) s0.outcome = { victory: 'defeated', captured: 'captured', defeat: 'won', fled: 'escaped', escaped: 'escaped' }[B.result];
  ui.battle = null; ui.busy = false;
  showResult(B, sum);
}
function showResult(B, sum) {
  const m = B.m;
  const titles = { victory: ['Victory!', 'var(--flash)'], captured: ['Captured!', 'var(--ecto)'], defeat: ['Knocked out…', 'var(--danger)'], fled: ['Got away', 'var(--muted)'], escaped: ['It escaped', 'var(--muted)'] };
  const [title, color] = titles[sum.result];
  const rewards = sum.rewards.map((r, i) => `<span class="reward" style="animation-delay:${i * 0.08}s">+${esc(rewardLabel(r.k, r.v))}${r.why ? ' <span class="muted">(' + esc(r.why) + ')</span>' : ''}</span>`).join('');
  const drops = sum.drops.map(d => `<div class="card row"><div class="item-ic">${d.kind === 'weapon' ? `<img class="px" alt="" src="${weaponIconURL(d.id)}">` : '✦'}</div><div class="grow"><b>${d.kind === 'weapon' ? 'Weapon found: ' + esc(WEAPONS[d.id].name) : 'Charm found: ' + esc(CHARMS[d.id].name)}</b><div class="small muted">${d.kind === 'weapon' ? esc(WEAPONS[d.id].desc) : esc(CHARMS[d.id].desc)} Equip it in Gear.</div></div></div>`).join('');
  const lines = {
    victory: `${esc(m.name.split(',')[0])} dissolves back into an ordinary ${m.label ? esc(m.label) : m.cat === 'other' && m.word ? esc(m.word) : esc(CATEGORY[m.cat].name.split(' /')[0].toLowerCase())}.`,
    captured: `${esc(m.name.split(',')[0])} joins your collection. ${sum.newCapture ? 'A new species for your encyclopedia!' : ''}`,
    defeat: `You wake up dazed. You dropped ${sum.lostCoins} coins, but your collection is safe.`,
    fled: 'You live to hunt another day.', escaped: 'It vanished back into the everyday world.',
  };
  $('#overlay').innerHTML = `<div class="overlay"><div class="overlay-inner" style="justify-content:center;align-items:center;text-align:center">
    <h1 class="result-title" style="color:${color}">${title}</h1>
    ${sum.result === 'defeat' ? '' : spriteHTML(m.dna, { size: 150, rarity: m.rarity, variant: m.variant })}
    <p style="max-width:34ch">${lines[sum.result]}</p>
    ${rewards ? `<div class="rewards">${rewards}</div>` : ''}
    ${rewards && m.variant && sum.variantBonus && Object.keys(sum.variantBonus).length ? `<div class="small muted">${esc(variantLabel(m.variant))} bonus included: ${Object.entries(sum.variantBonus).map(([k, v]) => '+' + esc(rewardLabel(k, v))).join(', ')}${VARIANTS[m.variant].coinsX ? ' · coins ×' + VARIANTS[m.variant].coinsX : ''}</div>` : ''}
    ${sum.levelUps.map(l => `<div class="levelup" style="width:100%"><h2>LEVEL ${l}!</h2><div class="small">Full heal · +1 Research Point · stronger hits${l === 5 ? ' · second charm slot' : ''}${Object.entries(WEAPONS).filter(([, w]) => w.unlock && w.unlock.lvl === l).map(([, w]) => ' · ' + esc(w.name) + ' can now be forged').join('')}</div></div>`).join('')}
    ${drops}
    ${(sum.achievements || []).map(a => `<div class="card" style="width:100%;border-color:var(--flash)"><b style="color:var(--flash)">Achievement: ${esc(a.name)}</b><div class="small muted">${esc(a.desc)} · ${Object.entries(a.reward).map(([k, v]) => esc(rewardLabel(k, v))).join(', ')}</div></div>`).join('')}
    <div class="stack" style="width:100%;max-width:340px;margin-top:6px">
      <button class="btn primary block" data-act="openCamera" style="min-height:54px">Snap the next object</button>
      ${sum.result === 'captured' ? `<button class="btn block" data-act="viewNew" data-arg="${m.id}">View ${esc((m.name).split(',')[0])}</button>` : ''}
      ${ui.lastLog ? `<button class="btn ghost block" data-act="combatLog">${CL_ICON} View combat log</button>` : ''}
      <button class="btn ghost block" data-act="closeOverlay">Back to base</button>
    </div></div></div>`;
  render();
}
function itemsSheet() {
  const list = BATTLE_ITEMS.map(id => {
    const it = ITEMS[id], n = S.items[id] || 0, can = n > 0;
    return `<div class="list-item ${can ? '' : 'locked'}"><div class="item-ic"><i class="potion-ic" style="--pc:${it.color}"></i></div>
      <div class="grow"><h3>${esc(it.name)} <span class="muted num">×${n}</span></h3><p>${esc(it.desc)}</p></div>
      <button class="btn small ${can ? 'ecto' : ''}" data-act="bUse" data-arg="${id}" ${can ? '' : 'disabled'}>Use</button></div>`;
  }).join('');
  openSheet(`<div class="sheet-head"><h2>Items</h2><button class="btn small ghost" data-act="closeSheet">Close</button></div><p class="small muted">Using an item takes your turn.</p>${list}`);
}
function infoSheet() {
  const B = ui.battle, m = B.m, analysis = !!S.research.analysis, f = FAMILIES[m.fam], v = VARIANTS[m.variant]; // f: its family (weaknesses); v: its variant's extras
  openSheet(`<div class="sheet-head"><h2>${esc(m.name.split(',')[0])}</h2><button class="btn small ghost" data-act="closeSheet">Close</button></div>
    <div class="row wrap">${rarityChip(m.rarity)}${famChip(familyOf(m))}${varChip(m.variant)}<span class="chip">Lv ${m.level}</span></div>
    <p class="muted lore lore-${m.rarity}">${esc(loreOf(m))}</p>
    ${analysis ? `<div class="stat-grid">${statBars(m.stats)}</div>
      <div class="small"><b>Weak to:</b> ${f.weak.map(e => ELEMENTS[e].name).join(', ')} · <b>Resists:</b> ${f.resist.map(e => ELEMENTS[e].name).join(', ') || 'nothing'}</div>
      <div class="small"><b>Your weapon:</b> ${ELEMENTS[WEAPONS[B.weapon].el].name} — ${effMult(m.fam, WEAPONS[B.weapon].el) > 1 ? '<span style="color:var(--good)">super effective</span>' : effMult(m.fam, WEAPONS[B.weapon].el) < 1 ? '<span style="color:var(--danger)">resisted</span>' : 'normal damage'}</div>
      <div class="stack">${m.abilities.map(abilityHTML).join('')}</div>`
    : `<div class="notice">Research <b>Monster Analysis</b> in the Lab to see stats, weaknesses, abilities and exact capture odds.</div>
       <div class="small"><b>Family hint:</b> ${f.name} monsters are weak to ${f.weak.map(e => ELEMENTS[e].name).join(' and ')} weapons.</div>`}
    ${v ? `<div class="small"><b style="color:${v.color}">${v.glyph} ${v.name} variant:</b> ${esc(v.blurb)}. Same weaknesses as its family; harder to capture.</div>` : ''}
    <div class="small muted">Capture odds rise as its HP falls, and when it is stunned, poisoned or burning.</div>`);
}

/* ---------- monster info pieces ---------- */
function statBars(st) {
  const max = { hp: 260, atk: 60, def: 40, spd: 40 };
  return ['hp', 'atk', 'def', 'spd'].map(k => `<div class="stat"><b>${k.toUpperCase()}</b><div class="bar"><i style="width:${Math.min(100, st[k] / max[k] * 100)}%"></i></div><span>${st[k]}</span></div>`).join('');
}
function abilityDesc(a) {
  const parts = [];
  if (a.self) parts.push(a.effect === 'heal' ? 'Heals 25% of its HP' : a.effect === 'atkup' ? 'Raises its attack' : 'Raises its defense');
  else {
    parts.push(`${Math.round(a.power * 100)}% power${a.hits ? ' × ' + a.hits + ' hits' : ''}`);
    if (a.effect === 'drain') parts.push('heals itself for half the damage');
    else if (a.effect) parts.push(`${Math.round((a.chance || 1) * 100)}% chance to inflict ${STATUS_NAME[a.effect].toLowerCase()}`);
  }
  return parts.join(' · ') + ` · recharge ${a.cd} turns`;
}
function abilityHTML(a) { return `<div class="ability"><b>${esc(a.name)}${a.ultimate ? ' <span style="color:var(--r-legendary)">★ ULTIMATE</span>' : ''}${a.variant ? ' <span style="color:var(--violet)">VARIANT MOVE</span>' : ''}</b><span class="muted">${esc(abilityDesc(a))}</span></div>`; }

/* ---------- DEX / collection ---------- */
function dexScreen() {
  const seg = `<div class="seg"><button class="${ui.dexView === 'captured' ? 'on' : ''}" data-act="dexView" data-arg="captured">Captured (${S.monsters.length})</button><button class="${ui.dexView === 'encyclopedia' ? 'on' : ''}" data-act="dexView" data-arg="encyclopedia">Encyclopedia (${Object.keys(S.dex).length})</button></div>`;
  const rf = `<div class="chips-scroll">${['all', ...RARITIES.map(r => r.id)].map(r => `<button class="fchip ${ui.fR === r ? 'on' : ''}" data-act="fR" data-arg="${r}" ${r !== 'all' ? `style="${ui.fR === r ? '' : 'color:' + RARITY[r].color}"` : ''}>${r === 'all' ? 'All rarities' : RARITY[r].name}</button>`).join('')}</div>`;
  const fF = FAMILY_IDS.includes(ui.fF) ? ui.fF : 'all'; // family filter: real families only (Spectral/Mutated are variants)
  const ff = `<div class="chips-scroll">${['all', ...FAMILY_IDS].map(f => `<button class="fchip ${fF === f ? 'on' : ''}" data-act="fF" data-arg="${f}">${f === 'all' ? 'All families' : FAMILIES[f].glyph + ' ' + FAMILIES[f].name}</button>`).join('')}</div>`;
  if (ui.dexView === 'captured') {
    const list = S.monsters.filter(m => (ui.fR === 'all' || m.rarity === ui.fR) && (fF === 'all' || familyOf(m) === fF)).slice().reverse();
    const grid = list.length ? `<div class="mgrid">${list.map(m => `<button class="mcard r-${m.rarity}" style="--rc:${RARITY[m.rarity].color}" data-act="mon" data-arg="${m.id}">
        ${S.companion === m.id ? '<span class="badge">BUDDY</span>' : ''}${m.variant ? `<span class="vbadge">${variantLabel(m.variant)[0]}</span>` : ''}
        <img class="${pxCls(m.dna)}" alt="" src="${spriteURL(m.dna, 3)}"><div class="nm">${monsterTitle(m)}</div><div class="sub">Lv ${m.level} · <span style="color:${RARITY[m.rarity].color}">${RARITY[m.rarity].name}</span></div></button>`).join('')}</div>`
      : `<div class="card empty"><h3>${S.monsters.length ? 'Nothing matches these filters' : 'No monsters captured yet'}</h3><p>${S.monsters.length ? 'Try another rarity or family.' : 'Weaken a monster in battle, then throw a Snap Trap. The lower its HP, the better your odds.'}</p></div>`;
    return `${seg}${rf}${ff}${grid}`;
  }
  const entries = Object.values(S.dex).filter(d => (ui.fR === 'all' || (d.rarities || {})[ui.fR]) && (fF === 'all' || familyOf(d) === fF));
  const done = Object.keys(S.dex).length;
  const byCat = new Map();
  for (const d of entries.sort((x, y) => x.name.localeCompare(y.name))) { const c = (OBJECTS[d.obj] || d).cat || 'other'; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(d); }
  const groups = [...byCat.entries()].sort((x, y) => y[1].length - x[1].length).map(([c, list]) => `<section class="stack" style="gap:6px">
    <div class="section-title"><h2 style="font-size:16px">${CATEGORY[c].icon} ${esc(CATEGORY[c].name.split(' /')[0])}</h2><span class="small muted">${list.length}</span></div>
    <div class="mgrid">${list.map(d => `<button class="mcard ${d.caught ? '' : 'seen'}" data-act="species" data-arg="${esc(d.key)}"><img class="${pxCls(d.dna)}" alt="" src="${spriteURL(d.dna, 3)}"><div class="nm">${esc(d.name)}</div>
      <div class="sub">${RARITIES.map(r => `<i class="rdot" title="${r.name}" style="background:${(d.rarities || {})[r.id] ? r.color : 'transparent'};border-color:${r.color}"></i>`).join('')}</div></button>`).join('')}</div></section>`).join('');
  const milestones = [5, 15, 40, 80, 150, 300].map(n => `<span class="chip" style="${done >= n ? 'color:var(--ecto);border-color:var(--ecto)' : ''}">${n}</span>`).join('');
  return `${seg}<div class="card stack"><b>${done} kinds of object documented</b><div class="small muted">Every kind of object hides its own monster. Each dot is a rarity you have met.</div>
    <div class="row wrap small muted">Milestones: ${milestones}</div></div>${rf}${ff}${groups || `<div class="card empty"><h3>${done ? 'Nothing matches these filters' : 'Nothing documented yet'}</h3><p>Photograph objects to fill your encyclopedia.</p></div>`}`;
}
function monsterSheet(id) {
  const m = S.monsters.find(x => x.id === id); if (!m) return;
  const d = S.dex[m.species] || {};
  openSheet(`<div class="grab"></div>
    <div class="stage" style="background:radial-gradient(circle, color-mix(in srgb, ${RARITY[m.rarity].color} 25%, transparent), transparent 65%)">${spriteHTML(m.dna, { size: 190, rarity: m.rarity, variant: m.variant })}<div class="shadow"></div></div>
    <div class="sheet-head"><div class="grow"><h2>${monsterTitle(m)}</h2></div><button class="btn small ghost" data-act="closeSheet">Close</button></div>
    <p class="muted lore lore-${m.rarity}" style="margin:0">${esc(loreOf(m))}</p>
    <div class="row wrap">${rarityChip(m.rarity)}${famChip(familyOf(m))}${varChip(m.variant)}<span class="chip">Lv ${m.level}</span></div>
    <div class="stat-grid">${statBars(m.stats)}</div>
    <div class="stack">${m.abilities.map(abilityHTML).join('')}</div>
    <div class="card small stack" style="gap:4px">
      <div><b>Origin object:</b> ${catLabel(m)}${m.label ? ` · identified as “${esc(m.label)}”${m.conf ? ' (' + Math.round(m.conf * 100) + '% sure)' : ''}` : ''}</div>
      <div><b>Look:</b> ${designLine(m.obj)}</div>
      <div><b>Captured:</b> ${fmtDate(m.caughtAt)}</div>
      <div><b>Species first seen:</b> ${fmtDate(d.first)} · <b>Encounters:</b> ${d.seen || 1} · <b>Captures:</b> ${d.caught || 1}</div>
      <div><b>Weak to:</b> ${FAMILIES[m.fam].weak.map(e => ELEMENTS[e].name).join(', ')}</div>
      ${m.thumb ? `<div class="row"><img src="${m.thumb}" alt="Original photo" style="width:72px;border-radius:8px"><span class="muted">The photo it was found in (kept because you enabled it in settings).</span></div>` : ''}
    </div>
    ${identityUpdate(m) ? `<div class="card small stack" style="gap:6px;border-color:var(--ecto)"><b>New ${esc(OBJECTS[m.obj].name.toLowerCase())} look available</b><span class="muted">You found this monster before SNAPMON had a proper design for a ${esc(OBJECTS[m.obj].name.toLowerCase())}. Updating changes its body design, its flavour text and the name of its signature move. Colours, eyes, stats and level stay exactly the same.</span><button class="btn small ecto" data-act="refreshLook" data-arg="${m.id}">Update its look</button></div>` : m.prevIdentity ? `<button class="btn small ghost" data-act="undoLook" data-arg="${m.id}">Restore its original look</button>` : ''}
    <div class="row">
      <button class="btn grow ${S.companion === m.id ? '' : 'ecto'}" data-act="buddy" data-arg="${m.id}">${S.companion === m.id ? 'Dismiss buddy' : 'Make hunting buddy'}</button>
      <button class="btn danger" data-act="release" data-arg="${m.id}">Release</button>
    </div>
    <p class="small muted">A hunting buddy follows you into battle and lends you part of its strength: +8% of its HP and +12% of its ATK and DEF.</p>`);
}
function speciesSheet(key) {
  const d = S.dex[key]; if (!d) return;
  const o = OBJECTS[d.obj], c = CATEGORY[o ? o.cat : d.cat] || CATEGORY.other, owned = S.monsters.filter(m => m.species === key);
  const top = RARITIES.filter(r => (d.rarities || {})[r.id]).pop() || RARITY.common;
  openSheet(`<div class="grab"></div>
    <div class="stage">${spriteHTML(d.dna, { size: 170, rarity: top.id })}<div class="shadow"></div></div>
    <div class="sheet-head"><div class="grow">${(() => { const mn = (typeof curatedDexName === 'function' ? curatedDexName(d, top.id) : d.monsterName) || d.monsterName || d.name, on = o ? o.name : d.name;
      return `<h2>${esc(mn)}</h2>${on && on !== mn ? `<div class="small muted">${esc(on)}</div>` : ''}`; })()}</div><button class="btn small ghost" data-act="closeSheet">Close</button></div>
    <div class="row wrap">${RARITIES.filter(r => (d.rarities || {})[r.id]).map(r => rarityChip(r.id)).join('')}${famChip(familyOf(d))}${Object.keys(d.variants || {}).map(varChip).join('')}</div>
    <p class="muted lore lore-${top.id}">${esc(speciesLore(d, top.id))}</p>
    <div class="card small stack" style="gap:4px">
      <div><b>Hides in:</b> ${o ? esc(o.name) : d.word ? '“' + esc(d.word) + '”' : esc(c.name)} <span class="muted">(${esc(c.name.split(' /')[0])})</span></div>
      <div><b>Look:</b> ${designLine(d.obj)}</div>
      <div><b>First discovered:</b> ${fmtDate(d.first)}</div>
      <div><b>Encounters:</b> ${d.seen} · <b>Captures:</b> ${d.caught}</div>
      <div><b>Signature move:</b> ${esc(((o && o.sig) || c.sig).name)}</div>
    </div>
    ${owned.length ? `<div class="mgrid">${owned.map(m => `<button class="mcard r-${m.rarity}" style="--rc:${RARITY[m.rarity].color}" data-act="mon" data-arg="${m.id}"><img class="${pxCls(m.dna)}" alt="" src="${spriteURL(m.dna, 3)}"><div class="nm">${monsterTitle(m)}</div><div class="sub">Lv ${m.level}</div></button>`).join('')}</div>` : '<p class="small muted">You have not captured one of these yet.</p>'}`);
}

/* ---------- GEAR ---------- */
function gearScreen() {
  const seg = `<div class="seg">${[['arsenal', 'Arsenal'], ['bag', 'Bag'], ['shop', 'Shop & Craft']].map(([id, l]) => `<button class="${ui.gearTab === id ? 'on' : ''}" data-act="gearTab" data-arg="${id}">${l}</button>`).join('')}</div>`;
  return seg + ({ arsenal: arsenalHTML, bag: bagHTML, shop: shopHTML })[ui.gearTab]();
}
function costHTML(cost) {
  return Object.entries(cost).filter(([k]) => k !== 'lvl').map(([k, v]) => {
    const have = k === 'coins' ? S.coins : S.mats[k] || 0;
    return `<span style="color:${have >= v ? 'var(--text)' : 'var(--danger)'}">${v} ${k === 'coins' ? '¢' : MATERIALS[k].short}</span>`;
  }).join(' · ');
}
function arsenalHTML() {
  const hs = hunterStats(S), comp = companionOf(S);
  const hunter = renderHunter(document.createElement('canvas'), S.equipped, 3).toDataURL();
  const cur = hunterStats(S, S.equipped);
  const weapons = WEAPON_ORDER.map(id => {
    const w = WEAPONS[id], owned = S.weapons[id] != null, lvl = S.weapons[id] || 0, on = S.equipped === id;
    const st = owned ? hunterStats(S, id) : { atk: 6 + 2 * (S.level - 1) + w.atk, crit: w.crit };
    const dAtk = st.atk - cur.atk;
    const cmp = on ? '<span class="chip" style="color:var(--ecto)">EQUIPPED</span>' : `<span class="cmp ${dAtk > 0 ? 'up' : dAtk < 0 ? 'down' : ''}">${dAtk > 0 ? '+' : ''}${dAtk} ATK vs current</span>`;
    let btns = '';
    if (owned) {
      const max = maxWeaponLevel(S), c = upgradeCost(S, id);
      btns = `${on ? '' : `<button class="btn small ecto" data-act="equip" data-arg="${id}">Equip</button>`}
        ${lvl < max ? `<button class="btn small ${canAfford(S, c) ? '' : 'disabled'}" data-act="upgrade" data-arg="${id}">Upgrade → +${lvl + 1} <span class="small">(${costHTML(c)})</span></button>` : '<span class="chip">MAX LEVEL</span>'}`;
    } else if (w.unlock) {
      const ok = canAfford(S, w.unlock);
      btns = S.level >= w.unlock.lvl ? `<button class="btn small ${ok ? 'primary' : 'disabled'}" data-act="unlockW" data-arg="${id}">Forge (${costHTML(w.unlock)})</button>` : `<span class="small muted">Forging unlocks at hunter level ${w.unlock.lvl} — or find it as a monster drop.</span>`;
    }
    return `<div class="list-item ${on ? 'on' : ''} ${owned ? '' : 'locked'}" style="grid-template-columns:auto 1fr">
      <div class="item-ic"><img class="px" alt="" src="${weaponIconURL(id)}"></div>
      <div class="grow"><h3>${esc(w.name)}${lvl ? ` <span style="color:var(--flash)">+${lvl}</span>` : ''}</h3>
        <div class="row wrap" style="gap:6px;margin-top:3px"><span class="chip" style="color:${ELEMENTS[w.el].color}">${ELEMENTS[w.el].name}</span>${cmp}</div>
        <div class="wstats"><span>ATK <b>${weaponAtk(id, lvl)}</b></span><span>ACC <b>${Math.round(w.acc * 100)}%</b></span><span>CRIT <b>${Math.round((w.crit + lvl * 0.02) * 100)}%</b></span>${w.hits ? `<span>HITS <b>${w.hits}</b></span>` : ''}</div>
        <p>${esc(w.desc)} Special: <b>${esc(w.special.name)}</b> (${w.special.cost} energy).</p>
        <div class="row wrap" style="margin-top:8px">${btns}</div></div></div>`;
  }).join('');
  const slots = charmSlotCount(S);
  const charms = CHARM_ORDER.map(id => {
    const c = CHARMS[id], owned = S.charms[id], on = S.charmSlots.includes(id);
    return owned ? `<div class="list-item ${on ? 'on' : ''}"><div class="item-ic">✦</div><div class="grow"><h3>${esc(c.name)}</h3><p>${esc(c.desc)}</p></div><button class="btn small ${on ? '' : 'ecto'}" data-act="charm" data-arg="${id}">${on ? 'Remove' : 'Wear'}</button></div>`
      : `<div class="list-item locked"><div class="item-ic">?</div><div class="grow"><h3>Unknown charm</h3><p>Dropped by defeated monsters. Rarer monsters drop them more often.</p></div><span></span></div>`;
  }).join('');
  return `<div class="card row" style="align-items:flex-start">
      <img class="px" alt="Your hunter" src="${hunter}" style="width:96px">
      <div class="grow stack" style="gap:6px"><h2 style="font-size:19px">${esc(hunterName(S))} · Level ${S.level}</h2>
        <div class="wstats"><span>HP <b>${hs.maxHp}</b></span><span>ATK <b>${hs.atk}</b></span><span>DEF <b>${hs.def}</b></span><span>SPD <b>${hs.spd}</b></span><span>CRIT <b>${Math.round(hs.crit * 100)}%</b></span></div>
        <div class="small muted">${comp ? `Buddy: <b style="color:var(--text)">${monsterTitle(comp)}</b> (+${Math.round(comp.stats.atk * 0.12)} ATK, +${Math.round(comp.stats.def * 0.12)} DEF)` : 'No hunting buddy. Pick one from your captured monsters.'}</div></div></div>
    <div class="section-title"><h2>Weapons</h2><span class="small muted">${Object.keys(S.weapons).length}/5 owned</span></div>
    <div class="stack">${weapons}</div>
    <div class="section-title"><h2>Charms</h2><span class="small muted">${S.charmSlots.slice(0, slots).filter(Boolean).length}/${slots} slots${slots < 2 ? ' · 2nd slot at Lv 5' : ''}</span></div>
    <div class="stack">${charms}</div>`;
}
function matsHTML() { return `<div class="mats">${['scrap', 'goo', 'ecto', 'prism'].map(k => `<div class="mat" style="--mc:${MATERIALS[k].color}"><i></i><b>${S.mats[k] || 0}</b>${MATERIALS[k].short}</div>`).join('')}</div>`; }
function bagHTML() {
  const items = ITEM_ORDER.map(id => {
    const it = ITEMS[id], n = S.items[id] || 0, usable = (id === 'potion' || id === 'greater' || id === 'antidote') && n > 0;
    return `<div class="list-item"><div class="item-ic"><i class="potion-ic" style="--pc:${it.color}"></i></div><div class="grow"><h3>${esc(it.name)} <span class="muted num">×${n}</span></h3><p>${esc(it.desc)}</p></div>
      ${usable ? `<button class="btn small ecto" data-act="useOut" data-arg="${id}">Use</button>` : '<span></span>'}</div>`;
  }).join('');
  return `<div class="section-title"><h2>Materials</h2></div>${matsHTML()}
    <p class="small muted">Each family leaves its own material: ${FAMILY_IDS.map(f => FAMILIES[f].name + ' → ' + MATERIALS[FAMILIES[f].mat].name).join(', ')}. Variants add their own: ${Object.values(VARIANTS).map(v => v.name + ' +' + Object.entries(v.bonus).map(([k, n]) => rewardLabel(k, n)).join(', ')).join(' · ')}. Rare and rarer monsters drop Prism Shards.</p>
    <div class="section-title"><h2>Items</h2></div><div class="stack">${items}</div>`;
}
function shopHTML() {
  return `<div class="row"><div class="grow"><h2 style="font-size:19px">Night Market</h2><div class="small muted">Spend coins, or craft from monster materials. No real money, ever.</div></div><span class="chip" style="color:var(--flash)">${S.coins}¢</span></div>
    ${matsHTML()}
    <div class="stack">${ITEM_ORDER.map(id => {
      const it = ITEMS[id];
      return `<div class="list-item" style="grid-template-columns:auto 1fr"><div class="item-ic"><i class="potion-ic" style="--pc:${it.color}"></i></div>
        <div class="grow"><h3>${esc(it.name)} <span class="muted num">×${S.items[id] || 0}</span></h3><p>${esc(it.desc)}</p>
        <div class="row wrap" style="margin-top:8px"><button class="btn small ${S.coins >= it.price ? 'primary' : 'disabled'}" data-act="buy" data-arg="${id}">Buy · ${it.price}¢</button>
        <button class="btn small ${canAfford(S, it.craft) ? 'ecto' : 'disabled'}" data-act="craft" data-arg="${id}">Craft · ${costHTML(it.craft)}</button></div></div></div>`;
    }).join('')}</div>`;
}

/* ---------- LAB ---------- */
function labScreen() {
  const n = claimableQuests();
  const seg = `<div class="seg">${[['research', 'Research'], ['quests', 'Orders' + (n ? ` (${n})` : '')], ['trophies', 'Trophies']].map(([id, l]) => `<button class="${ui.labTab === id ? 'on' : ''}" data-act="labTab" data-arg="${id}">${l}</button>`).join('')}</div>`;
  if (ui.labTab === 'research') {
    return `${seg}<div class="card row"><div class="grow"><h2 style="font-size:19px">Research Points: <span style="color:var(--ecto)">${S.rp}</span></h2>
      <div class="small muted">Earn RP by discovering new species (+2, more for rare ones), capturing a species for the first time (+3), levelling up, and completing orders.</div></div></div>
      <div class="stack">${RESEARCH.map(r => {
        const own = S.research[r.id], locked = r.req && !S.research[r.req], ok = S.rp >= r.cost && !locked;
        return `<div class="list-item ${own ? 'on' : ''} ${locked ? 'locked' : ''}" style="grid-template-columns:1fr auto"><div class="grow"><h3>${esc(r.name)}</h3><p>${esc(r.desc)}${locked ? ` <span style="color:var(--danger)">Requires ${esc(RESEARCH_BY_ID[r.req].name)}.</span>` : ''}</p></div>
          ${own ? '<span class="chip" style="color:var(--ecto)">DONE</span>' : `<button class="btn small ${ok ? 'ecto' : 'disabled'}" data-act="research" data-arg="${r.id}">${r.cost} RP</button>`}</div>`;
      }).join('')}</div>`;
  }
  if (ui.labTab === 'quests') {
    const done = QUESTS.filter(q => S.questsClaimed[q.id]);
    return `${seg}<section class="card"><div class="section-title"><h2>Active orders</h2></div>${activeQuests(S).map(questHTML).join('') || '<p class="muted">All orders complete!</p>'}</section>
      <section class="card"><div class="section-title"><h2>Completed</h2><span class="small muted">${done.length}/${QUESTS.length}</span></div>
      ${done.length ? done.map(q => `<div class="quest"><h3 class="muted">✓ ${esc(q.name)}</h3><span></span><p>${esc(q.desc)}</p></div>`).join('') : '<p class="muted small">Finished orders appear here.</p>'}</section>`;
  }
  const st = S.stats;
  return `${seg}<div class="stack">${ACHIEVEMENTS.map(a => `<div class="list-item ${S.achievements[a.id] ? 'on' : 'locked'}" style="grid-template-columns:auto 1fr auto"><div class="item-ic" style="color:${S.achievements[a.id] ? 'var(--flash)' : 'var(--line)'}">★</div>
      <div><h3>${esc(a.name)}</h3><p>${esc(a.desc)} · ${Object.entries(a.reward).map(([k, v]) => esc(rewardLabel(k, v))).join(', ')}</p></div>${S.achievements[a.id] ? `<span class="small muted">${fmtDate(S.achievements[a.id])}</span>` : '<span></span>'}</div>`).join('')}</div>
    <section class="card"><div class="section-title"><h2>Hunter's log</h2></div>
      <div class="wstats" style="font-size:13px"><span>Photos <b>${st.photos}</b></span><span>Encounters <b>${st.encounters}</b></span><span>Wins <b>${st.wins}</b></span><span>Captures <b>${st.captures}</b></span><span>Escapes <b>${st.flees}</b></span><span>Knockouts <b>${st.losses}</b></span><span>Object kinds <b>${Object.keys(st.objsPhotographed || {}).length}</b></span></div></section>`;
}

/* ---------- settings ---------- */
function engineRowHTML() {
  const E = Engine.status;
  return `<div><b>Recognition engine</b><p>${engineStatusLine()} Every player uses the same engine: COCO-SSD + MobileNet v2 + TinyCLIP, all running on this phone. Photos are never uploaded.</p>${E.state === 'loading' ? engineProgressHTML() : ''}</div>${E.state === 'ready' || E.state === 'loading' ? '' : `<button class="btn small" data-act="lensPrepare">${E.state === 'failed' ? 'Retry' : 'Download'}</button>`}`;
}
// start-up stages, to investigate slow or blank starts (e.g. the detector on the CPU backend)
const loadTimesText = () => { const E = Engine.status, s = E.stageMs || {}; return `Engine load ${E.loadMs || '–'} ms (detector ${s.lens ?? '–'}, TinyCLIP ${s.clip ?? '–'}) · last camera start ${ui.camStartMs ?? '–'} ms, longest main-thread block ${ui.camLongestBlock ?? '–'} ms · last photo: Analysing screen shown after ${ui.snapTimes ? ui.snapTimes.paintMs : '–'} ms, longest block while recognising ${ui.snapTimes ? ui.snapTimes.recognizeBlockMs : '–'} ms${E.recoveries ? ` · recoveries ${E.recoveries}` : ''}`; };
const backendsText = () => Object.entries(Engine.status.backends).map(([k, v]) => k + ' ' + v).join(', ') || 'not loaded';
function settingsSheet() {
  openSheet(`<div class="sheet-head"><h2>Settings & save</h2><button class="btn small ghost" data-act="closeSheet">Close</button></div>
    <button class="list-item" data-act="guide" style="text-align:left"><span class="e">📖</span><span class="grow"><b>Guide: how to play</b><br><span class="small muted">Status effects, combat, capture, rarity, items and research explained.</span></span><span class="muted">›</span></button>
    <div class="card stack"><b>Hunter name</b><p class="small muted" style="margin:0">Your own character's name, used in battles and the combat log. Monsters always keep their official names.</p>
      <div class="row"><input class="search grow" id="hunterNameInput" maxlength="${HUNTER_NAME_MAX * 2}" autocomplete="off" autocapitalize="words" enterkeyhint="done" aria-label="Hunter name" value="${esc(hunterName(S))}"><button class="btn ecto" data-act="saveHunterName">Save</button></div></div>
    <div class="card" style="padding-block:4px">
      <div class="toggle"><div><b>Sound effects</b><p>Synthesised on your device. Nothing plays until you tap.</p></div><button class="switch ${S.settings.muted ? '' : 'on'}" data-act="mute" aria-label="Toggle sound"></button></div>
      <div class="toggle" id="engineRow">${engineRowHTML()}</div>
      <div class="toggle"><div><b>Keep photo thumbnails</b><p>Off by default. When on, a tiny 96 px copy of the photo is stored with monsters you capture, in this browser only.</p></div><button class="switch ${S.settings.keepPhotos ? 'on' : ''}" data-act="toggleKeep" aria-label="Toggle photo thumbnails"></button></div>
    </div>
    ${saveBlocked ? `<div class="card warn stack"><b>Saved progress not loaded</b><p class="small" style="margin:0">${saveBlocked.reason === 'newer' ? `It was made by a newer SNAPMON (save format ${saveBlocked.version}).` : 'It could not be read.'} It is untouched. Copy this code before doing anything else; you can restore it once the newer version is back.</p>
      <textarea class="code" readonly>${esc('SNAPMON1:' + (() => { try { return btoa(unescape(encodeURIComponent(saveBlocked.raw))); } catch (e) { return ''; } })())}</textarea></div>` : ''}
    <div class="notice">${storageOK ? 'Progress saves automatically in this browser.' : 'This browser is blocking storage (private mode?), so progress will be lost when you close the page. Use the backup code below.'}</div>
    <div class="card stack"><b>Back up your progress</b><p class="small muted" style="margin:0">Copy this code somewhere safe (notes app, email to yourself). Paste it back below to restore on any device.</p>
      <textarea class="code" id="exportBox" readonly>${exportSave(S)}</textarea><button class="btn" data-act="copyExport">Copy backup code</button></div>
    <div class="card stack"><b>Restore from a backup code</b><textarea class="code" id="importBox" placeholder="Paste a SNAPMON1:… code here"></textarea><button class="btn ecto" data-act="importSave">Restore this backup</button></div>
    <div class="card stack" style="border-color:#6a2a3c"><b>Start over</b><p class="small muted" style="margin:0">Erases your hunter, monsters and encyclopedia from this browser. Type RESET to confirm.</p>
      <div class="row"><input class="search grow" id="resetBox" placeholder="RESET" autocomplete="off"><button class="btn danger" data-act="reset">Erase</button></div></div>
    ${developerHTML()}
    <p class="small muted">SNAPMON never uploads your photos. There are no accounts, ads or purchases. Camera access is requested only when you tap SNAP, and the camera stops the moment you take the shot or leave the app.</p>
    <p class="small muted" data-act="devTap">SNAPMON v${GAME_VERSION} · save format ${SAVE_VERSION} · engine ${Engine.ID}</p>${nativeBuildLine()}`, 'settings');
}

// Developer tools are hidden (tap the version line 7 times). They never change how hunting recognises objects:
// the comparison views exist only inside Field-test mode, which never creates monsters.
function developerHTML() {
  if (!devOn()) return '';
  const counts = objectCounts(), E = Engine.status;
  const open = S.settings.devOpen;
  return `<div class="card stack"><button class="row" data-act="devOpen" style="background:none;border:0;color:inherit;padding:0;text-align:left"><b class="grow">Developer &amp; testing</b><span class="muted">${open ? '▾' : '▸'}</span></button>
    ${open ? `<div class="toggle"><div><b>Recognition debug info</b><p>Shows what each part of the engine saw: predictions, boxes, scores, timing and backend.</p></div><button class="switch ${S.settings.debugLens ? 'on' : ''}" data-act="toggleDebug" aria-label="Toggle recognition debug info"></button></div>
    <div class="toggle"><div><b>Field-test mode</b><p>Photos are only recognised and logged with your verdicts, side by side: Hybrid, detector + classifier alone, TinyCLIP alone, and the colour extraction. No monsters appear.</p></div><button class="switch ${S.settings.fieldTest ? 'on' : ''}" data-act="toggleFieldTest" aria-label="Toggle field-test mode"></button></div>
    <div class="toggle"><div><b>Force CPU backend</b><p>Testing only: also runs the detector and classifier on the CPU instead of the GPU (TinyCLIP always runs on the CPU). Reloads the engine. Now: <span id="devBackends">${esc(backendsText())}</span>.</p></div><button class="switch ${S.settings.forceCPU ? 'on' : ''}" data-act="toggleForceCPU" aria-label="Toggle forced CPU backend"></button></div>
    <div class="toggle"><div><b>TinyCLIP on GPU (comparison)</b><p>Testing only: runs TinyCLIP on WebGPU, like v0.4.0, to compare speed. Results can differ from what players get. Reloads the engine.</p></div><button class="switch ${S.settings.clipGPU ? 'on' : ''}" data-act="toggleClipGPU" aria-label="Toggle TinyCLIP on GPU"></button></div>
    ${perfHTML()}
    ${devToolsHTML()}
    ${villageLabHTML()}
    ${combatLabHTML()}
    ${ftSummaryHTML()}
    <div class="row wrap"><button class="btn small grow" data-act="ftExport" data-arg="new">Copy new results (${ftNew().length})</button><button class="btn small" data-act="ftExport" data-arg="all">Copy whole log</button><button class="btn small danger" data-act="ftClear">Clear log</button></div>
    <div class="row wrap"><button class="btn small" data-act="engineRedownload">Delete saved engine files</button><span class="small muted grow" id="devLoadMs">${loadTimesText()}</span></div>
    <p class="small muted" style="margin:0">Monster designs: ${counts.dedicated} specific, ${counts.composed} built from parts, ${counts.related} borrowed from a related object, ${counts.family} general family designs.</p>` : ''}
  </div>`;
}

/* ---------- Village Laboratory (EXPERIMENTAL, developer-only; feature/android-village-lab) ----------
   Three rendering prototypes of a village in one place (src/village-lab/). Loaded lazily, only when DEV_TOOLS is true
   and the developer tools are unlocked; a release build does not even contain the files (tools/android/build-web.js).
   It never reads or writes the save: its residents are fixtures made by the game's generator, its state is in memory.
   It cannot open during a hunt, a scan, an encounter or a battle. */
function villageLabHTML() {
  return `<div class="card stack dev-tool" id="villageLabCard"><b>Village Laboratory (EXPERIMENTAL)</b>
      <p class="small muted" style="margin:0">Three prototype village renderers to compare (top-down 2D, angled 2.5D, 3D with pixel monsters). Nothing there is saved or affects your game.</p>
      <button class="btn small ecto" data-act="villageLab">Open Village Laboratory</button></div>`;
}
const VLAB_FILES = ['model.js', 'px.js', 'adapter.js', 'host.js'];
let vlabLoading = null;
function loadVillageLab() {
  if (!vlabLoading) vlabLoading = VLAB_FILES.reduce((p, f) => p.then(() => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'src/village-lab/' + f; s.async = false;
    s.onload = res; s.onerror = () => { vlabLoading = null; rej(new Error('missing ' + f)); }; document.head.appendChild(s);
  })), Promise.resolve());
  return vlabLoading;
}
function villageLabBusy() { return !!(ui.battle || ui.discovered || ui.pending || ui.busy || $('#overlay').innerHTML || Platform.camera.isOpen() || ui.cameraOpening); }
function openVillageLab() {
  if (DEV_TOOLS !== true || !devOn()) return;
  if (villageLabBusy()) { toast('Finish the current hunt or battle first.', 'bad'); return; }
  closeSheet();
  loadVillageLab().then(() => {
    if (villageLabBusy()) return;
    window.VillageLab.open({ devOn: () => DEV_TOOLS === true && devOn(), busy: villageLabBusy, toast, onExit: () => settingsSheet() });
  }, () => toast('The Village Laboratory is not part of this build.', 'bad'));
}

/* ---------- Combat Laboratory (EXPERIMENTAL, developer-only; feature/android-combat-lab, Phase 4E-1) ----------
   The PvE engine (src/pve/) with synthetic test presets (src/combat-lab/). Loaded lazily, only when DEV_TOOLS is true
   and the developer tools are unlocked; a release build does not contain the files (tools/android/build-web.js).
   Memory only: it never reads or writes the save. It cannot open during a hunt, a scan, an encounter or a battle. */
function combatLabHTML() {
  return `<div class="card stack dev-tool" id="combatLabCard"><b>Combat Laboratory (EXPERIMENTAL)</b>
      <p class="small muted" style="margin:0">The new PvE combat engine with synthetic test presets: manual turns, timeline, statuses, Chain Capacity, replay and a determinism check. Nothing there is saved or affects your game.</p>
      <button class="btn small ecto" data-act="combatLab">Open Combat Laboratory</button></div>`;
}
const CLAB_FILES = ['pve/core.js', 'pve/profile.js', 'pve/damage.js', 'pve/actions.js', 'pve/effects.js', 'pve/ops.js', 'pve/chain.js', 'pve/passives.js', 'pve/battle.js', 'pve/sim.js', 'pve/scenarios.js', 'pve/profile-p0.js',
  'combat-lab/model.js', 'combat-lab/expected.js', 'combat-lab/visual-model.js', 'combat-lab/battleview.js', 'combat-lab/host.js'];
let clabLoading = null;
function loadCombatLab() {
  if (!clabLoading) clabLoading = CLAB_FILES.reduce((p, f) => p.then(() => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'src/' + f; s.async = false;
    s.onload = res; s.onerror = () => { clabLoading = null; rej(new Error('missing ' + f)); }; document.head.appendChild(s);
  })), Promise.resolve());
  return clabLoading;
}
function openCombatLab() {
  if (DEV_TOOLS !== true || !devOn()) return;
  if (villageLabBusy()) { toast('Finish the current hunt or battle first.', 'bad'); return; }
  closeSheet();
  loadCombatLab().then(() => {
    if (villageLabBusy()) return;
    window.CombatLab.open({ devOn: () => DEV_TOOLS === true && devOn(), busy: villageLabBusy, toast, onExit: () => settingsSheet() });
  }, () => toast('The Combat Laboratory is not part of this build.', 'bad'));
}

/* ---------- developer tools: custom encounter, give items, God Mode (2026-11-26) ----------
   They act on the REAL save through devSpawnEncounter / devGrantItem / godModeOn in game.js, which refuse on their own
   when DEV_TOOLS is false or the tools are locked. Spawned monsters use the ordinary sighting, discovery, battle,
   capture and reward code. The chosen object/rarity/variant are remembered for this session only (repeat spawns). */
ui.devSel = ui.devSel || { obj: '', rarity: 'common', variant: 'normal', level: '', item: 'trap', qty: '10' }; // level '' = Auto
const devNorm = v => String(v == null ? '' : v).trim().toLowerCase();
// the exact registry object for what was typed: a canonical id, or a display name that names exactly one object; else null
function devResolveObj(v) {
  const raw = String(v == null ? '' : v).trim();
  if (raw && Object.prototype.hasOwnProperty.call(OBJECTS, raw) && OBJECTS[raw].id === raw) return raw;
  const q = devNorm(raw); if (!q) return null;
  const hits = OBJECT_LIST.filter(o => devNorm(o.name) === q || devNorm(o.name.split(' / ')[0]) === q);
  return hits.length === 1 ? hits[0].id : null;
}
function devObjMatches(v, max = 8) {
  const q = devNorm(v); if (q.length < 2) return [];
  const score = o => { const n = devNorm(o.name), id = o.id.toLowerCase(); return id === q || n === q ? 0 : n.startsWith(q) || id.startsWith(q) || id.replace(/^[a-z]_/, '').startsWith(q) ? 1 : n.includes(q) || id.includes(q) ? 2 : 9; };
  return OBJECT_LIST.map(o => [score(o), o]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).slice(0, max).map(x => x[1]);
}
function devObjStatusHTML(v) {
  const id = devResolveObj(v);
  if (id) return `<span style="color:var(--good)">Selected: <b>${esc(OBJECTS[id].name)}</b> · <code>${esc(id)}</code></span>`;
  if (!String(v || '').trim()) return 'Type at least 2 letters of an object name or id.';
  return devObjMatches(v).length ? 'Pick the exact object from the list below.' : '<span style="color:var(--danger)">No object matches. Check the name or id.</span>';
}
function devObjChanged() {
  const el = $('#devObjInput'); if (!el) return;
  ui.devSel.obj = el.value;
  const st = $('#devObjStatus'), list = $('#devObjResults'), id = devResolveObj(el.value);
  if (st) st.innerHTML = devObjStatusHTML(el.value);
  if (list) list.innerHTML = id ? '' : devObjMatches(el.value).map(o => `<button class="btn small dev-pick" data-act="devPickObj" data-arg="${esc(o.id)}"><b>${esc(o.name)}</b> <span class="muted">${esc(o.id)}</span></button>`).join('');
}
const devStockOf = id => MATERIALS[id] && id !== 'coins' ? (S.mats[id] || 0) : (S.items[id] || 0);
function devStockText(id) { const g = devGrantable().find(x => x.id === id); return g ? `You have ${devStockOf(id)} × ${g.name}.` : ''; }
function devToolsHTML() {
  const d = ui.devSel, sel = (a, b) => a === b ? ' selected' : '';
  const grant = devGrantable();
  return `<div class="toggle"><div><b>God Mode</b><p>Developer only. In every real battle (camera hunts and custom encounters) your hunter's HP cannot drop: enemy hits and poison/burn damage are blocked. Nothing else changes: enemies act normally, specials cost energy, items and Snap Traps are used up, capture chances and rewards are normal.</p></div><button class="switch ${S.settings.devGodMode === true ? 'on' : ''}" data-act="toggleGodMode" aria-pressed="${S.settings.devGodMode === true}" aria-label="Toggle God Mode"></button></div>
    <div class="card stack dev-tool" id="devSpawnCard"><b>Custom encounter</b>
      <p class="small muted" style="margin:0">Starts a real encounter without the camera: the normal discovery screen, battle, capture, rewards and collection. Object locks and normal hunting are not changed. A slot you already own still shows "Already owned".</p>
      <label class="small" for="devObjInput">Object (exact id, or search by name)</label>
      <input class="search" id="devObjInput" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" placeholder="e.g. x_light_switch or mug" value="${esc(d.obj)}">
      <div class="small muted" id="devObjStatus" aria-live="polite">${devObjStatusHTML(d.obj)}</div>
      <div class="dev-results" id="devObjResults"></div>
      <div class="row wrap dev-row"><label class="small grow">Rarity<select id="devRarity" class="search">${RARITIES.map(r => `<option value="${r.id}"${sel(r.id, d.rarity)}>${esc(r.name)}</option>`).join('')}</select></label>
        <label class="small grow">Variant<select id="devVariant" class="search">${[['normal', 'Normal'], ['spectral', 'Spectral'], ['mutated', 'Mutated'], ['prismatic', 'Prismatic']].map(([v, n]) => `<option value="${v}"${sel(v, d.variant)}>${n}</option>`).join('')}</select></label>
        <label class="small dev-level">Monster level<input id="devLevel" class="search" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" placeholder="Auto" aria-describedby="devLevelHelp" value="${esc(d.level || '')}"></label></div>
      <div class="small muted" id="devLevelHelp">Monster level ${DEV_LEVEL_MIN}–${DEV_LEVEL_MAX}, or empty for Auto (your hunter level + the rarity's usual bonus, as in a camera hunt).</div>
      <button class="btn ecto block" data-act="devSpawn">Spawn encounter</button></div>
    <div class="card stack dev-tool" id="devGrantCard"><b>Give items</b>
      <p class="small muted" style="margin:0">Adds to your real bag and saves at once (1–${DEV_GRANT_MAX} per tap). Prices and crafting costs are unchanged.</p>
      <label class="small">Item or material<select id="devItem" class="search"><optgroup label="Items">${grant.filter(g => g.kind === 'item').map(g => `<option value="${g.id}"${sel(g.id, d.item)}>${esc(g.name)}</option>`).join('')}</optgroup><optgroup label="Materials">${grant.filter(g => g.kind === 'mat').map(g => `<option value="${g.id}"${sel(g.id, d.item)}>${esc(g.name)}</option>`).join('')}</optgroup></select></label>
      <div class="row dev-row"><input class="search grow" id="devQty" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-label="Quantity" value="${esc(d.qty)}"><button class="btn ecto" data-act="devGrant">Add</button></div>
      <div class="small muted" id="devStock" aria-live="polite">${esc(devStockText(d.item))}</div></div>`;
}
function devSpawnAction() {
  if (!devOn()) return;
  if (ui.battle || ui.pending || ui.discovered) return toast('Finish the current encounter first.', 'bad');
  const inp = $('#devObjInput'), rar = $('#devRarity'), vr = $('#devVariant'); if (!inp || !rar || !vr) return;
  const id = devResolveObj(inp.value);
  if (!id) { devObjChanged(); return toast('Choose an exact object from the list first.', 'bad'); }
  const lvEl = $('#devLevel'), level = lvEl ? lvEl.value : '';
  ui.devSel = { ...ui.devSel, obj: id, rarity: rar.value, variant: vr.value, level };
  const r = devSpawnEncounter(S, id, rar.value, vr.value, RNG, level);
  if (!r.ok) return toast(r.error, 'bad');
  closeSheet(); if (Platform.camera.isOpen()) closeCamera();
  const m = r.monster, seen = recordSighting(S, m); // the ordinary sighting: encyclopedia, counters, research points
  persist(true);
  showDiscovery(m, seen);
}
function devGrantAction() {
  if (!devOn()) return;
  const it = $('#devItem'), q = $('#devQty'); if (!it || !q) return;
  ui.devSel = { ...ui.devSel, item: it.value, qty: q.value };
  const r = devGrantItem(S, it.value, q.value);
  if (!r.ok) return toast(r.error, 'bad');
  persist(true);
  const st = $('#devStock'); if (st) st.textContent = devStockText(it.value);
  const box = $('#exportBox'); if (box) box.value = exportSave(S);
  renderTop(); toast(`Added ${Number(q.value)} × ${devGrantable().find(x => x.id === it.value).name}. You now have ${r.total}.`);
}
document.addEventListener('input', ev => { if (ev.target && ev.target.id === 'devObjInput') devObjChanged(); else if (ev.target && ev.target.id === 'devLevel') ui.devSel.level = ev.target.value; });
document.addEventListener('change', ev => {
  const t = ev.target; if (!t || !t.id) return;
  if (t.id === 'devItem') { ui.devSel.item = t.value; const st = $('#devStock'); if (st) st.textContent = devStockText(t.value); }
  else if (t.id === 'devRarity') ui.devSel.rarity = t.value; else if (t.id === 'devVariant') ui.devSel.variant = t.value; else if (t.id === 'devLevel') ui.devSel.level = t.value;
});

/* ---------- sheets ---------- */
// key: when the same sheet is already open, its contents are updated in place: no re-opening animation, and the
// scroll position, typed text and focus are kept (Settings used to jump to the top on every change)
function openSheet(html, key) {
  const cur = $('#sheet .sheet');
  if (key && cur && cur.dataset.key === key) {
    const top = cur.scrollTop, vals = {}, focus = document.activeElement && cur.contains(document.activeElement) ? document.activeElement.id : '';
    cur.querySelectorAll('input[id], textarea[id]:not([readonly])').forEach(e => { vals[e.id] = e.value; });
    cur.innerHTML = html;
    for (const [id, v] of Object.entries(vals)) { const e = cur.querySelector('#' + id); if (e) e.value = v; }
    cur.scrollTop = top;
    if (focus) { const f = cur.querySelector('#' + focus); if (f) f.focus({ preventScroll: true }); }
    return;
  }
  $('#sheet').innerHTML = `<div class="sheet-wrap" data-act="sheetBg"><div class="sheet" role="dialog" aria-modal="true"${key ? ` data-key="${key}"` : ''}>${html}</div></div>`;
}
// flip one switch in place (no rebuild); also refreshes the backup code, which contains the settings
function setSwitch(el, on) {
  if (el) { el.classList.toggle('on', !!on); el.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  const box = $('#exportBox'); if (box) box.value = exportSave(S);
}
function closeSheet() { $('#sheet').innerHTML = ''; }

/* ---------- actions ---------- */
const actions = {
  tab(id) { ui.tab = id; closeSheet(); render(); window.scrollTo({ top: 0 }); },
  mute() { S.settings.muted = !S.settings.muted; SFX.setMuted(S.settings.muted); persist(); renderTop(); const sw = $('#sheet .switch[data-act="mute"]'); if (sw) setSwitch(sw, !S.settings.muted); },
  settings: settingsSheet, closeSheet,
  sheetBg(_, el, ev) { if (ev.target === el) closeSheet(); },
  openCamera, camClose: closeCamera, camSnap, licences: () => showLicences(),
  camZoom(dir) { const z = ui.camZoom; if (z) z.apply(z.value + (dir === '+' ? 1 : -1) * Math.max(z.info.step, (z.info.max - z.info.min) / 10)); },
  cancelPhoto,
  guide() { openSheet(Guide.html(ui.guideOpen), 'guide'); },
  pickCand(i) { scan(i); },
  refreshLook(id) { const m = S.monsters.find(x => x.id === id); if (m && applyIdentityUpdate(S, m)) { persist(); render(); monsterSheet(id); toast('Look updated.'); } },
  undoLook(id) { const m = S.monsters.find(x => x.id === id); if (m && undoIdentityUpdate(m)) { persist(); render(); monsterSheet(id); } },
  wrongObject(arg) { const p = ui.pending; if (!p || !p.rec || p.scanning) return; wrongObject(p, arg === 'all' ? p.rec.candidates.map(c => c.obj) : [p.rec.candidates[+arg].obj]); },
  pickAlt(i) { const p = ui.pending; if (p && p.alts && p.alts[+i]) scan(p.alts[+i]); },
  retakePhoto() { cancelPhoto(); openCamera(); },
  lensRetry() { if (ui.pending) { ui.pending.t0 = Date.now(); recognizeFlow(); } },
  lensPrepare() { Engine.load().then(ok => { if (ok) { S.settings.engineCached = true; persist(); } }); },
  engineDownload() { ui.engineNoticeOk = true; showEngineLoading(openCamera); },
  devTap() {
    ui.devTaps = (ui.devTaps || 0) + 1;
    if (DEV_TOOLS && ui.devTaps >= 7 && !S.settings.devUnlocked) { S.settings.devUnlocked = true; persist(); toast('Developer tools unlocked.'); settingsSheet(); }
  },
  toggleGodMode(_, el) { if (!devOn()) return; S.settings.devGodMode = S.settings.devGodMode !== true; persist(true); setSwitch(el, S.settings.devGodMode); render(); }, // render: the Hunt-screen reminder
  devPickObj(id) { const el = $('#devObjInput'); if (!el || !OBJECTS[id]) return; el.value = id; devObjChanged(); },
  devSpawn() { devSpawnAction(); },
  devGrant() { devGrantAction(); },
  villageLab() { openVillageLab(); },
  combatLab() { openCombatLab(); },
  toggleForceCPU(_, el) { S.settings.forceCPU = !S.settings.forceCPU; persist(); setSwitch(el, S.settings.forceCPU); Engine.setForceCPU(S.settings.forceCPU); Engine.load(); },
  toggleClipGPU(_, el) { if (!Platform.assets.webgpu && !S.settings.clipGPU) { toast('Not available in the Android app (the WebGPU runtime is not packaged).'); return; } S.settings.clipGPU = !S.settings.clipGPU; persist(); setSwitch(el, S.settings.clipGPU); Engine.setClipGPU(S.settings.clipGPU); Engine.load(); },
  perfExport() {
    const text = JSON.stringify({ app: 'snapmon', version: GAME_VERSION, exported: new Date().toISOString(), timings: Engine.perfLog() });
    try { navigator.clipboard.writeText(text).then(() => toast('Timings copied.'), () => toast('Copy failed.', 'bad')); } catch (e) { toast('Copy failed.', 'bad'); }
  },
  perfClear() { Engine.clearPerf(); settingsSheet(); },
  combatLog: () => combatLogSheet(),
  saveHunterName() {
    const el = $('#hunterNameInput'); if (!el) return;
    const v = cleanHunterName(el.value);
    if (!v) { toast('Please enter a name with at least one letter or number (up to ' + HUNTER_NAME_MAX + ' characters).', 'bad'); el.value = hunterName(S); return; }
    S.hunterName = v; persist(true); el.value = v; render(); toast(`Hunter name saved: ${v}.`);
  },
  rejExport() {
    const text = JSON.stringify({ app: 'snapmon', version: GAME_VERSION, exported: new Date().toISOString(), rejections: rejLog() });
    try { navigator.clipboard.writeText(text).then(() => toast('Reports copied.'), () => toast('Copy failed.', 'bad')); } catch (e) { toast('Copy failed.', 'bad'); }
  },
  async engineRedownload(_, el) {
    if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Tap again to delete'; return; }
    await Engine.clearCache(); S.settings.engineCached = false; persist(); toast('Saved engine files deleted. They download again on the next hunt.'); settingsSheet();
  },
  closeOverlay() { $('#overlay').innerHTML = ''; render(); },
  fight() { const m = ui.discovered; ui.discovered = null; if (m) startBattle(m); },
  ignore() {
    const m = ui.discovered; ui.discovered = null; $('#overlay').innerHTML = '';
    if (m && ui.lastSightings[0] && ui.lastSightings[0].dna === m.dna) ui.lastSightings[0].outcome = 'slipped away';
    toast(`${m ? m.name.split(',')[0] : 'It'} melts back into the shadows.`); render();
  },
  bAttack: () => battleAction('attack'), bSpecial: () => battleAction('special'), bCapture: () => battleAction('capture'), bFlee: () => battleAction('flee'),
  bItems() { if (!ui.busy) itemsSheet(); }, bInfo: infoSheet, bUse: id => battleAction('item', id),
  claim(id) {
    const r = claimQuest(S, id); if (!r) return;
    SFX.coin(); const lv = r.filter(x => x.levelUp);
    toast('Order complete: ' + r.filter(x => x.k).map(x => rewardLabel(x.k, x.v)).join(', '), 'gold');
    if (lv.length) SFX.levelup();
    checkAchievements(S).forEach(a => toast('Achievement: ' + a.name, 'gold'));
    persist(); render();
  },
  quickHeal() { const r = useItem(null, S, 'potion'); if (r.ok) { SFX.heal(); toast(`Healed ${r.ev[0].amt} HP.`); persist(); render(); } },
  dexView(v) { ui.dexView = v; render(); }, fR(v) { ui.fR = v; render(); }, fF(v) { ui.fF = v; render(); },
  mon: monsterSheet, species: speciesSheet,
  viewNew(id) { $('#overlay').innerHTML = ''; ui.tab = 'dex'; ui.dexView = 'captured'; render(); monsterSheet(id); },
  buddy(id) { S.companion = S.companion === id ? null : id; S.hp = Math.min(S.hp, hunterStats(S).maxHp); persist(); render(); monsterSheet(id); },
  release(id, el) {
    if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Tap again to release'; return; }
    const r = releaseMonster(S, id); closeSheet(); persist(); render();
    if (r) toast('Released into the wild. It left behind ' + Object.entries(r).map(([k, v]) => rewardLabel(k, v)).join(', ') + '.');
  },
  gearTab(t) { ui.gearTab = t; render(); }, labTab(t) { ui.labTab = t; render(); },
  equip(id) { if (S.weapons[id] != null) { S.equipped = id; SFX.click(); persist(); render(); } },
  upgrade(id) { if (upgradeWeapon(S, id)) { SFX.levelup(); toast(`${WEAPONS[id].name} upgraded to +${S.weapons[id]}!`, 'gold'); persist(); render(); } },
  unlockW(id) { if (unlockWeapon(S, id)) { SFX.rare(); toast(`Forged the ${WEAPONS[id].name}!`, 'gold'); checkAchievements(S).forEach(a => toast('Achievement: ' + a.name, 'gold')); persist(); render(); } },
  charm(id) { toggleCharm(S, id); persist(); render(); },
  useOut(id) { const r = useItem(null, S, id); if (r.ok) { SFX.heal(); toast(`${ITEMS[id].name} used.`); persist(); render(); } else if (r.ev[0]) toast(r.ev[0].msg); },
  buy(id) { if (buyItem(S, id)) { SFX.coin(); persist(); render(); } },
  craft(id) { if (craftItem(S, id)) { SFX.coin(); toast(`Crafted ${ITEMS[id].name}.`); persist(); render(); } },
  research(id) { if (buyResearch(S, id)) { SFX.levelup(); toast(`Research complete: ${RESEARCH_BY_ID[id].name}`, 'gold'); persist(); render(); } },
  toggleDebug(_, el) { S.settings.debugLens = !S.settings.debugLens; persist(); setSwitch(el, S.settings.debugLens); },
  devOpen() { S.settings.devOpen = !S.settings.devOpen; persist(); settingsSheet(); },
  toggleFieldTest(_, el) { S.settings.fieldTest = !S.settings.fieldTest; persist(); setSwitch(el, S.settings.fieldTest); },
  ftMark(arg, el) {
    const p = ui.pending; if (!p || !p.ft) return;
    const [model, v] = arg.split(':'); p.ft.marks[model] = v;
    el.parentNode.querySelectorAll('.fchip').forEach(b => b.classList.toggle('on', b === el));
  },
  ftSave() {
    const p = ui.pending; if (!p || !p.ft) return;
    p.ft.truth = ($('#ftTruth').value || '').trim().slice(0, 60) || null;
    const list = ftLoad(); list.push(p.ft); ftSave(list);
    toast(`Logged (${list.length} field-test photos).`); openCamera();
  },
  ftExport(which) {
    const entries = which === 'new' ? ftNew() : ftLoad();
    if (!entries.length) return toast('Nothing new since the last copy.');
    const text = JSON.stringify({ app: 'snapmon', version: GAME_VERSION, exported: new Date().toISOString(), entries });
    const done = () => { Platform.storage.set(FT_KEY + '.copied', String(entries[entries.length - 1].t)); toast(`${entries.length} field-test results copied.`); settingsSheet(); };
    try { navigator.clipboard.writeText(text).then(done, () => toast('Copy failed.', 'bad')); } catch (e) { toast('Copy failed.', 'bad'); }
  },
  ftClear(_, el) {
    if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Tap again'; return; }
    Platform.storage.remove(FT_KEY); Platform.storage.remove(FT_KEY + '.copied'); settingsSheet();
  },
  toggleKeep(_, el) { S.settings.keepPhotos = !S.settings.keepPhotos; persist(); setSwitch(el, S.settings.keepPhotos); },
  copyExport() {
    const box = $('#exportBox'); box.value = exportSave(S);
    const fallback = () => { box.focus(); box.select(); toast('Code selected — use your phone’s Copy.'); };
    try { navigator.clipboard.writeText(box.value).then(() => toast('Backup code copied.'), fallback); } catch (e) { fallback(); }
  },
  importSave() {
    try { const s = importSave($('#importBox').value); S = s; saveState(S); SFX.setMuted(S.settings.muted); closeSheet(); render(); toast('Backup restored. Welcome back, hunter.', 'gold'); }
    catch (e) { toast(e.message || 'That code could not be read.', 'bad'); }
  },
  reset() {
    if (($('#resetBox').value || '').trim().toUpperCase() !== 'RESET') return toast('Type RESET in the box first.', 'bad');
    S = freshState(); saveState(S); ui.lastSightings = []; closeSheet(); ui.tab = 'hunt'; render(); toast('Fresh start. Go find your first monster.');
  },
};
document.addEventListener('click', ev => {
  SFX.unlock();
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const fn = actions[el.dataset.act]; if (!fn) return;
  fn(el.dataset.arg, el, ev);
});
// the camera never runs in the background: leaving the app closes it
document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(true); if (Platform.camera.isOpen()) closeCamera(); } else resumeEngine(); });
window.addEventListener('pageshow', e => { if (e.persisted) resumeEngine(); });
document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('.guide-sec') && e.target.open) ui.guideOpen = e.target.dataset.sec; }, true);
// back in the foreground: make sure the recognition engine still works (Android may have taken its GPU context or
// frozen its worker) and quietly reload it from the phone's cache if not, before the player takes the next photo
function resumeEngine() { if (Engine.status.state === 'ready') Engine.check(); }
window.addEventListener('pagehide', () => persist(true));
setInterval(() => { if (!ui.battle && !document.hidden) { const before = S.hp; regen(S); if (S.hp !== before) { renderTop(); persist(); } } }, 20000);

/* ---------- Android Back button ----------
   Back closes what is on top (sheet → camera → photo flow → other overlays), then returns to the Hunt screen; on the
   Hunt screen the first Back shows a toast and a second Back within 2 s leaves SNAPMON.
   Browser: SNAPMON keeps ONE extra "guard" history entry above its page, so Back fires popstate instead of leaving.
   The guard is (re)armed by the player's taps, because Chrome ignores history entries added without a user gesture
   when the user presses Back; it is never stacked, so history cannot grow or loop and Forward is not broken.
   Native (Capacitor): call SnapmonNav.back() from the platform's backButton listener and exit the app when it
   returns 'exit' (see docs/ANDROID.md). */
const Nav = (() => {
  let exitArmedAt = 0;
  const isGuard = () => history.state && history.state.snapmon === 'guard';
  function arm() { if (!isGuard()) { try { history.pushState({ snapmon: 'guard' }, ''); } catch (e) {} } }
  // returns 'handled' (something was closed), 'armed' (exit toast shown) or 'exit'
  function back() {
    if (window.VillageLab && window.VillageLab.isOpen()) return window.VillageLab.back(); // developer lab: it handles its own levels, never 'exit'
    if (window.CombatLab && window.CombatLab.isOpen()) return window.CombatLab.back();   // developer lab (PvE): its own levels, never 'exit'
    if ($('#sheet').innerHTML) { closeSheet(); return 'handled'; }
    if ($('#overlay').innerHTML) {
      if (Platform.camera.isOpen() || $('#camVideo')) { closeCamera(); return 'handled'; }
      if (ui.battle) { toast('Finish the battle, or use Flee to escape.'); return 'handled'; }        // never abandon a fight silently
      if (ui.discovered) { toast('Choose Fight or Let it slip away.'); return 'handled'; }            // an encounter is a decision
      if (ui.pending && ui.pending.scanning) return 'handled';                                        // the scan finishes by itself
      if (ui.pending) { cancelPhoto(); return 'handled'; }
      $('#overlay').innerHTML = ''; render(); return 'handled';
    }
    if (ui.tab !== 'hunt') { actions.tab('hunt'); return 'handled'; }
    if (Date.now() - exitArmedAt < 2000) { exitArmedAt = 0; persist(true); return 'exit'; }
    exitArmedAt = Date.now(); toast('Press Back again to exit SnapMon.'); return 'armed';
  }
  try { if (!history.state || !history.state.snapmon) history.replaceState({ snapmon: 'root' }, ''); } catch (e) {}
  document.addEventListener('pointerdown', arm, true);
  document.addEventListener('keydown', arm, true);
  window.addEventListener('popstate', ev => {
    if (ev.state && ev.state.snapmon === 'guard') return; // Forward onto our own guard: nothing to do
    const r = back();
    if (r === 'exit') history.back(); // leave SNAPMON (closes an installed app; returns to the previous page in a tab)
    else arm();                        // put the guard back (if Chrome skips it, the next tap re-arms it)
  });
  return { back, arm };
})();
window.SnapmonNav = { back: Nav.back }; // for a native wrapper's hardware Back button

/* test hooks (used by the automated browser tests) */
window.__snapmon = { get S() { return S; }, set S(v) { S = v; }, ui, actions, setRNG: f => { RNG = f; }, setClock: f => { CLOCK = f; }, render };

render();
persist(true);
if (migratedFrom) setTimeout(() => toast(`Save upgraded from format ${migratedFrom} to ${SAVE_VERSION}. Your monsters were kept; a copy of the old save is stored too.`), 800);
// v0.4: Hybrid is the only recogniser; the old developer switch between recognisers is gone
delete S.settings.expLens;
if (S.settings.forceCPU && devOn()) Engine.setForceCPU(true);
if (S.settings.clipGPU && devOn() && Platform.assets.webgpu) Engine.setClipGPU(true);
if (S.settings.engineCached || Platform.assets.bundled) setTimeout(() => Engine.load(), 300); // engine saved on this phone (or built into the app): wake it right away (SNAP unlocks when ready)
