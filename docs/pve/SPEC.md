# SnapMon — PvE Combat Laboratory Specification v1.1

**8 December 2026 | Consolidated design and provisional implementation contract | Planning review only**

<!-- v1.1 amendment begin -->
> **Version 1.1 (2026-12-08):** v1.0 unchanged except the title line, plus marked amendments (`[v1.1 · D-…]`) that record the owner-approved interpretations of Response v1.2. Decision log: `docs/pve/DECISIONS.md`. Verbatim v1.0: `docs/pve/sources/SnapMon_Combat_Laboratory_Spec_v1.0.md`. Where an amendment and older v1.0 text differ, the amendment wins. Numbers stay P0 assumptions.
<!-- v1.1 amendment end -->

This is the single normative combat design reference for Phase 4. It consolidates Combat Mechanics Bible v3.5 (3 Dec), Combat System & Vocabulary v2.0 (4 Dec), Family Trees & Ability Design Draft 2 (7 Dec), and the approved 8 Dec object classifications. It supersedes those earlier combat documents for implementation purposes; retain them as history, not competing instructions. The companion JSON is the source of truth for approved primary assignments. The original classification workbook remains the human review record. Current repository code, CLAUDE.md and DEVELOPMENT_JOURNAL.md must still be inspected for actual architecture and status; this document does not claim that any new engine exists.

## 0. Status, scope and precedence

- **Agreed design:** six families, 34 groups, two primary-only identity layers, inheritance, 30 specialization options, 86 actives, independent team Chain Capacity, absolute chain ceiling in principle, no dice system, rarity-based loadout sizes, approved object assignments. These are the working baseline, revisable after evidence and owner approval.
- **P0 prototype:** all numerical values, coefficients, time units, stack limits, weakness magnitudes, cooldowns, AI policies and precise runtime rules below are starting assumptions. They are NOT validated balance, final progression values, or production performance claims.
- **Clarifications:** Section 5 resolves obvious ambiguities for planning, and explicitly labels remaining P0 interpretation choices. Claude must review them and report conflicts, especially any gap that prevents a deterministic implementation. Do not fill missing mechanics silently. Review and approval of the implementation plan precede coding.
- **Deferred:** village economy, promotion/training costs, object-specific properties, mastery, equipment, variant mechanics, enemies/adventures/boss content, long-term stat growth, production UI, permanent saves and runtime catalogue integration. Do not treat old brainstorming as requirements.
- **No implementation authorization:** no edits, commits, merge, deploy, APK release, live catalogue updates, save migrations or new dependencies merely because this reference is provided. A separate approved milestone is required. Planning may inspect repository state read-only.
- **Precedence inside this reference:** approved structural rules and companion JSON assignments are authoritative. Explicit named ability exceptions override generic defaults; P0 numeric tables specify magnitudes, durations and counts, while the named descriptions specify intent, targeting and eligibility. Section 5 clarifies conflicts or flags them for planning. Do not use any earlier draft to override this reference. If a contradiction remains, list it for review instead of choosing silently.

### Contents
1. Product and identity architecture
2. Approved taxonomy and classification snapshot
3. Combat foundation and player experience
4. P0 mechanics and test profiles
5. Reconciled event contracts and unresolved interpretations
6. Complete family/group ability registry and coefficients
7. Synergies and identity checks
8. Combat Laboratory, milestone gates and acceptance
9. Revision and reconciliation record

## 1. Product and identity architecture

### Non-negotiable direction

SnapMon is a phone-first, live-camera monster collection game. Android is the only supported playable platform (owner decision 24 Nov 2026); the public browser game was retired 25 Nov 2026. The online developer catalogue remains active, and shared JavaScript used by the APK WebView and catalogue must remain compatible with those consumers. No playable Chrome parity or browser fallback is required. The existing Hunter-versus-wild-monster hunt, on-device recognition, hunting categories, object IDs, sprites, names, moves and existing saves are distinct from captured-monster PvE. Preserve them; the laboratory must not rewrite them. PvE uses reusable definitions and a single engine for players and enemies. The goal is enjoyment and earned power fantasy, then stability/reliability and meaningful variety. Huge finite combos are desirable; a non-terminating loop or silent non-interaction is a defect. Do not flatten power or target equal win rates simply for balance. Keep early progression approachable and late progression rewarding, not repetitive or compulsory. Free-to-play friendly; no forced ads or predatory monetization, no real-world stamina limits, no punishment for taking breaks, no monster death/disappearance/weakening from neglect. No new telemetry, ad SDKs, network services or permissions are part of this phase. Live-camera only: no gallery or manual typed/picked object names; manual confirmation is limited to the recognizer’s own suggestions. Preserve the single pinned on-device Hybrid recognizer, TinyCLIP single-thread WASM, offline APK and CAMERA-only permission (no INTERNET). Preserve curated writing, sprite and recognition data. No permanent save changes in the lab.

### Identity and progression

Each recognized canonical object has exactly one fixed primary family and one fixed primary group in that family. The object inspires the combat identity; creative thematic interpretations are valid. Inheritance is unrestricted across the other five families: the secondary group must belong to the chosen secondary family. Both primary-exclusive traits are inherent and cannot be inherited. All shared abilities/passives are full-strength in either branch, with no blanket inherited-power penalty. Specializations are family-wide (not additional subgroups), chosen by the player, and can affect any eligible owned mechanic regardless of its origin. They do not add active slots or separate active abilities. No mandatory same-family set bonus. Primary family/group identity is never player-selected.

| Rarity | Newly eligible development | Total learnable actives | Equipped maximum (excluding basic) |
| --- | --- | ---: | ---: |
| Common | 2 family starters + 1 group starter; both shared passives and primary-exclusive traits | 3 | 3 |
| Uncommon | Primary specialization; 1 advanced family active + 1 advanced group active | 5 | 4 |
| Rare | Any other family; its 3 shared actives and 1 passive | 8 | 5 |
| Epic | Any group of secondary family; its 2 shared actives and 1 passive | 10 | 6 |
| Legendary | Secondary specialization; both specializations can affect eligible owned mechanics | 10 | 7 |

Rarity determines development potential; training realizes it. Naturally captured high rarity skips promotion, not all training, and reaches the same eventual power as an equivalent promoted monster. Training, promotion and retraining costs/timing are deferred. P0 uses fully trained eligible abilities to isolate combat mechanics. Loadout changes outside battle should be easy; changing an acquired identity later should require meaningful in-game effort without premium payment or permanent mistakes. Bonus actives occupy ordinary loadout slots. The universal free basic action is always available, giving up to 4/5/6/7/8 displayed actions; more slots do not grant more actions per turn. Inherent shared passives and primary traits are active when acquired; selectable passive limits are deferred unless evidence warrants them.

### Progression and preservation (future integration, not lab scope)

Hunt → capture → village development → team building → PvE → rewards/unlocks → new strategic needs → hunt. Preserve the individual captured identity, original rarity, current rarity, variant and capture history. The old collection key uses object + rarity + variant; promotion must never overwrite/delete another individual. How promoted names, appearance, collection credit, duplicate destination slots and saves work remains unresolved. Four variants (Normal, Spectral, Mutated, Prismatic) are separate; consider sidegrades, no variant-exclusive inherited powers. Rotten and Unstable are specializations, not variant-locked powers. Individual properties and Mastery remain deferred; identical identities and development may currently produce identical combat builds. Village residents are intended to be limited, but capacity and combat eligibility are undecided. No permanent integration until the lab succeeds and migration/rollback is approved.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-033]** Legacy object ids: implementation deferred to Phase 6; inferred category defaults may be indistinguishable from recognised ids after migration; provenance is not assumed reconstructable (D-033).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-026]** Post-capture boundary: PvE identity is assigned only after a successful capture (future integration); it never influences the pre-capture hunt; the lab does not change the capture flow; existing monsters need a separately approved, save-compatible strategy; classification revisions must not silently invalidate trained builds.
<!-- v1.1 amendment end -->

## 2. Taxonomy and approved assignments

Exactly 6 families and 34 groups; 5 specialization options per family. Group and family counts are not design quotas. Catalogue frequency is not scan frequency or combat utility. Light is weight/air/mobility, not illumination; Radiant is illumination/reflection. Durable is enduring mechanical reliability; Reinforced is personal structural/shield resilience. Loud is attention/expression; Resonant is vibration/pulses. Food is consumption/digestion; Nourishing is plant-based restoration. Charged is stored/released power **and the selected electrical devices approved by the owner on 8 Dec**; it is not restricted to batteries, and it does not automatically include all powered items. Intelligent includes approved information storage/media objects, not just computing. Conductive handles transfer/links. The JSON, not these thematic descriptions, resolves every object assignment. No automatic reclassification.

| Family (stable ID) | Objects | Groups (count) | Specializations |
| --- | ---: | --- | --- |
| Organic (`organic`) | 615 | Animal (424), Food (148), Drink (22), Adaptive (21) | Predatory; Metabolic; Symbiotic; Relentless; Instinctive |
| Botanical (`botanical`) | 204 | Blooming (30), Invasive (14), Flexible (14), Rooted (33), Nourishing (113) | Regenerative; Rotten; Symbiotic Growth; Proliferating; Flourishing |
| Elemental (`elemental`) | 253 | Light (19), Hot (80), Cold (14), Volatile (31), Flowing (38), Radiant (50), Resonant (12), Arcane (9) | Catalytic; Persistent; Convergent; Unbound; Alchemical |
| Mechanical (`mechanical`) | 256 | Heavy (50), Durable (26), Automatic (59), Fast (71), Precise (50) | Juggernaut; Self-repairing; Industrial; Overclocked; Engineered |
| Electronics (`electronics`) | 146 | Charged (17), Conductive (45), Intelligent (40), Sensory (44) | Capacitive; Networked; Optimized; Unstable; Diagnostic |
| Artifact (`artifact`) | 834 | Loud (48), Protective (93), Resourceful (124), Reinforced (73), Comforting (107), Containing (175), Symbolic (126), Playful (88) | Guardian; Resonant Relic; Ingenious; Collector; Fortunate |

**Catalogue baseline:** 2,308 distinct object IDs, 34/34 groups populated, 0 pending reviews. 31 assignments changed from Draft 1; the 17 Charged members are Battery, Flashlight battery, Power bank, Power drill, iPod Nano, Dashcam, E-ink tablet, Earpiece, Fitness tracker, Fuse box, Flip phone, Garage remote, Handheld console, Hearing aid, Remote control, Bluetooth earpiece and Power socket. Wing is Elemental/Arcane. Cassette and Cassette tape are distinct IDs; the former remains Mechanical/Automatic and the latter is Electronics/Intelligent. Do not reinterpret labels such as Amphibian without catalogue context. The 100 everyday-object thought experiment and the 300-object audit are historical qualitative exercises, not population or recognition-accuracy measurements.

Stable family/group IDs are lowercase in the JSON taxonomy. Use the existing exact `object_id`, not normalized names. Preserve `object_name` as source metadata; do not generate or rename IDs. Define each family, group, active, passive, trait and specialization once with stable unique definition IDs, separate from object mappings and per-monster player choices. Resolve identity through reusable registries rather than duplicating ability definitions for 2,308 objects. Object-level data is for later catalogue integration, not a dependency for abstract P0 actors. At integration, match every canonical inventory ID exactly and validate group membership; report added, removed or renamed entries for owner review rather than silently remap. Current approved source is a snapshot, not proof the current repository head is unchanged.

## 3. Combat foundation and player experience

- Tactical dynamic turn-based combat, not fixed rounds or real-time action inputs. Player manually selects active abilities and targets; enemy AI chooses equivalent legal actions. One universal rules engine. Simulated time pauses during input and animations; UI never determines simulation timing or RNG outcomes.
- Speed controls natural action frequency via linear action gauge. Faster monsters may act multiple times before slower ones; the relationship depends on relative Speed, current progress and timeline effects, not a universal Speed threshold. Global timed statuses, cooldowns and energy recovery are independent of actor count and individual turns.
- One chosen main action per normal turn; optional equipped bonus action before it, only if available. Explicit mechanics may grant additional attacks/actions/turns. Free useful basic action avoids Energy deadlocks. No grid or mandatory timed dodge/parry. Initial player party 2, standard test 3; test 4–5+ and unequal teams, including 3 vs 15. No hard-coded roster size. Defeat removes combatant from active eligibility, not from ownership; no permanent death. P0 restores HP and resets combat-only state after battle.
- Display upcoming turn timeline continuously and refresh after changes; optional detailed gauges/effective Speed and conditional previews. Avoid false certainty about unknown enemy decisions. Support compact inspection for large rosters, explain actions, resource costs, statuses, source and eligibility. Attack/crit/accuracy and damage type are separate from status application; successful listed status effects apply reliably unless explicit exception. No blanket family type chart or hidden immunity. Family-specific weaknesses are P0 candidates and may be tuned or removed after testing.
- Speed balance: separate timing bases first; reward slow/heavy, defense, reactive builds; consider transparent encounter counters, not hidden adaptive scaling. Only add gameplay caps/diminishing returns if tests reveal a problem. Technical guards are distinct from gameplay ceilings. No dice rolls as a game mechanic, dice upgrades, rerolls, advantage systems or dice-specific UI; ordinary seeded crit, accuracy/evasion and explicitly random target selection remain.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-046]** **Quick Action and flexible order (supersedes "optional equipped bonus action before it"):** the player-facing term *bonus action* is now **Quick Action** (supplementary, order-neutral; no extra Speed, gauge or separate turn). A normal, non-skipped turn = exactly one chosen Main Action (required) and at most one Quick Action (optional), **in either order**; both categories are selectable from the start; each executed action consumes its slot for that normal turn; after the Main Action the player may use the Quick Action or end the turn; the turn ends by itself when both slots are used or no legal Quick Action remains; it cannot end before the Main Action. Throughout this specification, "bonus action", "Bonus/Low" and "bonus opportunity" (e.g. Power Sip) mean the Quick Action / Quick slot. Costs, cooldowns, loadout slots and coefficients are unchanged (D-046).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-050 · D-051]** **Mandatory End Turn (supersedes D-046's automatic turn end):** after the Main Action the turn waits for an explicit End Turn, even when both slots are used, Energy is 0 or no Quick Action is equipped/legal; End Turn is refused before the Main Action; AI and auto-play submit it themselves; no simulated time passes while waiting (D-050). An ordinary Taunt may be satisfied and consumed by an eligible single-target offensive Quick Action in either order; stronger Taunt variants that forbid Quick Actions are a deferred design possibility (D-051).
<!-- v1.1 amendment end -->

### Chain Capacity (signature gameplay mechanic)

One causal root has **two independent team budgets**. A chosen action or declared independent scheduled activation starts a root. All immediate descendants (including counters, reflection, copied effects and granted attacks/extra turns) retain its ID and both budgets. Each extra automatic activation pays its owner's side before execution; direct action components, ordinary scheduled tick packets, static modifiers and bookkeeping are free. Every additional triggerable automatic packet pays, even if called a modifier. One defined multi-effect packet may be a single activation; separate per-hit or per-recipient reactions pay separately. Each activation costs at least 1 after discounts. No capacity reset by actor/target change, copying, extra action, defeat or revival. Snapshot base capacity and finite extension reserves at root start; extensions cannot increase cumulative spend beyond the absolute ceiling. One team's exhaustion does not stop the other team's affordable reactions. Log skip reasons. At zero, eligible finite Second Wind reserve may release; otherwise own unaffordable reactions stop. No blanket once-per-root trigger ban: specific limits exist only where explicitly authored or required to define eligibility. This intentionally supports repeated legitimate reaction cycles. Root ends when all eligible work is resolved or skipped. Independent future scheduled roots are legal only at declared boundaries; cross-root feedback and scheduler starvation require separate tests.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-003 · D-011 · D-018]** Every scheduled effect-instance activation and every global recovery boundary opens its own root (D-003). Truly no-effect reactions are skipped without spending (D-011). **Second Wind changed:** reserves release when the remaining budget is insufficient for an otherwise eligible reaction, not only at exactly zero (D-018).
<!-- v1.1 amendment end -->

Starting capacity can grow through future village training, rarity, team choices and specialized passives. P0 uses configured team development bonus; no automatic per-actor base capacity. Direct non-chain builds should remain attractive. Show both teams' capacity and chain length during active chains, inspect reserves and explain end reasons separately. Early activations readable; progressively accelerate after 3 and 10 reactions as P0 UI seed (Balatro-inspired pacing), compress repeated animations, provide fast/skip-to-summary and full event log. No animation behavior may alter results or RNG sequence. Technical emergency stop is a defect investigation, not a normal chain mechanic or game loss.

## 4. P0 mechanics and test profiles

P0 is a **provisional** numeric baseline. All eligible abilities trained, no gear/variants; matched base stats across rarities so mechanical progression can be isolated. Profile overrides must be explicit, versioned and recorded with every run. Do not use any number here as release balance.

| Profile | Starting setup |
| --- | --- |
| P0 matched identity | HP 600, Attack 100, Defense 100, Speed 100. Same base stats for all rarities to isolate mechanics. All eligible abilities trained. No gear or variants. |
| P1 differentiated | Vary Attack/Defense/HP/Speed by ±25% individually and in combinations; keep matched total stat budgets initially. |
| P2 progression | Compare Common through Legendary with slots, inheritance and specialization gates; then experiment with stat growth separately. |
| P3 asymmetric | 3 vs 1 boss (HP ×4 as a seed), 3 vs 15 weak foes (HP ×0.25, Attack ×0.35); 5 vs 10 and reinforcements. Adjust intentionally, not hidden adaptive scaling. |

Base stat growth, training prices, rarity promotion economy, enemy AI difficulty and encounter rewards remain separate design work. P0 deliberately does not pretend to model village progression.

### 4.1 Scheduler and actions

| Parameter | P0 initial rule |
| --- | --- |
| Clock & gauge | Gauge threshold 100; rate = effective Speed / 100 gauge units per simulated time unit. Speed 100 acts every 100 time units; gauge starts at 0. Advance to earliest pending event. Never use wall-clock time. |
| Turn boundary | At scheduled normal turn, subtract 100 gauge, retain excess; bonus then main, each chosen action has its own root unless granted by an existing root. No time passes during either. End turn after main; no voluntary repeated bonus. |
| Global recovery | At t = 100, 200, … each living actor gains 1 Energy (direct scheduled recovery, no action). Timed statuses first tick one full 100-unit interval after application; reapplication refreshes expiry, not next tick. |
| Tie order | At same timestamp: scheduled ticks/recovery in stable effect/actor order, then expiries, then ready normal turns in stable actor ID order. Each root resolves before next independent event; re-evaluate after deaths/gauge changes. |
| Timeline modifiers | Haste +25% rate; Chill −25%; add rate modifiers, clamp effective rate ≥10% of base unless Freeze. Advance/Delay normally ±25 gauge; clamp progress to [0,100] on external changes; no banking multiple free turns. |
| Controls | Stun consumes next normal turn (gauge spent); Freeze pauses gauge for 100 time units; Silence blocks non-basic main/bonus actives for 100. Taunt forces next eligible single-target offensive choice to caster if alive. AoE unaffected. |
| Extra actions | Explicitly granted automatic attacks/extra turns keep root ID and spend capacity on grant. No duplicate grant cost for the action itself; any new reactions pay. Granted extra turn: main only, no free gauge reset, no normal-turn recovery. |
| Costs | Main/Low 2 Energy; Main/Med 3; Main/High 5; Bonus/Low 1. Start Energy 4/10. Basic attack: 0.8A Physical, free, grants 2 Energy when chosen; called basic attack grants none. Energy changes clamp [0,max]. |
| Cooldowns | Low and medium 0; high 200 time units from use; bonus 100. Basic never locked by cooldown. Invalid action/target does not spend. Show cooldown in time units/tick equivalents. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-035]** **Tie order changed:** ready normal turns at the same timestamp are no longer ordered by actor ID across sides. Initial side priority from the seed ("tiebreak" stream), alternating per contested timestamp; contested batches interleave the sides (A1 → B1 → A2 → B2, next time B1 → A1 → B2 → A2); stable order within each side; timers/ticks/expiries still first; gauges and turn frequency unchanged (D-035).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-053]** **Tie priority changed again (supersedes the D-035 alternation):** at every timestamp where both teams have ready normal turns, one seeded 50/50 draw from the dedicated "tiebreak" stream decides which team goes first (stable order and interleaving unchanged; one draw per contested timestamp; follow-up batches reuse it; uncontested timestamps and extra/called actions draw nothing). Only priority is random, never Speed or gauge. The timeline forecast shows the same draws without consuming them (D-053).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-001 · D-002 · D-007]** Energy starts at 4, max 10 (D-001). Time = integers in 1/1000 units, integer gauge, overshoot retained, ready times rounded up (D-002). Stun non-stacking; Freeze refreshes to 100, never adds (D-007).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-046]** **Turn boundary changed:** "bonus then main … End turn after main" is superseded: after the turn-start root the Main Action and the optional Quick Action may come in either order; each chosen action still has its own root; no time passes between them; the turn ends after both slots are used, after End Turn (only once the Main Action is done), or automatically when no legal Quick Action remains. Silence blocks non-basic Main and Quick Actions (D-046).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-050]** **Turn boundary, completion:** "the turn ends after both slots are used … or automatically when no legal Quick Action remains" is superseded: the turn ends only through End Turn, available once the Main Action has resolved (D-050).
<!-- v1.1 amendment end -->

