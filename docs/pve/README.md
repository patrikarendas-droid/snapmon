# PvE Combat Laboratory — subsystem documents

Branch `feature/android-combat-lab` (registered in `project-context:docs/BRANCHES.md`). Status 2026-12-10: Phase 4B
accepted (D-038–D-044); Phase **4E-1** phone Combat Laboratory implemented and revised after the owner's phone tests
(D-046 Quick Action / flexible order; D-047–D-056 consolidated revision: Q8–Q11 settled, mandatory End Turn, seeded tie
priority, lab presentation); after the build-35 test the 4E-1 corrections (D-057 functional status principle, D-058
complete explanations) and the limited developer-only Battle View 4E-1V (D-059); after a partial build-36 playtest the
targeted quickfix D-060–D-063 (additive conversion, end after the final tick, final-tick extension, feedback life);
after a partial build-38 playtest the refinement D-064–D-067 (variance ±15 %, per-owner tick packets, carried finite
packets add, multi-hit impacts); after a partial build-39 playtest the combat UI refinement D-068–D-075 (D-065 / D-066
confirmed, exact missing-HP healing, target first / prepare / execute, concise tooltips, exact inspection, Combat Help,
Combat Cycles, potency tiers, cooldown bar, pinned turn strip, permanent UI principles), accepted after the owner's
Build 42 phone test (D-076); then the Option C periodic-effect experiment D-079 / D-080 (ticks every half-cycle, Bleed
halving once per cycle) and the approved future direction for enemy AI and Locked-In intentions (D-077 / D-078, not
implemented; `docs/pve/FUTURE_AI_AND_INTENTIONS.md`). Engine **0.13.0-4E1**, profile
p0@0.4.0. **4E-1 / 4E-1V accepted and closed on 2026-12-11 (D-081)** after the Build 43 phone test (determinism MATCH
14/14, `ef748e8067aab467`); Build 43 (`4a1b514`, `android-dev-b43`) is the combat-development recovery milestone, Build 22
stays PRIMARY. **Phase 4C authorized 2026-12-11 (D-082…D-084): 4C-A1…A7 (shared infrastructure) and bounded cap
experiments, then STOP at the owner cap checkpoint**; 4C-B (the 166 real definitions), 4C-C (contextual choice UI) and
4C-D need the next authorization. Engine **0.19.0-4C** (4C-A7), profile **p0@0.5.0** (R12 traits block, 4C-A3); progress in `docs/pve/ENGINE.md` §17. Registry metadata and crosswalk: `content/pve/registry/`, `docs/pve/4C_CROSSWALK.md`. The engine (`src/pve/`) and the phone lab (`src/combat-lab/`) are developer-only, lazily loaded only by the
dev-tools Settings entry, and excluded from release packages.

