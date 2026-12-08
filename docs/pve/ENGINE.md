# PvE engine — technical reference (Phase 4A foundation + 4B effects, statuses, Chain Capacity)

Status 2026-12-08: **engine 0.5.0-4B; Phase 4B implemented, waiting for the owner gate.**

- **Normative design:** `docs/pve/SPEC.md` (v1.1) and `docs/pve/DECISIONS.md` (D-001…D-037).
- **This file** documents how the engine realises them. §15 lists every interpretation I had to make (open to review);
  §16 lists the questions for the 4B gate.
- **All numbers** are P0 test assumptions from `content/pve/profiles/p0.json` (`p0@0.2.0`); none is written into the code.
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

- **Loading:** each file is UMD, so it loads with `require()` in Node and as a classic script in the WebView (`globalThis.PVE`).
- **Isolation:** no game file loads it. `build-web.js` copies `src/pve/` only with `--dev-tools`, and `check-web.js`
  rejects it in a `DEV_TOOLS=false` package. Full release-package verification is still outstanding (D-037).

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
  3. phase 2: normal turns, in **D-035 batches**:
     - all combatants ready at T form a batch;
     - a contested batch interleaves the sides (P1, Q1, P2, Q2, …) from the side priority, with stable order within a
       side and the longer side's remainder appended;
     - the first side is the seed's `tiebreak` draw; it alternates per contested timestamp, at most once each;
     - a member no longer ready when its slot comes is skipped (`turn_order_skip`);
     - combatants made ready at T during the batch form a follow-up batch at T with the same priority (tested);
     - extra turns, called attacks and reactions never use or change the priority.
- **Forecast:** `timeline(n)` applies the same rules to copies, including the running batch and the actor whose turn
  is in progress. It changes no state and draws no random number.
- **Evidence:** `docs/pve/reports/TIE_ORDER_BIAS_2026-12-08.md` — mirror matches 68.7–97.7 % team A before, 48–53.3 %
  after; unchanged by 4B.

## 5. Roots, turns, extra turns (D-003, D-004)

- **One root each for:** every global recovery boundary; every effect tick (each instance separately, even at the same
  timestamp); every expiry; every lab timer; turn-start; the chosen bonus action; the chosen main action; turn-end.
- Each root snapshots two budgets when it opens (§11). Events record their root.
- **Turn:**
  1. integrate the gauge and subtract the threshold;
  2. turn-start root; if a Stun is pending it is consumed and the turn is skipped (turn-start and turn-end still occur);
  3. bonus decision (only when a bonus action is legal);
  4. main decision;
  5. turn-end root, then reschedule.
- **Extra turns:** a reaction can grant one. The root then **pauses** with an `extra:true` main-only decision; budgets,
  queue, RNG and tie state are untouched (tested). The decision resolves inside the same root, and the root resumes
  draining afterwards.

## 6. Actions, Energy, cooldowns, targets

- **Costs:** main/low 2, med 3, high 5, bonus 1, basic 0.
- **Cooldowns:** high 200, bonus 100. An action is ready again when `now ≥ use time + cooldown`.
- **Energy:** start 4, max 10, +1 at every recovery boundary.
- **Basic attack:** +2 Energy when **manually chosen**, including in an extra turn, after the attempt resolves (D-036).
  A called basic grants nothing; the overflow above max is counted.
- **Target modes:**
  - `enemy`, `enemy_all` (exactly all living enemies);
  - `self`, `ally` (a teammate, not self), `team` (incl. self);
  - `none`.

  Targets are validated before payment and rechecked per effect, with no free retarget.
- **Silence:** only the basic action is legal (bonus actives too).
- **Taunt:** single-target offensive choices must target a living taunter; AoE is unaffected. Choosing such an action
  consumes a charge.

## 7. Damage, healing, modifiers, rounding, allocation (for owner review at the 4B gate; D-008, D-009, D-034)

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
  - Bleed deals one packet per owner share per tick. After the tick the pool halves (floor), and the shares are
    re-split by largest remainder (ties: the earlier share first).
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
  | Bleed 35 raw | 23 → 11 → 5 → 3 → 1 → 1 |
  | Shock pulse 8 raw | 5 |
  | reflection of 53 | 9 |
  | detonation 60 % of 50 raw | 20 |

## 8. Effects (`effects.js`)

One instance record per effect: owner, source, applied-at, expiry, tick schedule, potency / stacks / pool / pulses,
magnitude, type, charges.

| Rule | Kinds | Behaviour |
|---|---|---|
| strongest | Burn, Regeneration | one instance; a stronger potency replaces potency **and owner**; duration = max(remaining, new); the next tick is unchanged (D-010) |
| pulses | Shock | one instance; the stronger packet (pulses × potency) wins; duration max |
| stacks | Poison | per-stack owner and potency; new stacks refresh the shared duration to full (400); cap 20 (newest excess dropped) |
| pool | Bleed | whole-unit pool (raw rounded half up, min 1, cap 3 × max HP) with owner shares; no duration; removed at 0 (`depleted`) |
| owner | Strength, Fortification, Precision, Focus, Evasion, Guard, Haste, Reflect, Resistance (per type), Vulnerability, Exposure, Chill, Hunt, Target | one instance per owner; same owner refreshes; the strongest live instance applies |
| single | Decay, Corrosion, Freeze, Silence, Barrier, gauge lock, Stun · replace: Taunt, interception, Empowerment, Predictive Routing | one instance; refresh never shortens (Barrier: charges add up to 2) · newest replaces |

- **Durations:** ticks × 100 (Burn / Regen / Shock 300, Poison 400); default 200; short 100; marks 300; Barrier,
  Guard, interception and Empowerment 200; Freeze and Silence 100; Taunt 200; Stun until consumed.
