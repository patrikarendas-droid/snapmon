# Combat Laboratory on the phone (Phase 4E-1)

Status 2026-12-09: implemented on `feature/android-combat-lab` (engine `0.8.0-4E1`), revised twice after the owner's
phone tests: Quick Action + flexible Main/Quick order (D-046, build 31 test) and the consolidated revision D-047–D-056
(build 34 test: mandatory End Turn, turn separation, slower playback, effective stats, seeded tie priority, grouped
timeline, hold-to-read windows). Waiting for the owner gate. **Developer-only, experimental, memory-only.**

## Entry and isolation

- Settings → Developer & testing (unlocked: tap the version line 7 times) → **Combat Laboratory (EXPERIMENTAL)** →
  *Open Combat Laboratory*. Not available during a hunt, scan, encounter or battle.
- `src/ui.js` loads the scripts lazily (`src/pve/*.js`, `src/pve/profile-p0.js`, `src/combat-lab/model.js`,
  `expected.js`, `host.js`) only when `DEV_TOOLS` is true and the tools are unlocked; `host.js` refuses to open
  otherwise, even when called directly.
- A release build contains none of it: `tools/android/build-web.js` leaves `src/pve/` and `src/combat-lab/` out without
  `--dev-tools`; `tools/android/check-web.js` (also run by `check-apk.js` on the built release APK in CI) fails if they
  are present.
- Memory only: no localStorage, native store or save field; nothing from the lab reaches hunting, recognition,
  capture, saved monsters, the village, permissions or signing (`tests/combat-lab.js`, `tests/e2e-combat-lab.js`).
- All CSS classes are prefixed `clab-` / `cbl-` and none is styled by the game (tested both ways).

## Same engine as Node

The lab runs the shared engine in the WebView. The P0 profile is packaged as `src/pve/profile-p0.js`, generated from
`content/pve/profiles/p0.json` by `tools/pve/build-profile-js.js` (the test fails if it is stale). The AI is the
existing policy interface (`PVE.sim.POLICIES['damage-first']`, own `ai:<side>` stream). Every decision is resolved
completely by the engine first; the playback then only reveals the recorded events. Speed, skipping, the display state
and the log can never change outcomes, simulated time, RNG or fingerprints (tested: identical per-decision fingerprints
with and without the presentation path on frozen events).

## Presets (SYNTHETIC test presets — not monster builds)

All combatants are abstract P0 combatants with `lab.*` fixture actions and `lab.p.*` fixture passives. You command
team A (blue); team B (red) is the engine AI.

| Preset | Size | What it is for |
|---|---|---|
| Basics & Energy | 2 v 2 | plain hits, Energy costs and the +2 basic refund, cooldowns; Main and Quick Actions in either order (Quick *spark* +2 Energy can pay for heavy; *sharpen* boosts the Main Action) |
| Speed & timeline | 3 v 2 | Speed 150/100/80 vs 130/70; Haste, Chill, advance, gauge lock, Freeze |
| Damage over time & control | 2 v 3 | Burn, Poison, Bleed, Shock; detonate, convert, spread; Stun, Freeze, Silence, Taunt |
| Healing, shields & defence | 3 v 2 | heal/overheal, Regeneration, shields, Guard, Barrier, interception, reflection vs a heavy hitter and a corroder |
| Prism Circuit chain | 3 v 2 | Hunt a foe, heal the Prism Hunter to full, strike: lifesteal overheal → Safety Net → Gleam → … until a budget runs out (team A +4 bonus capacity, Second Wind); the foes ping/counter/volley back |
| Boss (3 vs 1) | 3 v 1 | boss seed (HP ×4) with sweep, heavy, Stun and a counter |
| Swarm (3 vs 15) | 3 v 15 | swarm seeds (HP ×0.25, Attack ×0.35); area attacks, splash, a long scrolling roster |

## Screen

- **Top bar:** Back, preset, seed, time; menu: Restart (same seed), New seed, Watch replay, Verify replay, Copy
  diagnostics + replay, Auto-play team A, engine time per decision (measured on the device).
