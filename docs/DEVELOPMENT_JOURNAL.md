# SNAPMON development journal — moved to the documentation authority

The one authoritative development journal lives on the branch **`project-context`** (since 2026-12-08). This
development branch keeps only the bootstrap `CLAUDE.md` and its subsystem docs, so there is no second journal to drift.

Read it without changing your checkout:
```
git fetch origin +refs/heads/project-context:refs/remotes/origin/project-context
git show refs/remotes/origin/project-context:docs/DEVELOPMENT_JOURNAL.md | sed -n '/^## Current state/,/^## Log/p'
```
Full startup procedure: `CLAUDE.md` §1 (`docs/tools/orient.sh` on `project-context`). The project reference
(`docs/project/`), journal history (`docs/history/`) and documentation tools (`docs/tools/`) are also there.

History: until commit `a4ebe41` this branch carried the prepared copies (Phase 4.0a), and before that the journal was
`docs/DEVELOPMENT_JOURNAL.md` on `feature/android-village-lab` @ `aaec121` (blob `abca9eb`). The lossless migration is
recorded in `project-context:docs/history/PRESERVATION_AUDIT_4.0a.md`.