| Document | Role |
|---|---|
| `docs/pve/SPEC.md` | **Normative spec v1.1** = v1.0 verbatim plus marked amendments (`<!-- v1.1 amendment … -->`, `[v1.1 · D-…]`) |
| `docs/pve/DECISIONS.md` | Dated decision log D-001…D-084; owner text verbatim; new decisions are appended, never rewritten |
| `docs/pve/reports/` | Measurement reports: Phase 4C-A checkpoint record (`CHECKPOINT_4C_A_2026-12-11.md`: commits, CI, digests, V01 correction, open decisions) and cap checkpoint (`CAPS_4C_A_2026-12-11.md`, raw `caps/`, `tools/pve/cap-sweep.js`); Option C cadence comparison (`CADENCE_OPTION_C_2026-12-10.md`, raw data in `reports/cadence/`); D-035 tie-order side bias before/after; 4B diagnostics D1–D5; D-053 seeded tie priority (bias, streaks) |
| `content/pve/registry/registry-4c.json` | Phase 4C registry METADATA (4C-A1): the 166 definitions with ids, verbatim text and seeds, access, choice classes, approved 4C changes, crosswalk data; nothing executable (`implemented: false`) |
| `docs/pve/4C_CROSSWALK.md` | Generated per-definition crosswalk (planning coverage, not completion); `node tools/pve/build-registry.js` |
| `docs/pve/ENGINE.md` | Engine reference: time/tie order, roots, exact damage/heal formula + rounding + allocation, effects, protection, Chain Capacity, events, interpretations, questions |
| `src/pve/` | Engine: core, profile, damage, effects, ops, chain, passives (`lab.p.*` fixtures), actions (basic + `lab.*`), battle, sim, scenarios; `profile-p0.js` (generated copy of the P0 profile for the WebView) |
| `docs/pve/LAB.md` | Phone Combat Laboratory (4E-1 + 4E-1V): entry, isolation, presets, Technical and Battle View, screen, playback rules, replay/export, determinism check, tests, limitations |
| `src/combat-lab/` | Phone lab: `model.js` (presets, AI, log text, pacing, chain tracking, export, determinism), `expected.js` (generated Node results), `host.js` (UI), `visual-model.js` (Battle View: costumes, actor descriptors, status visuals, overlay state, cues — pure), `battleview.js` (Battle View rendering) |
| `content/pve/profiles/p0.json` | Versioned P0 numeric profile (`p0@0.5.0` since 4C-A3 = 0.4.0 + the R12 `traits` block; 0.4.0 archived in `archive/`); every provisional number the engine uses |
| `docs/pve/FUTURE_AI_AND_INTENTIONS.md` | Living design note: approved future enemy AI architecture (identity / build / personality / intelligence) and Locked-In intentions (D-077, D-078) — direction and open questions, nothing implemented |
| `docs/pve/OBJECT_ID_INVESTIGATION.md` | Read-only findings on null/non-canonical `m.obj` + recommendations (nothing implemented) |
| `docs/pve/sources/` | Verbatim sources (spec v1.0, plan v0.1, owner response v1.2, 4.0b / 4A / 4B acceptances and briefs, 4E-1 revisions, 4E-1 corrections / 4E-1V brief, 4E-1 closure, the Phase 4C authorization and the archived independent 4C review) + `SOURCES.json` (SHA-256) |
| `content/pve/identity/SnapMon_PvE_Identity_Assignments_v1.0.json` | Approved primary family/group of all 2,308 objects (verbatim handoff, never edited) |
| `content/pve/identity/manifest.json` | Approved expectations: SHA-256, taxonomy, spec §2 distribution, inventory projection |

Checks (fast suite, `tools/android/run-tests.sh`):
- `node tools/pve/validate-identity.js` — file hash, taxonomy 6/34, membership, distribution, coverage and names against
  the current `content/inventory/inventory.csv`, inventory projection (FNV-1a 3724067248), game registry `OBJECTS`.
  Differences are reported for owner review; nothing is ever remapped.
- `node tests/pve-identity.js` — the validator on real data plus 13 mutation tests; isolation (no shipped game file reads
  the data; the APK packaging does not copy `content/`).
- `node tests/pve-spec.js` — sources unchanged; SPEC.md minus amendments = v1.0 byte for byte; D-001…D-081; owner text verbatim.
- `node tools/pve/object-id-probe.js` — reproduces the evidence of the object-id investigation (read-only).
- `node tests/pve-engine.js` — 4A engine: hand-computed timing, damage, Energy, ordering, decisions, outcomes, replay,
  asymmetric rosters, guards, isolation and packaging (tie order, forecast parity and more; see the file header).
- `node tests/pve-effects.js` — 4B statuses, healing, protection, buffs, controls, resources, the 4B corrections, finite conversion merge (D-047), Poison cohorts (D-048), newest-first (D-049), effective stats (D-052) and the functional status principle (D-057) — all hand-computed.
- `node tests/pve-turns.js` — normal turn: Main + optional Quick in either order (D-046), mandatory End Turn and waiting integrity (D-050), Taunt either order (D-051), slot state, roots, extra turns, AI, replay.
- `node tests/pve-cadence.js` — Option C cadence (D-079 / D-080), hand-computed on the real P0; `node tools/pve/cadence-compare.js` — the Build 42 vs Option C comparison (`docs/pve/reports/CADENCE_OPTION_C_2026-12-10.md`).
- `node tests/pve-variance.js` — D-064 variance (±15 % default): uniform symmetric 8500–11500, placement before the single rounding, one roll per eligible hit / target / tick / pulse / owner packet / heal, derived and budget amounts exact, no draws at 0 or in views; D-065 per-owner packets; termination + replay at ±15 % (the other PvE suites run with explicit zero variance as arithmetic fixtures).
- `node tests/pve-chain.js` — 4B Chain Capacity: budgets, Second Wind, discounts, ceilings 16/32/64, Prism loop, extra turns (45 checks).
- `node tests/combat-lab.js`, `node tests/e2e-combat-lab.js <url> <shots>` — phone lab model and Technical View browser tests;
  `node tests/combat-lab-visual.js`, `node tests/e2e-combat-lab-visual.js <url> <shots>` — Battle View (`docs/pve/LAB.md`);
  `node tests/e2e-combat-lab-ui.js <url> <shots>` — Build 39 interaction (select, inspect, prepare, use, strip, Help).
