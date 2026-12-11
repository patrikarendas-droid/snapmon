# Build 43 — combat-development recovery milestone (2026-12-11)

Status: **PUBLISHED 2026-12-11 as `android-dev-b43`** (owner-approved; publication approved in the owner's words "I
approve publishing build 43 publicly"). **Build 22 (`android-dev-b22`) stays the PRIMARY game recovery point** and the
regular CI recovery drill source; this milestone does not replace it. The Build 22 milestone history stays in
[`NEXT-MILESTONE.md`](NEXT-MILESTONE.md).

## What it is

The phone-verified state of the developer-only PvE Combat Laboratory at the close of Phase 4E-1 / 4E-1V (decision D-081
in `docs/pve/DECISIONS.md`): Technical View and Battle View, engine 0.13.0-4E1, the provisional P0 profile p0@0.4.0
(Option C half-cycle periodic effects), synthetic `lab.*` fixtures only — no family / group registry yet (Phase 4C is
next and not started). Not balance, not a store release. The PvE engine and the lab stay excluded from release packages;
the game itself (hunt, recognition, saves, catalogue) is unchanged by the combat work.

| | |
|---|---|
| Tag | `android-dev-b43` (annotated) → `4a1b5147f6d167718bab09c845be3723db1f842f` |
| Pre-release | https://github.com/patrikarendas-droid/snapmon/releases/tag/android-dev-b43 (pre-release, not "latest") |
| APK | `snapmon-dev-0.6.0-dev.43-4a1b514.apk`, SHA-256 `445f567926cddb0c4a9b5beb9fe9130ed6b36cf88e0b2f06ee54193cd1ec3d58` (72,747,249 bytes) |
| Version | `0.6.0-dev.43+4a1b514`, versionCode 1043; package `io.github.patrikarendas.snapmon.dev`; CAMERA only |
| Certificate | `73a7e01f8ca2b716889309fea6a76be76b4b233b30cd381c233b592b72ffe161` (stable dev key) |
| Commit | `4a1b5147f6d167718bab09c845be3723db1f842f` (branch `feature/android-combat-lab`) |
| CI run | [48574459732](https://github.com/patrikarendas-droid/snapmon/actions/runs/48574459732): tests, APK, emulator test all green (attempt 1); artifact `SnapMon-Dev-APK-0.6.0-build-43` (id 16419759555, zip `fa3c0c64e4f1a149c83f2b12f0f6993339181464b63f67ba3c47c04ebbf72853`), expires 2027-03-10; release configuration check: DEV_TOOLS false, no PvE / lab code |
| Milestone VERIFY | [48733221054](https://github.com/patrikarendas-droid/snapmon/actions/runs/48733221054): passed — finished run, every job green; exactly one APK artifact; the downloaded ORIGINAL binary: SHA-256, package, certificate, CAMERA-only, versionCode 1043, versionName names commit 4a1b514, provenance.json (SHA, versionCode, certificate, commit) all match |
| Milestone PUBLISH | [48733314629](https://github.com/patrikarendas-droid/snapmon/actions/runs/48733314629) → tag `android-dev-b43`, pre-release |
| Owner phone verification | 2026-12-11, owner-reported: "Okay dots feel much better now I think we got it. All seems to work"; Combat Lab determinism MATCH 14/14 · engine 0.13.0-4E1 · profile 636a2181d1c7e4d3 · digest ef748e8067aab467 (Node ef748e8067aab467) · 209 ms · Android 17, WebView 158.0.8127.92 |

Documentation commits made after `4a1b514` (registry, these notes) do not change the archived binary or its source.

## Recovery

- Install over any OLDER SnapMon Dev as an **update** after making a backup code (Settings → Back up your progress).
- Android refuses it over a newer build (higher versionCode). Getting back to this code from a later build = a NEW build
  from `4a1b514` with a higher versionCode, same key, installed as an update (`docs/RECOVERY.md` section 4). The archived
  APK is a reference / fresh-install copy, not a downgrade mechanism. Never uninstall, reset or clear storage.
- `tests/save-compat.js` covers this commit (save format 3 both directions). No real-phone rollback to Build 43 has been
  performed; the regular CI drill still exercises Build 22.
- Keep your own copy of the APK (and its provenance) outside GitHub as well.

## Known limitations

- Synthetic combat fixtures and a provisional P0 profile; the D-080 Bleed phase-carry choices are provisional.
- The release notes written by the workflow link the general recovery procedure on the older Android branch; the
  combat-specific notes are this file and `docs/RECOVERY.md` on `feature/android-combat-lab`.
