# Combat Laboratory on the phone (Phase 4E-1)

Status 2026-12-08: implemented on `feature/android-combat-lab` (engine `0.7.0-4E1`); revised after the owner's build-31
phone test: Quick Action + flexible Main/Quick order (D-046). Waiting for the owner gate (D-045, D-046). **Developer-only, experimental, memory-only.** Real-phone behaviour is not verified yet (needs phone check).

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
- **Teams:** HP bar (+ shield overlay), Shield, Energy, Speed/rate, gauge, effect chips with remaining time, optional
  resources, Stun. More than 6 combatants → dense grid. Tap a card → inspection sheet: every effect with remaining
  duration, expiry time, source/owner, stacks/pool/potency/pulses/magnitude/charges; shield grants with owner and
  expiry; resources; actions with cost, cooldown and a generated explanation.
- **Next turns:** the engine forecast (10 turns; same ordering rules as the scheduler). During playback it keeps the
  forecast made before the decision and refreshes at the end.
- **Chain Capacity:** both teams' remaining/base budget (+ Second Wind reserve), chain length, ceiling; highlighted
  while a chain plays; the last chain's length and why it ended.
- **Combat log:** colour-coded classes: turn, attack, hit, critical hit, miss, damage, heal, overheal, shield, Barrier,
  status, reaction, skipped reaction, resource, defeat, chain end, battle end. Last 60 lines; *Full log* shows all.
- **Dock (D-046):** the pending combatant and Energy, then two categories side by side from the start of the turn:
  **Main Actions** and **Quick Actions**, each with its slot state — *Available*, *Used this turn*, or *Unavailable ·
  reason* (Energy, cooldown, silenced, no target; *None equipped*; extra turns show Main only). Each button shows cost,
  cooldown and why it is disabled. Tap an action → explanation + legal targets (highlighted cards or buttons) →
  Confirm / Cancel (cancel or an invalid choice consumes nothing). After an action resolves, legality is recomputed;
  the used category stays visible but disabled. **End turn** appears only after the Main Action while the Quick slot
  is open and something could still be used; otherwise the turn ends by itself. *AI move* lets the AI pick the next
  action for this combatant. There is no Skip-bonus step.

## Playback (approved P0 seed, D-045)

- Each displayed event is one beat (normal pace 520 ms, turn lines shorter).
- In one root: reactions 1–3 at normal pace, 4–10 three times faster, beyond 10 compressed into one beat per 10
  reactions ("… 10 more reactions (compressed; chain length N)").
- Speed 1× / 2× / 4× and **Skip** to the resolved state at any time. The full log is kept.
- When a root with reactions closes: "CHAIN ENDED after N reactions: <why> · spent A x / B y". Reasons: a team ran out
  of Chain Capacity (with cost and remaining), the next reaction would have had no effect, the reacting combatant was
  defeated, or no further triggers.

## Replay, export, determinism check

- **Copy diagnostics + replay:** one JSON with compact diagnostics (`synthetic: true`, preset, seed, engine, profile
  hash, outcome, events, roots, fingerprint, chain statistics, per-actor numbers) and the replay record
  (`snapmon-pve-replay-2`, with End Turn decisions; build-31 `-1` records are refused with an explanation). It replays with `node tools/pve/sim.js --replay <file>` or *Replay from clipboard text*.
- **Verify replay:** re-runs the recorded decisions with `sim.replay` and compares the fingerprint.
- **Determinism check** (presets screen): 14 fixed recorded battles (every preset × seeds 1 and 2; AI policies) are
  re-run and compared with the results Node computed for this build (`src/combat-lab/expected.js`, generated by
  `tools/pve/lab-expected.js`; the test fails if stale). It shows MATCH n/14, a digest, per-battle fingerprints and a
  copyable result line. On the phone this is the owner's Node ↔ device comparison.

## Tests and evidence

- `node tests/combat-lab.js` — generated files in sync; synthetic presets; AI vs AI ends for all presets; illegal
  choices refused; presentation cannot change fingerprints; pacing; chain tracking incl. a ≥15-reaction Prism chain
  that ends on capacity; log coverage; export/replay; determinism in Node; isolation; CSS prefixes.
- `node tests/e2e-combat-lab.js <url> <shots>` — headless Chromium with touch (not a phone): gating, a manual turn by
  taps, playback controls, inspection, a live chain with compression and the end reason, the determinism check = Node,
  outcome actions, the browser record replayed in Node, export, Back order, teardown, save isolation, 412/360/320 px.
- D-046 turn model: `tests/pve-turns.js` (engine), the browser test taps both orders, used-slot states, dynamic
  availability (spark → strike) and End Turn; the emulator step taps Quick → Main and Main → End Turn.
- Emulator step 6f (`tools/android/emulator-smoke.js`, CI): determinism in the real Android WebView = Node fingerprints,
  real taps for action/target/Confirm, the WebView battle replayed in Node, hardware Back, timings (emulator ≠ phone).

## Limitations (4E-1)

- No build editor, no custom rosters, no batch simulation UI (4E-2). Presets are fixed in `model.js`.
- Prototype presentation: no sprites or animations beyond a card flash; HP/Shield/Energy animate from event payloads,
  effect chips update at the end of each playback.
- Auto-play computes the whole remaining battle at once (one long engine step) and then plays it back.
- Numbers are P0 assumptions; presets are not balanced and say nothing about final balance.
