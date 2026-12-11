# SnapMon Phase 4C: independent design and engine review, and implementation plan

11 December 2026 · read-only review · no repository writes · status: awaiting owner review

## 0. Orientation and provenance

| Item | Verified value |
|---|---|
| origin | `patrikarendas-droid/snapmon` (verified) |
| Session checkout | branch `claude/great-dirac-grhy44`, HEAD `5d9e1af` (= production/default head), clean worktree |
| Authority | `project-context` @ `f00c0bfa4b915914d059a477e511e7e5bfcf6b20`, version 2026-12-08.2; `orient.sh` exit 0, "ORIENTATION OK" |
| Target | `feature/android-combat-lab` @ `ff71a25d47f22a0846638f49351d5e07c6a17e80`; ls-remote = rev-parse |
| Code inspected | `git archive` of the target, extracted to a scratch directory outside the repo (no checkout, switch or new branch) |
| Engine / replay / profile | ENGINE_VERSION `0.13.0-4E1`, REPLAY_FORMAT `snapmon-pve-replay-3`, profile `p0@0.4.0` |

Mismatches (reported only, nothing changed):
1. The session checkout is not the target branch. The target was read through the fetched ref and an exported tree.
2. The local `CLAUDE.md` is website-era and has no version line, so the authority `CLAUDE.md` governs.
3. `docs/pve/README.md` names `p0@0.2.0` and `ENGINE.md` §14 names profile `0.3.0`. The actual profile is `p0@0.4.0`.
4. `ENGINE.md` §8's table still says "durations ticks × 100". Option C is described later in the same file.
5. The spec text that predates the decisions disagrees with later rulings, which win:
   - Set Routine "at each global tick" is superseded by D-006/R7.
   - Photosynthesis "once per global tick" is superseded by R6.
   - Deep Water "on global ticks" is superseded by R6 (once per full cycle).
   - Relay "when you cause" is superseded by the R8 broadening.

Memory: this session's memory is the owner's general notes, not this repository's. Nothing repo-specific was read from it or saved to it.

## 1. Executive summary

**What is ready.** The 4A/4B/4E-1 engine carries most of the core vocabulary 4C needs. That includes:
- the effect kinds: Burn, Poison, Bleed, Shock, Regen, all named buffs, marks, control, Taunt, interception, Barrier, predictive and gauge_lock;
- the ops: attack, damage, recoil, heal, heal_missing, shield, status, cleanse, dispel, extend, copy, transfer, detonate, convert, resource, spend, energy, energy_transfer, gauge, call_basic and extra_turn;
- the chain capacity with the Second Wind, Neural and Optimized flags;
- the variance and cadence rules.

Of the 166 authored definitions, 48 can be expressed with today's ops (R), 91 need an extension of an existing primitive (E), 13 need a genuinely new mechanic (N), and 14 have an open design question that changes behaviour (U). The new mechanics are routines, links/Relay, partial consume, threshold crossings, the Colonize defeat snapshot, the corrected transfer, Wild Card's multi-role choice, Acceleration's resource-keyed rate and the Deep Water full-cycle trigger.

**Largest gaps** (each proven in code or by an executed experiment):
1. **There is no choice schema.** Decisions are `{action, targets}` and are validated by an exact JSON match against `targetOptions` (`battle.js` 216–260). The lab host refuses any target mode except enemy, enemy_all, self, ally, team and none (`host.js` 427–441). About 30 actives need a mode, status, resource or multi-role choice.
2. **The definition format cannot express real coefficients yet.** `actions.resolve` throws "unknown magnitude" for an explicit `coef_pm` hit (`actions.js` 72–73, verified), even though the runtime op already accepts `coef_pm` (`ops.js` 210). The damage-first AI scores such a hit as 0, against 800 for the basic attack (`sim.js` 33–35, verified). Every real ability would look worthless to the existing AI.
3. **Effect-store defects confirmed by executed checks:**
   - `transfer` removes the source before it applies the effect to the recipient (`effects.js` 478–485). Moving 5 Poison stacks onto a capped pool gave "source left 0, recipient 20, `status_ignored:capped`": the status was lost, which contradicts R5.
   - `copy` does not scale a buff's magnitude. Copying Strength at 50% gave bp 2500 against a source of 2500; only the duration was scaled (`effects.js` 436–463). This contradicts R4.
   - A weaker same-owner reapplication still reports `refreshed:true` and emits `status_refresh` when nothing changed. Relay, Hydration and Rewrite need real change detection, or they would pay for and trigger on no-ops.
   - Shock pulses above 12 and Bleed overflow above 3H are clipped silently, with no event.
4. **Event-time evidence is missing.** The `hit` event has no damage type and no mark snapshot (verified fields: `seq, t, type, root, actor, target, attack, hit, crit, called, chance_bp, variance_bp`). Taunt is consumed in `executeAction` before the hits land (`battle.js` 268), so Attention Seeker cannot see it at hit time. The defeat snapshot keeps Poison cohorts but not the owner of each stack, which Colonize needs.
5. **Relay amplification is real and severe if implemented naively.** With the real `effects.copy`, copying a whole accumulated finite Shock instance back and forth multiplied the budget ×458 in 32 hops at 50%. At 32 hops that held 1.7 M stored components, took 3.9 s and used 424 MB. At 75% it ran out of memory: at 24 hops it was ×3,793 and at 32 hops the heap was exhausted. Copying only the triggering application's payload (delta semantics) converged at ×1.29 (50%) and ×1.97 (75%). Chain Capacity's 32-unit ceiling does not protect against this, because 32 paid hops are enough.

**Are the owner-approved directions (R1–R14) sound?** Yes, with these corrections:
- R4 must also fix generic buff scaling (confirmed).
- R5 must fix the transfer ordering (confirmed).
- R8 must adopt delta copy semantics and normalize finite contributions per owner per tick position.
- R12's Made for a Purpose "+30%" must say whether it is absorption (consumption ÷1.30 ≈ ×0.769) or consumption ×0.70 (Structural Integrity's wording). The two differ by 9 percentage points.
- Pack Tactics' authored text ("If no mark, still hit normally") implies that the called attack happens only against a marked target. R2 is silent on this.
- Attention Seeker needs a Taunt-at-choice snapshot.
- Discharge's "max 12" conflicts with the 10-Charge primary Electronics/Charged ceiling (13 pulses).

All of these are listed in §5.

**Recommended approach.** Four internal steps with several CI iterations, not one big-bang commit:
- **4C-A:** infrastructure in seven test-first sub-batches.
- **4C-B:** the six family packages, ordered by dependency: Mechanical → Organic → Botanical → Artifact → Elemental → Electronics.
- **4C-C:** the minimal contextual choice panel in the lab. It can start once the choice schema lands.
- **4C-D:** cross-family validation, stress, Android CI and the phone gate.

The existing 14-case lab digest `ef748e8067aab467` should stay byte-identical through 4C-A, except for deliberate, recorded fingerprint changes. Relative scope: 4C-A large; 4C-B medium per family, with Elemental and Electronics large; 4C-C medium; 4C-D medium.

**Caps.** Measured costs (§4): Poison computation is driven by how many applications happen, not by stack count. The incremental path is quadratic today: 10,000 single-stack applications took 4.1 s and 30,000 took 44.8 s, while one bulk application of 30,000 stacks took 53 ms. Bleed is logarithmic and cheap. Shock is linear in pulses. I recommend:
- Poison: a very high ceiling with an explicit overflow event, after the bookkeeping fix.
- Bleed: no gameplay cap, plus a technical safe-integer guard.
- Shock: an authored pulse count, plus a named technical limit with an event instead of silent clipping.
- Burn/Regen: no cap change, with storage normalization.

Final numbers stay with the owner after the 4C-A sweeps.

## 2. Per-definition crosswalk (A)

Mechanical completeness check (`xw.js` in the scratch report folder, executed):
`{"total":166,"unique_ids":166,"actives":86,"passives":40,"traits":40,"family_actives":18,"group_actives":68,"groups":34,"package_shape_violations":[],"readiness":{"E":91,"R":48,"U":14,"N":13}}`

**ID scheme:** `<family>.family.<slug>` and `<family>.<group>.<slug>` for actives and passives; primary traits add `.trait.`. Every ID is lowercase snake case, stable, and never reused.

**Access:**
- Main·Low = 2 Energy, Main·Med = 3, Main·High = 5. Quick = the former Bonus/Low, 1 Energy.
- Cooldowns follow the existing profile cost/cooldown labels.
- Shared actives and passives carry `scope: shared`; traits carry `scope: primary`.
- Registry metadata only: no 4D legality.

**Readiness codes:**
- R: expressible with today's ops.
- E: needs an extension of an existing primitive.
- N: needs a new mechanic.
- U: has an open design question that changes behaviour (§5).

**Primitive codes** refer to §3.

**Test IDs** `T-n a/b/c` mean (a) a positive case with a hand-computed expectation, (b) a negative or no-op case, and (c) a boundary case (cap, death, rounding or tie). Every listed component carries a gating class, as R9 requires: chosen, attempt, hit, crit, actual HP damage, actual heal, overheal, or actual gain.

**Text and seed mismatches found** (all included in the matrix):
1. Discharge "max 12" against the 10-Charge primary Electronics/Charged ceiling. Power Dump states no maximum.
2. Set Routine, Photosynthesis and Deep Water have superseded "global tick" prose (see §0).
3. Living Response has no lifesteal source inside the 4C registry (Predatory is 4D), so the trait is inert in 4C.
4. Made for a Purpose: "absorb slightly more" against R12's "grant efficiency".
5. Pack Tactics: whether the call depends on the mark.
6. Chain Signal: what happens if the target has no Shock.
7. Rally Cry: how its Taunt targets are selected.
8. Full Bloom: which buff it extends.
9. Restful Presence and Spring Back: the exact control/movement category lists are not specified.
10. Fast Colonization: what counts as a "spread" (list needed).
11. No authored positive 15% trait remains outside R12's list. Improvised Strike's +15% of the current shield is an active coefficient and stays unchanged.

Specializations (30) are deferred references only, out of 4C scope:
- Organic: Predatory, Metabolic, Symbiotic, Relentless, Instinctive.
- Botanical: Regenerative, Rotten, Symbiotic Growth, Proliferating, Flourishing.
- Elemental: Catalytic, Persistent, Convergent, Unbound, Alchemical.
- Mechanical: Juggernaut, Self-repairing, Industrial, Overclocked, Engineered.
- Electronics: Capacitive, Networked, Optimized (the engine flag exists for fixtures only), Unstable, Diagnostic.
- Artifact: Guardian, Resonant Relic, Ingenious, Collector, Fortunate.

4C must leave hooks they can attach to, without implementing them. The hooks are:
- routine packet repeat (Industrial);
- the resolved heal amount (Symbiotic);
- the consume path (Alchemical, Metabolic);
- partial spend (Capacitive).

### Organic

