# SNAPMON – orientation and permanent rules for Claude Code sessions

**Orientation version:** 2026-12-08.2 · **Authority:** branch `project-context` — **STATUS: PUBLISHED (2026-12-08).**
Repository: `patrikarendas-droid/snapmon`. Orientation files (`docs/BRANCHES.md`, `docs/DEVELOPMENT_JOURNAL.md`,
`docs/project/`, `docs/history/`, `docs/tools/`) live on the authority; code and subsystem specs on the development branch.

This file is loaded from whatever branch the session starts on, so it can be stale. The starting checkout, the default
branch, a `ccr-*` session branch, auto memory and earlier conversations are **never** proof of the current state.

## 1. Session start (read-only; ≈1.5k tokens beyond this file)

1. Run the read-only orientation script **from the authority** (it never merges, resets, stashes or switches):
   ```
   git fetch origin +refs/heads/project-context:refs/remotes/origin/project-context \
     && git show refs/remotes/origin/project-context:docs/tools/orient.sh | bash
   ```
   It prints the checkout (branch, HEAD, worktree), verifies that the fetched authority equals `git ls-remote`, checks
   that its status is PUBLISHED and its files exist, compares its orientation version with the local `CLAUDE.md`,
   fetches and verifies the target branch, and prints `docs/BRANCHES.md` up to "Tags" and the journal's
   `## Current state`. It ends with `ORIENTATION OK` or `ORIENTATION FAILED: <reason>` (exit code 1).
   Manual equivalent: the same fetch, then `git ls-remote origin refs/heads/project-context` must equal
   `git rev-parse refs/remotes/origin/project-context`, then `git show refs/remotes/origin/project-context:<file>`.
   Always fetch with that explicit refspec: `FETCH_HEAD` or an old `origin/…` ref can silently hold an older state.
2. **Failure handling:** if the fetch fails, the refs differ, the status is not PUBLISHED, a file is missing, or the
   target branch cannot be verified, STOP: report the exact message and ask. Do not fall back to the local checkout, the
   production/default branch, a `ccr-*` branch, memory or an earlier conversation. If the local `CLAUDE.md` version
   differs from the authority's, the authority's `CLAUDE.md` wins; read it in full
   (`git show refs/remotes/origin/project-context:CLAUDE.md`).
3. Compare the checkout with the target branch in `docs/BRANCHES.md`. If they differ, report it and propose a safe
   correction. Only switch or branch if the task authorizes that exact operation. `git log --oneline -15 <target>` and
   `git tag` show what changed recently.
4. Read only what the task needs: the subsystem docs listed in `docs/BRANCHES.md` (`git show origin/<ref>:<path>`),
   recent log entries and the code/tests themselves. Git/CI = implementation state; owner-approved specs = design
   authority; report conflicts. Older history: `docs/history/` (never required at startup).
5. Report orientation in a few lines: repo, branch/HEAD, authority commit + version, target branch, active priority,
   latest verified recovery point, mismatches. Recheck branch/HEAD/worktree before edits, commits and pushes and after
   context compaction. Follow-up prompts: reread only changed or relevant sections.

## 2. Permanent rules

1. **Android is the ONLY supported playable platform** (decided 2026-11-24; iOS maybe far later). There are no Chrome
   game releases, no duty to keep the public browser game up to date and no Chrome feature parity. If the best
   implementation of a feature needs an Android capability that cannot work in Chrome, build the Android version; do
   not add a browser fallback or weaken it for the old browser game. Keep the shared JavaScript (`src/`): the APK's
   WebView and the developer catalogue run it — do not delete files because of their names.
2. **Workflow:** work on the target branch named in `docs/BRANCHES.md` → push → the *Android debug APK* workflow
   (`.github/workflows/android-apk.yml`) runs the fast suite (`tools/android/run-tests.sh`), builds the signed APK
   (versionCode = 1000 + run number) and runs the emulator test → the owner installs it as an update.
   Merging into the Pages branch `claude/snapmon-game-dev-7o667u` is NOT a step for producing an APK; it changes the
   live website and needs the owner's explicit approval, like Pages/website deployments, Firebase/domain changes,
   publishing a release/tag or a milestone (`docs/RECOVERY.md`). Never force-push or rewrite history; never move tags.
