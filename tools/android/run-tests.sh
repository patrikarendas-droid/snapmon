#!/usr/bin/env bash
# The FAST regression suite of the current Android source (Node logic tests + headless Chromium tests of the shared
# game code, the catalogue and the catalogue-only website). Android is the only supported playable platform: these
# tests protect the Android game and the catalogue; they do NOT keep a browser game in step with the app. When an
# Android-only feature makes a browser-level test meaningless, replace it with an equivalent test at the right layer
# (unit, mocked native bridge in tests/e2e-android-web.js, emulator in tools/android/emulator-smoke.js) — never just
# delete it. tests/android-packaging.js fails if a test file is neither run here / in android-apk.yml nor listed with a
# reason. Needs playwright + onnxruntime-web in node_modules and a static server on :8765 for the browser part.
# Usage: tools/android/run-tests.sh [logic|browser|all]
set -euo pipefail
part="${1:-all}"
if [ "$part" = logic ] || [ "$part" = all ]; then
  node tests/sim.js > /dev/null
  node tests/labels.js
  node tests/sprite-regress.js check tests/fixtures/sprite-baseline-v1.json
  node tests/sprites-v3.js
  node tests/sprite-regress-v3.js check tests/fixtures/sprite-baseline-v3.json
  node tests/sprite-redesign.js
  node tests/migrate.js
  node tests/clip-fusion.js
  node tests/color.js
  node tests/lore.js
  node tests/guide.js
  node tests/rules-trace.js
  node tests/identity.js
  node tests/devtest.js            # developer Custom encounter + Give items (real save; refused in a release build)
  node tests/generator-snapshot.js
  node tests/gameplay-baseline.js
  node tests/ability-keys.js
  node tests/god-mode.js           # developer God Mode: HP protection only, in every real battle
  node tests/curated.js
  node tests/curated-pipeline.js
  node tests/curated-refresh.js
  node tests/mapping-audit.js
  node tests/catalogue-model.js
  node tools/curated.js validate
  node tests/android-packaging.js
  node tests/quiet-objects.js       # a missed object stays quiet (hidden period); fake clock + RNG
  node tests/encounter-lock.js      # an object that produced a monster is locked (hidden period); hunter name rules
  node tests/combat-log.js          # the combat log reports exactly what the battle engine did
  node tests/unique-capture.js      # one monster per object + rarity + variant in the real collection
  node tests/family-variant.js      # Spectral/Mutated/Prismatic are variants, never families (all objects × rarities × variants)
  node tests/damage-breakdown.js    # combat-log amounts (resisted/weak/crit/overkill) match independent replays
  node tests/save-compat.js         # today's save in the game code of older verified builds and back (needs git history)
  node tests/village-lab-model.js   # Village Laboratory (dev-only experiment): scene model, resident sim, fixtures, isolation + release guard
  node tests/pve-identity.js        # PvE identity data (4.0b): approved assignments vs manifest, inventory, registry; mutation tests; isolation
  node tests/pve-registry.js        # PvE Phase 4C registry (4C-A1, D-082): 166 definitions = 86/40/40, ids, taxonomy, verbatim SPEC §6 text + seeds, validator mutations, metadata only (nothing executable), generated copies, descriptions, explicit coef_pm
  node tests/pve-choice.js          # PvE staged choice schema (4C-A2, R1): constructive specs, atomic validation (no state change), execution, Taunt, previews, replay-4, policies
  node tests/pve-modifiers.js       # PvE 4C-A3: hit components (D / per-unit / exact flat / conditional / reliable), modifier hooks, R12 profile values, exact shield ratios (Q9), resource-keyed rate, history (hand-computed)
  node tests/pve-store.js           # PvE 4C-A4: eligibility matrix (R4), scaled copies, transactional transfer (R5), Feast partial consume (Q10), change detection, explicit overflow, normalized finite storage, linear Poison bookkeeping, cleanse categories
  node tests/pve-provenance.js      # PvE 4C-A5: event-time evidence on hits (type, marks, previous type, Taunt at choice Q4), HP crossings, defeat Poison snapshot, removal / Energy / gauge attribution, stale execution
  node tests/pve-routines.js        # PvE 4C-A6: routines (snapshot, schedule, replace, cancel, retarget, repair), links, Relay delta bound (Q1), no-op echo, reaction scopes (Q6 / Q11), full-cycle hook
  node tests/pve-targets.js         # PvE 4C-A7: additional targets (R13), splash from the resolved raw, called-attack selection / eligibility (R2), landed + marked gates (Q3)
  node tests/pve-baseline.js        # PvE 4C behavioural baseline: legacy projection of the 14 lab cases = the frozen 0.13.0-4E1 fingerprints (ef748e8067aab467)
  node tests/pve-spec.js            # PvE spec v1.1 = v1.0 + marked amendments only; decision log D-001…D-084 with verbatim owner text
  node tests/pve-engine.js          # PvE engine (4A foundation + D-035 tie order): time/gauge, damage, Energy, decisions, replay, outcomes; hand-computed expectations; isolation
  node tests/pve-effects.js         # PvE engine 4B: statuses, healing, shields/Barrier/Guard/interception/reflection, buffs, controls, resources (hand-computed)
  node tests/pve-chain.js           # PvE engine 4B: Chain Capacity budgets, Second Wind (D-018/D-031), discounts, ceilings, Prism loop, extra turns, replay
  node tests/pve-turns.js           # PvE engine D-046: normal turn = one Main + at most one Quick Action in either order, End Turn, slot state, roots, extra turns, AI, replay
  node tests/pve-variance.js        # PvE D-064 variance (±15 % default; distribution, placement, eligibility, exclusions, no draws at 0 / in views) + D-065 per-owner packets
  node tests/pve-cadence.js         # PvE Option C cadence (2026-12-10): half-cycle ticks, doubled counts, conversion 6 ticks, extension 2 ticks/cycle, Bleed halving phase + phase-aware budget, copy/transfer/merge, cohorts, variance draws, replays
  node tests/combat-lab.js          # Combat Laboratory 4E-1 (dev-only): presets, AI, playback pacing, chain end reasons, export/replay, determinism vs Node, isolation
  node tests/combat-lab-visual.js   # Combat Laboratory Battle View 4E-1V (dev-only): costumes, descriptor seam, overlays = engine state, bounded pure cues, grouped beats, isolation