No gameplay Speed cap in P0. Test high Speed and starvation before adding diminishing returns. If all actors cannot act, advance to the next finite timer; if no legal future event exists, report stalemate. Scheduler must not manufacture independent roots from immediate descendants.

### 4.2 Damage, healing, protection, statuses

A = current Attack; D = current Defense; H = target max HP unless stated; coefficients are raw before mitigation. Default per-hit critical chance 10%, multiplier 1.5; direct accuracy 100%, evasion 0 unless modified. Hit chance = clamp(accuracy − evasion, 5%, 100%); reliable hit exceptions explicit. Crits only on direct hits unless explicitly stated.

| Mechanic | P0 rule |
| --- | --- |
| Direct damage | Raw = authored coefficient × A or D; apply outgoing and incoming multipliers then effective defense: raw × 200/(200 + effective D). Penetration reduces D by stated fraction. Round to integer once per damage packet, min 1 for positive eligible damage. No crit on status, reflection or recoil. |
| Order | Validate target → intercept → accuracy → crit → modifiers/defense → Guard/resistance → Barrier (eligible direct hit) → Shield → HP. Reflection uses actual HP loss; recoil is self-sourced and uses ordinary mitigation unless named otherwise. No damage/absorption event for zero actual change; hit and overheal events remain distinct. |
| Healing | Raw × healing-done × healing-received modifiers, rounded. Actual = min(missing HP, modified heal); excess = remaining positive amount. Decay reduces raw before split. HP cannot exceed max. |
| Protection | Shield points add up to 100% max HP; 300-unit lifetime per grant, oldest consumed first. Incoming blocked = min(damage, shield points / consumption multiplier); consume the corresponding shield points. Expiry is not break. Barrier cap 2 charges, lasts 200; one charge blocks entire eligible hit. Guard −25% direct damage, 200 duration; no stacking identical buffs. |
| Burn / Poison | Burn 0.25A Fire per tick ×3; refresh strongest potency + duration. Poison 0.10A Toxic per stack ×4, add stacks to shared duration, cap 20; retain per-stack source potency. Status damage uses ordinary Defense but cannot crit. |
| Bleed / Shock | Bleed wound pool add 0.35A by default; tick raw pool then halve (floor; remove at 0), max pool 3H. Shock 3 × 0.08A Electric pulses per tick ×3; stronger pulse packet refresh; max 12 pulses per activation. |
| Corrosion / Decay | Corrosion 200 units: shield consumption ×1.25, Mechanical unshielded outgoing damage ×0.85. Decay 200: healing received ×0.70. Refresh; no stacks. |
| Buffs / marks | Strength/Fortification +25% A/D; Precision +15 percentage points accuracy; Focus +15 pp crit; Evasion +20 pp; Vulnerability +20% incoming damage; Exposure +20% status potency. Default duration 200; Hunt/Target 300, owner-attributed, refresh same mark. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-034]** Provisional 4A direct-damage formula (exact integer evaluation, round half up once, min 1; hit chance clamp 5–100 %; crit per successful direct hit) in D-034; not permanent balance; reviewed at the 4B gate.
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-005 · D-008 · D-009 · D-010]** Ticking durations = ticks × 100: Burn/Regen/Shock 300, Poison 400, final tick before expiry; non-ticking default 200 (D-005). Incoming multipliers multiply, penetration adds (cap 100 %), crit after accuracy before defense, Strength changes A once, flat additions separate (D-008). Round half up once per packet; largest-remainder allocation (D-009). Weaker Burn keeps stronger source/potency, duration max(remaining,new); new Poison stacks refresh to 400; reapplication never resets the next tick (D-010).
<!-- v1.1 amendment end -->

Resistance to a damage type = −20% incoming for 200 unless overridden. Empowerment = +0.30A on next direct attack (one attack action; first successful hit), expires after 200. Regeneration = 0.25A heal each tick ×3. Timed buff magnitude uses strongest live application; no hidden stacks. Snapshot status potency on application, retain through copy/transfer unless explicit changes.

### 4.3 Effect semantics and reusable vocabulary

The active P0 damage types are Physical, Fire, Frost, Electric, Toxic, Sonic, Radiant, Arcane; they are not family labels, and damage never automatically applies a corresponding status. Direct damage may scale from A, D, HP or a named resource. Distinguish one chosen attack/action from multiple hits, multiple damage components and non-hit pulses. Defense mitigation is ordinary unless an explicit ability exception states otherwise. No generic true damage/execute/parry/invulnerability/last-stand implementation merely because older vocabulary brainstormed them.

| Effect or operation | Meaning |
| --- | --- |
| Burn | Sustained nonstacking damage; refresh stronger potency and duration; extension adds time. |
| Poison | Multiple source-attributed stacks and shared duration; per-stack potency. |
| Bleed | Diminishing wound pool, global activation, no punishment per normal action. |
| Shock | Several separate Electric damage events per scheduled activation, not direct hit events. No implicit pulse stacking. |
| Corrosion | Increases shield-point consumption; original Mechanical unshielded outgoing penalty. Original Artifact shield penalty specified in package. |
| Decay | Reduces actual healing before actual/excess split; prevented healing is not excess. |
| Chill / Haste / Freeze | Rate decrease/increase / paused gauge; not status tick or cooldown speed. |
| Stun / Silence / Taunt | Stun consumes a normal turn; Silence restricts nonbasic actives; Taunt redirects eligible offensive targeting, not true AoE. |
| Shield / Barrier / Guard | HP-like pool / direct hit charge / direct damage reduction. Shield absorption, expiry and break are distinct; not HP loss. |
| Interception / reflection / recoil | Change recipient before damage / paid return packet to attacker / self-inflicted damage. |
| Regeneration / lifesteal / direct heal | Timed recovery / recovery based on eligible actual HP damage / immediate recovery. Actual HP gain and excess separate; no HP above max. |
| Empowerment | Next eligible direct attack bonus; consumed once, not every hit. |
| Hunt / Target | Owner-attributed marks; either counts as marked unless explicitly narrower. |
| Link Circuit | Timed pair relationship, one pair per caster; separate from generic marks. |
| Apply / extend / refresh | Create effect; increase remaining duration; renew duration without resetting next tick by default. |
| Spread / copy / transfer | Spread is copy to additional targets; copy retains original and assigns copier ownership; transfer moves original, retains ownership. |
| Consume / cleanse / dispel | Remove effect to fuel an ability / remove harmful / remove beneficial. Distinguish removal reason from natural expiry. |
| Detonate / convert | Consume finite remaining raw damage budget; release specified portion or replace with another finite status. No arbitrary Burn stacks. |
| Advance / Delay / gauge lock | Change existing gauge progress / protect from specified delays; distinct from rate. |
| Resource transfer / gain / spend / conversion | Conserve transferred units, generate positive actual gain events, spend actual units and apply named conversions. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-032]** Attack attempt ≠ successful hit ≠ actual HP damage: an action with a direct offensive damage component is an attack even if it misses or deals no HP damage; each trigger respects its explicitly authored condition (D-032).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-015 · D-017]** Generic "marked" = any owner's Hunt or Target unless ownership/name restricted (D-015). Attack = chosen or called action with direct-hit enemy damage, basic included; called attack ≠ chosen main action (D-017).
<!-- v1.1 amendment end -->

Energy is universal; optional Charge, Momentum (not gauge progress), Growth, Essence and Resonance are enabled by eligible learned uses or grants; don't create irrelevant bars. Combo is a possible sequence counter, not a P0 resource or mandatory implementation. Other candidate operations (revival, broad immunity, positioning/adjacency, extra resources, interrupt/channel, generic aura systems, stored damage, parry, new marks Seed/Echo/Catalyst/Bounty, inversion, dice, etc.) are not in the initial required roster unless explicitly used by a named ability or a lab-only fixture. Do not build unused vocabulary simply because it appeared in an earlier reference.

### 4.4 Chain, resources, events and technical limits

| Parameter | P0 initial rule |
| --- | --- |
| Team capacity | Base 8 per side per root, plus team development bonus 0–8 in P0 scenarios (not per combatant). No extra base for swarms. At root start clamp starting budget to absolute cap. Each side spends its own amount. |
| Ceiling and reserves | Max total spend 32 per side per root (test 16/32/64). Reserve Second Wind +3 per eligible living Intelligent, snapshot per owner and cap combined base + reserves at 32 in stable owner order. Release at zero only if owner alive; consumed allowance never refills. |
| Costs | Default reaction 1; called attack, repeat routine or reaction targeting >1 recipient costs 2. Each separate activation per hit/recipient costs separately. Optimized discount 1 once/root, Neural Efficiency −1 for own reactions, Predictive Routing −1 once; floor 1. No generic free reactive packets. |
| Queues | Resolve parent packet fully (targets in stable order), enqueue eligible reactions in event order then priority/owner/definition ID; FIFO. Snapshot event payload, recheck owner/target alive, eligibility and cost at execution. Unaffordable reaction is logged and skipped, not silently retried. At zero release eligible reserve before evaluating next cost. |
| Separate exhaustion | One side at zero does not terminate other side. Root completes when queue drains (or battle outcome resolves). All extra actions and finishers preserve chain ID. New independent scheduled roots only at their declared boundary. |
| Optional resources | Charge, Momentum, Growth, Essence, Resonance each 0–6, start 0; overflow lost unless explicit modifier. Positive actual gain emits event; zero does not. Transfer consumes actual source and grants up to recipient room; no duplicated value. Default spend up to 3, unless all/partial explicitly named. |
| Modifiers / composition | Apply transformations before additive bonuses, then multipliers; same named static trait once per owner, distinct ones compose in stable definition order. Two specializations both apply when eligible; do not recursively transform transformed effects unless explicitly named. |
| Technical limits | Separate emergency limit: 10,000 events/root, 100,000 roots/battle, 50,000 simulated time units/battle; log seed/state and report unresolved rather than win/lose. These are lab stop conditions, not gameplay caps. Check monotonic clock and finite scheduling. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-003 · D-011 · D-018 · D-019]** Queues/ceiling: per-activation roots (D-003); no-op skip (D-011); Second Wind releases when insufficient, in stable owner order, bookkeeping only, never beyond the ceiling (D-018); discounts: Neural Efficiency → Predictive Routing → Optimized, min 1, consumed only when they lowered the paid cost (D-019).
<!-- v1.1 amendment end -->

With cap 32 and minimum cost 1, total additional paid activations across both sides ≤64 per root; event fan-out can exceed 64. Use bounded packet targets/repeats. Check delayed-event loops separately. Speed up animation after 3 reactions, more after 10; skip to summary preserves full log and RNG sequence.

### 4.5 Other shared edge rules

| Topic | Default for P0 |
| --- | --- |
| Status operations | Copy assigns ownership to copier, chosen potency and remaining duration; transfer preserves original source and moves effect (75% potency and duration unless stated). Duration minimum 1 unit, stack minimum 1 for successful copy. Extend adds stated time; consume removes status and emits one removal per effect. Cleanse/dispel choose oldest eligible effect unless selected; Poison cleanse removes full stack pool. |
| Detonation / conversion | Remaining raw damage = future scheduled ticks × current raw potency (Bleed decays each tick; Shock sums pulses). Count only actual remaining scheduled ticks; calculate finite Bleed decay until zero. Detonate removes original then resolves raw converted damage. Convert uses 60% budget distributed across defined ticks; converted Bleed decay and Shock pulses normalized to that total. |
| Damage and shield events | Positive HP loss emits damage dealt/received, even from status or reaction; shield loss is separate. Absorbed amount = incoming damage prevented, not shield points consumed. Reflection is a paid reaction; reflected HP damage may trigger eligible effects, not direct-hit effects. One attack event per attack (chosen or called), one hit per successful direct impact. Hit-linked status effects require a successful hit; standalone effects do not roll accuracy. |
| Source and targets | Resolve choice targets at action start, recheck alive on each effect; skip invalid without free retarget unless explicitly stated. All team includes self; ally excludes self unless named. Default random eligible target seeded; lowest HP uses percentage then stable ID. Default splash/spread up to 2 distinct additional targets. |
| Effects and priority | If unnamed duration use 200; short/brief =100, extend +100; minor/small raw 0.25A, ordinary 0.6A heal/shield, base attack 1.4A, heavy 2.0A. Default resource gain 1; spend up to 3. Primary-only thematic weakness uses original identity only. |
| Effect stacking | Independent shield grants have expiry; named buffs use strongest live instance, same owner refreshes, distinct owners remain tracked. Poison stack count caps 20, drop newest excess; Bleed wound pool cap 3H; Shock max pulses 12. Marks on same target can coexist by owner; any Hunt/Target satisfies marked condition. |
| Defeat & recovery | HP zero marks defeated immediately; queued actor cannot activate, target excluded. At root end if a side has no living actors, end battle (mutual defeat = draw). Revival only if explicitly granted; no baseline revival active. Restore HP after battle for P0; reset combat resources and timed effects. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-037]** Draw (mutual defeat) retained and tested through recoil in 4B; outstanding: full release-package isolation check and on-device determinism (D-037).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-038 · D-039 · D-040 · D-041 · D-042 · D-043 · D-044]** 4B gate: the ENGINE.md §7 P0 formula is approved as provisional (D-038). Poison copy/transfer carry the remaining duration and each stack's own potency (copy → copier owns, transfer → owners kept); joining a pool uses max(current, carried) expiry; zero added stacks = no refresh (D-039). Conversion splits floor(60 % of the remaining raw budget) exactly by largest remainder, no minimum potency; Poison/Bleed conversion waits for Alchemical in 4D (D-040). Reflection keeps the hit's authored type, ordinary Defense, one packet per HP-loss event (D-041). Empowerment survives a full miss (D-042). Newest Taunt replaces; follow-up batch and explicit roots retained (D-043). ENGINE.md §15 approved with conditions; shield edge cases verified (D-044).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-047 · D-048 · D-049]** Conversion merge (supersedes the D-040 floor-mean merge): a converted finite schedule merges by tick position on the existing instance's cadence, stronger packet kept, weaker lost, never extended at the old potency; no packets beyond a finite schedule (D-047). Copied/transferred Poison keeps each stack's own remaining duration; ordinary stacks keep their shared refresh; cohorts expire separately (supersedes D-039's max(current, carried)) (D-048). A partial Poison copy takes the newest stacks first; a capped recipient keeps the newest of a batch (D-049).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-057]** Functional status principle (2026-12-09): every active effect must still be able to perform its gameplay function. A finite (converted) Burn/Shock ends at its last positive packet; an exhausted effect is never kept, copied, transferred, extended, detonated or converted. A generic extension of a finite schedule is declined (no empty time, no potency fallback) until an authored rule defines extra packets. Conditional, protective, control and resource effects waiting for a valid trigger stay active; a zero intermediate packet before a positive one is not exhaustion (D-057).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-060 · D-061 · D-062]** Build 36 quickfix (2026-12-09): a conversion consumes its source and ADDS its whole finite raw budget to the destination Burn/Shock (aligned with its cadence; supersedes the D-047 strongest-packet merge); ordinary reapplication keeps strongest-wins for the ordinary component only; one tick stays one packet, attributed to its largest contributor (D-060). Periodic effects end right after their final functional tick — no tail after the last tick; each Poison cohort ends at its own last tick (D-061, Q12 closed). An explicit extension of a finite / mixed Burn/Shock adds whole ticks repeating its final remaining tick (D-062, supersedes the D-057 refusal).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-064 · D-065 · D-066]** Build 38 refinement (2026-12-09): every eligible positive damage / heal packet rolls ONE uniform integer multiplier within ±15 % (P0 provisional; profile `variance`, 0 = exact, no draw) from a dedicated RNG stream, inside the exact formula before the single final rounding; derived amounts, budgets, conversion, detonation, copy, transfer and extension never roll (D-064). Within one tick each contributing owner keeps its own packet (Shock: per owner per pulse position), one activation and one root (D-065, supersedes the D-060 largest-contributor attribution). Carried finite packets keep adding at the recipient (D-066). D-065 / D-066 await explicit owner confirmation.
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-068]** Build 39 (2026-12-10): the owner confirmed D-065 and D-066. Healing a percentage of missing HP is exact — no variance roll, no draw; healing modifiers, the cap and rounding apply as before (D-068).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-079 · D-080]** Option C cadence (2026-12-10, provisional P0 experiment): periodic effects activate every 50 units (half a Combat Cycle) with doubled tick counts, so ordinary durations (3 / 4 cycles) and authored potency per tick / pulse are unchanged; conversion spreads over 6 ticks; +1 cycle of extension adds 2 ticks. Bleed deals its whole pool every activation and halves after every second one (phase state; phase-aware remaining budget) (D-079, D-080).
<!-- v1.1 amendment end -->

