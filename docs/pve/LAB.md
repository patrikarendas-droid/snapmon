# Combat Laboratory on the phone (Phase 4E-1)

Status 2026-12-11: **4E-1 / 4E-1V accepted and closed (D-081)**; implemented on `feature/android-combat-lab` (engine `0.13.0-4E1`, profile p0@0.4.0), revised after each of the owner's
phone tests: Quick Action + flexible Main/Quick order (D-046, build 31 test), the consolidated revision D-047–D-056
(build 34 test: mandatory End Turn, turn separation, slower playback, effective stats, seeded tie priority, grouped
timeline, hold-to-read windows) and, after the build 35 test, the 4E-1 corrections (D-057 functional status principle,
D-058 complete explanations) plus the limited **Battle View** (4E-1V, D-059; see "Battle View" below), and after a
partial build-36 playtest the targeted quickfix (D-060 additive conversion, D-061 effects end after their final tick,
D-062 final-tick extension, D-063 feedback life 1 s + 1 s), and after a partial build-38 playtest the refinement
(D-064 damage / healing variance ±15 %, D-065 per-owner tick packets, D-066 carried finite packets add, D-067 multi-hit
impacts 700 ms apart), and after a partial build-39 playtest the combat UI refinement (D-068 exact missing-HP healing;
D-069–D-075: target first / prepare / execute, concise tooltips, exact inspection, Combat Help, Combat Cycles, potency
tiers, cooldown bar, pinned turn strip; see "Build 39 interaction" below) — accepted after the owner's Build 42 phone
test (D-076) — and the Option C periodic-effect experiment (D-079 / D-080: ticks every half-cycle, Bleed halving once per
cycle; see "Option C cadence" below). Accepted on 2026-12-11 after the Build 43 phone test (D-081); both views stay
available for future work. Build 43 is the combat-development recovery milestone (`android-dev-b43`; Build 22 stays
PRIMARY; `docs/RECOVERY.md`). (Until then: "Waiting for the owner gate.") **Developer-only,
experimental, memory-only.**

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
- **Complete explanations (D-058):** every window is self-contained and generated from the actual action definition,
  the active profile (overrides included) and the engine's effect defaults — one source for both views (`model.js`
  `describeAction` / `effectText` / `passiveInfo`). An action lists slot, cost, cooldown, target, each operation with its
  magnitude and duration in time units, resource changes and restrictions; an applied effect says what it does
  (e.g. Chill: −25 % gauge progression for 200 units; Freeze: gauge paused 100 units, then resumes without reset); a live
  finite Burn/Shock lists its remaining packets ("Finite: 2 packets left (5, 4 raw)").

## Views: Technical View and Battle View (D-059)

The presets screen has a **View** choice: *Battle View* (default) or *Technical View*. The ☰ menu switches the view at
rest (not while playback runs — Skip first); the session, its events and its state stay the same, nothing restarts.
Replay, export, Verify replay and the determinism check work in either view. Both views use the same engine, decisions,
dock, End Turn, timeline, Chain Capacity panel, log, inspection sheet and hold-to-read windows.

## Battle View (4E-1V, provisional draft presentation)

- **Battlefield** (`src/combat-lab/battleview.js`): a compact portrait field with placeholder scenery, team B at the
  top, team A at the bottom, then Chain Capacity, timeline and a shorter log (Full log as before), then the dock. The
  field says: "Synthetic test combatants wearing real SnapMon appearances — not PvE builds or final art".
