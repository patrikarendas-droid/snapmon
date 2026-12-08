# SNAPMON – branch directory, authority and recovery points

**Orientation version:** 2026-12-08.1 (must match `CLAUDE.md`) · Verified: 2026-12-08 from `git ls-remote` / `git merge-base`.
**Authority:** `project-context` — **PENDING, not published.** Interim authority: `feature/android-combat-lab`.

## Active work (read this first)

| | |
|---|---|
| **Active workstream** | PvE Combat Laboratory — Phase **4.0a** (documentation infrastructure) done, waiting for owner review |
| **Target branch** | `feature/android-combat-lab` (created 2026-12-08 from `feature/android-village-lab` @ `aaec121`) |
| **Paused (not abandoned)** | Village Laboratory — `feature/android-village-lab` @ `aaec121` |
| **Game code baseline** | build 22 code (`0681beb`); everything after it is docs or dev-only labs |
| **Primary recovery point** | build 22 · tag `android-dev-b22` · commit `0681beb` · versionCode 1022 (owner-verified 2026-11-27) |
| **Next gate** | Owner reviews 4.0a → approves `project-context` publication → 4.0b (decisions/data intake) |

## Branch directory

| Branch | Role | Status / head | Push triggers | Who may push |
|---|---|---|---|---|
| `project-context` | Proposed docs-only authority (`CLAUDE.md` + `docs/`), orphan, no workflows | **Not created** | nothing (no workflow matches) | only with approval (see below) |
| `feature/android-combat-lab` | PvE Combat Lab (Phase 4) | active; base `aaec121` | `android-apk.yml` if `src/`, `tools/`, `tests/`, `content/`… change (docs-only: none) | sessions authorized for it |
| `feature/android-village-lab` | Village Lab experiment (renderers A/B/C) | paused @ `aaec121`; build 26 CI-green, NOT a recovery point | `android-apk.yml` (path filter) | only with approval |
| `ccr-6eaf78d0-vj87lh` | Former Android development line; build 22 code + recovery docs | frozen @ `b4033d2` (ancestor of both labs) | `android-apk.yml` (path filter) | only with approval |
| `claude/snapmon-game-dev-7o667u` | Production = **default branch**; Pages serves the catalogue-only site | @ `5d9e1af` (v0.6.0 + catalogue-only site) | `pages.yml` on **any** push = website deploy | only with explicit approval |
| `ccr-*`, `claude/new-session-*` | Harness session branches | never authoritative; `ccr-cb146870-2azjz7` = old copy of production | depends on name | assigned session only |
| `feature/v0.*`, `feature/*` (others), `content/*`, `claude/*-v05*/v060` | Historical feature branches | all merged into production (checked 2026-12-08) | `lab.yml` on `feature/**` engine paths | do not use |

Ancestry (2026-12-08): `ccr-6eaf78d0-vj87lh` ⊂ `feature/android-village-lab` ⊂ `feature/android-combat-lab`. Production
has 2 commits not on the Android line (`49d9004`, `5d9e1af`); their code/workflow files are identical on the Android
line, only `docs/DEVELOPMENT_JOURNAL.md`, `docs/RELEASING.md` and `tools/android/recovery-points.json` differ (older
variants on production; the journal variant is preserved in `docs/history/`).

## Tags and recovery points

- Website releases: `v0.2.0` … `v0.6.0` (`docs/project/RELEASE_HISTORY.md`); v0.6.0 is the live catalogue-era release.
- Android milestones (public pre-releases): `android-dev-b22` (PRIMARY), `android-dev-b15` (historical).
- Owner-verified builds: `tools/android/recovery-points.json` on the Android line; procedure: `docs/RECOVERY.md`.
  Lab builds are never recovery points unless the owner verifies and approves them.

## CI behaviour (workflow files on the Android line)

| Workflow | Trigger | Effect |
|---|---|---|
| `android-apk.yml` | push to `feature/android-**` or `ccr-6eaf78d0-vj87lh` touching `android-app/ src/ catalogue/ content/ tools/ tests/ lab/ index.html icon.svg THIRD_PARTY_NOTICES.md` or the two Android workflows; manual | fast suite → signed debug APK → emulator test. Never deploys. |
| `pages.yml` | any push to `main`, `master`, `claude/snapmon-game-dev-7o667u`; manual | deploys the catalogue-only website |
| `lab.yml` | push to `feature/**` touching recognition/lab files; manual | real-model recognition lab |
| `android-milestone.yml`, `tag-release.yml` | manual only (run from the default branch) | milestone verify/publish; website tags |

## Subsystem and workstream docs (`ref:path`, read with `git show origin/<ref>:<path>`)

| Subsystem | Docs | Ref |
|---|---|---|
| Project reference | `docs/project/*.md` | authority |
| Android app, recovery | `docs/ANDROID.md`, `docs/RECOVERY.md`, `docs/milestones/` | Android line |
| Recognition | `docs/RECOGNITION.md` | Android line |
| Catalogue website | `docs/CATALOGUE.md` | Android line / production |
| Curated writing | `docs/CONTENT_WRITING_GUIDE.md`, `docs/SNAPMON_WRITING_BIBLE.md`, `docs/review/COVERAGE.md` | Android line |
| Website releases (legacy) | `docs/RELEASING.md` | production (Android-line copy differs slightly) |
| Village Lab | `docs/village-lab/TECHNICAL_AUDIT.md`, `docs/village-lab/PROTOTYPE_REPORT.md` | `feature/android-village-lab` |
| PvE Combat Lab | spec, decisions, identity data: **to be committed in 4.0b** (planned `docs/pve/`, `content/pve/`) | `feature/android-combat-lab` |

## Authority and synchronization

- **Proposal (needs owner approval):** create `project-context` as an orphan branch that holds only `CLAUDE.md` and
  `docs/` orientation files (`docs/BRANCHES.md`, `docs/DEVELOPMENT_JOURNAL.md`, `docs/project/`, `docs/history/`,
  `docs/tools/`). No `.github/`, so no workflow can ever run on it, and no workflow's branch filter matches its name.
  Commands, checks and follow-up steps: `docs/history/PRESERVATION_AUDIT_4.0a.md` → "Publication proposal".
- After publication, code branches keep the bootstrap `CLAUDE.md` and their subsystem docs. Orientation updates are
  committed to `project-context` (fetch first; append-only journal; one writer at a time). Code commits stay on the
  workstream branch.
- **Until then:** these files live on `feature/android-combat-lab` only. Other branches still carry the old
  `CLAUDE.md` and journal; changing them (including the default branch) needs separate approval.

## Registering a new branch, workstream or subsystem

1. Owner approves the branch name and base; verify the base with `git ls-remote` and `git merge-base`.
2. Add a row to "Branch directory" (role, base, push triggers, who may push). If it becomes the active workstream,
   update "Active work".
3. Put the subsystem's spec and decision log on its own branch, under `docs/<subsystem>/`, and add a row to
   "Subsystem and workstream docs". Do not copy long specs into orientation files.
4. Bump "Orientation version" (here and in `CLAUDE.md`) only when the startup procedure or the authority changes.
5. Log the change in the journal; publish via "Authority and synchronization".
