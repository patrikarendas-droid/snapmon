# SNAPMON development journal

The durable hand-off between development sessions. A new Claude Code session does **not** remember earlier
conversations: this file, the other docs and the Git history are the memory. Read it first; update it after every
meaningful change (see "How to keep this journal" at the end). Detailed specifications live in the linked docs, not here.

Last updated: 2026-11-30 (Village Laboratory experiment on `feature/android-village-lab`, not merged). **SnapMon is an Android game** (owner decision 2026-11-24). Primary owner-verified APK: build 22
(commit `0681beb`, archived as pre-release `android-dev-b22`; build 15 / `android-dev-b15` = historical milestone). The website serves only the developer catalogue (browser game retired 2026-11-25).

**A fresh session: read section 4 (current state + next priorities) first. Section 10 is history only.**

---

## 1. Project overview

- **What it is:** a mobile monster-collecting RPG. The player photographs real objects with the live camera; an
  on-device AI recognises the object; a monster based on that specific object may appear; the player fights,
  captures and collects monsters, upgrades gear and does research.
- **Strategy (2026-11-24): Android is the ONLY supported playable platform.** No Chrome game releases, no browser
  parity; Android-only implementations are preferred when better. The repository stays public; no launch date; iOS
  maybe far later. Rules for sessions: `CLAUDE.md` 3–4, 8. Historic: it started as a browser game served by GitHub Pages:
  <https://patrikarendas-droid.github.io/snapmon/>. A first private **development APK** (Capacitor 8 wrapping the same
  web code, bundled engine, offline, separate saves) exists on a feature branch since 2026-11-18, built by GitHub
  Actions (`docs/ANDROID.md`); not merged, not on Play. iOS is a low-priority possibility only (notes in `docs/ANDROID.md`).
- **Code:** plain JavaScript, no framework, no build step for development. `index.html` holds all CSS; `src/` holds
  the game. `tools/build.js` also produces single-file builds in `dist/` (one is published as a claude.ai Artifact).
- **Architecture (short):**
  - `src/game.js` – state, saves/migrations, rule numbers (`MECH`), encounters, monsters, combat, rewards (no DOM).
  - `src/data.js` rarities, families, categories, weapons, items, research, quests · `src/objects.js` object
    registry and design rules · `src/parts.js` / `src/sprites.js` pixel-art engine · `src/lore.js` flavour text ·
    `src/guide.js` in-game Guide.
  - Recognition: `src/engine.js` (the one standard Hybrid engine), `src/lens.js` (COCO-SSD + MobileNet on TF.js),
    `src/lens-clip.js` + `src/workers/clip-worker.js` (TinyCLIP on ONNX Runtime Web), decision rules in
    `ClipLens.hybridDecision`. Details: `docs/RECOGNITION.md`.
  - `src/platform.js` – camera, storage and asset paths behind small interfaces (swappable for a native build).
  - `src/ui.js` – all screens, camera, flows, developer tools, Android Back navigation.
- **Releases:** develop on a `feature/…` branch → run tests → merge (no fast-forward) into the production branch
  `claude/snapmon-game-dev-7o667u` → `.github/workflows/pages.yml` re-runs all tests, assembles the site (models,
  vendored runtimes, manifest, site check) and deploys → tag through the `tag-release.yml` workflow (direct tag
  pushes are refused). Never force-push. Details and rollback: `docs/RELEASING.md`.

## 2. Product decisions and non-negotiable requirements

- **Live camera only.** No gallery upload, no file input, no typed or picked object names. Every monster identity
  comes from recognition of a live photo; the player may only choose among the recogniser's own suggestions.
- **One standard recogniser for every player:** the full Hybrid engine (COCO-SSD + MobileNet v2 + TinyCLIP 39M/16,
  2,940-label vocabulary, calibrated thresholds). No weaker fallback recogniser, no silent downgrade; if it cannot
  run, the player gets an explanation and Retry.
- **TinyCLIP always runs on the CPU (WASM, one thread)** so decisions are identical across devices (since v0.4.1).
  The detector/classifier may use WebGL (measured identical to CPU within 0.0001).
- **Local recognition, no paid per-photo API.** Photos never leave the phone. No new AI services.
- **The player confirms identifications manually** (Scan for monsters / Wrong object); nothing is rolled before that,
  and there is no countdown (since v0.4.3).
- **Monsters must match their object** in body design, name, colours (from the photo) and flavour text, with rarity
  escalation (v0.4.2 lore, v0.4.3 identity work).
- **Save compatibility:** save format 3 since v0.3.0; changes are additive; saves are never reset silently; saved
  monsters never change look without the player's consent.
- **Gameplay loop stays central;** balance, odds and combat numbers change only on purpose (guarded by
  `tests/rules-trace.js`).
- **Android is the only supported platform** (2026-11-24). The owner's Android phone (SnapMon Dev APK) is the only
  real device used. Saves must survive updates and rollbacks (`docs/RECOVERY.md`); CAMERA is the only permission.

## 3. Release history (from Git tags)

| Tag | Commit | Date | Summary |
|---|---|---|---|
| v0.1.0 | 137e1ad | 2026-10-28 | First playable game (manual object entry, later removed). |
| v0.2.0 | aac158c | 2026-10-28 | Spirit Lens: MobileNet + COCO-SSD recognition; manual entry removed. |
| v0.3.0 | cf79686 | 2026-10-29 | Object registry and object-specific monsters; live camera only; experimental TinyCLIP (developer); save format 3. |
| v0.3.1 | 411b66f | 2026-10-29 | Hybrid asks the player when the lenses disagree; field-test verdicts. |
| v0.3.2 | f94ce94 | 2026-10-29 | Near-synonyms no longer trigger the disagreement prompt. |
| v0.3.3 | 9905e94 | 2026-10-29 | TinyCLIP second opinion when production is unsure; no double-counted boxes. |
| v0.4.0 | 86d4938 | 2026-10-29 | Hybrid is the only recogniser for everyone; photo-derived monster colours; Android Back navigation. |
| v0.4.1 | bfeff56 | 2026-10-29 | TinyCLIP on the CPU (WASM, one thread) for every player; timing diagnostics. |
| v0.4.2 | f6dc5cc | 2026-10-29 | Playtest fixes: camera status text, zoom, Guide, rarity lore, background recovery, Settings scroll, Wrong object. |
| v0.4.3 | a27c89c | 2026-10-30 | Monsters match their object (designs + rules for ~1,000 objects); no countdown; SNAP waits for the engine. |
| v0.4.4 | 11e8b76 | 2026-10-30 | This journal; Force CPU shutter freeze mitigated; developer Quick Monster Test Mode. |
| v0.4.5 | a13f396 | 2026-10-30 | Food/drink identity; object families; per-object move kits; unique Legendaries. |
| v0.4.6 | fc5f65d | 2026-10-31 | Pilot 01 curated writing active (10 objects); stable ability keys (Stage A, f95f3c7). |
| v0.4.7 | 51f3c50 | 2026-10-31 | Developer God Mode for Quick Monster Test Mode battles. |
| v0.4.8 | 4fa85a6 | 2026-11-02 | Pilot 02 curated writing (50 objects, with monster names); automatic refresh of saved monsters; encyclopedia names. |
| v0.4.9 | 996d52b | 2026-11-02 | Recognition → identity → visual audit: sea urchin fixed, 40+ labels to their correct object, 5 new objects, honest bodies, whole-word design rules; mapping-audit tooling and CI test.
| v0.5.0 | 6ecd64f | 2026-11-03 | Full curated writing live: monster names, flavour text and move names for all 2,308 objects (60 previously approved + 2,248 campaign); Pilot 01 gains names; saved monsters refresh their text once. |
| v0.6.0 | f847b06 | 2026-11-17 | Object-specific sprites for the 672 objects flagged in the owner's sprite review (visual only; saved monsters keep their look until "Update its look"); catalogue "Redesigned · to re-check" filter. |
| v0.5.5 | 46cc655 | 2026-11-16 | Catalogue saving fixed: reviews in IndexedDB (a full review had outgrown localStorage), "Not saved" banner, incremental cloud reads + Re-download. Game unchanged. |
| v0.5.4 | 90099ae | 2026-11-16 | Catalogue Sprite review mode + Export sprite fixes; the 7 writing cases deferred from v0.5.3 resolved (35 fields). No mechanics/sprite changes. |
| v0.5.3 | 9148ca7 | 2026-11-16 | Owner's catalogue writing review applied: 11,103 monster names + 11,125 flavour texts on 2,254 objects; catalogue cloud listener restarts after errors and never shows "Synced" while disconnected. No mechanics/sprite/move changes. |
| v0.5.2 | 73023bb | 2026-11-04 | Catalogue: "Export AI writing batch" (25/50/100 objects, all ten live names + flavour texts, read-only) and "Import AI writing reviews" (only those ten fields; conflicts instead of overwrites). Game unchanged. |
| v0.5.1 | 9c23c39 | 2026-11-04 | Developer catalogue at /catalogue/ (all 2,308 objects, real sprites/writing/moves, per-field review proposals, Firebase owner-only sync, export/import). Game unchanged. | |

## 4. Current state and next priorities

- **Live: v0.6.0** (merge f847b06, Pages run 36 green, tag v0.6.0; v0.5.5 = merge 46cc655; v0.5.4 = merge 90099ae; v0.5.3 = merge 9148ca7; v0.5.2 = merge 73023bb; v0.5.1 = merge 9c23c39; production `claude/snapmon-game-dev-7o667u`; game identical to v0.5.0 apart from the version
  label). Save format 3 (unchanged since v0.3.0). v0.5.0 (merge 6ecd64f): full curated writing; the owner completed all
  **seven real Android smoke checks of v0.5.0 successfully on 2026-11-04**.
- **Developer catalogue (v0.5.1):** <https://patrikarendas-droid.github.io/snapmon/catalogue/> — `catalogue/`, docs
  `docs/CATALOGUE.md`.
  - Shows all 2,308 objects with real sprites (5 rarities × Normal/Spectral/Mutated/Prismatic, fixed seed, neutral
    colours), live names, flavour text and real moves with their numbers.
  - Per-field review status, notes and proposals that map 1:1 to the `content/curated` keys.
  - Firebase project `snapmon-catalogue` (Spark plan): owner-only email/password sign-in; one document per reviewed
    object at `catalogue/{uid}/reviews/{objectId}`; access is enforced by the owner's published Firestore rules
    (reference copy `catalogue/firestore.rules`).
  - Sync: durable local queue first, then transactional three-way merge; same-field edits become explicit conflicts.
    Firebase blocked → local-only, clearly labelled NOT synced. JSON export/import includes patch-ready proposals.
  - The catalogue never edits the game, saves, writing or sprites.
  - Tested: CI (`catalogue-model`, `e2e-catalogue-local`), plus locally with the real 13.2.0 SDK against the Firebase
    emulators (`tests/e2e-catalogue.js`: rules, two devices, offline, conflicts).
  - **Not yet tested: sign-in against the real Firebase project.** That is the owner's acceptance test in
    `docs/CATALOGUE.md`. The owner reports that it works well so far.
  - **v0.5.2: AI writing review batches** (`docs/CATALOGUE.md`). "Export AI writing batch" writes a read-only JSON
    batch (`snapmon-ai-writing-batch/1`) of the ten live names and flavour texts per object, the owner's existing
    reviews, and instructions with the real validator limits. "Import AI writing reviews" accepts the AI's answer in
    the normal import schema, keeps only the ten writing fields, skips invalid proposals and warns on duplicate names.
    Existing reviews become conflicts, never overwrites. Sync is the normal path. No AI API or login.
- **Curated writing is live for all 2,308 objects** (names, flavour text, move display names; 5 rarities each):
  - previously approved: Pilot 01 (10 objects, v0.4.6; names added in v0.5.0) and Pilot 02 (50 objects, v0.4.8);
  - campaign: 22 batches w01–w22 (2,248 objects), developer-approved for release AS IS on 2026-11-03 (imperfect lines
    are corrected later, one at a time, through the catalogue — no more bulk rewrite campaigns).
  - Counts (from the source fields; `node tools/campaign.js status` → `content/campaign/STATUS.md`): 11,540 names,
    11,540 lore lines, 10,271 move display overrides (220 previously approved + 10,051 campaign). Slots without an
    override keep their generated move name. Only fix made at release: 139 duplicate Legendary legend/Ultimate move
    names made unique (object-name prefix; list in `content/campaign/patches/v050-unique-legendary-moves/renames.tsv`).
  - Data: `src/curated-data.js` ≈ 1.8 MB (≈ 0.6 MB gzipped), bundled, offline; parse ≈ 50 ms desktop, ≈ 140–240 ms with
    4–6× CPU throttling. No lazy loading (not needed by measurement).
  - Saved monsters take the latest reviewed text once per content revision (names, lore, move names only; nicknames,
    stats, levels, variants, colours, DNA kept); the untouched pre-curated save stays in
    `snapmon.save.v1.backup.precurated` (written once, never overwritten).
