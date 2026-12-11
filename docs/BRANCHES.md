# SNAPMON – branch directory, authority and recovery points

**Orientation version:** 2026-12-08.2 (must match `CLAUDE.md`) · Verified 2026-12-08 with `git ls-remote` / `git merge-base`.
**Authority:** `project-context` — **PUBLISHED** (docs-only orphan branch; this file is its branch directory).

## Active work (read this first)

| | |
|---|---|
| **Active workstream** | PvE Combat Laboratory — Phase **4C-A1…A7 implemented 2026-12-11** (D-082–D-084; engine 0.19.0-4C, profile p0@0.5.0, dev-only; 0 of 166 registry definitions implemented); **stopped at the owner cap checkpoint** |
| **Target branch** | `feature/android-combat-lab` (created 2026-12-08 from `feature/android-village-lab` @ `aaec121`) |
| **Documentation authority** | `project-context` (journal, branch directory, project reference, history, doc tools) |
| **Paused (not abandoned)** | Village Laboratory — `feature/android-village-lab` @ `aaec121` |
| **Game code baseline** | build 22 code (`0681beb`); everything after it is docs or dev-only labs (Village Lab, PvE engine `src/pve/`, phone Combat Lab `src/combat-lab/`) |
| **Primary recovery point** | build 22 · tag `android-dev-b22` · commit `0681beb` · versionCode 1022 (owner-verified 2026-11-27); CI drill source |
| **Combat-development milestone** | build 43 · tag `android-dev-b43` · commit `4a1b514` · versionCode 1043 (owner-verified 2026-12-11); NOT primary, not the drill |
| **Next gate** | Owner cap decision (Poison / Bleed / Shock), Q2, Q13, provisional eligibility rows, V01 interpretation, and authorization of 4C-B / 4C-C (`docs/pve/reports/CHECKPOINT_4C_A_2026-12-11.md` on the target branch) |

## Branch directory

"Recorded head" is checked by `node docs/tools/check-orientation.js --remote`; `moves` = expected to advance.

| Branch | Role | Recorded head | Push triggers | Who may push |
|---|---|---|---|---|
| `project-context` | Documentation authority: `CLAUDE.md` + `docs/` orientation files only; orphan, no `.github/` | moves | nothing (no workflow files; no filter matches) | tasks that authorize `project-context` |
| `feature/android-combat-lab` | PvE Combat Lab (Phase 4); development target; keeps bootstrap `CLAUDE.md` + subsystem docs, pointers instead of orientation copies | moves | `android-apk.yml` if `src/`, `tools/`, `tests/`, `content/`… change (docs-only: none) | tasks that authorize it |
| `feature/android-village-lab` | Village Lab experiment (renderers A/B/C); paused; build 26 CI-green, NOT a recovery point | `aaec121` | `android-apk.yml` (path filter) | only with approval |
| `ccr-6eaf78d0-vj87lh` | Former Android development line; build 22 code + recovery docs; frozen | `b4033d2` | `android-apk.yml` (path filter) | only with approval |
| `claude/snapmon-game-dev-7o667u` | Production = **default branch**; Pages serves the catalogue-only site; its `CLAUDE.md`/journal are website-era (left unchanged by owner decision 2026-12-08) | `5d9e1af` | `pages.yml` on **any** push = website deploy | only with explicit approval |
| `ccr-*`, `claude/new-session-*` | Harness session branches | never authoritative (`ccr-cb146870-2azjz7` = old copy of production) | depends on name | assigned session only |
| `feature/v0.*`, other `feature/*`, `content/*`, `claude/*-v05*`/`*-v060` | Historical feature branches, all merged into production (checked 2026-12-08) | — | `lab.yml` on `feature/**` engine paths | do not use |

Ancestry (2026-12-08): `ccr-6eaf78d0-vj87lh` ⊂ `feature/android-village-lab` ⊂ `feature/android-combat-lab`. Production
has 2 commits not on the Android line (`49d9004`, `5d9e1af`); their code/workflow files are identical on the Android
line, only `docs/DEVELOPMENT_JOURNAL.md`, `docs/RELEASING.md` and `tools/android/recovery-points.json` differ (older
variants on production; the journal variant is preserved in `docs/history/`).

## Tags and recovery points

- Website releases: `v0.2.0` … `v0.6.0` (`docs/project/RELEASE_HISTORY.md`); v0.6.0 is the live catalogue-era release.
- Android milestones (public pre-releases): `android-dev-b22` (PRIMARY), `android-dev-b43` (combat-development
  milestone, 2026-12-11), `android-dev-b15` (historical).
- Owner-verified builds: `tools/android/recovery-points.json` on the Android line; procedure: `docs/RECOVERY.md`.
  Lab builds are never recovery points unless the owner verifies and approves them.

## CI behaviour (workflow files on the Android line)

| Workflow | Trigger | Effect |
|---|---|---|
| `android-apk.yml` | push to `feature/android-**` or `ccr-6eaf78d0-vj87lh` touching `android-app/ src/ catalogue/ content/ tools/ tests/ lab/ index.html icon.svg THIRD_PARTY_NOTICES.md` or the two Android workflows; manual | fast suite → signed debug APK → emulator test. Never deploys. |
| `pages.yml` | any push to `main`, `master`, `claude/snapmon-game-dev-7o667u`; manual | deploys the catalogue-only website |
| `lab.yml` | push to `feature/**` touching recognition/lab files; manual | real-model recognition lab |
| `android-milestone.yml`, `tag-release.yml` | manual only (run from the default branch) | milestone verify/publish; website tags |