- **Actors:** each synthetic actor wears a real catalogue appearance (object + rarity) from a small fixed pool,
  assigned deterministically per preset / seed / slot with a local hash (`visual-model.js` `assign`; never engine RNG,
  never engine input, not in the replay record). The sprite is drawn by the game's own `makeDNA` + `renderSprite` into a
  lab-local cache (the game's sprite cache and curated data are not touched); the curated name and rarity are shown
  under the test name. Boss = drawn 1.6× (presentation only), swarm minions 0.62×; dense zones (> 6) use small cells and
  hide names/numbers on short screens (HP bar and status icons stay). Each actor is a button: tap = target / inspect.
- **Actor visual descriptors (the asset seam):** the view never assumes a catalogue id, rarity, ownership or a square
  pixel sprite. A provider turns a costume into a descriptor `{source, render, src, aspect, anchor, scale, facing,
  pixelated, label, sub}`; pixelated sampling is per asset. Providers: `snapmon-catalogue` and `placeholder` (a vector
  SVG, non-square, not pixelated — shown in a test, not final art). Future illustrated / cut-out enemies plug in as a new
  provider. Effects anchor to each actor's own box, so sizes and aspect ratios may differ.
- **Status layers:** (1) an application burst on apply / stack / refresh (flame, splash, frost, spark, motes, …) and a
  pulse on each tick; (2) a persistent overlay while the effect is active — one per status KIND (never one per Poison
  stack), at most 5 per actor by priority, zones feet / body / aura / head (fumes, flames, arcs, ice, haze, glow, aura,
  wisps, target ring, hex, mirror); plus a shield bubble while Shield > 0 and small status icons (hold to read). The
  overlay state is reduced from the recorded events at the playback position and replaced by the engine snapshot at
  every segment end, Skip, view switch and replay (the engine is the authority; tested equal at every segment end).
- **Draft cue vocabulary** (`visual-model.js` `cuesFor`, pure: events → cues): turn spotlight, cast glow, melee lunge
  or projectile by damage type, MISS + dodge, crit flash, BLOCKED, floating numbers (damage, crit, absorbed, heal,
  overheal, +Energy; max 24 per beat), hit shake, bursts, shield gain / break, cleanse text, detonation blast, defeat
  fade, reaction / called-attack marker, gauge rise / sink / freeze.
- **Feedback life (V01, D-063; owner, 2026-12-09):** every short cue over a sprite (numbers incl. every shown DoT tick,
  MISS / BLOCKED / crit, heal, shield, Energy, status apply / tick / cleanse labels and bursts, reaction, defeat and turn
  bursts) enters quickly (180 ms), stays fully readable until 1,000 ms, fades to 0 by 2,000 ms and is removed. It is
  WALL-CLOCK time (provisional interpretation): the same at 0.5× and 4×, no added playback delay, and later beats,
  turns and reactions never shorten an earlier cue. Quick successive cues on one actor stack in compact slots above it
  (four rows, then a second column left / right; small hash-based jitter; kept inside the field). Movement (lunge,
  projectile, AoE band, shake) and loose particles keep their short timing; persistent status overlays follow the
  engine state (a final number can outlive the overlay it came from). Skip, restart, a view switch, Back and a hidden
  app clear everything at once.
- **Multi-hit impacts (V02, D-067):** within one attack, each new authored hit index is its own impact beat; the
  previous impact waits 700 ms at 1× (`PACE.impact`, provisional; ÷ speed; ≈ 229 ms in accelerated reaction phases;
  compressed chains stay compressed). Each impact replays the attack motion and shows only its own result (HP updates
  per hit). An area hit stays one simultaneous beat. Measured (Chromium, not a phone): Double's two HP updates 702 ms
  apart at 1×, 352 ms at 2×. Trade-off: a two-hit attack now takes ≈ 0.7 s longer at 1×.
- **Variance in the lab (D-064):** tooltips show each hit / tick / heal range as BASE raw before mitigation at the
  profile's Attack (e.g. basic 80 raw → 68–92); live effect windows say their packets are base amounts that roll; the
  log adds `[base 140 raw ×103.25 %]` to every rolled packet (derived / exact packets show none).
- **Pacing choices (provisional, for owner feedback):** the Battle View groups one attack's events (action, attack,
  hit / miss, damage, its shield events) into ONE beat, so an attack reads as one motion instead of 4–6 separate beats
  (the Technical View keeps one beat per event). The beat delays are unchanged (1,040 ms; reactions 4–10 at 340 ms;
  compression after 10). Each beat's animations run inside its own delay (window = min(85 % of the delay, 720 ms /
  speed)), so no animation adds waiting; compressed beats show no animation, only the state. Trade-off: fewer, fuller
  beats make long turns shorter (measured on a swarm battle: 924 → 401 beats) but several numbers can appear together.
- **Integrity:** cues are computed from events already resolved; no callback decides anything. Speed, Skip, waiting,
  inspection, view switches, pause / resume and Back do not change results (tested: Battle View = Technical View =
  Node fingerprints). Skip, Back, restart, leaving and a hidden page cancel every transient element, timer and
  animation at once.
- **Limits:** transient elements come from a pool capped at 64; at saturation motion and particles are dropped first,
  then the oldest burst, then (only with 64 readable cues already on screen) the oldest number — counted as `evicted` in
  the view's stats; the log keeps every event. Only transform / opacity animations (WAAPI), no blur or full-screen
  filters, no network assets, no sound. Measured: a 15-target sweep in the swarm peaks at 22 transient elements, none
  evicted (Chromium, not a phone). **Reduced motion** (system setting): no idle bob, no lunge, shake or particles; the
  feedback is a static hold + fade with the same 1 s + 1 s life.

