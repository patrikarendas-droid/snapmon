# PvE engine — technical reference (Phase 4A foundation + 4B effects, statuses, Chain Capacity)

Status 2026-12-11: **engine 0.19.0-4C (Phase 4C-A1…A7 complete; cap checkpoint, D-082; §17), profile p0@0.5.0 (R12 traits block).** Before 4C: engine 0.13.0-4E1 = the accepted provisional P0 baseline; 4E-1 / 4E-1V closed (D-081). Option C cadence (D-079: periodic effects every 50 units with doubled tick counts; D-080: Bleed halves after every second activation, phase state; its phase-carry choices stay provisional). (2026-12-10 wording was: "waiting for the owner's 4E-1 / 4E-1V gate".) (Before: 0.12.0-4E1 = D-068 exact missing-HP healing + read-only `inspect()`; 0.11.0-4E1 = D-064–D-067 variance and per-owner packets; 0.10.0-4E1 = D-060–D-063; 0.9.0-4E1 = D-057–D-059; 0.8.0-4E1 = D-047–D-056.)

- **Normative design:** `docs/pve/SPEC.md` (v1.1) and `docs/pve/DECISIONS.md` (D-001…D-037).
- **This file** documents how the engine realises them. §15 lists every interpretation I had to make (open to review);
  §16 lists the questions for the 4B gate.
- **All numbers** are P0 test assumptions from `content/pve/profiles/p0.json` (`p0@0.4.0`); none is written into the code.
- **Synthetic fixtures:** the `lab.*` actions and `lab.p.*` passives are synthetic test fixtures, not the family/group
  registry (milestone 4C).

## 1. Scope

| Implemented (4A + 4B) | Later milestone |
|---|---|
| seeded counter RNG, fixed-point time, Speed gauges, D-035 tie order, decisions, replay, CLI | family/group abilities, passives, traits as registry (4C) |
| direct / status damage, healing + overheal, Decay, Shield / Barrier / Guard / interception / reflection / recoil | rarity, loadouts, inheritance, specializations (4D) |
| Burn, Poison, Bleed, Shock, Regeneration; buffs, debuffs, marks; Stun, Freeze, Silence, Taunt; Haste, Chill, gauge lock | Link Circuit pairs, Resonant Relic `primaryEffect` (D-021), Photosynthesis aggregation (4C) |
| status operations: refresh, stack, extend, cleanse, dispel, consume, copy / spread, transfer, detonate, convert (→ Burn/Shock) | conversion into Poison/Bleed (rule needed, §16) |
| optional resources (Charge, Momentum, Growth, Essence, Resonance): gain, spend, transfer, caps, overflow | phone lab UI (4E-1), tools (4E-2), stress/phone perf (4F) |
| Chain Capacity: root budgets ×2, packets, reaction queue, costs, discounts, Second Wind, ceilings, called attacks, extra turns | captured monsters, identity lookup, saves (Phase 6+) |

## 2. Files and loading

`src/pve/`:

| File | Contents |
|---|---|
| `core.js` | canonical JSON, hashes, RNG, heap, fixed point |
| `profile.js` | profile validation, overrides, hash |
| `damage.js` | exact packet maths |
| `actions.js` | basic + `lab.*` actions |
| `effects.js` | effect store and status operations |
| `ops.js` | op vocabulary + damage / heal / shield pipeline + resources |
| `chain.js` | Chain Capacity and reactions |
| `passives.js` | system reflection + `lab.p.*` fixtures |
| `battle.js` | state, scheduler, roots, turns, decisions, outcomes |
| `sim.js` | policies, runner, replay |
| `scenarios.js` | built-in scenarios |
| `index.js` | Node entry |
| `profile-p0.js` | GENERATED copy of `content/pve/profiles/p0.json` for the WebView (`tools/pve/build-profile-js.js`) |

- **Loading:** each file is UMD, so it loads with `require()` in Node and as a classic script in the WebView (`globalThis.PVE`).
- **Isolation:** only the developer-only Combat Laboratory loader in `src/ui.js` loads it, lazily, when `DEV_TOOLS` is
  true and the tools are unlocked (`docs/pve/LAB.md`). `build-web.js` copies `src/pve/` and `src/combat-lab/` only with
  `--dev-tools`; `check-web.js` rejects them in a `DEV_TOOLS=false` package, and CI runs it on the full release
  configuration and (via `check-apk.js`) on the unsigned release APK every run (D-037, D-045).

## 3. Determinism

- Integers everywhere: time (subticks), gauge (points), HP, Energy, shield points, resources.
- Coefficients are per-mille of a stat; percentages and multipliers are basis points.
- Every damage and heal packet is one exact rational in `BigInt`, rounded once (§7).
- **RNG:** a counter-based draw `mix(seed, stream, n)`. The streams:
  - `tiebreak`: one draw per battle;
  - `combat`: accuracy, then crit, per hit;
  - `ai:A` / `ai:B`: AI policies, in a separate generator.

  A roll is drawn only when its chance is strictly between 0 and 100 %.
- **Ordering:** explicit keys only (time, phase, order, insertion seq), never object iteration. Modifier lists are
  applied in sorted key order.
- **Fingerprint:** a 64-bit rolling hash over every event's canonical JSON, identical at every log level.
- **Tested:** log levels, replay, repeated runs and fresh processes give identical fingerprints
  (`docs/pve/reports/DIAGNOSTICS_4B_2026-12-08.md`).

## 4. Time, gauge, scheduling, tie order

- **Representation:**
  - time = integer subticks (1000 per unit);
  - gauge = integer points (10⁹ per gauge unit; threshold 10¹¹);
  - gain per subtick = `speed × rate_bp`, where `rate_bp = max(10 %, 100 % + Σ modifiers)`;
  - ready time = `now + ceil(remaining / gain)`; the overshoot is kept.

  Turn counts are exactly proportional to Speed over a long run (450 / 300 / 240 by t = 30,000 for Speed
  150 / 100 / 80).
- **Rate modifiers:** Haste / Chill effects contribute the strongest instance of each. The gauge is integrated with the
  old rate before any change. Freeze pauses the gauge (explicit flag until its expiry runs); a refresh never adds time
  (D-007). Stun consumes the next normal turn. Advance / Delay is clamped to [0, threshold] with no banked turns; a
  gauge lock blocks external delays.
- **Same-timestamp order:**
  1. phase 0: global recovery, then effect ticks and lab timers, in stable effect order;
  2. phase 1: expiries;
  3. phase 2: normal turns, in **D-035 batches with D-053 priority**:
     - all combatants ready at T form a batch;
     - a contested batch interleaves the sides (P1, Q1, P2, Q2, …) from the side priority, with stable order within a
       side and the longer side's remainder appended;
     - D-053 (supersedes the D-035 alternation): at each CONTESTED timestamp one `tiebreak` draw (`below(2)`, 0 → A)
       decides which side goes first; uncontested timestamps and battle creation draw nothing; only priority is random;
     - a member no longer ready when its slot comes is skipped (`turn_order_skip`);
     - combatants made ready at T during the batch form a follow-up batch at T with the same priority, no new draw (tested);
     - extra turns, called attacks and reactions never use or change the priority.
