# Phase 4B diagnostics D1–D5 (engine characterisation)

2026-12-08 · Engine `0.5.0-4B` · profile `p0@0.2.0` · seeds 1–60 per row · random vs random
policies. Reproduce: `node --expose-gc tools/pve/diagnostics.js --seeds 1..60 --json out.json`.

**Read this first:** the loadouts are SYNTHETIC `lab.*` fixtures (plain = basic only; status = Burn/Poison/Bleed/Shock
+ Burn splash; reactive = counters, lifesteal, Safety Net, Gleam, Second Wind, called attacks; control = Freeze, Stun,
Silence, Taunt, Chill). The numbers characterise the ENGINE: how roots, reactions, budgets and timing behave, and
whether results are deterministic. They are **not** balance conclusions. Win rates, Energy pressure and control
strength depend on the authored family/group abilities (4C) and on real AI policies, so none of that is concluded here.

## D1 — roots, paid activations, fan-out, queue

Roots per 100 simulated units by kind (normal turns, status ticks, expiries); paid reaction activations per 100 units
for team A / B; the largest reaction fan-out and chain queue seen in any single root; the most capacity one side spent
in one root (ceiling 32); skipped reactions by reason (summed over all battles).

| Scenario | mean units | turn roots /100 | tick roots /100 | expiry roots /100 | paid /100 (A / B) | max fan-out | max queue | max paid / root | skipped |
|---|---|---|---|---|---|---|---|---|---|
| plain 1v1 | 1090 | 1.92 | 0 | 0 | 0 / 0 | 0 | 0 | 0 | — |
| plain 3v3 | 1245 | 5.06 | 0 | 0 | 0 / 0 | 0 | 0 | 0 | — |
| plain 5v5 | 1311.7 | 8.07 | 0 | 0 | 0 / 0 | 0 | 0 | 0 | — |
| status 1v1 | 861.7 | 1.87 | 3.16 | 0.4 | 0 / 0 | 1 | 1 | 0 | no_effect 394 |
| status 3v3 | 966.7 | 4.88 | 7.57 | 0.94 | 0.78 / 0.76 | 1 | 1 | 1 | no_effect 35 |
| status 5v5 | 1096.7 | 7.38 | 11.48 | 1.41 | 1.09 / 1.16 | 1 | 1 | 1 | no_effect 23 |
| reactive 1v1 | 3530 | 1.98 | 0.98 | 0.54 | 1.46 / 1.43 | 14 | 2 | 11 | capacity 75, no_effect 18, owner_defeated 1 |
| reactive 3v3 | 1230 | 4.67 | 1.91 | 4.59 | 12.08 / 11.48 | 30 | 9 | 17 | capacity 5075, no_effect 270, owner_defeated 14 |
| reactive 5v5 | 1141.7 | 6.63 | 2.67 | 11.74 | 24.65 / 23.78 | 56 | 25 | 23 | capacity 17811, no_effect 1273, owner_defeated 10 |
| control 1v1 | 3135.2 | 1.74 | 0 | 0.57 | 0 / 0 | 0 | 0 | 0 | — |
| control 3v3 | 3643 | 4.71 | 0 | 1.57 | 0 / 0 | 0 | 0 | 0 | — |
| control 5v5 | 3789.8 | 7.61 | 0 | 2.54 | 0 / 0 | 0 | 0 | 0 | — |
| plain 3v15 | 701.7 | 15.86 | 0 | 0 | 0 / 0 | 0 | 0 | 0 | — |
| status 3v15 | 700 | 14.54 | 11.49 | 0.66 | 0.59 / 1.78 | 1 | 1 | 1 | no_effect 28 |
| reactive 3v15 | 365 | 13.66 | 5.14 | 8.44 | 4.25 / 126.33 | 187 | 151 | 32 | capacity 11964, no_effect 39298, owner_defeated 18 |

- Status density drives tick roots (about 11.5 per 100 units in status 5v5 and 3v15), but each tick root costs only its
  own packet unless a reaction listens.
- Reaction volume grows with roster size: reactive 3v3 → 5v5 → 3v15 gives B-side paid activations of about 11 → 24 →
  126 per 100 units, and fan-out per root reaches 187. The ceiling holds: no side spent more than 32 in any root. In the
  3v15 swarm team B reached the ceiling (base 8 + 15 Second-Wind reserves trimmed to 24). This is the D1 scaling the
  owner asked to measure (D-003): finite but large.
- Skips are logged by reason: `capacity` (legitimate exhaustion), `no_effect` (D-011), `owner_defeated`.

## D2 — Energy economy and action usage (synthetic loadouts; random policy)