- **Teams:** HP bar (+ shield overlay), Shield, Energy, Speed/rate, gauge, effect chips with readable names and
  remaining units, optional resources, Stun. More than 6 combatants → dense grid. The combatant acting in the current
  playback is outlined (gold); the one whose decision is pending is outlined when idle. Tap a card → inspection sheet:
  effective stats with base and modifier (e.g. "Attack 125 (+25; base 100)", Speed as base × gauge rate), conditional
  modifiers listed separately (Vulnerability, Guard, Resistance, Exposure, Decay, Corrosion, Reflection), every effect
  with readable name, units left AND end time (Poison cohorts listed per expiry), source, stacks/pool/potency/finite
  packets/magnitude/charges; shield grants; resources; synthetic passives; actions with category, cost, cooldown and a
  generated explanation; a note that time is simulated (Speed 100 = one gauge cycle per 100 units, not seconds).
- **Next turns (D-056):** grouped by timestamp — a "now" group with the pending combatant, then one group per
  timestamp in scheduler order, same-time groups labelled with their seeded priority ("tie: A first"), ↻ on a combatant
  acting again right after itself. It is the forecast of the current playback position, "if nothing changes".
- **Chain Capacity:** both teams' remaining/base budget (+ Second Wind reserve), chain length, ceiling; highlighted
  while a chain plays; the last chain's length and why it ended.
- **Combat log:** colour-coded classes incl. turn separators ("▶ … TURN START", "■ … turn over"), extra actions
  ("↳ … EXTRA action … not a normal turn"), indented reactions, End Turn lines. Last 60 lines; *Full log* shows all.
- **Turn bar + dock (D-046, D-050, D-054):** a bar says whose turn it is — "choose the Main Action (and optionally one
  Quick Action, in any order)", "Main Action done — use the Quick Action or press End turn", "turn complete — review the
  battlefield, then press End turn", "Enemy turn: …", "EXTRA action … (Main only; not a normal turn)". Below it the
  **Main Actions** and **Quick Actions** categories with their slot state (*Available*, *Used this turn*, *Unavailable ·
  reason*). **End turn is always visible in a manual normal turn**: disabled before the Main Action and while playback
  runs; enabled once the Main Action has resolved. The turn never advances on its own — not when both slots are used,
  Energy is 0 or no Quick Action is equipped. Unavailable actions are greyed (aria-disabled) but stay inspectable.
- **Hold-to-read windows (D-055):** hold a finger ~450 ms (provisional) on an action, effect chip, stat, Energy,
  Shield, resource or passive: a window explains it (category, cost, cooldown, availability and why, targets, scaling;
  effect purpose, magnitude, remaining time, source; passive trigger and Chain Capacity cost). It is anchored at the
  first touch point and extends away from the finger: lower-right press → its bottom-right corner at the finger,
  lower-left → bottom-left, upper-right → top-right, upper-left → top-left (usable screen without status/navigation
  bars); it flips or is clamped when it would not fit. Release hides it at once; nothing is selected or executed. A
  short tap works as before; moving the finger before the window appears scrolls normally.

## Playback (D-045, D-054; provisional pacing)

- The engine resolves first; playback only reveals. Each resolved decision is one segment with its own engine view and
  forecast, so the shown HP/Shield/Energy, effects, timeline and acting combatant match the playback position (effect
  chips and the timeline update at the end of each segment; HP/Shield/Energy per event). An enemy's later result is
  never shown while an earlier action is still playing.