- **Forecast:** `timeline(n)` applies the same rules to copies, including the running batch and the actor whose turn
  is in progress. Tie draws come from a COPY of the RNG counters (`new Rng(seed, rng.state().counters)`), so the
  forecast shows exactly the draws the scheduler will make if nothing changes, and calling it any number of times
  changes no state and draws nothing. Entries carry `contested` and `first`. If later actions change which timestamps
  are contested, the forecast changes with them (it is conditional).
- **Evidence:** `docs/pve/reports/TIE_ORDER_BIAS_2026-12-08.md` (D-035: mirror matches 68.7–97.7 % team A before,
  48–53.3 % after) and `docs/pve/reports/TIE_PRIORITY_SEEDED_2026-12-09.md` (D-053: mirrors 48–53.7 %, side-swap gap
  4.7 → 1.0–1.4 points, equal-Speed 1v1 never more than 2 consecutive natural turns, A first 50.2 %).

## 5. Roots, turns, extra turns (D-003, D-004)

- **One root each for:** every global recovery boundary; every effect tick (each instance separately, even at the same
  timestamp); every expiry; every lab timer; turn-start; each chosen Quick Action; each chosen Main Action; turn-end.
- Each root snapshots two budgets when it opens (§11). Events record their root.
- **Normal turn (D-046; supersedes bonus → main):**
  1. integrate the gauge and subtract the threshold (once);
  2. turn-start root; if a Stun is pending it is consumed and the turn is skipped (turn-start and turn-end still occur);
  3. action phase with explicit slot state `S.turn.used = { main, quick }`. While the Main slot is unused, or the Quick
     slot is unused and some Quick Action is legal, the engine asks ONE decision `{ slot: 'turn', options (Main and
     Quick, each with `slot`; a consumed slot → `legal: false, reason: 'slot_used'`), used, canEnd }`. Answers:
     `{ action, targets }` (either category, any order) or `{ end: true }` (only after the Main Action, Quick unused).
     Each chosen action consumes its slot and runs in its own root (kind `main` / `quick`); the next decision is asked
     only after that root has fully resolved, so legality reflects Energy, statuses, cooldowns, deaths and targets.
     No simulated time passes; recovery, ticks and gauge are untouched. **D-050:** the phase ends ONLY through End
     Turn (`{ end: true }`, accepted once the Main Action has resolved, refused before), also when both slots are used
     or nothing is legal (`complete: true`) — or when the actor dies or the battle ends (no request). While waiting,
     `advance()`, `view()`, `timeline()` and `status()` change nothing (tested);
  4. turn-end root, then reschedule. A battle that ends during an action asks nothing more.
- **Extra turns:** a reaction can grant one. The root then **pauses** with an `extra:true` main-only decision
  (`slot: 'main'`, no End Turn); budgets, queue, RNG and tie state are untouched (tested). The decision resolves inside
  the same root, and the root resumes draining afterwards. It never reads, resets or consumes the normal turn's
  Main/Quick slots; called attacks and reactions consume no slot either (`tests/pve-turns.js`).

## 6. Actions, Energy, cooldowns, targets

- **Costs:** main/low 2, med 3, high 5, Quick 1, basic 0 (the Quick tier keeps the legacy profile key `bonus_low`).
- **Cooldowns:** high 200, Quick 100 (`cooldowns.bonus_low`). An action is ready again when `now ≥ use time + cooldown`.
- **Energy:** start 4, max 10, +1 at every recovery boundary.
- **Basic attack:** +2 Energy when **manually chosen**, including in an extra turn, after the attempt resolves (D-036).
  A called basic grants nothing; the overflow above max is counted.
- **Target modes:**
  - `enemy`, `enemy_all` (exactly all living enemies);
  - `self`, `ally` (a teammate, not self), `team` (incl. self);
  - `none`.

  Targets are validated before payment and rechecked per effect, with no free retarget.
- **Silence:** only the basic action is legal (Quick Actions are blocked too).
- **Taunt:** single-target offensive choices must target a living taunter; AoE is unaffected. Choosing such an action
  consumes a charge.

## 7. Damage, healing, modifiers, rounding, allocation (for owner review at the 4B gate; D-008, D-009, D-034)

**Variance (D-064, engine 0.11.0):** an eligible positive packet carries one multiplier v/10000, v uniform integer in
[10000 − r, 10000 + r] (P0 r = 1500; `variance.damage_bp` / `heal_bp`, 0…5000; r = 0 → no draw), drawn from the
dedicated counter-based `variance` stream as `10000 − r + rng.below('variance', 2r + 1)` when the packet resolves
(direct: after the hit and crit rolls, before Barrier / Shield / HP; heal: before the cap). v multiplies inside the exact
rational product below (direct: next to the crit multiplier, so a crit multiplies the rolled value), then the single
half-up rounding and minimum-positive rule apply. Eligible / excluded packets: `docs/pve/DECISIONS.md` D-064; in the code
callers pass `vary: true` (DoT ticks, Regen, coefficient splash / recoil / heals; direct hits always roll).
**Exact missing-HP healing (D-068, engine 0.12.0):** `heal_missing` (a percentage of MISSING HP) no longer rolls
and draws nothing; Decay and other healing modifiers, the HP cap, rounding and events are unchanged. Amounts derived
from resolved damage (lifesteal-like, reflect) stay exact as before. No lab fixture uses `heal_missing`: the 14 recorded
battles are unchanged except for the engine version inside every fingerprint (digest `b9a1ce6e4b5b9247` →
`f6be4af36bc18d08`); 0.11.0 replays are refused with an explanation.

```
DIRECT HIT (one packet per successful hit):
  raw   = Σ components [ coef_pm/1000 × S × statBp/10000 × Π typeBp/10000 ]
          S = A (or D for Defense-scaled components); statBp = 10000 + Strength (Fortification for D);
          typeBp = per-type target multipliers: resistance (10000 − 2000), thematic-weakness traits (e.g. 11500)
          components = the authored hit + Empowerment (+0.30A of its type) + later extra components
  out   = (10000 + Σ outgoing_bp)/10000 × Π outMult_bp/10000      (additive bonuses; Corrosion penalty as a multiplier)
  crit  = crit_mult_bp/10000 (15000 = ×1.5) on a critical successful direct hit, else 1
  in    = Π incoming_bp/10000: Vulnerability (12000), Guard (10000 − 2500, direct only), lab modifiers
  def   = K / (K + D × (10000 + Fortification)/10000 × (10000 − min(10000, Σ penetration_bp))/10000),  K = 200
  damage = roundHalfUp(raw × out × crit × in × def);  minimum 1 if positive
STATUS / NON-DIRECT PACKET (DoT tick, pulse, splash, reflection, recoil, detonation):
  damage = roundHalfUp(raw_milli/1000 × Π typeBp/10000 × Π incoming_bp/10000 (no Guard) × K / (K + D × (10000 + Fort)/10000))
  no accuracy roll, no crit, no penetration, never blocked by Barrier; minimum 1
HEALING:
  heal = roundHalfUp(raw_milli/1000 × (10000 + Σ healing_done_bp)/10000 × Π healing_received_bp/10000)   (Decay = 7000)
  actual = min(missing HP, heal); excess = heal − actual (overheal event even at full HP); HP never above max
```

- **Accuracy and crit:** hit chance = clamp(accuracy + Precision − evasion − Evasion, 5 %, 100 %). The crit chance
  (10 % + Focus) is rolled once per successful hit.
