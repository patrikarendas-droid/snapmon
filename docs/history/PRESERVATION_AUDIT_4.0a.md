# Phase 4.0a – documentation preservation audit and authority publication proposal

2026-12-08 · Branch `feature/android-combat-lab` (created from `feature/android-village-lab` @ `aaec121`). Docs only.
Re-run the evidence at any time: `node docs/tools/verify-preservation.js` and `node docs/tools/check-orientation.js`.

## 1. Originals (all remain recoverable in Git; nothing was deleted from any other branch)

| Original | Ref | Blob | Size |
|---|---|---|---|
| `docs/DEVELOPMENT_JOURNAL.md` (Android line, newest) | `feature/android-village-lab` @ `aaec121` | `abca9eb634de4ece250d3222bef1d3b9eae3cec7` | 980 lines, 100,906 bytes |
| `docs/DEVELOPMENT_JOURNAL.md` (production variant, older) | `claude/snapmon-game-dev-7o667u` @ `5d9e1af` | `fc4169b1a744f0f5606dccfecdffb2bb67336a79` | 530 lines |
| `CLAUDE.md` (Android line, newest) | `feature/android-village-lab` @ `aaec121` | `58dfad49b1f6cc789932ef24ed6e52d8ae6774bd` | 5,145 bytes |
| `CLAUDE.md` (production/default branch, website era) | `claude/snapmon-game-dev-7o667u` @ `5d9e1af` | `10697cf670702a2f38c19c5b74830689b971f231` | 2,347 bytes |

Read any of them with `git cat-file -p <blob>` or `git show <ref>:<path>`. The two Android-line blobs are the ones
the owner's spec v1.0 recorded on 2026-12-08 (CLAUDE.md `58dfad4…`, journal `abca9eb…`).

## 2. Method: a lossless move, not a rewrite

- **Journal:** the 980 lines were split into 9 blocks along the original section boundaries (the header plus the 10
  sections; §1+§2 and §5+§6 each form one block). Each block was copied
  **byte-for-byte** (by a script, not retyped) into exactly one new file. New text (file headers, status notes, the new
  `Current state` and `Log`) was added only **between** blocks, never inside one.
- **Production journal variant:** its 14 non-empty lines that occur nowhere in the Android-line journal are appended
  verbatim, with their original line numbers, to the history volume. Its other lines are identical to Android-line lines.
- **CLAUDE.md files:** every sentence of both old files is either still present word for word in the new `CLAUDE.md` /
  `docs/BRANCHES.md`, or listed in `docs/history/preservation-map-4.0a.json` as superseded, with the reason and where
  its still-valid content now lives.
- `docs/tools/verify-preservation.js` checks all of this mechanically from the original Git blobs (section 3).

## 3. Results (verify-preservation.js, 2026-12-08)

| Check | Result |
|---|---|
| Blocks partition the original journal (no gap, no overlap) | ok — lines 1–980 |
| Each block verbatim and contiguous in its target | ok — 9/9 blocks |
| Every non-empty original line present at least as often as in the original | ok — 916 distinct lines |
| Production-only journal lines kept verbatim | ok — 14/14 |
| Android-line CLAUDE.md sentences | ok — 37: 34 verbatim, 3 superseded with reason |
| Production CLAUDE.md sentences | ok — 22: 14 verbatim, 8 superseded with reason |

**Further verification (2026-12-08):** commit `942ec73` pushed to `feature/android-combat-lab` (the harness allowed the
push to this non-`ccr-*` branch); the GitHub Actions API listed **0 workflow runs** for the branch (docs-only paths).
Fast logic suite `tools/android/run-tests.sh logic`: exit 0 (incl. `rules-trace`, `save-compat` against 10 older
versions, `android-packaging`, `village-lab-model`); the browser part was not run (docs-only change).
**Stale-checkout demonstration:** a fresh `git clone --depth 1` of the repository lands on the default branch
`claude/snapmon-game-dev-7o667u` @ `5d9e1af` with the website-era CLAUDE.md. The read-only lookup from `CLAUDE.md` §1
(`git fetch origin project-context` → fails, not published → `git fetch origin feature/android-combat-lab`, then
`git show FETCH_HEAD:…`) printed the orientation version, the active work table and `## Current state`; afterwards the
clone was still on its branch with a clean worktree.

## 4. Where each part went

