# PvE Combat Laboratory — subsystem documents

Branch `feature/android-combat-lab` (registered in `project-context:docs/BRANCHES.md`). Status 2026-12-09: Phase 4B
accepted (D-038–D-044); Phase **4E-1** phone Combat Laboratory implemented and revised after the owner's phone tests
(D-046 Quick Action / flexible order; D-047–D-056 consolidated revision: Q8–Q11 settled, mandatory End Turn, seeded tie
priority, lab presentation). Engine **0.8.0-4E1**, profile p0@0.2.0. Waiting for the owner's 4E-1 approval; 4C not
started. The engine (`src/pve/`) and the phone lab (`src/combat-lab/`) are developer-only, lazily loaded only by the
dev-tools Settings entry, and excluded from release packages.

| Document | Role |
|---|---|
| `docs/pve/SPEC.md` | **Normative spec v1.1** = v1.0 verbatim plus marked amendments (`<!-- v1.1 amendment … -->`, `[v1.1 · D-…]`) |
| `docs/pve/DECISIONS.md` | Dated decision log D-001…D-056; owner text verbatim; new decisions are appended, never rewritten |
| `docs/pve/reports/` | Measurement reports: D-035 tie-order side bias before/after; 4B diagnostics D1–D5; D-053 seeded tie priority (bias, streaks) |
| `docs/pve/ENGINE.md` | Engine reference: time/tie order, roots, exact damage/heal formula + rounding + allocation, effects, protection, Chain Capacity, events, interpretations, questions |
| `src/pve/` | Engine: core, profile, damage, effects, ops, chain, passives (`lab.p.*` fixtures), actions (basic + `lab.*`), battle, sim, scenarios; `profile-p0.js` (generated copy of the P0 profile for the WebView) |
| `docs/pve/LAB.md` | Phone Combat Laboratory (4E-1): entry, isolation, presets, screen, playback rules, replay/export, determinism check, tests, limitations |
| `src/combat-lab/` | Phone lab: `model.js` (presets, AI, log text, pacing, chain tracking, export, determinism), `expected.js` (generated Node results), `host.js` (UI) |
| `content/pve/profiles/p0.json` | Versioned P0 numeric profile (`p0@0.2.0`); every provisional number the engine uses |
| `docs/pve/OBJECT_ID_INVESTIGATION.md` | Read-only findings on null/non-canonical `m.obj` + recommendations (nothing implemented) |
| `docs/pve/sources/` | Verbatim sources (spec v1.0, plan v0.1, owner response v1.2, 4.0b / 4A / 4B acceptances and briefs) + `SOURCES.json` (SHA-256) |
| `content/pve/identity/SnapMon_PvE_Identity_Assignments_v1.0.json` | Approved primary family/group of all 2,308 objects (verbatim handoff, never edited) |
| `content/pve/identity/manifest.json` | Approved expectations: SHA-256, taxonomy, spec §2 distribution, inventory projection |

Checks (fast suite, `tools/android/run-tests.sh`):
- `node tools/pve/validate-identity.js` — file hash, taxonomy 6/34, membership, distribution, coverage and names against
  the current `content/inventory/inventory.csv`, inventory projection (FNV-1a 3724067248), game registry `OBJECTS`.
  Differences are reported for owner review; nothing is ever remapped.
- `node tests/pve-identity.js` — the validator on real data plus 13 mutation tests; isolation (no shipped game file reads
  the data; the APK packaging does not copy `content/`).
- `node tests/pve-spec.js` — sources unchanged; SPEC.md minus amendments = v1.0 byte for byte; D-001…D-056; owner text verbatim.
- `node tools/pve/object-id-probe.js` — reproduces the evidence of the object-id investigation (read-only).
- `node tests/pve-engine.js` — 4A engine: hand-computed timing, damage, Energy, ordering, decisions, outcomes, replay,
  asymmetric rosters, guards, isolation and packaging (tie order, forecast parity and more; see the file header).
- `node tests/pve-effects.js` — 4B statuses, healing, protection, buffs, controls, resources, the 4B corrections, finite conversion merge (D-047), Poison cohorts (D-048), newest-first (D-049) and effective stats (D-052) — all hand-computed.
- `node tests/pve-turns.js` — normal turn: Main + optional Quick in either order (D-046), mandatory End Turn and waiting integrity (D-050), Taunt either order (D-051), slot state, roots, extra turns, AI, replay.
- `node tests/pve-chain.js` — 4B Chain Capacity: budgets, Second Wind, discounts, ceilings 16/32/64, Prism loop, extra turns (45 checks).
- `node tests/combat-lab.js`, `node tests/e2e-combat-lab.js <url> <shots>` — phone lab model and browser tests (`docs/pve/LAB.md`).
- `node tools/pve/build-profile-js.js [--check]`, `node tools/pve/lab-expected.js [--check]` — generated lab files.
- `node tools/pve/sim.js --list` — headless runner: single battles with event logs, seed batches with CSV, replays.
- `node tools/pve/bias-report.js`, `node --expose-gc tools/pve/diagnostics.js` — side-bias and D1–D5 measurements.

Rules for changes: a new interpretation or decision = a new dated D-entry + a marked amendment in `SPEC.md`, both
owner-approved. A new classification revision = a new JSON file + manifest entry, owner-approved; the v1.0 file stays.
Numbers are P0 test assumptions. After the 4E-1 gate: **4C** family/group registry (only with owner approval).

**Settled:** Q1–Q11 (D-038–D-043, D-047–D-049, D-051); no open engine question (`docs/pve/ENGINE.md` §16).

**Deferred (milestone · prerequisite):**
- Alchemical Poison/Bleed conversion normalization · 4D · owner review of the exact policy first (D-040).
- Stronger Taunt variants that forbid Quick Actions · future design · owner design (D-051).
- Authored abilities that extend or add damage to a finite converted status · with that ability · its authored rule (D-047).
- Explicit primaryEffect review before Resonant Relic · 4D · owner review (D-021).
- Legacy object IDs (null / inferred `m.obj`) · Phase 6 · owner integration rule (D-029, D-033).
- Called-attack eligibility of real abilities · 4C · the registry (D-044 item 15).
- Photosynthesis aggregation and other authored exceptions (e.g. Regenerative's additive healing) · 4C/4D · the registry.
- Full registry balance diagnostics and combination testing; cross-root stress/performance · after 4C (4F).
- Real-device performance and sustained play · owner phone tests (build 34 determinism verified; 0.8.0 needs its own check).
