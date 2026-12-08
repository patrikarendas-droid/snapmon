# SNAPMON – project overview and non-negotiable requirements

Moved verbatim from the development journal (blob `abca9eb`, sections 1–2) in Phase 4.0a; section numbers kept for
traceability. Maintained here from now on.

> **Status note (2026-12-08):** in section 1 the "Releases" bullet (merge into the production branch → `pages.yml` →
> tag) describes the retired website workflow. Current workflow: `CLAUDE.md` rule 2 and `docs/BRANCHES.md`. The
> "Code" bullet's `dist/` single-file builds / claude.ai Artifact are website-era history.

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

