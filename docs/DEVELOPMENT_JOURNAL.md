# SNAPMON development journal

The durable hand-off between development sessions. A session does **not** remember earlier conversations: this
journal, the other docs and the Git history are the memory. **At startup read only `## Current state`** (and the
newest log entries if the task needs them); `CLAUDE.md` explains how to fetch it from the authority branch.
Older history is in volumes under `docs/history/`; the project reference (overview, requirements, releases, issues,
testing, technical decisions) is in `docs/project/`. Detailed specifications live in the linked docs, not here.

## Current state

*Updated 2026-12-08 (Phase 4B implemented). This journal lives only on the authority branch `project-context`.*

- **Platform:** SnapMon is an Android game (owner decision 2026-11-24). The website is the developer catalogue only
  (browser game retired 2026-11-25; live website release v0.6.0, production `5d9e1af`).
- **Primary recovery point:** build 22 (`0681beb`, versionCode 1022, pre-release `android-dev-b22`, owner-verified
  2026-11-27). Build 15 / `android-dev-b15` = historical milestone. Owner-verified builds:
  `tools/android/recovery-points.json`. Save format 3 (unchanged since v0.3.0).
- **Game code:** build 22 is the newest game code. Everything after it is docs or developer-only labs that are left out
  of release packages.
- **Village Laboratory — PAUSED (not abandoned)** on `feature/android-village-lab` @ `aaec121`: three dev-only renderers
  (A 2D, B 2.5D, C Three.js). Build 26 CI-green; owner phone check 2026-11-30: ~120 fps with 50 residents, leaning C,
  wants more zoom-out. NOT a recovery point. Open: art direction, village design (capacity, roles, link to collecting).
  The village will later serve monster development, training, rarity progression and PvE preparation.
- **Active: PvE Combat Laboratory (Phase 4)** on `feature/android-combat-lab` (from `aaec121`). The design baseline
  (Combat Laboratory Spec v1.0 + PvE Identity Assignments v1.0 JSON, 2,308 objects) was approved 2026-12-08. Since
  4.0b it is committed: normative `docs/pve/SPEC.md` v1.1 (v1.0 + marked amendments), decision log
  `docs/pve/DECISIONS.md` (D-001…D-037: Second Wind D-018/D-031, post-capture boundary D-026, provisional damage formula
  D-034, neutral tie order D-035, basic-attack Energy D-036), identity data `content/pve/identity/` (verbatim, validated
  by `tools/pve/validate-identity.js`). **Engine 0.5.0** in `src/pve/` (developer-only, not loaded by the game, excluded
  from release packages; reference `docs/pve/ENGINE.md`; P0 profile `content/pve/profiles/p0.json` 0.2.0): 4A
  foundation + D-035 tie order + 4B effects/statuses/protection/resources + Chain Capacity, using synthetic `lab.*`
  fixtures only (no family/group registry yet). Existing hunting combat stays mechanically unchanged and separate.
- **Phase 4.0a — documentation infrastructure: done, published.** `project-context` is the authority (orientation
  version 2026-12-08.2). `feature/android-combat-lab` keeps the bootstrap `CLAUDE.md` + subsystem docs, with pointers
  instead of orientation copies. The production/default branch is deliberately unchanged (owner decision 2026-12-08).
- **Phase 4.0b accepted (2026-12-08).** Object-id finding: normal captures always store a canonical id; null,
  non-canonical or inferred ids only via legacy saves (backup-code restore) and test-only paths; legacy handling deferred
  to Phase 6 (D-033).
- **Phase 4A accepted (2026-12-08)**; tie order fixed by D-035 (mirror matches 69–98 % team A → 48–53 %).
- **Phase 4B — effects, statuses, Chain Capacity: implemented, waiting for the owner gate.** Owner review items: the
  exact formula/rounding/allocation (`docs/pve/ENGINE.md` §7), 18 flagged interpretations (§15) and 7 questions (§16).
  Outstanding verifications (D-037): complete release-package check, determinism on the phone.
- **Next:** owner gate for 4B → 4E-1 early playable phone lab → 4C → 4D → 4E-2 → 4F. Each stage ends with tests,
  journal, checkpoint and an owner gate.
- **Needs approval:** starting 4E-1; any change to other branches (incl. the default branch's `CLAUDE.md` and
  `pages.yml`); any merge, release, tag, deployment or recovery-point promotion.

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