Where a family package intentionally leaves a choice (such as selected status or resource), manual lab exposes it; AI uses a reproducible policy. These defaults are chosen for the first prototype, not implicit changes to hunting or permanent monster progression.

## 5. Reconciled event contracts and remaining interpretation decisions

These are planning-level clarifications, **not additional user-approved balance changes**. The user delegated reasonable prototype defaults, but Claude must flag ambiguities in its plan before implementing them. The original package descriptions and coefficients are retained below; the clarifications here supersede inconsistent shorthand. Prefer explicit rule data and deterministic fixtures over per-object exceptions.

### 5.1 Events, targeting and roots

Use stable battle-instance actor IDs (not object IDs; duplicate monsters are legal), stable definition IDs, effect instance IDs, action/attack/hit/packet IDs and root IDs. Every event records simulated time, originating actor, actual recipient, root/parent lineage, source category (chosen, called, scheduled, reactive, copied, transferred, reflected, recoil), effect owner and amounts before/after mitigation as applicable. Damage dealt/received are perspectives of one positive-HP-loss event, not two duplicate triggers of the same semantic event. Attack initiated/resolved and hit landed are distinct; an eligible direct hit may be blocked by Barrier/Shield yet still count as a landed hit; an effect requiring actual HP loss does not trigger on shield-only damage. A missed hit does not apply its linked status. A successful independent status application does not roll accuracy. Separate crit event per eligible direct hit; one crit roll per hit, not one per mixed-type component. Positive shield absorption is separate from HP loss. No events for zero actual resource gain or zero shield gain; overheal remains an explicit event even at full HP. Removal reason (expiry, cleanse, dispel, consume, break, replacement) must be tracked. Defeat snapshots marks and status provenance before removing effects, so Colonize and Opportunist can see the defeated target's eligibility; defeated actors may not activate pending reactions. Condition checks use event-time payload where the trigger describes what occurred, current state for live targets, affordability and explicitly current conditions. Never require a consumed/expired effect to still exist in order to process its recorded event.

Use a common event set: battle start/end; normal turn start/end; chosen/forced action used/resolved; attack initiated/resolved; hit, critical hit, avoided attack; positive HP damage; actual heal and overheal; shield gain/absorb/break/expiry; status apply/stack/activate/remove/expire; actual resource gain/spend/transfer; HP threshold crossing; defeat; roster/gauge changes; scheduled tick. Add events only as required. A reaction observes one event once per eligible owner/definition unless explicitly aggregated or limited. Both teams may react to the same event. One triggering packet resolves fully before FIFO reactions; stable event order, then explicit priority, actor ID and definition ID. Default priority equal. Log deterministic ordering rather than using JavaScript object iteration accidentally. The full queue and RNG state must be replayable.

A normal scheduled turn-start/turn-end event may have its own finite root when independent of a chosen action; each separately chosen bonus/main action has its own root. Any granted action inside an existing root retains it (even if player input is required). A granted extra turn is main-only and does not subtract the normal gauge or grant another ordinary bonus or normal-turn recovery. Called basic does not grant 2 Energy. A Stun-skipped normal turn consumes gauge and neither bonus nor main; proposed P0 turn-start event still occurs, but no chosen action. No time passes while resolving immediate roots. Schedule only explicit finite future activations; preserve causal provenance even when a declared later scheduled activation starts a new root. No resetting capacity by enqueueing immediate work as a new independent tick. Same-time events are processed one root at a time; invalidate stale queued events after deaths, expiry refreshes or gauge changes. Exact/fixed-point timing or another deterministic numerical representation must be specified and tested by Claude.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-036]** Basic attack Energy: +2 after the chosen basic attack resolves (hit, miss or crit), capped; called basics and Stun-skipped turns grant none; the gain belongs to the action root (D-036).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-004]** Approved: independent roots for turn-start, chosen bonus, chosen main and turn-end; Stun skips chosen actions, not turn-start/end passives; granted attacks/actions/extra turns and all their descendants (incl. phase events) stay in the originating root; paused roots keep budgets, queue and RNG state (D-004).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-046]** Roots unchanged in principle, order freed: turn-start → chosen Main and Quick Actions in either order (one root each, the next chosen action only after the previous root has fully resolved) → turn-end. Granted extra turns stay Main-only inside the granting root and never reset or reuse the normal turn's Main/Quick slots; called attacks and reactions consume no slot (D-046).
<!-- v1.1 amendment end -->

Second Wind release is **reserve bookkeeping**, not an extra paid reaction that requires positive capacity to release. Snapshot distinct eligible living Intelligent owners at root start, including inherited shared passive; multiple distinct owners can reserve +3 each within the ceiling. No new allowance from duplicate/copy/revival/join after root start. Release in stable owner order when own side has exactly zero, only if owner alive; release cannot itself emit a recursively rewarding resource event. If the remaining budget is positive but lower than the next reaction's cost, skip that reaction; do not release reserve early. Consume a discount only on a successfully paid activation where it changes cost. Base cost 2 for called attack/repeat routine/one triggered packet targeting multiple recipients; otherwise 1, minimum 1 after discounts. Do not charge a second time for the called action itself. At cap32, both teams together can execute at most 64 paid activations, not necessarily 64 individual events; lower with cost2. The technical stop remains separate and produces unresolved diagnostic outcome.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-031]** If released reserves still do not cover the reaction: skip it, keep the released capacity for later eligible reactions in the same root, consume no discount (D-031).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-018]** **Superseded part:** "when own side has exactly zero" and "do not release reserve early" are replaced: release when the remaining budget is insufficient for an otherwise eligible reaction, cost computed without consuming discounts; fixture 1 remaining, cost 2, reserve 3 → 2 remaining after the activation (D-018).
<!-- v1.1 amendment end -->

Targeting: all teammates/team includes self; selected ally excludes self unless explicitly allowed. Default living target eligibility; lowest HP percentage then stable ID. A selected target is validated before cost and rechecked when each effect resolves. Unless stated otherwise, no free retargeting. True all-target effects scale to all eligible actors, while named up-to-N and splash caps are literal. Use deterministic selection or seeded random choices only when explicitly required; preview legal choices. Each manually chosen multi-target option/consumed resource/status must be exposed in the lab. For transfers, move only min(requested, source availability, recipient free capacity), subtract and grant exactly that amount. Standalone generated resources may overflow only as specified. Taunt constrains eligible single-target offensive target selection, not AoE. For P0 propose 200-unit expiry as well as action-count consumption unless a named rule specifies otherwise; plan should confirm. Interception applies to one eligible direct single-target hit aimed at the protected ally, before hit/mitigation, not self-recoil or pulses; handle multiple interceptors by stable priority and prevent interception loops within one hit.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-012 · D-016]** Bodyguard interception: free redirect, finite charge, once per hit (D-012). Taunt: consumed by the next eligible offensive action or expires at 200 (D-016).
<!-- v1.1 amendment end -->

### 5.2 Timing and effect ownership

The P0 source says timed statuses first activate after a full 100-unit interval from application, while global recovery occurs at t=100,200,... . These are both simulated global-time schedules, not necessarily the same absolute phase. At t=100+application time the effect first ticks, if not expired; a duration shorter than the interval can expire without ticking. A final tick at the exact expiry timestamp resolves before expiry. Reapply/extend changes expiry without moving the next scheduled tick. Independent per-effect ticks and absolute global recovery must not depend on roster size or Speed. Deep Water uses absolute global boundaries; Photosynthesis is explicitly aggregated once per owner per global 100-unit window of actual Regen restoration (first qualifying positive restoration in that window, not per recipient), proposed to reconcile offset ticks with its one-per-tick limit. Pollinate/Cycle Completion fire only on natural expiry, not replacement/dispel. For Industrial, the numeric seed is authoritative: repeat the scheduled routine packet once during each eligible scheduled activation for 2 capacity, not create another future schedule. Redundant Drive adds one scheduled activation to finite routine duration. Check that refresh/replacement removes old scheduling records. Scheduled routine damage is a non-direct packet unless explicitly authored as a called attack, despite the informal use of “hits” in Set Routine. It emits HP-damage events but not direct-hit/crit events.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-005 · D-006 · D-013]** Durations per D-005. Set Routine first activates 100 after installation, then every 100 (D-006). Shield events: one absorption event per recipient per packet with per-grant breakdown; one break per exhausted grant (D-013).
<!-- v1.1 amendment end -->

Named buffs track instances by owner and use strongest applicable live instance; same owner refreshes, distinct owners tracked. Guard does not stack with itself. Shield pools have per-grant owner, amount, expiry, creation order; consume oldest first. Made for a Purpose applies to the specific shield grant made to another teammate; receiver Structural Integrity/Corrosion and eligible Guard are applied at damage resolution, not by changing the stored point count. For P0 use authored multiplier on consumed points; Made for a Purpose's +15% efficiency can be represented as consumption divided by 1.15 for that grant. Barrier prevents the eligible direct hit before Shield; no shield absorb event. Expiry is not break. Shield caps count stored points, not absorbed effective damage. Proposed P0: one logical absorption event per recipient per incoming damage packet, with per-grant absorption amounts and owner provenance in its payload; each individual grant exhausted by damage produces a break event identifying its owner. This avoids multiplying Reserve Cell or Conductive Return merely because one incoming packet consumes several grants. Source-specific break passives must explicitly choose per-grant or per-attack eligibility; confirm in plan. Report any proposed rounding/aggregation differences before implementing mixed shield grants.

Snapshot raw status potency at application (including eligible source/recipient application modifiers); copy/transfer preserve that snapshot scaled by specified ratios rather than reapplying the same application multiplier recursively. Current damage defense/Guard/resistance and current healing received modifiers still resolve at tick time as appropriate. For Burn/Shock stronger packet wins; propose preserving winning owner and potency on weaker refresh, with refresh not shortening remaining duration. Poison has shared duration with source-attributed stacks; Bleed single diminishing pool requires source attribution, not anonymous damage. For P0 propose aggregating same-source Poison stacks into one damage packet per source per activation; preserve Bleed source shares proportionately as the pool decays, with deterministic integer remainder allocation. Claude must present exact packet/rounding policy for these multi-source cases and test source-trigger fan-out. These are new interpretation choices, not verified behavior. Regenerative's extra Regen packet is explicitly additive to ordinary Regen (not suppressed by generic strongest-wins); schedule its two finite ticks separately. Copy/transfer can expire before their next tick; no free bonus tick to guarantee value. Remaining raw damage calculations include only actual scheduled ticks; Bleed halves until zero (or its explicit duration, if any). No fictional extra Burn stacks or zero-time repeated activation.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-009 · D-010]** Packet/rounding policy for multi-source statuses: round half up once per packet, deterministic largest-remainder source shares (D-009); reapplication rules (D-010).
<!-- v1.1 amendment end -->

### 5.3 Package-specific corrections and decisions to confirm

- **Charged and Intelligent:** broaden fantasy to match approved catalogue assignments; no forced reclassification or extra gameplay power just because the group population changed. The 17-object roster is fixed for this baseline.
- **Force Bolt:** original Elemental group supplies authored default (Light/Flowing Physical, Hot/Volatile Fire, Cold Frost, Radiant Radiant, Resonant Sonic, Arcane Arcane). P0 proposed interpretation: if acquired Elemental family has no acquired group, use Physical fallback; if its group is acquired, use that group's authored default. Confirm mapping in plan. Infuse allows selected damage type; Inscribe uses standard Physical Empowerment unless an explicit type is specified. Mixed damage types on one hit do not generate extra direct-hit events.
- **Brittle Ice:** only after direct HP damage to a Frozen target; use event-time frozen state, then dispel Freeze and apply paid Frost packet. Avoid accidental double hits if Barrier prevents HP damage. **Deep Freeze:** named behavior takes precedence: Chilled branch consumes Chill and applies Freeze, otherwise 1.4A Frost and Chill. Confirm whether Freeze branch also deals damage; source description implies no direct damage there. P0 use no direct damage in Freeze branch pending review.
- **Wildfire:** numeric fallback applies standard Burn if no Burn; otherwise extends and copies. **Catalyst Burst / Alchemical:** retain authored base hit if applicable; converted portion becomes finite new status, not both detonation damage and converted status. Catalytic triggers on actual detonation, not mere conversion. Choice of converted status and targeting must be explicit. Catalyst Burst 60% and Detonation 50% are distinct coefficients; Alchemical conversion uses its own 60% ratio as specified. Clarify if a specific ability would override that ratio before coding.
- **Predatory / Living Response:** Predatory is damage-derived healing and qualifies for own lifesteal modifier when below half HP. Actual heal and excess tracked separately; full-HP Predatory can create overheal. Source says Living Response stronger actual healing; apply the +25% to actual healing opportunity below half, without creating an additional standalone overheal event; specify exact split in plan. Symbiotic requires actual allied healing; Symbiotic Growth requires actual *Regeneration* healing, not every Symbiotic heal. Corrected misleading synergy example in Section 7.
- **High Capacity / Capacitive:** retained Charge is part of same chosen active, not a separate paid reaction. Define gross requested spend, net spent and retained amount explicitly; P0 proposed use gross chosen amount for discharge power and floor(gross/3) retention after spending (no recursive extra gain event solely for retention). Partial discharge shield is part of the active. Circuit Integrity overflow-to-Energy occurs only on own chosen active, +1 per excess Charge unit, clamped to Energy room; not an unlimited passive conversion. Confirm event representation in plan.
- **Expanded Vessel:** +2 Essence cap is operative. Original text additionally says Essence persists on shield expiry, but no generic Essence-loss-on-expiry rule exists. Do not invent such a loss for other monsters; this clause is a no-op in P0 unless later explicitly designed. **Collector:** source ambiguous about excess beyond useful storage. Proposed P0: count overflow shield points beyond shield cap and actual excess healing generated by own chosen active, using actual excess amounts; no double counting of a single amount within one Collector activation. Other distinct eligible passives may still react. Confirm with owner if implementation changes that meaning.
- **Thresholds / Taunt / Guard:** Stress Response is per actual downward 75/50/25% crossing, not every hit below threshold; healing above threshold allows future crossing. Reliable Core and Anchored both modify Guard only when eligible; do not stack named Guard instances. Taunt counter consumed only by eligible offensive choice. If actor dies, invalid forced target clears. Gauge lock protects from external delay, not natural gauge expenditure.
- **Specialization composition:** transform before bonuses, then multipliers; both eligible specializations can apply in stable definition order. Explicit packet source constraints remain (Proliferating does not self-copy copies; Relay permits both directions within capacity). Do not globally disable chains simply because one effect has a source restriction. Fortunate and Playful use ordinary crits, no dice subsystem. For multi-effect actions, Fortunate boosts first eligible secondary effect after qualifying main-action crit; otherwise paid Focus once per qualifying main action. Multiple critical hits must not add free repeated Focus unless explicitly authorized; confirm priority in plan.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-020 · D-022 · D-021]** Approved: Force Bolt mapping and Physical fallback; Deep Freeze's Freeze branch deals no damage (D-020). Living Response, Capacitive/High Capacity, Collector and Fortunate proposals approved (D-022). Resonant Relic waits for an owner-reviewed primaryEffect mapping of all 86 actives (D-021, milestone 4D).
<!-- v1.1 amendment end -->