| Original part | New location | Status |
|---|---|---|
| Journal header (lines 1–13) | `docs/history/JOURNAL_VOL1_2026-10-28_to_2026-11-30.md` | history; replaced by the new journal header |
| §1 Project overview, §2 Non-negotiable requirements (14–62) | `docs/project/OVERVIEW.md` | living reference; the website-era "Releases" bullet is flagged as historical in the file header |
| §3 Release history (63–90) | `docs/project/RELEASE_HISTORY.md` | living reference |
| §4 Current state and next priorities (91–646) | history volume | history (dated entries up to 2026-11-30); the facts still current are summarized in the new `## Current state` |
| §5 Open issues, §6 Resolved issues (647–712) | `docs/project/ISSUES.md` | living reference |
| §7 Testing (713–731) | `docs/project/TESTING.md` | living reference; the first bullet is flagged website-era |
| §8 Technical decisions (732–794) | `docs/project/TECHNICAL_DECISIONS.md` | living reference |
| §9 How to keep this journal (795–802) | `docs/DEVELOPMENT_JOURNAL.md` (end) | still valid; first bullet superseded by `CLAUDE.md` "Session start" (noted) |
| §10 Earlier stages (803–980) | history volume | history |
| Production journal variant, 14 unique lines | history volume, appendix | history (older wordings + the 2026-11-25 website note) |
| CLAUDE.md rules 3, 4, 8, 6, 7 (Android line) | `CLAUDE.md` §2 rules 1–7 | verbatim, except "(currently `ccr-6eaf78d0-vj87lh`)" → "the target branch named in `docs/BRANCHES.md`" |
| CLAUDE.md rules 1, 2 (session start / after work) | `CLAUDE.md` §1 and §3 | superseded by the new procedure; still-valid parts kept (`git log --oneline -15`, `git tag`, "Keep it concise; facts only; never secrets or personal data.") |
| CLAUDE.md rule 5 (detailed specs) | `CLAUDE.md` §4 | verbatim |
| Production CLAUDE.md (website-era workflow) | not carried over | superseded 2026-11-24/25; reasons in the map; remains on production and in Git |

**New content** (not migrated, written in 4.0a): `CLAUDE.md` §1, §3, §4 and rule 8 (taken from the owner's approved
working rules), `docs/BRANCHES.md`, the journal header, `## Current state`, `## Log`, `## History volumes`, the
status notes in `docs/project/` file headers, and `docs/tools/`.

**Not migrated (deliberately unchanged):** `README.md`, `docs/ANDROID.md`, `docs/RECOVERY.md`, `docs/RECOGNITION.md`,
`docs/CATALOGUE.md`, `docs/RELEASING.md`, curated-writing docs, `docs/village-lab/`, `docs/milestones/`. These are
subsystem specs and stay with their code. Known divergence, recorded and not resolved here: `docs/RELEASING.md` and
`tools/android/recovery-points.json` differ between production and the Android line, with the newer versions on the
Android line.

## 5. Authority publication proposal (NOT executed; needs owner approval)

**Why a separate branch.** One stable, workstream-independent name (`project-context`) for all sessions. It is an orphan
branch with only `CLAUDE.md` + `docs/`: no `.github/` (so no workflow can ever run from it), and no workflow branch
filter matches its name (`pages.yml`: main/master/production; `android-apk.yml`: `feature/android-**` +
`ccr-6eaf78d0-vj87lh`; `lab.yml`: `feature/**`). Checked 2026-12-08: the repository has no rulesets and no protected
branches, and the owner account has push/admin rights. Whether a session's harness allows the push is only known when
that session tries; this session's harness assigned `ccr-cb146870-2azjz7`, so `project-context` needs explicit
authorization in the task.

**Commands** (from a checkout where the approved commit `<C>` of `feature/android-combat-lab` exists):
```
git fetch origin feature/android-combat-lab
git worktree add --detach ../pc-publish <C> && cd ../pc-publish
git switch --orphan project-context
git checkout <C> -- CLAUDE.md docs/BRANCHES.md docs/DEVELOPMENT_JOURNAL.md docs/project docs/history docs/tools
#   edit CLAUDE.md + docs/BRANCHES.md: "STATUS: PENDING" -> "STATUS: PUBLISHED", bump "Orientation version" (.2)
node docs/tools/check-orientation.js && node docs/tools/verify-preservation.js
git add -A && git commit -m "project-context: docs-only orientation authority (from feature/android-combat-lab <C>)"
git push -u origin project-context
git ls-remote origin refs/heads/project-context      # verify; then demonstrate a read-only lookup from another checkout
```
CI impact: none (no workflow files on the branch, no matching filter). Rollback: delete the branch (needs approval);
history on other branches is unaffected.

**Follow-up after publication (also requires approval):**
1. On `feature/android-combat-lab`: set status PUBLISHED, and either (a) keep only `CLAUDE.md` + subsystem docs and
   replace the orientation files with one-line pointers to `project-context` (recommended: no duplicate journal), or
   (b) keep identical copies refreshed at each milestone.
2. Writing rule: fetch `project-context` first, append, push. A rejected push → `git fetch` + merge (never force). One
   writer at a time; journal entries are append-only, so conflicts stay trivial.
