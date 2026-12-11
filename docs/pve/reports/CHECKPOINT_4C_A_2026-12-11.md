# Phase 4C-A — checkpoint record (2026-12-11)

**Status:** 4C-A1…A7 implemented on `feature/android-combat-lab`; **STOPPED at the owner cap checkpoint (D-084)**. No cap
seed changed (Poison 20 stacks, Bleed pool 3 × max HP, Shock 12 pulses). 4C-B / 4C-C / 4C-D and 4D are NOT authorized.
Nothing here is phone evidence; the APKs built by these runs are bookkeeping builds (not for installing unless the
owner asks).

## Per-step commits and CI (`android-apk.yml`, automatic push runs; no manual dispatch)

| Step | Commit | CI run (number / id) | Outcome |
|---|---|---|---|
| Sources, D-082–D-084, SPEC amendments | `3d07930` | docs only; first CI with A1 | — |
| A1 registry + crosswalk metadata | `079d3ac` | 45 / 48763297172 | tests green; APK build failed: Maven Central 429 (external); covered by run 46 |
| A2 choice schema | `4fe0d90` | 46 / 48767017363 | green |
| A3 modifier layer, profile p0@0.5.0 | `49fb39c` | 47 / 48779392292 | green |
| A4 status store / eligibility | `106899f` | 48 / 48785606180 | attempt 1: emulator V01 failed (job 149999207974); owner-approved single retry, attempt 2 green (emulator job 150011772170) |
| A5 provenance | `0c94ec4` | 49 / 48795725301 | green |
| A6 routines, links, Relay delta | `fc91a7e` | 50 / 48802506058 | attempt 1: APK build failed, Maven Central 429; owner-approved single retry, attempt 2 green (build 150065832311, emulator 150070912220) |
| A7 targets, splash, called attacks | `343bc44` | 51 / 48813297617 | green |
| Cap sweeps + evidence report | `4fb3681` | 52 / 48821252945 | tests + build green; emulator V01 failed (job 150128346390) — second V01 occurrence on a commit that changes no lab code |
| Crosswalk shared-primitive table | `d0341ea` | covered by run 53 (pushed together with the V01 correction) | — |
| V01 emulator-check correction | `574f6ad` | 53 / 48837081380 | green: tests 150166637775, build 150179417689, emulator 150184348729 |

## V01 investigation (test method; no game timing changed)

The emulator check measured a cue's age from its creation. Evidence (headless Chromium, `tests/e2e-v01-lifecycle.js`
and scratch probes): the lifecycle animation is always exactly 2,000 ms on its own clock; what varied was the time
from creation to the first rendered frame (4–19 ms normally, 82–408 ms under 20× CPU throttling or a 300 ms main-thread
stall). The old check counted that latency as "visible after 2.15 s". Corrected check (`tools/android/v01-lifecycle.js`,
`docs/pve/LAB.md`): per stable feedback id, the original wall-clock thresholds from the lifecycle's first frame, the
animation clock and timing, a first-frame anchor, removal by 2.15 s; latency and the old measure are recorded. Proven to
fail a 2.4 s duration, a 300 ms late start, a fade starting at 1.3 s and a missing removal. Run 53 emulator: first
frame 57 ms after creation, last seen 1,994 ms after it, 0 old-measure samples > 2.15 s. No runtime timing problem was
found; the production lifecycle code is unchanged (`feedback()` gained diagnostic fields only). Owner interpretation
needed: D-063's wall-clock life measured from the cue's first rendered frame.

## Fingerprints and versions

Engine 0.13.0-4E1 → 0.14.0-4C (A2) → 0.15.0 (A3) → 0.16.0 (A4) → 0.17.0 (A5) → 0.18.0 (A6) → **0.19.0-4C** (A7);
replay format `snapmon-pve-replay-4`; profile **p0@0.5.0** (p0@0.4.0 archived). 14-fixture digest (every version bump
changes every fingerprint because `battle_start` carries the engine version and profile hash): A2 `cc20cdf913db37dc`,
A3 `101f1cdeda3190e1`, A4 `8ecc3c940ee10344`, A5 `4299bc751b467e3d`, A6 `8f69e2b811bb370f`, **A7 `99bbed48c7a29b83`**
(CI emulator run 53: 14/14 = Node). The legacy projection (`tests/pve-baseline.js`) reproduces the accepted baseline
**`ef748e8067aab467`** at every step: the 14 lab fixtures behave identically; only listed post-baseline fields are new.

## Coverage

Registry `content/pve/registry/registry-4c.json`: 166 definitions, **0 implemented** (metadata, crosswalk and readiness
only; readiness E 102 / R 48 / N 14 / U 2). Shared primitives B1–B15 status: `docs/pve/4C_CROSSWALK.md`.

## Open owner decisions

Cap values (Poison, Bleed, Shock; evidence and recommendations: `CAPS_4C_A_2026-12-11.md`), Q2 Chain Signal packet
definition and Q13 detonation sequencing (same report §6), the provisional eligibility rows, the V01 interpretation
above, and authorization for 4C-B / 4C-C.