### 5.4 Planning blockers to surface, not silent defaults

Before implementing a mechanic whose exact definition is unclear, record the proposed choice and test fixture. Outstanding examples include: integer rounding of fractional resource/spread/duration/threshold values and multi-source status packets; exact definition IDs and event priority; source modifier composition and shield rounding; remaining-status conversion normalization, copy/transfer duration truncation and Bleed source shares; full-HP/storage overflow semantics; optional resource activation on externally granted resource; called attack vs chosen attack source gates; turn-start and extra-turn root boundaries; control duration/stacking and repeated freeze; AI legal target choice and fallback. These are not new gameplay features. The design is intentionally sufficient for planning, but implementation is not authorized until Claude's conflict list and staged plan are reviewed.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-001 · D-002 · D-003 · D-004 · D-005 · D-006 · D-007 · D-008 · D-009 · D-010 · D-011 · D-012 · D-013 · D-014 · D-015 · D-016 · D-017 · D-018 · D-019 · D-020 · D-021 · D-022 · D-023 · D-024 · D-025]** The planning blockers listed here are resolved for P0 by D-001…D-025; the exact damage formula (D-008) and multi-source packet policy (D-009) are written down and owner-reviewed at the 4B gate.
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
### 5.5 Approved interpretations (v1.1, 2026-12-08)

Owner-approved in Response v1.2; full rules and verbatim answers in `docs/pve/DECISIONS.md`.

| ID | Decision |
| --- | --- |
| D-001 | P0 Energy: start 4, maximum 10 |
| D-002 | Integer fixed-point simulated time |
| D-003 | One root per scheduled effect activation; one per global recovery boundary |
| D-004 | Roots for turn phases; descendants never get a new budget |
| D-005 | Durations of ticking statuses = tick count × 100 |
| D-006 | Set Routine: first activation 100 after installation |
| D-007 | Stun does not stack; Freeze refreshes |
| D-008 | Modifier composition |
| D-009 | Rounding |
| D-010 | Reapplication of statuses and buffs |
| D-011 | No-op reactions are skipped without spending |
| D-012 | Bodyguard interception is a free redirect |
| D-013 | Shield absorption and break events |
| D-014 | Anchored ×1.25 relative; primary-Artifact Corrosion ×1.35 replaces ×1.25 |
| D-015 | Generic "marked" = any owner's Hunt or Target |
| D-016 | Taunt: consumed or expires at 200 |
| D-017 | What counts as an attack |
| D-018 | Second Wind: release when the budget is insufficient (CHANGED RULE) |
| D-019 | Discount order |
| D-020 | Force Bolt mapping; Deep Freeze Freeze branch has no damage |
| D-021 | primaryEffect mapping for all 86 actives (owner review before Resonant Relic) |
| D-022 | Living Response, Capacitive/High Capacity, Collector, Fortunate |
| D-023 | Nectar uses A and healing-done modifiers |
| D-024 | Opportunist excludes own kills |
| D-025 | Lab export: clipboard first |
| D-026 | Post-capture PvE identity boundary |
| D-027 | Technical and test requirements for the engine and lab |
| D-028 | Milestone order and gates |
| D-029 | Canonical object ids for PvE identity |
| D-030 | Village Laboratory paused, not abandoned |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-08: Phase 4.0b acceptance)

| ID | Decision |
| --- | --- |
| D-031 | Second Wind: released capacity is kept when the reaction stays unaffordable (clarifies D-018) |
| D-032 | Attack attempt vs successful hit vs actual damage (clarifies D-017) |
| D-033 | Legacy object ids: deferred to Phase 6; provenance may be unrecoverable (refines D-029) |
| D-034 | Provisional direct-damage formula for 4A (not permanent balance) |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-08: Phase 4A acceptance)

| ID | Decision |
| --- | --- |
| D-035 | Neutral turn-order tie-breaking (replaces permanent team-A priority) |
| D-036 | Basic attack Energy timing approved |
| D-037 | Draw retained; integer arithmetic and RNG streams retained; outstanding verifications |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-08: Phase 4B acceptance)

| ID | Decision |
| --- | --- |
| D-038 | P0 damage formula and modifier composition approved (provisional) |
| D-039 | Poison copy/transfer carry the remaining duration and the individual stacks; capped reapplication adds nothing |
| D-040 | Conversion keeps its finite raw budget exactly; conversion into Poison/Bleed deferred to Alchemical (4D) |
| D-041 | Reflection keeps the received damage type, ordinary Defense; mixed-type hits reflect once |
| D-042 | Empowerment retained after a full miss; consumed on the first successful eligible direct hit |
| D-043 | Newest Taunt replaces; same-timestamp follow-up batch approved; explicit recovery/expiry roots retained |
| D-044 | ENGINE.md §15 interpretations reviewed (4B) |
| D-045 | Phase 4E-1 early playable phone Combat Laboratory; presentation rules; deferred items |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-08: Phase 4E-1 revision after phone testing)

| ID | Decision |
| --- | --- |
| D-046 | Quick Action terminology and flexible Main/Quick order (supersedes bonus-before-main) |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-09: Phase 4E-1 consolidated revision after the build-34 phone test)

| ID | Decision |
| --- | --- |
| D-047 | Finite, budget-aware merge of converted Burn/Shock (Q8; supersedes the D-040 floor-mean merge) |
| D-048 | Copied/transferred Poison keeps its own remaining duration (Q9; supersedes the D-039 shared max) |
| D-049 | Newest Poison stacks first (Q10) |
| D-050 | Mandatory End Turn (supersedes the D-046 automatic turn end) |
| D-051 | Ordinary Taunt may be satisfied by a Quick Action (Q11); stronger Taunt variants deferred |
| D-052 | Effective combat stats and readable effects in the lab |
| D-053 | Seeded 50/50 team priority per contested timestamp (supersedes the D-035 alternation) |
| D-054 | Turn separation and slower playback in the lab (provisional presentation) |
| D-055 | Hold-to-read information windows |
| D-056 | Timeline grouped by timestamp |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-09: 4E-1 corrections and the limited Visual Combat Laboratory v1 after the build-35 phone test)

| ID | Decision |
| --- | --- |
| D-057 | Functional status principle: exhausted effects never linger or recreate damage; generic extension of a finite schedule declined |
| D-058 | Complete, self-contained ability and effect explanations from the actual definitions and profile |
| D-059 | Limited developer-only Battle View (4E-1V) on the same engine; generic actor visuals separate from SnapMon catalogue identity |

Product direction recorded with D-059 is NOT a decision: most future PvE opponents may be distinct non-SnapMon creatures; a painted / paper-cutout look is being considered but not selected; PvE structure is undecided.

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-09: Build 36 targeted quickfix after a partial Build 36 playtest)

| ID | Decision |
| --- | --- |
| D-060 | Additive, budget-preserving conversion (supersedes the D-047 strongest-packet merge where it discarded converted damage) |
| D-061 | Periodic effects end after their final functional tick (Q12 closed) |
| D-062 | Finite-effect extension option C: added ticks repeat the final remaining tick (supersedes the D-057 refusal) |
| D-063 | V01: transient over-sprite feedback readable 1 s, fade 1 s (Battle View presentation) |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-09: Build 38 targeted combat refinement after a partial Build 38 playtest)

| ID | Decision |
| --- | --- |
| D-064 | Universal damage and healing variance, ±15 % provisional default (one roll per eligible packet, dedicated stream) |
| D-065 | One packet per owner within a shared tick (supersedes the D-060 largest-contributor attribution) — confirmation pending |
| D-066 | Carried finite packets keep adding at the recipient (D-060 additivity retained) — confirmation pending |
| D-067 | V02: successive hits of one attack are separate impacts ~700 ms apart (Battle View presentation) |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-10: Build 39 combat UI, tooltip and combat-cycle refinement, owner-approved)

| ID | Decision |
| --- | --- |
| D-068 | D-065 / D-066 confirmed; missing-HP healing exact (D-064 adjustment) |
| D-069 | V03–V05: target first, prepare, execute (both views) |
| D-070 | V08: exact inspection from a read-only projection of the displayed position |
| D-071 | V06, V07, V09: concise tooltips, Combat Help, three-layer information philosophy |
| D-072 | Provisional potency tiers for periodic effects (presentation only) |
| D-073 | Combat Cycles: one cycle = 100 simulated time units (player-facing time language) |
| D-074 | V10–V11: cooldown bar and pinned turn strip with cycle boundaries |
| D-075 | Permanent player-experience principles for tactical combat UI |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-10: Build 42 follow-up, owner-approved)

| ID | Decision |
| --- | --- |
| D-076 | Build 42 phone test passed (owner-reported); Build 39 UI refinement accepted |
| D-077 | Enemy AI architecture and tactical difficulty — future pillar (approved direction, not implemented) |
| D-078 | Locked-In intentions — one revealed, committed enemy plan (approved concept, design later) |
| D-079 | Option C periodic-effect cadence: activations every half-cycle (provisional P0 experiment) |
| D-080 | Bleed: full pool every half-cycle, halving after every second activation (phase carry for review) |

<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-11: milestone closure, owner-approved)

| ID | Decision |
| --- | --- |
| D-081 | 4E-1 / 4E-1V accepted and closed; Option C baseline accepted; Build 43 combat-development recovery milestone |

> **[v1.1 · D-081]** Phase 4E-1 / 4E-1V closed (2026-12-11): the interactive and visual laboratories are accepted with the Option C cadence as the current provisional P0 baseline (not release balance); the D-080 Bleed phase-carry choices stay provisional. Next eligible stage: 4C, which needs its own authorization (D-081).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
#### 5.5 (continued, 2026-12-11: Phase 4C authorization, owner-approved)

| ID | Decision |
| --- | --- |
| D-082 | Phase 4C authorized: 4C-A infrastructure (A1…A7) and cap experiments, then an owner cap checkpoint; R1–R14 = provisional 4C design contract |
| D-083 | Q1–Q16 adjudicated; the exact Chain Signal packet (Q2) and Detonation sequencing (Q13) are reported at the 4C-A checkpoint |
| D-084 | Caps: evidence-led; normal P0 limits unchanged until the 4C-A cap checkpoint; explicit overflow; final limits open |

> **[v1.1 · D-082 · D-083 · D-084]** Phase 4C (2026-12-11): 4C-A1…A7 (shared infrastructure) and bounded cap experiments are authorized, then STOP for the owner's cap choice and the authorization of 4C-B / 4C-C (D-082). Q1–Q16 are settled except the items D-083 leaves open; cap values stay as in P0 until the checkpoint (D-084).
<!-- v1.1 amendment end -->

## 6. Complete family, group and specialization registry

Every family has 2 starter actives + 1 advanced active + 1 shared passive + 1 primary-exclusive trait. Every group has 1 starter active + 1 advanced active + 1 shared passive + 1 primary-exclusive trait. Total 86 actives, 40 shared passives, 40 primary traits, 30 specialization choices. Advanced is a separately learned ability, not an upgrade to a starter. Main/Low = 2 Energy; Main/Med = 3; Main/High = 5; Bonus/Low = 1. Main action and bonus opportunity are distinct. All numerical coefficients below are P0 seeds; A/D/H notation and shared contracts in Sections 4–5. Names and effects are retained from Draft 2 except clearly marked corrections. Group thematic notes are not assignment rules.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-082 · D-083]** **Phase 4C contract (2026-12-11).** This section stays the authored source of names, effects and P0 seeds; where D-082 / D-083 change a rule or a seed, the change wins and is marked after the family's P0 table. Every definition has a stable namespaced id (`<family>.family.<slug>`, `<family>.<group>.<slug>`; primary traits `….trait.<slug>`) recorded with its verbatim text and seed in `content/pve/registry/registry-4c.json` (metadata and crosswalk only until 4C-B implements the behaviour; `docs/pve/4C_CROSSWALK.md`). "Bonus/Low" is the Quick Action (D-046, 1 Energy). Unspecified additional targets default to the lowest HP % eligible others, distinct, stable tie (R13). Hit-delivered effects need a landed hit (Barrier / shield prevention still counts as landed); independent components roll no accuracy (R9). Primary traits and weaknesses come only from the original primary identity; shared actives / passives have full strength in either acquired branch (R11, R12). Copy / transfer / Relay follow an explicit per-kind eligibility matrix; numeric buffs scale magnitude and duration (R4); a transfer that the recipient cannot accept leaves the source unchanged (R5).
<!-- v1.1 amendment end -->

## 6.1 Organic

### Family foundation

Instinct, appetite and adaptation. Flexible physical offense and self-sustain; turns wounds, recovery and enemy targeting into opportunities.

- **Primary-only family trait:** Living Response — gain more actual healing from self-generated lifesteal while below half HP; only original Organic identity receives this modifier.

- **Thematic weakness:** Candidate: slightly larger Bleed wound pool on application; no blanket Toxic weakness.

#### Shared family abilities

| Ability / access | Proposed effect |
| --- | --- |
| Pounce · Main/Low | Deal Physical damage to one enemy; stronger if it is marked. |
| Recover · Main/Low | Heal self, or selected ally for a smaller amount; generate a small amount of Energy on actual healing. |
| Survival Surge · Main/High | Cleanse one harmful effect from self; heal based on missing HP, then strike one enemy. The strike scales with HP restored. |
| Opportunist · shared passive | When an ally defeats a marked enemy, heal self (if injured). |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-024]** Opportunist does not trigger on the owner's own kills (D-024).
<!-- v1.1 amendment end -->

### Specializations — choose one per acquired family

| Specialization | Mechanical transformation |
| --- | --- |
| Predatory | When you deal positive HP damage to a marked enemy, heal yourself for a fraction of that damage, even at full HP (excess healing is eligible). One reaction per damage event; works with Hunt or Target marks. |
| Metabolic | When using an active that consumes a status or resource, restore some Energy as part of that action; no Energy spent-to-Energy loop from passive triggers. |
| Symbiotic | When you actually heal an ally, create a smaller heal on the lowest-HP other ally (not original recipient). Chain-costed; works with Botanical heals. |
| Relentless | At low HP, your main attacks gain a missing-health damage component; recoil and risk builds gain a reason to remain injured. |
| Instinctive | After dodging a direct hit, advance your gauge once per avoided attack action; can pair with Light or Fast. |

### Group packages

#### Animal — Hunt marks, cooperative attacks and wounds

- **Starter:** Hunt Down · Main/Low: strike one enemy and apply Hunt mark.

- **Advanced:** Pack Tactics · Main/High: hit a marked target; call one eligible ally’s basic attack as a chain-costed reaction. If no mark, still hit normally.

- **Shared passive:** Blood Trail: when your direct hit lands on a marked enemy, add a small Bleed wound.

- **Primary only:** Apex Instinct: your direct attacks gain additional penetration against Hunt-marked enemies.

- **Synergy:** Precise marks and Volatile detonation; a pack does not require same-family allies.

#### Food

Consume effects for nourishment; fuel teammates.

- **Starter:** Snack Break · Main/Low: heal selected teammate, including self; cleanse one Decay application if present.

- **Advanced:** Feast · Main/High: consume up to a stated number of harmful stacks on selected ally, heal for each consumed; always provide a base heal.

- **Shared passive:** Digest: when you remove a harmful effect by an active, recover Energy (once per consumed effect, chain-costed).

- **Primary only:** Full Belly: first heal received above full HP in each independent root grants additional temporary Fortification as a triggered effect.

- **Synergy:** Containing stores excess healing; Nourishing increases the useful output.

#### Drink — Stimulation and Energy sharing

- **Starter:** Refresh · Main/Low: give selected ally Energy and a small heal.

- **Advanced:** Power Sip · Bonus/Low: consume one bonus opportunity; grant self Haste and Energy, with recovery smaller than an unrestricted repeated use would allow.

- **Shared passive:** Hydration: when a teammate gains actual Energy from your ability, extend its eligible Haste by a small amount; chain-costed.

- **Primary only:** High Octane: your Energy-generating active abilities grant a larger amount to others (not self).

- **Synergy:** Charged converts Energy pressure into stored power; Fast exploits tempo.

#### Adaptive — Respond to adversity, change strategy

- **Starter:** Adapt · Main/Low: choose to gain resistance to the last damage type received, or Guard if none.

- **Advanced:** Reconfigure · Main/Med: remove one harmful effect from self; choose a temporary Attack or Defense buff.

- **Shared passive:** Rapid Adjustment: when hit by a different direct damage type than the previous hit, gain a short Guard buff.

- **Primary only:** Plasticity: your temporary type resistance from Adapt lasts longer and can retain two distinct types rather than one.

- **Synergy:** Durable stabilizes a tank; Arcane conversion makes flexible utility possible.

Review & testing: Distinguish actual HP restoration from overhealing. Predatory explicitly permits excess healing at full HP; Opportunist and Symbiotic require actual healing. Test recoil, marked/unmarked targets and full-HP loops.

### P0 coefficients

