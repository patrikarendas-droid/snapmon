# SNAPMON development journal

The durable hand-off between development sessions. A session does **not** remember earlier conversations: this
journal, the other docs and the Git history are the memory. **At startup read only `## Current state`** (and the
newest log entries if the task needs them); `CLAUDE.md` explains how to fetch it from the authority branch.
Older history is in volumes under `docs/history/`; the project reference (overview, requirements, releases, issues,
testing, technical decisions) is in `docs/project/`. Detailed specifications live in the linked docs, not here.

## Current state

*Updated 2026-12-08 (Phase 4.0a finalized). This journal lives only on the authority branch `project-context`.*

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
  (Combat Laboratory Spec v1.0 + PvE Identity Assignments v1.0 JSON, 2,308 objects) was approved 2026-12-08. Claude's
  plan v0.1 was accepted with the owner's response v1.2, which answers all 25 open questions (including the changed
  Second Wind rule). Those files are not in the repository yet; they are committed in 4.0b. **No engine code exists.**
  Existing hunting combat stays mechanically unchanged and separate from PvE.
- **Phase 4.0a — documentation infrastructure: done, published.** `project-context` is the authority (orientation
  version 2026-12-08.2). `feature/android-combat-lab` keeps the bootstrap `CLAUDE.md` + subsystem docs, with pointers
  instead of orientation copies. The production/default branch is deliberately unchanged (owner decision 2026-12-08).
- **Next:** owner reviews the published infrastructure and writes the ChatGPT-to-Claude prompt template → 4.0b (record
  decisions, import spec + identity JSON verbatim, validator, read-only object-ID investigation) → 4A foundation → 4B
  primitives + Chain Capacity → 4E-1 phone lab → 4C → 4D → 4E-2 → 4F. Each stage ends with tests, journal, checkpoint
  and an owner gate.
- **Needs approval:** starting 4.0b; any change to other branches (incl. the default branch's `CLAUDE.md` and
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

