# Village Laboratory — technical audit (Phase 1)

Owner assignment of 2026-11-30 ("SnapMon — Village Laboratory"). Written **before** any implementation, from the code
of the experiment's base. Findings marked *measured* were measured in this session; everything else is a code-reading
finding or a ranked hypothesis. Nothing here is a phone measurement.

## 0. Baseline that was verified

| Item | Verified value |
|---|---|
| Android development branch | `ccr-6eaf78d0-vj87lh`, head `b4033d2` (2026-11-27) |
| Build 22 | `0681bebb6ad56393e2d6b6a1583e50ad980806e0`, tag `android-dev-b22` → same commit (annotated tag, pre-release) |
| Head vs build 22 | 2 commits, **docs/recovery records only**: `docs/ANDROID.md`, `docs/DEVELOPMENT_JOURNAL.md`, `docs/RECOVERY.md`, `docs/milestones/NEXT-MILESTONE.md`, `tools/android/recovery-points.json`. No game, app, test or workflow change. |
| Experiment base | `b4033d2` (= build 22 game code + its recovery documentation) |
| Experiment branch | `feature/android-village-lab` (new; matches the APK workflow trigger `feature/android-**`, verified in `.github/workflows/android-apk.yml`) |
| Website/default branch | `claude/snapmon-game-dev-7o667u` at `5d9e1af` (catalogue-only site). Not used, not touched. |
| Recovery points | `tools/android/recovery-points.json`: drill commit = build 22 (`0681beb`); build 15 historical |
| Package / signing | `io.github.patrikarendas.snapmon.dev`, stable certificate `73a7e01f…ffe161` from the `ANDROID_DEV_SIGNING_SEED` secret (never read or changed here) |
| versionCode scheme | `1000 + GITHUB_RUN_NUMBER` (workflow step "Version"); any new run is > 1022 |
| Permissions | CAMERA only; INTERNET explicitly removed (`AndroidManifest.xml`, guarded by `tests/android-packaging.js`) |
| WebView floor | minSdk 24 (`android-app/android/variables.gradle`); CI emulator WebView 113; owner's phone WebView ≥ 140 (journal) |
| Orientation policy | no `screenOrientation` lock; `configChanges` includes orientation/screenSize → the page receives a resize, no Activity restart |
| Baseline tests (this session, base commit) | `tools/android/run-tests.sh logic`: **all 33 commands passed** (86 s). Browser part: see §8 (recorded before any code change). |

## 1. Architecture and the safest way to mount an independent scene

**How the app is built.** Plain JavaScript in global scope, no bundler. `index.html` lists 19 classic scripts between
`<!--SCRIPTS-->` markers; in the APK `tools/android/build-web.js` replaces that block with `native/boot.js`, which first
restores saves from the native `SnapmonSaveStore` files and then loads the same scripts in order. `src/` is copied
**whole** into the APK (`copyDir(src)`), so any new file under `src/` is packaged automatically.

**Screens.** `src/ui.js` renders four tabs into `main#screen`; full-screen flows (camera, scan, discovery, battle) are
HTML in `#overlay`; dialogs are `#sheet` (`openSheet`/`closeSheet`). One global click handler dispatches
`[data-act]` to `actions`. There is no router and no component lifecycle: whatever is in `#overlay`/`#sheet` *is* the
state that `Nav.back()` (ui.js ~1496) inspects.

**Back and lifecycle hooks (actual symbols).**
- Hardware Back: `boot.js` → `App.addListener('backButton')` → `window.SnapmonNav.back()`; returns `'handled'`,
  `'armed'` or `'exit'`; `'exit'` flushes saves and closes the app. `Nav.back()` order: sheet → overlay (camera,
  battle refuses, discovery refuses, scanning, pending) → non-Hunt tab → double-Back exit.