- **Composition:** Strength changes A once; outgoing percentage bonuses add; incoming multipliers multiply in stable
  order; penetrations add (cap 100 %); flat components are summed exactly before the single rounding.
- **Status potency** is snapshotted at application:
  `raw_milli = roundHalfUp(coef_pm × A × (10000 + Strength)/10000 × (10000 + Exposure)/10000)`. Exposure applies to
  harmful statuses received. Defense, Vulnerability and resistance apply at tick time.
- **Rounding:** half up, once per packet; raw potency is kept in 1/1000 damage units.
- **Multi-source allocation (D-009):**
  - Poison deals one packet per owner per tick (that owner's stacks summed).
  - Bleed deals one packet per owner share per tick. After every `statuses.bleed.halve_every`-th activation at the
    same pool (P0 2 since D-080; 1 before) the pool halves (floor), and the shares are re-split by largest remainder
    (ties: the earlier share first). `phase` (0 … H − 1) counts the activations already dealt at the current pool; the
    remaining budget is phase-aware (pool 40, H 2: 156 fresh, 116 after one, 76 after two), used by detonation,
    conversion and inspection. A reapplication keeps the phase; copy / transfer onto an EMPTY recipient carries it; an
    existing recipient keeps its own (D-080 interpretations, for review).
- **Worked examples** (all in the tests):

  | Case | Result |
  |---|---|
  | basic | 53 |
  | basic, crit | 80 |
  | heavy, 20 % penetration | 143 |
  | Strength | 67 |
  | Fortification | 49 |
  | Vulnerability | 64 |
  | Guard | 40 |
  | Empowerment (fire) | 73; 69 vs fire resistance |
  | Burn tick 25 raw | 17 |
  | Burn tick with Exposure | 20 |
  | Burn tick vs fire resistance | 13 |
  | Poison 2 stacks | 13 |
  | Bleed 35 raw (tick interval 100, halve every tick — the Build 42 cadence pinned in tests/pve-effects.js) | 23 → 11 → 5 → 3 → 1 → 1 |
  | Bleed 35 raw, P0 Option C (halve every 2nd activation) | 23 23 11 11 5 5 3 3 1 1 1 1 |
  | Shock pulse 8 raw | 5 |
  | reflection of 53 | 9 |
  | detonation 60 % of 50 raw | 20 |

## 8. Effects (`effects.js`)

One instance record per effect: owner, source, applied-at, expiry, tick schedule, potency / stacks / pool / pulses,
magnitude, type, charges.

| Rule | Kinds | Behaviour |
|---|---|---|
| strongest | Burn, Regeneration | one instance with an ORDINARY component (D-060): a stronger potency replaces potency **and owner**; nominal duration = max(remaining, new); the next tick is unchanged (D-010) — plus finite contributions (below) |
| pulses | Shock | one instance; ordinary component: the stronger packet (pulses × potency) wins; duration max — plus finite contributions |
| stacks | Poison | per-stack owner, potency, insertion number and expiry. Ordinary stacks share one expiry, refreshed to max(current, now + 400) when an ordinary application adds stacks; copied/transferred stacks keep their own remaining time (cohorts, D-048); ticks aggregate per source over the active stacks; each cohort prunes at its expiry (`status_stack_expire`); cap 20 over all cohorts, the newest of a batch accepted (D-049); 0 added → no refresh, `status_ignored` |
| pool | Bleed | whole-unit pool (raw rounded half up, min 1, cap 3 × max HP) with owner shares; no duration; removed at 0 (`depleted`) |
| owner | Strength, Fortification, Precision, Focus, Evasion, Guard, Haste, Reflect, Resistance (per type), Vulnerability, Exposure, Chill, Hunt, Target | one instance per owner; same owner refreshes; the strongest live instance applies |
| single | Decay, Corrosion, Freeze, Silence, Barrier, gauge lock, Stun · replace: Taunt, interception, Empowerment, Predictive Routing | one instance; refresh never shortens (Barrier: charges add up to 2) · newest replaces |

- **Durations:** ticks × `statuses.tick_interval` (Option C, D-079: 6 × 50 = 300 for Burn / Regen / Shock, 8 × 50 = 400
  for Poison; corrected 2026-12-11 — this line used to say "ticks × 100", the pre-Option-C interval); default 200; short 100; marks 300; Barrier,
  Guard, interception and Empowerment 200; Freeze and Silence 100; Taunt 200; Stun until consumed.
- **Ticks:** the first tick comes one interval after application; the final tick resolves before the expiry at the
  same timestamp. A refresh or extension that prolongs an effect after its last scheduled tick re-arms ticking
  (tested: a Burn re-applied inside its final tick root keeps ticking).
- **Operations:**
  - cleanse: oldest harmful first, marks excluded, Poison as a whole pool;
  - dispel: oldest beneficial first;
  - consume (with remaining budget); extend;
  - copy / spread: the copier owns every copied stack/share; each stack keeps its own potency × ratio (floor, min 1
    milli) and ITS OWN remaining duration × ratio (floor, min 1 unit; D-048), Bleed whole units × ratio (floor, min 1);
    `stacks_bp` takes the NEWEST stacks (D-049); no immediate tick — the recipient's cadence applies;
  - transfer: removes the original and re-applies it with each stack's/share's ORIGINAL owner; potency and each
    stack's remaining duration × 75 % (`ratio_bp`; `potency_bp` / `duration_bp` override each, 10000 = the future
    Fluid Motion rule); one application event; no free tick (it may expire before its first tick) (D-039, D-048);
  - extend (Poison): every cohort moves by the same amount (D-048).
  - detonate: removes it; releases budget × ratio as one non-direct packet of its damage type, by the detonating actor;
  - convert (Burn / Shock only): total = floor(budget × 60 %), split over `convert_ticks` (P0 6 since D-079; Shock 18 pulse packets) by largest
    remainder, residual to the earliest packets, no minimum potency → the raw sum equals the total; `status_convert`
    event; total 0 applies nothing. Final mitigated rounding (min 1 HP per positive packet) is separate.
  - **components and additive finite packets (D-060, supersedes the D-047 strongest-packet merge, engine 0.10.0):** a
    Burn / Shock / Regen holds an ORDINARY component (`potency`, `pulses`, `ordOwner`, nominal `ordExp`) and FINITE
    contributions `fin` — per upcoming tick a list of `{ owner, raw }` (Shock: a pulse list). A conversion, a carried
    finite payload (copy / transfer) or a final-tick extension ADDS contributions at the positions of the existing
    cadence (position k = the k-th upcoming tick; a fresh instance starts one interval later); nothing is discarded,
    nothing is promoted into the ordinary potency. Ordinary (re)application changes only the ordinary component
    (strongest wins, nominal duration max); when the ordinary component has no tick left it is cleared and a new
    ordinary application starts it fresh. `status_refresh` with `merge: 'additive'`, `added` (raw milli), `schedule`
    (the combined upcoming packets) and `finite` (finite raw still to come).
  - **one packet per owner per tick (D-065, supersedes the D-060 largest-contributor attribution):** the tick's
    components are aggregated per owner — Burn / Regen: one packet per owner; Shock: one packet per owner per pulse
    position (pulse-major; pulse count = the longest component) — in a stable order (the ordinary owner first, then
    first appearance in the finite order), all inside ONE activation (one root, one `status_tick` with `owners` when
    several). Each owner packet is its own variance roll, mitigation, rounding, shield consumption and reaction source;
    the aggregate base budget is exact. Recommended interpretation, owner confirmation pending.