- Each displayed event is one beat: 1,040 ms (half of build 34's 520 ms), turn lines a bit shorter.
- In one root: reactions 1–3 at normal pace, 4–10 at 340 ms, beyond 10 compressed into one beat per 10 reactions.
- Speed 0.5× / 1× / 2× / 4×. **Skip** shows everything already resolved up to the next decision — for the player that is
  their own completed action state (the engine waits there for End Turn), never the next combatant's turn.
- When a root with reactions closes: "CHAIN ENDED after N reactions: <why> · spent A x / B y".

## Replay, export, determinism check

- **Copy diagnostics + replay:** one JSON with compact diagnostics (`synthetic: true`, preset, seed, engine, profile
  hash, outcome, events, roots, fingerprint, chain statistics, per-actor numbers) and the replay record
  (`snapmon-pve-replay-3`; build-31 `-1` and build-34 `-2` records are refused with an explanation). It replays with `node tools/pve/sim.js --replay <file>` or *Replay from clipboard text*.
- **Verify replay:** re-runs the recorded decisions with `sim.replay` and compares the fingerprint.
- **Determinism check** (presets screen): 14 fixed recorded battles (every preset × seeds 1 and 2; AI policies) are
  re-run and compared with the results Node computed for this build (`src/combat-lab/expected.js`, generated by
  `tools/pve/lab-expected.js`; the test fails if stale). It shows MATCH n/14, a digest, per-battle fingerprints and a
  copyable result line. On the phone this is the owner's Node ↔ device comparison.

## Phone evidence

| Build | Engine | What the owner verified on the real phone | Digest |
|---|---|---|---|
| 34 (versionCode 1034) | 0.7.0-4E1 | 2026-12-09: installed; Basics & Energy 2v2 played, "generally works as intended"; Determinism check MATCH 14/14 in 183 ms (Android 17, Chrome/WebView 158.0.8127.92; the emulator took ≈ 1.75 s for the same check) | `4f3dda394271d497` = Node |
| 35 (versionCode 1035) | 0.8.0-4E1 | 2026-12-09: Determinism check MATCH 14/14 in 234 ms (same phone: Android 17, WebView 158.0.8127.92). Gameplay of the revision (End Turn, presentation, tooltips) still being evaluated | `cf0e10283a84850a` = Node |

The 183 ms (build 34; a later re-run took 228 ms) and 234 ms (build 35) figures are single measurements on one phone for those 14 battles; it says nothing about other devices, the
future full ability registry or rendering performance. The other six presets, sustained play and overall feel are
still being evaluated by the owner.

## Tests and evidence

- `node tests/combat-lab.js` — generated files in sync; synthetic presets; AI vs AI ends for all presets; illegal
  choices refused; presentation cannot change fingerprints; pacing; chain tracking incl. a ≥15-reaction Prism chain
  that ends on capacity; log coverage; export/replay; determinism in Node; isolation; CSS prefixes.
- `node tests/e2e-combat-lab.js <url> <shots>` — headless Chromium with touch (not a phone): gating, a manual turn by
  taps, playback controls, inspection, a live chain with compression and the end reason, the determinism check = Node,
  outcome actions, the browser record replayed in Node, export, Back order, teardown, save isolation, 412/360/320 px.
- Turn model: `tests/pve-turns.js` (D-046 order, D-050 mandatory End Turn, waiting changes nothing, Taunt either order);
  the browser test taps both orders, End turn disabled/enabled, waiting, Skip, effective stats, timeline groups and
  long-press windows in all four quadrants; the emulator step taps both orders, End turn and a real long press.
- Emulator step 6f (`tools/android/emulator-smoke.js`, CI): determinism in the real Android WebView = Node fingerprints,
  real taps for action/target/Confirm, the WebView battle replayed in Node, hardware Back, timings (emulator ≠ phone).

## Limitations (4E-1)

- No build editor, no custom rosters, no batch simulation UI (4E-2). Presets are fixed in `model.js`.
- Prototype presentation: no sprites or animations beyond a card flash and outlines; HP/Shield/Energy follow event
  payloads, effect chips and the timeline update at the end of each segment (one per resolved decision).
- Hold-to-read windows cover actions, effects, stats, Energy, Shield, resources and passives; specialization windows
  will use the same mechanism when specializations exist (not implemented). Pacing and the 450 ms hold are provisional.
- Auto-play computes the whole remaining battle at once (one long engine step) and then plays it back.
- Numbers are P0 assumptions; presets are not balanced and say nothing about final balance.