| # | Proposed ID | Name | Kind | Access | Target / choice | Operations · gating | P0 seed | Ready | Primitives | Notes / blockers | Test IDs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `organic.family.pounce` | Pounce | A | Main·Low (2E) | enemy (single offensive; Taunt applies) | attack Physical 1 hit; +25% raw if target marked (Hunt or Target, any owner) at hit time | 1.4A, +25% vs marked | E | B1 B3 B5 | conditional % component; mark snapshot at hit | T-1a/b/c |
| 2 | `organic.family.recover` | Recover | A | Main·Low (2E) | self OR ally (role choice: self vs other changes coef) | heal self 0.65A or other 0.45A; +1 Energy to caster only if actual heal > 0 (same action, not reaction) | 0.65A/0.45A, +1E | E | B1 B7 | coef depends on chosen recipient; Energy gated on actual restoration | T-2a/b/c |
| 3 | `organic.family.survival_surge` | Survival Surge | A | Main·High (5E) | self + enemy (two roles) | cleanse 1 harmful (self) → heal 35% missing HP (exact) → attack 1.5A + 50% of actual heal as flat raw (no second variance) | 35% missing; 1.5A+50% actual | E | B2 B3 B6 | flat derived component from earlier op result; cleanse pick order (newest-first default) | T-3a/b/c |
| 4 | `organic.family.opportunist` | Opportunist | P | shared passive | reaction: ally defeats marked enemy (not owner, D-024) | heal self 0.25A if injured (actual>0 else no-op, no cost) | 0.25A | E | B5 B12 | defeat event must carry killer + marks snapshot (exists: defeat snapshots marks) | T-4a/b/c |
| 5 | `organic.family.trait.living_response` | Living Response | T | primary-only | modifier | +25% actual lifesteal healing received from own lifesteal below 50% HP (D-022); weakness: incoming Bleed application +15%→+30% (R12) | +25%; Bleed +30% | E | B4 | no lifesteal op exists in 4C registry except via Predatory (4D) — trait inert until a lifesteal source exists; flag | T-5a/b/c |
| 6 | `organic.animal.hunt_down` | Hunt Down | A | Main·Low (2E) | enemy | attack Physical; on landed hit apply Hunt (owner) | 1.2A + Hunt | R | B1 | onHit exists | T-6a/b/c |
| 7 | `organic.animal.pack_tactics` | Pack Tactics | A | Main·High (5E) | enemy | attack 1.8A; then call one ally basic (2 capacity, caller pays, no Energy) — ally = living other ally with highest effective Attack, stable tie; not Stunned/Frozen; Silenced OK (R2) | 1.8A + called basic | U | B11 B5 | text "If no mark, still hit normally" implies call only vs marked target — Q3; Stun/Freeze not checked at drain (chain.js 104-115) | T-7a/b/c |
| 8 | `organic.animal.blood_trail` | Blood Trail | P | shared passive | reaction: own landed direct hit on marked enemy | Bleed +0.35A wound to that enemy | 0.35A | E | B5 | needs "marked" on hit event (hit event lacks it; damage event has it); Barrier-blocked hit counts as landed | T-8a/b/c |
| 9 | `organic.animal.trait.apex_instinct` | Apex Instinct | T | primary-only | modifier | +20% penetration (additive pp? see notes) on own direct attacks vs Hunt-marked | +20% pen | E | B3 B4 | conditional penetration; state as +20 pp additive to pen_bp, capped by profile | T-9a/b/c |
| 10 | `organic.food.snack_break` | Snack Break | A | Main·Low (2E) | team (incl. self) | heal 0.65A; cleanse 1 Decay if present | 0.65A | E | B6 | category-specific cleanse (Decay only) | T-10a/b/c |
| 11 | `organic.food.feast` | Feast | A | Main·High (5E) | team (incl. self) | consume up to 3 harmful units on target (Poison per stack newest-first; non-stacking effect = 1); heal 0.45A + 0.15A per unit | 0.45A+0.15A/unit ≤3 | N | B6 B2 | partial consume missing (effects.js 410 removes whole); cross-effect order — Q10 | T-11a/b/c |
| 12 | `organic.food.digest` | Digest | P | shared passive | reaction: own ACTIVE removes harmful effect | +1 Energy per consumed effect instance (chain-costed; Feast 3 Poison stacks = 1 instance) | +1E/effect | E | B5 B12 | removal events need actor+active attribution; one reaction per instance | T-12a/b/c |
| 13 | `organic.food.trait.full_belly` | Full Belly | T | primary-only | triggered (paid reaction) | first overheal RECEIVED per root → Fortification 200 to self; once per owner per root (R14) | Fort 200 | E | B12 | per-root counter | T-13a/b/c |
| 14 | `organic.drink.refresh` | Refresh | A | Main·Low (2E) | ally/team | +2 Energy to target (actual gain), heal 0.25A | +2E, 0.25A | E | B7 | energy_gain attribution to caster | T-14a/b/c |
| 15 | `organic.drink.power_sip` | Power Sip | A | Quick (Bonus·Low, 1E) | self | +1 Energy, Haste 100 | +1E, Haste 100 | R | B1 | Quick slot exists | T-15a/b/c |
| 16 | `organic.drink.hydration` | Hydration | P | shared passive | reaction: teammate gains actual Energy from owner ability | extend that teammate's Haste +100 if present (no Haste = no-op, no cost) | +100 | E | B7 B6 | energy_transfer emits no energy_gain (ops.js 237); extend must report real change | T-16a/b/c |
| 17 | `organic.drink.trait.high_octane` | High Octane | T | primary-only | modifier | own Energy-generating actives give +1 Energy to recipients other than self | +1E others | E | B4 B7 | applies to Refresh, Power Share, Predictive Routing, Repurpose, Power Dump ally | T-17a/b/c |
| 18 | `organic.adaptive.adapt` | Adapt | A | Main·Low (2E) | self; mode choice (resist last type / Guard) | resist 20% to last damage type received for 200, or Guard; one Adapt type held (replace) | 20%/200 or Guard | E | B2 B5 B6 | type history; adapt-tagged resist replacement (resist is typed per owner, can hold many) | T-18a/b/c |
| 19 | `organic.adaptive.reconfigure` | Reconfigure | A | Main·Med (3E) | self; mode choice (Strength/Fortification) | cleanse 1 harmful from self; Strength or Fortification 200 | 200 | E | B2 | — | T-19a/b/c |
| 20 | `organic.adaptive.rapid_adjustment` | Rapid Adjustment | P | shared passive | reaction: landed direct hit on owner whose primary type ≠ previous landed hit's | Guard 100; first hit sets baseline (R14) | Guard 100 | E | B5 | hit event lacks damage_type (verified); avoided hits excluded | T-20a/b/c |
| 21 | `organic.adaptive.trait.plasticity` | Plasticity | T | primary-only | modifier | Adapt resistance +100 duration; hold 2 distinct Adapt types, 3rd replaces oldest | +100, 2 types | E | B6 | — | T-21a/b/c |

### Botanical

| # | Proposed ID | Name | Kind | Access | Target / choice | Operations · gating | P0 seed | Ready | Primitives | Notes / blockers | Test IDs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 22 | `botanical.family.sprout` | Sprout | A | Main·Low (2E) | team (incl. self) | heal 0.45A + Regen (standard) | 0.45A + Regen | R | B1 |  | T-22a/b/c |
| 23 | `botanical.family.thorn_lash` | Thorn Lash | A | Main·Low (2E) | enemy | attack Physical; on hit +1 Poison | 1.2A + 1 Poison | R | B1 |  | T-23a/b/c |
| 24 | `botanical.family.harvest` | Harvest | A | Main·High (5E) | team (all) | spend up to 3 Growth (auto); heal all 0.35A + 0.12A/Growth spent | 0.35A+0.12A/G | E | B7 | spend returns gross amount for scaling | T-24a/b/c |
| 25 | `botanical.family.photosynthesis` | Photosynthesis | P | shared passive | reaction: owner's Regen restores actual HP to ≥1 teammate | +1 Growth, max one success per owner per full-cycle window (R6) | +1 Growth | E | B12 | spec prose "once per global tick" superseded by R6 — Q6 boundary | T-25a/b/c |
| 26 | `botanical.family.trait.deep_roots_of_life` | Deep Roots of Life | T | primary-only | modifier | +25% actual Regen received from own Regen; weakness Fire taken +15%→+30% (R12) | +25%; Fire +30% | E | B4 | recipient-side modifier keyed on effect owner | T-26a/b/c |
| 27 | `botanical.blooming.blossom` | Blossom | A | Main·Low (2E) | ally/team | heal 0.5A + Strength (standard) | 0.5A + Strength | R | B1 |  | T-27a/b/c |
| 28 | `botanical.blooming.full_bloom` | Full Bloom | A | Main·High (5E) | team (all) | heal all 0.35A; spend up to 3 Growth: extend ONE beneficial timed effect per teammate by 100/unit | 0.35A; +100/G | U | B7 B6 | which buff per teammate — deterministic rule needed (longest-remaining? newest?) — Q12 | T-28a/b/c |
| 29 | `botanical.blooming.pollinate` | Pollinate | P | shared passive | reaction: owner's timed beneficial effect expires naturally on teammate | heal that teammate 0.2A | 0.2A | E | B5 | expiry event with owner+reason exists; confirm natural-expiry only | T-29a/b/c |
| 30 | `botanical.blooming.trait.perennial` | Perennial | T | primary-only | modifier | own Regen applications +100 duration | +100 | E | B4 |  | T-30a/b/c |
| 31 | `botanical.invasive.creeping_vine` | Creeping Vine | A | Main·Low (2E) | enemy | attack Toxic 0.65A (minor); on hit +2 Poison | 0.65A + 2 Poison | R | B1 | Poison is hit-delivered (R9) | T-31a/b/c |
| 32 | `botanical.invasive.overgrowth` | Overgrowth | A | Main·High (5E) | enemy; status choice | copy one SELECTED harmful timed effect on target to up to 2 other enemies (lowest HP%) at 75% potency, remaining duration; original intact | 75% | E | B2 B6 B8 | status pick; copy eligibility matrix (R4) | T-32a/b/c |
| 33 | `botanical.invasive.colonize` | Colonize | P | shared passive | reaction: enemy carrying owner's Poison defeated | copy remaining stacks OWNED by owner (defeat-time snapshot) to 1 living enemy (lowest HP%) | 100% remaining | N | B5 B8 | snap() lacks per-stack owners; defeat clears effects before flush | T-33a/b/c |
| 34 | `botanical.invasive.trait.fast_colonization` | Fast Colonization | T | primary-only | modifier | own spreads +25 pp potency (max 100%), +100 duration | +25pp, +100 | E | B4 | "spreads" = Overgrowth + Colonize (+Wildfire copies if acquired); define list | T-34a/b/c |
| 35 | `botanical.flexible.bend` | Bend | A | Main·Low (2E) | team (incl. self) | Evasion 200 + shield 0.35A | Eva 200, 0.35A | R | B1 |  | T-35a/b/c |
| 36 | `botanical.flexible.spring_back` | Spring Back | A | Main·Med (3E) | team | cleanse 1 control/movement effect (Stun/Freeze/Chill/…) ; advance 25 | adv 25 | E | B6 | category list for "movement/control" must be explicit (Chill? Taunt?) | T-36a/b/c |
| 37 | `botanical.flexible.resilient_fibers` | Resilient Fibers | P | shared passive | reaction: owner avoids direct hit | heal self 0.25A (actual>0) | 0.25A | R | B12 | avoided event exists | T-37a/b/c |
| 38 | `botanical.flexible.trait.elastic_recovery` | Elastic Recovery | T | primary-only | modifier | incoming gauge delays ×0.75 | ×0.75 | R | B4 | delay_taken_bp hook exists | T-38a/b/c |
| 39 | `botanical.rooted.anchor` | Anchor | A | Main·Low (2E) | self | Guard + shield 0.65A | 0.65A | R | B1 |  | T-39a/b/c |
| 40 | `botanical.rooted.root_network` | Root Network | A | Main·High (5E) | team (all) | shield all 0.5A + gauge_lock 200 | 0.5A, lock 200 | R | B1 | gauge_lock kind exists | T-40a/b/c |
| 41 | `botanical.rooted.deep_water` | Deep Water | P | shared passive | scheduled: each full cycle while shielded and injured | heal self 0.25A, one reaction per cycle | 0.25A | N | B12 | periodic passive trigger on global full cycle (not on effect tick) | T-41a/b/c |
| 42 | `botanical.rooted.trait.anchored` | Anchored | T | primary-only | modifier | self shields +25% and Guard ×1.25 relative (D-014) while not Hasted | ×1.25 | E | B4 | shieldGain effBp path not passed by shield op (ops.js 46) | T-42a/b/c |
| 43 | `botanical.nourishing.nectar` | Nectar | A | Main·Low (2E) | team | heal 1.0A (healing power = A + healing-done mods, D-023) | 1.0A | R | B1 |  | T-43a/b/c |
| 44 | `botanical.nourishing.life_feast` | Life Feast | A | Main·High (5E) | team (all) | heal all 0.65A (+25% if target <50% HP at resolution) + 0.1A/Growth spent up to 3 | 0.65A… | E | B3 B7 | conditional heal component | T-44a/b/c |
| 45 | `botanical.nourishing.overflowing_sap` | Overflowing Sap | P | shared passive | reaction: owner generates overheal | +1 Growth per 25 excess (max 3/event), once per recipient | 1/25, ≤3 | E | B12 | overheal event carries actor (exists) | T-45a/b/c |
| 46 | `botanical.nourishing.trait.rich_soil` | Rich Soil | T | primary-only | modifier | own healing actives +25% to targets below 50% HP | +25% | E | B4 | "low-health" = <50% HP (align with Life Feast) | T-46a/b/c |

