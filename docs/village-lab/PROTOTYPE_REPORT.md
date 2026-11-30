# Village Laboratory — prototype report

Experiment branch `feature/android-village-lab` (base `b4033d2` = build 22 game code `0681beb` + its recovery
documentation). Developer-only, not merged, not released. Technical audit: [`TECHNICAL_AUDIT.md`](TECHNICAL_AUDIT.md).
**Nothing here is a phone measurement.** Numbers come from headless Chromium (desktop CPU, SwiftShader GL) and the CI
Android 14 emulator (SwiftShader, WebView 113), and are labelled as such.

## 1. What was built

One development APK containing a **Village Laboratory** (Settings → Developer & testing → *Village Laboratory
(EXPERIMENTAL)*). It has a chooser and three renderers of the **same** scene, with the same:
- layout: woodland clearing, paths, plaza and well, pond, garden, fence and gate, forest edge, rocks, bushes, reeds, lanterns, props;
- three enterable buildings: cottage (home), workshop, kitchen and granary;
- ten exact SnapMon residents, with the same seed, timings and camera defaults.

| | A · Top-down 2D | B · Angled 2.5D | C · 3D + pixel monsters |
|---|---|---|---|
| Technique | Canvas2D, pixel art at 32 art px/tile, nearest-neighbour scaling | Canvas2D, **2:1 dimetric** ("pixel isometric", not true isometric): 48×24 px tile diamond, walls 26 px per tile of height | WebGL2, Three.js 0.170.0 (vendored, MIT), **fixed orthographic camera** (azimuth 28°, elevation 40°) |
| World | pre-rendered terrain canvas + y-sorted sprites | pre-rendered ground diamond on a diorama base + depth-sorted sprites; buildings and furniture are **sliced into 12-px screen columns**, each with the depth of the front face it shows | real meshes: displaced ground with a pixel texture, recessed pond with a moving water surface, instanced trees/grass/flowers/fence, modelled buildings (walls, gables, roof slopes, eaves, chimneys, doors, window frames), 3D furniture |
| Buildings | roof from above + visible front wall | two visible walls + gabled roof + gable timber/barge boards | walls, gable triangles, roof slopes with shingle textures, protruding frames, flower boxes |
| Interiors | top-down rooms, back wall visible, front wall as a stub with the doorway | cut-away isometric rooms (back walls full, front walls low stubs) | cut-away 3D rooms, one point light for the fire |
| Monsters | exact game sprites, 1 cell = 1 art px, foot anchor | same, depth by feet | same sprites as textures on vertical camera-facing planes (height ÷ cos 40°, so undistorted), foot pivot, blob shadow |
| Occlusion | y-sort | column-sliced depth sort (correct behind/in front of large buildings) | depth buffer |
| Light / time of day | multiply tint + additive warm lights (windows, lanterns, fire) | same | hemisphere + one shadow-casting sun (1024² shadow map); emissive windows/lanterns; fire point light indoors |
| Ambient | water shimmer, chimney smoke, canopy sway (whole pixels), fire flicker | same | water waves, smoke, canopy sway (instanced), flame flicker |

**Common to all three:**
- One-finger pan, two-finger pinch zoom about the fingers, bounds, recenter, and no rotation of any kind.
- A and B rest at a zoom where one art pixel is a whole number of device pixels, so the pixel grid stays crisp.
- Tap a building to enter. Tap the door or press Back to leave, and the exterior camera comes back unchanged.
- Tap a resident for a read-only card (name, object, rarity, variant, family); tap furniture to see its name.
- Optional dusk/night preview, diagnostics overlay (ⓘ), benchmark, and a 10 / 25 / 50-resident stress setting.