| Scenario | Energy gained / spent per 100 units (all actors) | overflow share | basic share | action tiers used |
|---|---|---|---|---|
| plain 1v1 | 1.1 / 0 | 81.2 % | 100 % | basic 100 % |
| plain 3v3 | 2.89 / 0 | 81.2 % | 100 % | basic 100 % |
| plain 5v5 | 4.57 / 0 | 81.4 % | 100 % | basic 100 % |
| status 1v1 | 2.87 / 2.76 | 3.6 % | 26 % | low 74 %, basic 26 % |
| status 3v3 | 7.57 / 7.21 | 3.1 % | 26 % | low 74 %, basic 26 % |
| status 5v5 | 11.47 / 10.9 | 3.3 % | 26 % | low 74 %, basic 26 % |
| reactive 1v1 | 3.17 / 3.15 | 2.9 % | 32 % | low 60 %, basic 32 %, high 8 % |
| reactive 3v3 | 7.59 / 7.68 | 2.7 % | 30 % | low 61 %, basic 30 %, high 8 % |
| reactive 5v5 | 10.86 / 11.01 | 2.2 % | 30 % | low 61 %, basic 30 %, high 9 % |
| control 1v1 | 3.01 / 2.93 | 6.6 % | 38 % | basic 38 %, low 34 %, high 14 %, med 14 % |
| control 3v3 | 8.17 / 8.02 | 5.5 % | 38 % | basic 37 %, low 34 %, high 14 %, med 14 % |
| control 5v5 | 13.16 / 13 | 5.4 % | 37 % | basic 37 %, low 35 %, high 14 %, med 14 % |
| plain 3v15 | 15.38 / 0 | 68.5 % | 100 % | basic 100 % |
| status 3v15 | 23.02 / 21.71 | 2.8 % | 25 % | low 75 %, basic 25 % |
| reactive 3v15 | 20.25 / 25.79 | 0.6 % | 14 % | low 81 %, basic 14 %, high 5 % |

- **Basic-only teams** lose about 81 % of their Energy to the cap. That is expected: they never spend it.
- **Mixed loadouts** lose about 2–7 %, and the random policy uses the basic action 14–38 % of the time.
- **Not meaningful yet:** whether High actives (5 Energy, 200 cooldown) are usable often enough is a design question for
  4C abilities and 4E policies. A random policy is no evidence for it.

## D3 — waiting, turn share, control uptime, starvation

| Scenario | max wait (units) | min turn share (living, ≥3 ideal turns) | control uptime | actors waiting > 300 units | ms / battle | events / battle |
|---|---|---|---|---|---|---|
| plain 1v1 | 100 | 1 | 0 % | 0 | 4.19 | 326 |
| plain 3v3 | 100 | 0.909 | 0 % | 0 | 9.38 | 905 |
| plain 5v5 | 100 | 0.909 | 0 % | 0 | 13.14 | 1489 |
| status 1v1 | 100 | 0.857 | 0 % | 0 | 3.48 | 413 |
| status 3v3 | 100 | 0.875 | 0 % | 0 | 10.44 | 1140 |
| status 5v5 | 100 | 0.875 | 0 % | 0 | 17.68 | 1934 |
| reactive 1v1 | 100 | 0.909 | 0 % | 0 | 11.61 | 1603 |
| reactive 3v3 | 100 | 0.833 | 0 % | 0 | 14.86 | 1934 |
| reactive 5v5 | 100 | 0.833 | 0 % | 0 | 29.63 | 3306 |
| control 1v1 | 300 | 0.794 | 25.9 % | 0 | 6.05 | 975 |
| control 3v3 | 400 | 0.789 | 25.4 % | 6 | 19.6 | 2864 |
| control 5v5 | 400 | 0.789 | 24.8 % | 17 | 38.09 | 4726 |
| plain 3v15 | 100 | 0.857 | 0 % | 0 | 13.55 | 1565 |
| status 3v15 | 100 | 0.833 | 0 % | 0 | 18.52 | 2006 |
| reactive 3v15 | 100 | 0.667 | 0 % | 0 | 23.53 | 2837 |

- **Control loadouts:** about 25 % of actor-time is under Freeze, Stun, Silence or Taunt; the longest wait is 300–400
  units (3–4 turn intervals); the lowest turn share is about 0.79. There was no unbounded starvation: every battle
  ended, with no stalemate and no guard stop.
- **Not meaningful yet:** whether that much control is fun or oppressive depends on the authored Cold/Loud abilities
  and their costs (4C) and on real AI policies (4E). It is listed in the risks, not concluded.
- **Turn share** is a rough ratio of turns taken to `floor(duration × speed / 10,000)`, among combatants alive at the
  end. Deaths and Haste/Chill make it imprecise.

## D4 / D5 — identical outcomes, reproducible order

35 battles (3v3, 5v5 and 3v15 rows, 5 seeds each). For each: full, summary and counters logging; replay of
the recorded decisions; a second identical run; and, for one seed per scenario, a fresh Node process.

| Check | Mismatches |
|---|---|
| Fingerprint and outcome identical across log levels | 0 |
| Replay reproduces the fingerprint | 0 |
| Repeated run gives the identical full event list | 0 |
| Fresh process gives the identical fingerprint | 0 |

## Performance and memory (desktop Node; phone not measured)

- **Speed:** 3–36 ms per battle. The slowest row is control 5v5 (long battles); reactive 5v5 takes about 26 ms.
- **Whole run:** 17.8 s.
- **Memory:** heap after forced GC grew 4.9 MB over the whole run (that run keeps its result tables). A
  dedicated retention check — four blocks of 250 reactive 3v3 battles with forced GC between blocks — measured
  5.1 → 5.1 → 5.1 → 5.2 MB, so no battle state is retained.
- **Phone:** Android WebView speed is untested (4E-1 / 4F). Determinism on the device remains an outstanding
  verification requirement (D-037).