### Elemental

| # | Proposed ID | Name | Kind | Access | Target / choice | Operations · gating | P0 seed | Ready | Primitives | Notes / blockers | Test IDs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 47 | `elemental.family.force_bolt` | Force Bolt | A | Main·Low (2E) | enemy | attack of authored type = acquired Elemental group default; no group → Physical (D-020/§5.3); no status | 1.4A | E | B1 | type resolved from build metadata (4D); 4C uses explicit param | T-47a/b/c |
| 48 | `elemental.family.infuse` | Infuse | A | Main·Low (2E) | team; type choice (8 types) | Empowerment: next direct attack adds +0.3A component of chosen type | +0.3A | E | B2 B15 | empowerment is single kind w/o type/owner data use | T-48a/b/c |
| 49 | `elemental.family.catalyst_burst` | Catalyst Burst | A | Main·High (5E) | enemy; status choice | consume SELECTED damaging status: 0.8A Arcane + 60% remaining raw expected budget (no 2nd variance); none → base Arcane | 0.8A + 60% | E | B2 B6 | detonate exists for fixed kind; status pick | T-49a/b/c |
| 50 | `elemental.family.elemental_echo` | Elemental Echo | P | shared passive | reaction: chosen main action applies damaging status | Vulnerability 100 on that target; once per target per action (Q11) | Vuln 100 | E | B5 B12 |  | T-50a/b/c |
| 51 | `elemental.family.trait.force_of_nature` | Force of Nature | T | primary-only | modifier | +20% initial potency of damaging status applied through chosen active (any origin); weakness Hot: Frost +30%, Cold: Fire +30% (R12, group-specific) | +20% | E | B4 | weakness depends on primary group | T-51a/b/c |
| 52 | `elemental.light.gust` | Gust | A | Main·Low (2E) | enemy | attack Physical; advance self 15 (independent of hit? → R9: classify; recommend attempt-based self effect) | 1.1A, adv 15 | E | B5 | gating per component | T-52a/b/c |
| 53 | `elemental.light.updraft` | Updraft | A | Main·Med (3E) | team | advance 25 + Evasion 100 | adv 25 | R | B1 |  | T-53a/b/c |
| 54 | `elemental.light.slipstream` | Slipstream | P | shared passive | reaction: teammate advanced by owner's ability | advance self 10 | adv 10 | E | B5 | gauge shift event with source needed; self-advance excluded ("teammate") | T-54a/b/c |
| 55 | `elemental.light.trait.weightless` | Weightless | T | primary-only | modifier | own direct-active advances +25% | +25% | E | B4 |  | T-55a/b/c |
| 56 | `elemental.hot.ember` | Ember | A | Main·Low (2E) | enemy | attack Fire; on hit Burn | 1.0A + Burn | R | B1 |  | T-56a/b/c |
| 57 | `elemental.hot.wildfire` | Wildfire | A | Main·High (5E) | enemy | extend target Burn +200 and copy to up to 2 others (lowest HP%) at 75% remaining potency; no Burn → apply standard Burn | ext 200, 75% | E | B6 B8 |  | T-57a/b/c |
| 58 | `elemental.hot.heat_transfer` | Heat Transfer | P | shared passive | reaction: owner's Burn deals actual HP damage | 0.2A Fire to one other living enemy (lowest HP%) | 0.2A | E | B8 | per Burn damage event (R6) | T-58a/b/c |
| 59 | `elemental.hot.trait.banked_heat` | Banked Heat | T | primary-only | modifier | Burn via own main actions +100 duration | +100 | E | B4 |  | T-59a/b/c |
| 60 | `elemental.cold.frostbite` | Frostbite | A | Main·Low (2E) | enemy | attack Frost; on hit Chill | 1.1A + Chill | R | B1 |  | T-60a/b/c |
| 61 | `elemental.cold.deep_freeze` | Deep Freeze | A | Main·High (5E) | enemy; branch by state | if Chilled: consume Chill, Freeze 100 (no damage, no accuracy, D-020); else attack 1.4A Frost + Chill on hit | 1.4A / Freeze 100 | E | B5 | state-branch evaluated at execution | T-61a/b/c |
| 62 | `elemental.cold.brittle_ice` | Brittle Ice | P | shared passive | reaction: owner direct hit actual HP damage vs Frozen target | dispel Freeze, +0.45A Frost | 0.45A | E | B5 | needs "frozen at hit" evidence | T-62a/b/c |
| 63 | `elemental.cold.trait.permafrost` | Permafrost | T | primary-only | modifier | own Chill −35% rate (vs standard) | −35% | E | B4 |  | T-63a/b/c |
| 64 | `elemental.volatile.spark_burst` | Spark Burst | A | Main·Low (2E) | enemy | attack Fire 1.7A; recoil 0.25A (attempt-based) | 1.7A, recoil 0.25A | R | B1 | recoil op exists | T-64a/b/c |
| 65 | `elemental.volatile.detonation` | Detonation | A | Main·High (5E) | enemy; fuel choice (status/Charge) when both | base 1.8A + 50% remaining status raw OR 0.4A/Charge (≤3); splash 40% to 2 (lowest HP%); recoil 15% of raw main | see seed | U | B2 B3 B6 B7 B8 B11 | splash/recoil base defined on raw main incl. bonus? — Q13 | T-65a/b/c |
| 66 | `elemental.volatile.flashpoint` | Flashpoint | P | shared passive | reaction: owner causes recoil | 0.3A Fire to enemy targeted by originating action (if alive) | 0.3A | E | B5 | recoil event must carry origin action target | T-66a/b/c |
| 67 | `elemental.volatile.trait.controlled_blast` | Controlled Blast | T | primary-only | modifier | own recoil −25% while shielded | −25% | E | B4 |  | T-67a/b/c |
| 68 | `elemental.flowing.surge` | Surge | A | Main·Low (2E) | enemy; status choice from self | attack Physical; transfer selected harmful timed effect self→target if eligible, else Corrosion on target | 1.2A | N | B2 B6 | transfer loses source on rejection (verified) — must fix first | T-68a/b/c |
| 69 | `elemental.flowing.undertow` | Undertow | A | Main·High (5E) | enemy + up to 2 allies (sources) + status per source | move 1 harmful timed effect from each selected teammate to enemy; attack 1.5A | 1.5A | N | B2 B6 | multi-role choice | T-69a/b/c |
| 70 | `elemental.flowing.current` | Current | P | shared passive | reaction: owner successfully transfers status | heal original carrier 0.25A if allied | 0.25A | E | B5 | transfer event needs initiator ≠ owner field | T-70a/b/c |
| 71 | `elemental.flowing.trait.fluid_motion` | Fluid Motion | T | primary-only | modifier | own transfers 100% potency/duration instead of 75% | 100% | E | B4 |  | T-71a/b/c |
| 72 | `elemental.radiant.illuminate` | Illuminate | A | Main·Low (2E) | enemy | attack Radiant; on hit Exposure | 1.2A | R | B1 |  | T-72a/b/c |
| 73 | `elemental.radiant.prism_guard` | Prism Guard | A | Main·High (5E) | ally/team | shield 0.9A + reflect 25% direct HP loss for 200 | 0.9A, 25%/200 | R | B1 | SYSTEM.reflect exists | T-73a/b/c |
| 74 | `elemental.radiant.gleam` | Gleam | P | shared passive | reaction: owner gains positive shield value | 0.35A Radiant to lowest-HP marked enemy else lowest-HP enemy | 0.35A | E | B5 | shield_gain event to owner; lowest_marked_enemy exists | T-74a/b/c |
| 75 | `elemental.radiant.trait.brilliance` | Brilliance | T | primary-only | modifier | +20% pen on own Radiant direct attacks vs Exposed | +20% | E | B3 B4 |  | T-75a/b/c |
| 76 | `elemental.resonant.pulse` | Pulse | A | Main·Low (2E) | enemy | attack Sonic; +1 Resonance (attempt? recommend on cast) | 1.2A +1 Res | E | B5 B7 |  | T-76a/b/c |
| 77 | `elemental.resonant.reverberate` | Reverberate | A | Main·High (5E) | enemy | spend ≤3 Resonance; 1+spent non-direct Sonic damage pulses 0.5A each (no accuracy/crit) | 0.5A × (1+n) | E | B7 | damage op per pulse; final-pulse marker for Perfect Frequency | T-77a/b/c |
| 78 | `elemental.resonant.harmonics` | Harmonics | P | shared passive | reaction: owner Sonic damage hits HP (per damage event) | +1 Resonance (positive actual gain only) | +1 | R | B12 | cap → no-op no cost | T-78a/b/c |
| 79 | `elemental.resonant.trait.perfect_frequency` | Perfect Frequency | T | primary-only | modifier | last pulse of own Resonance-spending actives +50% | +50% | E | B4 | "final pulse" defined as last scheduled pulse even if target dies earlier? — stop on death | T-79a/b/c |
| 80 | `elemental.arcane.hex` | Hex | A | Main·Low (2E) | enemy | attack Arcane; on hit Vulnerability | 1.2A | R | B1 |  | T-80a/b/c |
| 81 | `elemental.arcane.transmutation` | Transmutation | A | Main·High (5E) | mode: enemy / ally; status choice | enemy: consume 1 positive timed effect, +1 Essence, 1.5A Arcane; ally: consume 1 harmful, shield 0.9A (+0.3A if consumed); Thaumaturgy spend option | see seed | E | B2 B6 B7 |  | T-81a/b/c |
| 82 | `elemental.arcane.arcane_residue` | Arcane Residue | P | shared passive | reaction: owner active consumes status | +1 Essence | +1 | E | B5 |  | T-82a/b/c |
| 83 | `elemental.arcane.trait.thaumaturgy` | Thaumaturgy | T | primary-only | modifier (Transmutation only) | optional up to 3 Essence: +0.2A/unit to selected result; inherited Transmutation cannot | +0.2A/unit | E | B2 B7 | quantity choice (authored) | T-83a/b/c |

