# SNAPMON – consequential technical decisions (project-wide)

Moved verbatim from the development journal (blob `abca9eb`, section 8) in Phase 4.0a. Subsystem decision logs (e.g.
PvE) live with their subsystem docs (`docs/BRANCHES.md`).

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