- **Remaining budget:** Poison = Σ per stack potency × its own remaining ticks (D-048); Burn / Shock = Σ of the combined upcoming packets (ordinary + finite);
  Bleed = Σ of its decay sequence.
- **Removal reasons:** expiry (`status_expire`), cleanse, dispel, consume, transfer, replacement, depleted, convert,
  exhausted (D-057), defeat (`effects_cleared` with a snapshot). A Burn / Shock / Regen / Poison reaches `status_expire`
  inside its final tick root (D-061), not in a separate expiry root.
- **Functional status principle (D-057; D-061 / D-062, engine 0.10.0):** `functional(e)` — a Burn / Shock / Regen has
  an upcoming positive packet; a Bleed pool > 0; Poison has stacks; Barrier / Taunt / interception have charges; every
  other effect (conditional, protective, control, resource) is functional while active. Consequences:
  - apply: finite packets are trimmed to those that fit their lifetime on the destination cadence, trailing empty
    packets dropped; an all-zero finite payload is not applied (`status_ignored` `empty`); an application that would
    get NO tick at all is not applied (`status_ignored` `no_ticks`);
  - **end after the final tick (D-061, Q12):** `expiresAt` of a Burn / Shock / Regen is its LAST upcoming tick
    (ordinary ticks = ticks up to the nominal `ordExp` on the cadence; finite = `fin.length`); after that tick's packet
    resolves the effect is removed in the same tick root (`status_expire`), before any reaction. A Poison stack's
    functional end is its last eligible tick on the pool's grid (`effEnd`); the cohort is pruned in that tick
    (`status_stack_expire`), the effect goes with its last cohort. Nominal durations (`ordExp`, Poison `shared` / `exp`)
    are kept internally: they decide the tick count and refresh / extension, and copy / transfer still carry the nominal
    remaining duration (D-039 / D-048). Carried Poison stacks that reach no tick on the recipient's cadence are not added
    (`status_ignored` `no_packets`);
  - tick: if only zero packets remain the effect is removed as `exhausted` (D-057);
  - **extend (D-062, option C):** a functional Burn / Shock with finite packets gains floor(by ÷ interval) ticks, each a
    copy of its final remaining tick (components, owners, pulses); the ordinary component continues if it is part of
    that tick; a remainder smaller than one interval adds nothing (`status_ignored` `partial_tick`); `status_extend`
    reports `ticks` and the combined `schedule`. Ordinary-only Burn / Shock / Regen: nominal `ordExp` + by (ordinary
    ticks); Poison: every cohort + by (D-048); other kinds: `expiresAt` + by;
  - copy / transfer / convert / detonate of a non-functional effect: declined (`status_ignored` `exhausted`), nothing
    consumed; copy / transfer carry the ordinary component (if it still has ticks; dropped if less than one interval
    remains) and the finite contributions scaled one by one (never the potency as a fallback);
  - detonate with remaining budget 0: `effect_skipped` `no_budget`, the effect is kept (defensive; with D-061 a
    functional Burn / Shock always has budget);
  - a zero intermediate packet before a later positive packet, mitigation of a tick (shield, resistance) or a waiting
    trigger is not exhaustion; a Regen keeps ticking at full HP.
- **Defaults for explanations:** `effects.defaults(P)` returns the same `bp(kind)` / `duration(kind)` that `install`
  uses, so the lab's explanations (D-058) never hold a second copy of the numbers.

**Read-only inspection projection (D-070, engine 0.12.0):** `effects.inspect(e)` and `battle.inspect()` describe every
live effect for the lab's inspection sheet: the upcoming BASE raw packet per tick with per-owner parts (Shock per
pulse), next tick, ordinary / finite parts, Poison cohorts and per-owner packets, Bleed pool and owner shares, and the
remaining base budget. They emit no events, draw nothing, mutate nothing (no pruning) and are not part of `snap()` or any
fingerprint; `tests/combat-lab.js` checks hand values and that inspection changes neither the RNG state nor the events.

**Option C cadence (D-079, engine 0.13.0, profile p0@0.4.0):** the interval and every tick count come from the
profile (`statuses.tick_interval` 50, Burn / Shock / Regeneration 6, Poison 8, `convert_ticks` 6, `bleed.halve_every`
2); `defaults().duration` = ticks × interval keeps 300 / 400 units. Extension adds floor(units / interval) ticks (+1
cycle = 2). Non-periodic timings (Energy recovery, gauge, cooldowns, other durations) are unchanged. Comparison:
`docs/pve/reports/CADENCE_OPTION_C_2026-12-10.md`; tool `tools/pve/cadence-compare.js`.

## 9. Protection

- **Shield:**
  - per-grant owner, points, expiry (300) and efficiency;
  - total capped at 100 % max HP: the excess is reported as `overflow`, and a gain at the cap is only `shield_overflow`;
  - oldest grant first. Capacity of a grant = floor(points × 10000 / consumption_bp), with Corrosion consumption
    ×1.25 and an optional trait replacement. If the remaining damage ≥ capacity the grant is exhausted (all points,
    `shield_break`); otherwise it uses ceil(block × consumption / 10000) points. A grant whose capacity is 0 (e.g. 1
    point under Corrosion) is exhausted by any positive packet without absorbing (`shield_break` with `absorbed: 0`, no
    absorb event). A partial absorption that uses the last point (efficiency > 100 %) is a break too (D-044);
  - break and absorb events carry the packet's actor (attacker / status owner); `shield_absorb.grants` lists only grants
    with positive absorption;
  - ONE `shield_absorb` per recipient per packet, with a per-grant breakdown (D-013); expiry is not a break.
- **Barrier:** one charge prevents a whole eligible direct hit, after the hit is recorded and before the Shield. It
  emits `barrier_block` with no absorb event. Max 2 charges; duration 200.
- **Guard:** −25 % on direct damage only (strongest instance).
- **Interception:** only a single-target direct hit; the protector must be alive and be neither attacker nor target;
  once per hit; finite charge; free redirect (D-012).
- **Reflection** (`sys.reflect`): a paid reaction of the holder's side. It returns 25 % of the actual direct HP loss
  as a non-direct packet of the same damage type against the attacker's defense (D-041). A mixed-type direct hit is
  one packet typed by the hit's authored type, so it reflects once, with that type. Reflected damage is never
  reflected again.
- **Recoil:** a self-packet with ordinary mitigation that can be absorbed by Shield. Mutual defeat in one root → draw
  (tested).

## 10. Healing and resources

- **Healing** is described in §7. A heal at full HP produces only an `overheal` event; Decay reduces the heal before
  the actual/excess split.
- **Resources** (`charge`, `momentum`, `growth`, `essence`, `resonance`):
  - range 0…cap (6 + trait bonus); the overflow is lost and counted;
  - events only for positive gain / spend / transfer;
  - default spend 3;
  - transfer moves min(requested, available, recipient room).

  Energy transfer works the same way.