### Mechanical

| # | Proposed ID | Name | Kind | Access | Target / choice | Operations · gating | P0 seed | Ready | Primitives | Notes / blockers | Test IDs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 84 | `mechanical.family.impact` | Impact | A | Main·Low (2E) | enemy | attack Physical 0.9A + 0.5D | 0.9A+0.5D | E | B3 | D-scaled component | T-84a/b/c |
| 85 | `mechanical.family.brace` | Brace | A | Main·Low (2E) | self | Guard + shield 0.6A | 0.6A | R | B1 |  | T-85a/b/c |
| 86 | `mechanical.family.power_stroke` | Power Stroke | A | Main·High (5E) | enemy | spend ≤3 Momentum; attack 1.8A +0.3A/unit, +10 pp pen/unit | see seed | E | B3 B7 |  | T-86a/b/c |
| 87 | `mechanical.family.mechanical_cycle` | Mechanical Cycle | P | shared passive | reaction: owner chosen main attack resolved (incl. basic; not called) | +1 Momentum, once per action | +1 | E | B5 B12 | attack_resolved event (attempted vs resolved, D-017/032) | T-87a/b/c |
| 88 | `mechanical.family.trait.built_to_last` | Built to Last | T | primary-only | modifier | incoming direct damage ×200/(200+0.2D) after normal mitigation; weakness: Corroded & unshielded outgoing ×0.85→×0.70 (R12) | formula; 0.70 | E | B4 | corrosion_out_bp hook exists (ops.js 175) | T-88a/b/c |
| 89 | `mechanical.heavy.crush` | Crush | A | Main·Low (2E) | enemy | attack Physical, 20% pen | 1.5A | R | B1 | pen_bp per hit exists | T-89a/b/c |
| 90 | `mechanical.heavy.seismic_strike` | Seismic Strike | A | Main·High (5E) | enemy; branch by pre-impact shield state | attack 1.3A+1.0D; shielded (before impact): shield consumption ×1.25; else delay 25 | see seed | E | B3 B5 | per-hit shield consumption multiplier | T-90a/b/c |
| 91 | `mechanical.heavy.impact_reserve` | Impact Reserve | P | shared passive | reaction: owner direct hit breaks a shield | +1 Momentum once per hit (multiple grants broken = 1) | +1 | E | B12 | shield_break is per grant | T-91a/b/c |
| 92 | `mechanical.heavy.trait.mass_advantage` | Mass Advantage | T | primary-only | modifier | +20% raw on own single-hit direct abilities | +20% | E | B3 B4 | "single-hit" = action with exactly one direct hit packet | T-92a/b/c |
| 93 | `mechanical.durable.fortify` | Fortify | A | Main·Low (2E) | self | Fortification + Guard (standard) | standard | R | B1 |  | T-93a/b/c |
| 94 | `mechanical.durable.emergency_repair` | Emergency Repair | A | Main·Med (3E) | self | heal 40% missing HP; cleanse Corrosion | 40% | R | B1 | heal_missing exists | T-94a/b/c |
| 95 | `mechanical.durable.stress_response` | Stress Response | P | shared passive | reaction: incoming direct HP damage crosses 75/50/25% downward | shield 0.5A per crossing (one hit may cross several; re-cross after heal allowed) | 0.5A | N | B5 | threshold-crossing event missing | T-95a/b/c |
| 96 | `mechanical.durable.trait.reliable_core` | Reliable Core | T | primary-only | modifier | own Guard −35% direct damage (vs standard) | −35% | R | B4 | guard_mult_bp exists | T-96a/b/c |
| 97 | `mechanical.automatic.set_routine` | Set Routine | A | Main·Low (2E) | enemy | install routine: 3 activations at full-cycle intervals, first 1 cycle after install; 0.35A non-direct Physical; retarget lowest HP% on defeat | 0.35A ×3 | N | B9 | spec prose "each global tick" superseded by D-006/R7 | T-97a/b/c |
| 98 | `mechanical.automatic.multi_tool` | Multi-tool | A | Main·High (5E) | mode: repair (self) / offense (enemy) | routine 0.55A heal self or damage ×3; replaces caster's routine | 0.55A ×3 | N | B2 B9 |  | T-98a/b/c |
| 99 | `mechanical.automatic.cycle_completion` | Cycle Completion | P | shared passive | reaction: own routine completes naturally | +2 Energy | +2E | N | B9 |  | T-99a/b/c |
| 100 | `mechanical.automatic.trait.redundant_drive` | Redundant Drive | T | primary-only | modifier | own routines +1 activation | +1 | N | B9 |  | T-100a/b/c |
| 101 | `mechanical.fast.quick_strike` | Quick Strike | A | Main·Low (2E) | enemy | attack Physical; +1 Momentum (attempt-based per R9 classification) | 1.2A +1 | E | B5 B7 |  | T-101a/b/c |
| 102 | `mechanical.fast.full_throttle` | Full Throttle | A | Main·High (5E) | self or ally | spend ≤3 Momentum; advance 20 + 10/unit | see seed | E | B7 |  | T-102a/b/c |
| 103 | `mechanical.fast.slip_gear` | Slip Gear | P | shared passive | reaction: owner chosen main action spends Momentum (>0) | Haste 100 self | Haste 100 | E | B5 | resource_spend event with action source | T-103a/b/c |
| 104 | `mechanical.fast.trait.acceleration` | Acceleration | T | primary-only | modifier | +15%→+30% gauge rate while Momentum > 0 (R12) | +30% | N | B4 | rate modifier keyed to resource state; timeline recompute on change | T-104a/b/c |
| 105 | `mechanical.precise.calibrated_shot` | Calibrated Shot | A | Main·Low (2E) | enemy | attack Physical; on hit Target mark | 1.2A | R | B1 |  | T-105a/b/c |
| 106 | `mechanical.precise.pinpoint` | Pinpoint | A | Main·High (5E) | enemy | attack 1.9A, 40% pen, +25% raw vs Target/Hunt marked | see seed | E | B3 |  | T-106a/b/c |
| 107 | `mechanical.precise.calibration` | Calibration | P | shared passive | reaction: owner direct crit on marked enemy | +1 Energy | +1E | E | B5 | critical_hit event needs mark snapshot | T-107a/b/c |
| 108 | `mechanical.precise.trait.perfect_alignment` | Perfect Alignment | T | primary-only | modifier | +15→+30 pp crit vs marked (R12), bounded by crit cap | +30 pp | E | B3 B4 |  | T-108a/b/c |

### Electronics

| # | Proposed ID | Name | Kind | Access | Target / choice | Operations · gating | P0 seed | Ready | Primitives | Notes / blockers | Test IDs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 109 | `electronics.family.current_tap` | Current Tap | A | Main·Low (2E) | enemy | attack Electric; +1 Charge | 1.2A | E | B7 |  | T-109a/b/c |
| 110 | `electronics.family.power_share` | Power Share | A | Main·Low (2E) | ally | transfer up to 3 Energy after cost (room-limited); +1 Charge self | ≤3E | E | B7 | energy_transfer emits no energy_gain (High Octane/Hydration attribution) | T-110a/b/c |
| 111 | `electronics.family.discharge` | Discharge | A | Main·High (5E) | enemy | spend ALL Charge; attack 1.5A +0.4A/unit; Shock 3+spent pulses (spec max 12) | see seed | U | B7 | primary Charged can reach 10 Charge → 13 pulses; silently clipped today (effects.js 157) — Q8 | T-111a/b/c |
| 112 | `electronics.family.conductive_return` | Conductive Return | P | shared passive | reaction: owner's own shield absorbs positive damage | +1 Charge per absorption event | +1 | R | B12 | shield_absorb event exists | T-112a/b/c |
| 113 | `electronics.family.trait.circuit_integrity` | Circuit Integrity | T | primary-only | modifier | +2 Charge cap; overflow from own chosen actives → +1 Energy per overflow unit (D-022); weakness Shock application +15→+30% (R12) | +2; +30% | E | B4 B7 | apply weakness once at application, not again on copies | T-113a/b/c |
| 114 | `electronics.charged.recharge` | Recharge | A | Main·Low (2E) | self | +2 Charge; shield 0.35A | +2, 0.35A | R | B1 |  | T-114a/b/c |
| 115 | `electronics.charged.power_dump` | Power Dump | A | Main·High (5E) | mode: enemy / teammate | spend all Charge; enemy: 1.4A +0.4A/unit, Shock 3+units; ally: shield 0.5A +0.25A/unit, Energy +floor(units/2) | see seed | U | B2 B7 | no authored pulse max → up to 13 (Q8) | T-115a/b/c |
| 116 | `electronics.charged.reserve_cell` | Reserve Cell | P | shared passive | reaction: another teammate's shield absorbs damage | +1 Charge | +1 | R | B12 |  | T-116a/b/c |
| 117 | `electronics.charged.trait.high_capacity` | High Capacity | T | primary-only | modifier | +2 Charge cap; retain floor(spent/3) as part of the action | +2; floor/3 | E | B7 |  | T-117a/b/c |
| 118 | `electronics.conductive.link_circuit` | Link Circuit | A | Main·Low (2E) | two distinct living same-side monsters (contextual panel) | link for 300 (3 cycles); one link per caster, recast replaces | 300 | N | B2 B10 |  | T-118a/b/c |
| 119 | `electronics.conductive.chain_signal` | Chain Signal | A | Main·High (5E) | enemy | attack 1.4A main; 0.7A to up to 2 others (partner first, then lowest HP%); if linked copy one Shock packet to partner at 75% | see seed | U | B8 B10 | "copy one Shock pulse packet" with no Shock on target — Q2 | T-119a/b/c |
| 120 | `electronics.conductive.relay` | Relay | P | shared passive | reaction: eligible effect from any member of link owner's team applied to a linked member (R8 broadened) | copy applied payload at 50% potency/remaining duration to partner; owner pays | 50% | U | B10 B6 | delta semantics — Q1 (measured) | T-120a/b/c |
| 121 | `electronics.conductive.trait.low_resistance` | Low Resistance | T | primary-only | modifier | linked-effect copies +25 pp (Relay 75%) | +25 pp | U | B10 | applies to Chain Signal copy? — Q2 | T-121a/b/c |
| 122 | `electronics.intelligent.analyze` | Analyze | A | Main·Low (2E) | enemy | Target mark (independent, no accuracy) + Precision self | — | R | B1 |  | T-122a/b/c |
| 123 | `electronics.intelligent.predictive_routing` | Predictive Routing | A | Quick (1E) | ally | predictive: next reaction base>1 −1 within 100; +1 Energy | −1, +1E | R | B1 | predictive kind + discount order exist | T-123a/b/c |
| 124 | `electronics.intelligent.second_wind_protocol` | Second Wind Protocol | P | shared passive | system: once per root at insufficient budget (D-018/031) | release +3 reserve, ceiling 32 | +3 | R | — | flag second_wind exists | T-124a/b/c |
| 125 | `electronics.intelligent.trait.neural_efficiency` | Neural Efficiency | T | primary-only | modifier | own reactions base>1 −1 (min 1) | −1 | R | — | flag neural exists | T-125a/b/c |
| 126 | `electronics.sensory.scan` | Scan | A | Main·Low (2E) | enemy | Target + Exposure (independent) | — | R | B1 |  | T-126a/b/c |
| 127 | `electronics.sensory.early_warning` | Early Warning | A | Main·Med (3E) | team | Barrier 1 charge + advance 25; UI shows projected next enemy turn | — | R | B1 | forecast already in lab | T-127a/b/c |
| 128 | `electronics.sensory.motion_sensor` | Motion Sensor | P | shared passive | reaction: enemy marked by owner begins normal turn | shield 0.35A self, once per turn | 0.35A | E | B5 | turn_start event with marks | T-128a/b/c |
| 129 | `electronics.sensory.trait.high_resolution` | High Resolution | T | primary-only | modifier | own marks +100 duration (UI detail is not exclusive info) | +100 | E | B4 |  | T-129a/b/c |