- **Ticks:** the first tick comes one interval after application; the final tick resolves before the expiry at the
  same timestamp. A refresh or extension that prolongs an effect after its last scheduled tick re-arms ticking
  (tested: a Burn re-applied inside its final tick root keeps ticking).
- **Operations:**
  - cleanse: oldest harmful first, marks excluded, Poison as a whole pool;
  - dispel: oldest beneficial first;
  - consume (with remaining budget); extend;
  - copy / spread: the copier owns the copy; potency and remaining duration × ratio, min 1 unit / 1 stack; ordinary
    reapplication rules at the recipient; first tick one interval later;
  - transfer: removes the original and re-applies it with the same owner, potency and remaining duration × 75 %;
  - detonate: removes it; releases budget × ratio as one non-direct packet of its damage type, by the detonating actor;
  - convert: budget × 60 % spread over 3 ticks of Burn or Shock.
- **Remaining budget:** Burn = potency × remaining ticks; Poison = Σ stacks × ticks; Shock = pulses × potency × ticks;
  Bleed = Σ of its decay sequence.
- **Removal reasons:** expiry (`status_expire`), cleanse, dispel, consume, transfer, replacement, depleted, convert,
  defeat (`effects_cleared` with a snapshot).

## 9. Protection

- **Shield:**
  - per-grant owner, points, expiry (300) and efficiency;
  - total capped at 100 % max HP: the excess is reported as `overflow`, and a gain at the cap is only `shield_overflow`;
  - oldest grant first. Capacity of a grant = floor(points × 10000 / consumption_bp), with Corrosion consumption
    ×1.25 and an optional trait replacement. If the remaining damage ≥ capacity the grant is exhausted (all points,
    `shield_break`); otherwise it uses ceil(block × consumption / 10000) points;
  - ONE `shield_absorb` per recipient per packet, with a per-grant breakdown (D-013); expiry is not a break.
- **Barrier:** one charge prevents a whole eligible direct hit, after the hit is recorded and before the Shield. It
  emits `barrier_block` with no absorb event. Max 2 charges; duration 200.
- **Guard:** −25 % on direct damage only (strongest instance).
- **Interception:** only a single-target direct hit; the protector must be alive and be neither attacker nor target;
  once per hit; finite charge; free redirect (D-012).
- **Reflection** (`sys.reflect`): a paid reaction of the holder's side. It returns 25 % of the actual direct HP loss
  as a non-direct packet of the same damage type against the attacker's defense (§16 Q3). Reflected damage is never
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
| Statuses | `status_apply` / `status_stack` / `status_refresh` / `status_extend` / `status_tick` / `status_remove` (reason) / `status_expire` / `status_transfer`, `detonate` |
| Resources and timeline | `resource_gain` / `resource_spend` / `resource_transfer`, `energy_gain` / `energy_spend` / `energy_transfer`, `rate_change`, `gauge_shift`, `gauge_shift_blocked`, `gauge_paused` / `gauge_resumed` |
| Chain | `reaction`, `reaction_skip`, `reserve_release`, `called_attack`, `extra_turn_start` / `extra_turn_end` |
| Turns and roots | `turn_batch`, `turn_order_skip`, `turn_start`, `turn_skipped`, `turn_end`, `action_used` (extra), `action_resolved` (attack_id), `taunt_consumed`, `root_open` (budget), `root_close` (spent / left) |

Fields can never overwrite `seq`, `t`, `type` or `root`; the engine throws if they would.

## 13. Outcomes and guards

| Outcome | When |
|---|---|
| `win` | a side has no living combatant at a root end |
| `draw` | both sides wiped at the same root end (recoil fixture) |
| `stalemate` | no future turn, expiry, tick or timer can occur |
| `unresolved` | a technical guard stopped the run (configurable `technical.*`), with a diagnostic snapshot; never a win or loss |

## 14. Profiles, scenarios, tools

- **Profile:** `content/pve/profiles/p0.json` `0.2.0` (statuses, buffs, controls, protection, resources, chain, lab).
  Overrides are explicit, change the hash, and are recorded in replays.
- **Lab events** (scheduler fixtures): `status`, `shield`, `damage`, `ops` (any op list as a given actor), plus the 4A
  hooks.
- **Scenarios:** `chainBase` / `chainBonus` per side; `passives` and `traits` per combatant.
- **Tools:**
  - `tools/pve/sim.js`: single runs, event logs, batches, replays;
  - `tools/pve/bias-report.js`: side bias;
  - `tools/pve/diagnostics.js`: D1–D5 (`node --expose-gc`).

## 15. Interpretations made in 4B (flagged for review; none is an approved rule yet)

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

## 16. Questions for the owner (4B gate)

- **Q1** Review the exact formula, composition and rounding of §7. In particular: per-pulse rounding for Shock (3 × 5
  vs 16) and per-owner packets for Poison and Bleed.
- **Q2** How should conversion into Poison or Bleed be normalised to a finite budget (stack count / pool size)?
- **Q3** Reflection: should it keep the received damage type, and should the attacker's Defense apply?
- **Q4** Empowerment when the next attack misses completely: keep it (current) or consume it?
- **Q5** Taunt from several sources: newest replaces (current), or keep a queue / the strongest?
- **Q6** D-035 point 7 (follow-up batch at the same timestamp, same priority) is implemented and tested. Please confirm.
- **Q7** Should empty recovery / expiry roots be skipped when no listener exists (performance only; no rule change)?
- **Outstanding verifications (D-037):** a complete release build checked by `check-web.js`; determinism on the phone.
