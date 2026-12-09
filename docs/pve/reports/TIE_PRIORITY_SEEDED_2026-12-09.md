# Tie priority: strict alternation (D-035) → seeded 50/50 per contested timestamp (D-053) — 2026-12-09

Measurement only; nothing was rebalanced (owner brief §8). Engines: build 34 = `0.7.0-4E1` (`133d354`, D-035
alternation) and `0.8.0-4E1` (this revision, D-053). Same seeds 1–300, same scenarios, same policies; each matchup is
also run with the teams swapped. Command: `node tools/pve/bias-report.js [--engine <old src/pve>] --seeds 1..300`.

## Win counts (team A / team B, team A share ± 95 % interval)

| Policy | Scenario | build 34 (alternation) | 0.8.0 (seeded per timestamp) |
|---|---|---|---|
| random | 2 sturdy vs 3 | 21 / 279 (7 % ± 2.9) | 32 / 268 (10.7 % ± 3.5) |
| random | 2 sturdy vs 3 swapped | 265 / 35 (88.3 % ± 3.6) | 272 / 28 (90.7 % ± 3.3) |
| random | duel | 147 / 153 (49 % ± 5.7) | 156 / 144 (52 % ± 5.7) |
| random | 2v2 | 155 / 145 (51.7 % ± 5.7) | 144 / 156 (48 % ± 5.7) |
| random | 3v3 | 151 / 149 (50.3 % ± 5.7) | 146 / 154 (48.7 % ± 5.7) |
| random | 3v3-lab | 161 / 139 (53.7 % ± 5.6) | 161 / 139 (53.7 % ± 5.6) |
| random | 3v1-boss | 300 / 0 (100 % ± 0) | 300 / 0 (100 % ± 0) |
| random | 3v1-boss swapped | 0 / 300 (0 % ± 0) | 0 / 300 (0 % ± 0) |
| random | 5v10 | 0 / 300 (0 % ± 0) | 0 / 300 (0 % ± 0) |
| random | 5v10 swapped | 300 / 0 (100 % ± 0) | 300 / 0 (100 % ± 0) |
| damage-first | 2 sturdy vs 3 | 42 / 258 (14 % ± 3.9) | 35 / 265 (11.7 % ± 3.6) |
| damage-first | 2 sturdy vs 3 swapped | 244 / 56 (81.3 % ± 4.4) | 268 / 32 (89.3 % ± 3.5) |
| damage-first | duel | 147 / 153 (49 % ± 5.7) | 156 / 144 (52 % ± 5.7) |
| damage-first | 2v2 | 151 / 149 (50.3 % ± 5.7) | 153 / 147 (51 % ± 5.7) |
| damage-first | 3v3 | 144 / 156 (48 % ± 5.7) | 154 / 146 (51.3 % ± 5.7) |
| damage-first | 3v3-lab | 151 / 149 (50.3 % ± 5.7) | 144 / 156 (48 % ± 5.7) |
| damage-first | 3v1-boss | 300 / 0 (100 % ± 0) | 300 / 0 (100 % ± 0) |
| damage-first | 3v1-boss swapped | 0 / 300 (0 % ± 0) | 0 / 300 (0 % ± 0) |
| damage-first | 5v10 | 0 / 300 (0 % ± 0) | 0 / 300 (0 % ± 0) |
| damage-first | 5v10 swapped | 300 / 0 (100 % ± 0) | 300 / 0 (100 % ± 0) |

- **Mirror matches** (duel, 2v2, 3v3, 3v3-lab): team A wins 48–53.7 % with either rule — inside the 95 % intervals.
- **Side swap, near-even asymmetric case** (`2 sturdy vs 3`): the sturdy side wins 89.3 % / 90.7 % (random) and 88.3 % /
  89.3 % (damage-first) on the two sides with D-053 — a gap of 1.4 and 1.0 points (build 34: 4.7 and 4.7 points).
- Lopsided cases (boss, 5v10) are decided by the matchup, not by priority (300/0 either way).

## Priority distribution and streaks (equal Speed, 300 battles × 30 contested timestamps, basic attacks only)

| Measure | build 34 (alternation) | 0.8.0 (seeded) |
|---|---|---|
| Team A first at contested timestamps | 50.0 % (exactly alternating) | 50.2 % of 9,000 |
| Seed 1, first 16 contested timestamps | BABABABABABABABA | BBAABABBABABBAAA |
| 1v1: longest run of one side's natural turns | 2 | 2 |
| 1v1: runs of length 1 / 2 (18,000 runs) | 9,300 / 8,700 | 13,565 / 4,435 |
| 3v3: longest run of one side / of one combatant | 2 / 1 | 2 / 1 |

With alternation the 1v1 order was always A → B → B → A → A → B …: a double turn at nearly every boundary. With an
independent draw per timestamp a double happens only when consecutive draws differ in the right way (≈ 25 % of
boundaries) and a triple is impossible, because every contested timestamp gives each combatant exactly one turn
(batching, not a cap). The engine test `tests/pve-engine.js` asserts this over 200 seeds.

> **Correction note (2026-12-09, after the build-35 review; wording only — the measured data above are unchanged, no
> scheduler change).** The "≈ 25 % of boundaries" above is the probability that one *particular* side (say team A) gets
> the double turn at a boundary between two contested timestamps. A double turn for *either* side happens when two
> consecutive draws differ (the second team of timestamp t is the first team of t + 1): for independent fair draws in a
> synchronized 1v1 that is ≈ 50 % of boundaries combined (≈ 25 % A + ≈ 25 % B). The no-triples-by-tie-alone rule and
> the rest of the approved turn mechanics are unchanged.

## Determinism

D4/D5 (`node --expose-gc tools/pve/diagnostics.js`): 0 mismatches across log levels, replay, repeat and fresh processes.
The forecast uses a copy of the tie RNG counters, so viewing it never draws; `tests/pve-engine.js` checks that the
forecast at t = 0 equals the first 15 actual turns and changes no state or draw count.
