# SNAPMON – open and resolved issues

Moved verbatim from the development journal (blob `abca9eb`, sections 5–6) in Phase 4.0a. Maintained here: move an
item from Open to Resolved with the fixing release/build.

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
| Combat Laboratory (4E-1): responsiveness/feel on the real phone | Resolved 2026-12-11: accepted (D-081) | Build 43 determinism MATCH 14/14 on the owner's phone (`ef748e8067aab467`, 209 ms); "All seems to work" (owner-reported). Earlier: builds 34 / 35 verified. Sustained play / endurance not claimed. `docs/pve/LAB.md` | None for 4E-1. |
| Battle View (4E-1V) feel, readability and heat on the real phone | Resolved 2026-12-11: accepted (D-081) | Builds 42 / 43 accepted by the owner; heat and long sessions not separately reported. `docs/pve/LAB.md` | None for 4E-1V. |
| PvE per-owner tick packets (D-065) and additive carried finite packets (D-066) | Resolved 2026-12-10: owner-confirmed (D-068) | Replaces the D-060 largest-contributor shortcut. `docs/pve/DECISIONS.md` D-065/D-066/D-068 | None. |
| PvE variance eligibility details (D-064) | Resolved 2026-12-10 (D-068) | `heal_missing` is now exact (no roll); coefficient recoil rolls; lab fixture packets do not. `docs/pve/DECISIONS.md` D-064/D-068 | None. |
| PvE Option C cadence (D-079) and Bleed phase carry (D-080) | Cadence accepted as the provisional P0 baseline 2026-12-11 (D-081); the three Bleed phase-carry choices stay provisional, not separately owner-confirmed | Ticks every half-cycle doubled periodic totals; Bleed reapplication keeps the phase, copy / transfer onto an empty target carries it, a merge keeps the destination's (not budget-conserving). `docs/pve/DECISIONS.md` D-079 / D-080, `docs/pve/reports/CADENCE_OPTION_C_2026-12-10.md` | Owner phone test; balance later (4C–4F). |
| Combat Lab Build 39 provisional UI choices | Open (2026-12-10); for owner review | Potency tier bands, 300 ms double-tap window, boundary turn closes its cycle in the strip, double tap sent as CDP touch in the emulator. `docs/pve/DECISIONS.md` D-069/D-072/D-073 | Owner phone test. |
| PvE identity needs a canonical `m.obj`; legacy monsters can have none or an inferred one | Open (found 2026-12-08, Phase 4.0b; read-only) | Normal captures are canonical. Null/non-canonical/category-default ids only via v1/v2 saves (backup-code restore), unvalidated stored ids and test-only paths. `docs/pve/OBJECT_ID_INVESTIGATION.md` (combat-lab branch) | Owner decides the integration rule (D-029) before Phase 6; no fix yet. |

## 6. Resolved issues (with the release that fixed them)

- **PvE Q12 (ordinary effect tails), finite-effect extension and conversion overlap** – owner decisions 2026-12-09
  (Build 36 quickfix): D-061 effects end after their final tick, D-062 final-tick extension, D-060 additive conversion;
  engine 0.10.0-4E1 (`4bca1b1`). **Battle View numbers vanished too quickly** (Build 36) – D-063 1 s + 1 s life.

- **Exhausted finite Burn/Shock could be copied, extended, detonated or tick empty; tooltips named effects without
  explaining them** (owner build-35 review, 2026-12-09) – D-057, D-058; engine 0.9.0-4E1 (`b065781`).

- **PvE open questions Q8–Q11** (conversion merge, carried Poison duration, partial-copy order, Taunt vs Quick Action)
  – settled by the owner 2026-12-09 and implemented: D-047, D-048, D-049, D-051 (engine 0.8.0-4E1, `d685fed`).
- **Combat Laboratory turns blended together / ended automatically; strict tie alternation predictable** (owner phone
  test of build 34) – mandatory End Turn (D-050), turn separation and half-speed playback (D-054), seeded tie priority
  (D-053); `d685fed`.

- **Combat Laboratory forced the bonus action before the main abilities** (owner phone test of build 31, 2026-12-08) –
  D-046: Quick Action, flexible Main/Quick order, unified dock; engine 0.7.0-4E1 (`45906fd`…`133d354`, combat-lab branch).

- **PvE engine effects (found by owner inspection at the 4B gate, 2026-12-08)** – Poison copy/transfer reset to a fresh
  400 duration; mixed-potency copies took the first stack's potency; capped Poison reapplication refreshed without adding
  stacks; Burn/Shock conversion could raise its raw budget through rounding/minimum potency; a shield grant emptied by a
  partial absorption vanished without a break event. Reproduced and fixed with hand-computed tests (D-039, D-040, D-044),
  engine 0.6.0-4E1 (`c28b6aa`, combat-lab branch).
- **Complete release-package isolation of the PvE engine** (D-037) – CI builds the full release configuration every run and
  checks the folder and the unsigned release APK (`check-web.js` / `check-apk.js --expect-release`), now also for
  `src/combat-lab/`; see the 4E-1 journal entry.

- **PvE engine: equal-Speed turns at a shared timestamp always resolved team A first** (found 2026-12-08, Phase 4A) – seeded
  first side + alternation + interleaving (D-035), engine 0.4.1 (`85b0d0c`): mirror matches 68.7–97.7 % → 48–53.3 % team A
  (`docs/pve/reports/TIE_ORDER_BIAS_2026-12-08.md`, combat-lab branch).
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

