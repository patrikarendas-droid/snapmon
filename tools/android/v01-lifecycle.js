'use strict';
// V01 transient-feedback lifecycle check, shared by the emulator test (tools/android/emulator-smoke.js) and its fault-
// injection proof (tests/e2e-v01-lifecycle.js). D-063 / docs/pve/LAB.md: a readable cue over a sprite stays fully
// readable until 1,000 ms, fades to 0 by 2,000 ms and is removed — WALL-CLOCK time.
//
// Every cue is followed by its stable feedback id (fid) from the view, never by an estimated timestamp. Each cue carries
// two clocks, both measured, both asserted:
//   wall clock  performance.now() − the frame its lifecycle started on (anim.startTime, same time base). The player-facing
//               thresholds are the original ones, unchanged: ≥ 0.95 opacity at 0.70–0.95 s, mid-fade (0.2–0.8) at
//               1.4–1.6 s, nothing visible (> 0.02) and nothing left in the DOM after 2.15 s.
//   animation   the lifecycle animation's own clock (currentTime) and timing: duration exactly 2,000 ms, no delay,
//   clock       playback rate 1; the same readability windows on currentTime.
// Plus the anchor between them: the lifecycle must start no later than the first frame SCHEDULED after the first frame
// that ran once the cue existed, so no playback delay can hide in "rendering latency". Measured in Chromium: without a
// stall it starts on that first frame (+5.7 ms); after a 300 ms main-thread stall the frame stamped +5.7 ms runs at
// +302.3 ms, a catch-up frame stamped +289 ms runs at +304.3 ms, and the lifecycle starts with either the catch-up frame
// or the next scheduled one (+305.6 ms) — composited opacity/transform animations start on the frame after the one that
// commits them. Rendering latency (creation → lifecycle start) is recorded for every cue and reported; so are the removal
// time and the old creation-anchored measure.
//
// Why the anchor is the first frame and not the creation instant: a cue cannot be on screen before a frame is rendered.
// On the CI emulator (software GPU) the first frame after a tap sometimes arrives 100–250 ms late; the old check started
// the clock at creation and counted that latency as "visible after 2.15 s" (run 48 attempt 1, run 48821252945).
const REQ = Object.freeze({ life: 2000, holdFrom: 700, holdTo: 950, holdMin: 0.95, midFrom: 1400, midTo: 1600, midLo: 0.2, midHi: 0.8, gone: 2150, visible: 0.02 });
const READABLE = ['dmg', 'crit', 'miss', 'heal', 'absorb', 'energy', 'overheal', 'block', 'label'];