### Artifact

| # | Proposed ID | Name | Kind | Access | Target / choice | Operations · gating | P0 seed | Ready | Primitives | Notes / blockers | Test IDs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 130 | `artifact.family.improvised_strike` | Improvised Strike | A | Main·Low (2E) | enemy | attack 1.2A + 15% current shield (pre-hit, flat raw) | 1.2A+15%S | E | B3 |  | T-130a/b/c |
| 131 | `artifact.family.safeguard` | Safeguard | A | Main·Low (2E) | team (incl. self) | shield 0.8A | 0.8A | R | B1 |  | T-131a/b/c |
| 132 | `artifact.family.handy_solution` | Handy Solution | A | Main·Med (3E) | mode: teammate / enemy | cleanse 1 + Guard, or dispel 1 beneficial timed + 0.8A Physical | see seed | E | B2 |  | T-132a/b/c |
| 133 | `artifact.family.practical_response` | Practical Response | P | shared passive | reaction: shield granted by owner breaks from damage | +1 Energy to former recipient | +1E | R | B12 | per-grant break with owner exists | T-133a/b/c |
| 134 | `artifact.family.trait.made_for_a_purpose` | Made for a Purpose | T | primary-only | modifier | shields granted to other teammates absorb +15→+30% (R12); weakness Corrosion consumption 1.35→1.50 replacing generic 1.25 | +30%; 1.50 | U | B4 | absorption +30% (= consumption ÷1.30) vs grant +30% — Q9 | T-134a/b/c |
| 135 | `artifact.loud.make_noise` | Make Noise | A | Main·Low (2E) | enemy | attack Sonic; on hit Taunt (1 eligible targeting opportunity) | 1.2A | R | B1 | Taunt exists | T-135a/b/c |
| 136 | `artifact.loud.rally_cry` | Rally Cry | A | Main·High (5E) | team all + up to 2 enemies (lowest HP%? or selected) | Strength all teammates; Taunt up to 2 enemies (independent, no accuracy) | — | U | B8 | enemy selection for Taunt: player picks vs R13 lowest HP% — Q14 | T-136a/b/c |
| 137 | `artifact.loud.attention_seeker` | Attention Seeker | P | shared passive | reaction: Taunted enemy directly hits owner | shield 0.35A | 0.35A | U | B5 B13 | Taunt consumed before hit (battle.js 268) — Q4 | T-137a/b/c |
| 138 | `artifact.loud.trait.center_stage` | Center Stage | T | primary-only | modifier | own Taunt 2 eligible actions (incl. Quick) | charges 2 | R | B4 | taunt charges exist | T-138a/b/c |
| 139 | `artifact.protective.cover` | Cover | A | Main·Low (2E) | ally (not self) | shield 0.7A + Guard | 0.7A | R | B1 | "ally" mode excludes self? | T-139a/b/c |
| 140 | `artifact.protective.bodyguard` | Bodyguard | A | Main·High (5E) | ally | interception of 1 hit within 200; self shield 0.7A | — | R | B1 | interception exists (D-012) | T-140a/b/c |
| 141 | `artifact.protective.safety_net` | Safety Net | P | shared passive | reaction: teammate (≠ owner?) generates overheal | shield 60% excess to healed recipient, once per recipient | 60% | U | B12 | self inclusion — Q5 | T-141a/b/c |
| 142 | `artifact.protective.trait.true_protector` | True Protector | T | primary-only | modifier | intercepted raw ×0.80 before own mitigation | ×0.80 | E | B4 B13 |  | T-142a/b/c |
| 143 | `artifact.resourceful.quick_fix` | Quick Fix | A | Main·Low (2E) | team | heal 0.45A + cleanse 1 | 0.45A | R | B1 |  | T-143a/b/c |
| 144 | `artifact.resourceful.repurpose` | Repurpose | A | Quick (1E) | ally + resource choice | consume ≤3 of chosen own optional resource → same Energy to ally; none → Guard 100 | ≤3 | E | B2 B7 |  | T-144a/b/c |
| 145 | `artifact.resourceful.salvage` | Salvage | P | shared passive | reaction: owner active removes harmful or beneficial effect | +1 Essence per effect | +1 | E | B5 |  | T-145a/b/c |
| 146 | `artifact.resourceful.trait.make_do` | Make Do | T | primary-only | modifier | +25% output per consumed optional-resource unit, round once | +25% | U | B7 | discrete outputs — Q7 | T-146a/b/c |
| 147 | `artifact.reinforced.plate_up` | Plate Up | A | Main·Low (2E) | self | shield 0.8A + Fortification | 0.8A | R | B1 |  | T-147a/b/c |
| 148 | `artifact.reinforced.bulwark_slam` | Bulwark Slam | A | Main·High (5E) | enemy | spend up to half current own shield; attack 1.0A + 0.8D + 50% of shield spent (flat raw) | see seed | E | B3 | shield spend op (owner self) | T-148a/b/c |
| 149 | `artifact.reinforced.stress_hardening` | Stress Hardening | P | shared passive | reaction: owner's shield absorbs damage | Fortification 100 self | Fort 100 | R | B12 |  | T-149a/b/c |
| 150 | `artifact.reinforced.trait.structural_integrity` | Structural Integrity | T | primary-only | modifier | self shield consumption ×0.85→×0.70 (R12); Corrosion composes | ×0.70 | E | B4 | compose with Artifact Corrosion 1.50 multiplicatively → 1.05 | T-150a/b/c |
| 151 | `artifact.comforting.comfort` | Comfort | A | Main·Low (2E) | team | heal 0.55A + Regen | 0.55A | R | B1 |  | T-151a/b/c |
| 152 | `artifact.comforting.safe_haven` | Safe Haven | A | Main·High (5E) | team all | heal all 0.65A, then cleanse 1 from lowest HP% living teammate (post-heal) | 0.65A | E | B8 |  | T-152a/b/c |
| 153 | `artifact.comforting.reassurance` | Reassurance | P | shared passive | reaction: teammate cleansed by owner active | heal 0.25A | 0.25A | E | B5 | cleanse event with actor | T-153a/b/c |
| 154 | `artifact.comforting.trait.restful_presence` | Restful Presence | T | primary-only | modifier | own direct heals +25% to controlled teammates (Stun/Freeze/Silence/Taunt/Chill? define) | +25% | E | B4 | "control" category list | T-154a/b/c |
| 155 | `artifact.containing.collect` | Collect | A | Main·Low (2E) | self | shield 0.6A + 1 Essence | 0.6A | R | B1 |  | T-155a/b/c |
| 156 | `artifact.containing.open_the_vault` | Open the Vault | A | Main·High (5E) | mode: teammate / enemy | spend ≤3 Essence; heal+shield each 0.35A +0.2A/unit, or 1.4A Arcane +0.4A/unit | see seed | E | B2 B7 |  | T-156a/b/c |
| 157 | `artifact.containing.storage` | Storage | P | shared passive | reaction: owner overheal generated OR owner's shield absorbs | +1 Essence per 25 (max 3/event) | 1/25 ≤3 | U | B12 | "own shield" — Q5b | T-157a/b/c |
| 158 | `artifact.containing.trait.expanded_vessel` | Expanded Vessel | T | primary-only | modifier | +2 Essence cap; expiry clause non-operative (§5.3) | +2 | R | B4 | resource_cap hook exists | T-158a/b/c |
| 159 | `artifact.symbolic.inscribe` | Inscribe | A | Main·Low (2E) | team | Empowerment (standard) owned by caster | standard | E | B15 | empowerment needs owner for Legacy/Living Symbol | T-159a/b/c |
| 160 | `artifact.symbolic.rewrite` | Rewrite | A | Main·High (5E) | ally (buff source) + other teammate + buff choice | extend selected buff +100 and copy 50% remaining potency/duration to another; none → Strength both | 50% | E | B2 B6 | copy must scale buff bp (verified unscaled) | T-160a/b/c |
| 161 | `artifact.symbolic.legacy` | Legacy | P | shared passive | reaction: owner's Empowerment consumed by direct attack | +1 Energy to that attacker | +1E | E | B15 |  | T-161a/b/c |
| 162 | `artifact.symbolic.trait.living_symbol` | Living Symbol | T | primary-only | modifier | own Empowerment +50% bonus vs marked | +50% | E | B15 B5 |  | T-162a/b/c |
| 163 | `artifact.playful.trick_shot` | Trick Shot | A | Main·Low (2E) | enemy; mode (reliable / risky), both previewed | reliable 1.3A cannot miss (mitigation/protection apply) or 1.05A +30 pp crit | see seed | E | B2 B3 | reliable flag missing | T-163a/b/c |
| 164 | `artifact.playful.wild_card` | Wild Card | A | Main·High (5E) | choose 2 of {damage→enemy, shield→teammate, heal→teammate}, each targeted | 1.3A damage, 0.65A shield, 0.65A heal; baseline potency | see seed | N | B2 | multi-role staged choice | T-164a/b/c |
| 165 | `artifact.playful.good_sport` | Good Sport | P | shared passive | reaction: owner chosen action crits | +1 Energy once per action | +1E | E | B12 |  | T-165a/b/c |
| 166 | `artifact.playful.trait.lucky_break` | Lucky Break | T | primary-only | modifier | +0.25 crit multiplier on own chosen direct attacks | +0.25 | R | B4 | crit_mult_bonus_bp exists | T-166a/b/c |

## 3. Missing shared primitives and real seams (B)

Line numbers refer to the target tree `ff71a25`.

**B1. Registry, metadata and `resolve`.**
- `actions.resolve` (`actions.js` 67–79) accepts only profile magnitude keys. An explicit `coef_pm` throws "unknown magnitude" (verified), although `ops.js` 210 already uses `h.coef_pm` when present.
- Needed:
  - A/D components per hit, such as `{coef_a_pm, coef_d_pm}`;
  - flat derived components;
  - ID, family, group, scope (shared or primary) and slot metadata;
  - "Quick" terminology;
  - generated short and full descriptions.