Read with the named descriptions immediately above. Magnitudes, target counts and durations are P0 seeds; costs follow action labels. Other status/timing rules follow Sections 4–5.

| Package | Active values / passive and primary-only seeds |
| --- | --- |
| Family | Pounce 1.4A (+25% marked); Recover 0.65A self / 0.45A other, +1 Energy on actual heal; Survival Surge heal 35% missing HP, strike 1.5A + 50% actual heal.; Opportunist heal 0.25A. Living Response +25% own lifesteal below 50% HP; Bleed application +15%. |
| Animal | Hunt Down 1.2A; Pack Tactics 1.8A + one called basic (2 capacity).; Blood Trail +0.35A wound; Apex Instinct +20% penetration vs Hunt. |
| Food | Snack Break 0.65A; Feast heal 0.45A + 0.15A per consumed harmful stack, up to 3; a nonstacking effect counts as 1.; Digest +1 Energy/effect; Full Belly Fortification 200. |
| Drink | Refresh +2 Energy and 0.25A heal; Power Sip +1 Energy and Haste 100.; Hydration +100 duration; High Octane +1 Energy to other recipients. |
| Adaptive | Adapt resistance 20% for 200 or Guard; Reconfigure Strength/Fortification 200.; Rapid Adjustment Guard 100; Plasticity +100 duration, up to 2 types. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-082 · D-083]** Organic (4C): primary Organic incoming Bleed application **+30 %** (was +15 %; R12, provisional). Pack Tactics calls one ally's basic attack only after its own hit LANDED on a target that was Hunt- or Target-marked before the hit; the ally is the other eligible living ally with the highest effective Attack (stable tie); Stunned / Frozen allies are not eligible, Silence allows the basic attack; 2 capacity paid by the caller, no retarget (R2, Q3). Feast consumes up to 3 harmful units: damaging statuses first, newest applied first (each Poison stack one unit; Burn / Bleed / Shock one each), then other harmful timed effects; Digest triggers once per removed instance (R3, Q10). Full Belly: one successful Fortification reaction per owner per root on overheal received; Rapid Adjustment compares the primary types of consecutive landed direct hits; Adapt resists the last damage type received or grants Guard, Plasticity keeps two distinct Adapt types (the third replaces the oldest) (R14). Living Response: a reusable lifesteal modifier hook, tested with a fixture-only source until a lifesteal source exists (Q16).
<!-- v1.1 amendment end -->

#### Specialization coefficients

| Specialization | Initial tuning |
| --- | --- |
| Predatory | Heal 20% actual marked-target HP damage, including excess. |
| Metabolic | Refund 1 Energy per qualifying chosen active. |
| Symbiotic | Heal another ally for 30% actual restored, once per recipient. |
| Relentless | Below half HP add 20% own missing HP as raw damage to first hit of main attack. |
| Instinctive | Advance 15 gauge after avoided attack. |

## 6.2 Botanical

### Family foundation

Growth, restoration and propagation. Creates healing and timed benefits, then turns them into sustainable team advantage. Growth is an optional bounded resource.

- **Primary-only family trait:** Deep Roots of Life — actual regeneration received from your own effects is stronger; does not increase all inherited healing globally.

- **Thematic weakness:** Candidate: Fire damage taken slightly increased; Decay remains a universal counter.

#### Shared family abilities

| Ability / access | Proposed effect |
| --- | --- |
| Sprout · Main/Low | Heal selected teammate including self; apply Regeneration. |
| Thorn Lash · Main/Low | Deal Physical damage and apply one Poison stack. |
| Harvest · Main/High | Spend accumulated Growth to heal all teammates; has a baseline heal even with zero Growth. |
| Photosynthesis · shared passive | Once per global tick when your Regeneration restores HP to at least one teammate, generate Growth (one activation, not per ally). |

### Specializations — choose one per acquired family

| Specialization | Mechanical transformation |
| --- | --- |
| Regenerative | A portion of your direct healing becomes additional timed Regeneration instead of immediate healing; preserve total intended raw output. Works with Comforting. |
| Rotten | Your eligible healing actives gain an enemy-target alternative: replace healing with Toxic damage, Poison and short Decay; allied healing remains available. A regeneration component becomes a finite damaging rot packet (Poison stacks), not ordinary Regeneration. |
| Symbiotic Growth | When your Regeneration restores HP to an ally, grant a smaller shield to that recipient as an extra reaction. Works with Protective and Charged. |
| Proliferating | When you apply a timed beneficial or harmful status via a main action, copy a weaker instance to one additional eligible target as a reaction. No self-copy of copies; source restriction stated. |
| Flourishing | Your overhealing from healing actives grants Growth; your Growth-spending abilities gain an additional benefit when allies are at full HP. |

### Group packages

#### Blooming

Timed beneficial effects and bursts of recovery.

- **Starter:** Blossom · Main/Low: heal an ally and grant short Strength.

- **Advanced:** Full Bloom · Main/High: spend Growth to extend one beneficial timed effect on each teammate; heal each as well.

- **Shared passive:** Pollinate: when your timed beneficial effect expires naturally on a teammate, heal that teammate a small amount.

- **Primary only:** Perennial: your applied Regeneration starts with additional duration.

- **Synergy:** Automatic creates periodic support; Symbolic amplifies beneficial effects.

#### Invasive

Spread Poison and other harmful timed effects.

- **Starter:** Creeping Vine · Main/Low: apply Poison to one enemy; deal minor Toxic damage.

- **Advanced:** Overgrowth · Main/High: copy one selected harmful timed effect on an enemy to up to two other enemies; leave original intact.

- **Shared passive:** Colonize: when an enemy carrying your Poison is defeated, copy remaining stacks to one living enemy.

- **Primary only:** Fast Colonization: your spreads retain more potency and remaining duration than inherited version.

- **Synergy:** Hot extends Burn; Conductive links or spreads across swarms.

#### Flexible

Resilience through bending, evasion and restoration.

- **Starter:** Bend · Main/Low: grant self or ally Evasion and a small shield.

- **Advanced:** Spring Back · Main/Med: cleanse one movement/control effect from a teammate and advance their gauge.

- **Shared passive:** Resilient Fibers: when you avoid a direct hit, restore a small amount of HP to self.

- **Primary only:** Elastic Recovery: your incoming gauge delays are reduced; does not grant immunity.

- **Synergy:** Light and Fast support evasive tempo; Comforting can capitalize on healing.

### Group packages

#### Rooted

Stable sustain, shields and anti-delay identity.

- **Starter:** Anchor · Main/Low: grant self Guard and a shield.

- **Advanced:** Root Network · Main/High: grant shields to all teammates and short gauge-lock protection against delay.

- **Shared passive:** Deep Water: on global ticks, while shielded and injured, restore HP to self (one reaction per tick).

- **Primary only:** Anchored: Guard and shields you generate on self are stronger while not Hasted; no forced Speed penalty.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-014]** Anchored is relative ×1.25 (Guard 25 % → 31.25 %) (D-014).
<!-- v1.1 amendment end -->

- **Synergy:** Reinforced and Charged support slow defense without reliance on fast turns.

#### Nourishing

Direct healing, excess healing and restoration.

- **Starter:** Nectar · Main/Low: heal one teammate; base heal scales with healing power.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-023]** "Healing power" = A with applicable healing-done modifiers, no new stat (D-023).
<!-- v1.1 amendment end -->

- **Advanced:** Life Feast · Main/High: heal all teammates, stronger for those below half HP; spend Growth if available for extra healing.

- **Shared passive:** Overflowing Sap: when you generate overhealing, grant Growth proportional to the excess (one activation per recipient).

- **Primary only:** Rich Soil: your healing actives restore more HP to low-health teammates.

- **Synergy:** Protective converts overhealing to shields; Containing stores it.

Review & testing: Watch Poison propagation, Growth gains on area heals, Decay and full-HP overhealing. Distinguish Growth earned from actual restoration versus excess; no hidden double count.

### P0 coefficients

Read with the named descriptions immediately above. Magnitudes, target counts and durations are P0 seeds; costs follow action labels. Other status/timing rules follow Sections 4–5.

| Package | Active values / passive and primary-only seeds |
| --- | --- |
| Family | Sprout 0.45A + Regen; Thorn Lash 1.2A + 1 Poison; Harvest heal all 0.35A + 0.12A/Growth spent (up to 3).; Photosynthesis +1 Growth/tick; Deep Roots of Life +25% own Regen received; Fire taken +15%. |
| Blooming | Blossom 0.5A heal + Strength; Full Bloom heal all 0.35A, spend up to 3 Growth to extend one buff per teammate by 100 per unit.; Pollinate heal 0.2A; Perennial +100 Regen duration. |
| Invasive | Creeping Vine 0.65A + 2 Poison; Overgrowth copy to 2 others at 75% potency, remaining duration.; Colonize copy remaining stacks to 1 enemy; Fast Colonization +25 pp copy potency (max 100%), +100 duration. |
| Flexible | Bend Evasion 200 + shield 0.35A; Spring Back advance 25.; Resilient Fibers heal 0.25A; Elastic Recovery delays ×0.75. |
| Rooted | Anchor Guard + shield 0.65A; Root Network shield all 0.5A + gauge lock 200.; Deep Water heal 0.25A/tick; Anchored +25% self shield and Guard reduction while not Hasted. |
| Nourishing | Nectar 1.0A heal; Life Feast heal all 0.65A (+25% below half HP) +0.1A/Growth spent up to 3.; Overflowing Sap +1 Growth per 25 excess HP (max 3/event); Rich Soil +25% healing to low HP. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-082 · D-083]** Botanical (4C): primary Botanical Fire damage taken **+30 %** (was +15 %; R12, provisional). Photosynthesis: at most one successful +1 Growth per owner per global full-cycle window [100k, 100(k+1)) on actual HP restored by the owner's Regeneration to at least one teammate; a no-effect activation neither pays nor closes the window (R6, Q6; supersedes "once per global tick"). Deep Water stays once per full cycle (R6). Full Bloom extends, per living teammate, the eligible beneficial timed effect with the shortest remaining duration (ties: newest; no manual selection) (Q12). Colonize copies only the owner's remaining Poison stacks from the defeat-time snapshot, never an already delivered final tick (R14).
<!-- v1.1 amendment end -->

#### Specialization coefficients

| Specialization | Initial tuning |
| --- | --- |
| Regenerative | Convert 40% direct raw heal to 2 equal Regen ticks; additive to ordinary Regen packet. |
| Rotten | Enemy alternative: raw Toxic equal to replaced direct heal, +2 Poison, Decay 200; replace Regen with +2 Poison. |
| Symbiotic Growth | Shield 30% actual Regen heal. |
| Proliferating | Copy 50% potency/remaining duration to 1 extra target, minimum 1 stack. |
| Flourishing | +1 Growth per 25 excess HP (max 3/event); Growth-spend effects +20% if any teammate at full HP. |

## 6.3 Elemental

### Family foundation

Natural forces and arcane phenomena. Manipulates damage types, timed effects and their release; distinct group identities without an automatic type advantage chart.

- **Primary-only family trait:** Force of Nature — when applying a damaging timed status through a chosen active, its initial potency is increased. This applies to eligible inherited actives too.

- **Thematic weakness:** Candidate: original Hot monsters take slightly increased Frost damage; Cold takes slightly increased Fire damage. No universal Elemental weakness; test these and other group-specific interactions first.

#### Shared family abilities

| Ability / access | Proposed effect |
| --- | --- |
| Force Bolt · Main/Low | Deal damage of the ability’s chosen authored type to one enemy; no automatic status. An acquired Elemental group provides the authored default type; inherited family without a group uses Physical fallback (P0 interpretation in Section 5.3). |
| Infuse · Main/Low | Grant one teammate Empowerment: its next direct attack adds a small damage component of a selected type from the eight types. |
| Catalyst Burst · Main/High | Consume one selected damaging status on a target and release a fraction of its remaining expected damage immediately; if none, deal base Arcane damage. |
| Elemental Echo · shared passive | When your chosen main action applies a damaging status, apply a short Vulnerability to that target as an extra reaction. |

### Specializations — choose one per acquired family

| Specialization | Mechanical transformation |
| --- | --- |
| Catalytic | Detonating a damaging status also applies a weaker instance of that same status to the target, as an extra reaction; the consumed instance remains gone. |
| Persistent | When an owned timed damaging effect is extended, increase the potency of its next scheduled activation as a static modifier; extension still follows its own rules. |
| Convergent | When your main attack hits an enemy with two distinct damaging statuses, add a damage component of one of their types. No extra hit event; supports mixed teams. |
| Unbound | When your action advances or delays a gauge, its eligible accompanying timed effects last longer. Also applies to inherited timeline moves. |
| Alchemical | Owned actives that consume a damaging status (including Catalyst Burst) may convert it instead of detonating it, at the P0 conversion ratio. Applies to eligible statuses from any source; no extra active slot. |

### Group packages

#### Light

Light weight, wind and freedom of movement, not illumination.

- **Starter:** Gust · Main/Low: strike one enemy with Physical damage and advance self.

- **Advanced:** Updraft · Main/Med: advance one teammate and grant brief Evasion.

- **Shared passive:** Slipstream: when a teammate is advanced by your ability, advance yourself a smaller amount.

- **Primary only:** Weightless: your gauge advances from direct actives are stronger.

- **Synergy:** Fast amplifies tempo; Flexible contributes evasion and recovery.

#### Hot

Heat, sustained Burn and duration manipulation.

- **Starter:** Ember · Main/Low: deal Fire damage and apply Burn.

- **Advanced:** Wildfire · Main/High: extend Burn on selected enemy and copy Burn to up to two other enemies.

- **Shared passive:** Heat Transfer: when your Burn damages an enemy, deal a small Fire splash to one other living enemy.

- **Primary only:** Banked Heat: Burn you apply through main actions starts with longer duration.

- **Synergy:** Persistent, Invasive and Catalyst Burst form status builds.

#### Cold — Chill, control and deliberate timing

- **Starter:** Frostbite · Main/Low: deal Frost damage and apply Chill.

- **Advanced:** Deep Freeze · Main/High: if target is Chilled, consume Chill and apply short Freeze; otherwise apply Chill and deal Frost damage.

- **Shared passive:** Brittle Ice: when your direct hit damages a Frozen target, dispel Freeze and add Frost damage as a reaction.

- **Primary only:** Permafrost: your applied Chill reduces gauge rate more strongly; Freeze duration does not increase automatically.

- **Synergy:** Sensory spots upcoming enemy turns; Heavy can time large hits into Freeze.

#### Volatile — Burst, recoil and unstable release

- **Starter:** Spark Burst · Main/Low: deal Fire damage to one enemy; small recoil.

- **Advanced:** Detonation · Main/High: consume selected damaging status on one enemy or spend own Charge if available; deal burst damage to target and splash to up to two others. Always has base damage; recoil scales with added burst.

- **Shared passive:** Flashpoint: when you cause recoil, deal a small additional Fire packet to the enemy targeted by the original action.

- **Primary only:** Controlled Blast: your own recoil damage is reduced while shielded, before ordinary protection rules.

- **Synergy:** Charged supplies fuel; Organic heals recoil; Alchemical manipulates status fuel.

### Group packages

#### Flowing — Currents, transfer and movement of effects

- **Starter:** Surge · Main/Low: strike one enemy with Physical damage; transfer one selected harmful timed effect from self if eligible, otherwise apply Corrosion (acidic current).

- **Advanced:** Undertow · Main/High: move one harmful timed effect from each of up to two selected teammates to the selected enemy; deal Physical damage.

- **Shared passive:** Current: when you successfully transfer a status, grant a small heal to the original carrier if allied.

- **Primary only:** Fluid Motion: transfers you initiate preserve more remaining duration and potency.

- **Synergy:** Adaptive and Comforting benefit from status removal; Invasive spreads what is transferred.

#### Radiant — Illumination, revelation and reflection

- **Starter:** Illuminate · Main/Low: deal Radiant damage and apply Exposure (greater eligible effect potency received).

- **Advanced:** Prism Guard · Main/High: grant one ally a shield and a timed reflection buff that returns a portion of direct HP damage to attacker.

- **Shared passive:** Gleam: when you gain positive shield value, fire a small Radiant damage packet at the lowest-HP marked enemy, otherwise the lowest-HP enemy. One reaction per shield gain.

- **Primary only:** Brilliance: your Radiant direct attacks penetrate more defense against Exposed targets.

- **Synergy:** Sensory and Precise exploit exposed targets; Protective combines shielding and reflection.

#### Resonant

Sound and vibration, stored Resonance, repeated pulses.

- **Starter:** Pulse · Main/Low: deal Sonic damage and generate Resonance.

- **Advanced:** Reverberate · Main/High: spend Resonance to emit multiple Sonic damage pulses to selected enemy; baseline pulse even with no Resonance. Pulses are damage events, not direct hits.

- **Shared passive:** Harmonics: when your Sonic damage hits HP, generate a small Resonance amount (per damage event, chain-costed).

- **Primary only:** Perfect Frequency: your Resonance-spending actives produce a stronger final pulse.

- **Synergy:** Conductive and Shock-pulse builds share damage-event synergies; Loud targets attention instead.

#### Arcane — Mystical manipulation, buffs and conversions

- **Starter:** Hex · Main/Low: deal Arcane damage; apply Vulnerability.

- **Advanced:** Transmutation · Main/High: choose to consume one positive timed effect on enemy to gain Essence and deal Arcane damage, or consume one harmful effect on teammate to grant shield. Base effect remains useful without a removable status.

- **Shared passive:** Arcane Residue: when your active consumes a status, grant a small amount of Essence.

