# Missing or non-canonical monster object ids — read-only investigation (Phase 4.0b)

2026-12-08 · Code state: `feature/android-combat-lab` @ `6bc1d43` (game code = build 22 `0681beb` + dev-only Village Lab).
Scope: owner Response v1.2 §E (verbatim in `DECISIONS.md`). **Nothing was changed** in recognition, hunting, capture or
saves. No private player save was opened. Reproduce: `node tools/pve/object-id-probe.js`.

"Canonical" = an id `k` with `OBJECTS[k].id === k` in `src/objects.js`. The registry has 2,308 such ids, exactly the
inventory and the approved PvE assignments (`tools/pve/validate-identity.js`). PvE identity is looked up from `m.obj`.

## 1. Verdict

| Path | Can it produce a null or non-canonical `m.obj`? | Evidence class |
|---|---|---|
| Current normal capture (live camera → Hybrid → confirmation → scan → capture) | **No** | demonstrated by code trace + data checks |
| Developer Custom encounter | **No** (unknown ids refused) | demonstrated |
| `resolvePhoto` called with a bare category id | Yes: `'other'` → `m.obj = "other"`; other categories → their default object | code permissiveness; **not reachable from the UI** (tests/legacy callers only) |
| `createMonster` without `obj` | Yes: category `other` → `null` | code permissiveness; no current caller does this |
| Legacy v1/v2 saves (`migrateV2toV3`) | Yes: unmatched `other` → `null`; no label → **inferred** category default | legacy compatibility; reachable through backup-code restore |
| Any save/backup code with a stored bad `obj` | Yes: `migrate()` keeps an existing `m.obj` unvalidated | legacy/corruption compatibility |
| Village Lab fixtures, test monsters | canonical ids, memory only | not in saves |

## 2. Current capture path (traced)

1. **Recognition candidates** (`src/lens.js` `recognizeOnce`): every candidate comes from `mapImagenet`/`mapCoco` →
   `asObj(id)`, which returns `{ obj, cat }` only if `OBJECTS[id]` exists. Unmapped or excluded labels are dropped
   (`if (!m || m === 'excluded') continue`; detector boxes need `d.map`). Crop refinement only swaps in another
   `asObj` result. → every production candidate carries a canonical id.
2. **TinyCLIP + fusion** (`src/lens-clip.js` `judge`, `fuse`, `hybridDecision`): a CLIP result is `accepted` only if
   its label has an object (`!!best.obj`). Rule 1 needs equality with a production id; rule 2 checks `OBJECTS[c.obj]`;
   rule 3 needs `accepted`; rule 4 is a production candidate; the second-opinion rules 5/5b/6 need
   `alt.obj && OBJECTS[alt.obj]`. → every Hybrid candidate carries a canonical id.
3. **Vocabularies (measured):** ImageNet 894 and COCO 77 label→object mappings, and 2,895 TinyCLIP vocabulary labels
   with an object (`lab/vocab-labels.json`, from which CI exports the shipped `vocab.json`; cache key pinned in
   `tests/android-packaging.js`): **0 non-canonical**. Existing guard: `tests/labels.js` fails on an unknown object.
4. **Player choice** (`src/ui.js`): "Scan for monsters" uses `p.rec.candidates[i]`; "Wrong object" alternatives
   (`altCandidates`) are filtered by `c.obj && OBJECTS[c.obj]`. No typed or free input exists (live-camera rule).
5. **Encounter + capture** (`scan` → `resolvePhoto(S, c.obj, …)` → `createMonster({ obj: objId })`): the canonical id
   is stored as `m.obj`; on a successful capture `finishBattle` pushes that same monster object into `S.monsters`.

**Limit of the evidence:** a code trace and data checks, not an end-to-end phone run. A future regression could break
it; see the recommended guard in §5.

## 3. Code paths that permit bad ids (not reachable by normal capture today)

- `resolvePhoto` (`src/game.js`): `if (!OBJECTS[objId] && CATEGORY[objId]) objId = CAT_DEFAULT_OBJECT[objId] || objId`,
  commented "a bare category id (older callers/tests)". Category `other` has no default object, so the probe stores
  `m.obj = "other"` (collection key `other|common|normal`). Other categories map to their default object (e.g. `animal`
  → `cat`). Callers that pass category ids: tests only (`tests/sim.js`, `tests/quiet-objects.js`).
