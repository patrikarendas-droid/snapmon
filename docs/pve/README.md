# PvE Combat Laboratory — subsystem documents

Branch `feature/android-combat-lab` (registered in `project-context:docs/BRANCHES.md`). Status 2026-12-08: Phase
**4.0b** (decisions and data intake) done, waiting for the owner gate. **No engine code exists.** The existing hunt is
mechanically unchanged and separate from PvE (D-026).

| Document | Role |
|---|---|
| `docs/pve/SPEC.md` | **Normative spec v1.1** = v1.0 verbatim plus marked amendments (`<!-- v1.1 amendment … -->`, `[v1.1 · D-…]`) |
| `docs/pve/DECISIONS.md` | Dated decision log D-001…D-030; owner answers verbatim; new decisions are appended, never rewritten |
| `docs/pve/OBJECT_ID_INVESTIGATION.md` | Read-only findings on null/non-canonical `m.obj` + recommendations (nothing implemented) |
| `docs/pve/sources/` | Verbatim sources (spec v1.0, plan v0.1, owner response v1.2) + `SOURCES.json` (SHA-256) |
| `content/pve/identity/SnapMon_PvE_Identity_Assignments_v1.0.json` | Approved primary family/group of all 2,308 objects (verbatim handoff, never edited) |
| `content/pve/identity/manifest.json` | Approved expectations: SHA-256, taxonomy, spec §2 distribution, inventory projection |

Checks (fast suite, `tools/android/run-tests.sh`):
- `node tools/pve/validate-identity.js` — file hash, taxonomy 6/34, membership, distribution, coverage and names against
  the current `content/inventory/inventory.csv`, inventory projection (FNV-1a 3724067248), game registry `OBJECTS`.
  Differences are reported for owner review; nothing is ever remapped.
- `node tests/pve-identity.js` — the validator on real data plus 13 mutation tests; isolation (no shipped game file reads
  the data; the APK packaging does not copy `content/`).
- `node tests/pve-spec.js` — sources unchanged; SPEC.md minus amendments = v1.0 byte for byte; D-001…D-030; answers verbatim.
- `node tools/pve/object-id-probe.js` — reproduces the evidence of the object-id investigation (read-only).

Rules for changes: a new interpretation or decision = a new dated D-entry + a marked amendment in `SPEC.md`, both
owner-approved. A new classification revision = a new JSON file + manifest entry, owner-approved; the v1.0 file stays.
Numbers are P0 test assumptions. Next milestone after the 4.0b gate: **4A foundation** (D-028).