## Build 39 interaction (D-069–D-075; both views)

- **Target first (V03):** a single tap on a living monster selects it at once (cyan outline + ⌖; UI-only, no RNG, also
  during playback); a second tap on the same monster within 300 ms (provisional) opens its inspection — taps never
  execute. Slow taps, taps on different monsters, a drag / scroll / cancelled pointer only select. Keyboard: I on a
  focused monster inspects. The selection survives turns, playback and view switches and clears only when the
  displayed playback shows that monster's defeat (or on restart / exit). Tapping a defeated monster explains instead.
- **Four ability states (V04):** neutral (no compatible selection; a tap says "Select a target first"), eligible
  (yellow), prepared (green, "Tap again to use", pulsing glow + shimmer; static under reduced motion), unavailable
  (subdued; a tap explains why). A selection the ability cannot use gives a short reason (e.g. "Self only: select
  Striker itself."). Self actions need the acting monster selected; all-enemy and no-target actions are eligible
  without a selection and use the engine's exact target vector.
- **Two taps to execute (V05):** the first tap prepares, the second uses it once after revalidating the exact
  decision (decision identity, action, target vector); another monster, another ability, Back (first), End Turn, AI
  move, auto-play, a view switch or a new decision cancels it. Nothing can be tapped or queued during playback.
  Hold-to-read works in every state and changes nothing.
- **Concise tooltip (V06–V07):** title, "Main / Quick Action · target category", Energy cost, one specific sentence
  from the data (types, % of Attack / Defense, hits, penetration, conditions, stacks, potency tier, cycles, ratios) and
  one footer per named effect. No cooldown and no generic hit / crit / Defense / variance boilerplate. Unknown future
  ops are flagged, never invented. The former detailed text is kept for inspection and Help.
- **Exact inspection (V08):** HP / Shield / Energy as displayed; effects from the engine's read-only projection
  (D-070) of the last completed playback step — upcoming base packets per tick and owner, ranges ×85–115 % before
  mitigation, remaining cycles and ticks with the exact end time, Poison cohorts, Bleed pool and shares, remaining
  base budget, potency tier; actions with cooldown in cycles. During playback it says so and never reveals later
  results (measured: HP 545 shown while the engine already holds 500).
- **Combat Help (V09):** menu → Combat Help: searchable rule sections (cycles, actions and targeting, damage /
  variance, effects and stacking, conversion / copy / transfer / extension, Chain Capacity) and a detailed reference
  for every lab action (47 sections). Three layers: tooltip = what it does, inspection = what is happening now,
  Help = how exactly it works.
- **Combat Cycles (D-073):** 1 cycle = 100 simulated units (an unmodified Speed 100 combatant's turn interval);
  presentation only. Technical View, log and detailed reference keep exact units.
- **Potency tiers (D-072, provisional, presentation only):** from the authored base coefficient (per mille of
  Attack); Medium / High / Extreme start at — Burn per tick 150 / 350 / 600; Poison per stack per tick 60 / 150 / 250;
  Shock per tick (pulses × pulse) 150 / 350 / 600; Bleed initial pool 200 / 500 / 900; Regeneration per tick
  150 / 350 / 600 (below = Low). Current fixtures are all Medium (Burn 250, Poison 100, Shock 3 × 80 = 240, Bleed 350,
  Regen 250). `POTENCY_BANDS` in `src/combat-lab/model.js`.
- **Cooldown bar (V10):** a faint bar at the bottom of an ability on cooldown = remaining / original cooldown, from
  `cooldownUntil` and the DISPLAYED time; it never moves with wall-clock time.
- **Pinned turn strip (V11):** Battle View only; replaces the turn banner. Between the field and the actions: current
  actor first (gold), then the existing conditional forecast (no new mechanic, no RNG); ally / enemy borders, sprite
  icons, same-moment groups bracketed, ↻ for a repeated actor, faint cycle marks C1, C2 … — a turn exactly on a
  boundary closes its cycle (t=100 is C1; provisional convention), and cycles without a turn show as a range "C3–6".
  The Technical View keeps its exact timeline and turn bar.

## Option C cadence (D-079, D-080; provisional P0 experiment)

- Periodic effects activate every half-cycle (50 units); ordinary durations stay 3 / 4 cycles, so Burn, Poison, Shock
  and Regeneration deal twice their former base totals; conversion spreads over 6 ticks; +1 cycle of extension adds 2
  ticks. Bleed deals its whole wound every half-cycle and halves once per cycle (after every second hit).
- Player text: concise tooltips say "every half-cycle" and keep "for 3 cycles"; Bleed says it halves once per cycle;
  Help explains 6 ticks per 3 cycles, conversion over 6 ticks, extension counts and that adding to a Bleed never restarts
  its rhythm. Potency tiers stay per tick / per stack (not recalibrated). Technical View and log keep exact units.
- Inspection: remaining ticks / pulses, next activation, remaining base budget; Bleed shows the phase-aware upcoming
  sequence (e.g. 20, 20, 10, 10, …) and how many times the current pool is still dealt before it halves.
- Comparison with Build 42 (2,100 battles per engine + 16 scripted exercises): `docs/pve/reports/CADENCE_OPTION_C_2026-12-10.md`.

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
  (`snapmon-pve-replay-3`; build-31 `-1` and build-34 `-2` records are refused with an explanation; build-35 (0.8.0-4E1) and build-36 (0.9.0-4E1) records are refused because the engine version differs — D-057 and D-060–D-062 changed effect results). It replays with `node tools/pve/sim.js --replay <file>` or *Replay from clipboard text*.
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
| 36 (versionCode 1036) | 0.9.0-4E1 | 2026-12-09: partial playtest only — the owner started playing the Battle View ("looks good so far"); damage numbers disappeared too quickly (→ V01, D-063). No Build 36 determinism result yet (CI emulator: `b822008ae4e5b1fa` = Node). | not checked on the phone |
| 38 (versionCode 1038) | 0.10.0-4E1 | 2026-12-09: partial playtest only — "feels good so far"; Double's hits felt simultaneous (→ V02); variance requested. No Build 38 determinism result (CI emulator: `20b5241acd44e5e6` = Node). | not checked on the phone |
| 39 (versionCode 1039) | 0.11.0-4E1 | 2026-12-10: partial playtest only — "all works", the damage popups feel good; UI refinements requested (→ V03–V11). No Build 39 determinism result (CI emulator: `b9a1ce6e4b5b9247` = Node). | not checked on the phone |
| 42 (versionCode 1042) | 0.12.0-4E1 | 2026-12-10: the owner reports the full checklist passed ("phone test passes with all itmes checked!": determinism, targeting / inspection, charging, tooltips, cooldown, turn order, Help, reaction chains, hunting / progress). No phone digest or timing transcribed (expected `f6be4af36bc18d08`). | owner-reported pass |
| 43 (versionCode 1043) | 0.13.0-4E1 | 2026-12-11: owner-reported — "dots feel much better now", "All seems to work"; Determinism check MATCH 14/14, profile hash 636a2181d1c7e4d3, 209 ms (Android 17, WebView 158.0.8127.92). The 209 ms is the check's time, not per-action latency. Accepted (D-081); combat-development recovery milestone `android-dev-b43`. | `ef748e8067aab467` = Node |
| (superseded expectation) Build 39 refinement | 0.12.0-4E1 | NOT yet phone-verified. Expected determinism digest `f6be4af36bc18d08` (Node). Only the engine version inside every fingerprint changed (no fixture uses `heal_missing`; with the old version string the digest is still `b9a1ce6e4b5b9247`). | `f6be4af36bc18d08` expected |
| (superseded expectation) Build 38 refinement | 0.11.0-4E1 | NOT yet phone-verified. Expected determinism digest `b9a1ce6e4b5b9247` (Node). All 14 winners unchanged; event counts and lengths change in 8 of 14 battles because damage now varies (±15 %). At variance 0 the new engine reproduces build 38 exactly in all 14 (outcome, end time, per-actor HP and damage dealt). | `b9a1ce6e4b5b9247` expected |
| (superseded expectation) Build 36 quickfix | 0.10.0-4E1 | NOT yet phone-verified. Expected determinism digest `20b5241acd44e5e6` (Node). All 14 outcomes are unchanged; 11 of 14 fingerprints change because of D-061 (expiry inside the final tick root — five battles have 2–16 fewer events because separate expiry roots are gone), plus the engine version that is part of every fingerprint. | `20b5241acd44e5e6` expected |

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
- `node tests/combat-lab-visual.js` — Battle View model in Node: deterministic costumes from real catalogue ids, no
  effect on fingerprints or replay records; the placeholder descriptor seam; overlay state reduced from events = engine
  snapshot at every segment end (7 presets × 7 seed/AI-policy runs, 22 status kinds); cues bounded, pure, only real
  actors; grouped beats keep every event once and in order; isolation.
- `node tests/e2e-combat-lab-visual.js <url> <shots>` — headless Chromium with touch (not a phone): Battle View default;
  rendered sprites; a turn by tapping the enemy on the field; animations bounded and gone at rest; Skip and a hidden page
  cancel them; overlays = engine state at rest; Technical ↔ Battle switch keeps the session; Battle View = Technical
  View = Node fingerprints (prism, boss); hold-to-read on a status icon; boss and 15-foe swarm at 412/360/320 px;
  reduced motion; a placeholder actor; Back, teardown, save isolation. V01 (sampled every 40 ms): numbers fully visible
  at 0.7–0.95 s, mid-fade at 1.4–1.6 s, gone by 2.15 s; two quick hits stack in separate slots near the target; cues
  across beats / turns overlap (no cancellation); 4× and 0.5× keep the wall-clock life; reduced motion keeps it as a
  static hold + fade; numbers never intercept touches; a 15-target sweep shows all 15 numbers inside the field;
  restart / Skip clear them.
- **V01 emulator check (corrected 2026-12-11, test method only — no game timing changed):** `tools/android/v01-lifecycle.js`
  is the check the emulator step runs in the Android WebView; `node tests/e2e-v01-lifecycle.js <url>` proves it in the
  real Battle View with injected faults. It follows every cue by its stable feedback id (`fid`) and measures two clocks:
  the WALL clock from the frame the cue's lifecycle started on (`anim.startTime`, the same time base as
  `performance.now()`) with the original thresholds unchanged (≥ 0.95 at 0.70–0.95 s, mid-fade 0.2–0.8 at 1.4–1.6 s,
  nothing visible > 0.02 and nothing left in the DOM after 2.15 s, removal observed), and the ANIMATION clock and timing
  (duration exactly 2,000 ms, delay 0, rate 1, the same windows on `currentTime`). Anchor: the lifecycle must start no
  later than the first frame scheduled after the first frame that ran once the cue existed. Recorded per cue: rendering
  latency (creation → lifecycle start), last-seen time, and the old creation-anchored measure (diagnostic). Why: the old
  emulator check started the clock when the cue was created; on the software-GPU emulator the first frame after the tap
  is sometimes 100–300 ms late, which it reported as "visible after 2.15 s" (run 48 attempt 1, run 48821252945) although
  the lifecycle itself was 2,000 ms. Proof (headless Chromium): a correct life passes, also with a 300 ms main-thread
  stall (old measure: visible to ≈ 2.3 s from creation) and under 20× CPU throttling (82–408 ms latency); a 2.4 s
  duration, a lifecycle started 300 ms late, a fade starting at 1.3 s and a cue never removed all FAIL. `feedback()` in
  the view now also returns `born` and `anim` (diagnostics only). Interpretation for the owner: D-063's wall-clock life
  is measured from the cue's first rendered frame; time before that frame is rendering latency, bounded separately by the
  frame anchor. Not a phone check.
- V02 (Build 38 refinement): `tests/combat-lab-visual.js` checks the impact split (Double = two beats, 700 ms; Sweep on 15 = one
  beat; events unchanged); `tests/e2e-combat-lab-visual.js` measures B1's HP text changes (702 ms at 1×, 352 ms at 2×,
  each impact only its own hit); the emulator step observes the same in the Android WebView.