- `node tools/pve/build-profile-js.js [--check]`, `node tools/pve/lab-expected.js [--check]` — generated lab files.
- `node tools/pve/sim.js --list` — headless runner: single battles with event logs, seed batches with CSV, replays.
- `node tools/pve/bias-report.js`, `node --expose-gc tools/pve/diagnostics.js` — side-bias and D1–D5 measurements.

Rules for changes: a new interpretation or decision = a new dated D-entry + a marked amendment in `SPEC.md`, both
owner-approved. A new classification revision = a new JSON file + manifest entry, owner-approved; the v1.0 file stays.
Numbers are P0 test assumptions. Roadmap (D-028, D-059): 4E-1 corrections → **4E-1V** limited visual prototype (this
stage; owner approval pending) → **4C** family/group registry → 4D legal builds → 4E-2 full lab / build editor → 4F stress
and integration readiness → later balancing and live integration; each only with owner approval. Both lab views stay.

**Settled:** Q1–Q12 (D-038–D-043, D-047–D-049, D-051, D-061); finite-effect extension → D-062 (option C); conversion
overlap → D-060 (additive). No open engine question. **For explicit owner confirmation (implemented as recommended):**
one packet per owner in a shared tick (D-065), additive carried finite packets (D-066), variance eligibility details
(D-064). Variance report: `docs/pve/reports/VARIANCE_BIAS_2026-12-09.md`.

**Deferred (milestone · prerequisite):**
- Alchemical Poison/Bleed conversion normalization · 4D · owner review of the exact policy first (D-040).
- Stronger Taunt variants that forbid Quick Actions · future design · owner design (D-051).
- Authored abilities that add damage to a finite converted status beyond the final-tick extension rule · with that ability · its authored rule (D-062).
- Explicit primaryEffect review before Resonant Relic · 4D · owner review (D-021).
- Legacy object IDs (null / inferred `m.obj`) · Phase 6 · owner integration rule (D-029, D-033).
- Called-attack eligibility of real abilities · 4C · the registry (D-044 item 15).
- Photosynthesis aggregation and other authored exceptions (e.g. Regenerative's additive healing) · 4C/4D · the registry.
- Full registry balance diagnostics and combination testing; cross-root stress/performance · after 4C (4F).
- Real-device performance and sustained play · owner phone tests (builds 34 and 35 determinism verified; builds 36 and 38 partially played, no determinism result; build 39 partially played; build 42 checklist passed (owner-reported, D-076); 0.13.0 (Option C) needs its own check; Battle View feel, readability and heat not yet phone-tested).
- **Enemy AI personalities / intelligence and Locked-In intentions (D-077 / D-078, approved direction 2026-12-10; not implemented)** · dedicated design + testing after 4C / 4D, around the advanced lab and balance, before campaign creation (milestones need owner approval) · `docs/pve/FUTURE_AI_AND_INTENTIONS.md`.
- **Periodic-effect balance after Option C** (D-079 / D-080 are a provisional P0 experiment; pool / potency tuning later) · 4C–4F · owner playtests.
- **Future design topics (product direction recorded 2026-12-09, NOT decisions; D-059):** future PvE opponents (most may be distinct non-SnapMon creatures) · their art direction (painted / paper-cutout look considered, not selected) · PvE structure (encounters, exploration, enemy types/factions, bosses, progression, rewards) · PvP as a separate possible context. The Battle View's catalogue costumes and placeholder scenery are test assets only.
- Battle View polish (final scenery, per-ability effects, sound, final enemy assets) · after the owner's 4E-1V review · owner direction.