## 11. Chain Capacity (`chain.js`; spec §1, §4.4, §5.1; D-011, D-018, D-019, D-031)

- **Budgets (per root, per side):**
  - base = min(ceiling, 8 + team development bonus 0…8). A lab fixture may set the base per side.
  - reserves = 3 per living Second-Wind owner of the side, in stable order, trimmed so base + reserves ≤ ceiling
    (default 32; 16 and 64 tested).
  - Nothing ever refills, and a new owner never adds a reserve inside a root.
- **Packets and matching:**
  - events are collected per packet; a packet resolves completely first;
  - eligible reactions are enqueued in event order, then priority (higher first), owner actor order, definition id;
  - only living owners are matched;
  - bookkeeping events never trigger (root, batch, reaction, skip, release, start/end, lab, extra-turn and
    called-attack markers).
- **Execution (FIFO):**
  1. the owner must be alive (`owner_defeated` otherwise);
  2. `ready` must hold (side-effect free, no RNG; `no_effect` skip, not charged — D-011);
  3. the cost is computed without consuming discounts: base 1, or 2 for a multi-recipient reaction or a called attack;
     Neural Efficiency, then Predictive Routing, then Optimized; floor 1;
  4. if the remaining budget is short, reserves are released one by one (bookkeeping `reserve_release`, living owners
     only, once each);
  5. still short → `reaction_skip` (capacity); the released capacity stays (D-031) and no discount is consumed;
     otherwise pay (limited discounts are consumed only if they lowered the cost) and run.
- **Independence:** one side's exhaustion never stops the other side.
- **Guards vs. exhaustion:** the technical guards (events per root, roots, time) end the battle as `unresolved` with a
  diagnostic snapshot including budgets. Capacity exhaustion is a normal, logged chain end.
- **Called attacks:** the caller's side pays 2 and the attack is a separate called attempt with no Energy.
- **Extra turns:** the granting reaction pays; the turn then pauses the root (§5).

## 12. Event reference (main types)

| Group | Events |
|---|---|
| Attacks | `attack_initiated` (attempt; `called`), `hit` (chance_bp, crit), `avoided`, `critical_hit` |
| Protection | `intercept`, `barrier_block`, `shield_absorb` (grants), `shield_break`, `shield_gain` / `shield_overflow` / `shield_expire` |
| Damage and healing | `damage` (only positive HP loss: amount, absorbed, actual, overkill, direct, source, damage_type, marked), `heal`, `overheal`, `defeat` (+ marks), `effects_cleared` |
| Statuses | `status_apply` / `status_stack` / `status_refresh` / `status_extend` / `status_tick` / `status_remove` (reason) / `status_expire` / `status_transfer`, `status_convert` (budget, total, schedule), `status_ignored` (capped / empty / no_ticks / partial_tick / exhausted / no_packets; D-057, D-061, D-062), `status_refresh` (`merge: 'additive'`, `added`; D-060), `status_extend` (`ticks`; D-062), `status_stack_expire` (Poison cohort, D-048), `detonate` |
| Resources and timeline | `resource_gain` / `resource_spend` / `resource_transfer`, `energy_gain` / `energy_spend` / `energy_transfer`, `rate_change`, `gauge_shift`, `gauge_shift_blocked`, `gauge_paused` / `gauge_resumed` |
| Chain | `reaction`, `reaction_skip`, `reserve_release`, `called_attack`, `extra_turn_start` / `extra_turn_end` |
| Turns and roots | `end_turn_chosen` (End Turn with the Quick Action unused; D-046), `turn_batch`, `turn_order_skip`, `turn_start`, `turn_skipped`, `turn_end`, `action_used` (extra), `action_resolved` (attack_id), `taunt_consumed`, `root_open` (budget), `root_close` (spent / left) |

Fields can never overwrite `seq`, `t`, `type` or `root`; the engine throws if they would.

## 13. Outcomes and guards

| Outcome | When |
|---|---|
| `win` | a side has no living combatant at a root end |
| `draw` | both sides wiped at the same root end (recoil fixture) |
| `stalemate` | no future turn, expiry, tick or timer can occur |
| `unresolved` | a technical guard stopped the run (configurable `technical.*`), with a diagnostic snapshot; never a win or loss |

## 14. Profiles, scenarios, tools

- **Profile:** `content/pve/profiles/p0.json` `p0@0.5.0` since 4C-A3 (`p0@0.4.0` archived in `content/pve/profiles/archive/`; this line said `0.3.0` before 2026-12-11) (statuses, traits, buffs, controls, protection, resources, chain, lab, variance).
  Overrides are explicit, change the hash, and are recorded in replays.
- **Lab events** (scheduler fixtures): `status`, `shield`, `damage`, `ops` (any op list as a given actor), plus the 4A
  hooks.
- **Scenarios:** `chainBase` / `chainBonus` per side; `passives` and `traits` per combatant.
- **Tools:**
  - `tools/pve/sim.js`: single runs, event logs, batches, replays;
  - `tools/pve/bias-report.js`: side bias;
  - `tools/pve/diagnostics.js`: D1–D5 (`node --expose-gc`);
  - the phone Combat Laboratory (`src/combat-lab/`, `docs/pve/LAB.md`) drives the same engine in the WebView.

## 15. Interpretations made in 4B — reviewed by the owner (D-044; conditions there; item 8 with the D-039 corrections, item 10 temporarily)

1. Regeneration follows the Burn rule (one strongest instance).
2. Bleed pool in whole raw units; a separate packet per owner share.
3. Poison one packet per owner per tick; Shock one packet per pulse. Because each pulse is rounded separately, 3 × 5 =
   15 vs 16 for one packet.
4. Status damage uses Vulnerability, resistance and Defense, but not Guard or Barrier. Shields absorb every kind of
   damage.
5. Shield consumption rounding as in §9. A gain at the cap emits `shield_overflow` only.
6. Reflection uses the received damage type and the attacker's Defense, and is paid by the reflecting side.
7. Empowerment is consumed by the first successful hit of the next attack; if every hit misses it is kept.
8. Transfer = remove + re-apply (first tick one interval later). Copy uses ordinary reapplication at the recipient.
9. Detonation releases one non-direct packet attributed to the detonating actor.
10. Conversion into Burn / Shock only.
11. Taunt: newest replaces. Only chosen actions are constrained; reactions and called attacks are not.
12. Stun has no expiry until consumed. Freeze is a real effect (cleansable); the lab pause stays separate.
13. Interception only for single-target direct attacks.
14. Defeat clears all effects and shields; the `defeat` event snapshots marks.
15. A called attack uses the first other living ally (fixture choice; 4C defines eligibility). No retarget if the
    target died.
16. Reactions are matched only for owners alive at match time.
17. Every recovery boundary and expiry opens a root even if nothing reacts (D-003 / D-004 empty-root note).
18. `lab.p.safety_net` treats the owner as a teammate (fixture only; 4C defines each ability).

## 16. Questions for the owner

Answered at the 4B gate: Q1 → D-038, Q2 → D-040 (deferred to 4D), Q3 → D-041, Q4 → D-042, Q5–Q7 → D-043.
Answered 2026-12-09 and implemented: Q8 → D-047, Q9 → D-048, Q10 → D-049, Q11 → D-051.

