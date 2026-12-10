# Option C periodic-effect cadence — comparison report (2026-12-10)

Owner-approved provisional P0 experiment (D-079): periodic effects tick every 50 units (half a Combat Cycle) with doubled tick counts; ordinary durations, authored potency per tick / pulse and everything else unchanged; Bleed halves after every second activation. **Not balance.** This report measures; it enforces nothing.

## Method

- Tool: `node tools/pve/cadence-compare.js --root <checkout> --seeds 1..100 --json <file>` — the SAME harness, scenarios, seeds and policies run against the Build 42 engine (a detached worktree of `1ef810f`: engine 0.12.0-4E1, profile p0@0.3.0, tick interval 100) and the Option C tree (engine 0.13.0-4E1, profile p0@0.4.0, tick interval 50). Raw data: `cadence/build42_tick100.json`, `cadence/optionC_tick50.json`.
- Corpus: all seven Combat Laboratory presets × three policy pairs × seeds 1–100 = **2,100 battles per engine** at the default ±15 %% variance. Policies: `damage-first vs random`, `random vs random`, and `status-first vs random` — a deterministic TEST policy in the harness (no RNG) that prefers conversion, detonation, copy, transfer, extension, status and healing actions, because damage-first ignores status operations. Not an enemy AI.
- Scripted exercises: 16 harness-only action scripts (a test registry on top of the engine) on a dummy with huge HP: Burn, Poison, Shock, Bleed, Regeneration, conversion (Poison → Burn / Shock, Bleed → Burn), +1-cycle extension (ordinary and converted), copy and transfer (Burn, Bleed), detonation (Burn, Bleed); each at zero variance (exact BASE raw) and at ±15 %%. The caster acts every 100 units, so "after 1 turn" = t=200 relative to an application at t=100.
- Columns are means per battle. "ticks" = periodic activations (status_tick roots); "packets" = periodic damage / Regeneration packets that changed HP; "status dmg" / "regen" / "direct" = realised HP (after mitigation, variance and overkill caps), not base budgets; "reactions" = reactions + called attacks; "ceilings" = reactions skipped for Chain Capacity; "units" = simulated battle length; "playback" = an ESTIMATE of Battle View playback at 1× (the lab's own beat plan summed; not measured on a device). Runtime = Node on this container (not a phone).
- Measured wall time for the whole corpus: 28.3 s (Build 42) vs 26.2 s (Option C), including the exercises.

## Battles (2,100 per engine)

| preset | policies | wins A / B / other (100 → 50) | units | normal turns | ticks | packets | status dmg | regen heal | direct dmg | reactions | max per root | ceilings | playback est. (s) | ms / battle |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| basics | damage-first vs random | 100/0/0 → 100/0/0 | 671 → 671 (+0 %) | 22.5 → 22.5 (+0 %) | 0 | 0 | 0 | 0 | 2020 → 2020 (+0 %) | 0 | 0 → 0 | 0 → 0 | 69.0 → 69.0 (+0 %) | 6.9 → 6.8 (-1 %) |
| basics | random vs random | 66/34/0 → 66/34/0 | 760 → 760 (+0 %) | 26 → 26 (+0 %) | 0 | 0 | 0 | 0 | 2215.3 → 2215.3 (+0 %) | 0 | 0 → 0 | 0 → 0 | 79.6 → 79.6 (+0 %) | 5.5 → 6.6 (+20 %) |
| basics | status-first vs random | 81/19/0 → 81/19/0 | 862 → 862 (+0 %) | 27.1 → 27.1 (+0 %) | 0 | 0 | 0 | 0 | 2199.3 → 2199.3 (+0 %) | 0 | 0 → 0 | 0 → 0 | 73.8 → 73.8 (+0 %) | 5.4 → 5.1 (-6 %) |
| speed | damage-first vs random | 100/0/0 → 100/0/0 | 629.9 → 629.9 (+0 %) | 26.3 → 26.3 (+0 %) | 0 | 0 | 0 | 0 | 1938 → 1938 (+0 %) | 0 | 0 → 0 | 0 → 0 | 71.8 → 71.8 (+0 %) | 5.2 → 4 (-23 %) |
| speed | random vs random | 100/0/0 → 100/0/0 | 1012.3 → 1012.3 (+0 %) | 46.6 → 46.6 (+0 %) | 0 | 0 | 0 | 0 | 2296.4 → 2296.4 (+0 %) | 0 | 0 → 0 | 0 → 0 | 163.2 → 163.2 (+0 %) | 7.6 → 9.7 (+28 %) |
| speed | status-first vs random | 100/0/0 → 100/0/0 | 1405.9 → 1405.9 (+0 %) | 60.6 → 60.6 (+0 %) | 0 | 0 | 0 | 0 | 2396.7 → 2396.7 (+0 %) | 0 | 0 → 0 | 0 → 0 | 222.0 → 222.0 (+0 %) | 13.4 → 11.3 (-16 %) |
| dot | damage-first vs random | 0/100/0 → 0/100/0 | 799 → 753 (-6 %) | 32 → 29.8 (-7 %) | 10 → 17.7 (+77 %) | 10 → 17.7 (+77 %) | 164 → 288.5 (+76 %) | 0 | 2048.6 → 1910 (-7 %) | 4 → 7.5 (+88 %) | 1 → 1 | 0 → 0 | 107.8 → 116.9 (+8 %) | 12.3 → 8.4 (-32 %) |
| dot | random vs random | 0/100/0 → 0/100/0 | 726 → 695 (-4 %) | 33 → 31.4 (-5 %) | 14.8 → 27.6 (+86 %) | 19.4 → 36.3 (+87 %) | 227.5 → 422.2 (+86 %) | 0 | 1529.9 → 1449.3 (-5 %) | 2.3 → 4.4 (+91 %) | 1 → 1 | 0 → 0 | 123.9 → 140.8 (+14 %) | 7.4 → 7.6 (+3 %) |
| dot | status-first vs random | 0/100/0 → 0/100/0 | 742 → 705 (-5 %) | 34.2 → 32.3 (-6 %) | 8.4 → 15.6 (+86 %) | 8.4 → 15.7 (+87 %) | 180.3 → 320.5 (+78 %) | 0 | 1338.4 → 1270.3 (-5 %) | 0 | 0 → 0 | 0 → 0 | 110.9 → 112.7 (+2 %) | 6 → 5.7 (-5 %) |
| defense | damage-first vs random | 100/0/0 → 100/0/0 | 592 → 592 (+0 %) | 25 → 25 (+0 %) | 0 | 0 | 0 | 0 | 1717.4 → 1717.4 (+0 %) | 0 | 0 → 0 | 0 → 0 | 72.9 → 72.9 (+0 %) | 4.1 → 4.4 (+7 %) |
| defense | random vs random | 100/0/0 → 99/1/0 | 885 → 883 (-0 %) | 39.8 → 39.8 (+0 %) | 4.6 → 9.1 (+98 %) | 3.5 → 6.5 (+86 %) | 0 | 81.5 → 151.1 (+85 %) | 1876.7 → 1880.6 (+0 %) | 0.4 → 0.4 (+0 %) | 1 → 1 | 0 → 0 | 148.8 → 153.5 (+3 %) | 9 → 9.6 (+7 %) |
| defense | status-first vs random | 100/0/0 → 100/0/0 | 915 → 921 (+1 %) | 40.5 → 40.8 (+1 %) | 12.8 → 26.6 (+108 %) | 10.9 → 18.5 (+70 %) | 0 | 250.8 → 418.1 (+67 %) | 1869.7 → 1886.5 (+1 %) | 0 | 0 → 0 | 0 → 0 | 170.9 → 188.5 (+10 %) | 9.4 → 10.2 (+9 %) |
| prism | damage-first vs random | 100/0/0 → 100/0/0 | 1042 → 1042 (+0 %) | 45.3 → 45.3 (+0 %) | 0 | 0 | 0 | 0 | 2688.8 → 2688.8 (+0 %) | 55.8 → 55.8 (+0 %) | 5 → 5 | 0 → 0 | 267.9 → 267.9 (+0 %) | 8.5 → 9.7 (+14 %) |
| prism | random vs random | 100/0/0 → 100/0/0 | 1373 → 1228.5 (-11 %) | 64.3 → 57.1 (-11 %) | 17.6 → 31.5 (+79 %) | 9.3 → 10 (+8 %) | 0 | 192.3 → 198 (+3 %) | 2332.9 → 2038.6 (-13 %) | 123.2 → 159.2 (+29 %) | 22 → 22 | 259 → 434 | 479.2 → 516.7 (+8 %) | 19.2 → 16.6 (-14 %) |
| prism | status-first vs random | 100/0/0 → 100/0/0 | 1594 → 1376 (-14 %) | 70.8 → 60.6 (-14 %) | 36 → 55.9 (+55 %) | 6.7 → 3.8 (-43 %) | 0 | 72.6 → 37 (-49 %) | 1866.6 → 1611.4 (-14 %) | 154.3 → 182 (+18 %) | 4 → 4 | 0 → 0 | 713.6 → 763.9 (+7 %) | 23 → 24.7 (+7 %) |
| boss | damage-first vs random | 100/0/0 → 100/0/0 | 1051 → 996.5 (-5 %) | 40.4 → 37.9 (-6 %) | 9.3 → 17.7 (+90 %) | 9.3 → 17.7 (+90 %) | 155.3 → 293.9 (+89 %) | 0 | 2965.2 → 2780 (-6 %) | 27.5 → 25.9 (-6 %) | 1 → 1 | 0 → 0 | 178.8 → 177.3 (-1 %) | 8.8 → 8.1 (-8 %) |
| boss | random vs random | 100/0/0 → 100/0/0 | 2097 → 1743.5 (-17 %) | 79.9 → 66.9 (-16 %) | 34.8 → 57 (+64 %) | 32 → 48.9 (+53 %) | 509.9 → 788.8 (+55 %) | 256.6 → 325.9 (+27 %) | 3049.9 → 2566.7 (-16 %) | 25.2 → 21.2 (-16 %) | 1 → 1 | 0 → 0 | 375.6 → 345.3 (-8 %) | 17.2 → 15.7 (-9 %) |
| boss | status-first vs random | 100/0/0 → 100/0/0 | 2386 → 1587 (-33 %) | 92.6 → 60.8 (-34 %) | 44.8 → 57.9 (+29 %) | 40.7 → 43.9 (+8 %) | 1551.9 → 1860.8 (+20 %) | 495.8 → 409.2 (-17 %) | 2167.4 → 1388.7 (-36 %) | 14.5 → 9.3 (-36 %) | 1 → 1 | 0 → 0 | 438.4 → 321.3 (-27 %) | 19.7 → 13.4 (-32 %) |
| swarm | damage-first vs random | 100/0/0 → 100/0/0 | 694 → 694 (+0 %) | 72.8 → 72.8 (+0 %) | 0 | 0 | 0 | 0 | 3582.8 → 3582.8 (+0 %) | 0 | 0 → 0 | 0 → 0 | 210.8 → 210.8 (+0 %) | 18.1 → 18.2 (+1 %) |
| swarm | random vs random | 0/100/0 → 0/100/0 | 601 → 615 (+2 %) | 92.3 → 92.5 (+0 %) | 2.6 → 3.9 (+50 %) | 2.6 → 3.9 (+50 %) | 38.8 → 57.5 (+48 %) | 0 | 2763.5 → 2786.5 (+1 %) | 2.3 → 3.6 (+57 %) | 1 → 1 | 0 → 0 | 291.0 → 295.9 (+2 %) | 23.8 → 23.4 (-2 %) |
| swarm | status-first vs random | 0/100/0 → 0/100/0 | 686 → 687 (+0 %) | 104.7 → 104.8 (+0 %) | 0.7 → 0.9 (+29 %) | 0.7 → 0.9 (+29 %) | 7.6 → 9.2 (+21 %) | 0 | 2359.3 → 2360.6 (+0 %) | 0.6 → 0.8 (+33 %) | 1 → 1 | 0 → 0 | 328.0 → 328.6 (+0 %) | 28.8 → 23.5 (-18 %) |

## Scripted exercises (zero variance = exact BASE raw before mitigation; ±15 % = realised)

| exercise | ticks (100 → 50) | base raw | HP lost at ±15 % | heal at ±15 % | detonation | last tick |
|---|---|---|---|---|---|---|
| Burn (ordinary) | 3 → 6 | 75 → 150 {"B1": 150} | 52 → 104 | 0 → 0 | 0 → 0 | t=400 → t=400 |
| Poison ×2 (ordinary) | 4 → 8 | 80 → 160 {"B1": 160} | 56 → 111 | 0 → 0 | 0 → 0 | t=500 → t=500 |
| Shock (ordinary) | 3 → 6 | 72 → 144 {"B1": 144} | 50 → 98 | 0 → 0 | 0 → 0 | t=400 → t=400 |
| Bleed (pool 35) | 6 → 12 | 67 → 134 {"B1": 134} | 47 → 93 | 0 → 0 | 0 → 0 | t=700 → t=700 |
| Regeneration on a wounded target | 3 → 6 | 75 → 150 {} | 0 → 0 | 77 → 154 | 0 → 0 | t=500 → t=500 |
| Poison ×2 → Burn after 1 turn (60 %) | 4 → 8 | 56 → 112 {"B1": 112} | 39 → 77 | 0 → 0 | 0 → 0 | t=500 → t=500 |
| Poison ×2 → Shock after 1 turn (60 %) | 4 → 8 | 56 → 112 {"B1": 112} | 41 → 76 | 0 → 0 | 0 → 0 | t=500 → t=500 |
| Bleed → Burn after 1 turn (60 %) | 4 → 8 | 54.2 → 108.4 {"B1": 108.4} | 38 → 73 | 0 → 0 | 0 → 0 | t=500 → t=500 |
| Burn, +1 cycle extension after 1 turn | 4 → 8 | 100 → 200 {"B1": 200} | 70 → 138 | 0 → 0 | 0 → 0 | t=500 → t=500 |
| Burn → converted Burn, then +1 cycle | 5 → 10 | 68 → 136 {"B1": 136} | 48 → 94 | 0 → 0 | 0 → 0 | t=600 → t=600 |
| Burn, copy (100 %) to B2 after 1 turn | 5 → 10 | 125 → 250 {"B1": 150, "B2": 100} | 88 → 175 | 0 → 0 | 0 → 0 | t=400 → t=400 |
| Bleed, copy (100 %) to B2 after 1 turn | 11 → 22 | 99 → 198 {"B1": 134, "B2": 64} | 70 → 136 | 0 → 0 | 0 → 0 | t=700 → t=700 |
| Burn, transfer (75 %) to B2 after 1 turn | 2 → 5 | 43.75 → 106.25 {"B1": 50, "B2": 56.25} | 30 → 75 | 0 → 0 | 0 → 0 | t=300 → t=350 |
| Bleed, transfer (75 %) to B2 after 1 turn | 5 → 10 | 57 → 114 {"B1": 70, "B2": 44} | 40 → 78 | 0 → 0 | 0 → 0 | t=600 → t=600 |
| Burn, detonate (60 %) after 1 turn | 1 → 2 | 25 → 50 {"B1": 50} | 18 → 34 | 0 → 0 | 20 → 40 | t=200 → t=200 |
| Bleed, detonate (100 %) after 1 turn | 1 → 2 | 35 → 70 {"B1": 70} | 25 → 47 | 0 → 0 | 21 → 43 | t=200 → t=200 |

## Findings

- **Unrelated mechanics unchanged.** Every battle without periodic effects is identical (basics, speed, swarm damage-first, defense damage-first, Prism damage-first: same outcomes, simulated length, turns, damage, reactions, playback estimate). No errors, no non-terminating battle, no guard stop in either engine.
- **Periodic output doubles as specified.** Ordinary Burn 75 → 150, Poison 40 → 80 per stack, Shock 72 → 144, Regeneration 75 → 150 base, Bleed (pool 35) 67 → 134; conversion keeps the exact rate × remaining base budget (more remains at the same moment, so more is converted: Poison → Burn 56 → 112 in total); +1 cycle adds 2 ticks (100 → 200 base for an ordinary Burn); detonation after one turn releases 60 % of a larger remaining budget (20 → 40 HP). Last-tick times and durations are the same; only the cadence and the totals change.
- **Battles with damage over time get shorter in simulated time** — DoT preset 799 → 753 units (damage-first), boss 1,051 → 997 (damage-first) and 2,386 → 1,587 (status-first, −33 %); periodic HP damage per battle rises 60–90 %. The 2,100 outcomes are unchanged except one: defense random-vs-random 100 → 99 A wins. No goal to force equal win rates; this is not a balance pass.
- **Playback.** More tick roots mean more beats per cycle; where battles also end sooner the estimate falls (boss −8 % / −27 %), where they do not it rises (DoT preset +8 % / +14 %, defense random +3 %, Prism random +8 %, Prism status-first +7 %). Battles are NOT promised to be shorter on the phone; real pacing needs the owner's playtest.
- **Chains.** In the Prism preset, reactions per battle rose 123 → 159 (random) and 154 → 182 (status-first) and Chain Capacity skipped more reactions (random: 259 → 434 over 100 battles); the longest chain per root is unchanged (22 / 4 / 5). My reading (not separately measured): ticks are twice as frequent and each tick is its own root that can start reactions. Bounded by design (D-011), no ceiling breach; worth watching on the phone (Prism chain readability).
- **Realised healing is not simply doubled.** Regeneration's base output doubles, but realised healing depends on missing HP and battle length: defense +67–85 %, boss random +27 %, while Prism status-first fell 73 → 37 per battle (battles 14 % shorter, more overheal).
- **Runtime.** Node time per battle is within noise (the whole corpus 28.3 s → 26.2 s on this container).