// in-page sampler (self-contained: passed to page.evaluate). Samples every `every` ms for `ms` ms; logs every rendered
// frame as [frame timestamp, time the frame actually ran] — after a stall a frame runs long after its timestamp.
function sampler(arg) {
  const ms = arg.ms, every = arg.every || 40, READ = arg.read;
  const w = window.__v01 = { g: {}, frames: [], t0: performance.now(), end: null, maxT: 0, ticks: 0 };
  let run = true;
  const frame = ts => { if (!run) return; w.frames.push([ts, performance.now()]); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  const iv = setInterval(() => {
    const now = performance.now(), D = window.CombatLab.debug, fb = D.bvFeedback(), seen = {}; w.ticks++;
    w.maxT = Math.max(w.maxT, D.bv().transient);
    for (const f of fb) {
      seen[f.fid] = 1;
      const x = w.g[f.fid] || (w.g[f.fid] = { fid: f.fid, cue: f.cue, actor: f.actor, text: f.text, read: READ.includes(f.cue), born: f.born, start: null, dur: null, delay: null, rate: null, s: [], lastSeen: null, gone: null });
      if (f.anim) { if (f.anim.start != null) x.start = f.anim.start; x.dur = f.anim.dur; x.delay = f.anim.delay; x.rate = f.anim.rate; }
      x.s.push([now, f.opacity, f.anim ? f.anim.t : null]); x.lastSeen = now;
    }
    for (const k in w.g) { const x = w.g[k]; if (!seen[k] && x.gone == null) x.gone = now; }
    if (now - w.t0 > ms) { clearInterval(iv); run = false; w.end = now; }
  }, every);
}
const collect = () => window.__v01 && window.__v01.end != null ? window.__v01 : null;

const r0 = v => Math.round(v);
// evaluate a finished sample → { read, full, bad[], latency{min,max}, removal{max}, fromCreation{max, over}, frames }
function evaluate(w) {
  const bad = [], cues = Object.values(w.g).filter(x => x.read);
  const lat = [], rem = [], fromC = []; let full = 0, overC = 0;
  for (const x of cues) {
    const id = `${x.text || x.cue}#${x.fid}`;
    if (x.start == null) { bad.push(`${id}: no lifecycle animation started`); continue; }
    // animation timing
    if (x.dur !== REQ.life) bad.push(`${id}: lifecycle duration ${x.dur} ms (must be ${REQ.life})`);
    if (x.delay) bad.push(`${id}: lifecycle delay ${x.delay} ms (must be 0)`);
    if (x.rate !== 1) bad.push(`${id}: playback rate ${x.rate} (must be 1)`);
    // anchor: started no later than the first frame scheduled after the first frame that ran once the cue existed
    const ran = w.frames.find(f => f[1] > x.born), next = ran && w.frames.find(f => f[0] >= ran[1]);
    if (next && x.start > next[0] + 0.5) bad.push(`${id}: lifecycle started ${r0(x.start - x.born)} ms after creation, ${r0(x.start - next[0])} ms after the first frame scheduled once it was rendered (${w.frames.filter(f => f[1] > x.born && f[0] < x.start - 0.5).length} frames ran before it)`);
    lat.push(x.start - x.born);
    // wall clock since the first frame + animation clock
    let hold = 0, mid = 0;
    for (const [now, op, t] of x.s) {
      const a = now - x.start;
      if (a >= REQ.holdFrom && a <= REQ.holdTo) { hold++; if (op < REQ.holdMin) bad.push(`${id}: opacity ${op.toFixed(2)} at ${r0(a)} ms (wall) — not fully visible near 1 s`); }
      if (a >= REQ.midFrom && a <= REQ.midTo) { mid++; if (op <= REQ.midLo || op >= REQ.midHi) bad.push(`${id}: opacity ${op.toFixed(2)} at ${r0(a)} ms (wall) — not mid-fade near 1.5 s`); }
      if (a > REQ.gone && op > REQ.visible) bad.push(`${id}: opacity ${op.toFixed(2)} at ${r0(a)} ms (wall) — still visible after 2.15 s`);
      else if (a > REQ.gone) bad.push(`${id}: still in the DOM at ${r0(a)} ms (wall) — not removed after 2.15 s`);
      if (t != null && t >= REQ.holdFrom && t <= REQ.holdTo && op < REQ.holdMin) bad.push(`${id}: opacity ${op.toFixed(2)} at animation time ${r0(t)} ms — not fully visible near 1 s`);
      if (t != null && t >= REQ.midFrom && t <= REQ.midTo && (op <= REQ.midLo || op >= REQ.midHi)) bad.push(`${id}: opacity ${op.toFixed(2)} at animation time ${r0(t)} ms — not mid-fade near 1.5 s`);
      if (now - x.born > REQ.gone && op > REQ.visible) overC++;
    }
    if (x.gone == null && w.end - x.start > REQ.gone) bad.push(`${id}: never removed (sampled ${r0(w.end - x.start)} ms after its first frame)`);
    if (x.gone != null) rem.push(x.lastSeen - x.start);
    fromC.push(x.lastSeen - x.born);
    if (hold && mid && x.gone != null) full++;
  }
  const mm = a => a.length ? { min: r0(Math.min(...a)), max: r0(Math.max(...a)) } : { min: null, max: null };
  return { read: cues.length, full, bad: [...new Set(bad)], latency: mm(lat), lastSeen: mm(rem), fromCreation: Object.assign(mm(fromC), { over: overC }), frames: w.frames.length, ticks: w.ticks, maxT: w.maxT };
}
const summary = r => `${r.read} readable cue(s), ${r.full} sampled through their whole life; first frame ${r.latency.min}–${r.latency.max} ms after creation; last seen ≤ ${r.lastSeen.max} ms after its first frame (removed); creation-anchored: last seen ≤ ${r.fromCreation.max} ms, ${r.fromCreation.over} sample(s) > 2.15 s (diagnostic)`;

module.exports = { REQ, READABLE, sampler, collect, evaluate, summary };