- **Editing one field later (the simple update path):** the editable truth is human-readable JSON in
  `content/curated/` keyed by object id → `names`/`lore` per rarity, `moves` per stable slot (`signature`, `legend`,
  `ultimate`, `kit.<slot>`). Edit the field (by hand, or `node tools/campaign.js patch <batch> <fixes.json>
  --approved-edit`) → `node tools/curated.js validate` → `node tools/curated.js build --enable --out
  src/curated-data.js` (new `CURATED.revision`) → `node tools/campaign.js rebaseline "<reason>"` → tests → release →
  existing monsters refresh once. Live entries are guarded: `ingest` never regenerates them and `patch` refuses them
  without `--approved-edit`; `node tools/campaign.js immutable` (CI-friendly) flags any unrecorded change. Details:
  `docs/CONTENT_WRITING_GUIDE.md` ("Correcting live writing").
- **Android development APK (2026-11-18, branch `ccr-6eaf78d0-vj87lh`, NOT merged, no tag).** Details:
  `docs/ANDROID.md`.
  - `android-app/` Capacitor 8.6.2 shell: debug app "SnapMon Dev" `io.github.patrikarendas.snapmon.dev` (release id
    without `.dev`), minSdk 24, target/compile 36; CAMERA is the only permission (INTERNET removed); no Android
    backup/device transfer (fresh install = new player); the game served from the APK, never from the website.
  - Saves: separate from Chrome (never imported); localStorage + `SnapmonSaveStore` plugin (AtomicFile per key,
    revision numbers, newest copy wins at boot, `android-app/native/boot.js`); Back/pause/resume wired natively.
  - Engine: same `hybrid-1` files as Pages (same pinned versions, checked by `tests/android-packaging.js`), minus the
    developer-only WebGPU runtime; no download notice, no second cache copy; SHA-256-checked packaging.
  - Shared code changes are native-only branches behind `window.SNAPMON_NATIVE` (website behaviour unchanged, full
    website regression suite green locally); Settings shows the Android build + Open-source licences (app only).
  - `DEV_TOOLS`: on in the debug APK; packaging defaults to off and a release build refuses a dev-tools game.
  - CI `.github/workflows/android-apk.yml` (separate from Pages, read-only): website tests → engine → packaged-game
    checks (real engine in Chromium) → Gradle → APK checks → artifact → emulator smoke test.
  - Signing: stable dev key derived from the secret `ANDROID_DEV_SIGNING_SEED` (`tools/android/dev-keystore.py`);
    **the owner must add that secret once**, otherwise builds are "UNSTABLE-SIGNING" (cannot update each other).
  - Found by the emulator test (CI runs 2–3): Capacitor's local server cannot serve files without `.` in the name
    (`index.html` with its default html5mode, nothing without) → the TF.js weight shards `group1-shardNofM` failed and
    the detector only broke in the app. Fixed in packaging: shards renamed `.bin` (+ `model.json` paths), weights
    byte-identical; html5mode off; guarded by `check-web.js`/`check-apk.js`, `android-packaging.js` and a Chromium mock
    that copies Capacitor's behaviour.
  - CI run 7 (commit `bda485a`) fully green incl. the Android 14 emulator test (offline engine 13.9 s on CPU,
    recognition, real permission dialog, virtual camera, Home/resume, Back, saves across exit/force-stop/WebView wipe/
    update, clean reinstall). APK 72.3 MB. Emulator-only: software-GPU WebGL first start ~2 min (ANR in runs 4/6).
  - 2026-11-18: owner set `ANDROID_DEV_SIGNING_SEED`; builds 8 and 9 carry the same certificate (SHA-256
    `73a7e01f…ffe161`). Build 9 (run 9, commit `8fa8c4a`, all jobs incl. emulator green) given to the owner for the
    phone test.
  - Owner's phone test of build 9: installs and the Spirit Lens reaches ready, but the HUD covered the top of every
    screen (Shop unreachable). Cause: sticky `.topbar` offset by the status-bar inset (edge-to-edge app) without the
    layout reserving it. Fixed in shared CSS (`#app` padding-top = inset; sheets capped below it; 0 in a browser tab, so
    the website is unchanged) + `tests/e2e-layout.js` and emulator layout checks. Capacitor only draws under the system
    bars with WebView ≥ 140 (the phone); the CI emulator has WebView 113, so its layout test also emulates the phone's
    insets in the real WebView. Build 12 (run 12, commit `27c5ed8`, versionCode 1012, same certificate) all green —
    to be re-checked on the phone.
  - **Not yet tested on a real phone** (camera, WebView performance, recognition speed). Owner checklist in
    `docs/ANDROID.md`.

- **v0.5.3 writing review rollout (2026-11-16).** Source: the owner's ordinary catalogue export from the phone
  (2026-11-16 07:51, signed in, content c214d7f396e0). It is kept privately; review data is never in git.
  - The export: 2,260 objects reviewed; 2,254 with any "Needs fix" (all of them writing fixes; only 31 move or sprite
    review fields exist); 22,235 writing fields marked fix (22,233 with a proposal), 172 marked ok; 4 objects with
    unresolved conflicts (36 fields).
  - 48 objects have no review at all, all Pilot 01/02 objects.
  - Applied: **22,228** fields (11,103 names, 11,125 flavour texts) to 2,254 objects in all 24 source files, including
    23 fields on 9 Pilot 01/02 objects that the owner marked "Needs fix".
  - Left unchanged and listed for the owner:
    - the 4 conflicted fields that hold "fix" (accordion, i_academic_gown, x_3d_printer, x_acorn_cap; 36 conflict
      fields in total, including 2 fixes without a proposal);
    - 3 proposed names already live on other objects: x_hearing_aid "Whistlepip" (kettle), x_ficus "Leafdropper"
      (potted plant), x_croc "Squeakjaw" (alligator toy).
  - Applied with `campaign.js patch --approved-edit` where it accepted; 15 files were edited directly with the same field
    writes, because the patch tool refuses name swaps between objects (intermediate collisions). Verified: exactly
    22,228 values changed, all equal to approved proposals; 11,540 unique names; validator 0 errors.
  - Content revision 380233f86175 (`src/curated-data.js` ≈ 2.2 MB); rebaselined with a reason.
  - Catalogue review flags were NOT changed; nothing was written to Firebase.
- **Phone ≈ 2,254 vs PC ≈ 600 "need fix".** The phone export is internally complete. Cause on the PC, found in the
  code:
  - the catalogue never restarted a Firestore listener after a non-permission error (Spark daily read quota,
    "resource-exhausted", or a proxy dropping the stream);
  - it then kept showing that device's older saved copy, and could still say "Synced" when nothing was pending.

  v0.5.3 fixes this: automatic re-subscribe with backoff, an honest status, and a "cloud: N reviewed objects" count
  (`tests/e2e-catalogue-sync.js`). Not verified on the owner's PC; the owner's check is in the v0.5.3 report.

- **After v0.5.3:** the owner confirmed that the phone and PC catalogue counts agree.
- **v0.5.4 (2026-11-16):**
  - **Catalogue "Sprite review" mode** (`docs/CATALOGUE.md`):
    - sprite-only progress, filters and Next unreviewed;
    - "Sprite looks good / needs fix", which sets only `visual`;
    - "Export sprite fixes" (`snapmon-sprite-fixes/1`, flagged sprite fields + notes, coverage, data source).

    Historical writing reviews (22,228 fields) and the existing sprite/move/mapping reviews are untouched.
  - **The 7 writing cases deferred from v0.5.3** were resolved from the owner's private export: 35 fields on 7 objects,
    content revision 98db63510034.
    - The 4 conflicts (accordion, i_academic_gown, x_3d_printer, x_acorn_cap) were decided per field: 32 AI
      alternatives (one edited to drop a politics joke) and 4 live texts kept.
    - 3 blocked names replaced: x_hearing_aid **Whisprickle**, x_ficus **Figglefrond**, x_croc **Clogodile**.

    The catalogue's Firebase conflict markers are NOT cleared by this; the owner resolves them manually ("Keep A/B").

- **v0.5.5 (2026-11-16): catalogue saving fixed.** The owner reported both devices "offline" and "not saving".
  - Cause 1 (the data loss): the whole review store was one `localStorage` value. With 2,260 reviewed objects (notes
    and proposals, base + local) it reached ~7.6M characters, over the ~5M browser limit, so every save failed (only
    a short toast). An unsynced session's reviews then lived only in the open page; a reload lost a few hundred sprite
    checks on the phone. A PC session's 73 sprite fixes (464 reviewed, up to "Cocktail glass drink") survive only as the
    owner's `sprite_fixes.json` export: to be merged with the final phone export.
  - Cause 2 (likely the "offline"): every load/reconnect re-read all ~2,300 review docs; the Spark plan allows 50,000
    reads/day. Not proven (the exact status text was not captured).
  - Fix: reviews in IndexedDB (one record per object, automatic one-time migration from localStorage); a red
    "Not saved on this device" banner with retry; the cloud listener reads everything once per device, then only docs
    updated since its newest cloud version minus a day; a "Re-download" button. Game unchanged apart from the version.
  - Tests: `tests/e2e-catalogue-storage.js` (CI); `tests/e2e-catalogue.js` with the real SDK + emulators passes
    (its stale 40-character-name check now picks the longest live Legendary name).

