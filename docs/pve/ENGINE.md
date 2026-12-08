# PvE engine — Phase 4A foundation (technical reference)

Status 2026-12-08: **4A accepted; D-035 tie order implemented (engine 0.4.1).** Normative design: `docs/pve/SPEC.md` (v1.1) and
`docs/pve/DECISIONS.md` (D-001…D-034). This file documents how the engine realises them and which choices are
implementation decisions open to review (§11). All numbers are **P0 test assumptions** from
`content/pve/profiles/p0.json`; none is written into the engine code.

## 1. Scope of 4A

| Implemented in 4A | Not in 4A (later milestone) |
|---|---|
| seeded counter RNG with independent streams | statuses, marks, buffs, controls as effects (4B) |
| fixed-point time, Speed gauges, retained overshoot, stable ordering | Chain Capacity, reactions, Second Wind, discounts (4B) |
| actors: HP, Attack, Defense, Speed, Energy; legal actions and targets | shields, Barrier, Guard, interception, reflection (4B) |
| basic attack, provisional direct damage (D-034), accuracy, crits | family/group abilities, passives, traits (4C) |
| Energy start/max/recovery, action costs, cooldowns, bonus slot | rarity gates, loadouts, inheritance, specializations (4D) |
| hooks for Haste/Chill/Freeze/Stun/Advance/Delay and damage modifiers | phone lab UI (4E-1), full tools (4E-2) |
| decision API, outcomes, stalemate, guards, trace, fingerprint, replay, CLI | captured monsters, identity lookup, saves (Phase 6+) |

The synthetic `lab.*` actions (`src/pve/actions.js`) are fixtures for exercising the engine, **not** the ability registry.

## 2. Files and loading

`src/pve/`: `core.js` (canonical JSON, hashes, RNG, heap, fixed-point helpers) · `profile.js` (validation, explicit
overrides, hash) · `damage.js` (D-034 formula) · `actions.js` (basic + lab fixtures) · `battle.js` (state, scheduler,
turns, decisions, hooks, outcomes, trace) · `sim.js` (policies, runner, replay) · `scenarios.js` (built-in abstract
scenarios) · `index.js` (Node entry). Each file is UMD: `require()` in Node, a classic script in the WebView
(attaches to `globalThis.PVE`, load order core → profile → damage → actions → battle → sim → scenarios).

- **Isolation:** no game file loads or references it; `tests/pve-engine.js` checks this statically.
- **Packaging:** `tools/android/build-web.js` copies `src/pve/` only with `--dev-tools`, and
  `tools/android/check-web.js` fails a `DEV_TOOLS=false` package that contains it.
- **Purity:** the engine code has no `Math.random`, clocks, storage, network or DOM (checked by the same test).

## 3. Determinism

- **Integers everywhere:** time (subticks), gauge (points), HP, Energy, stats.
- **Coefficients and percentages** are stored as per-mille (pm) and basis points (bp).
- **Damage** is evaluated as one exact rational in `BigInt` and rounded once, half up. No floating-point rounding can
  differ between Node and the Android WebView.
- **RNG** (`core.Rng`): a draw is a pure function `mix(seed, stream, n)`. The streams are:
  - `combat`: accuracy, then crit, per hit;
  - `ai:A` / `ai:B`: AI policies, kept in a separate generator, so they never shift combat rolls.

  A roll is drawn only when its chance is strictly between 0 and 100 %. The state is `{ seed, counters }`.
- **Ordering** comes from explicit keys only (time, phase, order, insertion seq), never from object iteration.
  Modifier lists are applied in sorted key order.
- **Fingerprint:** a 64-bit rolling hash of every event's canonical JSON. It is identical at every log level.

## 4. Time, gauge and scheduling (D-002, spec §4.1)

| Quantity | Representation (P0) |
|---|---|
| simulated time | integer subticks, 1000 per time unit |
| gauge | integer points, 10⁹ per gauge unit; threshold 100 → 10¹¹ |
| gauge gain per subtick | `speed × rate_bp`, where `rate_bp = max(min_rate_bp, 10000 + Σ rate modifiers)` |
| ready time | `now + ceil((threshold − gauge) / gain)`; the overshoot is kept after a turn |

- The k-th turn of an unmodified actor happens at `ceil(k·10¹¹ / (speed·10⁴))` subticks. Over a long run, turn counts
  are exactly proportional to Speed (fixture: 450 / 300 / 240 turns by t = 30,000 for Speed 150 / 100 / 80).
- Event timestamps are exact to 1/1000 unit; precision finer than that is not claimed.
- **Rate change:** the gauge is integrated up to "now" with the old rate, then the actor is rescheduled. A stale queue
  item is invalidated by a per-actor version number.
- **Same-timestamp order:**
  1. phase 0 timers: global recovery, then lab hooks (later: status ticks);
  2. phase 1 expiries (end of a pause);
  3. phase 2 ready normal turns, ordered by the D-035 tie-break below.