- **Primary only:** Thaumaturgy: your Essence can be spent as part of Transmutation to strengthen the selected result; inherited version cannot use this extra spend.

- **Synergy:** Symbolic amplifies buffs; Resourceful converts resources and effects.

Review & testing: Test repeated Freeze, delay starvation, status conversion ratios, recoil and pulse fan-out. Elemental must remain an effect manipulator, not eight isolated mini-families.

### P0 coefficients

Read with the named descriptions immediately above. Magnitudes, target counts and durations are P0 seeds; costs follow action labels. Other status/timing rules follow Sections 4–5.

| Package | Active values / passive and primary-only seeds |
| --- | --- |
| Family | Force Bolt 1.4A; Infuse +0.3A Empowerment; Catalyst Burst 0.8A Arcane + 60% remaining raw expected status damage (convert instead if Alchemical).; Echo Vulnerability 100. Force of Nature +20% initial damaging status potency; Hot/Frost and Cold/Fire taken +15%. |
| Light | Gust 1.1A + advance 15; Updraft advance 25 + Evasion 100.; Slipstream advance self 10; Weightless +25% own active advance. |
| Hot | Ember 1.0A + Burn; Wildfire extend 200, copy Burn to 2 targets at 75% remaining potency; if no Burn, apply standard Burn to target.; Heat Transfer 0.2A Fire; Banked Heat +100 Burn duration. |
| Cold | Frostbite 1.1A + Chill; Deep Freeze 1.4A Frost and Chill or Freeze 100 if Chilled.; Brittle Ice 0.45A Frost; Permafrost Chill −35% rate. |
| Volatile | Spark Burst 1.7A, recoil 0.25A; Detonation 1.8A + 50% remaining status raw or 0.4A/Charge (up to 3), splash 40% to 2, recoil 15% raw main.; Flashpoint 0.3A Fire; Controlled Blast recoil −25% while shielded. |
| Flowing | Surge 1.2A + transfer/Corrosion; Undertow 1.5A + transfer up to 2.; Current heal 0.25A; Fluid Motion transfers 100% potency/duration rather than 75%. |
| Radiant | Illuminate 1.2A + Exposure; Prism Guard shield 0.9A and reflect 25% direct HP loss for 200.; Gleam 0.35A Radiant; Brilliance +20% penetration against Exposure. |
| Resonant | Pulse 1.2A +1 Resonance; Reverberate 1 + spent Resonance pulses at 0.5A each, up to 3 spent.; Harmonics +1 Resonance/event; Perfect Frequency last pulse +50%. |
| Arcane | Hex 1.2A + Vulnerability; Transmutation enemy 1.5A, +1 Essence on consume; ally shield 0.9A, +0.3A if consumed.; Residue +1 Essence; Thaumaturgy optional up to 3 Essence for +0.2A/unit. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-082 · D-083]** Elemental (4C): primary Hot Frost damage taken **+30 %**, primary Cold Fire damage taken **+30 %** (were +15 %; R12, provisional). Heat Transfer triggers per eligible actual own-Burn HP damage event (R6). Elemental Echo: at most one Vulnerability reaction per chosen Main Action and affected target (Q11). Detonation: status vs Charge chosen when both are present, zero fuel keeps the base; recoil 15 % and splash 40 % (up to 2 lowest-HP % others, non-direct) are derived from the resolved main raw including fuel with no extra variance roll; the exact sequencing against D-064 / D-068 is confirmed at the 4C-A checkpoint (R14, Q13). Surge / Undertow transfers are transactional: nothing accepted leaves the source unchanged, a partial acceptance moves only the accepted newest part; default 75 % potency AND duration, Fluid Motion 100 % (R4, R5).
<!-- v1.1 amendment end -->

#### Specialization coefficients

| Specialization | Initial tuning |
| --- | --- |
| Catalytic | Reapply 40% consumed raw status potency for one tick, chain-costed. |
| Persistent | Next tick +25% per extension, max +50% until tick. |
| Convergent | Add 0.3A component of one status type (choose stable order). |
| Unbound | Accompanying timed effects +100 duration. |
| Alchemical | Convert 60% remaining raw status budget into 3 ticks of chosen damaging status; use standard pulse/stack structure, no added free damage. |

## 6.4 Mechanical

### Family foundation

Force, reliability, precision and controlled repetition. Rewards heavy actions, defensive reactions and deliberate tempo. Momentum is optional; the family is not universally fast.

- **Primary-only family trait:** Built to Last — a portion of incoming direct damage reduction scales with original Mechanical Defense; distinct from shield amount and not inherited.

- **Thematic weakness:** Candidate: unshielded Corrosion reduces outgoing damage; shield weakening applies to everyone.

#### Shared family abilities

| Ability / access | Proposed effect |
| --- | --- |
| Impact · Main/Low | Deal Physical damage to one enemy; damage partly scales with Defense. |
| Brace · Main/Low | Grant self Guard and a small shield. |
| Power Stroke · Main/High | Deal a heavy Physical hit; spend Momentum if available to add penetration and damage, otherwise base hit remains useful. |
| Mechanical Cycle · shared passive | After your chosen main attack resolves, gain Momentum (once per action, chain-costed). |

### Specializations — choose one per acquired family

| Specialization | Mechanical transformation |
| --- | --- |
| Juggernaut | Your direct attacks convert a portion of current shield value into bonus damage without consuming it; extra bonus for attacks scaling with Defense. |
| Self-repairing | When your shield absorbs damage, restore a fraction of absorbed value as HP to self if injured, as a reaction. Does not trigger merely on blocked Barrier hits. |
| Industrial | At each eligible scheduled routine activation, repeat its packet once as a chain-costed effect; duplicate events cannot create new schedules. |
| Overclocked | Your Momentum-spending chosen actives advance your gauge proportional to Momentum spent; the advance is part of the same action. |
| Engineered | Choose an alternate Defense-based scaling for your eligible Physical direct attacks; display both previews. Your primary group is unchanged. |

### Group packages

#### Heavy

Single decisive impacts, Defense scaling and disruption.

- **Starter:** Crush · Main/Low: deal one Physical hit with modest penetration.

- **Advanced:** Seismic Strike · Main/High: one powerful Defense-and-Attack-scaled hit; if target is shielded, deal extra shield damage, otherwise delay its gauge.

- **Shared passive:** Impact Reserve: when your direct hit breaks a shield, gain Momentum.

- **Primary only:** Mass Advantage: your single-hit direct abilities gain additional power; no bonus to multi-hit packets.

- **Synergy:** Protective and Reinforced supply shield/Defense; Cold creates timing windows.

#### Durable

Endurance and reliability under repeated damage.

- **Starter:** Fortify · Main/Low: grant self Fortification and Guard.

- **Advanced:** Emergency Repair · Main/Med: heal self based on missing HP and cleanse one Corrosion if present.

- **Shared passive:** Stress Response: when incoming direct HP damage crosses a health threshold, grant self a shield (one activation per threshold crossing).

- **Primary only:** Reliable Core: Guard reduces a larger portion of direct damage on self.

- **Synergy:** Botanical heals and repairs; Containing stores prevented damage.

#### Automatic — Scheduled repetition and sustained output

- **Starter:** Set Routine · Main/Low: install a finite timed routine that hits selected enemy with a small Physical packet at each global tick; if defeated, retarget lowest-HP enemy.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-006]** First activation 100 after installation (D-006).
<!-- v1.1 amendment end -->

- **Advanced:** Multi-tool · Main/High: choose a finite repair routine on self (heal at ticks) or offensive routine on enemy; replacing same routine refreshes, never creates unbounded schedules.

- **Shared passive:** Cycle Completion: when your routine expires naturally, grant Energy to self.

- **Primary only:** Redundant Drive: your own routines get one additional scheduled activation, extending the finite routine lifetime accordingly.

- **Synergy:** Industrial repeats eligible packets; Rooted and Charged reward periodic events.

### Group packages

#### Fast — Tempo, Momentum, movement of the timeline

- **Starter:** Quick Strike · Main/Low: deal Physical damage and generate Momentum.

- **Advanced:** Full Throttle · Main/High: spend Momentum to advance self or selected ally; add a base advance even without Momentum.

- **Shared passive:** Slip Gear: when a chosen main action spends Momentum, grant self short Haste.

- **Primary only:** Acceleration: your effective gauge rate gains a modest bonus while you have Momentum; no automatic status acceleration.

- **Synergy:** Drink provides Energy; Unbound can extend related timed effects.

#### Precise — Marks, accuracy and focused strikes

- **Starter:** Calibrated Shot · Main/Low: deal Physical damage and apply Target mark.

- **Advanced:** Pinpoint · Main/High: high-penetration attack on selected enemy; stronger against Target or Hunt marks.

- **Shared passive:** Calibration: when your direct hit critically strikes a marked enemy, grant self Energy.

- **Primary only:** Perfect Alignment: your direct attacks against marked targets have greater critical chance (still bounded).

- **Synergy:** Animal benefits from marks; Sensory reveals opportunities and reduces targeting uncertainty.

Review & testing: Test single-hit vs multi-hit balance, repeated automatic schedules, Speed scaling, Defense-scaling offense and Corrosion. Ensure routine expiry cannot recreate a routine for free.

### P0 coefficients

Read with the named descriptions immediately above. Magnitudes, target counts and durations are P0 seeds; costs follow action labels. Other status/timing rules follow Sections 4–5.

| Package | Active values / passive and primary-only seeds |
| --- | --- |
| Family | Impact 0.9A +0.5D; Brace Guard +0.6A shield; Power Stroke 1.8A +0.3A/Momentum spent (up to 3), penetration +10 pp/unit.; Mechanical Cycle +1 Momentum; Built to Last direct damage ×200/(200+0.2D) after normal mitigation. Unshielded Corrosion ×0.85 outgoing. |
| Heavy | Crush 1.5A, 20% penetration; Seismic Strike 1.3A +1.0D, shield consumption ×1.25 or delay 25 if unshielded.; Impact Reserve +1 Momentum; Mass Advantage +20% raw single-hit damage. |
| Durable | Fortify standard buffs; Emergency Repair heal 40% missing HP + cleanse Corrosion.; Stress Response shield 0.5A at downward crossings of 75/50/25% HP; Reliable Core Guard −35% direct damage. |
| Automatic | Set Routine 0.35A damage ×3 ticks; Multi-tool 0.55A damage or heal ×3. One routine per caster, replace.; Cycle Completion +2 Energy on natural expiry; Redundant Drive +1 scheduled tick. |
| Fast | Quick Strike 1.2A +1 Momentum; Full Throttle advance 20 + 10 per Momentum spent (up to 3).; Slip Gear Haste 100; Acceleration +15% rate while Momentum >0. |
| Precise | Calibrated Shot 1.2A + Target; Pinpoint 1.9A with 40% penetration, +25% raw vs marks.; Calibration +1 Energy; Perfect Alignment +15 pp crit vs marks. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-082 · D-083]** Mechanical (4C): primary Mechanical Corroded-and-unshielded outgoing damage **×0.70** (was ×0.85); Acceleration **+30 %** gauge rate while Momentum > 0 (was +15 %); Perfect Alignment **+30 percentage points** critical chance against marked targets, still bounded (was +15 pp) (R12, provisional). Set Routine / Multi-tool: one routine per caster (a new installation replaces the old one; replacement is not completion), first activation 100 after installation, then 3 activations at full-cycle intervals (Redundant Drive +1), non-direct packets (no accuracy, crit or direct-hit passive) with potency snapshotted at installation; an offensive routine retargets to the lowest HP % enemy; caster defeat cancels it; only natural completion triggers Cycle Completion (R7, Q15; supersedes "at each global tick"). Stress Response: one reaction per downward 75 / 50 / 25 % crossing, re-crossing after healing allowed; Seismic Strike's branch uses the pre-impact shield state (R14).
<!-- v1.1 amendment end -->

#### Specialization coefficients

| Specialization | Initial tuning |
| --- | --- |
| Juggernaut | Add 15% current shield raw to first direct hit, 25% for Defense-scaled attack. |
| Self-repairing | Heal 25% actual damage absorbed by shield, if injured. |
| Industrial | Repeat each scheduled routine packet once for 2 capacity; no new schedule. |
| Overclocked | Advance 10 gauge per Momentum spent. |
| Engineered | Replace A with D for eligible Physical direct damage coefficient; existing D component retained. |

## 6.5 Electronics

### Family foundation

Stored electrical energy, networks and analysis. Uses Charge, event conversion and targeted optimization; not simply a second Elemental family.

- **Primary-only family trait:** Circuit Integrity — your Charge storage limit is higher and Charge overflow from your own chosen actives yields some Energy as part of the action.

- **Thematic weakness:** Candidate: Shock pulses against original Electronics have slightly higher potency; no automatic self-trigger or universal electrical immunity.

#### Shared family abilities

| Ability / access | Proposed effect |
| --- | --- |
| Current Tap · Main/Low | Deal Electric damage to one enemy and generate Charge. |
| Power Share · Main/Low | Transfer Energy to selected ally and grant small Charge to self; transfer cannot exceed available Energy after cost. |
| Discharge · Main/High | Spend Charge to deal Electric damage; stronger with more Charge, and apply Shock with pulse count based on the amount spent. Base attack works with zero Charge. |
| Conductive Return · shared passive | When your own shield absorbs positive damage, generate Charge (once per absorption event, chain-costed). |

### Specializations — choose one per acquired family

| Specialization | Mechanical transformation |
| --- | --- |
| Capacitive | Your Charge-spending actives may choose to discharge all stored Charge or a partial amount, retaining the rest. Partial discharge grants a small shield as part of the action. |
| Networked | When an owned active grants Energy or Charge to a teammate, grant a smaller amount of the same resource to one other teammate with capacity, as a reaction. |
| Optimized | At root start, reserve one discounted eligible reaction (cost never below one); if no discount is useful, no extra activation. Your direct resource transfers can move one additional available unit if the recipient has room. |
| Unstable | Your Charge-spending actives add extra Shock pulses at high Charge, with predictable recoil. No dice or extra random rolls. |
| Diagnostic | Your direct actives against marked enemies expose one of their current defensive modifiers, then apply a short Vulnerability if they have an active defensive buff. |

### Group packages

#### Charged — Stored and released electrical power; includes owner-approved electrical devices, not only batteries.

- **Starter:** Recharge · Main/Low: gain Charge; grant self a small shield.

- **Advanced:** Power Dump · Main/High: consume Charge to deal Electric damage and add Shock pulses; choose a teammate instead to convert Charge into a shield and Energy.

- **Shared passive:** Reserve Cell: when a teammate’s shield absorbs damage, gain Charge (once per absorption event).

- **Primary only:** High Capacity: additional Charge limit beyond family trait; your Charge-spending actives retain a small fraction of spent Charge as part of the action.

- **Synergy:** Protective creates shields; Volatile consumes stored power.

#### Conductive

Links, transfer and propagation rather than storage.

- **Starter:** Link Circuit · Main/Low: link two selected living allies or two enemies for a timed duration; allies can include self. One link per caster, replace on recast.

- **Advanced:** Chain Signal · Main/High: deal Electric damage to selected enemy and up to two others; if selected target linked, prioritize partner and copy one Shock pulse packet to it as part of the action.

- **Shared passive:** Relay: when you cause a beneficial effect on one linked ally, copy a weaker version to its partner; when you apply Shock to one linked enemy, copy weaker Shock to partner. Each copy pays capacity; both directions allowed within budget.

- **Primary only:** Low Resistance: your linked-effect copies retain more potency.

- **Synergy:** Invasive spreads harmful effects; Blooming and Comforting supply beneficial signals.

#### Intelligent — Optimization, information storage, decisions and chain planning

- **Starter:** Analyze · Main/Low: apply Target mark to one enemy and grant self Precision.

- **Advanced:** Predictive Routing · Bonus/Low: choose an ally; its next reaction with base cost above one costs less (minimum one), once before a short global expiry. Also grant a small Energy amount.

- **Shared passive:** Second Wind Protocol: once per root, if alive and your own team has zero capacity, release its snapshotted finite reserve, limited by the absolute team ceiling. Copies do not create new reserves.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-018]** Release rule changed: when the remaining budget is insufficient for an otherwise eligible reaction (D-018).
<!-- v1.1 amendment end -->

- **Primary only:** Neural Efficiency: your own reaction packets cost less when their base cost exceeds one; never below one.

- **Synergy:** Long chains with healing/shields, Playful or Symbolic; direct optimization still useful.

#### Sensory — Detection, measurement and targeting

- **Starter:** Scan · Main/Low: apply Target and Exposure to selected enemy.

- **Advanced:** Early Warning · Main/Med: grant selected teammate Barrier and advance its gauge; display projected next enemy turn.

- **Shared passive:** Motion Sensor: when an enemy you marked begins a normal turn, grant self a small shield (one activation per turn).

- **Primary only:** High Resolution: your marks last longer and expose enemy effective Speed and remaining gauge in detailed UI; combat benefit is extended marks, not exclusive basic information.

- **Synergy:** Precise and Animal exploit marks; Protective can defend threatened targets.

Review & testing: Test Charge overflow, separate team budgets, Relay loops, Second Wind reserves and duplicate passives. Charged includes the explicitly approved electrical devices in the companion JSON; do not automatically reclassify other devices.

### P0 coefficients

Read with the named descriptions immediately above. Magnitudes, target counts and durations are P0 seeds; costs follow action labels. Other status/timing rules follow Sections 4–5.