- Pause/resume: `boot.js` pause → `persist(true)` + `closeCamera()`; resume → `resumeEngine()` (Engine self-check).
  `ui.js` also listens to `visibilitychange`/`pageshow`/`pagehide`.
- A 20-second `setInterval` regenerates hunter HP outside battles (`regen(S)`) and persists when HP changed — the only
  time-based save change that can happen while any screen (including a lab) is open.
- Developer gating: `DEV_TOOLS` (one line in `src/game.js`, flipped by `build-web.js`; a release Gradle build refuses
  `DEV_TOOLS = true`), plus `S.settings.devUnlocked` (7 taps). `devOn()` in ui.js = both. Developer UI lives in
  `developerHTML()`/`devToolsHTML()` of the Settings sheet.

**Safest mount (chosen).** A separate full-screen layer `#vlab` appended to `<body>` *above* `#app/#overlay/#sheet`,
created on entry and removed on exit, with its own scoped CSS (prefix `.vlab`, injected `<style>` removed on exit) and
its own event handlers on its root (no `data-act`, so the global dispatcher ignores it). The game underneath is not
re-rendered or modified. Integration edits to existing files are limited to:

| File | Edit | Why |
|---|---|---|
| `src/ui.js` | one button in `developerHTML()` (only when `devOn()`), one action `villageLab` that refuses during a hunt/battle/discovery/pending photo/camera and lazy-loads the lab, two lines at the top of `Nav.back()` that delegate to the lab while it is open | entry point + hardware Back; nothing else in the game changes |
| `tools/android/build-web.js` | skip `src/village-lab/` unless `--dev-tools` | release packages contain no lab code |
| `tools/android/check-web.js` | fail if `src/village-lab/` is packaged in a DEV_TOOLS=false build | proves the release guard in CI (also on the built release APK via `check-apk.js`) |
| `tools/android/run-tests.sh`, `tools/android/emulator-smoke.js`, `tests/e2e-android-web.js` | new tests (additions only) | coverage; `tests/android-packaging.js` requires every test file to run |
| `THIRD_PARTY_NOTICES.md` | Three.js row (MIT) | the APK ships the notices file |

**Rendering options for the mount.**
| Option | Fit | Notes |
|---|---|---|
| DOM elements (absolutely positioned `<img>`) | poor for a world | hundreds of nodes, layout/compositing cost, awkward pinch |
| **Canvas2D** | **A and B** | already used for every sprite (`renderSprite`); hardware-accelerated in Android WebView; nearest-neighbour scaling via `imageSmoothingEnabled = false`; no dependency |
| Lightweight 2D engine (PixiJS, Phaser) | not justified | +450–1,000 KB, WebGL anyway, would compete with TF.js for GL; Canvas2D draw counts here are small (≤ ~300 drawImage/frame) |
| **Three.js (WebGL2)** | **C** | mature, MIT, one self-contained ES module (`three.module.min.js`, 0.170.0: 691,648 bytes *measured*), orthographic camera, instancing, shadow maps |
| Babylon.js / PlayCanvas | heavier | larger, no advantage for a fixed orthographic camera |
| WebGPU | not assumed | not needed; WebView support varies; the project already removed the WebGPU runtime from the APK |

Three.js ≥ r163 needs **WebGL2**. WebGL2 is in every Android System WebView since ~Chrome 56 on GPUs that support
OpenGL ES 3.0; some very old minSdk-24-era devices lack ES 3.0 → C must fail gracefully back to the chooser (required
anyway). *Measured:* headless Chromium here provides WebGL2 through SwiftShader (MAX_TEXTURE_SIZE 8192,
`WEBGL_lose_context` available), so C is testable in CI; the CI emulator WebView 113 already runs TF.js WebGL on
SwiftShader (journal: "software-GPU WebGL first start ~2 min").

## 2. The sprite generator — exact original monsters in a village