- **Tie-break (D-035, since engine 0.4.1):**
  - **Batch:** when time reaches a timestamp T and the first normal turn at T is about to begin, every combatant ready
    at T forms the batch.
  - **Contested** (both sides present): sides interleave P1, Q1, P2, Q2, … from the priority side; stable declaration
    order within each side; the longer side's remainder is appended.
  - **Priority:** the first side comes from the seed's `tiebreak` stream (one draw at battle start, recorded as
    `tie_first` in `battle_start`). It alternates after every contested timestamp, at most once per timestamp.
    Uncontested timestamps neither use nor flip it.
  - **Members that change:** one that is defeated, paused or no longer ready at T when its slot comes is skipped
    (`turn_order_skip`); the others keep their slots.
  - **Newly ready at T** during the batch: they form a follow-up batch at T with the same priority value (flagged
    interpretation; see §12).
  - Timers, ticks and expiries at T still run before turns. Extra turns, called attacks and reactions never use or
    change the priority.
  - `turn_batch` events record each batch: members, contested, first side.
  - The forecast (`timeline(n)`) applies the same rules to copies, including the remainder of a running batch; it
    changes no state and draws no random number.
  - Before/after evidence: `docs/pve/reports/TIE_ORDER_BIAS_2026-12-08.md`.
- **Global recovery** happens at t = 100, 200, … (+1 Energy to every living actor). There is no recovery at t = 0.
- **Pause (Freeze hook)** sets an explicit frozen flag until its expiry runs, so a timer at the exact end timestamp
  (phase 0) still sees the actor frozen. Re-applying refreshes the end time and never adds to it (D-007).
- **Stun hook:** the next normal turn keeps its turn-start and turn-end events but takes no action; the gauge is spent.
  A second Stun while one is pending is ignored.
- **Advance/Delay hook:** ±gauge, clamped to [0, threshold]. No banked turns: two full advances give one turn.
- **Stalemate:** no valid turn, expiry or timer is pending. Global recovery alone cannot change the outcome.

## 5. Roots and turn flow (D-003, D-004)

- **One root each for:**
  - every global recovery boundary;
  - every scheduled timer or expiry;
  - turn-start;
  - the chosen bonus action (if any);
  - the chosen main action;
  - turn-end.
- A root carries `{ id, kind, t, actor, budget }`. `budget` is `null` in 4A; Chain Capacity attaches there in 4B.
  Every event records its root.
- **Turn:**
  1. integrate the gauge and subtract the threshold;
  2. turn-start root; if stunned, skip to step 5;
  3. bonus decision, if any bonus action is legal (skipping is allowed);
  4. main decision (required; the basic action is always legal while an enemy lives);
  5. turn-end root, then reschedule.
- **Decisions pause the simulation:** `advance()` returns `{ status: 'decision', request }`, and no time passes until
  `decide()` accepts a legal choice. A refused decision changes nothing: same fingerprint, Energy and queue.

## 6. Actions, Energy, cooldowns

- **Costs** come from `profile.costs`: main/low 2, med 3, high 5, bonus/low 1, basic 0.
- **Cooldowns** come from `profile.cooldowns`: high 200, bonus 100, others 0. An action is ready again when
  `now ≥ use time + cooldown`.
- **Energy:** start 4, max 10 (D-001); gains clamp to the max. The lost overflow is counted per actor (D2 metric), and
  no event is emitted for a zero gain.
- **Basic attack:** 0.8 A, Physical, free. When **chosen** it grants +2 Energy, after its hit resolves (§11.2).
  Called basic attacks come in 4B.
- **Targets:**
  - `enemy`: one living enemy;
  - `enemy_all`: exactly the list of all living enemies;
  - `self`;
  - `ally`: a living teammate other than self;
  - `none`.

  Targets are validated before any cost is paid and rechecked per hit. A defeated target's remaining hits are skipped
  without retargeting.

## 7. Damage, accuracy, crits (D-034, D-008, D-009, D-032)

```
damage = roundHalfUp( coef_pm/1000 × A × (10000 + Σ outgoing_bp)/10000 × Π (incoming_bp/10000) × crit
                      × K / (K + D × (10000 − min(10000, Σ penetration_bp))/10000) ),  min 1 if positive
```

- K = 200; crit multiplier = 1.5 on a critical successful direct hit.
- Hit chance = clamp(accuracy − evasion, 5 %, 100 %), rolled per hit. Crit (10 %) is rolled once per successful hit.
- **Worked examples** (A 100, D 100), checked in `tests/pve-engine.js`:

  | Case | Damage |
  |---|---|
  | basic 0.8 A | 53 |
  | basic, crit | 80 |
  | heavy 2.0 A, 20 % penetration | 143 |
  | incoming ×1.2 ×0.75 | 48 |
  | outgoing +10 % +10 % | 64 |
  | exact .5 (37.5) | 38 |
  | minimum damage | 1 |

