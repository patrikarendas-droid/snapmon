# SNAPMON – orientation and permanent rules for Claude Code sessions

**Orientation version:** 2026-12-08.1 · **Authority:** branch `project-context` — **STATUS: PENDING (not yet published).**
Interim authority until it is published: branch `feature/android-combat-lab`. Repository: `patrikarendas-droid/snapmon`.

This file is loaded from whatever branch the session starts on, so it can be stale. The starting checkout, the default
branch, a `ccr-*` session branch, auto memory and earlier conversations are **never** proof of the current state.

## 1. Session start (read-only; ≈1.6k tokens beyond this file)

1. Where am I: `git branch --show-current; git rev-parse HEAD; git status --short`.
2. Fetch the authority **without** touching the checkout (no merge, reset, stash or switch):
   ```
   git fetch origin project-context || git fetch origin feature/android-combat-lab   # 2nd = interim while PENDING
   git show FETCH_HEAD:CLAUDE.md | sed -n 1,4p          # compare "Orientation version" with this file
   git show FETCH_HEAD:docs/BRANCHES.md | sed -n '1,/^## Tags/p'   # active work + branch directory (rest on demand)
   git show FETCH_HEAD:docs/DEVELOPMENT_JOURNAL.md | sed -n '/^## Current state/,/^## Log/p'
   ```
   If the authority's version differs from this file, the authority's CLAUDE.md wins: `git show FETCH_HEAD:CLAUDE.md`.
   If nothing can be fetched or the authority looks wrong, report it and ask. Do not guess from the production branch
   or a `ccr-*` branch name.
3. Compare the checkout with the target branch in `docs/BRANCHES.md`; `git log --oneline -15 origin/<target>` and
   `git tag` show what changed recently. If they differ, report it and propose a safe correction. Only switch or
   branch if the task authorizes that exact operation.
4. Read only what the task needs: the subsystem docs listed in `docs/BRANCHES.md` (as `ref:path`, via `git show`),
   recent log entries and the code/tests themselves. Git/CI = implementation state; owner-approved specs = design
   authority; report conflicts. Older history: `docs/history/` (never required at startup).
5. Report orientation in a few lines: repo, branch/HEAD, authority ref + version, target branch, active priority,
   latest verified recovery point, mismatches. Recheck branch/HEAD/worktree before edits, commits and pushes and after
   context compaction. Follow-up prompts: reread only changed or relevant sections.
6. Cloud harness: a session may be told to push only to its assigned `ccr-*` branch. Push to another branch (e.g. the
   active workstream or `project-context`) only when the task explicitly authorizes that branch; never bypass refusals.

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

## 3. End of every meaningful work item

- Update the subsystem's spec/decision log if approved decisions changed; update `## Current state` in
  `docs/DEVELOPMENT_JOURNAL.md` and append one factual log entry (what, why, commit/ref, tests actually run, CI/build
  IDs, phone status, open issues, next step). Update `docs/BRANCHES.md` only when branches, authority, the active
  workstream or recovery points really change. Bump "Orientation version" here and in `docs/BRANCHES.md` when the
  startup procedure or authority changes.
- Publish orientation changes to the authority only through the approved workflow (`docs/BRANCHES.md` →
  "Authority and synchronization"); if it is not available, say exactly what is pending. Never push to a production or
  deployment-triggering branch just to refresh documentation. No journal entry when nothing meaningful changed.
- Keep it concise; facts only; never secrets or personal data. Say "needs phone check" for anything not verified on
  the Android phone. Before publishing orientation changes, run `node docs/tools/check-orientation.js`.

## 4. Where things are

Detailed specs: `README.md`, `docs/ANDROID.md`, `docs/RECOVERY.md`, `docs/RECOGNITION.md`, `docs/CATALOGUE.md`,
`docs/RELEASING.md` (website/Pages releases: legacy, only with approval). Per-workstream docs (`ref:path`):
`docs/BRANCHES.md`. Project reference (moved verbatim from the old journal, still maintained): `docs/project/` —
`OVERVIEW.md` (overview, architecture, non-negotiable product requirements), `RELEASE_HISTORY.md`, `ISSUES.md`
(open + resolved), `TESTING.md`, `TECHNICAL_DECISIONS.md`. History: `docs/history/` (journal volumes, preservation audit).
