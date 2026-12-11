# SNAPMON development journal

The durable hand-off between development sessions. A session does **not** remember earlier conversations: this
journal, the other docs and the Git history are the memory. **At startup read only `## Current state`** (and the
newest log entries if the task needs them); `CLAUDE.md` explains how to fetch it from the authority branch.
Older history is in volumes under `docs/history/`; the project reference (overview, requirements, releases, issues,
testing, technical decisions) is in `docs/project/`. Detailed specifications live in the linked docs, not here.

## Current state

*Updated 2026-12-11 (4C-A1…A7 implemented; stopped at the owner cap checkpoint). This journal lives only on the authority branch `project-context`.*

- **Platform:** Android game (owner decision 2026-11-24); the website is the developer catalogue only (browser game
  retired 2026-11-25; live website v0.6.0, production `5d9e1af`).
- **Primary recovery point:** build 22 (`0681beb`, versionCode 1022, `android-dev-b22`, owner-verified 2026-11-27; CI drill). **Combat-
  development milestone:** build 43 (`4a1b514`, 1043, `android-dev-b43`, 2026-12-11; not primary);
  build 15 historical. Owner-verified builds: `tools/android/recovery-points.json`. Save format 3. Build 22 is the
  newest game code; everything later is docs or developer-only labs excluded from release packages.
- **Village Laboratory — PAUSED (not abandoned)** on `feature/android-village-lab` @ `aaec121` (A/B/C renderers; owner
  phone check 2026-11-30, leaning C). Open: art direction, village design. NOT a recovery point.
- **Active: PvE Combat Laboratory (Phase 4)** on `feature/android-combat-lab` @ `b224437` (Build 43 binary from
  `4a1b514`). Spec `docs/pve/SPEC.md` v1.1 + marked 4C amendments, decisions `docs/pve/DECISIONS.md` D-001…D-084 (owner
  text verbatim in `docs/pve/sources/`). **Engine 0.19.0-4C, profile `p0@0.5.0`** (4C-A primitives; the 14 lab fixtures
  still project to the accepted baseline `ef748e8067aab467`, current digest `99bbed48c7a29b83`); `src/pve/` +
  `src/combat-lab/` dev-only, excluded from release packages. Synthetic `lab.*` fixtures only.
- **Done:** 4.0a/4.0b/4A/4B (2026-12-08); **4E-1 / 4E-1V accepted and closed 2026-12-11 (D-081)** — Technical + Battle
  View, revisions D-046–D-080 incl. the Option C cadence (half-cycle ticks, six-tick conversion, phase-aware Bleed).
  D-080's three Bleed phase-carry choices stay provisional. D-077 / D-078 (enemy AI, Locked-In intentions): approved
  direction, not implemented (`docs/pve/FUTURE_AI_AND_INTENTIONS.md`).
- **Phone evidence:** Build 43 determinism MATCH 14/14 = Node (`ef748e8067aab467`, 209 ms, owner-reported 2026-12-11);
  Build 42 checklist passed (owner-reported, D-076); builds 34/35 matched earlier.
- **4C-A (2026-12-11):** A1 registry metadata + crosswalk (166 definitions, 0 implemented), A2 choice schema, A3 modifier
  layer, A4 status store / eligibility, A5 provenance, A6 routines / links / Relay delta, A7 targets / splash / called
  attacks; cap sweeps + evidence (`docs/pve/reports/CAPS_4C_A_2026-12-11.md`); checkpoint record
  `docs/pve/reports/CHECKPOINT_4C_A_2026-12-11.md`. Cap seeds unchanged (Poison 20, Bleed 3 × HP, Shock 12).
- **Latest CI:** run 53 (`48837081380`, `574f6ad`) green: tests incl. the new V01 fault-injection test, debug APK
  (bookkeeping build, not for installing), emulator determinism 14/14 `99bbed48c7a29b83` = Node, V01 passed. `b224437`
  is docs only (no run, path filter).
- **Deferred:** Alchemical conversion (4D), stronger Taunt, Resonant Relic review (4D), legacy object IDs (Phase 6),
  registry items, stress and balance (4C–4F), enemy AI / intentions, future PvE opponents / art / structure. Full list:
  `docs/pve/README.md`.
- **Next:** owner cap checkpoint (cap values, Q2 Chain Signal packet, Q13 detonation sequencing, provisional eligibility
  rows, V01 interpretation), then **4C-B / 4C-C** (the 166 real definitions, contextual choice UI) → 4C-D → 4D → 4E-2 →
  4F, each with an owner gate. 4C-B/C/D are NOT authorized yet.
