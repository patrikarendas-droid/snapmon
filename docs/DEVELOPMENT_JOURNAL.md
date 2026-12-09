# SNAPMON development journal

The durable hand-off between development sessions. A session does **not** remember earlier conversations: this
journal, the other docs and the Git history are the memory. **At startup read only `## Current state`** (and the
newest log entries if the task needs them); `CLAUDE.md` explains how to fetch it from the authority branch.
Older history is in volumes under `docs/history/`; the project reference (overview, requirements, releases, issues,
testing, technical decisions) is in `docs/project/`. Detailed specifications live in the linked docs, not here.

## Current state

*Updated 2026-12-09 (Phase 4E-1 consolidated revision after the build-34 phone test). This journal lives only on the authority branch `project-context`.*

- **Platform:** Android game (owner decision 2026-11-24); the website is the developer catalogue only (browser game
  retired 2026-11-25; live website v0.6.0, production `5d9e1af`).
- **Primary recovery point:** build 22 (`0681beb`, versionCode 1022, `android-dev-b22`, owner-verified 2026-11-27);
  build 15 historical. Owner-verified builds: `tools/android/recovery-points.json`. Save format 3. Build 22 is the
  newest game code; everything later is docs or developer-only labs excluded from release packages.
- **Village Laboratory — PAUSED (not abandoned)** on `feature/android-village-lab` @ `aaec121` (A/B/C renderers; owner
  phone check 2026-11-30, leaning C). Open: art direction, village design. NOT a recovery point.
- **Active: PvE Combat Laboratory (Phase 4)** on `feature/android-combat-lab` @ `80e305f` (from `aaec121`). Normative
  `docs/pve/SPEC.md` v1.1 (spec v1.0 + marked amendments), decision log `docs/pve/DECISIONS.md` D-001…D-056 (owner
  text verbatim in `docs/pve/sources/`), identity data `content/pve/identity/`. **Engine 0.8.0-4E1**, profile
  `p0@0.2.0` (`src/pve/`, developer-only, excluded from release packages; `docs/pve/ENGINE.md`). Synthetic `lab.*`
  fixtures only — no family/group registry yet. Hunting combat unchanged and separate.
- **Done:** 4.0a/4.0b/4A/4B accepted (2026-12-08). **Phase 4E-1** phone lab (Settings → Developer & testing → Combat
  Laboratory, dev APK only; `docs/pve/LAB.md`) implemented and revised twice: D-046 (Quick Action, either order) and,
  2026-12-09, D-047–D-056: Q8 finite conversion merge, Q9 Poison expiry cohorts, Q10 newest-first, Q11 Taunt kept;
  mandatory End Turn; seeded 50/50 tie priority per contested timestamp; turn separation, half-speed playback,
  effective stats, grouped timeline, hold-to-read windows. **Settled:** Q1–Q11; no open engine question.
- **Latest CI/APK:** CI run 35 (`48269743769`) green: fast suite incl. browser `e2e-combat-lab` (End turn, Skip, tooltips in four quadrants, 412/360/320 px), village/nav/save-compat; debug APK build 35; release configuration + unsigned release APK without `src/pve`/`src/combat-lab`; emulator: determinism 14/14 = Node (`cf0e10283a84850a`), real taps for both orders, the turn waits until End turn, real long press shows/hides the window without acting, save unchanged. Artifact `SnapMon-Dev-APK-0.6.0-build-35` — NOT a recovery point.
- **Phone evidence:** build 34 (engine 0.7.0-4E1) verified by the owner 2026-12-09 — Basics & Energy played, Determinism
  check MATCH 14/14, digest `4f3dda394271d497` = Node, 183 ms (Android 17, WebView 158). Build 35 (engine 0.8.0-4E1)
  verified the same way 2026-12-09: MATCH 14/14, digest `cf0e10283a84850a` = Node, 234 ms.
- **Owner still to test:** build 35 gameplay (End Turn flow, turn separation, pacing, stats, timeline, hold-to-read
  windows) and the six other presets; sustained play and feel.
- **Deferred (milestone · prerequisite):** Alchemical Poison/Bleed conversion (4D · owner review of the exact policy);
  stronger Taunt variants (future design); primaryEffect review before Resonant Relic (4D); legacy object IDs (Phase
  6); called-attack eligibility, authored exceptions, full registry balance/combination and cross-root stress tests
  (4C–4F); real-device performance. Full list: `docs/pve/README.md`.
- **Next:** owner phone test of the new build + **4E-1 approval** → only then 4C → 4D → 4E-2 → 4F, each with an owner gate.
- **Needs approval:** starting 4C; recovery-point promotion of any lab build; any change to other branches (incl. the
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

