# SNAPMON – release history

Moved verbatim from the development journal (blob `abca9eb`, section 3) in Phase 4.0a. Website releases are git tags;
Android builds and milestones (`android-dev-b15`, `android-dev-b22`, `android-dev-b43` — combat-development, 2026-12-11) are in `docs/BRANCHES.md`,
`tools/android/recovery-points.json` and the journal history.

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