Answered 2026-12-09 (Build 36 quickfix) and implemented: **Q12 → D-061** (periodic effects end after their final
functional tick); the finite-extension question → **D-062** (option C, final-tick potency); conversion overlap → D-060
(additive). **No open engine question.** Confirmed by the owner on 2026-12-10 (D-068): one packet per owner in a
shared tick (D-065) and additive carried finite packets (D-066); with one change to the D-064 eligibility details:
`heal_missing` is now exact (no roll), coefficient recoil still rolls, lab fixture packets do not.

Deferred (not blockers): Alchemical Poison/Bleed conversion normalization (Phase 4D, owner review first); stronger Taunt
variants that forbid Quick Actions (design possibility, D-051); authored abilities that extend or add damage to a finite
converted status beyond the final-tick rule (D-062; define with the ability); see `docs/pve/README.md` for the full deferred list.

- **Verifications:** release-package isolation — DONE in CI from run 31 (full release configuration and unsigned
  release APK, `check-web.js` / `check-apk.js --expect-release`), repeated every run. Real-phone determinism — VERIFIED
  for build 34 (engine 0.7.0-4E1) by the owner on 2026-12-09: MATCH 14/14, digest 4f3dda394271d497 = Node, 183 ms on the
  owner's Android 17 phone (WebView 158); build 35 (engine 0.8.0-4E1) verified the same way: 14/14, digest
  cf0e10283a84850a = Node, 234 ms. Each build needs its own check. Responsiveness and
  sustained performance on the phone: still under owner evaluation.

## 17. Phase 4C infrastructure (4C-A, D-082 … D-084)

Stage log of the shared foundations for the 166 authored definitions. Every step keeps the synthetic `lab.*` fixtures
and the earlier suites; the 14-case lab digest is kept byte-identical unless a step documents a deliberate change.

### 17.1 A1 — registry metadata, explicit coefficients (engine unchanged at 0.13.0-4E1, digest `ef748e8067aab467`)

- **Registry** (`content/pve/registry/registry-4c.json`, schema `snapmon-pve-registry-1`): the 166 definitions of spec
  §6 (86 actives, 40 shared passives, 40 primary-only traits; 6 family + 34 group packages) with stable ids
  `<family>.family.<slug>` / `<family>.<group>.<slug>` (primary traits `….trait.<slug>`; slug = name), kind, scope
  (shared / primary), tier, access (spec label → `main|quick` + cost tier; Energy and cooldown come from the profile),
  choice classes (`mode`, `status`, `resource`, `roles`, `effects`; `[]` = ordinary two-tap ability), the VERBATIM
  authored text, P0 seed fragments (and the family thematic weakness), attached v1.1 amendments, the approved 4C changes
  per definition (`approved`: R1–R14 / Q1–Q16 references), every numeric seed token (`values`), the review's crosswalk
  data (target, operations, primitives B1…B15, notes), readiness (R / E / N / U), the 4C-B batch and `implemented`.
- **Metadata only.** `src/pve/registry.js` validates (schema ≠ implementation coverage), indexes and describes it;
  `tools/pve/build-registry.js` generates `src/pve/registry-data.js` (WebView copy) and `docs/pve/4C_CROSSWALK.md`.
  No battle module loads the registry; no registry id is an action or passive; all 166 have `implemented: false` until
  their 4C-B batch implements and tests them. Descriptions are generated from the entry (name, access with profile
  Energy / cooldown, verbatim text and seed, approved changes) and end with an explicit "not playable" status.
- **Explicit coefficients:** an attack hit may carry an authored `coef_pm` (per mille of Attack; 1.4A = 1400) instead of
  a profile magnitude key; exactly one source per hit (`actions.hitCoefPm`, shared by `resolve`, the attack op and the
  damage-first AI). Before A1 `resolve` rejected `coef_pm` and the AI scored it 0. Defense-scaled, flat derived and
  conditional components arrive with A3.
- **Validation:** `tests/pve-registry.js` — counts and package shapes, unique ids, taxonomy (checked against the
  approved identity data by the test / tool; the engine never reads identity data, D-026), verbatim text / seed /
  weakness / amendment checks against SPEC §6 (all 40 P0 rows rebuilt exactly from the fragments), validator mutation
  tests, generated copies, descriptions, explicit-coefficient damage (93 = 1.4 × 100 × 200 / 300, half up) and AI choice.

### 17.2 A2 — staged choice schema, replay-4 (engine 0.14.0-4C; digest `cc20cdf913db37dc`, legacy projection = `ef748e8067aab467`)

- **Schema** (`actions.normalizeChoice`, `target: 'choice'`): `modes` (exactly one), `roles` (`side` enemy / ally / team /
  self / any; `min` / `max`; `distinct`; `offensive` + max 1 = the role Taunt constrains, D-051; `same_side`; `not_same`;
  gated by `mode` / `effect`), `status` (effect instances on the monsters of a role, `per` each / any, harmful / timed /
  kinds filters), `resource` (authored resource and quantity only, R10), `effects` (pick n distinct), `primary`.
- **Constructive, not enumerated:** the request option carries the spec INSTANCE (eligibility per role, instances per
  holder, available resources) and `targets: []`; `legal` = a valid choice exists (`constructChoice` with the default
  chooser as witness). `checkChoice(spec, choice)` is the single atomic validity rule (engine, policies, lab); a
  rejected decision changes nothing. `decide` keeps a private copy of the choice.
- **Execution:** ops may name `role:<id>`, run only in their `mode` / chosen `effect`, use chosen instances
  (`chosen: '<req>'` on copy / transfer) and the chosen resource (`spend: { chosen }`, `energy: { from_spent }`); an
  attack op may name its role with `to`. Taunt is consumed when the offensive role chose the taunter.
- **Replay:** format `snapmon-pve-replay-4` (decisions may carry `choice`; a choice decision has `targets: null`).
  A replay-3 record is rejected with an explanation; `sim.convertReplay` turns its decisions into replay-4 decisions
  (unchanged) and `sim.rerun` re-executes them, labelled "a new result, not a reproduction" unless engine and profile
  match. Format compatibility ≠ historical reproduction.
- **Policies:** `damage-first` scores a choice option by its hits and builds the default choice (lowest HP % first, as
  many as allowed — Rally Cry's AI default up to 2, Q14; newest instances; first available resource at the largest
  amount); `random` draws one option, then a random valid choice, from its own `ai:<side>` stream. Ordinary options keep
  their exact draw sequence.
- **Fixtures:** `actions.CHOICE_FIXTURES` (`fx.mode`, `fx.pair`, `fx.wild`, `fx.rally`, `fx.undertow`, `fx.overgrow`,
  `fx.repurpose`) — synthetic shapes of 4C abilities, not in the lab registry or presets.
- **Fingerprints:** the version string in `battle_start` changes every fingerprint (new digest `cc20cdf913db37dc`).
  `tests/pve-baseline.js` proves no fixture behaviour changed: mapping `battle_start` identity to 0.13.0-4E1 / p0@0.4.0
  and stripping `action_used.choice` (absent in the presets) reproduces all 14 frozen baseline fingerprints and
  `ef748e8067aab467`. Every later post-baseline field is listed there and here.

### 17.3 A3 — components, modifier hooks, R12 profile values (engine 0.15.0-4C, profile p0@0.5.0; digest `101f1cdeda3190e1`)