3. **Do not break:** live-camera-only hunting (no gallery, no typed objects), the single standard Hybrid recogniser,
   TinyCLIP on single-thread WASM for everyone, manual confirmation (no countdown), save compatibility (additive
   changes; `tests/save-compat.js` loads today's save with older verified builds and back), game balance
   (`tests/rules-trace.js`), CAMERA as the only Android permission (no INTERNET), the package id
   `io.github.patrikarendas.snapmon.dev`, its stable signing (`ANDROID_DEV_SIGNING_SEED`, never change or expose it),
   a growing versionCode (every build must install as an UPDATE). Never reset, clear or uninstall on the owner's phone.
4. **Tests:** keep the fast suite broad. Tests protect the Android game, not browser parity; when an Android-only
   feature invalidates a browser-level test, replace it at the right layer (unit / mocked bridge
   `tests/e2e-android-web.js` / emulator `tools/android/emulator-smoke.js`) — never silently delete or weaken it
   (`tests/android-packaging.js` fails if a test file stops running). Real-phone checks stay manual (camera, speed,
   heat, device quirks); never call a CI-green build phone-verified.
5. **Recovery and archives** (`docs/RECOVERY.md`, `tools/android/recovery-points.json`): rollback = a NEW build with
   old code and a higher versionCode installed as an update, after a fresh backup code — never uninstall first. Add a
   build to `recovery-points.json` only after the owner verified it on the phone. Milestone pre-releases are public
   and need the owner's approval of that exact build; they archive the original CI APK, never a rebuild.
6. **Curated monster writing** (names, flavour text, move names) is **live for all 2,308 objects since v0.5.0**. Source:
   human-readable JSON in `content/curated/` keyed by object id → rarity / move slot; the game reads only the generated
   `src/curated-data.js`. Corrections are single fields, each approved by the developer, via "Correcting live writing"
   in `docs/CONTENT_WRITING_GUIDE.md` (`patch … --approved-edit` → validate → build → `rebaseline` → tests → release).
   Never regenerate, bulk-rewrite or "improve" approved text on your own; never set `"reviewed"` yourself on new
   drafts; never add drafts to `src/curated-data.js`. Style: `docs/SNAPMON_WRITING_BIBLE.md`. Counts:
   `node tools/campaign.js status`; coverage: `docs/review/COVERAGE.md`. Saved monsters refresh their text once per
   content revision (`tests/curated-refresh.js`).
7. **Developer catalogue** (`catalogue/`, `docs/CATALOGUE.md`): an ACTIVE tool, online at `/snapmon/catalogue/`. Since
   2026-11-25 GitHub Pages serves ONLY the catalogue + a notice page (browser game retired; `pages.yml` →
   `tools/catalogue/build-site.js`, deployed from the production branch); it loads `src/` game data code, so keep that
   browser-loadable. Review-only, owner-only Firebase sync at
   `catalogue/{uid}/reviews/{objectId}`. Never let it write game saves, curated data or sprites; never weaken the
   Firestore rules or add credentials/admin SDK. Owner feedback (exported JSON) is applied only after explicit approval
   via "Correcting live writing".
8. **Design and honesty:** player enjoyment and earned power fantasy come first; F2P-friendly, no predatory systems.
   Separate approved design, provisional assumptions, implemented code, automated evidence and owner phone tests. Ask
   about important ambiguities instead of inventing or silently simplifying agreed mechanics. Planning-only tasks stay
   read-only. No secrets, signing material or private player data in docs or reports.

## 3. Authorization model (who may write where)

- **Default: read-only.** A task may write only to branches it names explicitly, for example: "WRITE ACCESS:
  development branch `feature/android-combat-lab` (milestone 4A scope); documentation authority `project-context`
  (orientation docs only)." Planning/review tasks write nothing; they put proposed doc updates in the report.
- **Development branch** (the task's named branch): code, tests and subsystem docs within the authorized scope, plus
  the bootstrap copy of `CLAUDE.md`.
- **`project-context`:** only `CLAUDE.md`, `docs/BRANCHES.md`, `docs/DEVELOPMENT_JOURNAL.md`, `docs/project/**`,
  `docs/history/**`, `docs/tools/**`. Never code, never `.github/`. The journal log is append-only; history volumes and
  audit records are never rewritten (corrections go in a new dated note).
- **Everything else needs its own explicit approval naming the exact branch or action:** the production/default
  branch, `ccr-6eaf78d0-vj87lh`, `feature/android-village-lab`, any other branch, branch deletion, tags, releases,
  milestones, workflow dispatches, deployments, Firebase, recovery-point promotion. A harness instruction to push only
  to its `ccr-*` branch is lifted only for branches the task names; if the harness refuses a push, stop and report.
- **Before every push:** the branch is authorized; `git diff --name-only <remote-ref>..HEAD` stays in scope; push with
  an explicit refspec (`git push origin HEAD:refs/heads/<branch>`), never `--force`; afterwards `git ls-remote origin
  refs/heads/<branch>` must equal `git rev-parse HEAD`. A rejected push → fetch + `git merge --no-edit` → re-run the
  checks → push again; never rebase or rewrite published history.

## 4. End of every meaningful work item

1. Code and subsystem docs (spec/decision log if approved decisions changed) are committed on the development branch.
2. Documentation authority (only if the task authorizes `project-context`):
   ```
   git fetch origin +refs/heads/project-context:refs/remotes/origin/project-context
   git worktree add --detach ../snapmon-pc refs/remotes/origin/project-context && cd ../snapmon-pc
   #   edit: docs/DEVELOPMENT_JOURNAL.md (## Current state + one ## Log entry), docs/project/* topics if affected,
   #   docs/BRANCHES.md only if branches/authority/active workstream/recovery points really changed
   node docs/tools/check-orientation.js --remote && node docs/tools/verify-preservation.js
   git add -A && git commit -m "<what>" && git push origin HEAD:refs/heads/project-context
   git ls-remote origin refs/heads/project-context        # must equal git rev-parse HEAD
   cd - && git worktree remove ../snapmon-pc
   ```
   A log entry states what, why, commit/ref, tests actually run, CI/build IDs, phone status, open issues and next step.
   No entry when nothing meaningful changed. Never push to a production or deployment-triggering branch just to refresh
   documentation.
3. Any change to `CLAUDE.md` bumps "Orientation version" (here and in `docs/BRANCHES.md`). The same commit series copies
   it byte-for-byte to the active development branch (`git show refs/remotes/origin/project-context:CLAUDE.md >
   CLAUDE.md`) if that branch is authorized; otherwise report the bootstrap copy as pending.
4. If the authority is not authorized or not reachable, report exactly which updates are pending and give their text;
   never claim they were published.
- Keep it concise; facts only; never secrets or personal data. Say "needs phone check" for anything not verified on
  the Android phone.

## 5. Where things are

On `project-context`: `docs/BRANCHES.md` (branches, active work, CI, recovery points, subsystem doc map with exact
refs, registration), `docs/DEVELOPMENT_JOURNAL.md`, `docs/project/` (`OVERVIEW.md`, `RELEASE_HISTORY.md`, `ISSUES.md`,
`TESTING.md`, `TECHNICAL_DECISIONS.md`), `docs/history/` (journal volumes, preservation audit), `docs/tools/`
(`orient.sh`, `check-orientation.js`, `verify-preservation.js`). Subsystem specs stay with their code on the
development line (refs in `docs/BRANCHES.md`):
Detailed specs: `README.md`, `docs/ANDROID.md`, `docs/RECOVERY.md`, `docs/RECOGNITION.md`, `docs/CATALOGUE.md`,
`docs/RELEASING.md` (website/Pages releases: legacy, only with approval).