- **v0.6.0 (2026-11-17): object-specific sprites for the 672 objects the owner flagged** in the catalogue's Sprite
  review (part 1 = PC export, 73 flags up to "Cocktail glass drink", 42 of them only in that file; part 2 = phone/cloud
  export, 630 flags; union 672; one specific note: the catfish's barbels).
  - Each object has its own builder (`PARTS.X[id]` in `src/parts.js`, shared helpers per group: side-view quadrupeds,
    upright animals, fish, birds, reptiles, insects, garments, shoes, cars, boats, bottles, bowls, glasses, plants…)
    and, where the category colour misled (wood was green, a Dalmatian random), a natural colour (`REDESIGN` in
    `src/objects.js`, 203 objects). Visual only: category, family, stats, moves and texts unchanged.
  - Design revision 2: new monsters get body shape `obj2`; the old design and colours are kept (`visPrev`,
    `prevLook`), so saved monsters render pixel-identically until the player taps "Update its look" (undoable);
    objects that borrow (LIKE) a redesigned object keep the old borrowed look. `applyRedesign()` runs at the end of
    `objects.js` and of the generated `labels.js` (ImageNet-only `i_…` objects).
  - Catalogue: "Redesigned · to re-check" filter, "new sprite" badge, quiet "Sprite looks good" for flags that predate
    the redesign; the sprite export marks redesigned objects.
  - Tests: new `tests/sprite-redesign.js` (CI) against a fixture recorded with the v0.5.5 sources: all 672 render in
    every rarity × variant and differ from the old body; v0.5.5 monsters of these objects render identically; every
    other object has the same DNA and pixels as v0.5.5; "Update its look" + undo. Baselines re-recorded with guarded
    modes only: `generator-snapshot record-visual` (refuses unless every name/stat/move/text is unchanged) and the new
    `gameplay-baseline record-art` (refuses unless rules, mechanics, recognition, encounters and battles are unchanged).
    `identity.js`/`mapping-audit.js` checks of old borrowed designs now read `visPrev`.

- **After v0.6.0:** the owner confirmed the release and re-checked the redesigned sprites: the sprite review is complete,
  all sprites satisfactory for now (2026-11-17). No sprite work pending.

- **Shared game changes on the Android branch (2026-11-24, owner-requested after phone tests of build 12; not merged,
  website not deployed).** Same code for the website and the app once released.
  1. Captured monster sheet: flavour text directly under the monster name (was at the bottom).
  2. Encyclopedia species sheet: the curated monster name is the heading, the object name the smaller line.
  3. Renaming removed (nickname field, Rename button, `rename` action). Monsters always show their official name;
     an old saved `nick` stays in the save untouched (backup/rollback-compatible) but is never shown.
  4. Recognition choices are text only: the generic category emoji is gone from the identified card, the choice /
     second-opinion / disagreement list and the Wrong-object alternatives (badges, text, boxes kept).
  5. **Quiet objects:** after a confirmed object's encounter roll finds no monster, that object cannot produce a monster
     for 20 minutes of wall-clock time (`QUIET_MS`, never shown). Key = the canonical registry object id the player
     confirmed (aliases such as category ids normalised), i.e. the object TYPE — two physical monitors share it; the
     recogniser cannot tell instances apart, and a photo-hash lock would be bypassed by a new angle. The check runs
     first in `resolvePhoto`: a blocked scan rolls nothing and changes nothing (no photo/pressure/pity/quest progress,
     expiry not extended). The genuine miss keeps the existing effects (`enc.miss` +1; a duplicate-photo miss still
     adds none) and also makes the object quiet. First-hunt guarantee, successful hunts, failed recognition, Wrong
     object and cancelled photos never create a lock. Stored as `S.enc.quiet` {objectId: expiresAt} in the normal save
     (format 3, additive; native file mirror and backup codes included); invalid entries dropped, expired ones pruned,
     max 300, an expiry more than 20 min away (clock turned back) capped to 20 min. UI: "All quiet" keeps its lines;
     the hint is now "Try another object, or come back to this one later. You never know what might move in while
     you're gone."; a blocked scan shows "Still quiet" + an in-world line (no timer, no "new angle").
     Known limit: a new photo of the same physical thing confirmed as a DIFFERENT suggested object (e.g. Workstation
     instead of Monitor) is a different object and rolls normally.
  - Tests: `tests/quiet-objects.js` (fake clock + RNG: lock, lucky/max-pity blocks, no state change, other objects,
    expiry boundary, first hunt, aliases, duplicates, backup/migrate/corrupt/prune, clock rollback);
    `tests/e2e-quiet.js` (real UI at 412/320 px: quiet/blocked screens, text-only choices and their tap targets,
    Wrong object/cancel/failed recognition never lock, reload, expiry). Replay baselines (`rules-trace`, `sim`, `lore`)
    advance a fake clock 21 min per scan, so no lock is active there: their frozen recordings are byte-identical,
    proving odds and RNG unchanged outside the rule; `generator-snapshot` leaves the additive `enc.quiet` out of the
    hashed export (as with ability keys). `e2e.js`/`e2e-curated.js` assert the nickname removal and name/lore order.
  - Build 13 (run 13, commit `98066bf`, versionCode 1013, same certificate as builds 9/12): all CI jobs green incl.
    the emulator; local website suite green (logic + 320 browser checks). To be validated on the phone.

- **Combat log, hunter name, encounter lock (2026-11-24, owner request after build 13; Android branch, not merged).**
  - Combat log (`src/combatlog.js`): built from the engine's existing events (unchanged — the rules trace hashes them);
    hunter hits carry the equipped weapon's element (what the engine uses), monster moves none (the rules have no
    monster damage elements; a move merely NAMED "Water…" shows none); HP replayed with the engine's arithmetic and
    re-checked against the engine after every call (0 desyncs in 4,948 test calls); energy from before/after. Sheet
    with live updates (keeps the scroll position when reviewing), Close/backdrop/Back return to the battle; also from
    the result screen. Memory only, 600 entries max. Colour/icon language: Slash, Ballistic, Arcane, Shock, Toxic
    (elements), Poison (green drop — the poison chip/float turned green to match), Burn, Stun, Defense down, Attack up,
    Defense up, Immunity, healing (green plus), energy; always with text.
  - Hunter name: `S.hunterName` (default "Hunter"; additive save field) set in Settings with Save; cleaned (trim, no
    control chars or < >, max 16, needs a letter/digit); used for the battle hero, battle narration, the log, Gear and
    the level badge label; escaped everywhere.
  - Encounter lock: `S.enc.disturbed` {objectId: expiry}; ANY normal encounter (incl. the first-ever one) locks the
    object type for `ENCOUNTER_LOCK_MS` = 60 min at generation time, saved immediately (`persist(true)`); same key,
    validation, pruning (300), clock-rollback cap and blocking point as the 20-min quiet lock (`QUIET_MS`); a blocked
    scan rolls nothing and changes nothing; "Recently disturbed" screen. Quick Monster Test Mode never touches locks.
    Type-level only: two physical mice share a lock; an object recognised as another type does not.
  - Tests: `tests/encounter-lock.js`, `tests/combat-log.js`, `tests/e2e-combat-log.js` (412/320 px); emulator: log
    opens in a real battle and hardware Back closes it. Replay baselines use a 61-min-per-scan clock; all frozen
    recordings unchanged; `generator-snapshot` leaves the additive fields out of its hashed export.
  - Build 14 (run 14, commit `4207571`, versionCode 1014, same certificate as builds 9/12/13): all CI jobs green; the
    emulator job's first attempt timed out at the very first app launch before any check (emulator boot flake), the
    re-run of that job on the same APK passed every check. Local: logic suite + 364 browser checks green.

- **Android-only transition, recovery and archiving (2026-11-24, owner request after confirming build 14 on the phone;
  Android branch, not merged; nothing published or deployed).**
  - Baseline: build 14 = owner-verified recovery point (`tools/android/recovery-points.json`; run 45379221209, artifact
    `SnapMon-Dev-APK-0.6.0-build-14`, zip SHA-256 659844e2…, cert 73a7e01f…; its APK SHA-256 is only in the run summary).
    **Its artifact expires 2026-12-24** (30-day upload) — owner to download/archive.
  - Policy: CLAUDE.md, README, RELEASING (website process = legacy, approval only), ANDROID.md.
  - CI: the Android test list no longer mirrors `pages.yml`; `tests/android-packaging.js` pins the engine itself and
    fails if any test file stops running (5 listed exceptions with reasons). Main APK artifact 90 days (+
    `provenance.json`, `SHA256SUMS`, summary with direct link, expiry, attempt); attempt-suffixed artifact names.
  - Saves/recovery: `tests/save-compat.js` (rich synthetic save vs the game code of v0.6.0, builds 9, 13, 14 from git
    history, both directions, backup codes); emulator recovery drill (recovery APK from `drill` commit at versionCode +2
    as an update, old code saves, current +3 gets everything back, downgrade refused, backup code restores after
    uninstall). Procedure: `docs/RECOVERY.md`.
  - Catalogue: dependency audit (catalogue/ + icon.svg + 9 `src/` files + Firebase CDN); staged catalogue-only site at
    the SAME URL/origin (`tools/catalogue/`, `docs/staged/pages-catalogue-only.yml`, outside .github/workflows) with a
    read-only "old browser progress → backup code" notice page; tested by `tests/e2e-catalogue-preview.js` + all
    catalogue suites against it. Switch and game retirement need owner approval.
  - Milestones: `.github/workflows/android-milestone.yml` (manual, verify by default, publish only with mode=publish +
    exact approval sentence; original artifact, hash-checked; pre-release + tag `android-dev-b<N>`; usable once on the
    default branch) + manual web route; `tools/android/verify-apk.js`. Nothing tagged or released.
  - **Build 15** (run 45405907369, commit `1b9aa89`, versionCode 1015, `0.6.0-dev.15+1b9aa89`): all jobs green on the
    FIRST attempt. APK SHA-256 `8220a0f885a6f2521b43ec065abf64dc8c6e7948a97cdfac3abb5a3bbbeca719` (72,304,934 bytes),
    same certificate 73a7e01f…, CAMERA only; artifact `SnapMon-Dev-APK-0.6.0-build-15` (id 14925198672, zip
    fc5f035b…) **expires_at 2027-02-22 = 90 days (effective, read from the API)**. Emulator: all previous checks + the
    drill (1015 → 1016 update, recovery 4207571 at 1017 kept every field, 1018 current got everything back, downgrade
    refused with INSTALL_FAILED_VERSION_DOWNGRADE, backup code restored the save after uninstall). Game code identical
    to build 14 (infrastructure/tests/docs only). CI-green, NOT yet phone-verified.