- A validator must check unique IDs, taxonomy references and complete coefficients.
- `sim.js` 33–35 damage-first scoring must read the same coefficient field, or the AI will never choose real abilities (it scores 0 today).

**B2. Staged choice schema.** The decision is `{action, targets}`, validated by deep-equal against the enumerated `targetOptions` (`battle.js` 216–260).
- Proposal: `{action, choice:{mode?, roles:{<role>:[ids]}, status?:{holder, iid}, resource?:{name, n}, effects?:[ids]}}`.
- Validation is constructive (role by role), not done by enumerating every combination. Undertow's 2 sources, each with a status, times enemies would be combinatorial.
- `legal()` returns a choice *spec*: roles with eligibility predicates and min/max counts, plus modes. It does not return every vector.
- Replay becomes `snapmon-pve-replay-4`. A `-3` replay maps `targets` to `roles.primary`, so old replays still play.

**B3. Attack components.** `attack()` (`ops.js` 151–181) builds one coefficient per hit plus Empowerment, `crit_bonus_bp` and `pen_bp`. Missing:
- a D-scaled term (Impact, Seismic Strike, Bulwark Slam);
- flat derived raw (Survival Surge +50% of the actual heal; Improvised Strike +15% of the shield; Bulwark Slam +50% of the shield spent; Detonation's status raw);
- conditional percentages and penetration (marked, Hunt-marked, Exposed, below 50% HP);
- per-unit resource terms;
- a `reliable` flag (cannot miss, still mitigated);
- a conditional crit bonus;
- a shield-consumption multiplier per hit (Seismic Strike).

Rule: a derived flat term is computed exactly and joins the packet before the single variance roll and single rounding. It must never be rolled twice.

**B4. Modifier hook layer.** The existing trait hooks are `corrosion_shield_bp`, `corrosion_out_bp`, `guard_mult_bp`, `incoming_type_bp`, `crit_mult_bonus_bp`, `resource_cap` and `delay_taken_bp`. Proposal: namespaced trait modifiers. Each carries an ID, a hook point and a predicate on (owner, source, recipient, kind), and they compose in a fixed documented order: source → recipient → protection.

New hook points:
- status application potency: source (Force of Nature) and recipient (the Electronics Shock and Organic Bleed weaknesses);
- per-kind duration bonus (Perennial, Banked Heat, High Resolution, Plasticity);
- healing done, conditional on the target (Rich Soil, Restful Presence);
- Regen received from the owner's own effects (Deep Roots);
- shield grant and absorption efficiency (Made for a Purpose, Anchored, Structural Integrity). Note that the `shield` op never passes `effBp` (`ops.js` 46) even though `absorb()` supports it per grant;
- gauge advance multiplier (Weightless);
- resource-keyed gauge rate (Acceleration);
- recoil multiplier (Controlled Blast);
- intercepted-damage multiplier (True Protector).

**B5. Event-time evidence.**
- `hit` and `avoided` need `damage_type` and `marks:[{kind, owner}]` captured at impact.
- `critical_hit` needs the mark snapshot.
- The attack needs `taunted_by` captured at choice time, before `taunt_consumed` (`battle.js` 268).
- A new `hp_threshold_crossed {from, to, thresholds:[75,50,25]}` event, emitted by `applyDamage`.
- Per-defender last landed direct type (Rapid Adjustment) and last damage type received (Adapt).
- `defeat` must snapshot the owner of each Poison stack (`snap()` keeps cohorts only).
- An `attack_resolved` event that distinguishes attempted / resolved / hit (D-017/032).
- `shield_gain` emitted to the grantor and the recipient.
- `gauge_shift` carrying the source.
- `removal` carrying the actor, the active ID and the reason (Digest, Salvage, Arcane Residue, Reassurance).

The reaction matcher runs after flush, so every predicate must read event fields, never live state.

**B6. Effect-store operations.**
- (a) Transfer: apply to the recipient first; remove from the source only by the accepted amount; on rejection keep the source and emit `transfer_rejected`. Add an `initiator` field next to `owner`.
- (b) `copy` / `carried()` must scale buff `bp` by `potencyBp` (`effects.js` 462).
- (c) Partial consume: N Poison stacks newest-first, with the rest kept and the cohort expiry recomputed (Feast).
- (d) A status *choice* by instance ID: today `copy`, `transfer` and `detonate` take `find(kind)[0]` (`ops.js` 223–227).
- (e) A real-change result from `apply` and `extend`, `{changed:bool}`, judged on potency, duration, stacks, finite contributions and charges. No-op reactions then skip without cost.
- (f) Explicit overflow results: `dropped_stacks`, `dropped_pool`, `clipped_pulses`.
- (g) Normalize finite contributions per owner per tick position at apply time. This is lossless under D-065, because aggregation per owner per tick already happens in `combine()`. Today `cur.fin[k].concat(pk)` (`effects.js` 177) grows without bound.
- (h) Cleanse/dispel with category filters (Decay only; Corrosion; control/movement; beneficial *timed* only).
- (i) A copy/transfer/Relay eligibility matrix by kind (R4): ordinary DoTs/HoTs, finite contributions, named buffs, marks, control, Taunt, interception, Barrier, predictive, gauge_lock, links and routines.
- (j) Poison bookkeeping: replace the O(n) recompute and scheduling of `poisonExpiry` on every apply with a run-length cohort representation keyed by (owner, potency, carried expiry), with ordering kept. Replace the quadratic `pruneStacks` `filter(!includes)` with a Set.

**B7. Resources.**
- `spend` returns the gross amount spent so power can scale from it.
- Automatic up to the authored cap, or `all`.
- Overflow to Energy for the owner's chosen actives (Circuit Integrity).
- Retention `floor(spent/3)` within the same action, with no new gain event chain (D-022).
- `energy_transfer` must also emit `energy_gain {source: actor}` (`ops.js` 237 emits only `energy_transfer`).
- A positive actual gain is the only trigger; a capped gain is a no-op.

**B8. Multi-target.** A selector for additional targets by lowest HP%: distinct, deterministic tie by order, up to N, with priority overrides (linked partner). Also a splash selector and a "lowest HP% living teammate after the heal" selector (Safe Haven). The existing `lowest` sorts by HP% then order (`ops.js` 22), so it can be reused.

**B9. Routines.** A new kind, `routine`:
- one per caster, keyed by caster;
- holds a snapshotted packet, the remaining activations and the target;
- activations are scheduled at full-cycle intervals through the existing heap; each is its own scheduled root;
- `natural_completion` is distinct from replace, cancel or defeat;
- not copyable, transferable or extendable by default (R7).

**B10. Links and Relay.** A new kind, `link`:
- a relationship record `{caster, a, b, expiresAt}` stored on the battle, not on one combatant;
- broken by the death of either endpoint or of the caster (Q in §5);
- Relay matches application events on either endpoint and copies the **delta** payload (§5 Q1).

**B11. Called attacks.**
- `chain.drain` checks only that the owner and target are alive (`chain.js` 104–115). It needs a Stun/Freeze eligibility check at execution; Silence is allowed.
- Ally selection by highest effective Attack, stable tie.
- `call_basic` today defaults to `first_other_ally` (a fixture selector).

**B12. Reaction scoping counters:** per root, per action, per recipient, per hit, per turn and per full-cycle window. Plus a periodic full-cycle passive trigger (Deep Water).

**B13. Taunt and interception.** Taunt charges exist (Center Stage). Still needed: the Attention Seeker snapshot, True Protector's intercepted multiplier, and Rally Cry's multi-target Taunt.

**B14. AI and lab minimum.**
- Choice-spec-aware `random` / `basic` / `damage-first` policies.
- A host renderer for modes and roles.
- Real-ability descriptions and help.

**B15. Empowerment.** Typed (Infuse) and owner-attributed (Legacy, Living Symbol). The `empowerment` kind is `single`, with no owner semantics used.

## 4. Caps: independent feasibility review

### 4.1 Executed experiments

All runs used the real engine from the exported tree, driven by standalone scripts in the scratch folder `exp/`. They are labelled experiments, are not a second engine, and changed nothing in the repo. Common setup: profile `p0@0.4.0` with in-memory overrides (the profile validator accepts integer overrides), seed 7, basic policy, Node in this container. Wall-clock times are desktop container timings, not phone timings.

**Poison** (`poison.js`; `max_stacks` raised to N; 1v1 dummy):

| Mode | N=20 | 100 | 1,000 | 3,000 | 10,000 | 30,000 |
|---|---|---|---|---|---|---|
| Bulk, 1 application of N stacks (+75% copy): ms / events / sched pushes | 15.8 / 354 / 18 | 7.7 / 354 / 18 | 9.6 / 354 / 18 | 19.1 / 354 / 18 | 26.3 / 354 / 18 | 53.2 / 354 / 18 |
| Incremental, N single-stack applications: ms / events / pushes | 5.3 / 401 / 29 | 9.3 / 721 / 109 | 110 / 4,321 / 1,009 | 449 / 12,321 / 3,009 | 4,134 / 40,321 / 10,009 | 44,799 / 120,321 / 30,009 |
| Distinct carried cohorts: ms / pushes | 3.9 / 23 | 11.2 / 103 | 85 / 1,023 | 509 / 6,122 | n/a | n/a |
| Prune, half the stacks expiring early: ms | 3.6 | 4.0 | 5.7 | 15.5 | 31.6 | 227 |

Damage events per activation stayed constant (aggregated per owner), and the heap change was ≤ 2.6 MB. The cost comes from per-application O(n) recomputation plus stale heap items, **not** from stack count.

**Bleed** (`bleed_shock.js`, `relay.js`):
- Pools up to 2e8 resolved in about 17 ms with 39 activations (logarithmic halving).
- The largest-remainder share allocation conserved exactly and matched BigInt up to pool 1e12. Fuzz runs of 200k trials with operands up to 2^40 and 200k up to 2^26 found 0 non-conserving trials. Exactness above 2^53 is not guaranteed by construction.
- At HP 600 (cap 1800), applying 1200 then 1200 accepted only 600 of the second. The other 600 was **dropped silently**: the `status_stack` event has no dropped field.

**Shock:**
- Requesting 13, 15 or 40 pulses with the cap at 12 stored 12, clipped silently, with no event (`effects.js` 157).
- Cost is linear: 13 pulses over 6 ticks gave 78 pulse damage events and 90 variance draws; 40 pulses gave 240 events in 10.4 ms.

**Relay model** (`relay.js`, `relay2.js`; real `effects.copy`; finite Shock budget 144,000 milli; 2-node ping-pong):

| Semantics | Hops | Amplification | Stored components | ms | Heap |
|---|---|---|---|---|---|
| whole instance, 50% | 8 | ×2.83 | 68 | 4 | 5 MB |
| whole instance, 50% | 16 | ×11.82 | 2,574 | 21 | 6 MB |
| whole instance, 50% | 24 | ×71.29 | 89,547 | 200 | 35 MB |
| whole instance, 50% | 32 | ×457.87 | 1,736,026 | 3,855 | 424 MB |
| whole instance, 75% | 8 | ×11.75 | 172 | 3 | 5 MB |
| whole instance, 75% | 16 | ×203.48 | 7,763 | 30 | 7 MB |
| whole instance, 75% | 24 | ×3,793 | 364,194 | 612 | 81 MB |
| whole instance, 75% | 32 | out of memory under a 1500 MB heap (also with the default heap) | n/a | n/a | n/a |
| delta payload, 50% | stops after 2 | ×1.29 | 10 | 1–3 | 5 MB |
| delta payload, 75% | stops after 4 | ×1.97 | 16 | 2–5 | 5 MB |

Copying an ordinary (strongest-wins) Shock back was a no-op: the recipient's budget did not change, so it would cost no capacity.

**Limitations:**
- The tests used single-target dummies and the basic policy.
- No WebView, emulator or phone runs were made.
- The Relay model is a standalone harness built around the real copy primitive, not the future Relay passive.
- Timings are desktop wall-clock times.

### 4.2 Recommendations per mechanic

These are not final values. The owner chooses after the 4C-A sweeps.

| Mechanic | Current gameplay cap | No gameplay cap + technical safety | Very high, practically unreachable ceiling | Recommendation |
|---|---|---|---|---|
| Poison | 20 stacks: earned stacks rejected (`status_ignored:capped`) | Feasible after B6(j). Projected linear cost; 30k bulk is already 53 ms. Needs a diagnostic threshold that ends the battle *unresolved* if crossed | Feasible. Overflow becomes an explicit `dropped_stacks` event and is shown in inspection | **Very high ceiling with an explicit overflow event**, chosen from post-fix sweeps (candidate 1,000–10,000 per target). Beyond about 60–200 stacks a P0 target dies to a single packet, so a ceiling changes no realistic outcome and avoids "unresolved" endings. Keep 20 until B6(j) lands. |
| Bleed | Pool ≤ 3 × max HP; overflow dropped silently | Computationally trivial (logarithmic). Needs exact arithmetic past 2^53 (BigInt allocation, or a guard) | Unnecessary | **No gameplay cap.** A technical safe-integer guard (pool ≤ 2^48 milli) reports a diagnostic. Remove silent dropping. Share attribution and conservation stay the same. |
| Shock | 12 ordinary pulses per activation, clipped silently | Not advisable: pulses are separate events plus variance draws, and Chain Capacity does not bound original pulses | Feasible | **Authored pulse counts** (Discharge/Power Dump 3 + spent, so 13 is legal), plus a **named technical limit** (proposal: 24 pulses per activation). Requests above it emit `clipped_pulses` and are shown, never silent. Finite carried pulses are normalized per owner per position, so Relay copies do not multiply list length. |
| Burn / Regen | strongest ordinary + additive finite | Already uncapped in budget; the risk is storage growth from concatenation (measured above) | n/a | **No cap change.** Normalize `fin` per owner per tick position (B6(g)) and use delta Relay. |

Unchanged (R-confirmed): shield capacity, the Energy cap, optional resource caps, and Chain Capacity (independent sides, base 8, ceiling 32, Second Wind reserve). Existing technical stops stay: 10,000 events per root, 100,000 roots, 50,000 time units. An emergency stop always ends as diagnostic *unresolved*, with seed, root and state recorded, never as a silent trim or a false win or loss.

### 4.3 Planned 4C-A experiments (not run; they need code changes)

1. Poison after B6(j): incremental 100 / 1k / 10k / 100k applications; mixed owners (2–6); Colonize cascades across 3v15; Feast partial consume at each size; replay digest equality at every size; JSON replay size.
2. Bleed: pools at 1e3, 1e9, 2^48 and 2^53+; 2–6 owners; transfer onto an existing pool; reapplication between the halvings; detonation and finite budget exactness; zero and final removal.
3. Shock: pulse counts of 12, 13, 24 and 48 with variance-draw counts, fan-out per root and timing.
4. Relay network: 2 / 3 / 6 linked members; overlapping links from 3 casters; both teams linked; 50% / 75%; delta semantics with normalization. Record hops, paid reactions, budget amplification and stored components. Expected bound: added budget ≤ capacity × p × payload per root.
5. Each of these on the WebView (lab) and the emulator via the existing Android tools. Phone timing is owner-reported only.

## 5. Remaining consequential design questions

Settled and not reopened: R1–R14 as approved, D-005–D-081. Each question below would change behaviour; each has a recommendation, the alternatives and a worked example.

**Q1. What does Relay copy? (R8; measured).** Recommendation: copy **only the payload of the triggering application** (the accepted delta: ordinary potency/duration or the finite contribution actually added), at 50%, or 75% with Low Resistance. Never copy the recipient's accumulated instance.
- *Example:* A1 adds a 144,000-milli finite Shock to B1, which is linked to B2. Relay adds 72,000 to B2. That application can relay back with 36,000 to B1, and so on. The series is bounded by 1/(1−p) of the original: ×2 at 50%, ×4 at 75%. Measured: ×1.29 and ×1.97 before the payload empties.
- *Alternative (whole instance):* ×458 in 32 paid hops at 50%; out of memory at 75%.
- With branching networks, the delta is still bounded by Chain Capacity × p per root.
- I recommend **no** back-edge suppression. The echo is small, paid and meaningful, so it does not conflict with "no blanket once/root".
- Ordinary strongest-wins copies that change nothing are no-ops (B6(e)) and cost nothing.

**Q2. Chain Signal's partner copy and Low Resistance.** The text "copy one Shock pulse packet to it" does not say what happens when the target has no Shock. Recommendation:
- The copy uses the target's current Shock ordinary packet (and its finite contributions as a delta) at 75%. It is part of the action: no capacity, not a Relay.
- With no Shock on the target, nothing is copied, and the 0.7A secondary hit on the partner still happens.
- Low Resistance applies to "linked-effect copies", which literally covers this copy too: +25 pp gives 100% (capped at 100%).
- *Alternative:* Low Resistance affects Relay only, and Chain Signal stays at 75%.
- *Example:* B1 has Shock 3 × 2,000; B1 and B2 are linked. Chain Signal copies 3 × 1,500 to B2 (or 3 × 2,000 with Low Resistance). Relay then sees an application on B2 and copies 50% of the delta back to B1. That is weaker than B1's ordinary Shock, so it is a no-op with no cost.
- This is an owner call, because it strengthens a named primary trait.

**Q3. Does Pack Tactics call only on marked targets?** The text says "hit a marked target; call … If no mark, still hit normally." Recommendation: the call happens **only if the target is marked (Hunt or Target, any owner) at execution, before the hit.** Unmarked targets take just the 1.8A hit. R2's ally selection and 2-capacity cost apply when it does call.
- *Alternative:* always call.
- *Example:* against an unmarked target, the alternative adds a free called basic (about 0.8A) every cast. That is roughly +44% on top of 1.8A, which is large.

**Q4. Attention Seeker and when Taunt is consumed.** Taunt is consumed in `executeAction` before any hit (`battle.js` 268). With 1 charge, the Taunt is gone when the hit lands, so a live check never triggers. Recommendation: record `taunted_by` at choice time and evaluate it on the attack's hits.
- *Example with Center Stage (2 charges):* both forced attacks trigger under the snapshot. Under a live check only the first would, which is incoherent.

**Q5. Safety Net self inclusion, and Storage's "own shield".**
- Safety Net. Recommendation: any teammate healer, **including the owner**, can trigger it, once per recipient. The spec's "teammate" is used inclusively elsewhere ("teammate, including self"). D-024 was an explicit exception for Opportunist's "ally".
  - *Alternative:* exclude the owner, following the D-024 precedent.
  - *Example:* a Nourishing+Protective monster casts Nectar and overheals 40, giving a 24 shield to the recipient (0.6 × 40). It pays 1 capacity.
- Storage. Recommendation: "your shield" means a **shield currently on the owner**, whoever granted it. This matches the "your/own shield" wording of Conductive Return, Stress Hardening and Self-repairing.
  - *Alternative:* shields the owner granted, wherever they are.
  - *Example:* a Collect shield on self absorbs 50, giving +2 Essence. Under the alternative, Cover shields on allies would also feed Essence, which turns Containing into a team economy.

**Q6. Photosynthesis window boundary (R6).** Recommendation: window k = [100k, 100(k+1)) of global time. At most one *successful* +1 Growth per owner per window.
- A Regen tick that restores 0 HP is a no-op: it costs nothing and the window remains open for a later tick in the same window.
- A tick at t = 100 belongs to window 1.
- *Example:* ticks at 100 (0 HP restored), 150 (restores 12) and 200 (restores 8) give +1 Growth at 150 (window 1) and +1 at 200 (window 2).

**Q7. Make Do rounding.** Recommendation: +25% applies to the **per-unit component only**. It is rounded once, half-up, at the final quantity.
- *Examples:*
  - Power Stroke with 3 Momentum: the bonus is 0.9A × 1.25 = 1.125A, inside the one damage packet.
  - Full Throttle with 3 Momentum: 30 × 1.25 = 37.5, rounded to 38, so 20 + 38 = 58 gauge.
  - Repurpose: 1 unit gives 1 Energy; 2 give 3; 3 give 4.
- *Alternative:* also scale the base. Not authored.

**Q8. Discharge and Power Dump at 10 Charge.** Recommendation: amend Discharge's "max 12" to "3 + spent". The pulse count is bounded by the Charge cap (13 for primary Electronics/Charged), under the named technical limit (§4).
- *Alternative:* keep 12, and show "13 → 12 (capped)" explicitly, never silently.

**Q9. Made for a Purpose semantics and composition.** "+30% absorption" means consumption ×(1/1.30) ≈ ×0.769, so a 100 shield absorbs 130. Structural Integrity's "consumption ×0.70" means a 100 shield absorbs 142.9. Recommendation: keep both as authored and store each as an exact consumption ratio, composed multiplicatively with Corrosion.
- Artifact-primary self shield while Corroded, with Structural Integrity: 1.50 × 0.70 = ×1.05.
- An Artifact-granted shield on a Corroded non-Artifact ally: generic 1.25 × 0.769 = ×0.962.
- The owner should confirm that "+30%" was meant as absorption, not as grant size.

**Q10. Feast order across effects (R3 covers Poison only).** Recommendation: consume deterministically:
1. Damaging statuses first, newest-applied first: Poison per stack, newest first; Bleed, Burn and Shock count as 1 each.
2. Then other harmful timed effects, newest first.

Up to 3 units.
- *Example:* an ally with Poison ×2, Burn and Vulnerability. Feast consumes Poison ×2 and Burn, healing 0.45A + 3 × 0.15A = 0.9A. Digest gives +2 Energy (2 instances).
- *Alternative:* player selection through the choice panel, at more UI cost.

**Q11. Elemental Echo:** once per (action, target). An action that applies two damaging statuses to one target produces one Vulnerability.

**Q12. Full Bloom:** per teammate, extend the beneficial timed effect with the **shortest remaining duration**; ties go to the newest.
- *Alternative:* player selection per teammate, which is too heavy for the UI.

**Q13. Detonation's recoil base.** The prose says "recoil scales with added burst"; the seed says "recoil 15% raw main". Recommendation: follow the seed, 15% of the main packet's rolled raw including fuel, computed exactly with no second roll. Splash is 40% of the same rolled raw to the 2 lowest-HP% others, as non-direct packets with no accuracy and no crit.
- *Alternative:* recoil on the added burst only, which gives zero recoil without fuel.

**Q14. Rally Cry Taunt targets.** Recommendation: the player selects 0–2 enemies in the panel (Confirm is allowed with fewer when fewer are alive). The AI defaults to lowest HP%.
- *Alternative:* automatic lowest HP%, per the R13 default for additional targets.

**Q15. Routine potency and link lifetime.**
- Recommendation: snapshot the routine packet (Attack including Strength) at install. Retargeting keeps the snapshot. Each activation is its own scheduled root and rolls variance once.
- If the caster is defeated, its routine is cancelled (R7) and its link is removed. A dead caster cannot pay for Relay anyway (`chain.js` 57 skips dead owners), so keeping the link would leave an inert, misleading UI element.
- Simultaneous activations follow the existing scheduler sequence order.

**Q16. Living Response is inert in 4C.** No 4C active produces lifesteal (Predatory is 4D). Implement the hook and test it with a fixture-only source. Do not invent a lifesteal source.

## 6. Minimal choice UI contract (R1)

- **Schema:** `legal()` returns, per action, a `choiceSpec`: `{modes?, roles:[{id, side, min, max, distinct, eligible(pred), default}], status?:{from role, filter}, resource?:{names, max}, effects?:{pick:n of m}}`. The engine validates a submitted choice constructively. Preview, inspection and cancel never touch RNG, time or capacity.
- **Ordinary abilities** (one role, one target) keep the existing two-tap flow, unchanged.
- **Contextual panel**, used only when the choice spec has more than one role, a mode, a status, a resource or effects:
  1. Target first: tapping a monster picks it for the current role.
  2. Assignment: the role chip takes a paired colour, a number and an icon, so it is not colour-only.
  3. The same monster can carry several indicators (Rewrite source and recipient must be different; Wild Card's shield and heal may share a target).
  4. Tapping an assigned chip unassigns it.
  5. Back undoes the last step. Reset Selections clears everything.
  6. Android Back and long-press open help and never cast.
  7. Confirm Choices is enabled only when every role is valid. On confirm, the engine revalidates atomically; if the state changed, the panel shows why and keeps the valid selections.
- **Targetless choices** (a mode only, such as Reconfigure or Adapt) use two option chips plus Confirm.
- **AI and scripts** submit the same choice object. Replay stores it verbatim (replay-4).
- **Fixtures:**
  - Undertow with 2 sources × status pick, against a dead source at confirm.
  - Link Circuit: same side, two distinct monsters.
  - Wild Card: 2 of 3, shield and heal on the same target.
  - Rewrite: recipient ≠ source.
  - Detonation: fuel choice only when both fuels are available.
  - Trick Shot: both previews.
  - Cancel at every stage spends no Energy, slot, time or RNG.

## 7. Staged plan (C)

**4C-A Infrastructure.** Each sub-batch is a commit with its own tests; the 14-case lab digest stays unchanged unless a deliberate change is recorded.
- A1 (M): registry schema and validator; `resolve` coefficients (A/D/flat); IDs and scope metadata; AI scoring of real coefficients.
- A2 (L): choice spec, constructive validation, replay-4 with -3 compatibility, choice-aware policies.
- A3 (L): attack, heal and shield component extensions; modifier hook layer; profile p0@0.5.0 carrying the R12 values.
- A4 (L): effect-store fixes: transfer, copy scaling, partial consume, change detection, overflow events, finite normalization, Poison representation, category cleanse/dispel, eligibility matrix.
- A5 (M): event-time evidence: hit type and marks, taunt snapshot, thresholds, defeat ownership, histories, removal attribution, `energy_gain` on transfer.
- A6 (M): routine and link kinds; scheduler hooks; reaction-scope counters; full-cycle passive trigger.
- A7 (S): additional-target and splash selectors; called-attack eligibility and selection.
- Then run the §4.3 cap sweeps, as an owner checkpoint for the cap choice only.

**4C-B Families**, one commit and CI run each, with focused tests per definition:
- B1 Mechanical (A3, A5, A6 routines)
- B2 Organic (A2, A4 partial consume, A7 called attacks)
- B3 Botanical (A4 Poison, A5 defeat snapshot, A6 cadence counters)
- B4 Artifact (A2 Wild Card, A3 shield efficiency, A5 taunt snapshot)
- B5 Elemental (A4 transfer/copy, A2 status pick)
- B6 Electronics (A6 links + Relay, cap decision)

**4C-C Lab**, which can start after A2:
- host renderer for choice specs;
- contextual panel;
- real-ability descriptions, help and inspection;
- a representative scenario per family.

The Technical and Battle views share the engine.

**4C-D Validation:**
- cross-family fixtures (the Prism loop with real definitions; Relay networks; Colonize cascades);
- swarm and stress runs;
- Android CI fast suite and emulator;
- the owner's phone gate.

Dependency graph:

```
A1 ─┬─> A2 ─┬─> 4C-C (lab panel)
    ├─> A3 ─┤
    ├─> A4 ─┼─> cap sweeps ─> (owner cap choice) ─> B6
    ├─> A5 ─┤
    ├─> A6 ─┤
    └─> A7 ─┴─> B1 → B2 → B3 → B4 → B5 → B6 ─> 4C-D (CI, emulator, phone gate)
```

A big-bang implementation is not warranted. There are about 15 commits, each green on CI before the next. Everything except UI feel, phone performance and heat can be tested in Node before the UI exists. Those three need on-device evidence.

## 8. Acceptance tests (D)

- **Registry:**
  - exactly 166 definitions, 86 / 40 / 40, unique stable IDs;
  - valid family/group references;
  - every coefficient present;
  - no generic placeholder text;
  - no lab fixture or basic attack counted as an authored definition.
- **Per definition:** T-n a/b/c from the crosswalk, with hand-computed expectations written independently of the engine.
- **Choice:**
  - legality, distinctness and same-target rules;
  - no cost on invalid or cancelled choices;
  - Taunt filtering (single offensive only, not AoE);
  - Quick/Main slots and cooldowns;
  - replay of multi-choice decisions;
  - preview and inspection leave RNG, time and digest unchanged.
- **Reactions:**
  - paid versus no-op (no capacity spent);
  - per-root, action, recipient and window counters;
  - stale events and dead actors;
  - independent side budgets with no resets;
  - Second Wind and discount order unchanged.
- **Effects:**
  - transfer rejection keeps the source;
  - buff copy scaling;
  - Feast partial consume;
  - Colonize ownership snapshot;
  - overflow events (no silent loss);
  - Relay delta bound;
  - cadence (Photosynthesis windows, Heat Transfer per event, Deep Water per cycle).
- **Determinism:**
  - identical digests from Node and the WebView (`lab-expected.js --check`);
  - Android CI and emulator;
  - the historical 14-case digest kept, or changed only by a recorded, deliberate change.
- **Existing suite kept:**
  - `tests/pve-*.js` (identity, spec, engine, effects, chain, turns, variance, cadence);
  - `combat-lab.js`, `combat-lab-visual.js`, `combat-log.js`, `e2e-combat-lab*.js`, `e2e-combat-log.js`;
  - `tools/pve/build-profile-js.js --check`, `lab-expected.js --check`, `validate-identity.js`, `sim.js`, `diagnostics.js`;
  - `tools/android/run-tests.sh`, `check-apk.js`, `verify-apk.js`, `emulator-smoke.js`;
  - save-compat, rules-trace and hunt regressions.

## 9. Preservation (E)

No change to:
- the one simulated clock and the RNG streams;
- 100-unit cycles and the 50-unit periodic tick; explicit turn end;
- Main plus optional Quick in either order; granted turns Main-only;
- called attacks cost no Energy;
- fixed-point gauges, ties, recovery and cooldowns;
- ±15% variance once per eligible packet, with exact resolved-derived amounts;
- per-owner packets and pulse granularity;
- paid/no-op skipping;
- independent budgets, reserves and discount order;
- the Build 42 interactions (selection, long hold, double tap, persistent target, forecast, cooldown bar, popups, chain compression);
- progressive-disclosure tooltips and help.

AI changes are limited to choice legality. There are no Locked-In intentions. `src/pve` and `src/combat-lab` stay excluded from release.

## 10. Proposed documentation updates (not made; publication status: none)

- `docs/pve/SPEC.md`: marked amendments for R1–R14 and the corrected prose (Set Routine, Photosynthesis, Deep Water, Relay broadening), plus Q1–Q16 as decided, the R12 seeds, and Discharge's pulse count.
- `docs/pve/DECISIONS.md`: new dated entries, numbered by the owner (no D-numbers proposed here), for the choice schema, eligibility matrix, transfer semantics, Relay delta, caps policy, routine and link semantics, and the event-time evidence rule.
- `docs/pve/ENGINE.md`:
  - fix §8 durations and the §14 profile version;
  - document the routine and link kinds;
  - document the modifier hook order;
  - document replay-4.
- `docs/pve/LAB.md`: the contextual panel contract.
- `docs/pve/README.md`: correct `p0@0.4.0`; update the deferred list.
- `docs/pve/sources/` plus the manifest `SOURCES.json`: this brief, kept verbatim.
- The project-context journal: current state and the review entry.

## 11. Test status

**Executed** in an exported copy of the target `ff71a25`, outside the repo, with no installs. All exited 0:

| Check | Result |
|---|---|
| `tests/pve-identity.js` | passed (909 ms) |
| `tests/pve-spec.js` | passed |
| `tests/pve-engine.js` | passed (3.9 s) |
| `tests/pve-effects.js` | passed |
| `tests/pve-chain.js` | passed |
| `tests/pve-turns.js` | passed |
| `tests/pve-variance.js` | passed |
| `tests/pve-cadence.js` | passed |
| `tests/combat-lab.js` | passed |
| `tests/combat-lab-visual.js` | 98/98 checks passed |
| `tools/pve/build-profile-js.js --check` | matches |
| `tools/pve/lab-expected.js --check` | 14 cases, digest `ef748e8067aab467` |
| `tools/pve/validate-identity.js` | valid |

Scratch experiments: `poison.js`, `bleed_shock.js`, `relay.js`, `relay2.js` and `verify.js`, all reported above.

**Not run:**
- the `e2e-*` browser suites (no Playwright dependencies or server in the export);
- save-compat (needs git history);
- `tests/combat-log.js`;
- the `tools/android/*` suite, APK and emulator;
- the full `run-tests.sh`;
- any phone test.

**CI and phone, as reported by the authority/owner and not verified independently:** Build 43 MATCH 14/14 with `ef748e8067aab467` in 209 ms; CI run 44 green.

## 12. Risks

1. Relay explosion if implemented naively (measured). Mitigation: Q1 delta copying plus B6(g) normalization.
2. The quadratic Poison path makes any cap increase unsafe until B6(j) lands (measured).
3. Choice-schema scope creep into a full team builder. Mitigation: render choice specs only.
4. Event-time evidence gaps: reactions silently not firing (Attention Seeker, Rapid Adjustment, Colonize).
5. Fingerprint churn hiding regressions. Mitigation: keep the 14-case digest; change it only deliberately and with a record.
6. Balance conclusions drawn from the damage-first AI. These are explicitly not to be used for tuning.
7. Phone performance with large networks or swarms is unknown until 4C-D.

## 13. Next gate

Owner and ChatGPT review of this report, with decisions on Q1–Q16, on whether Made for a Purpose means absorption, and on the cap policy direction. After that, a separate implementation prompt that explicitly authorizes 4C, starting with 4C-A1. Nothing has been implemented, committed, pushed, built or documented in the repository.