| Package | Active values / passive and primary-only seeds |
| --- | --- |
| Family | Current Tap 1.2A +1 Charge; Power Share transfer up to 3 Energy after cost, +1 Charge; Discharge 1.5A +0.4A/Charge spent (all), Shock 3 + spent pulses (max 12).; Conductive Return +1 Charge; Circuit Integrity +2 cap, +1 Energy per overflow on own chosen active. Shock potency taken +15%. |
| Charged | Recharge +2 Charge, shield 0.35A; Power Dump spend all Charge: damage 1.4A +0.4A/unit, Shock 3 + units; ally option shield 0.5A +0.25A/unit, Energy +floor(units/2).; Reserve Cell +1 Charge/absorption by another teammate; High Capacity +2 cap, retain floor(spent/3). |
| Conductive | Link Circuit 300 duration; Chain Signal 1.4A main, 0.7A to up to 2 others; copy Shock at 75% if linked.; Relay copy 50% potency/remaining duration; Low Resistance +25 pp copy potency. |
| Intelligent | Analyze Target + Precision; Predictive Routing next eligible cost −1 within 100 +1 Energy.; Second Wind +3 reserved own team; Neural Efficiency own reactions −1, min 1. |
| Sensory | Scan Target + Exposure; Early Warning Barrier 1 charge + advance 25.; Motion Sensor shield 0.35A; High Resolution marks +100 duration. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-082 · D-083]** Electronics (4C): primary Electronics incoming Shock application potency **+30 %** (was +15 %; R12, provisional; applied once, never again on a copied snapshot). Discharge and Power Dump: Shock pulses = 3 + gross Charge spent (13 is legal at the primary Charged cap of 10; supersedes "max 12" in the authored formula); normal play keeps the current profile pulse limit until the cap checkpoint (Q8, D-084). Link Circuit: exactly two distinct living same-side monsters, 3 cycles, one link per caster (recast replaces its own), overlapping links of different casters allowed, no cross-team links; endpoint or caster defeat breaks it (R8, Q15). Relay: eligible effects caused by ANY member of the link owner's team propagate over that owner's link (broadened from "when you cause"), 50 % potency and remaining duration (Low Resistance 75 % potency), copying only the newly accepted delta, never the accumulated status; paid by the link owner (R8, Q1). Chain Signal copies one existing Shock pulse packet to the prioritized linked partner at 75 % (Low Resistance 100 %), nothing when the primary target has no Shock; the exact packet definition is reported at the 4C-A checkpoint (Q2).
<!-- v1.1 amendment end -->

#### Specialization coefficients

| Specialization | Initial tuning |
| --- | --- |
| Capacitive | Choose any positive spend ≤ available Charge, or zero when none; partial spend shield 0.35A. |
| Networked | Grant one other teammate 50% actual grant, floor, min 1 if positive and room. |
| Optimized | One −1 cost reserve/root for base cost >1; direct resource transfers may move 1 extra unit if source and recipient permit. |
| Unstable | At ≥4 Charge before spend: +2 Shock pulses, recoil 0.35A. No dice. |
| Diagnostic | Reveal one defensive buff; apply Vulnerability 100 when present. |

## 6.6 Artifact

### Family foundation

Objects defined by function, form or symbolism. Protection, storage, utility and creative effects; broad support and unconventional builds without becoming a generic catch-all.

- **Primary-only family trait:** Made for a Purpose — shields you grant to other teammates absorb slightly more damage; self-only reinforcement belongs to particular groups.

- **Thematic weakness:** Candidate: primary Artifact shields suffer a slightly larger absorption-efficiency penalty from Corrosion; unlike Mechanical, no unshielded Attack penalty.

#### Shared family abilities

| Ability / access | Proposed effect |
| --- | --- |
| Improvised Strike · Main/Low | Deal Physical damage to one enemy; add a small component based on your current shield. |
| Safeguard · Main/Low | Grant selected teammate, including self, a shield. |
| Handy Solution · Main/Med | Choose one: cleanse a teammate and grant Guard, or dispel an enemy’s beneficial timed effect and deal minor Physical damage. |
| Practical Response · shared passive | When a shield you granted breaks due to damage, grant the former recipient a small amount of Energy. |

### Specializations — choose one per acquired family

| Specialization | Mechanical transformation |
| --- | --- |
| Guardian | When an active grants a shield to another ally, also grant that ally Guard as part of the action; works with inherited shielding. |
| Resonant Relic | When an owned beneficial timed effect expires naturally, store Essence; your next chosen active can spend Essence to repeat a small part of its primary effect. No automatic replay. |
| Ingenious | Once per normal turn, after spending Energy on a main active that cleanses, dispels or transfers, refund a portion of the cost as part of that action; rewards utility, not arbitrary repeats. |
| Collector | When your own active would produce excess shield or overhealing beyond useful storage limits, store Essence from that excess; choose to spend Essence for extra potency on next chosen active. |
| Fortunate | When your chosen main attack critically hits, its next eligible secondary effect (shield, heal or status) gains potency as part of the action. If none, grant self brief Focus as a chain-costed reaction. No dice system. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-021]** Requires the owner-reviewed primaryEffect mapping (D-021, 4D).
<!-- v1.1 amendment end -->

### Group packages

#### Loud

Attention, taunt and disruption rather than vibration storage.

- **Starter:** Make Noise · Main/Low: deal Sonic damage and Taunt selected enemy (next eligible single-target attack prioritizes caster).

- **Advanced:** Rally Cry · Main/High: grant Strength to all teammates and Taunt up to two enemies.

- **Shared passive:** Attention Seeker: when a Taunted enemy directly hits you, generate a small shield.

- **Primary only:** Center Stage: your Taunt lasts for one additional eligible targeting opportunity; AoE still hits normally.

- **Synergy:** Durable tanks attention; Resonant supplies Sonic damage but different mechanics.

#### Protective

Guard others, intercept and convert excess healing into defense.

- **Starter:** Cover · Main/Low: shield selected ally (not self) and grant Guard.

- **Advanced:** Bodyguard · Main/High: establish timed interception of one ally’s next eligible direct single-target attack; shield self as part of action.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-012]** Interception is a free redirect, once per hit (D-012).
<!-- v1.1 amendment end -->

- **Shared passive:** Safety Net: when a teammate generates overhealing, grant a shield to the healed recipient proportional to the excess; one activation per healing recipient.

- **Primary only:** True Protector: damage you intercept is reduced before your own ordinary mitigation.

- **Synergy:** Nourishing supplies overheal; Charged rewards shield absorption.

#### Resourceful

Practical tools, flexible utility and efficiency.

- **Starter:** Quick Fix · Main/Low: heal selected teammate slightly and cleanse one harmful effect.

- **Advanced:** Repurpose · Bonus/Low: spend bonus opportunity; consume some of own optional resource (Charge, Growth, Momentum, Essence or Resonance) to grant Energy to selected ally. If none, grant small Guard instead.

- **Shared passive:** Salvage: when your active removes a harmful or beneficial effect, generate Essence.

- **Primary only:** Make Do: your chosen actives that consume optional resources get more value per unit.

- **Synergy:** Metabolic and Intelligent reward conversion; Arcane can spend Essence.

#### Reinforced

Personal resilience, armor and shield scaling.

- **Starter:** Plate Up · Main/Low: grant self shield and Fortification.

- **Advanced:** Bulwark Slam · Main/High: deal Physical damage scaling with current shield and Defense; consume some shield for bonus damage.

- **Shared passive:** Stress Hardening: when your shield absorbs damage, grant short Fortification to self.

- **Primary only:** Structural Integrity: shields on self absorb more damage per point; Corrosion can reduce this efficiency.

- **Synergy:** Heavy converts defense into offense; Self-repairing benefits from absorption.

### Group packages

#### Comforting

Comfort, healing and recovery from negative effects.

- **Starter:** Comfort · Main/Low: heal selected teammate and grant brief Regeneration.

- **Advanced:** Safe Haven · Main/High: heal all teammates and cleanse one harmful effect from lowest-HP teammate.

- **Shared passive:** Reassurance: when a teammate is cleansed by your active, heal them a little more.

- **Primary only:** Restful Presence: your direct heals restore extra HP to teammates affected by control.

- **Synergy:** Regenerative and Nourishing deepen healing; Protective captures excess.

#### Containing — Store excess and release at the right moment

- **Starter:** Collect · Main/Low: grant self shield; store a small amount of Essence.

- **Advanced:** Open the Vault · Main/High: spend Essence to choose healing and shielding for teammate or Arcane damage to enemy. Base effect even without Essence.

- **Shared passive:** Storage: when you generate overhealing or your shield absorbs damage, store Essence proportional to the eligible amount.

- **Primary only:** Expanded Vessel: higher Essence storage limit; your stored Essence persists when a shield expires (no extra functional effect in P0 because ordinary Essence already persists; see Section 5.3).

- **Synergy:** Collector, Rooted and Nourishing supply fuel; Volatile converts storage to burst.

#### Symbolic — Knowledge, meaning and empowering effects

- **Starter:** Inscribe · Main/Low: grant selected teammate Empowerment for next direct attack.

- **Advanced:** Rewrite · Main/High: choose an allied beneficial timed effect; extend it and copy weaker version to another teammate. If none, grant short Strength to both.

- **Shared passive:** Legacy: when your Empowerment is consumed by a direct attack, grant small Energy to that attacker.

- **Primary only:** Living Symbol: your own Empowerment grants greater bonus power to attacks against marked targets.

- **Synergy:** Blooming extends buffs; Precise exploits markers; Arcane manipulates effects.

#### Playful

Games, clever choices and controlled critical-hit opportunities.

- **Starter:** Trick Shot · Main/Low: choose a reliable Physical hit that cannot miss or a lower base hit with higher critical chance. Preview both options.

- **Advanced:** Wild Card · Main/High: choose two of three shown effects (damage, shield, heal); target each appropriately. Both chosen effects resolve at predictable baseline potency.

- **Shared passive:** Good Sport: when your chosen action critically hits, grant Energy to self (once per action).

- **Primary only:** Lucky Break: your riskier Trick Shot and other chosen direct attacks gain additional critical power when they critically hit; no additional random rolls.

- **Synergy:** Fortunate and Precise reward critical hits; Intelligent optimizes opportunity costs.

Review & testing: Test overheal loops, duplicate Protective passives, storage, recoil vs absorption, Taunt against swarms and critical-hit reliability. Keep Artifact varied without making it universally best.

### P0 coefficients

Read with the named descriptions immediately above. Magnitudes, target counts and durations are P0 seeds; costs follow action labels. Other status/timing rules follow Sections 4–5.

| Package | Active values / passive and primary-only seeds |
| --- | --- |
| Family | Improvised Strike 1.2A +15% current shield; Safeguard shield 0.8A; Handy Solution cleanse + Guard or dispel +0.8A damage.; Practical Response +1 Energy; Made for a Purpose +15% shield absorption on others; Corrosion shield consumption ×1.35 for primary Artifact. |
| Loud | Make Noise 1.2A + Taunt; Rally Cry Strength all, Taunt up to 2.; Attention Seeker shield 0.35A; Center Stage Taunt 2 eligible actions. |
| Protective | Cover shield 0.7A + Guard; Bodyguard intercept 1 hit within 200 and self shield 0.7A.; Safety Net shield 60% excess healing; True Protector intercepted raw damage ×0.80. |
| Resourceful | Quick Fix heal 0.45A + cleanse; Repurpose up to 3 optional resource to same Energy amount, or Guard 100.; Salvage +1 Essence/effect; Make Do +25% output per unit (round once). |
| Reinforced | Plate Up shield 0.8A + Fortification; Bulwark Slam 1.0A +0.8D +50% shield spent; spend up to half current shield.; Stress Hardening Fortification 100; Structural Integrity self shield consumption ×0.85. |
| Comforting | Comfort heal 0.55A + Regen; Safe Haven heal all 0.65A + one cleanse.; Reassurance heal 0.25A; Restful Presence +25% direct heals to controlled allies. |
| Containing | Collect shield 0.6A +1 Essence; Open the Vault spend up to 3: heal and shield each 0.35A +0.2A/unit, or damage 1.4A +0.4A/unit.; Storage +1 Essence/25 excess or absorbed HP, max 3/event; Expanded Vessel +2 cap, no shield-expiry loss. |
| Symbolic | Inscribe standard Empowerment; Rewrite extend 100, copy 50% remaining potency/duration to another; fallback Strength both.; Legacy +1 Energy; Living Symbol Empowerment +50% bonus damage vs marks. |
| Playful | Trick Shot reliable 1.3A no miss, or 1.05A with +30 pp crit; Wild Card choose 2 distinct effects: 1.3A damage, 0.65A shield, 0.65A heal.; Good Sport +1 Energy on crit; Lucky Break +0.25 crit multiplier for own chosen direct attacks. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-014]** Primary-Artifact Corrosion ×1.35 replaces the generic ×1.25 (D-014).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-082 · D-083]** Artifact (4C): Made for a Purpose = shields the primary Artifact grants to OTHER teammates absorb **+30 %** (consumption ÷ 1.30; was +15 %); primary Artifact Corrosion shield consumption **×1.50**, replacing the ordinary ×1.25 (was ×1.35); Structural Integrity own shield consumption **×0.70** (was ×0.85); grant sizes are unchanged and compositions are exact (R12, Q9, provisional). Center Stage: two eligible offensive choices including Quick Actions; Trick Shot's reliable option cannot miss; Safe Haven heals, then cleanses the lowest HP % living teammate; Repurpose asks for the resource when several are available; Rewrite: a chosen allied buff and a different recipient, Strength fallback; Wild Card: exactly 2 distinct effects, the same teammate may receive the heal and the shield (R14). Attention Seeker uses the Taunt attribution captured when the attack was chosen (Q4). Rally Cry: the player may Taunt zero, one or two distinct living enemies (Q14). Safety Net: any teammate healer including the owner; Storage: a shield ON the owner, whoever granted it, plus overheal the owner generates (Q5). Make Do: +25 % on the per-unit part only, rounded once (Q7).
<!-- v1.1 amendment end -->

#### Specialization coefficients

| Specialization | Initial tuning |
| --- | --- |
| Guardian | Guard 200 on other ally shielded by active. |
| Resonant Relic | +1 Essence on own buff expiry; next chosen active optional 1 Essence to repeat 30% primary effect as same packet. |
| Ingenious | Refund 1 Energy once/normal turn after qualifying main active. |
| Collector | +1 Essence/25 excess beyond storage (max 3/event); next active optional up to 3 Essence for +10% potency/unit. |
| Fortunate | First eligible secondary effect after crit +25% potency; if none, Focus 100 as paid reaction. |

## 7. Synergy examples and original identity

The following are legal mechanical sketches, not demonstrated results, mandatory team combinations or optimal builds. They assume abilities are trained and equipped at their required rarity. Any named source restriction applies; no bespoke hard-coded object combinations.

| Interaction | Illustration |
| --- | --- |
| Organic × Botanical | Recoil/risk builds receive Botanical recovery; actual Regen healing may trigger Symbiotic Growth shield, and ordinary Symbiotic can spread actual allied heals. A direct Symbiotic heal alone does not trigger Symbiotic Growth. |
| Organic × Elemental | Animal Bleed and Hunt create fuel for Catalyst Burst; Metabolic refunds qualifying resource/status-consuming chosen actives. |
| Organic × Mechanical | Drink Energy enables Heavy actions; Instinctive can advance after avoided attacks. |
| Organic × Electronics | Animal marks enable Diagnostic; Drink supplies Energy, Charged stores power. |
| Organic × Artifact | Food cleanses/heals; Protective converts eligible excess to shield; Containing stores excess. |
| Botanical × Elemental | Invasive copies Burn; Alchemical converts damaging statuses; Rotten offers enemy-target alternative. |
| Botanical × Mechanical | Rooted protects tanks; repair routines and Regen give sustained recovery. |
| Botanical × Electronics | Symbiotic Growth shields; Reserve Cell gains Charge on absorption, not merely shield generation. |
| Botanical × Artifact | Nourishing generates overheal; Safety Net creates shields and Storage/Collector can accumulate Essence. |
| Elemental × Mechanical | Cold delays enemy turns; Heavy exploits timing. Volatile can consume Charge if acquired and recover recoil through eligible allies. |
| Elemental × Electronics | Shock and Charge feed Discharge/Volatile; Conductive links spread Shock. |
| Elemental × Artifact | Radiant reflection and Protective interception; Symbolic empowers direct attacks. |
| Mechanical × Electronics | Routines schedule output; Charged benefits from shield absorption; Intelligent reserves own team capacity. |
| Mechanical × Artifact | Shield and Defense empower Juggernaut; Resourceful can convert Momentum to Energy. |
| Electronics × Artifact | Charged benefits from shield absorption; Containing spends Essence; Playful and Intelligent reward critical hits and efficient reactions. |

Common examples: Botanical/Nourishing + Artifact/Protective (Nectar overheal → Safety Net shield; Cover protects; Sprout adds Regen); Organic/Animal + Mechanical/Precise (Hunt Down and Calibrated Shot mark; Pounce exploits marks; Blood Trail adds Bleed); Elemental/Hot + Botanical/Invasive (Ember Burn and Creeping Vine Poison). Pinpoint, Wildfire and Overgrowth are advanced, not Common. Later build examples: Legendary Mechanical/Heavy + Juggernaut inheriting Artifact/Reinforced + Guardian; Legendary Electronics/Charged + Capacitive inheriting Elemental/Volatile + Catalytic; Legendary Organic/Animal + Predatory inheriting Elemental/Arcane + Alchemical. Each must respect loadout slots, ownership, targeting and resources.