**Residents** (made by the game's own `createMonster` with a throw-away `{ level: 8 }` and a fixed seed; DNA and
pixels verified identical to the game's renderer):

| Object | Rarity | Variant | Why |
|---|---|---|---|
| teddy | Legendary | Prismatic (glow) | Legendary + the widest glow |
| rubber_duck | Uncommon | – | starts in the workshop |
| mug | Common | – | starts in the kitchen |
| scissors | Rare | Spectral (glow) | tall and narrow (20×36 cells) |
| bus | Rare | Mutated (glow) | wide (38×27) |
| skateboard | Uncommon | – | very wide and flat (40×17) |
| giraffe | Common | – | |
| i_dalmatian | Epic | – | wide animal (39×35) |
| bottle | Uncommon | – | tall (28×40) |
| cat | Epic | – | |

**Residents' life (lab-only fixture model, `src/village-lab/model.js`):**
- They follow deterministic A* routes on a nav grid that avoids the pond, buildings, trees, props, the fence and furniture.
- They pause, visit interaction points with emotes (pond, bench, well, garden, workbench, fireplace…) and face the way they walk.
- They hop when tapped, keep a little personal space, and walk in and out of buildings through the doors.
- A building never empties. There are no jobs, needs or saves.

## 2. Comparison

### 2.1 Screenshots (the real lab UI, headless Chromium 412×870 CSS px, DPR 2)

SCREENSHOTS

### 2.2 Measured performance and size

PERF

### 2.3 Side-by-side assessment (technical, not an art verdict)

| Criterion | A · Top-down 2D | B · Angled 2.5D | C · 3D + pixel monsters |
|---|---|---|---|
| Readability at phone size | highest: everything visible, nothing hides | good; buildings hide what is behind them (e.g. the kitchen hides the plaza from some views); a production version would fade occluding roofs | good; same occlusion as B, softened by lighting and shadows |
| Sense of place / depth | lowest (flat), classic and cosy | strong "diorama" feel with crisp pixels | strongest: real light, shadows, terrain relief, water |
| Monster integration | perfect: same pixel grid as the world | very good: pixel sprite in a pixel world | good: crisp sprites in a smooth world. This is the HD-2D-like look; the sprites stay flat by design |
| Pixel crispness | whole-pixel grid at rest | whole-pixel grid at rest | sprites crisp (nearest filter); world textures crisp up close, mip-mapped far away |
| Interiors | readable, simplest | charming cut-aways; most drawing effort per item | cut-aways with real light; furniture from primitives is cheap to add |
| Art effort to go further (with an artist) | lowest per asset; proven genre | highest per asset (two faces + roof per building, per upgrade/theme) | needs 3D modelling skills; reskins and upgrades are cheapest (swap materials/meshes) |
| Technical risk on phones | lowest (no WebGL) | low (no WebGL; somewhat more overdraw) | highest: WebGL2 required, GPU/driver variance, a second GL context next to TF.js, shader compile on first entry |
| Load / first frame | see §2.2 | see §2.2 | see §2.2 (includes shader compilation) |
| Size | ~30 KB code (+ shared ~120 KB) | ~37 KB code (+ shared) | ~47 KB code + 692 KB Three.js (171 KB gzipped) |

### 2.4 Technical limits vs. art gaps

- **Technical (inherent to the approach):**
  - B and C hide things behind buildings (a production version needs roof fading or cut-outs).
  - C needs WebGL2: it fails gracefully and is tested.
  - C's frame cost scales with screen pixels and lights.
  - A cannot show depth beyond its convention.
  - All three flip sprites horizontally: text or asymmetric designs read mirrored. Directional sprites would need new generator art and are not attempted.
- **Art (an artist or more polish would close these):**
  - Every asset is procedural programmer art: tidy and cohesive, but simple.
  - No hand-pixelled detail (A/B), no modelled or textured kits (C), no animation frames, generic furniture, and a single tree style per type.
  - The lab's look is **not** the ceiling of any of the three approaches.

## 3. How a building, interior, upgrade or theme would be added

The model keeps **function** (`fn`: home/workshop/kitchen), **theme** (`theme`: woodland) and **upgrade level**
(`level`) as separate fields of each building. Interiors are lists of furniture with footprints and heights.
- **New building:** add an entry to `VL.BUILDINGS` (footprint, height, door, chimney, windows) and an interior to
  `VL.INTERIORS`. The nav grids, entrances, picking and visits follow automatically.
  - A: `buildingSprite` draws it from `fn` (wall, roof and door style).
  - B: `buildingSprite` (iso faces) does the same; depth slicing is generic.
  - C: `building()` does the same; the meshes come from the same fields.
- **New furniture:** a `kind` with `x, y, w, h, z`. Each renderer needs one drawing branch (A: three-quarter box;
  B: iso boxes with face shaders; C: primitives). Unknown kinds fall back to a plain box in all three.
- **Upgrade or theme:** select palettes/textures (A, B) or materials/meshes (C) by `(fn, theme, level)`. Function
  never changes. In C this is mostly a material swap; in A and B it means new pixel art per variant.

## 4. Tests that actually ran

TESTS

## 5. Not tested / limitations / decisions made without the owner

- **Not tested on a real phone.** Not tested: real frame rate, heat, battery, touch feel, real GPU/WebView
  compositing, or a two-finger pinch on real hardware (pinch is tested in Chromium with real multi-touch events; `adb`
  cannot pinch).
- Emulator and headless frame rates are software-GPU numbers. They say nothing about the phone, except that the code
  paths work in the real Android WebView 113.
- **JS heap** figures are Chromium estimates, not process memory. **PSS** (process memory) was measured on the
  emulator only.
- **Shortcuts:**
  - All art is generated by code at runtime; no artist assets.
  - The lab keeps its own small sprite cache instead of the game's.
  - Fixture residents only; an optional "read-only copy of my monsters" mode was **not** built (fixtures are enough
    for a fair comparison).
  - No hunter avatar.
  - The day/night preview is a toggle, not a clock.
- **Decisions made without the owner:**
  - Projection choices: B = 2:1 dimetric; C = orthographic, azimuth 28°, elevation 40°.
  - Separate interior scenes, not roof-hiding.
  - Device-pixel-ratio cap of 2 for all three; no antialiasing in C (cost on phones).
  - C uses Three.js (MIT, vendored) rather than a hand-written WebGL layer.
  - The entry is in Settings → Developer & testing.
- **Integration edits outside `src/village-lab/`:**
  - `src/ui.js`: entry card, guarded loader, Back delegation (+33 lines).
  - `tools/android/build-web.js`: lab left out without `--dev-tools`.
  - `tools/android/check-web.js`: release packages with the lab fail.
  - `THIRD_PARTY_NOTICES.md`: Three.js row.
  - New tests in `tools/android/run-tests.sh`, `tests/e2e-android-web.js` and `tools/android/emulator-smoke.js`.
  - Nothing else in the game changed: recognition, camera, battles, capture, DNA, sprites, writing, saves, existing
    developer tools, catalogue, Pages and the milestone workflow are untouched.

## 6. Recommendation (for discussion, not a decision)

Explore **B and C further, keeping A as the safe fallback**.
- **B** gives the strongest "SnapMon pixel world" identity at the lowest technical risk.
  - Its cost is art effort per building, theme and upgrade, and roof fading for occlusion.
- **C** looks the most alive (light, shadows, water, relief) and is the cheapest to reskin and upgrade.
  - Its risks are phone-side: GPU cost, heat, WebGL2 availability, and coexisting with the recogniser's GL context.
  - These must be judged on the owner's phone before any commitment.
- **A** is the most readable and robust, but the least distinctive.

The owner's phone check (§7) should decide between B and C.

## 7. Owner's phone checklist

Before installing, export **two** backup codes (Settings → Back up your progress) and keep them privately. Install
the APK as an **update** over build 22. Never uninstall.

1. Settings → tap the version line 7 times if needed → Developer & testing → **Village Laboratory (EXPERIMENTAL)**.
2. For each of A, B and C:
   - pan, pinch in and out, and recenter (⌖);
   - tap each of the three buildings, look around inside, leave by the door once and by Back once;
   - tap a monster and a piece of furniture;
   - try the ☀/◐/☾ time button;
   - turn on ⓘ and note the fps on the Village and in one room.
3. Switch between A, B and C several times; put the app in the background for a minute and come back.
4. Run the 50-resident stress setting once in each.
5. Optional: run the benchmark (about 1 minute) and copy the numbers.
6. After 5 minutes in C, note whether the phone gets warm and how fast the battery drops.
7. Leave the lab (Back until Settings), close Settings, then **hunt normally**:
   - recognition works;
   - a battle and a capture work;
   - coins, collection and level are as before.
8. Compare A, B and C on readability, charm, smoothness, heat, and how the monsters feel in the world.