- **Hit components** (attack op hit fields): `coef_pm` (Attack) · `def_pm` (Defense, Fortification as its stat bonus;
  Impact 0.5D, Seismic Strike 1.0D) · `per_unit: { coef_pm, max }` (per gross unit of the action's preceding `spend`,
  R10) · `flat: [{ from: 'shield' | <env field>, bp }]` = EXACT derived raw (Improvised Strike 15 % of the current
  shield, Survival Surge 50 % of the actual heal via a heal op's `save_as`) · `bonus: [{ when, bp }]` conditional raw
  (additive outgoing bucket; Pounce +25 % vs marked) · `pen_bonus`, `crit_bonus` (conditional) · `reliable` (cannot miss:
  chance 10000, no accuracy draw; mitigation and protection unchanged) · `consumption_bp` (per-hit shield consumption,
  Seismic Strike ×1.25). Conditions are evaluated on the facts BEFORE impact.
- **Variance with exact parts (D-064):** `damage.directPacket` takes `exact` components; the packet is
  (Σ coefficient components × variance + Σ exact components) × every other multiplier, rounded once. Exact derived
  amounts never get a roll; an exact-only packet draws nothing. Hand-checked (`tests/pve-modifiers.js`: v = 10759 →
  (120 × v / 10000 + 9) × 2 / 3 = 92.07 → 92, while rolling the 9 too would give 93). Detonation's own sequencing (Q13)
  stays a checkpoint item.
- **Modifier layer** (`ops.normalizeModifiers`, actor spec `modifiers`): namespaced ids, 21 hooks, named order SOURCE →
  RECIPIENT → PROTECTION, conditions on the event (list in `src/pve/ops.js`). The 4B actor `traits` keys map onto the
  same hooks with identical behaviour. Engine code never names a family: the identity → modifier mapping lives in
  `src/pve/registry.js` `primaryModifiers(profile)`.
- **R12 values in the profile** (`p0@0.5.0`, block `traits`): Organic Bleed application ×1.30, Botanical Fire taken ×1.30,
  Hot Frost / Cold Fire taken ×1.30, Mechanical Corroded-and-unshielded outgoing ×0.70, Electronics Shock application
  ×1.30 (fresh applications only, never on a copied snapshot), Artifact Corrosion consumption ×1.50 REPLACING ×1.25,
  Acceleration +30 % rate while Momentum > 0, Perfect Alignment +30 pp crit vs marked, Made for a Purpose ×1.30
  absorption of grants to OTHER teammates, Structural Integrity own-shield consumption ×0.70. No other number changed:
  the profile equals the archived `content/pve/profiles/archive/p0-0.4.0.json` (hash 636a2181d1c7e4d3) plus the block,
  version and status note (tested). Normal cap seeds unchanged (D-084).
- **Exact shield ratios (Q9):** consumption per absorbed point = Π consumption factors ÷ Π grant absorption factors, in
  BigInt, no premature rounding: 100 points absorb 130 (Made for a Purpose), 142 (Structural Integrity ×0.70), 95
  (Artifact Corroded ×1.50 × 0.70 = 1.05), 66 (×1.50), 80 (ordinary ×1.25); a Made-for-a-Purpose grant on a Corroded
  non-Artifact holder uses ceil(100 × 1.25 / 1.30) = 97 points for 100 damage. Grants keep their own factors.
- **Resource-keyed rate:** `gauge_rate` modifiers are re-evaluated on every resource change (rate_change only when one
  switches); **history** (`actor.hist`): `taken` = type of the last damage packet received (Barrier-blocked included;
  Adapt) and `landed` = the primary types of the last two landed direct hits (Rapid Adjustment). Event-time evidence on
  the events themselves is A5.
- **Fingerprints:** engine 0.15.0-4C and profile p0@0.5.0 change `battle_start` only; the legacy projection still
  reproduces `ef748e8067aab467` (`tests/pve-baseline.js`); new lab digest `101f1cdeda3190e1`.

### 17.4 A4 — effect-store fixes (engine 0.16.0-4C; digest `8ecc3c940ee10344`)

- **Eligibility matrix (R4)** `effects.ELIGIBILITY` / `eligible(kind, op)` for copy / transfer / Relay, one explicit row
  per kind. Approved rows as R4. PROVISIONAL (flagged for the checkpoint): Chill copy + transfer, no Relay (a harmful timed
  numeric debuff); Silence, Resistance, Reflection, Gauge lock, Empowerment, Predictive Routing: none (control / owner
  specific / single-use charges — conservative). A refused copy / transfer is reported (`not_copyable`,
  `status_transfer_rejected: not_transferable`); cleanse / dispel / consume / extend rules are unchanged. Choice specs
  may filter effect instances by operation (`op: 'copy' | 'transfer'`).
- **Magnitude scaling (R4):** a copy / transfer scales a numeric effect's magnitude with its potency factor: additive bp
  directly (Strength 2500 → 1250 at 50 %; Chill keeps its sign), multiplier bp by their distance from ×1.00 (Decay ×0.70
  → ×0.85, Corrosion ×1.25 → ×1.125).
- **Transactional transfer (R5):** the recipient's acceptance is computed first; only the accepted part leaves the
  source. Poison: the newest stacks the recipient has room for (and that reach one of its ticks, D-061); Bleed: the
  largest number k of source units whose scaled units fit the recipient's pool room (shares split by largest remainder;
  e.g. room 30 at 75 %: k = 41, 30 arrive, 59 stay); whole-instance kinds only when they change the recipient
  (`no_change` otherwise). Order: recipient first, then the source. `status_transfer` reports `initiator` (the actor
  causing it), `accepted`, `kept`; a partial source keeps its record and emits `status_partial_remove`.
- **Partial consumption (R3 / Q10, Feast):** op `consume_harmful { n }`: damaging statuses first, newest applied first
  (Poison per stack, newest stack first; Burn / Bleed / Shock one unit each), then other harmful timed effects; marks
  excluded; each removed instance is reported once (`status_remove reason consume, by`), a partial Poison emits
  `status_partial_remove`; `env.consumed` / `env.consumedInstances` feed per-unit coefficients and Digest-style counts.
- **Real change detection:** `apply` returns `changed`; a refresh / stack event of a reapplication that changes nothing
  carries `changed: false` (D-010 / D-011 no-op skip can now be judged on the actual state).
- **Explicit overflow (D-084):** Bleed beyond the pool cap reports `dropped`; a Shock pulse request above the profile's
  `max_pulses` reports `clipped_pulses` / `max_pulses` (normal P0 caps unchanged; a test-only override keeps 13 pulses).
- **Normalized finite storage:** finite contributions are merged per owner per tick position (Shock: per pulse) when
  stored — lossless (ticks aggregate per owner, D-065); repeated copies can no longer multiply the stored list. (Whole-
  instance copies still add budget; Relay will copy deltas only, A6.)
- **Poison cohort index:** the per-stack list stays the lossless record; an index keeps ordinary / carried cohort totals;
  an application costs O(added + cohorts); expiry items: exactly one valid item per current cohort end time, kept while the
  time stays valid (identical firing to before; no accumulation of stale items). Prune uses a Set.
- **Categories:** cleanse / dispel `category`: decay, corrosion, control (Stun, Freeze, Silence, Taunt, Chill), damaging,
  timed.