**Impossible Prism Circuit fixture:** Organic/Animal with Predatory and inherited Elemental/Radiant damages marked enemy → Predatory paid heal, may overheal → a teammate with Protective/Safety Net pays to shield healed recipient → Radiant/Gleam on the recipient pays to damage marked target → Predatory again. Use eligible living actors, sufficient HP/marks and positive shield room. At zero actual shield gain, dead target or no other eligibility, loop stops logically; also stops when reacting side lacks budget. Opponent reflection may run on its separate budget. Intelligent can release finite own-side reserve; no arbitrary chain suppression. Verify with a deterministic fixture rather than claiming the loop works already.

Mirrored identity: Artifact/Containing inheriting Mechanical/Fast has Made for a Purpose and Expanded Vessel; Mechanical/Fast inheriting Artifact/Containing has Built to Last and Acceleration. Both can access all shared actives/passives including Fast's Slip Gear; neither acquires the other's primary-only traits. Test equivalent shared loadouts with mirrored primary identities. A distinct family/group primary pairing is one of 34. Ordered legal primary/secondary group pairings = 34² − (4²+5²+8²+5²+4²+8²) = 946; at 5 choices per family, 23,650 Legendary identity/specialization combinations before actives, stats and teams. Coverage of those identities is not exhaustive battle coverage.

## 8. Combat Laboratory and approval gates

### Objective and engineering approach

Developer-only isolated environment, same modular PvE engine eventually used in production, not a throwaway simulator. Core simulation independent of UI, sprites, live saves, camera, recognition and village renderer. Use abstract configurable combatants first. Configurable team sizes (including unequal teams), base stats, rarity and learned/equipped actives, inherited family/group, both specializations, capacity/reserves, scenario seeds, manual actions and AI policies. Support manual battle play, scripted deterministic fixtures, seeded automated batches, replay, detailed logs and export. No capture/training requirements in P0. Keep catalogue JSON as validated separate reference; do not wire it into live gameplay yet.

### Milestones (proposed planning split; Claude may propose a better modular order)

| Stage | Required output and gate |
| --- | --- |
| 4A foundation | Isolated branch/checkpoint, engine data model, scheduler, deterministic RNG, legal actions/targets, HP/Attack/Defense/Speed/Energy, basic attack, seeded replay; unit tests before expansion. |
| 4B primitives | Status/clock, damage/heal/shield/control/resource and event contracts, separate Chain Capacity, finite extensions, event queue/diagnostics; independent-budget and termination fixtures. |
| 4C registry | Six family and 34 group packages, shared passives and primary traits; reusable definitions, focused per-package tests, no bespoke object code. |
| 4D development | Rarity gates, loadouts, inheritance, both specialization pools, modifier composition, legal build validation and mirrored identity coverage. |
| 4E lab tools | Manual battle UI and seeded simulation runner with editable profiles, action policies, replay/export, full log, root budgets and upcoming timeline. |
| 4F integration readiness | Interaction and extreme-build tests, variable roster stress, deterministic export, actual phone usability and performance; report results, failures, open risks. No live integration yet. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-028]** Approved order: 4.0a → template → 4.0b → 4A → 4B → 4E-1 → 4C → 4D → 4E-2 → 4F, each with an owner gate (D-028).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-059]** Roadmap with the visual prototype: 4E-1 corrections → 4E-1V limited Visual Combat Laboratory (developer-only Battle View beside the Technical View, same engine, synthetic actors wearing real SnapMon appearances; owner approval pending) → 4C → 4D → 4E-2 → 4F → later balancing and live integration. Both lab views are kept for later milestones; no gate is skipped (D-059).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-073 · D-075]** Player-facing combat (2026-12-10): time is told in Combat Cycles (one cycle = 100 simulated units, the time an unmodified Speed 100 combatant needs to fill its gauge; presentation only). Permanent principles: direct battlefield interaction, deliberate two-tap execution, concise descriptions with progressive disclosure, precise inspectable numbers, comprehensive accessible Help, meaningful visual state feedback, accessible touch, data-driven shared architecture; UI never changes simulation time, RNG or legal decisions (D-073, D-075).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-077 · D-078]** Future enemy AI (2026-12-10, approved product direction, not implemented): enemies separate identity, combat build, AI personality and AI intelligence / difficulty; difficulty comes mainly from better legal decisions without cheating, on device and deterministic; one enemy's committed intention (the first enemy in the forecast) is shown and honoured unless it becomes illegal or its target dies. Placed after 4C / 4D, before campaign creation, subject to owner approval; living note `docs/pve/FUTURE_AI_AND_INTENTIONS.md` (D-077, D-078).
<!-- v1.1 amendment end -->

Stage gates: tests, explicit report and Git rollback checkpoint; owner approval before scope expansion. Current repo status and safe branch/checkpoints must be verified by Claude in planning. Preserve the existing developer catalogue website, village/hunt behavior and Android update workflow. No code change, commit, branch creation or deployment during the first planning-only review; no changes to signing, app identifiers, release artifacts, permissions, Firebase, save schema or production metadata. The current CLAUDE.md requires Android debug APK builds from development work, not a merge into Pages; no forced push, history rewrite, moved tags or release/milestone publication without explicit approval. Keep package ID `io.github.patrikarendas.snapmon.dev`, stable dev signing and increasing versionCode; never disclose signing secrets, reset, clear or uninstall on the owner’s phone. Rollback uses an older code revision built as a new update with higher versionCode after backup, not uninstalling. Existing tests (including save compatibility, rules trace, Android packaging and emulator checks) remain protected; CI-green does not imply phone-verified. Confirm exact current branch, checkpoint, test scripts and recovery procedures before implementation. Do not merge the laboratory into the public Pages branch to produce an APK. If tests run on the lab branch later, keep clear isolation and regression tests; preserve recovery instructions and document actual changes in DEVELOPMENT_JOURNAL.md. Do not assume prior Build 22/26 or branch head is current without verifying.

### Required deterministic fixtures

| Fixture | Expected outcome |
| --- | --- |
| Independent chain budgets | Fixture override: player starts 8, enemy 5. Player reaction costs 1 → 7/5; enemy counter costs 1 → 7/4. Exhaust enemy alone; player still resolves eligible reactions. No reset on counter/extra action. |
| Second Wind and cap | Base 8 + reserve 3 = at most 11 paid units; at zero release once if alive. Multiple copies/revival cannot refresh reserve. At cap 32, no additional restoration can exceed cumulative 32. |
| Prism loop | Predatory actual/overheal → Safety Net shield → Gleam damage → Predatory. Confirm all eligible events pay, shield cap and target defeat terminate logically. Repeat with enemy reflection and both budgets exhausted separately. |
| Timing / speed | Speed 150/100/80 produces proportional natural turns; Poison and Regen tick at same clock cadence independent of actor count. Test same-timestamp ties and Freeze expiry. |
| Rarity / mirrored builds | Common 3, Uncommon 4, Rare 5, Epic 6, Legendary 7 equipped + basic. Inherited shared actives/passives same strength; both primary traits exclusive. Test all 946 ordered cross-family group pairings. |
| Status / effects | Verify actual heal vs excess vs Decay; Shield vs Barrier; Shock pulses not direct hits; Bleed wound halves; copy/transfer/detonation source and expiry; no dice-specific state or UI. |
| Swarm / stress | 2v2, 3v3, 3v1, 3v15, 5v10, reinforcements; bounded fan-out, finite roots, deterministic replay, no memory growth. Test repeated schedules, stalled gauges and resource cycles. |

<!-- v1.1 amendment begin -->
> **[v1.1 · D-031]** Fixture addition: released reserves that still do not cover the reaction → skip, keep the released capacity for later eligible reactions in the same root, consume no discount; reserve-owner eligibility and no repeated release (D-031).
<!-- v1.1 amendment end -->

<!-- v1.1 amendment begin -->
> **[v1.1 · D-018]** Additional fixture: 1 remaining, cost 2, reserve 3 → release → 2 remaining after the activation (D-018).
<!-- v1.1 amendment end -->

### Additional structural and performance tests

- Unit tests for each effect, resource, active, passive, primary trait and specialization. Validate legal learned/equipped abilities for each rarity; reject same-family secondary, mismatched group, duplicate slots and unavailable abilities. Test 946 ordered identity pairings as definition/gating coverage, not exhaustive combat. Verify both primary traits and same-strength inherited shared mechanics. Test all 30 specializations alone and selected cross-origin pairs.
- Focused cases: ordinary speed 80/100/150 relative turns and carryover; global ticks unchanged by team size; simultaneous tick/recovery/expiry/turn ties; status applied at non-boundary; freeze and stun; defeated/added actor; called attack no chosen Energy; independent bonus and main roots; extra-turn descendant root; two separate team exhaustion sequences; multiple Second Wind owners and revival/copy/no new reserve; discounts never zero; no free reactions; overkill vs actual loss; 0 HP gain vs excess; Decay; shield cap/expiry/break and Barrier; multiple shield grants; source-attributed Poison/Bleed; Shock pulse vs hit; direct status after miss; conversion finite budget; threshold re-crossing; same-owner refresh; link recursion; positive/zero actual resource changes; scheduled routine replacement and expiry; all-target vs capped target fan-out. Verify promised synergy activates, not merely lack of crash.
- Seeded fixed scripts then simple damage-first/support-first and randomized legal AI policies; use targeted search to discover strong build families. Compare P0, stat variations, rarity steps and asymmetric profiles. Compare chain caps 16/32/64; high/low Speed and long chain roots. Sample batch sizes can grow from 100 to 1,000 to 10,000+ depending on runtime and coverage, not mandatory fixed counts. Same seed, input, engine/profile version and action policy must reproduce identical result and event trace. No auto-nerf or arbitrary win-rate threshold. Distinguish exceptionally powerful finite builds, progression-trivializing dominant easy builds, and software defects.
- Stress 2v2, 3v3, 3v1, 3v15, 5v10, reinforcements, duplicate monsters, repeated battles and low-end Android device profiles. Check memory retention, event fan-out, queue depth, processing time, frame time, scheduler progress, invalid values and action starvation. Emergency guards report diagnostic unresolved outcome, not a hidden win/loss. Use deterministic safe bounds; no hidden adaptive scaling. Performance and fun require real device testing; emulator/desktop metrics alone do not establish mobile suitability.

### Simulation and replay output contract (planning proposal)

Record engine version/commit, profile and exact overrides, scenario ID, seed/RNG algorithm and state or reproducible sequence, ordered actors and legal builds, AI policy version, action decisions, root and parent IDs, event sequence and timestamps, input state or replay snapshot. Export machine-readable JSON (and CSV aggregate table if useful), with outcome or unresolved reason, simulated duration, natural and granted turns/actions, damage (raw/HP), actual/excess healing, prevention, shield peaks/absorption, resource gains/spends, status/trigger counts, both teams' capacity used and extension reserves, longest chain/queue/event count, per-actor action share and max wait, remaining HP, wall-clock processing time and memory measurements where available. Include failures, not just successes; record enough context to replay any anomaly. No external personal data collection is needed.

<!-- v1.1 amendment begin -->
> **[v1.1 · D-025 · D-027]** Phone export via clipboard; large runs via Node CLI JSON/CSV (D-025). Engine/test requirements: D-027.
<!-- v1.1 amendment end -->

### Current roadmap and roles

Phases 1 (creative design), 2 (Draft 2 and provisional numerical specification), and 3 (full classification and owner review) are complete at design baseline level. **Phase 4 now begins with planning only.** Phase 5 numerical simulations and gameplay testing refine design; Phase 6 separate runtime catalogue integration with validation and owner approval; Phase 7 village/training/PvE content and save integration. Do not conflate catalogue review approval with permission to deploy code. Claude Code implements approved milestones and runs repository tests; ChatGPT independently reviews architecture, designs fixtures and analyzes exported results; owner judges actual gameplay, approves changes and playtests on phone. No simulation results or new engine test pass has been established by the source design docs.

### Claude's immediate deliverable (no implementation)

Read this entire specification and companion JSON; verify actual current repo branch/head, journal, CLAUDE.md, existing architecture, build tooling and rollback points. Identify any remaining contradictions or rules too ambiguous to implement deterministically. Present proposed file/module boundaries, definition/event/scheduler data model, deterministic timing and RNG strategy, validation and replay approach, phased implementation plan, unit/interaction/stress fixtures, lab UI/export approach, risks and proposed fixes. Explain how object identity data will later connect to the engine without changing hunting metadata. Explicitly identify decisions that would change the design and obtain review; do not silently make them. Do not implement, commit, merge or deploy during planning.

## 9. Reconciliation and source record

This section records changes made while consolidating; it is not an additional competing ruleset. All source ability descriptions and P0 coefficient rows are retained in Section 6, with explicit corrections/clarifications above. Numeric values remain untested. The historical documents may contain conflicting examples and should not be supplied as normative instructions.

| Source issue | Resolution in v1.0 |
| --- | --- |
| Bible v3.5: loadout size, core effects, classification and taxonomy review still open | Rarity slots 3/4/5/6/7; ability roster and P0 contracts specified; full approved 2,308-object snapshot replaces incomplete historical audits. |
| Bible v3.5: five specializations per family merely a target; old illustrations | Retain Draft 2's six pools of five, with named mechanics; illustrations not additional abilities. |
| Earlier Charged rule battery-only / revisit mains-powered entries | Owner explicitly approved 17 entries on 8 Dec, including power drill, power socket and fuse box; broaden fantasy but no automatic category changes. |
| Vocabulary v2.0: possible once-per-root suppression of recursive passive | Replaced by independent per-team finite capacity and absolute spending cap; retain only explicitly authored eligibility limits. |
| Vocabulary v2.0: action economy, costs, gauge/timing, loadouts and formulas open | P0 rules in Section 4; still provisional, not balanced. |
| Vocabulary v2.0: dice/probability and many speculative statuses/resources | Dedicated dice system removed; standard crit/accuracy remain; unused candidates deferred. Burn is not a stacking status; conversion follows finite raw damage budget. |
| Draft 2: catalogue classification still next; no assignments | Historical statement was correct when written but now obsolete. Phase 3 approved on 8 Dec; lab planning is next. |
| Draft 2: narrow Charged and old mirror example saying Haste passive | Updated Charged definition and corrected Fast's passive name to Slip Gear. |
| Draft 2: Symbiotic heal → Symbiotic Growth shield example | Corrected: Symbiotic Growth requires actual Regen healing; ordinary reactive direct healing alone is insufficient. |
| Draft 2: Industrial prose vs numeric seed | Clarified repeat at each scheduled routine activation, paid, with no new schedule. |
| Draft 2: Expanded Vessel expiry clause with no ordinary Essence loss | Retain +2 Essence cap; expiry persistence is currently non-operative, no invented penalty for others. |
| Draft 2: offset status ticks vs absolute global ticks; reserve release, mixed sources, target/rounding ambiguities | Section 5 records provisional deterministic interpretations and remaining planning questions instead of hiding them. |
| Old sample proportions and hypothetical object examples | Historical qualitative exercises only; use verified JSON assignments for real object identities. |
| Historical project/village roadmap and status | Preserve product guardrails; current phase roadmap supersedes earlier order. Actual repo status must be checked, not assumed. |
| Repository journal contains old Pages release workflow, historical Android setup and test-status wording | CLAUDE.md Android-only instructions and journal’s newer top-level status take precedence; do not treat historical “live” web builds or “not yet phone tested” setup blocks as current. Journal must be updated after separately approved implementation work, not edited during planning. |

**Source references reviewed:** Combat Mechanics Bible v3.5 (3 Dec 2026); Combat System & Vocabulary v2.0 (4 Dec); Family Trees & Ability Design Draft 2 (7 Dec, 39 pages); user decisions of 7–8 Dec in this conversation; Full Catalogue Classification v1.0 workbook and PvE Identity Assignments v1.0 JSON (approved 8 Dec); project direction and village development record for scope/guardrails. Earlier versions are historical. The source JSON's review status, taxonomy, IDs and 31 recorded changes were checked against Draft 1 and the approved workbook; no assignment edits were made in this handoff. The compact JSON omits historical reasons/alternatives/fit labels to reduce context and avoid confusing them with approved fields. Original files remain intact.

**Companion data:** `SnapMon_PvE_Identity_Assignments_v1.0_handoff.json` — schema `snapmon-pve-identity-handoff-1.0`, classification revision 1.0, 2,308 approved entries. Source repository snapshot `patrikarendas-droid/snapmon`, ref `feature/android-village-lab`, `content/inventory/inventory.csv`, blob SHA `6581c577a627feb11e149a52553ccf5db2568769`; exact source projection FNV-1a 3724067248 as recorded in the approved inventory. Read-only verification on 8 Dec: fetching this inventory on `feature/android-village-lab` returned the identical blob SHA. `CLAUDE.md` (blob `58dfad49b1f6cc789932ef24ed6e52d8ae6774bd`) and relevant journal sections (blob `abca9eb634de4ece250d3222bef1d3b9eae3cec7`, last updated 30 Nov) were also checked for operational constraints. They remain repository-maintained references, not embedded copies. The journal includes historical workflow/status passages; use the current Android-only rules and confirm actual code state with Git. Revalidate against actual branch when integrating. Companion file SHA-256: 26f63a186ab1c70940dc8f1e028d4537e858411742f615dcfda7b798bf859480.

**Handoff status:** no code or live game changes; no new simulation, gameplay or performance findings. Review this consolidated reference and Claude's plan before approving implementation. Future changes should update this reference and the versioned profile/definition data together, with explicit owner decisions and reproducible test evidence.