Actual API (`src/sprites.js`, `src/game.js`):
- `createMonster(S, { obj, rarity, variant, word, rng, … })` (game.js 574) reads only `S.level` (and `DEV_TOOLS` for a
  fixed level); it does **not** write to `S`, record a sighting or touch the encounter state. Given a fake `{ level }`
  and a seeded `rng` it returns the exact monster (DNA, curated name, lore, rarity, variant) that the game would make.
  Fixtures are therefore produced by the real generator, not redrawn.
- `buildGrid(dna)` → 40×40 palette-index grid (`GW = GH = 40`); `buildPalette(dna)`; `renderSprite(canvas, dna,
  scale, { fx })`; `spriteURL(dna, scale)` = data URL with the variant finish (`fx: true`) cached in `_spriteCache`
  (cleared above 300 entries — the lab will keep its own small cache instead of filling the game's).
- Variants: `hasVfx(dna)`; `variantFx` adds a 6-cell transparent margin (`VFX_PAD`), so a variant image is 52×52 cells
  and the monster sits at the same cell offset +6. The glow is a canvas `filter: blur` halo (soft alpha) + crisp rim.
- Foot/ground anchor: not stored. It is derivable exactly from `buildGrid(dna)`: the lowest non-empty row and the
  silhouette's horizontal centre. *Measured* on candidate fixtures: silhouettes range from 40×16 (skateboard, wide)
  and 39×28 (bus) to 20×37 (scissors, tall) and 28×40 (bottle); the lowest row varies from 30 to 39. Anchoring by the
  image centre would make monsters float or sink by up to ~10 cells → the lab computes a per-DNA anchor.

**Rendering plan.** Render each fixture once per scale through `renderSprite(…, { fx: true })` (identical pixels to the
game), cache per DNA in the lab, and draw:
- A/B: the cached canvas with nearest-neighbour scaling, 1 sprite cell = 1 world "art pixel", pivot = computed foot
  point; a separate stable ellipse shadow on the ground (does not bob).
- C: the same canvas as a texture (`NearestFilter`, no mipmaps) on a vertical, camera-yawed plane whose height is
  divided by `cos(elevation)` so the sprite appears undistorted under the fixed orthographic camera; pivot at the feet.

**Animation without new frames.** Feasible with transforms only: walk bob (whole-pixel steps), squash/stretch on
footfalls, idle breathing, horizontal flip for facing, small hops for reactions, emote bubbles drawn by the lab. These
never change DNA or pixels. Directional sprites (back/side views) would need new generator art for 2,308 objects ×
5 rarities — out of scope and not attempted. Flipping is acceptable for almost all objects; text-bearing or
asymmetric designs would read mirrored (a known limitation to judge on the phone).

**Caching granularity.** Per DNA + render scale (A/B use one scale; C one texture per fixture). 10 fixtures = 10
canvases (~52×52×4 cells at scale 4 ≈ 43 KB each); the 50-resident stress mode reuses the same 10 textures.

## 3. Asset pipeline — what can be made here, honestly

| Approach | What Claude can produce programmatically | What needs an artist | Reproducibility / licensing |
|---|---|---|---|
| Layered 2D pixel art (A) | tiles, props, buildings, furniture drawn by code into an art-resolution buffer (scanline polygons, dithering, palettes) | hand-painted tiles with real texture variety, character in props, animation polish | code is the editable source; deterministic seeds; fully original |
| Pre-rendered / layered 2.5D (B) | isometric boxes, gabled roofs, wall textures via a small affine "face shader" raster | complex silhouettes, hand-pixelled roof details, clean anti-aliasing of iso lines | same |
| Modular 3D (C) | procedural low-poly meshes (boxes, prisms, cylinders, icosahedra), pixel textures generated by the same code, vertex colours, lighting | sculpted/modelled buildings, UV-unwrapped hand-painted textures, glTF kits | code is the source; Three.js MIT (notice kept) |
| Free asset packs (CC0) | — | — | **not used**: no downloads of art; avoids rights questions and keeps the comparison about techniques |

No AI image service, no external art, no paid tool. Everything is generated at runtime from code in
`src/village-lab/` (deterministic, seeded), so no binary art files are committed; the only third-party file is the
pinned Three.js build. Honest limit: procedural art reaches "cohesive, tidy placeholder" quality; an artist would
materially improve A and B (hand-pixelled detail) and C (modelled kits, painted textures) — the report separates such
art gaps from technical limits.

## 4. Enterable buildings and interiors

| | A top-down | B isometric 2.5D | C 3D |
|---|---|---|---|
| Transition | separate interior scene (room view), quick fade | separate interior scene | separate `THREE.Scene` per interior, created on first entry, cached while C is active |
| Interior view | top-down room: back wall visible with wall decor, front wall drawn as a short stub with the door gap | isometric room: two back walls, front walls cut away to low stubs (cutaway) | real floor, two back walls, cut-away front walls, 3D furniture, same fixed camera |
| Collision | shared nav grid (tiles) from the scene model: walls, furniture, pond, building footprints | same model | same model |
| Occlusion | y-sort (feet) | depth sort by x+y, buildings sliced into screen columns with per-column depth (correct for large footprints) | depth buffer |
| Exit/return | tap the door or Back → exterior with the stored camera | same | same |

**Choice for the test:** separate interior scenes (not roof-hiding cutaways in the exterior). Reasons: identical
mechanics in A/B/C, simpler hit-testing and camera bounds, readable rooms at phone size, and no need to model interiors
at exterior scale. Roof-hiding remains a viable production alternative (noted, not decided). Building *function*
(home/workshop/kitchen), *theme* (asset look) and *upgrade level* are separate fields in the scene model; renderers
build an asset from `(function, theme, level)`.

## 5. Mobile performance risks

| Risk | A | B | C | Mitigation in the lab |
|---|---|---|---|---|
| Fill rate | 1 full-screen terrain blit + sprites | same + more overdraw (walls, roofs) | per-pixel lighting, shadow map pass | device-pixel-ratio cap 2 for all three (reported) |
| Draw calls | ~100–250 `drawImage` | ~200–400 (building columns) | ~40–80 with instancing | static layers pre-rendered (A/B), InstancedMesh for trees/rocks/flowers/fence (C) |
| Textures/memory | art-resolution terrain canvas ~768×1024 (3 MB) | ~1.4k×0.8k (4.5 MB) | ground texture 768×1024 + small textures + 1024² shadow map | everything freed on exit; renderer `dispose()` + `forceContextLoss()` for C |
| GL contention with TF.js | none (Canvas2D may use GPU raster, no WebGL context) | none | a second WebGL context alongside TF.js's | C's context is destroyed on exit; recognizer never touched; recognition checked after a lab visit |
| Lifecycle | RAF stops when hidden | same | context loss on background possible | stop loop on `visibilitychange`, handle `webglcontextlost/restored`, fall back to the chooser with a message |
| Battery/heat | continuous RAF at 60 fps | same | highest | loop only while the lab is visible; benchmark is opt-in |
| 2–3 GB devices | low | low | moderate | small textures, no post-processing |
| APK size | code only | code only | +691 KB Three.js | measured after the build (§7 of the report) |

**What CI can measure:** headless Chromium (desktop CPU, SwiftShader GL) and the Android 14 emulator (SwiftShader,
WebView 113) — frame times, draw calls, JS heap estimate, `dumpsys meminfo` of the emulator process, load times,
teardown, recognition still working. **What only the phone can measure:** real GPU frame rate, thermal behaviour,
battery drain, touch feel, real WebView compositing. Emulator/headless numbers will be labelled as such.

## 6. Future extensibility (relative effort, not a plan)

| Topic | A | B | C |
|---|---|---|---|
| Map growth | easy (chunked terrain) | easy-moderate (iso chunks, bigger diamond) | easy (more instances), ground texture tiling needed |
| Pathfinding | shared grid A* (renderer-independent) | same | same |
| Building placement | grid snap, top-down footprint | grid snap; depth slicing already generic | grid snap; meshes |
| Upgrades/themes | new art per (function, theme, level) | same, more drawing per variant (two faces + roof) | swap materials/textures; geometry kits reusable — **cheapest reskin** |
| Interiors/furniture | moderate | moderate-high (iso art per item) | moderate (primitives) |
| Many residents | cheap | cheap | cheap (billboards); per-resident texture memory if many distinct monsters |
| Day/night, ambience | overlay tint + glow sprites | same | real lights — **most natural** |
| Sim/render separation | the lab model already separates them | same | same |
| Art ceiling with an artist | high (proven genre) | high but labour-intensive | high; depends on 3D modelling skills, the main hidden cost |

## 7. Recommended experiment design (what will be built)

1. `src/village-lab/` — lazily loaded, dev-only:
   - `model.js` — scene model (terrain, paths, pond, props, buildings with function/theme/level, entrances, interiors,
     obstacles), deterministic resident simulation (fixed 30 Hz step, seeded), nav grids + A*; no DOM, Node-testable.
   - `adapter.js` — read-only sprite/monster adapter: fixture monsters via `createMonster` with a throw-away
     `{ level }` and seeded RNG; foot anchors from `buildGrid`; lab-owned sprite cache.
   - `px.js` — small pixel raster (scanline polygons, affine face shader, dithering) shared by A/B and C's textures.
   - `host.js` — chooser, DOM/CSS, input controller (one-finger pan, two-finger pinch about the focal point, tap
     detection, fling, bounds, recenter, pixel-snapped zoom settle for A/B), lifecycle (one renderer at a time,
     visibility/resize/context loss), hardware Back, diagnostics overlay and benchmark.
   - `render-a.js`, `render-b.js` (Canvas2D), `render-c.js` (ES module, imports the vendored Three.js).
   - `vendor/three.module.min.js` (0.170.0, MIT, SHA-256 of the npm tarball
     `4a608a35…b699238d`) + licence file.
2. Same layout, fixtures, seed, timings and camera defaults for A/B/C; a common diagnostics/benchmark harness.
3. Release guard in four layers: not packaged without `--dev-tools`; `check-web`/`check-apk --expect-release` fail if
   present; ui.js shows/acts only when `devOn()`; `host.js` refuses unless `DEV_TOOLS === true` and dev tools unlocked.
4. Lab state is **in memory only**: no `localStorage`, no native store, no save fields, no backup-code change.

**Untouched systems:** recognition (`engine.js`, `lens*.js`, worker, models), camera (`platform.js`), battle/capture/
balance/DNA (`game.js`, `data.js`), sprites/designs (`sprites.js`, `parts.js`, `objects.js`), curated writing,
saves/migrations, existing developer tools, catalogue, Pages workflow, milestone workflow, recovery records.

**Unknowns, ranked hypotheses (to be tested, not conclusions):**
1. A will be the cheapest to run and the most stable on the phone (Canvas2D, few draws).
2. B costs slightly more than A (more overdraw) but stays in the same class.
3. C will have the highest per-frame GPU cost and the largest first-entry time (shader compilation), and is the only
   one at risk on low-end GPUs; it should still reach 30 fps on a recent phone at DPR ≤ 2.
4. Visiting C may briefly slow the next recognition (GPU memory/driver state) — to be checked with the existing engine
   test path after a lab visit.

## 8. Baseline test record (before any code change)

- Logic: `tools/android/run-tests.sh logic` — passed (all commands, exit 0), 86 s.
- Browser: `tools/android/run-tests.sh browser` — recorded in `docs/village-lab/PROTOTYPE_REPORT.md` §Tests with the
  post-change run for comparison (Chromium from this environment, Playwright 1.63 instead of CI's pinned 1.48.2).