- **2026-11-25 (owner-approved): website = catalogue only; build 15 archived.**
  - Owner verified build 15 on the phone (update over build 14, progress intact) → primary recovery point
    (`recovery-points.json`; drill commit now `1b9aa89`; build 14 kept as historical).
  - Pages: production branch merge `5d9e1af` (branch commit `49d9004`, based on `07841aa`, NOT the Android branch):
    `pages.yml` deploys only `tools/catalogue/build-site.js` output (catalogue unchanged at `/snapmon/catalogue/`, same
    origin; notice page with read-only backup-code export at `/snapmon/`). Pages run 41: tests green; deploy failed
    once with GitHub's "Deployment failed, try again later", re-run of that job succeeded. The catalogue runs the
    production branch's `src/` (v0.6.0, identical writing/sprites). Live site not fetchable from Claude sessions (DNS) —
    owner checks it. Rollback: `docs/CATALOGUE.md` (revert -m 1 5d9e1af, or re-run Pages run 40 = 07841aa).
  - The browser game is retired from the website (old browser saves stay in each browser; the notice page exports them).
  - Milestone: `android-milestone.yml` (+ verify-apk.js, recovery-points.json) also on the default branch (manual
    workflows only run from there). Verify run 45572544428 (all checks), publish run 45572984193 → annotated tag
    `android-dev-b15` → commit 1b9aa89, pre-release "SnapMon Dev build 15 (development APK)" with the original APK
    (asset digest = APK SHA-256 8220a0f8…beca719), not marked latest.
  - Android branch mirror commit `250153f` (no game/app change): CI run 16 all green on the first attempt (fast suite incl.
    save-compat with 5 older versions and the catalogue-only site, APK, emulator + recovery drill from build 15's code).
    Build 16 is a CI test build only (versionCode 1016), not released or recommended for install.

- **Unique capture rule (2026-11-25, owner request; Android branch, not merged, nothing published).** The real collection
  holds at most ONE monster per canonical object id + rarity + variant (Normal = stored null/absent, Spectral, Mutated,
  Prismatic = stored `'shiny'`). Level, stats, DNA, photo, colours, names and detection labels do not matter.
  - `src/game.js`: `collectionKey(m)` (object id; a bare category id maps to its default object; very old object-less
    monsters fall back to `cat:<cat>[:<word>]`), `ownedCopy(S, m)` (only monsters currently in `S.monsters`, never test
    monsters), `attemptCapture` refuses an owned slot FIRST (returns `{owned, msg}`; no trap, turn, roll, event or state
    change — also when out of traps), `finishBattle` never adds a second copy even if a result was forced to
    "captured" (turns it into "escaped").
  - Duplicates still spawn with unchanged odds/variants/locks and can be fought for the normal rewards. Encyclopedia
    history and released monsters never block; releasing frees the slot. No save fields added (format 3 unchanged).
  - UI: the Capture button of an owned slot is dimmed + dashed, reads "Already owned", `aria-disabled` (not the HTML
    `disabled` attribute); a tap only shows "You already have a {Variant} {Rarity} {Name} in your collection. Defeat it
    for rewards, or flee." Guide → Capturing monsters explains it. Quick Monster Test Mode is outside the rule.
  - Monster levelling / duplicate conversion deliberately NOT added (owner decides later).
  - Tests: `tests/unique-capture.js` (logic: keys, variants, rarities, release, rewards identical with/without an owned
    copy, refused tap draws no RNG and changes nothing, save/load + backup code, test-mode isolation) and
    `tests/e2e-unique-capture.js` (real UI at 412/320 px). `rules-trace` empties the replay hunter's collection before
    each battle (like its clock trick for the locks), so its frozen recording is unchanged: odds and battle maths are
    identical.
  - **Build 17** (run 45598178247, commit `4e1331c`, versionCode 1017, `0.6.0-dev.17+4e1331c`): all three jobs green on
    the FIRST attempt (fast suite, APK + packaged-game checks, emulator incl. recovery drill from build 15's code). APK
    SHA-256 `c8231f161fd9000ffe045050a504bee3f9986d327757834e6faab9135eca3d77` (72,306,290 bytes), same certificate
    73a7e01f…ffe161, CAMERA only; artifact `SnapMon-Dev-APK-0.6.0-build-17` (id 15013309903), expires 2027-02-23.
    CI-green, NOT yet phone-verified.

- **Developer tools on the real save (2026-11-26, owner request; Android branch, not merged, nothing published).** The
  owner is the only tester. Settings → Developer & testing (still hidden behind 7 taps on the version line) now has:
  - **Custom encounter:** exact registry object id (or a search by display name that must resolve to exactly one object;
    nothing is substituted), rarity (5) and variant (Normal = null, Spectral, Mutated, Prismatic = `'shiny'`) → "Spawn
    encounter" → `devSpawnEncounter` (`src/game.js`) makes an ordinary monster with the normal generator (word = object
    name, no photo → the generator's neutral colours, as the catalogue does) → normal `recordSighting` → ordinary
    discovery → ordinary battle/capture/rewards/collection. No `m.test`, no TestRoster. Bypasses only the camera,
    recognition, encounter/rarity/variant rolls, first-hunt rules and object locks; it never reads or writes `S.enc`
    (locks, pity) or photo statistics. The one-per-slot capture rule applies unchanged. Repeatable.
  - **Give items:** the 8 bag items and 4 crafting materials (not coins/XP/RP); positive whole number 1–999 per grant,
    resulting total ≤ 99,999; immediate save (`devGrantItem`).
  - **God Mode (HP protection only):** new setting key `S.settings.devGodMode` (default off; the retired test-battle key
    `settings.godMode` is ignored, so an old "on" does not carry over). Decided once per battle in `newBattle`; applies to
    every real battle (camera hunts and custom encounters). Enemy hits and poison/burn are rolled exactly as before (same
    RNG use, statuses, drain) but the events carry `dmg: 0, god: true, blocked: N` and no HP is taken; `finishBattle`
    never saves less HP than at the start. No free specials, items, traps or captures any more. UI: "GOD MODE · HP
    PROTECTED" in battle, "BLOCKED" floats, combat-log notes, a Hunt-screen reminder while on.
  - Guards in the game logic: `devToolsOn(S)` = `DEV_TOOLS === true` AND `S.settings.devUnlocked === true`; every action
    re-checks it, and `godOn(B)` re-checks `DEV_TOOLS`, so a release build ignores even a forced flag.
  - Retired: Quick Monster Test Mode, Instant capture, the test collection UI and test-battle save restore, the old God
    Mode. The old storage key `snapmon.testroster.v1` is left untouched and unread (nothing imported, nothing deleted);
    old `quickTest`/`instantCapture`/`godMode` settings stay inert in saves. Save format 3 unchanged (one additive
    setting). Field-test mode and recognition diagnostics kept.
  - Tests: `tests/devtest.js` (rewritten: validation of ids/rarities/variants, all 2,308 objects spawn as themselves,
    real flow + reload + backup code, identical rewards, locks untouched, grants and limits, release + locked refusals),
    `tests/god-mode.js` (rewritten: HP never drops incl. status damage, identical RNG/events otherwise, no free
    items/specials/traps/captures, saved HP, off again, release refusal), new `tests/e2e-devtools.js` (412/320 px),
    rewritten `tests/e2e-godmode.js` (camera hunt + custom encounter), `tests/e2e-android-web.js` (release configuration
    calls the actions directly), adapted `e2e-v044`, `unique-capture`, `e2e-unique-capture`, `encounter-lock`,
    `curated-refresh`, `combat-log` (God Mode battles now real battles; the one second-person engine line "Poof! You
    vanish…" whitelisted). `gameplay-baseline` hashes the historic test-odds constant so its frozen recording stays
    valid; `rules-trace`/`gameplay-baseline` recordings unchanged (battle maths identical with God Mode off).
  - Known limit: a custom spawn counts as a sighting, so on a brand-new save it would use up the first-hunt guarantee
    (not relevant to the owner's save).
  - **Build 18** (run 45788403813, commit `45dbff1`, versionCode 1018, `0.6.0-dev.18+45dbff1`): all three jobs green on
    the FIRST attempt (fast suite, APK + all release-configuration checks incl. direct developer-action calls refused,
    emulator incl. recovery drill from build 15's code). APK SHA-256
    `2fa3ff390b5f73f3e8ad4809f3df72b8033c487135322e3b007c2f57bf452672` (72,307,966 bytes), same certificate
    73a7e01f…ffe161, CAMERA only; artifact `SnapMon-Dev-APK-0.6.0-build-18` (id 15101249478), expires 2027-02-24.
    **Owner phone-tested build 18 on 2026-11-26** (custom encounter, search/spawn, capture, items, God Mode OK); added to
    `tools/android/recovery-points.json` (ownerVerified + save-compat ref). Build 15 stays the primary milestone/drill.

- **Families vs variants + special-variant sprite finish (2026-11-26, owner request; Android branch, not merged, nothing
  published).** Owner's screenshots: a Prismatic Common baby bottle showed a "Mutated" family chip; the family filters
  listed Spectral and Mutated.
  - Root cause (two parts): (1) `monsterFamily` overwrote `m.fam` with 'spectral'/'mutated' for those variants; (2) eight
    categories had the Spectral/Mutated tables as their native family (book, cloth, mirror, clock, instrument →
    Spectral, 229 objects; toy, trash, bug → Mutated, 152 objects) — the baby bottle is a toy. One field (`m.fam`) did
    two jobs: player-facing family and combat nature (stat multipliers, weaknesses, family moves, material).
  - Fix (smallest safe split, no balance or save change): stored `m.fam` = combat NATURE, unchanged for new and old
    monsters. The shown family is derived, never stored: `familyOf(m)` / `objectFamily(id)` (`src/game.js`) from the
    object (identical for every rarity × variant), always one of `FAMILY_IDS` (6 real families, `src/data.js`). No new
    family: `CATEGORY_FAMILY` maps book/mirror/instrument/toy/trash → Household, clock → Mechanical, cloth/bug → Organic
    (shoe and bag were already Organic). Object-less legacy monsters: stored fam if real, else category family.
  - UI: family chips (discovery, Intel, detail, encyclopedia entry), battle header (family + variant), family filters
    (6 real families, stale filter → all) in Captured/Encyclopedia; Guide weakness table = 6 families + "Spectral
    variant"/"Mutated variant" rows + a note that books, clothes, mirrors, clocks, instruments fight like Spectral and
    toys, trash, bugs like Mutated whatever their family; battle "Weakness hint" no longer names a family; Gear material
    text reworded. No variant filter added (owner: avoid new UI).
  - Consequences, stated to the owner: those 381 objects and Spectral/Mutated variants keep their previous weaknesses,
    moves and stats, so a Household book is weak to what Spectral monsters are weak to. Aligning their combat with the
    real family would be a separate, owner-approved balance change. Statistics `famSeen`/`capByFam` (quests "Family
    Reunion", "Household Pest Control") now count real families for new sightings/captures; older 'spectral'/'mutated'
    keys stay (no progress removed). The catalogue (unchanged, not deployed) still prints the nature as "family".
  - Sprites (`src/sprites.js` `variantFx`, `renderSprite(…, { fx })`, used by `spriteURL` only): painted on whole grid
    cells after `buildGrid`/`buildPalette` (both unchanged → sprite baselines identical; Mutated pixel rewrite
    untouched; Normal sprites byte-identical). Spectral: solid cyan rim + dithered halo, body at 84% opacity + faint
    scanlines (old blurry CSS drop-shadow/opacity removed). Mutated: mottled acid-green rim + 2–3 faint pixel stink
    wisps. Prismatic: rainbow rim, two-stripe diagonal glint, three pixel sparkles in the image; on large sprites six
    crisp CSS plus-sparkles twinkle (steps, off under reduced motion; old blurry glow removed — the discovery reveal
    animation had been cancelling it anyway). Variant images get a 2-cell transparent margin; CSS `img.vfx { scale:
    1.1 }` keeps the monster the same size as a Normal one (`pxCls` in `src/ui.js`). Static, cached per DNA: no
    per-frame work. Catalogue calls `renderSprite` without fx → unchanged.
  - Tests: new `tests/family-variant.js` (all 2,308 objects × 5 rarities × 4 variants = 46,160 monsters: real family,
    identical to build-18 generator output; old-save cases; build-18 backup code; battle weaknesses; stats keys) and
    `tests/e2e-family-variant.js` (412/320 px: discovery, battle header, Intel, Captured, detail, Encyclopedia, filters,
    vfx sizes). rules-trace, gameplay-baseline, generator-snapshot, sprite baselines unchanged.
  - **Build 19** (run 45834171150, commit `b8feda3`, versionCode 1019, `0.6.0-dev.19+b8feda3`): all three jobs green on
    the FIRST attempt (fast suite incl. the new tests, APK + release-configuration checks, emulator incl. recovery drill
    from build 15's code). APK SHA-256 `28f854475943d168adefbaf6be379405bcb71c86adb9bfe5ef36bdf7d407b6aa` (72,312,542
    bytes), same certificate 73a7e01f…ffe161, CAMERA only; artifact `SnapMon-Dev-APK-0.6.0-build-19` (id 15125547176),
    expires 2027-02-24. **Owner phone-tested build 19 (2026-11-26): families show properly**; recorded in
    `recovery-points.json`.

- **Combat model 2 + glowing variant outlines (2026-11-26, owner request; Android branch, not merged, nothing
  published).** The owner asked that families truly decide combat and that the variant outlines glow.
  - Model: OBJECT → one family (6 only; `FAMILIES` lost its Spectral/Mutated tables; the eight categories now carry
    their real family in `CATEGORIES`) → base stat multipliers, weaknesses/resistances, family moves, family material.
    RARITY scales as before. VARIANT (`VARIANTS`, `src/data.js`) adds on top, never replacing the family: Spectral HP −8%
    ATK +5% SPD +15% + move Soul Siphon (drain) + 2 Ectoplasm; Mutated HP +8% ATK +12% DEF −5% + Acid Spew (poison 55%)
    + 3 Goo (kept); Prismatic +8% all stats (kept) + double coins (kept) + 1 Prism Shard at every rarity (before: only
    Rare+). Capture ×0.85 for variants, odds, cooldowns, unique slots, dev tools unchanged. Object signature/kit/legend
    moves unchanged; every variant of an object now draws the same kit moves (the family used to change with the
    variant). Variant move key `variant` (not a curated slot).
  - Old vs new numbers: `docs/review/COMBAT_MODEL_2.md` (`node tools/combat-report.js 17bb241`). Normal monsters of
    every other object are identical to build 19 (rules-trace unchanged; tests/family-variant.js compares 19,270).
    Simulated level-6 battles: Spectral used to be trivial with the Pistol (99.7% wins) and hard with the Sword (61%);
    now ~79–83% either way; the eight categories' Normal monsters follow their family's weaknesses (Sword stronger
    against them, Pistol weaker).
  - Saves: format 3 unchanged; monsters stamped `cv: 2`. `migrate()` rebuilds every unstamped monster (build ≤19, old
    backup code, caught after a rollback) via `rebuildCombat` (same object/rarity/variant/level/seed → current family,
    stats, moves, curated move names; look, name, lore, level, XP, id, nickname kept), sets encyclopedia families and
    drops 'spectral'/'mutated' statistic keys. No mixed records after any load path; older builds still open the save.
    The owner's save needs NO reset. Lost by design: the old first-hunt −20% nerf on a rebuilt first monster.
  - UI/Guide: Guide weakness table = 6 families (+ material), new Variants table (stats, move, reward); misleading
    "some objects fight like Spectral" text removed. Intel: family hint again + a variant line; "VARIANT MOVE" tag.
    Results: "<Variant> bonus included: …" listed separately. Gear material text generated from the data.
  - Glow (`src/sprites.js` `variantFx`/`paintHalo`): 2-cell crisp rim + two blurred halo passes (canvas `filter: blur`,
    shadowBlur fallback) fading outward; Spectral body 86% opaque with the halo cleared underneath (not washed out);
    Prismatic rainbow halo widest; Mutated wisps outside the rim. Image margin 6 cells (52×52), CSS `img.vfx { scale:
    1.3 }`; variant cards may spill the glow into the grid gap (`.mcard:has(img.vfx) { overflow: visible }`). Before/
    after sheet: `docs/review/variant-glow-before-after.png`. Emulator step 6c renders all variants in the real Android
    WebView, checks blur support and the fading halo, and screenshots cards + a Prismatic battle.
  - Tests adapted on purpose (comments in each): gameplay-baseline + generator-snapshot re-recorded; identity (kit
    power range without the removed tables), ability-keys (variant key; the same-name cooldown case now in all three
    forms of the pin cushion), curated-pipeline (legend/Ultimate no longer differ by variant; inventory regenerated),
    save-compat (forward check allows exactly the rebuilt combat fields and verifies them). family-variant rewritten.
  - **Build 20** (run 45849271839, commit `4349de8`, versionCode 1020, `0.6.0-dev.20+4349de8`): all three jobs green on
    the FIRST attempt (fast suite, APK + release-configuration checks, emulator incl. recovery drill from build 15's code
    and the new step 6c: canvas blur supported by the emulator's WebView 113, halo alpha 1→3→7→17→34→72 before the
    crisp rim; screenshots in artifact `emulator-screenshots-attempt1`). APK SHA-256
    `8867b3a5b14ee37d23f45bdfb504c20628ee9913376f5dc99d051d418a6c097c` (72,314,826 bytes), same certificate
    73a7e01f…ffe161, CAMERA only; artifact `SnapMon-Dev-APK-0.6.0-build-20` (id 15133732712), expires 2027-02-24.
    CI-green, NOT yet phone-verified.

- **Owner phone-tested build 20 (2026-11-27): passes; the variant glow looks right.**

- **Battle polish before the next milestone (2026-11-27, owner request; Android branch, nothing published).**
  - **Battle-screen flash (root cause reproduced):** `.overlay` has `animation: fadeIn .2s` (opacity 0 → 1). Critical
    hits and Ultimates called `anim($('.overlay'), 'shake')`: `.shake` replaced the overlay's animation and, when the
    class was removed 700 ms later, Chromium started `fadeIn` again on the same element → the whole battle went to
    opacity 0 and back over ~0.2 s and the Hunt screen showed through (owner's phone video). Measured in Chromium on
    build 20's code: overlay opacity 0 at ~1.1 s after a forced crit. Fix: the shake targets the overlay's inner content
    (`shakeTarget()`, also for the discovery shake); `.overlay.battle` has its own opaque background, no backdrop blur
    and no fade-in from transparent (it replaces the full-screen discovery scene directly). Tests sample the overlay's
    opacity on every animation frame through sustained battles: `tests/e2e-battle-polish.js` (Chromium, 412/360/320 px,
    ~1,800 frames each, min opacity 1) and emulator step 6d (real Android WebView). Remaining risk: phone-specific
    WebView compositing cannot be proven by CI; the owner re-checks on the phone.
  - **Combat log amounts:** hit events carry read-only fields from the engine's own calculation (no extra random
    numbers): `lost` (HP actually taken, overkill-aware), `neutral` (the same hit at ×1 effectiveness, same roll and
    crit, game rounding) and `noCrit` (the same hit without its critical). The log shows e.g. "−6 HP · Ballistic ·
    resisted −2 HP (8 → 6)", "critical hit +4 HP", "super effective +3 HP (9 → 12)", "(hit for 38, only 36 HP left to
    take)", and "resisted (no HP difference after rounding)" when the minimum-1 rule makes them equal. God Mode stays
    "N blocked by God Mode", never "resisted". Defence and ATK/DEF statuses remain part of the base damage (not broken
    out). The log's start line now says "Prismatic"/"Spectral" (was the raw stored id). `tests/damage-breakdown.js`
    verifies `neutral`/`noCrit` by replaying each of ~1,360 strikes with identical random numbers against a neutral
    target / with the crit roll failing. rules-trace and gameplay-baseline leave out only these three fields and still
    match their recordings exactly: no damage, odds or outcome changed.
  - **Energy number:** "N/100 energy" under the hunter's energy bar (`energyText`, updated with the bars after every
    action); the bar width is now energy / MECH.energy.max (max 100, unchanged).
  - **Build 21** (run 45985217164, commit `9f20042`, versionCode 1021, `0.6.0-dev.21+9f20042`): all three jobs green on
    the FIRST attempt (fast suite incl. damage-breakdown and e2e-battle-polish, APK + release-configuration checks,
    emulator incl. recovery drill from build 15's code; step 6d in the real Android WebView 113: 170 frames, 12 critical
    hits, minimum overlay opacity 1; energy number matches). APK SHA-256
    `840d6c5eadd1de15eb8701701073f2e4d708fc1142784c7b2053546533d36c4b` (72,316,178 bytes), same certificate
    73a7e01f…ffe161, CAMERA only; artifact `SnapMon-Dev-APK-0.6.0-build-21` (id 15192375825), expires 2027-02-25.
    CI-green, NOT yet phone-verified. Not archived (milestone only after the owner's approval).

- **Owner phone-tested build 21 (2026-11-27): all features work** (damage breakdown, energy number, flash fix);
  recorded in `recovery-points.json`, RECOVERY.md and save-compat (9 older versions now).

- **Two tweaks before the next milestone (2026-11-27, owner request; Android branch, nothing published).**
  - Combat log: a critical's extra damage reads "critical bonus: +N damage" (was "critical hit +N HP", which looked like
    healing); a critical with no whole-point bonus reads "critical hit (no extra damage after rounding)". Same numbers
    as build 21 (engine `noCrit`). `tests/damage-breakdown.js` pairs every hit event with its log line (hunter and
    monster crits, specials, multi-hits, God Mode) and checks the exact bonus; a forced zero-bonus crit is covered.
  - Developer Custom encounter: **Monster level** field (empty = Auto = the previous rule: hunter level + rarity bonus;
    or a whole number 1–100). The level goes into `createMonster({ level })` BEFORE the seed and stats are drawn, so
    the stats are the generator's for that level/family/rarity/variant/seed; Auto and camera hunts draw exactly as
    before (rules-trace unchanged). `createMonster` honours a fixed level only when DEV_TOOLS is true; `devSpawnEncounter`
    still requires unlocked developer tools and validates the level ("whole number from 1 to 100"). Selection kept in
    `ui.devSel` for repeated spawns. Tests: devtest section 8 (560 fixed-level spawns, invalid inputs, real capture +
    reload, one-per-slot ignores level, release build refuses / ignores), e2e-devtools 2b (412/320 px).
  - Next milestone prepared: `docs/milestones/NEXT-MILESTONE.md` (contents, evidence, recovery). Publication only after
    the owner phone-tests that exact build and approves it.
  - **Build 22** (run 46000181733, commit `0681beb`, versionCode 1022, `0.6.0-dev.22+0681beb`): all three jobs green on
    the FIRST attempt. APK SHA-256 `450721e1ad9da7ea867fb41f57b1d8dee4921436789fd6edcccd5e6d267d8000` (72,317,142 bytes),
    certificate 73a7e01f…ffe161, CAMERA only; artifact `SnapMon-Dev-APK-0.6.0-build-22` (id 15198622185), expires
    2027-02-25. **Milestone VERIFY run 46004930826 passed** on the original artifact (publish skipped). Proposed tag
    `android-dev-b22`. CI-green, NOT yet phone-verified; nothing published.
  - **2026-11-27: owner phone-verified build 22 and approved it** ("I approve publishing build 22 publicly"). Milestone
    PUBLISH run 46013514833 (default branch workflow, original CI artifact re-verified) → annotated tag `android-dev-b22`
    on `0681beb` + GitHub PRE-release with `snapmon-dev-0.6.0-dev.22-0681beb.apk`. Build 22 = PRIMARY recovery
    milestone and the emulator drill commit (`recovery-points.json`); build 15 = historical milestone, archive kept. No
    website merge, no Pages deployment.

- **Village Laboratory (2026-11-30, owner assignment; EXPERIMENT branch `feature/android-village-lab` only).**
  - Base `b4033d2` = build 22 game code `0681beb` plus its recovery docs.
  - Not merged, nothing published, no tag, no milestone. `ccr-6eaf78d0-vj87lh` and the Pages branch are untouched.
  - Audit: `docs/village-lab/TECHNICAL_AUDIT.md`. Report (screenshots, numbers, tests, checklist): `docs/village-lab/PROTOTYPE_REPORT.md`.
  - Settings → Developer & testing → *Village Laboratory (EXPERIMENTAL)*. Three renderers of the same village: three
    enterable buildings and ten exact game monsters as fixtures, made by `createMonster` with a throw-away state and fixed seeds.
    - A: Canvas2D top-down.
    - B: Canvas2D 2:1 dimetric, column-sliced depth.
    - C: Three.js 0.170.0, vendored in `src/village-lab/lib/` (MIT), orthographic 3D with billboards.
  - Shared to all three: fixed camera with pan and pinch, nine interiors, Back order (card → room → village → chooser
    → Settings), diagnostics, benchmark, 10/25/50 residents.
  - Isolation and release guard:
    - lab state is in memory only; no save field, no storage;
    - `build-web.js` leaves `src/village-lab/` out without `--dev-tools`; `check-web.js` fails a release package that contains it;
    - `ui.js` and `host.js` refuse unless `DEV_TOOLS` is on and the tools are unlocked.
  - Tests: `tests/village-lab-model.js`, `tests/e2e-village-lab.js`, packaged-app checks in `tests/e2e-android-web.js`,
    emulator step 6e.
  - CI run 26 (commit `604db9f`): all three jobs green on the first attempt, including emulator step 6e and the
    recovery drill from build 22's code.
    - Artifact `SnapMon-Dev-APK-0.6.0-build-26`: versionCode 1026, `0.6.0-dev.26+604db9f`, 72,604,189 bytes (+287 KB over
      build 22), APK SHA-256 `c1136e14…a5e025c`.
    - Same certificate `73a7e01f…ffe161`, CAMERA only; expires 2027-02-28.
    - Run 24 failed because `vendor/` is git-ignored (Three.js moved to `lib/`); run 25 was cancelled by a newer push.
  - NOT phone-verified; not a recovery point. Open design questions:
    - B or C for further exploration;
    - roof fading for occlusion;
    - sprite flipping;
    - capacity, residents' roles, and how the village connects to collecting.
    No village mechanics exist.

- **Owner phone check of Village Laboratory build 26 (2026-11-30).** High-end Android phone, 120 Hz.
  - Benchmark with 50 residents: about 120 fps in every scene for A, B and C; C's village takes about 3 ms of JS per
    frame. There is one slow first frame per renderer (0.3–0.6 s), none on later visits.
  - Pinch zoom and the day/dusk/night cycle feel good. C ran 5+ minutes with no noticeable heat or battery drain.
  - The owner is **leaning towards C** (looks and feels best); the art direction is still open.
  - Later request: zoom out further on the full village view.
  - Details: `docs/village-lab/PROTOTYPE_REPORT.md` §6b. Build 26 is NOT a recovery point; the branch is still not merged.

**Next priorities (2026-11-30, Village Laboratory):**
- Owner continues testing build 26. Next: a discussion of the art direction (leaning C) and of the village design.
- Later: allow more zoom-out on the village view.
- No merge, release or village mechanics without approval.

**Next priorities (2026-11-27, after the milestone):**
- Build 22 is the primary milestone (`android-dev-b22`). Keep a private copy of its APK + provenance outside GitHub.
- No further releases, deployments or merges without approval.

**Previous priorities (2026-11-27):**
- Owner: install build 21 (battle polish) as an update over build 20 (backup code first) and re-check the flash, log and
  energy on the phone. Archiving a milestone only after the owner's explicit approval (build 15 stays primary).

**Previous priorities (2026-11-26, latest):**
- Owner: install build 20 (combat model 2 + glow) as an update over build 19 (backup code first; no reset needed) and run its
  phone checklist; judge the glow on the phone.
- No further releases, deployments or merges without approval.

**Previous priorities (2026-11-25):**
- Owner: install build 17 as an update over build 15 (backup code first) and run the unique-capture phone checklist.
- Done 2026-11-25: owner confirmed the live catalogue works and the website shows the "moved to the app" notice.
- No further releases, deployments or merges without approval.

**Previous priorities (2026-11-24):**
- Owner: download build 14 (expires 2026-12-24) and the new build; decide whether to archive build 14 as a milestone;
  look at the catalogue-only preview and decide on the website switch; keep 2 backup codes.
- Merging the Android branch into the Pages branch still needs the owner's approval (it would also enable the
  "Run workflow" buttons for the APK and milestone workflows).

**Earlier priorities (2026-11-18, partly superseded):**
0. Android dev APK: owner adds `ANDROID_DEV_SIGNING_SEED`, installs the APK from the Actions artifact and runs the
   phone checklist (`docs/ANDROID.md`); then decide whether to merge the Android branch into production (adds the
   workflow's "Run workflow" button; the website itself is unaffected).

1. Catalogue conflict markers (accordion, i_academic_gown, x_3d_printer, x_acorn_cap): closed 2026-11-17. The owner
   found no conflict box (all fields show "Looks good"); catalogue-only, the live game already has the chosen text.
2. Sprite review: done (v0.6.0 redesign of 672 sprites, owner satisfied). New sprite notes, if any, go through the
   same flow: Sprite review → Export sprite fixes.
3. Later approved batches through `node tools/campaign.js patch <batch> <file> --approved-edit` (writing). Sprite and
   mapping notes become design or recognition tasks.
4. Later: name/flavour UI refinements (postponed redesign); Android: low-memory/device testing, then a Play release plan.

## 5. Open issues / known limitations

| Issue | Status | Notes / files | Next action |
|---|---|---|---|
| Brief freeze after the camera shutter with **Force CPU backend** (developer option) | Mitigated in v0.4.4, needs phone check | The CPU detector (TF.js CPU backend) runs on the main thread for ~1 s; see section 6. `src/ui.js` `paintFirst`, `recognizeFlow`. | Phone test: the Analysing screen should now appear immediately with the photo, sweep still moving; only the clock text pauses. A full fix needs the detector in a worker (not planned). |
| Same freeze for real players whose phone cannot use WebGL | Same mitigation | Rare: only phones where WebGL fails fall back to the CPU detector. | As above. |
| ~730 objects use their category's general shape | Known | Plants, animals, clothes, cakes/pies, cups, household bottles… where the shape fits. Every food, fruit and vegetable has a design since v0.4.5. | Add designs/rules for the worst cases found in QA (`FOOD_RULES`/`DESIGN_RULES` in `src/objects.js`). |
| Curated writing: some lines imperfect | v0.5.0: all 2,308 objects live, released as is by decision | Corrections one field at a time (section 4, editing path), found via the planned catalogue. Previously: "only 60 objects curated" (v0.4.6/v0.4.8). | `content/curated/`, `src/curated-data.js` (generated). Same-name shared cooldown (`cdWith`, 4 configs) kept for compatibility. | Catalogue review; phone checking before full coverage. |
| "Sausage" is recognised as the hot-dog object | Known (v0.4.5) | The recogniser vocabulary maps the label to `hotdog`; since v0.4.5 that object has meat lore/moves. A separate sausage needs a vocabulary change (engine change + lab run). | Only if requested. |
| Approximate bodies kept (seals, stingray, mobile toy, mouthguard) and ImageNet name collisions (kite, crane) | Audited, kept with reasons (v0.4.9 branch) | `docs/review/MAPPING_AUDIT.md`, `docs/review/audit-sheets/04-review-queue.png` | Design work / new identities later; ImageNet "kite"/"crane" collide by name. |
| Starfish caught from "sea urchin" photos before the audit | Known | Stored `m.label` = "sea urchin" would allow a migration | Proposed separately; not automatic (could alter genuine starfish if labels were noisy). |
| Existing monsters keep their old family/moves (e.g. a Mechanical spoon) | By design | Saved monsters never change family, moves' numbers or stats without consent (since the Pilot 02 integration their curated TEXT — name, lore, move names — is refreshed automatically, see section 4); "Update its look" offers the new body/text for redesigned objects (energy drink), not family or stats. (The retired test collection is no longer shown.) | None. |
| Legendary moves: only the legend move and Ultimate are unique | Known (v0.4.5) | Signature + one kit move can repeat within the object's group; numbers come from shared archetypes (balance). | Hand-written legendary moves only if requested. |
| Some borrowed designs are approximate (drone → helicopter, microscope basic) | Known | `docs/identity-designs-*.png` | Improve when found in QA. |
| Hardware camera zoom untested on a real phone | Open | `src/platform.js` zoom; digital zoom fallback tested in browser. | Phone test. |
| Real GPU (WebGL) detector vs CPU differences on phones | Unmeasured | Measured only on a software GPU (≤ 0.0001). `docs/RECOGNITION.md`. | Optional lab work. |
| Android dev APK not yet tested on a real phone | Open (2026-11-18) | Automated: CI tests, Chromium with fake bridge, Android 14 emulator. Camera prompt/preview, real WebView GPU/WASM speed, memory and heat unverified. | Owner phone checklist, `docs/ANDROID.md`. |
| APK updates need the stable signing secret | Resolved 2026-11-18 (secret set; builds 8 and 9 same certificate) | Without `ANDROID_DEV_SIGNING_SEED` each CI build has a different key and cannot update the last one (uninstall = saves lost). | Add the secret once (`docs/ANDROID.md` → Signing). |
| HUD covered the top of every screen in the Android app (build 9) | Fixed on the Android branch (layout reserves the status-bar inset) | `index.html` `#app`/`.sheet`; `tests/e2e-layout.js` | Owner re-checks on the phone with the next build. |
| Quiet objects: a different suggested object for the same physical thing is not locked | Known (2026-11-24) | The lock is per confirmed object type (`S.enc.quiet`); alternatives the lens itself offers are other objects | Only if the owner wants the lock widened to all suggestions of a missed photo. |
| A few Settings texts say "in this browser" inside the Android app | Known, cosmetic | Website wording; correct there. | Adjust wording when the app is closer to release. |
| Build 14 APK artifact expires 2026-12-24 | Open (historical point; build 15 is archived) | Uploaded with the old 30-day retention | Owner downloads a copy if wanted. |
| Real Firebase sign-in on the catalogue-only site | Resolved 2026-11-25 (owner: catalogue works on the live site) | Same origin, no domain change | None. |
| Rolling back below v0.4.3 shows redesigned new monsters as blobs | Known, documented | `docs/RELEASING.md` | None unless rolling back. |

## 6. Resolved issues (with the release that fixed them)

- **Spectral/Mutated shown and used as families** – a Prismatic baby bottle showed "Mutated"; eight categories and the
  Spectral/Mutated variants fought with Spectral/Mutated tables. Labels fixed in build 19; combat model 2 (families
  decide combat, variants layered on top, saved monsters rebuilt) in the build after 19 (Android branch, 2026-11-26).
- **"Starting camera…" stayed on screen** – CSS `display:grid` overrode `hidden`; now removed once frames show. v0.4.2.
- **"Recognition engine could not run" after the app was in the background** – lost GPU context/stopped worker left
  the engine "ready"; now self-check on resume, automatic reload from cache, Retry reinitialises. v0.4.2.
- **Settings jumped to the top on every change** – the sheet was rebuilt; now updated in place. v0.4.2.
- **No way to reject a confident wrong identification** – Wrong object before any roll. v0.4.2; countdown removed v0.4.3.
- **Legendary monsters had the same flavour text as Commons** – rarity- and object-specific lore. v0.4.2.
- **Light switch / security camera drawn as toolboxes ("Switchette", "Cameradrake")** – vocabulary objects borrowed
  their category's single template and lore; new templates + design rules + lore groups. v0.4.3.
- **SNAP usable while the engine was still waking** – SNAP and shutter now gated on engine readiness. v0.4.3.
- **Force CPU: blank (white/black) camera area after the shutter** – v0.4.4, mitigated (see below).
  - Cause: the shutter handler stopped the camera at once (blank `<video>`), built the Analysing screen and started
    recognition in the same task. With the detector on the CPU backend, TF.js computes synchronously on the main
    thread for about a second, so the browser could not paint the new screen; the blank camera area stayed visible.
  - Change: the camera frame is paused (not cleared), the Analysing screen with the photo is shown, the photo is
    decoded and two frames are painted, then the camera is released and recognition starts. The scan sweep now
    animates with `transform` (compositor), so it keeps moving during the CPU work; only the elapsed-time text waits.
  - Not a full fix: the main thread is still busy for that second on the CPU backend. Moving TF.js into a worker
    would fix it fully but is a larger change; rejected for now as disproportionate for a developer option.

- **Energy drink drawn as a burger ("Drinkling"), other drinks/foods/vegetables in their category's single shape** –
  vocabulary objects with no design rule used the category template (food → burger) and the category's lore/moves.
  New `FOOD_RULES` (drinks, meat, seafood, dairy, sauces, bowls, dumplings, bread, breakfast, pantry, vegetables, greens,
  nuts, sweets) with the `meal` template and new produce shapes; each kind has lore and a move kit. v0.4.5.
- **Spoon was Mechanical with Nail Gun/toolbox text; pen had door/lock text** – named objects in a broad category
  (tool, keys) used its family, signature name and lore. `NAMED_GROUPS` + `GROUP_FAM` give them a fitting group and
  family (kitchen/office → Household). v0.4.5.
- **Legendaries shared "the Last Machine" titles and the same moves** – titles were per family, moves drawn with a
  per-category seed from the family's 3 moves. Now title, legend move and Ultimate carry the object's name; legendary
  lines always name the object; test checks all ~2,300 objects. Every rarity draws moves from its own object's kit. v0.4.5.

- **Catalogue stopped saving on every device (store over the localStorage limit)** – one ~7.6M-character value vs
  ~5M allowed; reviews moved to IndexedDB with a visible "Not saved" banner; cloud reads made incremental. v0.5.5.

- **672 sprites looked nothing like their object** (owner's sprite review: generic family bodies such as one fish for
  every fish, a candle for a bonfire, a hat for a bearskin) – each got its own design. v0.6.0.

## 7. Testing and verification

- **Automated (CI on every deploy, `pages.yml`):** logic (`sim`, `rules-trace`, `gameplay-baseline`, `ability-keys`, `generator-snapshot`, `curated`, `curated-pipeline`, `curated-refresh`, `god-mode`, `guide`, `lore`, `identity`, `devtest`,
  `migrate`, `labels`, `clip-fusion`, `color`, sprite regressions) and browser tests in headless Chromium with a fake
  camera (`e2e`, `e2e-engine` with the real TinyCLIP worker and a tiny test model, `e2e-nav`, `e2e-qol`, `e2e-v044`, `e2e-godmode`, `e2e-curated`).
- **Real-model lab (`lab.yml`):** runs the real models on ~150 labelled Wikimedia photos when engine/lab files change
  (GPU vs CPU equivalence). Results in `docs/RECOGNITION.md`.
- **Android app (`android-apk.yml`, feature branch):** the full website suite (`tools/android/run-tests.sh`) +
  `tests/android-packaging.js`, `tools/android/check-web.js` (SHA-256 of every packaged engine file), `tests/e2e-android-web.js`
  (packaged game with the real engine and a fake native bridge in Chromium), APK checks (package, permissions,
  signature) and `tools/android/emulator-smoke.js` (real APK on an Android 14 emulator: saves across force-stop,
  wiped WebView storage and update install; engine + recognition; Back). Emulator ≠ phone.
- **Android-centric division (2026-11-24):** fast suite (`tools/android/run-tests.sh`: Node + headless Chromium on the
  current source, incl. `save-compat` and the staged catalogue site) → packaged game with the real engine and a
  mocked native bridge → Gradle/APK checks → emulator (real APK: storage, update, recovery drill, Back, permission,
  system bars, offline engine). Phone: camera, speed, heat, device quirks.
- **Manual:** only the developer's Android phone. Anything not tested there is marked "needs phone check" in reports.
  Headless tests cannot reproduce Android graphics glitches or real camera hardware (zoom, permissions UI).

## 8. Consequential technical decisions

- **Design revisions instead of in-place redesigns (v0.6.0)** – an object's previous design stays available (`visPrev`)
  and new monsters carry body shape `obj2`, so captured monsters never change look silently; "Update its look" moves
  them on request. Chosen over changing the shared builders, which would have redrawn saved monsters and borrowers.
- **Catalogue storage and reads (v0.5.5)** – reviews in IndexedDB (no practical size limit) rather than localStorage;
  cheap cloud reads by an incremental `updatedAt > newest − 1 day` query instead of Firestore's persistent cache, so
  the Firebase SDK still keeps nothing on disk on a work PC. A save failure is a banner, never only a toast.
- **TinyCLIP on WASM for everyone (v0.4.1)** – WebGPU changed outcomes on ~4.5% of photos; consistency chosen over
  speed. Phone timing ~1.15 s per analysed region, judged acceptable by the developer. `docs/RECOGNITION.md`.
- **No timer on identifications (v0.4.3)** – the developer prefers explicit confirmation.
- **Existing monsters keep their saved look (v0.4.3)** – redesigns apply to new monsters; an opt-in, undoable
  "Update its look" exists. Chosen over silent migration.
- **Rule numbers centralised in `MECH` (v0.4.2)** so the Guide shows real values; a fixed-seed trace proves balance
  is unchanged.
- **Developer tools behind `DEV_TOOLS` + 7 taps on the version line** – `DEV_TOOLS` must be set to `false` for a
  public/release build; this removes the developer menu, Force CPU, field tests, Quick Monster Test Mode and God Mode
  (the engine itself refuses God Mode without DEV_TOOLS). The hidden menu is not security in a public web build.
- **Android = Capacitor 8 + Android System WebView, game served from the APK (2026-11-18)** – one shared codebase;
  native-only behaviour behind `window.SNAPMON_NATIVE`/`Platform`; the Pages build untouched. Rejected: loading the
  website in a WebView (breaks offline, ties the app to the site).
- **App saves separate from Chrome; native file mirror (2026-11-18)** – owner's decision: no import of browser
  progress; localStorage kept as the synchronous store (no change to the `Platform.storage` contract) with an atomic
  native copy and newest-wins restore, instead of an async Preferences store that would have required reworking saves.
- **Android-only, rollback by forward update (2026-11-24)** – Android refuses lower versionCodes, so a rollback is a
  new build containing older code (higher versionCode, same key), proven safe for the save by `save-compat` + the
  emulator drill; milestone archives keep the ORIGINAL CI APK (a rebuild is a different binary). The catalogue keeps
  its URL/origin (no Firebase domain change) in the staged catalogue-only site. Rejected: separate catalogue repo or
  domain (Firebase/auth changes, local data stranded), deleting browser files (the WebView and catalogue use them).
- **Deterministic dev signing key from one secret (2026-11-18)** – stable updates without committing or uploading a
  keystore; the Play upload key will be separate.
- **Quick Monster Test Mode stores test monsters outside the save** (`snapmon.testroster.v1`), never in the backup
  code; test battles restore the save afterwards. Chosen over marking monsters in the real collection.
- **Detector stays on TF.js in the main thread** (v0.4.4) – a worker would remove the Force CPU freeze entirely but
  was judged too large for a cosmetic developer-mode issue.

- **Move kits instead of family move pools (v0.4.5)** – each category/object group has 4 moves whose numbers come
  from shared archetypes (`MOVE_ARCH`, same ranges as family moves); the extra moves are picked per object. The battle
  trace was re-recorded on purpose; replaying it with the old move functions reproduced the old fixture exactly.
- **Unique Legendaries by construction (v0.4.5)** – generated from the object's own name rather than ~2,300
  hand-written entries; hand-written lines (`LORE_OBJECT`) are still used where they exist.
- **Recogniser vocabulary unchanged in v0.4.5** – identity fixes only change how a recognised object looks and fights.

- **Curated writing kept apart from the generators (Phase 1; HISTORY — since v0.4.6 `src/curated.js` is loaded and
  enabled, since v0.5.0 every object is curated)** – reviewed text in `content/curated/*.json`, keyed by
  exact object id, validated by `tools/curated.js`; at the time `src/curated.js` was not loaded by the game and `CURATED.enabled`
  was false. `monsterLore` has a guarded hook (no-op unless loaded and enabled; uses no random numbers). Only
  `reviewed` entries can ever apply; anything missing/malformed falls back to the generator. Chosen over editing
  `LORE_OBJECT` directly (mixes writing with code, no validation). Audit: ability names are identifiers in battle
  cooldowns (`e.cds[name]`) and in identity updates (signature name compared with the category's); monster names,
  moves and lore are stored on monsters and in backups; encyclopedia text (`speciesLore`) is computed live.
- **Curated writing at scale (2026-11-02):** batches of ~50 by theme with variety, fixed manifests, writer pass →
  separate editor pass → lint → developer approval; AI never sets "reviewed" (Pilot 02's status change was explicitly authorized by the developer). Monster names
  are live since the Pilot 02 integration (reviewed entries only, own switch `namesEnabled`). Data size: ~1.1 KB per approved object → ~2.5 MB for all objects;
  consider per-object lazy loading past a few hundred (not built).
- **Two regression baselines (2026-10-31):** `gameplay-baseline` (no text at all) must never change for wording work;
  `generator-snapshot` (text + names + save) changes only on purpose (curated activation re-records it, the gameplay
  baseline must still pass). Cooldowns by stable key, not display name; `cdWith` kept for exact compatibility rather
  than silently fixing the shared-cooldown quirk (a possible later balance decision).
- **Curated refresh of saved monsters (Pilot 02 integration):** automatic, per content revision, text fields only,
  chosen over a save reset (no data loss, deterministic, reversible via the one-time backup and plain-string rollback).
  One backup key rather than one per revision so future batches never fill localStorage.

## 9. How to keep this journal

- Start of a session: read this file, then `git log --oneline -15` and `git tag` to see what changed since.
- After a meaningful feature, fix, release or decision: update sections 3–8 briefly (one line per item where
  possible). Move items from Open to Resolved with the fixing release. Do not paste chat transcripts.
- Never write secrets, tokens, passwords, personal data or photos here.
- Facts only: say "needs phone check" for anything not verified on the Android phone.

## 10. History: earlier stages (superseded; kept for reference only)

The notes below describe states that are NO LONGER current (e.g. "v0.4.5 deployed", writing "inactive" or "draft").
The current state is section 4.

- **State (at v0.4.5):** v0.4.5 deployed. All automated suites pass (see section 7). Phone playtest of v0.4.4 (with Quick Monster
  Test Mode): monsters now resemble their objects, except drinks/foods drawn as burgers, a Mechanical spoon, and
  Legendaries sharing titles and moves; v0.4.5 addresses these (needs phone check).
- **Lore overhaul Phase 1 (curated-writing foundation):** reviewed and approved by the developer, merged into
  production (no version bump; inert). Curated system stays disabled (`CURATED.enabled = false`, `curated.js` not
  loaded by the game or builds); `content/curated/` is empty. Live output frozen by `tests/generator-snapshot.js`.
  **Do not start the next phase without explicit approval.**
- **Curated Pilot 01 imported (2026-10-31), INACTIVE:** `content/curated/pilot-01-approved.json`, byte-identical to the
  developer's FINAL APPROVED file (sha256 2ab5752f…), on branch `content/pilot-01` (merged into `feature/ability-ids`). 10 objects (apple, x_light_switch,
  x_security_camera, x_energy_drink, forklift, microwave, rubber_duck, sock, padlock, book) × 5 rarities = 50 lore texts,
  40 proposed move names, all `reviewed` (= editorially approved, NOT activation). Validator: 0 errors, 0 warnings.
  Preview: `docs/review/pilot-01-preview.txt`. Generator snapshot still matches the pre-activation baseline; game,
  builds and saves unchanged; `CURATED.enabled`/`movesEnabled` false. Editorial notes (not acted on): some proposed
  legendary move names do not match the generated mechanics (legend move type / Ultimate effect come from the
  generator, and the Ultimate effect varies with Spectral/Mutated variants); light switch's signature override equals
  its current name. Activation needs separate approval.
  2026-10-31 developer-approved name fixes applied (lore untouched): padlock legend → Rusty Lockjaw, signature →
  Clack Clack Clack; light switch legend → Maximum Power, redundant signature override removed; microwave ultimate →
  Defrost Disaster; book signature → Papercut Barrage. Now 39 move names. Final developer decisions (2026-10-31):
  light switch ultimate → The Big Switch; rubber duck legend → Flaming Quack; energy drink legend → Caffeine Crash;
  book legend → Rewrite the Ending; "Wake-Up Call" kept.
- **Curated-writing pipeline + Pilot 02 drafts (2026-11-02), branch `feature/curated-pipeline-pilot02`, NOT merged,
  no release:** developer approved Pilot 01 on the phone and asked for names + lore + move names for all objects via
  an auditable pipeline. Built: `tools/inventory.js` (2,301 objects, coverage per layer → `docs/review/COVERAGE.md`),
  `docs/SNAPMON_WRITING_BIBLE.md` (editorial standard from approved Pilot 01), draft-only `names` field (schema 1,
  validated, never used by the game or copied by `build`), `needs-revision` status, batch workflow
  (`manifest`/`pack`/`progress`/`lint`/`review` in `tools/curated.js`). Pilot 02: fixed 50-id manifest, writer pass
  (250 names, 250 texts, 180 move names, all `draft`), independent editor pass in a separate context (80 issues:
  14 high, 44 medium, 22 low → `content/review/pilot-02-issues.json`), writer pass 2 addressing all highs and clear
  mediums (`pilot-02-writer-response.json`). Review: `docs/review/pilot-02-review.md`. Live game, Pilot 01 and
  `src/curated-data.js` byte-identical; builds not rebuilt (validator code in `src/curated.js` changed, runtime
  unchanged: rebuild dist when merging). Next: developer reviews Pilot 02 and decides per entry.
- **Pilot 02 editorial pass 3 (2026-11-02):** developer approved the pipeline but not yet the content; asked for a
  third pass on the remaining issues with 10 decisions (Bible strictly; legendary feats, not passive states; varied
  name structures; no cross-object joke repeats; specific fixes; keep i_hip; preserve good writing; fresh editor).
  Writer pass 3 (122 logged changes, `content/review/pilot-02-writer-pass3.json`) → fresh independent editor
  (`pilot-02-issues-pass3.json`: 7 high, 32 medium, 25 low) → pass 3b fixing all highs and substantial mediums
  (57 changes, `pilot-02-writer-response-pass3.json`). Open: 1 medium (office chair legendary kept as the developer's
  reference) + 14 low taste notes, all listed in `docs/review/pilot-02-final-report.md` (new `report` command).
  Still all draft; nothing merged or live.
- **Pilot 02 final editorial instructions (2026-11-02):** Bible updated (Uncommon = recognizable behaviour, unusual
  talent or small trick, magic optional; legendary achievements need not be physical; recognizability over technical
  accuracy, e.g. spiky sea urchins). Exactly five texts revised (`content/review/pilot-02-final-five.json`): sea
  urchin shell legendary, candle legendary punchline, tea bag epic, garden gnome legendary, egg uncommon. Dog uncommon
  and office chair legendary kept by decision. All 50 still draft, awaiting the developer's final approval.
- **Pilot 02 FINAL EDITORIAL APPROVAL (2026-11-02, developer):** all 50 objects approved, including the five final
  revisions: monster names, flavour texts and proposed move names accepted (`content/curated/pilot-02-draft.json` at
  commit 49ddad4). `docs/SNAPMON_WRITING_BIBLE.md` approved as the standard for future batches. No further editorial
  passes. Working state preserved on purpose: entries keep `"status": "draft"` in the file until the integration
  step (the status change is part of that approved implementation), nothing merged, deployed or rebuilt, monster
  names not activated. **Next phase (separate task, needs approval): plan safe integration of curated monster names
  and approved Pilot 02 content, incl. existing saves and the encyclopedia.**
- **Full curated-writing campaign (started 2026-11-02, developer-authorized, DRAFT only)**, branch
  `content/full-writing-rollout` (from production 550121b, v0.4.9). Baseline: 2,308 objects = 50 approved (Pilot 02)
  + 10 approved lore/moves needing names (Pilot 01) + 2,248 new; targets 11,290 new names and 11,240 new lore lines.
  Frozen manifest `content/campaign/manifest.json`, 22 thematic batches `content/batches/w01…w22`, tool
  `tools/campaign.js` (brief/ingest/status/immutable), tracker + handoff `content/campaign/TRACKER.md`, live counts
  `content/campaign/STATUS.md`. Pilot 01 names proposal kept outside `content/curated/`. Independent editor agent per
  batch → `content/review/<batch>-issues.json`. Nothing reviewed/merged/deployed; v0.4.9 Android playtest still pending.
  Progress (2026-11-03): **all 22 batches written** — 2,248/2,248 new objects, 11,290/11,290 names, 11,240/11,240
  lore lines, 9,934 move display overrides, all DRAFT; Pilot 01 names proposed 10/10; `campaign.js status` reconciles
  every registry ID; approved files byte-identical to baseline. Independent editor passes applied to all 22 batches
  (2,712 high / 6,042 medium issues; 8,943 fields patched); lint clean (only the accepted usb_key callback);
  curated/pipeline/refresh/rules-trace tests pass. Approval package + activation proposal (not performed):
  `content/campaign/APPROVAL_PACKAGE.md`; review sheets `docs/review/wNN-*-review.md`. Sensitive objects written
  neutrally and listed in TRACKER.md (bible, cigarettes, vape, matches, ballot box, i_slot as pier arcade machine,
  church pew/bell without religious content, all drinkware alcohol-free, medicines/cleaners/fuel as grown-up only,
  x_nutella written without the brand).
- **Recognition → identity → visual audit (2026-11-02), branch `feature/recognition-identity-audit`, NOT merged or
  deployed (awaits approval).** Trigger: phone test of v0.4.8, a photographed sea urchin spawned the Starfish. Root
  cause: Starfish carried the alias "sea urchin" (first registration wins in `ALIAS_INDEX`), so `objectForLabel`, the
  generated ImageNet table and the TinyCLIP vocabulary all routed it there; `x_sea_urchin_shell` (approved Pilot 02
  writing) was only reachable as "sea urchin shell" and was drawn as a fish (no design). Fix: alias moved
  (`EXTRA_ALIASES`), new round spiky body (`produce` shape `spiky`). New reusable tooling: `tools/audit-mapping.js`
  (inventory of every route: 1000 ImageNet, 80 COCO, 2941 TinyCLIP labels, 3,230 aliases, 2,303 objects; triage
  lint + recorded decisions; `docs/review/MAPPING_AUDIT.md`, `content/audit/*.csv`), `tools/audit-sheet(s).js`
  (labelled contact sheets of real sprites, `docs/review/audit-sheets/`), `tests/mapping-audit.js` (CI). Fixed
  identities (26 regression cases): sea urchin; drum (was Drink can); dice (Jigsaw puzzle); shopping cart
  (Wheelbarrow → curated Shopping trolley); ImageNet flowerpot (Cooking pot), Cardigan corgi (T-shirt → new
  `i_cardigan`), carpenter's plane (Airplane → new `i_plane`), stick insect (Walking stick cane) via `CLASS_OVERRIDES` in
  `tools/gen-labels.js`; sibling species with their own existing object: koala, gorilla, orangutan, guinea pig, llama,
  alpaca, wolf/timber wolf, moth, scorpion, slug, centipede, toad. Honest bodies for 57 objects (`VIS_FIXES`, visual
  only: never lore group/family/moves), e.g. tuning fork (was a guitar), fidget spinner (was a teddy; new `spinner`
  shape), electric switch (phone), sea turtle/krill/nautilus/anemone (fish), hats (T-shirt), snakes (lizard).
  `objectForLabel` resolves whole ImageNet class strings like the generated table. TinyCLIP: label strings and order
  unchanged (`gen-vocab` keeps the previous order), so the CI re-export produces the same text embeddings; only 17
  label → object assignments change. No object id removed (frozen list `tests/fixtures/registry-ids-v0.4.8.json`).
  Baselines: rules, mechanics (new frozen hash), encounters, battles and the text of every v0.4.8 object unchanged;
  artwork/recognition hashes re-recorded on purpose. Saved monsters render identically (design stored in DNA); old
  urchins can opt in via "Update its look"; Starfish caught from "sea urchin" photos are NOT relabelled (possible via
  `m.label`, proposed separately). Kept for review: 88 medium flags (74 approximate category bodies, homonyms such as
  kite/crane/bat/monitor, piggy bank → Pig, whale → Shark, wombat → Bear). Next: phone check, approval, release.
- **Audit round 2 — deferred-flag cleanup (2026-11-02, developer-approved approach), released as v0.4.9 (merge 996d52b, Pages run 41467754965, tag v0.4.9).** Of the 88 deferred flags 73 fixed, 15 kept with reasons (`MAPPING_AUDIT.md` lists every one).
  New objects with exactly their old label strings (TinyCLIP labels/order unchanged): Piggy bank (pig body), Whale and
  Dolphin (shark body), Wombat (bear body), Binoculars (glasses body); "killer whale" → Orca, "tongs"/"trowel"/"gerbil"
  → their own objects. ~70 more honest bodies from existing templates (boomerang curve, castanets pair, coral tree,
  street sign/flag poles, toy dinosaur lizard, shells, rings, strips, hats, ladders, hives …). Found and fixed a new
  bug class: design rules matched inside words (weasel → easel, motherboard/chess board/headboard → oar, windbreaker →
  breaker, honeycomb → comb, champagne flute → lute …): rules now match whole words (`wholeWordMatch`, 5 legitimate
  exceptions). Those 15 objects get their correct lore group, so their generated moves/text change (the only mechanics
  change; rule tables and move numbers unchanged; baselines re-recorded with that list). Kept: kite/crane (ImageNet
  name collisions), mouse/washer/pot/hot pot homonyms, seals/sea lion/walrus/manatee/dugong (four-legged mammal body),
  stingray (fish body), mobile toy, mouthguard. Curated writing, models, calibration and saves unchanged. GAME_VERSION
  0.4.9. CI: all tests incl. mapping-audit; TinyCLIP re-export identical (2941 labels, int8 38.8 MB, cos 0.9981, calibrated). Next: Android playtest; then the full curated-writing rollout (all 2,308 objects), then
  the postponed name/flavour-text UI.
- **v0.4.8 — Pilot 02 INTEGRATION (2026-11-02, developer-approved, merged and deployed as v0.4.8):** the 50 entries are `reviewed` (file renamed `content/curated/pilot-02-approved.json`;
  only the status line changed). Curated **monster names** are live (`CURATED.namesEnabled`, `curatedMonsterName`):
  Pilot 02 objects use their 5 approved names (a Legendary's curated name replaces the generated "Name, title");
  Pilot 01 keeps generated names (no reviewed names yet); the other 2,241 objects are fully procedural. Lore and move
  names as before (by stable ability key). **Existing monsters:** `curatedRefresh` (src/curated.js) runs on load and
  on backup restore once per content revision (`CURATED.revision`, a 12-char hash written by the build; the save
  stores `curatedRev`): it rewrites only `name`, `lore` and ability `name` of monsters whose object has reviewed
  content; nicknames, level, stats, rarity, variant, DNA/colours, keys, numbers, equipment and progression untouched;
  no random numbers; idempotent. Before the first refresh the untouched save is copied once to
  `snapmon.save.v1.backup.precurated` (one key only, never overwritten). Encyclopedia sheet shows the curated name for
  the top rarity seen (`curatedDexName`), otherwise the first-seen name; dex records are not rewritten. Test collection
  shows the latest writing too. Rollback: older builds read the refreshed names/text as plain strings and ignore
  `curatedRev`. Battle HP card fixed for long names (grid column `minmax(0,1fr)`: ellipsis instead of the HP bar
  overflowing; found by the new browser test). Mechanics unchanged: gameplay baseline, rules trace (fixture unchanged;
  curated-on run compared without names and message wording) pass; generator snapshot live hash re-recorded on purpose
  (`withoutCurated` still matches). New tests: `tests/curated-refresh.js`, `tests/e2e-curated.js` (CI + RELEASING).
  Size projection for all 2,301 objects: ~1.9 MB raw / ~0.7 MB gzip, ~35 ms cold parse on desktop Node (expect several
  × on mid-range phones), refresh of 300 monsters ~3 ms → consider lazy loading before full coverage. Needs a phone
  check (developer Android playtest next). Then the remaining 2,241 objects as their own assignment (not started).
- **v0.4.7 developer God Mode (2026-10-31):** Settings → Developer & testing → "God Mode (test battles)", default off,
  remembered like the other developer switches; active only with Quick Monster Test Mode on AND Instant capture off
  (the Settings line says why it is inactive; it never changes the other switches). Engine: `enableGodMode(B)` sets a
  flag on one battle object only for a test monster (`m.test`) with DEV_TOOLS; `godOn(B)` re-checks both at every use,
  so a normal battle (or DEV_TOOLS=false) ignores even a forced flag. Effects: hunter floored at 1 HP and restored at the
  start of each of its turns (hits, damage numbers, statuses still shown), specials cost no energy, traps/items not
  required or used up, capture attempt always succeeds (→ test collection only). Monster stats, moves, AI, statuses,
  cooldowns untouched. Real save restored after test battles as before. Tests: `tests/god-mode.js`,
  `tests/e2e-godmode.js`; gameplay baseline, rules trace and text snapshot unchanged. Needs phone check.
- **v0.4.6 Pilot 01 ACTIVE (2026-10-31):** Stage A (stable ability keys + Pilot 01 content, curated off) merged as
  `f95f3c7` and deployed (CI green). Stage B (separate commit/merge): `src/curated-data.js` generated with
  `--enable`, loaded by index.html after game.js; createMonster applies curated move names by ability key; curated lore
  via the existing hook; encyclopedia shows curated text. Only the 10 Pilot 01 objects change (tests/curated.js checks
  all 34,515 configurations); gameplay baseline unchanged; rules trace unchanged (fixture checked with curated off, plus
  curated-on run identical without names); text snapshot re-recorded for the live output while keeping the original
  recording as `withoutCurated`. Existing monsters keep their stored text/names; no save reset. Needs phone check.
  Release verified: tag v0.4.6 → fc5f65d; Pages run 41196303977 (tests + site check incl. curated files + deploy)
  succeeded and is the latest deployment; curated-data.js at the tag has the 10 entries with both switches on; the
  real page and the single-file build were checked in a browser (v0.4.6, curated active, no errors). The live URL
  itself cannot be fetched from Claude sessions (github.io is outside their network allowance).
- **Claude Artifact copy not updated for v0.4.6** (still v0.4.5): the Artifact tool was unavailable in the release
  session. Next session with the tool: publish `dist/snapmon.html` (or `dist/artifact.html`) to the existing artifact.
- **Stable ability keys (2026-10-31), merged in Stage A:** approved by the developer as
  a separate technical step. `tests/gameplay-baseline.js` (no display text: rules, 46,020 monsters' stats/move
  numbers/DNA/sprites, recognition mapping, encounter odds, 1,052 battles) was recorded and committed BEFORE the change
  and is unchanged after it. Every ability now has `key` (signature / kit.<move> / fam.<move> / legend / ultimate /
  move.<name>); enemy cooldowns use the key; `cdWith` preserves the old shared cooldown for the 4 monsters with two
  same-named moves (epic bee "Sting", rare/epic pin cushion "Pin Prick"). Older saves gain keys on load (additive,
  no save reset, SAVE_VERSION unchanged; older versions ignore the field). Text snapshot unchanged apart from the
  new fields (excluded from its hash on purpose). Curated system still inactive.
- **Developer decisions on Pilot 01 (2026-10-31):** the 50 lore texts are accepted exactly as written; fix move NAMES
  that do not fit their mechanics (never mechanics to fit names); Ultimate names must suit every effect the game can
  give (burn, poison, stun, defence down; it varies by variant); remove the redundant light-switch signature override.
- **Developer decisions for the next phases (2026-10-30):**
  1. Existing saves/progress are not important: a save reset is acceptable only if a change genuinely requires it,
     explained clearly beforehand. Never wipe saves unnecessarily.
  2. Stable internal ability ids/keys are approved for the integration stage; cooldowns and other gameplay
     references should eventually use ids, not display names, so renaming a move can never change mechanics. Plan
     and test it as its own step.
  3. At activation keep a gameplay regression baseline (stats, move effects/numbers, cooldown behaviour, artwork,
     rarity, recognition, balance rules) separate from the text: do not just re-record the whole snapshot.
  4. Approved writing may update encyclopedia descriptions of species already discovered (consistent lore).
  5. The first 10–20 entries are written and reviewed separately before activation. Never mass-generate
     descriptions or mark entries "reviewed" automatically.
- **Next:** developer Android playtest of v0.4.8 (old save refreshed, nicknames kept, Legendary names in battle and
  encyclopedia); then curated writing for the remaining 2,241 objects as its own assignment (not started);
  phone check of v0.4.7 God Mode; update the Claude Artifact (still v0.4.5); phone check of v0.4.6 (Pilot 01 text and move names, encyclopedia, old monsters
  unchanged); next curated batch when written and approved; verify v0.4.5 on the phone with Quick Monster Test Mode (drinks, foods, vegetables,
  kitchenware, Legendaries); continue visual QA of designs; native APK when requested.