3. Default branch (production): sessions often start there, and its `CLAUDE.md` is website-era. Updating it to the
   bootstrap would fix stale starts at the root, but any push there runs `pages.yml` (a website redeploy, no path
   filter). Options: approve one CLAUDE.md-only commit and its redeploy; or add `paths-ignore` to `pages.yml` first
   (a workflow change on production); or leave it and rely on the ChatGPT prompt template. Owner decision.

## 6. Limitations

- Token figures are estimates (chars/4); no tokenizer is available offline.
- `verify-preservation.js` needs the original blobs. In a clone of `project-context` alone, first run
  `git fetch origin feature/android-village-lab claude/snapmon-game-dev-7o667u`.
- Branches other than `feature/android-combat-lab` still carry the old `CLAUDE.md`/journal. A session that starts
  there sees no pointer; the prompt template is the fallback until approved bootstrap updates exist.
- The history volume keeps old "current"/"next" wording as history. Its header says so, and the authoritative current
  state is only `## Current state`.

## 7. Publication and finalization (2026-12-08, owner-approved)

Correction to sections 2–3 above (first written 2026-12-08): the journal was moved as **9 blocks** (header + 10 sections;
§1+§2 and §5+§6 each one block), not 10. Sections 2–3 were corrected before publication; the mapping file always had 9.

| Step | Ref / commit | Evidence |
|---|---|---|
| Import (orphan, files byte-identical to `a4ebe41`) | `project-context` `9722e01` | `git diff a4ebe41 9722e01 -- <13 files>` empty |
| Publish: version 2026-12-08.2, PUBLISHED, `orient.sh`, authorization model, end-of-work procedure, `--remote` checks, rules guard, fixed baseline | `project-context` `8859118` | §2 permanent rules byte-identical to `a4ebe41` |
| Pointers on the development branch; bootstrap `CLAUDE.md` synced | `feature/android-combat-lab` `6bc1d43` | `--remote`: CLAUDE.md byte-identical |
| Tool fixes found by the first `--remote` run (CI table parsed as branch rows; `pipefail`) | `project-context` `1cc5f55` | 30/30 remote checks ok |

- **Permissions/CI:** both pushes accepted by the cloud harness (explicit refspecs; `git ls-remote` = local HEAD each time).
  GitHub Actions: 0 runs for `project-context` and for `feature/android-combat-lab`; the last runs anywhere are from
  2026-11-30 (village lab). Untouched: `feature/android-village-lab` `aaec121`, `ccr-6eaf78d0-vj87lh` `b4033d2`,
  production `5d9e1af`, all 48 tag refs.
- **`check-orientation.js --remote`:** versions/status consistent; authority tree = 16 orientation files only; 38/38
  baseline rule sentences present; every branch in the directory fetched exactly and recorded heads equal origin; all
  subsystem paths resolve on their refs (20 paths, 9 rows; PvE row planned); all 20 code/subsystem paths named in
  `CLAUDE.md` resolve on the target branch; bootstrap copy identical. Startup reading ≈ 4.6k tokens (chars/4):
  CLAUDE.md ≈ 3.1k (complete rules + authorization + procedures, by owner decision), BRANCHES slice ≈ 0.8k, current
  state ≈ 0.7k.
- **Startup demonstration** (fresh `git clone --depth 1` → default branch `claude/snapmon-game-dev-7o667u` @ `5d9e1af`,
  website-era CLAUDE.md): the `CLAUDE.md` §1 command printed checkout, authority `1cc5f55` / 2026-12-08.2 PUBLISHED,
  "local CLAUDE.md: no version line -> STALE", target `feature/android-combat-lab` @ `6bc1d43` with its log, the note
  that the checkout is not the target, the branch directory slice and current state, then `ORIENTATION OK` (exit 0).
  The clone was unchanged afterwards.
- **Failure handling** (exit 1 each): missing authority branch → "does not exist on origin"; origin URL unreachable →
  "cannot reach origin (git ls-remote failed)"; a branch without orientation files → "authority file missing"; a local
  fixture repository whose `project-context` is the old PENDING version → "authority status is not PUBLISHED". The
  stale-ref and failed-fetch branches of the script are code-reviewed, not reproduced (they need a server that answers
  `ls-remote` but not `fetch`). Observed: with this git version a failed fetch clears `FETCH_HEAD`; the old procedure's
  real weakness was its `||` fallback to a second branch.
- **Fixed-baseline audit:** in a clone of `project-context` alone, `verify-preservation.js` first stops with the exact
  fetch command (exit 2), and after it passes against baseline `9722e01` (a4ebe41 is not in that clone). A simulated
  edit of a living document does not affect the fixed-baseline check.
- **Maintenance procedure exercised:** the tool fix (`1cc5f55`) and this record were published with `CLAUDE.md` §4 step 2
  (explicit-refspec fetch, detached worktree, checks, explicit-refspec push, `ls-remote` verification).