- **Changed expectation (deliberate, R5):** `tests/pve-effects.js` "cap 20: room 2" — before, all four stacks left the
  source and two were lost (`dropped: 2`); now only the two accepted move and the source keeps the other two.
- **Fingerprints:** legacy projection still `ef748e8067aab467` (new fields `changed`, `clipped_pulses`, `max_pulses`,
  transfer `initiator` / `accepted` / `kept`, remove `initiator` / `by` are listed in `tests/pve-baseline.js`; none occurs in
  the presets except as documented); new lab digest `8ecc3c940ee10344`.

### 17.5 A5 — event-time provenance (engine 0.17.0-4C; digest `4299bc751b467e3d`)

Reactions are matched after their packet resolves (flush), so the facts they test must be ON the event, captured when it
happened; the reaction's `ready` re-validates the CURRENT state at execution (an owner defeated meanwhile is skipped).
New fields (all listed in `tests/pve-baseline.js`; the legacy projection still gives `ef748e8067aab467`):
- `hit` / `avoided`: `damage_type` (primary authored type), `marks` [{kind, owner}] of the actually hit target BEFORE
  impact (also on a killing blow; after interception = the protector's), `prev_type` (the previous landed direct type on
  the target, hit only; Rapid Adjustment), `taunted_by` (below).
- `attack_initiated` / `hit` / `avoided` `taunted_by` (Q4): the taunter whose Taunt was in force when the action was CHOSEN,
  captured before the charge is consumed (`taunt_consumed` precedes the hits); with Center Stage both forced attacks
  carry it.
- `damage.crossed`: HP thresholds 75 / 50 / 25 % crossed DOWNWARD by this packet (before > t, after ≤ t); one packet may
  cross several; healing back above allows re-crossing (Stress Response).
- `defeat.poison`: per owner, the remaining Poison stacks (potency, functional end) before the effects are cleared;
  already delivered ticks excluded (Colonize, R14).
- `status_remove.by` / `.action` for cleanse / dispel (and `by` for Feast consumption): who removed it with which active.
- `energy_transfer` is followed by the recipient's ACTUAL gain as one `energy_gain { why: 'transfer', by }`; `energy_gain.by`
  names another actor whose ability caused a gain. Gain reactions listen to `energy_gain` only (one family, no double
  trigger); nothing is reported for zero (a full recipient gets nothing, no overflow as gain).
- `gauge_shift.via` (chosen / reaction / …) and `action_resolved.slot` (main / quick).

### 17.6 A6 — routines, links, Relay deltas, reaction scopes (engine 0.18.0-4C)

- **Routines (R7, Q15)** — battle-level, one per caster (`ctx.installRoutine`, op `routine { routine: 'offense' | 'repair',
  coef_pm, activations, type }`): potency snapshotted at installation (Attack incl. Strength); first activation one full
  cycle (100) later, then every cycle, `activations` (default 3) + `routine_activations` modifiers (Redundant Drive +1);
  each activation is its own scheduled root (timer phase, after effect ticks, order 1e6 + caster order) with one variance
  roll; offense = a NON-direct packet (no accuracy, crit or direct-hit trigger), retargeting to the lowest HP % living enemy
  (stable order) if its target was defeated; repair = a heal on the caster. Events `routine_install`, `routine_activation`,
  `routine_retarget`, `routine_complete` (natural — only after the last activation; Cycle Completion), `routine_end`
  (`replaced` by a new installation, `caster_defeated`). Not effects: never copied, transferred, extended or dispelled.
- **Links (R8, Q15)** — battle-level, one per caster (`ctx.installLink`, op `link { duration }` on exactly two distinct
  living monsters of ONE side; recast replaces its own), overlapping links of different casters allowed; `link_end` on
  `expiry`, `replaced`, `endpoint_defeated`, `caster_defeated`. `ctx.linksOf(id)` lists them with the partner (caster
  order). Cross-team links are refused.
- **Relay deltas (Q1)** — status events of a real change carry `delta` (the accepted ordinary component and / or the
  finite packets added; Poison the accepted stacks; Bleed the units; named effects bp and duration).
  `effects.applyDelta(to, kind, delta, { owner, potencyBp, durationBp })` applies a SCALED copy of only that delta (carried:
  no fresh-application modifiers); `effects.deltaWouldChange(...)` predicts, side-effect free, whether it would change the
  recipient (a Relay's `ready`: a weaker / identical echo is a no-op, no cost). The Relay passive itself is 4C-B; a
  test-local fixture (broadened trigger: any member of the link owner's team, R8) measured: 2-node link, finite Shock 144 000
  milli: ×1.292 (50 %) / ×1.469 (75 %), 3 paid hops; 3-caster overlapping triangle at 75 %: ×2.125, stopped by the base 8
  capacity. Whole-instance copying (review: ×458 in 32 hops) is impossible through this path.
- **Reaction scopes** — a definition may declare `once: { per: 'root' | 'action' | 'hit' | 'window', key? }`: at most one PAID
  execution per scope (window = global full cycle [100k, 100(k+1)), Q6); a used scope skips with `reaction_skip
  scope_used` and no cost; a no-op / unpaid reaction does not use it.
- **Full-cycle passive hook** — the existing `global_recovery` event (every 100) is the full-cycle trigger (Deep Water shape
  tested); no new scheduler.
- **Fingerprints:** `status_apply / refresh / stack .delta` listed in `tests/pve-baseline.js` (legacy projection still
  `ef748e8067aab467`). Tests: `tests/pve-routines.js`.

### 17.7 A7 — additional targets, splash, called attacks, hit gates (engine 0.19.0-4C)

- **Additional targets (R13):** selector `additional:N` = up to N OTHER living enemies than the target, lowest HP % first,
  stable actor order on ties (actor order = id order within a side, so "stable by id" and the documented order agree);
  `additional_linked:N` puts the target's linked partners first (the actor's own links, then others in caster order —
  Chain Signal priority). True all-target ops stay all-target; Taunt is unaffected (D-051).
- **Splash / recoil from the resolved raw:** a damage op `from_hit: bp` deals an EXACT share of the action's first landed
  hit's resolved raw (its coefficient part with that hit's variance roll, plus exact parts) as a non-direct packet with no
  roll of its own. Detonation's full sequencing (Q13) is a checkpoint item; `unrolled_milli` is recorded alongside.
- **Called attacks (R2):** selector `strongest_ally` = the other living ally with the highest effective Attack (Strength
  etc.), stable actor order on ties, Stunned / Frozen excluded (Silence allowed); `call_basic { exclude_controlled }`
  re-checks the ally (alive, not Stunned / Frozen) and the victim (alive) AT EXECUTION — no substitution, no retarget; a
  failed check skips the call with no cost. 2 capacity (before discounts), paid by the caller. The synthetic `lab.pack`
  keeps its accepted behaviour (first other ally, no control check).
- **Hit gates (R9, Q3):** each attack hit records evidence in the action environment (`env.hits`: target, landed, marked
  before the hit, resolved raw); an op with `if_hit: { landed, marked }` runs only when the first hit landed (Barrier /
  shield prevention still landed) on a target marked before that hit (Pack Tactics shape).
- Tests: `tests/pve-targets.js`. Legacy projection unchanged (`ef748e8067aab467`).