- `node tests/pve-cadence.js` — Option C (49 hand-computed checks): profile values and unchanged durations / timings; Burn,
  Poison, Shock, Regeneration totals; the Bleed rhythm, phase-aware budget, conversion, reapplication / copy / transfer /
  merge between halves, owners, cap, tiny pool, cleanse, defeat; conversion over 6 ticks (also into Shock and into an
  existing Burn); extension 2 / 1 / 0 ticks with final-tick components; copy / transfer cadence; independent Poison
  cohorts; detonation; same-time order; variance draws; termination + replay. `tests/e2e-combat-lab-visual.js` adds a
  Battle View check: Poison ticks on B1 at separate beats (522 ms apart at 2×) that overlap with their 1 s + 1 s life.
- `node tests/e2e-combat-lab-ui.js <url> <shots>` — Build 39 interaction (headless Chromium with touch, not a phone; 47
  checks): single tap selects at once (tap round trip ≈ 115 ms), double tap within 300 ms inspects, slow / different /
  dragged taps only select, no RNG from selection, the four states and reasons, prepare / replace / cancel, long press
  without side effects, exactly one execution with the exact vector, no queueing, inspection during playback shows the
  displayed state, self and group actions, Back order, view switch, keyboard I, cooldown bar 50 % from displayed time,
  selection cleared exactly at the displayed defeat, strip = forecast with independent cycle marks, synthetic cycle
  ranges, Help search, reduced motion, 320 px. The Technical and visual browser tests use the same two-tap flow
  (dated notes where an assertion was restated, never removed).