fi
if [ "$part" = browser ] || [ "$part" = all ]; then
  mkdir -p shots
  node tests/e2e.js http://localhost:8765/index.html tests/fixtures shots
  node tests/e2e-engine.js http://localhost:8765/index.html node_modules/onnxruntime-web/dist shots
  node tests/e2e-nav.js http://localhost:8765/index.html shots
  node tests/e2e-qol.js http://localhost:8765/index.html node_modules/onnxruntime-web/dist shots
  node tests/e2e-v044.js http://localhost:8765/index.html node_modules/onnxruntime-web/dist shots
  node tests/e2e-godmode.js http://localhost:8765/index.html node_modules/onnxruntime-web/dist shots
  node tests/e2e-devtools.js http://localhost:8765/index.html shots   # Custom encounter + Give items on the real save (412/320 px)
  node tests/e2e-family-variant.js http://localhost:8765/index.html shots   # real families on every screen; variant sprite finish (412/320 px)
  node tests/e2e-battle-polish.js http://localhost:8765/index.html shots   # no battle flash (frame sampling), energy number, log amounts (412/360/320 px)
  node tests/e2e-curated.js http://localhost:8765/index.html shots
  node tests/e2e-catalogue-local.js http://localhost:8765/ shots
  node tests/e2e-catalogue-ai.js http://localhost:8765/ shots
  node tests/e2e-catalogue-sync.js http://localhost:8765/
  node tests/e2e-catalogue-sprite.js http://localhost:8765/ shots
  node tests/e2e-catalogue-storage.js http://localhost:8765/
  node tests/e2e-layout.js http://localhost:8765/index.html shots   # HUD / tab bar never cover content (website, inset 0)
  node tests/e2e-quiet.js http://localhost:8765/index.html shots    # quiet objects in the real UI; text-only recognition choices
  node tests/e2e-combat-log.js http://localhost:8765/index.html shots   # combat log sheet, hunter name, Recently disturbed
  node tests/e2e-unique-capture.js http://localhost:8765/index.html shots   # unavailable Capture button for an owned slot
  node tests/e2e-village-lab.js http://localhost:8765/index.html shots     # Village Laboratory A/B/C: touch camera, 9 interiors, Back, lifecycle, save isolation
  node tests/e2e-combat-lab.js http://localhost:8765/index.html shots     # Combat Laboratory: manual turns by touch, playback, chain, replay/export = Node, determinism, 412/360/320 px, Back, save isolation
  node tests/e2e-combat-lab-visual.js http://localhost:8765/index.html shots     # Combat Laboratory Battle View: field by touch, animations bounded, Skip/hidden cancel, overlays = engine, BV = Technical = Node, 412/360/320 px, reduced motion, teardown, save isolation
  node tests/e2e-combat-lab-ui.js http://localhost:8765/index.html shots     # Combat Laboratory Build 39 UI: target-first tap, double-tap inspect, four ability states + two-tap use, self/group modes, Back, cooldown bar, pinned turn strip + cycle marks, Help, reduced motion, no RNG draws
  node tests/e2e-v01-lifecycle.js http://localhost:8765/index.html     # V01 feedback-life check of the emulator test, proven: passes a correct life (also with a 300 ms late first frame), fails a wrong duration, a late start, a late fade, a missing removal
  # the catalogue-only Pages site (what pages.yml deploys), served under /snapmon/ like the real site
  node tools/catalogue/build-site.js shots/catalogue-site
  node tests/e2e-catalogue-preview.js shots/catalogue-site 8799 shots
  node tools/catalogue/serve.js shots/catalogue-site 8798 > /dev/null & CAT=$!
  sleep 1
  node tests/e2e-catalogue-local.js http://localhost:8798/snapmon/ shots
  node tests/e2e-catalogue-ai.js http://localhost:8798/snapmon/ shots
  node tests/e2e-catalogue-sync.js http://localhost:8798/snapmon/
  node tests/e2e-catalogue-sprite.js http://localhost:8798/snapmon/ shots
  node tests/e2e-catalogue-storage.js http://localhost:8798/snapmon/
  kill $CAT
fi