- **Events (D-032):** `attack_initiated` (once per attack, even if every hit misses), `hit` / `avoided` (per hit),
  `critical_hit`, `damage` (only for a positive HP loss: `amount`, `actual`, `overkill`), `defeat`.
- **Not permanent balance:** the formula and the multi-source rounding policy are reviewed at the 4B gate.

## 8. Events, trace, replay

- **Every event** carries `seq`, `t` (subticks), `type`, `root`, plus typed fields. Field names may not collide with
  these four reserved keys (the engine throws).
- **Log levels:**
  - `full` keeps all events;
  - `summary` / `counters` keep only per-type counts and per-actor metrics;
  - the fingerprint and outcome are identical at every level (tested).
- **Summary** (`battle.summary()`):
  - outcome, duration, roots by kind, rng draws;
  - per actor: turns, max wait, damage dealt/taken, hits/misses/crits, Energy gained/spent/overflow, skipped turns.
- **Replay record** (`battle.record()`, format `snapmon-pve-replay-1`): engine version, profile id/version/hash/overrides,
  scenario, seed, ordered decisions, fingerprint, outcome. `sim.replay(record, profile)` refuses another engine
  version or profile hash, and must reproduce the fingerprint exactly.

## 9. Outcomes and guards

| Outcome | When |
|---|---|
| `win` (A/B) | a side has no living combatant, checked at every root end |
| `draw` | both sides wiped at the same root end (not reachable in 4A: no recoil/simultaneous effects yet) |
| `stalemate` | no future turn/expiry/timer can occur |
| `unresolved` | a technical guard stopped the run (`max_events_per_root` 10,000, `max_roots` 100,000, `max_time_units` 50,000), or a scripted run ran out of decisions; with a diagnostic snapshot. Never a hidden win or loss. |

## 10. Profiles, scenarios, CLI

- **Profile:** `content/pve/profiles/p0.json` (`p0@0.1.0`). Integers only; validated. Overrides are explicit, change
  the profile hash, and are recorded in replays.
- **Scenarios** (`src/pve/scenarios.js`): `duel`, `2v2`, `3v3`, `3v3-lab`, `3v1-boss` (HP ×4), `3v15-swarm`
  (HP ×0.25, Attack ×0.35), `5v10`, `speed-150-100-80`. A JSON file with
  `{ id, teams: { A: [...], B: [...] }, labEvents? }` also works. Combatant spec: `{ name, stats, mult_bp, preset,
  actions, energy }`.
- **Lab events** (scheduler-hook fixtures): `haste`, `chill`, `rate_mod`, `freeze`, `pause`, `stun`, `advance`,
  `delay`, `incoming_mod`, `outgoing_mod`, `evasion`, each at a time `at` with up to 3 decimals.
- **Policies:**
  - `basic`;
  - `damage-first`: the highest authored coefficient, then the lowest-HP % target;
  - `random`: uniform over legal (action, targets), using the side's AI stream;
  - `scripted(list)`.
- **CLI:** `node tools/pve/sim.js --list`, `--scenario 3v3 --seed 7 [--events] [--record r.json]`,
  `--scenario 3v3 --seeds 1..1000 [--csv out.csv]`, `--replay r.json`, `--override '{"hit":{"crit_chance_bp":0}}'`.
  Wall-clock time is measured by the CLI only, outside the engine.
- **Desktop Node figures** (300 seeds, random vs random): duel 1.7 ms/battle, 3v3 3.5 ms, 3v15 8.6 ms. Phone
  performance is not measured (4E-1/4F).

## 11. Implementation decisions open to owner review

1. **Tie order** — resolved by D-035 (owner, 2026-12-08). Before: team A always first; mirror duels 79 % A. After:
   mirror rows 48–53 % (within ±5.7 %). See §4 and the bias report.
2. The basic attack's +2 Energy after the attempt resolves (hit, miss or crit) — approved as D-036.
3. No random number is drawn for a certain (100 %) or impossible (0 %) roll. The accuracy roll precedes the crit roll.
4. Speed and all stats must be integers; Speed is limited to 1…1,000,000 for exact gauge arithmetic.
5. A global-recovery root is opened at every boundary, even when nobody gains Energy (D-003 defines one root per
   boundary).
6. The engine is packaged in the debug APK (unused until 4E-1) and excluded from release packages.
7. Battles start with every gauge at 0, so at equal Speed everyone's first turn is at t = 100 (spec "gauge starts at 0").

## 12. Questions for the owner

- 4A gate Q1 (tie order) → D-035; Q2 (basic attack Energy timing) → D-036. Both answered 2026-12-08.
- **Open (D-035 point 7):** combatants that become ready at a timestamp T while T's batch is running form a follow-up
  batch at T with the same priority value. The alternative would be to merge them into the running batch's
  interleave. Please confirm.