- Emulator step 6f (`tools/android/emulator-smoke.js`, CI): determinism in the real Android WebView = Node fingerprints,
  real adb taps for select → prepare → use (Technical View; Build 39), a long press that prepares nothing, a double tap
  that inspects (sent as CDP touch events, because adb taps are slower than the 300 ms window), the pinned strip, a Battle View battle with a REAL tap on an enemy on the field
  (sprites rendered, animations bounded, replayed in Node), the WebView battle replayed in Node, hardware Back, timings
  (emulator ≠ phone).

## Limitations (4E-1)

- No build editor, no custom rosters, no batch simulation UI (4E-2). Presets are fixed in `model.js`.
- Technical View: no sprites or animations beyond a card flash and outlines; HP/Shield/Energy follow event payloads,
  effect chips and the timeline update at the end of each segment (one per resolved decision).
- Battle View (4E-1V) is a draft: placeholder scenery, generic VFX shapes, no per-ability cinematics, no sound, no final
  art; actors are synthetic test actors in borrowed catalogue appearances. The view cannot be switched while playback
  runs (Skip first). Animation feel, readability and heat on the phone are not verified yet.
- Hold-to-read windows cover actions, effects, stats, Energy, Shield, resources and passives; specialization windows
  will use the same mechanism when specializations exist (not implemented). Pacing and the 450 ms hold are provisional.