## Subsystem and workstream docs

Read with `git show refs/remotes/origin/<ref>:<path>` after `git fetch origin +refs/heads/<ref>:refs/remotes/origin/<ref>`.
Every path below is verified by `node docs/tools/check-orientation.js --remote`; rows marked *planned* are not checked yet.

| Subsystem | Ref | Paths |
|---|---|---|
| Project reference | `project-context` | `docs/project/OVERVIEW.md` `docs/project/RELEASE_HISTORY.md` `docs/project/ISSUES.md` `docs/project/TESTING.md` `docs/project/TECHNICAL_DECISIONS.md` |
| Journal history, migration audit | `project-context` | `docs/history/JOURNAL_VOL1_2026-10-28_to_2026-11-30.md` `docs/history/PRESERVATION_AUDIT_4.0a.md` |
| Overview for humans | `feature/android-combat-lab` | `README.md` |
| Android app, recovery | `feature/android-combat-lab` | `docs/ANDROID.md` `docs/RECOVERY.md` `docs/milestones/NEXT-MILESTONE.md` `tools/android/recovery-points.json` |
| Recognition | `feature/android-combat-lab` | `docs/RECOGNITION.md` |
| Catalogue website | `feature/android-combat-lab` | `docs/CATALOGUE.md` |
| Curated writing | `feature/android-combat-lab` | `docs/CONTENT_WRITING_GUIDE.md` `docs/SNAPMON_WRITING_BIBLE.md` `docs/review/COVERAGE.md` |
| Website releases (legacy) | `claude/snapmon-game-dev-7o667u` | `docs/RELEASING.md` |
| Village Lab | `feature/android-village-lab` | `docs/village-lab/TECHNICAL_AUDIT.md` `docs/village-lab/PROTOTYPE_REPORT.md` |
| PvE Combat Lab | `feature/android-combat-lab` | `docs/pve/README.md` `docs/pve/SPEC.md` `docs/pve/DECISIONS.md` `docs/pve/ENGINE.md` `docs/pve/LAB.md` `docs/pve/OBJECT_ID_INVESTIGATION.md` `docs/pve/FUTURE_AI_AND_INTENTIONS.md` `docs/pve/reports/CADENCE_OPTION_C_2026-12-10.md` `docs/pve/reports/TIE_ORDER_BIAS_2026-12-08.md` `docs/pve/reports/DIAGNOSTICS_4B_2026-12-08.md` `docs/pve/reports/TIE_PRIORITY_SEEDED_2026-12-09.md` `src/pve/battle.js` `src/pve/effects.js` `src/pve/chain.js` `content/pve/profiles/p0.json` `tools/pve/sim.js` `tools/pve/diagnostics.js` `tests/pve-engine.js` `tests/pve-effects.js` `tests/pve-chain.js` `tests/pve-turns.js` `src/combat-lab/model.js` `src/combat-lab/host.js` `tests/combat-lab.js` `tests/e2e-combat-lab.js` `docs/pve/sources/SOURCES.json` `content/pve/identity/SnapMon_PvE_Identity_Assignments_v1.0.json` `content/pve/identity/manifest.json` `tools/pve/validate-identity.js` `tools/pve/object-id-probe.js` `tests/pve-identity.js` `tests/pve-spec.js` |

## Authority and synchronization

- `project-context` holds the only journal and branch directory. Development branches keep the bootstrap `CLAUDE.md`
  (a byte-identical copy of the authority's) and their subsystem docs. Their `docs/DEVELOPMENT_JOURNAL.md` and
  `docs/BRANCHES.md` are short pointers to the authority.
- Writes follow `CLAUDE.md` §3 (authorization model) and §4 (end-of-work procedure): fetch with an explicit refspec,
  use a detached worktree, run the checks, push with an explicit refspec, verify with `git ls-remote`. One writer at a
  time. A rejected push → fetch + merge, never force.
- Published 2026-12-08 as an import commit (files byte-identical to `feature/android-combat-lab` @ `a4ebe41`) plus a
  finalization commit. Record: `docs/history/PRESERVATION_AUDIT_4.0a.md`.

## Registering a new branch, workstream or subsystem

1. The owner approves the branch name and base. Verify the base with `git ls-remote` and `git merge-base`.
2. Add a row to "Branch directory": role, recorded head (`moves` if active), push triggers (check the workflow
   filters), who may push. If it becomes the active workstream, update "Active work" (target branch, next gate).
3. Keep the subsystem's spec and decision log on its development branch under `docs/<subsystem>/`. Add a row to
   "Subsystem and workstream docs" with the exact ref and every path. Do not copy long specs into orientation files.
4. When a branch is paused, frozen or merged, replace `moves` with its head and update its role.
5. Run `node docs/tools/check-orientation.js --remote` (all refs and paths resolve, recorded heads match). Bump
   "Orientation version" only together with a `CLAUDE.md` change. Log the change in the journal.
