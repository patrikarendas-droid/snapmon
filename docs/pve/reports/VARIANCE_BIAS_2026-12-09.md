# Variance (D-064) — side bias and termination, 2026-12-09

Engine 0.11.0-4E1, profile p0@0.3.0, `node tools/pve/bias-report.js --seeds 1..200` (default ±15 %) and the same with
`--profile` set to variance 0 (a copy of p0.json with `variance` = 0). 4,000 battles each; measurement only, no balance change.

Reading: mirror scenarios (duel, 2v2, 3v3, 3v3-lab) stay within the 95 % band around 50 % with and without variance;
asymmetric scenarios keep their winner (variance widens the "2 sturdy vs 3" margin by a few points); every battle
ended (no draws, no guard stops). The 14 recorded lab battles keep all winners at ±15 %; at variance 0 they reproduce
build 38 exactly (outcome, end time, per-actor HP and damage dealt).

## Default ±15 %

```text
engine 0.11.0-4E1 · profile p0@0.3.0 · seeds 1..200 · both sides use the same policy
policy        scenario              A wins  B wins  draws  other   A %  (±95 %)
random        2 sturdy vs 3            15     185      0      0   7.5  ±3.7
random        2 sturdy vs 3 swapped    184      16      0      0    92  ±3.8
random        duel                    110      90      0      0    55  ±6.9
random        2v2                      95     105      0      0  47.5  ±6.9
random        3v3                      95     105      0      0  47.5  ±6.9
random        3v3-lab                 113      87      0      0  56.5  ±6.9
random        3v1-boss                200       0      0      0   100  ±0
random        3v1-boss swapped          0     200      0      0     0  ±0
random        5v10                      0     200      0      0     0  ±0
random        5v10 swapped            200       0      0      0   100  ±0
damage-first  2 sturdy vs 3            13     187      0      0   6.5  ±3.4
damage-first  2 sturdy vs 3 swapped    183      17      0      0  91.5  ±3.9
damage-first  duel                    110      90      0      0    55  ±6.9
damage-first  2v2                     101      99      0      0  50.5  ±6.9
damage-first  3v3                      87     113      0      0  43.5  ±6.9
damage-first  3v3-lab                  94     106      0      0    47  ±6.9
damage-first  3v1-boss                200       0      0      0   100  ±0
damage-first  3v1-boss swapped          0     200      0      0     0  ±0
damage-first  5v10                      0     200      0      0     0  ±0
damage-first  5v10 swapped            200       0      0      0   100  ±0
```

## Variance 0

```text
engine 0.11.0-4E1 · profile p0@0.3.0 · seeds 1..200 · both sides use the same policy
policy        scenario              A wins  B wins  draws  other   A %  (±95 %)
random        2 sturdy vs 3            23     177      0      0  11.5  ±4.4
random        2 sturdy vs 3 swapped    180      20      0      0    90  ±4.2
random        duel                    107      93      0      0  53.5  ±6.9
random        2v2                      95     105      0      0  47.5  ±6.9
random        3v3                      92     108      0      0    46  ±6.9
random        3v3-lab                 104      96      0      0    52  ±6.9
random        3v1-boss                200       0      0      0   100  ±0
random        3v1-boss swapped          0     200      0      0     0  ±0
random        5v10                      0     200      0      0     0  ±0
random        5v10 swapped            200       0      0      0   100  ±0
damage-first  2 sturdy vs 3            25     175      0      0  12.5  ±4.6
damage-first  2 sturdy vs 3 swapped    177      23      0      0  88.5  ±4.4
damage-first  duel                    107      93      0      0  53.5  ±6.9
damage-first  2v2                      98     102      0      0    49  ±6.9
damage-first  3v3                     101      99      0      0  50.5  ±6.9
damage-first  3v3-lab                  99     101      0      0  49.5  ±6.9
damage-first  3v1-boss                200       0      0      0   100  ±0
damage-first  3v1-boss swapped          0     200      0      0     0  ±0
damage-first  5v10                      0     200      0      0     0  ±0
damage-first  5v10 swapped            200       0      0      0   100  ±0
```