- Auto-play computes the whole remaining battle at once (one long engine step) and then plays it back.
- Numbers are P0 assumptions; presets are not balanced and say nothing about final balance.

## 4C contextual choice panel — approved contract (R1, D-082; engine schema in 4C-A2, panel NOT built yet)

The engine side exists since 4C-A2 (`docs/pve/ENGINE.md` §17.2); the panel itself is 4C-C and needs the next owner
authorization. Until then the lab shows a staged-choice ability as "not supported by this screen yet" (it never guesses).

- **Ordinary abilities keep the accepted Build 42 two-tap flow:** target first, tap the ability to prepare (green
  pulse), tap it again to execute; the selected target persists; long hold = tooltip, double tap = inspection.
- **Complex abilities** (a choice spec: modes, several target roles, effect-instance or resource choices, effect picks)
  swap the ability panel for an INLINE contextual choice panel; the battlefield stays visible.
- **On-screen BACK ARROW (owner, 2026-12-11, verbatim: "Back button I meant not the android back button, but a separate
  back arrow button on the ability choice interface itself.")**: a dedicated small back arrow INSIDE the panel exits the
  panel, cancels all preparation and returns to the ordinary abilities. It is NOT a stepwise undo and NOT Android Back.
  Android system Back keeps its separately accepted safe navigation; it never casts or spends and is not the arrow.
- Inside the panel: choose a target, then assign an eligible option (green pulsing prepared style; no second tap
  executes). Each locked pair has a distinct matching colour on the button and the target indicator PLUS a number /
  icon / label (never colour alone); a target can carry several indicators when legal (e.g. Wild Card heal and shield).
  The current target and the eligibility are shown distinctly from committed assignments. Tapping an assignment
  unassigns / reassigns it safely; **Reset Selections** clears the preparation; **Confirm Choices** is enabled only when
  every required role / effect / mode is valid (optional zero-target choices included, e.g. Rally Cry with 0 Taunts) and
  revalidates atomically in the engine. Targetless choices (a mode only) use the same panel.
- Cancel, back arrow, reset, invalid choices, preview and inspection never change slot, Energy, cooldown, simulated
  time, RNG or chain budget (tested: `tests/pve-choice.js`).
- **Engine interface for the panel:** the decision request's option carries `choice` (the spec INSTANCE: eligible
  monsters per role, effect instances per holder, resources) and no target vectors; the panel submits
  `{ action, choice: { mode?, roles: { roleId: [ids] }, status?: [{ req, holder, iid }], resource?: { name, n }, effects? } }`;
  `battle.checkChoice(spec, choice)` is the same rule the engine applies, so the panel can enable Confirm exactly.
