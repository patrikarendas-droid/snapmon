# Turn-order tie-break: side-bias report (D-035)

2026-12-08 · Engine before: `0.4.0-4A` (commit `73dca32`, team A always first at shared timestamps). Engine after:
`0.4.1-4A-tie` (D-035: seeded first side, alternation per contested timestamp, interleaved batches). Profile `p0@0.1.0`,
seeds 1–300 per row, both sides use the same policy. Reproduce: `node tools/pve/bias-report.js [--engine <dir>]`
(before = a git worktree of `73dca32`). This report MEASURES bias; nothing forces a 50 % rate.

| Policy | Scenario | Before A – B | Before A % | After A – B | After A % (±95 %) |
|---|---|---|---|---|---|
| random | 2 sturdy vs 3 | 69 – 231 | 23 % | 21 – 279 | 7 % ± 2.9 |
| random | 2 sturdy vs 3 swapped | 288 – 12 | 96 % | 265 – 35 | 88.3 % ± 3.6 |
| random | duel | 237 – 63 | 79 % | 147 – 153 | 49 % ± 5.7 |
| random | 2v2 | 206 – 94 | 68.7 % | 155 – 145 | 51.7 % ± 5.7 |
| random | 3v3 | 209 – 91 | 69.7 % | 151 – 149 | 50.3 % ± 5.7 |
| random | 3v3-lab | 232 – 68 | 77.3 % | 160 – 140 | 53.3 % ± 5.6 |
| random | 3v1-boss | 300 – 0 | 100 % | 300 – 0 | 100 % ± 0 |
| random | 3v1-boss swapped | 0 – 300 | 0 % | 0 – 300 | 0 % ± 0 |
| random | 5v10 | 0 – 300 | 0 % | 0 – 300 | 0 % ± 0 |
| random | 5v10 swapped | 300 – 0 | 100 % | 300 – 0 | 100 % ± 0 |
| damage-first | 2 sturdy vs 3 | 139 – 161 | 46.3 % | 42 – 258 | 14 % ± 3.9 |
| damage-first | 2 sturdy vs 3 swapped | 295 – 5 | 98.3 % | 244 – 56 | 81.3 % ± 4.4 |
| damage-first | duel | 237 – 63 | 79 % | 147 – 153 | 49 % ± 5.7 |
| damage-first | 2v2 | 266 – 34 | 88.7 % | 151 – 149 | 50.3 % ± 5.7 |
| damage-first | 3v3 | 293 – 7 | 97.7 % | 144 – 156 | 48 % ± 5.7 |
| damage-first | 3v3-lab | 271 – 29 | 90.3 % | 151 – 149 | 50.3 % ± 5.7 |
| damage-first | 3v1-boss | 300 – 0 | 100 % | 300 – 0 | 100 % ± 0 |
| damage-first | 3v1-boss swapped | 0 – 300 | 0 % | 0 – 300 | 0 % ± 0 |
| damage-first | 5v10 | 0 – 300 | 0 % | 0 – 300 | 0 % ± 0 |
| damage-first | 5v10 swapped | 300 – 0 | 100 % | 300 – 0 | 100 % ± 0 |

## Reading

- **Mirror matches** (duel, 2v2, 3v3, 3v3-lab): before, team A won 68.7–97.7 %. After, every mirror row is within the
  95 % interval of 50 % (48–53.3 %).
- **Side-swap check** on the near-even asymmetric case ("2 sturdy vs 3": two combatants with HP ×1.5 and Attack
  ×1.25 against three standard ones). An unbiased engine gives the sturdy team the same win rate on either side.
  - random policy, sturdy team as A / as B: before 23 % / 4 %, after 7 % / 11.7 %;
  - damage-first: before 46.3 % / 1.7 %, after 14 % / 18.7 %.
  - The side gap fell from 19–45 points to 4.7 points (about 1.6 standard errors at n = 300, not significant).
- **Lopsided asymmetric rows** (3v1 boss, 5v10 and their swaps) are decided by the matchup itself (100 % / 0 % in both
  engines), so they cannot show side bias. They are kept as regression rows.
- **Remaining structural effect (neutral, not a side bias):** in exact mirrors with fully deterministic damage (no
  crits), the winner is whoever holds priority at the decisive shared timestamp. That is now the seed's tie-break
  draw, not team A (hand-computed fixture in `tests/pve-engine.js`: the no-crit duel is won by the side acting first
  at t = 1200).
- **Unchanged by the correction:** turn frequency, gauges and overshoot (tests: 450/300/240 turns by t = 30,000;
  12 vs 8 turns for Speed 150 vs 100). Deterministic replay still reproduces fingerprints.
- Synthetic P0 fixtures only; these are no balance conclusions.
