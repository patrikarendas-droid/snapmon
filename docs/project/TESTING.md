# SNAPMON – testing and verification

Moved verbatim from the development journal (blob `abca9eb`, section 7) in Phase 4.0a. The first bullet describes the
website-era `pages.yml` suite (historical); the current fast suite is `tools/android/run-tests.sh`.

## 7. Testing and verification

- **Automated (CI on every deploy, `pages.yml`):** logic (`sim`, `rules-trace`, `gameplay-baseline`, `ability-keys`, `generator-snapshot`, `curated`, `curated-pipeline`, `curated-refresh`, `god-mode`, `guide`, `lore`, `identity`, `devtest`,
  `migrate`, `labels`, `clip-fusion`, `color`, sprite regressions) and browser tests in headless Chromium with a fake
  camera (`e2e`, `e2e-engine` with the real TinyCLIP worker and a tiny test model, `e2e-nav`, `e2e-qol`, `e2e-v044`, `e2e-godmode`, `e2e-curated`).
- **Real-model lab (`lab.yml`):** runs the real models on ~150 labelled Wikimedia photos when engine/lab files change
  (GPU vs CPU equivalence). Results in `docs/RECOGNITION.md`.
- **Android app (`android-apk.yml`, feature branch):** the full website suite (`tools/android/run-tests.sh`) +
  `tests/android-packaging.js`, `tools/android/check-web.js` (SHA-256 of every packaged engine file), `tests/e2e-android-web.js`
  (packaged game with the real engine and a fake native bridge in Chromium), APK checks (package, permissions,
  signature) and `tools/android/emulator-smoke.js` (real APK on an Android 14 emulator: saves across force-stop,
  wiped WebView storage and update install; engine + recognition; Back). Emulator ≠ phone.
- **Android-centric division (2026-11-24):** fast suite (`tools/android/run-tests.sh`: Node + headless Chromium on the
  current source, incl. `save-compat` and the staged catalogue site) → packaged game with the real engine and a
  mocked native bridge → Gradle/APK checks → emulator (real APK: storage, update, recovery drill, Back, permission,
  system bars, offline engine). Phone: camera, speed, heat, device quirks.
- **Manual:** only the developer's Android phone. Anything not tested there is marked "needs phone check" in reports.
  Headless tests cannot reproduce Android graphics glitches or real camera hardware (zoom, permissions UI).
- **PvE Combat Laboratory (2026-12-08, `feature/android-combat-lab`):** `tests/pve-identity.js`, `tests/pve-spec.js`,
  `tests/pve-engine.js`, `tests/pve-effects.js` and `tests/pve-chain.js` run in the fast suite (hand-computed
  expectations); batches, side-bias and D1–D5 measurements via `tools/pve/sim.js`, `bias-report.js`, `diagnostics.js`
  (not in CI). Details: `docs/pve/README.md` on that branch.
- **Phone Combat Laboratory (Phase 4E-1, 2026-12-08):** `tests/combat-lab.js` (fast suite: presets, pacing, chain end
  reasons, export/replay, determinism vs Node, isolation), `tests/e2e-combat-lab.js` (browser suite, 412/360/320 px, real
  touch input), emulator step 6f (determinism in the real Android WebView = Node, real taps, Back). Real phone: the lab's
  Determinism check — needs phone check. D-046 turn model: `tests/pve-turns.js` (fast suite); browser and emulator
  tests tap both Main/Quick orders and End Turn.
- **4E-1 consolidated revision (2026-12-09):** Q8–Q10 effects tests with hand-computed values and deliberate engine
  mutations; End Turn and waiting-integrity tests; D-053 tie draws incl. a 200-seed "never 3 consecutive turns" check;
  browser hold-to-read tests (four quadrants, release, cancel, scrolling, click suppression). The browser suite can be
  run locally against `file://…/index.html` (no server) except its release-configuration section, which needs http.
- **4E-1 corrections + 4E-1V Battle View (2026-12-09):** D-057 hand-computed tests in `tests/pve-effects.js` (exhausted
  finite effects, declined extension, zero intermediate packets, conditional effects); complete-tooltip tests in
  `tests/combat-lab.js`; `tests/combat-lab-visual.js` (fast suite: costumes, descriptor seam, overlays = engine snapshot,
  bounded pure cues, grouped beats); `tests/e2e-combat-lab-visual.js` (browser suite: Battle View by touch, 412/360/320
  px, reduced motion, Battle = Technical = Node fingerprints, teardown, save isolation); emulator step 6f adds a Battle
  View real-tap battle. Animation feel and heat: needs phone check.
- **Build 36 quickfix (2026-12-09):** hand-computed D-060–D-062 tests in `tests/pve-effects.js` (additive conversion
  incl. the owner's examples, Q12 last-tick expiry for Burn/Shock/Regen/Poison cohorts, final-tick extension); V01
  lifecycle in `tests/e2e-combat-lab-visual.js` by sampled opacity (not screenshots) and in emulator step 6f.
- **Build 38 refinement (2026-12-09):** `tests/pve-variance.js` (fast suite: distribution, placement, eligibility,
  exclusions, no draws at 0 / in views, termination + replay at ±15 %); the other PvE arithmetic suites run with explicit
  zero variance; V02 impact split in `tests/combat-lab-visual.js`, measured HP-change timing in the browser test and the
  emulator step; `tools/pve/bias-report.js --profile` for variance on/off comparisons.
- **Build 39 refinement (2026-12-10):** exact missing-HP healing in `tests/pve-variance.js`; concise tooltips, cycles,
  potency tiers, hand-valued inspection projection and Help in `tests/combat-lab.js`; new browser suite
  `tests/e2e-combat-lab-ui.js` (select / double-tap inspect / four states / prepare / use / no queueing / displayed-state
  inspection / cooldown bar / strip = forecast / Help / reduced motion); emulator step taps select → prepare → use.
- **Option C cadence (2026-12-10):** `tests/pve-cadence.js` hand-computes the P0 half-cycle cadence and the Bleed
  rhythm / phase (fast suite); the older arithmetic suites pin the Build 42 cadence explicitly as fixtures;
  `tools/pve/cadence-compare.js` runs one corpus against any checkout (baseline = a detached worktree) for before / after
  comparisons; the Battle View browser test samples half-cycle tick popups.
- **Build 43 milestone (2026-12-11):** `tests/save-compat.js` now also covers Build 43's commit `4a1b514` (registered in
  `tools/android/recovery-points.json`; 11 older versions); the regular emulator recovery drill still uses Build 22.
  The original Build 43 APK was checked by the milestone workflow (verify 48733221054, publish 48733314629).