- **Needs approval:** cap choices and 4C-B / 4C-C; recovery-point promotion of any lab build; any change to other branches (incl. the
  default branch's `CLAUDE.md` and `pages.yml`); any merge, release, tag, deployment.

## Log

Newest entries at the bottom. One entry per meaningful change: what, why, commit/ref, tests actually run, CI, phone
status, open issues, next step. Entries up to 2026-11-30 are in `docs/history/JOURNAL_VOL1_2026-10-28_to_2026-11-30.md`.

- **2026-12-08 — New direction: PvE Combat Laboratory (owner decision).** Village development paused, not cancelled.
  Two separate combat systems: the existing hunt (Hunter vs wild monster, unchanged) and a future captured-monster
  tactical PvE. Six PvE families / 34 groups, fixed primary identity per object, rarity = development potential.
  PvE identity must not influence the pre-capture hunt. Assignment on capture is a future integration requirement;
  existing captured monsters need a separately approved, save-compatible strategy. Claude's read-only review found:
  the JSON matches `content/inventory/inventory.csv` exactly (2,308 IDs and names, taxonomy, FNV-1a 3724067248);
  PvE family IDs collide with hunting family IDs (`organic`, `mechanical`, `elemental`, `botanical`; `food` is a
  hunting family but a PvE group) → PvE IDs will be namespaced; `createMonster` permits `obj = null`
  (reachability to be investigated in 4.0b).
- **2026-12-08 — Phase 4.0a: orientation infrastructure** on `feature/android-combat-lab`. New compact `CLAUDE.md`
  (bootstrap + permanent rules + authority pointer), `docs/BRANCHES.md`, this journal restructured (current state + log).
  The old journal is moved verbatim into `docs/project/` and `docs/history/` (lossless, machine-checked:
  `node docs/tools/verify-preservation.js`). Audit and publication proposal: `docs/history/PRESERVATION_AUDIT_4.0a.md`.
  Docs only; no code, test or workflow changes. Commit `942ec73` pushed; 0 workflow runs (docs-only paths); fast logic
  suite exit 0. Read-only orientation demonstrated from a fresh clone of the stale default branch (audit §3).
  Pending owner approval: `project-context` publication and the follow-ups in audit §5.
- **2026-12-08 — Phase 4.0a finalized: `project-context` published (owner-approved).** Orphan docs-only branch: an import
  commit byte-identical to `feature/android-combat-lab` @ `a4ebe41`, then finalization (orientation version
  2026-12-08.2, status PUBLISHED). New: `docs/tools/orient.sh` (read-only startup; explicit refspecs; detects failed
  fetches, stale refs, missing files and unpublished status; stops with `ORIENTATION FAILED`); `CLAUDE.md` §3
  authorization model and §4 end-of-work procedure; `check-orientation.js --remote` (branch heads, every subsystem
  `ref:path`, CLAUDE.md paths on the target branch, bootstrap copy identical) plus authority path guard and
  permanent-rules guard (`docs/history/permanent-rules-baseline-2026-12-08.md`, `rule-changes.json`);
  `verify-preservation.js` now reads the migration from a fixed baseline commit. Correction: the migration moved **9**
  blocks (header + 10 sections; §1+§2 and §5+§6 each one block), not 10 as first reported. `feature/android-combat-lab`:
  orientation copies replaced by pointers; `CLAUDE.md` synced. Commits and verification: audit §7.
- **2026-12-08 — Phase 4.0a verified after publication.** Published: `project-context` (`9722e01` import, `8859118`
  publish, `1cc5f55` tool fixes), `feature/android-combat-lab` `6bc1d43` (pointers, synced CLAUDE.md). 0 workflow runs;
  other branches and tags untouched. `check-orientation.js --remote` 30/30 ok; startup demonstrated from a fresh clone
  of the stale default branch (`ORIENTATION OK`); failure cases stop with `ORIENTATION FAILED`; fixed-baseline audit
  reproduced from a `project-context`-only clone. Details: `docs/history/PRESERVATION_AUDIT_4.0a.md` §7. Phone: not
  applicable (docs only). Next: owner review + prompt template; 4.0b not started.
- **2026-12-08 — Phase 4.0b: PvE decisions and data intake** (`feature/android-combat-lab` `66526f9`; docs, data,
  tools and tests only; no engine code, no game/save change). Normative `docs/pve/SPEC.md` v1.1 = v1.0 verbatim + 26
  marked amendments; `docs/pve/DECISIONS.md` D-001…D-030 (25 owner answers verbatim; D-018 Second Wind releases when the
  budget is insufficient; D-026 post-capture boundary; D-027 technical requirements; D-028 milestone order; D-029
  canonical ids; D-030 village paused). Verbatim sources + SHA-256 in `docs/pve/sources/`. Identity JSON imported
  verbatim (SHA-256 `26f63a18…`); `tools/pve/validate-identity.js` 13/13 ok (taxonomy 6/34, membership, spec §2
  distribution, 17 Charged, coverage/names = current inventory 2,308, FNV-1a 3724067248, registry `OBJECTS` 2,308).
  New tests `tests/pve-identity.js` (13 mutation tests, isolation) and `tests/pve-spec.js` in the fast suite. Object-id
  investigation (read-only): current normal captures always store a canonical id; null/non-canonical/inferred ids only
  via legacy v1/v2 saves (backup-code restore), unvalidated stored ids, and test-only `resolvePhoto`/`createMonster`
  paths; no id ever removed since v0.3.0. Tests: local fast logic suite exit 0; CI run 27 (`48075908699`) green — fast
  suite incl. browser part, debug APK build 27 (`SnapMon-Dev-APK-0.6.0-build-27`, not installed, NOT a recovery point),
  emulator test. Phone: not applicable (no app change). Next: owner gate for 4.0b → 4A.
- **2026-12-08 — Phase 4.0b accepted; Phase 4A: PvE combat engine foundation** (`feature/android-combat-lab`
  `73dca32`; developer-only engine, no game/save/recognition change). Owner approved D-027…D-030 and clarified D-018,
  D-017, legacy ids and the damage formula → recorded as D-031…D-034 with marked SPEC.md amendments (owner text verbatim
  in `docs/pve/sources/`). Engine `src/pve/`: counter RNG with independent streams; integer time (1/1000 unit) and
  gauges with retained overshoot; stable same-timestamp order; roots per D-003/D-004 (budget slot for 4B); HP/Attack/
  Defense/Speed/Energy; basic attack; exact-integer provisional damage (D-034); accuracy/crit; costs, cooldowns, bonus
  slot; hooks for Haste/Chill/Freeze/Stun/Advance/Delay/modifiers/timers; decision API; outcomes, stalemate, guards
  (unresolved, never win/loss); event trace, 64-bit fingerprint, replay; policies; CLI `tools/pve/sim.js`; P0 profile
  `content/pve/profiles/p0.json`. Packaging: `src/pve/` only in `--dev-tools` builds (`build-web.js`/`check-web.js`).
  Tests: `tests/pve-engine.js` 95 checks with hand-computed expectations (Speed 150/100/80 → 450/300/240 turns by
  t=30,000; ready times 66.667/133.334; damage 53/80/143; whole duels to the exact end time); local fast logic suite exit
  0 (rules trace, gameplay baseline, save-compat unchanged); CI run 28 (`48089479136`) green, debug APK build 28 (not
  installed, NOT a recovery point). Finding: equal-Speed ties always favour team A (mirror duel 237–63) → owner question.
  Phone: not applicable (engine not reachable in the app). Next: owner gate for 4A → 4B.
- **2026-12-08 — Phase 4A accepted; D-035 tie-order correction** (`feature/android-combat-lab` `85b0d0c`, engine 0.4.1).
  Owner decisions D-035 (seeded first side, alternation per contested timestamp, interleaved batches), D-036 (basic
  attack Energy timing approved), D-037 (draw retained; outstanding: full release-package check, on-device determinism)
  recorded with marked SPEC.md amendments (owner text verbatim in `docs/pve/sources/`). Forecast follows the same rules.
  Bias report (`docs/pve/reports/TIE_ORDER_BIAS_2026-12-08.md`, seeds 1–300): mirror matches 68.7–97.7 % team A before →
  48–53.3 % after; side-swap gap on a near-even asymmetric case 19–45 → 4.7 points. CI run 29 (`48102556413`): fast suite
  and APK build green, emulator job cancelled by the newer push (workflow concurrency); covered by run 30.
- **2026-12-08 — Phase 4B: effects, statuses, protection, resources, Chain Capacity** (`2968173`, engine 0.5.0, profile
  `p0@0.2.0`). New `effects.js`, `ops.js`, `chain.js`, `passives.js`; exact multi-component damage/status/heal packets;
  synthetic `lab.*` actions and `lab.p.*` passives only (no registry). Tests: `pve-effects` 59, `pve-chain` 45,
  `pve-engine` 147 checks, all with hand-computed expectations (deliberate engine mutations are caught); local fast logic
  suite exit 0 (rules trace, gameplay baseline, save compatibility unchanged). Diagnostics D1–D5
  (`docs/pve/reports/DIAGNOSTICS_4B_2026-12-08.md`): reaction volume grows with roster (reactive 3v15: 126 paid
  activations per 100 units for the swarm side, fan-out up to 187) but never exceeds the ceiling 32 per root; control
  uptime ≈ 25 % with synthetic control loadouts; 0 mismatches across log levels, replay, repeat and fresh processes;
  no memory retention. CI run 30 (`48108431009`) green incl. emulator; debug APK build 30 (not installed, NOT a recovery
  point). Owner review: formula/rounding (`ENGINE.md` §7), 18 interpretations (§15), 7 questions (§16). Phone: not
  applicable (engine not reachable in the app). Next: 4B gate → 4E-1.
- **2026-12-08 — Phase 4B accepted; corrections; Phase 4E-1 phone Combat Laboratory** (`feature/android-combat-lab`
  `c28b6aa`, engine 0.6.0-4E1). Owner acceptance saved verbatim; D-038–D-045 + SPEC amendments. Corrections reproduced
  first, then fixed (`effects.js`/`ops.js`): Poison copy/transfer keep the remaining duration (e.g. 410 instead of 700)
  and per-stack potencies; capped zero-added Poison no longer refreshes; Burn/Shock conversion keeps its raw budget exactly
  (largest remainder, no minimum potency); transfer potency/duration ratios incl. 100 %; shield grant emptied by a partial
  absorption now breaks. New dev-only lab (`src/combat-lab/`, generated `src/pve/profile-p0.js`, lazy-loaded from
  Settings, memory-only). Tests run locally: fast logic suite exit 0 (`pve-effects` 90, `pve-engine`, `pve-chain`,
  `pve-spec`, `combat-lab` 37, save compatibility, rules trace, gameplay baseline); browser `e2e-combat-lab`,
  `e2e-village-lab`, `e2e-nav`, `e2e-devtools` pass; diagnostics D4/D5 0 mismatches. Determinism: 14 recorded battles,
  Node = headless Chromium (digest `0ea272173bc1ec2b`). Local release-configuration build: no `src/pve`,
  `src/combat-lab`, `src/village-lab`; DEV_TOOLS false. CI run 31 (`48125702435`) green: fast suite (Node + Chromium), debug APK build 31 (artifact `SnapMon-Dev-APK-0.6.0-build-31`, NOT a recovery point), full release configuration with the real engine (folder and unsigned release APK pass `check-web`/`check-apk --expect-release`: no `src/pve`, `src/combat-lab`; D-037 release-isolation check done), emulator step 6f: determinism 14/14 in the Android WebView = Node (same digest), real taps, WebView battle replays in Node, hardware Back, save unchanged; emulator timings (not phone): 14 battles 2.4 s, decisions median 0.5 ms. Phone: not tested (needs phone check). Open: Q8–Q10.
  Next: owner phone playtest + 4E-1 gate; 4C only after approval.
- **2026-12-08 — Phase 4E-1 revision: Quick Action and flexible Main/Quick order** (`feature/android-combat-lab`
  `45906fd`, test-only follow-ups `3581d74`, `133d354`; engine 0.7.0-4E1). Owner phone test of build 31: being forced to choose/skip the bonus action before the
  main abilities felt wrong. Owner revision saved verbatim; D-046 + SPEC amendments supersede bonus-before-main. Engine:
  explicit per-turn slot state, one decision request with Main and Quick options, End Turn only after the Main Action,
  automatic end when both slots are used or no legal Quick Action remains; separate roots per chosen action; extra turns
  Main-only and slot-neutral; replay format -2 (build-31 replays refused with an explanation); AI adapted only to the
  new request. Lab: unified Main/Quick dock with Available / Used this turn / Unavailable · reason, End turn button;
  Quick fixtures `lab.spark` / `lab.sharpen`. Tests run locally: fast logic suite exit 0 (new `pve-turns` 46 checks,
  `pve-engine`, `pve-effects`, `pve-chain`, `pve-spec`, `combat-lab`, save compatibility, rules trace, gameplay
  baseline); diagnostics D4/D5 0 mismatches. Presets without Quick Actions: byte-identical event streams to build 31
  except the engine version; basics/swarm outcomes unchanged, event counts changed (new Quick fixtures / AI End Turn).
  Local browser tests not run: the sandbox refused starting a local web server; browser suite run in CI. CI: run 32 failed on a test-design flaw in the new browser tap test (waited for a defeated combatant), run 33 on a wrong Energy expectation in that test (next recovery already counted); both fixed in the test only, behaviour unchanged. Run 34 (`48166655576`) green: fast suite incl. browser tap flows for both orders and End Turn at 412/360/320 px, debug APK build 34 (artifact `SnapMon-Dev-APK-0.6.0-build-34`, NOT a recovery point), release configuration + unsigned release APK without `src/pve`/`src/combat-lab` (check-web/check-apk --expect-release), emulator: determinism 14/14 = Node (digest `4f3dda394271d497`), real taps Quick → Main, Main → End Turn, save unchanged. Phone: not
  tested (needs phone check). Open: Q8–Q11. Next: owner phone playtest + 4E-1 gate; 4C only after approval.
- **2026-12-09 — Build 34 phone evidence; Phase 4E-1 consolidated revision (D-047–D-056)** (`feature/android-combat-lab`
  `d685fed`, engine 0.8.0-4E1). Phone evidence (owner, build 34, engine 0.7.0-4E1): installed over build 31, Basics &
  Energy 2v2 "generally works as intended"; Determinism check MATCH 14/14, digest `4f3dda394271d497` = Node, 183 ms on
  Android 17 / WebView 158 (emulator ≈ 1.75 s); other presets not yet tested. Owner brief saved verbatim. Q8 → D-047
  (converted Burn/Shock merge by tick position, stronger packet kept, no packets after a finite schedule), Q9 → D-048
  (copied/transferred Poison keeps its own expiry; cohorts), Q10 → D-049 (newest stacks first), Q11 → D-051 (ordinary
  Taunt kept; stronger variants deferred); D-050 mandatory End Turn (supersedes D-046 automatic end); D-053 seeded 50/50
  priority per contested timestamp (supersedes D-035 alternation; forecast uses a copy of the RNG counters); D-052/54/55/56
  lab presentation (effective stats, turn separation, playback 1,040/340 ms and 0.5–4×, grouped timeline, hold-to-read
  windows anchored at the finger). Replay format -3 (-1/-2 rejected with an explanation). Tests run locally: fast logic
  suite exit 0 (pve-effects incl. Q8–Q10 and mutation checks, pve-turns, pve-engine incl. 200-seed streak and 50/50,
  pve-spec, combat-lab, save compatibility, rules trace, gameplay baseline); browser `e2e-combat-lab` via `file://`
  (64 checks pass; its release-config section needs http and runs in CI); D4/D5 0 mismatches; local release build
  without `src/pve`/`src/combat-lab`. Report `docs/pve/reports/TIE_PRIORITY_SEEDED_2026-12-09.md`: mirrors 48–53.7 %,
  side-swap gap 4.7 → 1.0–1.4 points, equal-Speed 1v1 max 2 consecutive turns. CI run 35 (`48269743769`) green: fast suite incl. browser `e2e-combat-lab` (End turn, Skip, tooltips in four quadrants, 412/360/320 px), village/nav/save-compat; debug APK build 35; release configuration + unsigned release APK without `src/pve`/`src/combat-lab`; emulator: determinism 14/14 = Node (`cf0e10283a84850a`), real taps for both orders, the turn waits until End turn, real long press shows/hides the window without acting, save unchanged. Phone: new build not tested
  (needs phone check; expected digest `cf0e10283a84850a`). Next: owner phone test + 4E-1 gate; 4C only after approval.
- **2026-12-09 — Build 35 real-phone determinism verified** (`feature/android-combat-lab` `80e305f`, docs only). Owner ran
  the lab's Determinism check on build 35 (engine 0.8.0-4E1): MATCH 14/14, digest `cf0e10283a84850a` = Node, 234 ms
  (Android 17, WebView 158.0.8127.92). A re-run on build 34 before updating gave 14/14 `4f3dda394271d497` in 228 ms.
  Recorded in `docs/pve/LAB.md` and `ENGINE.md` §16. Gameplay of the revision still being evaluated. Next: owner
  playtest + 4E-1 approval; 4C only after approval.
- **2026-12-09 — 4E-1 corrections (D-057, D-058) + 4E-1V Battle View (D-059)** (`feature/android-combat-lab` `b065781`,
  `4622d56`; engine 0.9.0-4E1). Owner brief after the build-35 test saved verbatim. D-057: reproduced against 0.8.0 that a
  spent converted Burn could be copied (fallback to potency 5), tick empty at 550/650 and be detonated with budget 0;
  fixed in apply/merge/tick/extend/copy/transfer/convert/detonate (`status_ignored` empty/finite_schedule/exhausted/
  no_packets, `effect_skipped` no_budget); one older test expectation changed with a dated note (8 Poison stacks that
  could never tick on the recipient are no longer carried). Ordinary Burn/Poison tails kept (approved D-010/D-048) →
  open Q12. D-058: one explanation source from definitions + profile + `effects.defaults(P)` (Chill −25 % for 200
  units, Freeze 100 units without reset); Chill sign and Gauge Lock wording fixed. Tie report: dated wording note (25 %
  one side, ≈50 % either side; data unchanged). D-059: Battle View (`src/combat-lab/visual-model.js`, `battleview.js`):
  catalogue costumes via makeDNA/renderSprite into a lab-local cache, placeholder vector descriptor seam, grouped beats
  per attack (swarm sample 924 → 401 beats, same events/order/delays), cue pool ≤ 64, transform/opacity only, reduced
  motion, cancel on Skip/Back/hidden. Expected digest `b822008ae4e5b1fa` (the 14 fixtures are unaffected by D-057: with
  the old version string they still give `cf0e10283a84850a`); 0.8.0 replays refused (engine differs). Tests run
  locally: fast logic suite exit 0 (pve-effects 135 checks incl. D-057, combat-lab incl. 41 complete tooltips,
  combat-lab-visual 92 checks: overlays = engine snapshot at every segment end over 7 presets × 7 runs / 22 status kinds,
  Battle View = Technical View = Node fingerprints), browser e2e-combat-lab, e2e-combat-lab-visual (412/360/320 px,
  boss + swarm, reduced motion, teardown, save isolation), e2e-nav, e2e-devtools, e2e-village-lab; local release build
  holds no `src/pve`/`src/combat-lab` (dev source +≈45 KB). CI run 36 (`48301819950`, `4622d56`) green: fast suite incl. `combat-lab-visual` (92) and browser `e2e-combat-lab` + `e2e-combat-lab-visual`; debug APK build 36 (versionCode 1036, 72,722,397 bytes, +24,858 vs build 35); release configuration + unsigned release APK pass `--expect-release` (DEV_TOOLS false, no `src/pve`/`src/combat-lab`); emulator: determinism 14/14 = Node (`b822008ae4e5b1fa`, 1984 ms; emulator, not a phone), Battle View sprites + real tap on a field enemy + WebView battle replayed in Node, update/recovery drill (the emulator sampling caught no transient animation element; the browser test did). Needs phone check. Next: owner
  phone test + approval of the revised 4E-1 / 4E-1V and Q12; 4C only after approval.
- **2026-12-09 — Build 36 targeted quickfix (D-060–D-063)** (`feature/android-combat-lab` `4bca1b1` + emulator-check fix `0d95920`, engine 0.10.0-4E1).
  Owner brief saved verbatim. Partial Build 36 playtest only (Battle View "looks good so far"; damage numbers vanished
  too quickly); no Build 36 determinism result. D-060: conversion ADDS its whole budget (Burn/Shock = ordinary component
  with strongest-wins + finite contributions with owners; one packet per tick attributed to its largest contributor —
  for owner review, as is additive merging of carried finite packets); hand-worked [100]+90 → [130,30,30],
  [100,100,100]+90 → [130,130,130]. D-061 (Q12 closed): Burn/Shock/Regen removed right after their last tick in that
  tick root; Poison cohorts at their own last tick. D-062: extension repeats the final remaining tick ([130,30,30] +
  200 → [130,30,30,30,30]); part of an interval adds nothing (P0 extends by one interval). D-063 (V01): over-sprite
  feedback 180 ms entrance, readable to 1 s, fade to 2 s, wall clock (provisional interpretation), stacked slots, cap 64
  with counted eviction, 24 numbers per beat (was 8, so a 15-target sweep shows all 15). Tooltips state rate, source
  consumed, remaining raw, additive rule and final-tick extension from profile data. Changed test expectations with
  dated notes: Q12 expiry times (damage unchanged), the D-047 strongest-wins block → D-060, the D-057 extension refusal
  → D-062. Expected digest `20b5241acd44e5e6`: 14/14 outcomes unchanged, 11 fingerprints changed by the in-tick expiry.
  Tests run locally: fast logic suite exit 0 (pve-effects 155 hand-computed checks); browser e2e-combat-lab (68),
  e2e-combat-lab-visual (54, incl. sampled 1 s/1.5 s/2 s opacity, 4×/0.5×, reduced motion, swarm 15 numbers, Skip/
  restart clearing), e2e-nav. CI: run 37 (`48333871890`, `4bca1b1`) — fast suite and APK build green, emulator V01 check FAILED because the sampler counted bursts (0.55 opacity by design) as numbers; test fixed in `0d95920`. Run 38 (`48343769041`, `0d95920`) green: debug APK build 38 (versionCode 1038, 72,726,709 bytes, +28,312 vs build 36), release config + unsigned release APK pass `--expect-release` (DEV_TOOLS false), emulator determinism 14/14 = Node (`20b5241acd44e5e6`, 2878 ms; emulator, not a phone), V01 in the WebView (numbers 1.00 near 1 s, 0.50–0.65 near 1.5 s, none visible after 2.15 s), Battle View real tap, update/recovery drill. Needs phone check.
  Next: owner phone test + 4E-1 / 4E-1V approval; 4C only after approval.
- **2026-12-09 — Build 38 combat refinement (D-064–D-067)** (`feature/android-combat-lab` `21c8da0`, engine 0.11.0-4E1,
  profile p0@0.3.0). Owner brief saved verbatim; partial Build 38 playtest only ("feels good so far"), no determinism
  result. D-064 (approved): one uniform integer variance multiplier 8500–11500 bp per eligible positive damage/heal packet
  from a dedicated `variance` stream, inside the exact formula before the single rounding (crit on the rolled value);
  per hit and target, per DoT tick owner packet / Shock pulse, Regen and coefficient heals; reflection, lifesteal,
  detonation, event-field amounts, budgets, conversion, copy/transfer/extension exact; 0 % = no draw; tooltips show
  base ranges, logs base raw × roll. D-065 / D-066 (ChatGPT recommendations implemented under the owner's "implement the
  list", confirmation pending): one packet per owner in a shared tick (Shock per owner per pulse; one root), carried finite
  packets keep adding. D-067 (approved): Battle View splits successive hits into impacts 700 ms apart at 1× (measured
  702 ms at 1×, 352 ms at 2× in Chromium). Changed tests with dated notes: the D-060 largest-contributor assertions →
  per-owner packets; the arithmetic suites now set variance 0 explicitly; new `tests/pve-variance.js` (37 checks).
  At variance 0 the new engine reproduces build 38 in all 14 recorded battles; at ±15 % all 14 winners unchanged, new
  digest `b9a1ce6e4b5b9247`; bias report `docs/pve/reports/VARIANCE_BIAS_2026-12-09.md` (mirrors within ±7 of 50 %, all
  4,000 battles end). Tests run locally: fast logic suite exit 0; browser e2e-combat-lab (68), e2e-combat-lab-visual
  (57), e2e-nav, e2e-devtools. CI run 39 (`48391226506`, `21c8da0`) green: fast suite incl. pve-variance and the V02 browser timing; debug APK build 39 (versionCode 1039, 72,730,053 bytes); release configuration + unsigned release APK pass `--expect-release` (DEV_TOOLS false); emulator: determinism 14/14 = Node (`b9a1ce6e4b5b9247`, 3037 ms; emulator, not a phone), V01 (numbers 1.00 near 1 s, 0.52–0.65 near 1.5 s, none visible after 2.15 s), V02 Double impacts 715 ms apart, update/recovery drill. Process: the Build 38 authority
  push `649bd2a` went out with a failing orientation check (grep masked its exit status; corrected by `268fbad`); this
  entry was published only after both checks exited 0 directly. Needs phone check. Next: owner phone test, confirm
  D-065/D-066, 4E-1 / 4E-1V approval; 4C only after approval.
- **2026-12-10 — Build 39 combat UI, tooltip and combat-cycle refinement (D-068–D-075)** (`feature/android-combat-lab`
  `d03d0c0` + double-tap fixes `db8e3f5`, `1ef810f`; engine 0.12.0-4E1, profile p0@0.3.0). Owner brief saved verbatim; partial Build 39 playtest only ("all works",
  popups feel good), no determinism result. Owner confirmed D-065 / D-066 (D-068) and made missing-HP healing exact (no
  variance roll, no draw; modifiers, cap, rounding unchanged); no fixture uses it, so only the engine version changed the
  digest (`b9a1ce6e4b5b9247` → `f6be4af36bc18d08`, verified by recomputing with the old version string). UI (both views):
  single tap selects at once, double tap within 300 ms inspects (keyboard I), four ability states, first tap prepares
  (green, pulsing), second tap uses once after revalidation, self / group actions use exact engine vectors, no queueing
  during playback, selection cleared only at the displayed defeat (D-069); read-only `battle.inspect()` projection, so
  inspection shows only the displayed state (D-070); concise data-driven tooltips + searchable Combat Help, three-layer
  philosophy (D-071); provisional potency tiers, all current fixtures Medium (D-072); Combat Cycles = 100 units,
  presentation only (D-073); cooldown bar from displayed time and a pinned Battle View turn strip with cycle marks
  (boundary turn closes its cycle; provisional) replacing the turn banner (D-074); permanent principles (D-075). Changed
  tests with dated notes: action/effect tooltip assertions moved to the kept detailed texts; browser flows now select →
  prepare → use. New `tests/e2e-combat-lab-ui.js` (47 checks; tap round trip ≈ 115 ms in Chromium). Tests run locally:
  fast logic suite exit 0; browser e2e-combat-lab (69), e2e-combat-lab-visual (63), e2e-combat-lab-ui (47), e2e-nav (13),
  e2e-devtools (88). CI run 42 (`48540603820`, `1ef810f`) green: debug APK build 42 (versionCode 1042, 72,745,573 bytes, artifact `SnapMon-Dev-APK-0.6.0-build-42`); release config passes `--expect-release` (DEV_TOOLS false); emulator: determinism 14/14 = Node (`f6be4af36bc18d08`, 2581 ms; emulator, not a phone), real adb taps select → prepare → use, long press prepares nothing, pinned strip (13 turns, 4 cycle marks), double tap opens inspection (DevTools touch input), V01, V02 707 ms, update 1042 → 1043 keeps progress. Runs 40 (`d03d0c0`) and 41 (`db8e3f5`) failed only the new emulator double-tap check: a scroll between the taps reset the gesture, and the slow re-render after the first tap delayed the second handler (clicks 529 ms apart); fixed in the host (only finger-driven scrolls reset; taps timed by their pointerup input), each with a new browser check that fails without the fix. Needs phone check. Next: owner phone test and 4E-1 / 4E-1V approval; 4C only after
  approval.
- **2026-12-10 — Build 42 accepted; Option C periodic-effect cadence (D-079 / D-080); future AI direction (D-077 /
  D-078)** (`feature/android-combat-lab` `4a1b514`, engine 0.13.0-4E1, profile p0@0.4.0). Owner evidence: Build 42
  "phone test passes with all itmes checked!" — full checklist recorded as owner-reported passed (D-076; no digest or
  timings transcribed; expected was `f6be4af36bc18d08`); the Build 39 UI refinement is accepted. Not a recovery point
  (build 22 stays primary), not 4C. Recorded as approved direction, not implemented: enemy identity / build / personality
  / intelligence layers and Locked-In intentions (D-077 / D-078; living note `docs/pve/FUTURE_AI_AND_INTENTIONS.md`).
  Implemented (owner-approved provisional experiment): periodic effects tick every 50 units with doubled counts (Burn /
  Shock / Regen 6, Poison 8), durations and per-tick potency unchanged, conversion over 6 ticks, +1 cycle extension = 2
  ticks; Bleed deals its pool every activation and halves after every 2nd (phase state, phase-aware budget: 40 → 156 /
  116 / 76); phase carry on copy / transfer / merge = engineering interpretation for review. All values from the profile
  (`statuses.bleed.halve_every` new). Lab text "every half-cycle", Bleed halves once per cycle, inspection shows the
  phase. Tests: new `tests/pve-cadence.js` (49 hand-computed checks); `pve-effects` / `pve-chain` / `pve-variance` pin the
  Build 42 cadence as arithmetic fixtures (as they pin zero variance); `combat-lab` expectations recomputed by hand
  (dated notes); Battle View check of half-cycle tick popups (2×, 522 ms apart, overlapping). Comparison (same harness,
  seeds 1–100, 7 presets × 3 policy pairs = 2,100 battles per engine + 16 scripted exercises;
  `docs/pve/reports/CADENCE_OPTION_C_2026-12-10.md`): no-DoT presets identical; no errors / non-termination; outcomes
  unchanged except defense random 100 → 99 A wins; DoT preset 799 → 753 units, boss status-first 2,386 → 1,587; Prism
  random reactions 123 → 159, capacity skips 259 → 434 (max chain per root unchanged). Local: fast logic suite exit 0;
  browser e2e-combat-lab (69), e2e-combat-lab-visual (65), e2e-combat-lab-ui (47), e2e-nav (13), e2e-devtools (88).
  CI run 43 (`48574459732`, `4a1b514`) green: debug APK build 43 (versionCode 1043, 72,747,249 bytes, artifact `SnapMon-Dev-APK-0.6.0-build-43`); release configuration + unsigned release APK pass `--expect-release` (DEV_TOOLS false); emulator: determinism 14/14 = Node (`ef748e8067aab467`, 3782 ms; emulator, not a phone), real taps select → prepare → use, pinned strip, double tap inspects, V01, V02 706 ms, update 1043 → 1044 keeps progress. Needs phone check. Next: owner phone test of the Option C build and 4E-1 / 4E-1V approval; 4C only after
  explicit authorization.
- **2026-12-11 — Phase 4E-1 / 4E-1V closed (D-081); Build 43 = combat-development recovery milestone**
  (`feature/android-combat-lab` docs / registry commit `ff71a25`; Build 43 binary from `4a1b5147f6d167718bab09c845be3723db1f842f`,
  CI run 48574459732, artifact 16419759555, versionCode 1043). Owner evidence (owner-reported): "dots feel much better
  now", "All seems to work"; determinism MATCH 14/14 · engine 0.13.0-4E1 · profile 636a2181d1c7e4d3 · digest
  `ef748e8067aab467` = Node · 209 ms (the check's time). Accepted: the 4E-1 and 4E-1V labs (both views kept) with the
  Option C cadence as the provisional P0 baseline; D-080 Bleed phase-carry choices retained provisionally (not
  separately owner-confirmed). Recovery (owner agreement + "I approve publishing build 43 publicly"): milestone
  workflow verify run 48733221054 (original binary: SHA-256 `445f5679…1ec3d58`, 72,747,249 bytes, package, versionCode,
  commit, certificate, CAMERA-only, provenance) and publish run 48733314629 → annotated tag `android-dev-b43` → `4a1b514`,
  pre-release https://github.com/patrikarendas-droid/snapmon/releases/tag/android-dev-b43 (not latest, asset = the original APK). Registered in
  `tools/android/recovery-points.json` (Build 22 PRIMARY and the drill unchanged) and covered by `tests/save-compat.js`
  (11 older versions, pass); `docs/RECOVERY.md` + `docs/milestones/BUILD-43-COMBAT-MILESTONE.md`. Local: fast logic
  suite exit 0. CI run 44 (`48734055934`, `ff71a25`) green: fast suite incl. save-compat with Build 43, debug APK build 44 (bookkeeping build, not Build 43, not to be installed), emulator determinism `ef748e8067aab467` = Node, update 1044 → 1045, recovery drill still from Build 22 (`0681beb`). No gameplay / engine / UI / profile change, no other tag or release, no Pages,
  no merge. Next: Phase 4C after separate authorization.

- **2026-12-11 — Phase 4C-A1…A7 implemented; stopped at the owner cap checkpoint** — What / why: owner authorization
  (A1–A7 + bounded cap experiments, `docs/pve/sources/Owner_Phase_4C_Implementation_Authorization_A1-A7_2026-12-11.txt`)
  on `feature/android-combat-lab`, sequential pushes with full CI per step. Commits: `3d07930` (sources, D-082–D-084,
  SPEC amendments), `079d3ac` A1, `4fe0d90` A2, `49fb39c` A3, `106899f` A4, `0c94ec4` A5, `fc91a7e` A6, `343bc44` A7,
  `4fb3681` cap sweeps + report, `d0341ea` crosswalk table, `574f6ad` V01 emulator-check correction, `b224437`
  checkpoint record. Engine 0.19.0-4C, profile p0@0.5.0 (p0@0.4.0 archived), replay format 4; digest `99bbed48c7a29b83`;
  the legacy projection reproduces `ef748e8067aab467` at every step. Registry 166 definitions, 0 implemented. CI: runs
  45 (`48763297172`, tests green, APK build Maven 429), 46 `48767017363`, 47 `48779392292` green; 48 `48785606180`
  attempt 1 emulator V01 failed, owner-approved single retry green; 49 `48795725301` green; 50 `48802506058` attempt 1
  APK build Maven 429, owner-approved single retry green; 51 `48813297617` green; 52 `48821252945` emulator V01 failed
  again (commit changes no lab code); 53 `48837081380` (`574f6ad`, includes `d0341ea`) green. V01: investigated per
  owner instruction; the lifecycle is exactly 2,000 ms on its own clock; the old emulator check counted the time from
  cue creation to the first rendered frame (emulator latency). Corrected check per stable id on wall + animation clocks
  with unchanged thresholds and a first-frame anchor; fault-injection test proves it fails wrong duration, late start,
  late fade and missing removal. No game timing changed. Tests run locally: fast logic suite (exit 0, incl.
  save-compat), e2e-combat-lab, -visual, -ui, e2e-combat-log, e2e-v01-lifecycle; the rest of the browser suite and the
  emulator only in CI. Phone: none (not phone-verified). Open / next: owner cap values, Q2, Q13, provisional eligibility
  rows, V01 interpretation; authorization of 4C-B / 4C-C.

## History volumes

- `docs/history/JOURNAL_VOL1_2026-10-28_to_2026-11-30.md` — the original journal's header, its former section 4
  ("Current state and next priorities", dated entries up to 2026-11-30) and section 10 (earlier stages), verbatim;
  plus lines that existed only in the production branch's older journal copy.
- Start a new volume when the log grows past ~300 lines: move the oldest entries verbatim and list the volume here.

## How to keep this journal

The original rules (former section 9), still valid. The first bullet is superseded by `CLAUDE.md` → "Session start"
(read only `## Current state` at startup); after a change, update `## Current state` + `## Log` here and the topic files
in `docs/project/` (former sections 3–8).

## 9. How to keep this journal

- Start of a session: read this file, then `git log --oneline -15` and `git tag` to see what changed since.
- After a meaningful feature, fix, release or decision: update sections 3–8 briefly (one line per item where
  possible). Move items from Open to Resolved with the fixing release. Do not paste chat transcripts.
- Never write secrets, tokens, passwords, personal data or photos here.
- Facts only: say "needs phone check" for anything not verified on the Android phone.