- `createMonster`: `if (!obj) obj = CAT_DEFAULT_OBJECT[cat] || null` → `null` for category `other`. Every current
  caller passes an object id (resolvePhoto, devSpawnEncounter, Village Lab adapter, tests).
- `collectionObjId` already tolerates such records (`'cat:<cat>:<word>'` keys for monsters without an object id).

## 4. Legacy compatibility (reachable through saves)

- Saves before format 3 (v0.1.x/v0.2.x; v0.1.0 used manual object entry) are converted by `migrateV2toV3`:
  `objectForLabel(label) || objectForLabel(word) || CAT_DEFAULT_OBJECT[cat] || null`.
  - An unmatched `other` monster → `m.obj = null`.
  - A monster without a usable label → its **category default**, which is canonical but **inferred**, not recognised
    (an unlabelled `animal` becomes `cat`).
- `migrate()` does not validate an existing `m.obj`: a backup code carrying `obj: "not_a_real_object"` keeps it
  (probe, synthetic record `e`).
- **Reachability:** Android app saves started fresh in 2026-11 (format 3; browser progress is never imported
  automatically), but **Settings → Restore from a backup code** (`importSave` → `migrate`) is in the shared UI and
  accepts old `SNAPMON1:` codes, including website-era ones.
- **Measured on fixtures:** `tests/fixtures/save-v1.json` (6 monsters) and `save-v2.json` (6) migrate to 12/12
  canonical ids. In v1, 5 come from category defaults and 1 from the word "umbrella"; all v2 ids come from labels.
  Synthetic records reproduce the `null`, inferred-default and unvalidated cases.
- **Registry history (measured):** object ids at v0.3.0, v0.3.3, v0.4.0, v0.4.3, v0.4.5, v0.4.8 (2,301 ids), v0.4.9,
  v0.5.0, v0.6.0, `android-dev-b15`, `android-dev-b22` (2,308): **no id was ever removed or renamed**. v0.4.9 added 7.
  So no format-3 monster carries a retired id.
- **Canonical but semantically questionable:** monsters whose id came from a since-corrected label mapping (journal: starfish caught from "sea
  urchin" photos before v0.4.9) or from a category default have a valid id that may not be the photographed
  object. PvE identity would follow the stored id.
- **Not measured:** how many such monsters exist in real players' saves (no private saves were inspected).

## 5. Recommendations (for a later, separately approved milestone; nothing implemented)

1. **New captures (guard, no behaviour change):** at integration, assert in `createMonster`/`resolvePhoto` that a
   normal camera capture stores a canonical id, and refuse category-id input outside tests/dev tools. Add a test that
   drives the real candidate builders (lens, fusion, alternatives) and checks canonical ids. Low risk: the current
   path already satisfies it.
2. **Derived identity, read-only:** `pveIdentity(m)` returns the assignment only for canonical `m.obj`. Otherwise it
   returns an explicit "no PvE identity yet" state (`unassigned` with a reason: `no_object_id`, `non_canonical`,
   `inferred_default`). Nothing is stored in the save, so a classification revision cannot silently rewrite trained
   choices (D-026).
3. **Legacy monsters:** keep everything (ownership, capture history, stats, appearance, collection slot). Recover a
   canonical id only when unambiguous: an exact label/word match via today's `objectForLabel`, logged and shown to the
   player. Monsters from a category default or with no match stay `unassigned` until the owner approves a rule (e.g.
   offer the category default as an explicit player-confirmed choice). No arbitrary assignment, deletion or
   permanent exclusion.
4. **Provenance flag (additive save field, needs approval):** record how `m.obj` was obtained (`recognised`,
   `migrated_label`, `category_default`, `dev`). Today this cannot be distinguished after the fact for v1/v2 monsters.
5. **Report at integration:** a save-scan tool, run on device by the owner only with consent, that counts monsters by
   class without uploading anything.
