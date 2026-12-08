# SnapMon PvE — decision log

Dated, owner-approved decisions for the PvE Combat Laboratory. Normative together with `docs/pve/SPEC.md` (v1.1); where
they differ, the newer dated decision wins and the spec carries a marked amendment. All numbers remain **P0 test
assumptions**, not release balance. Player enjoyment and earned power fantasy remain the highest design priorities.

Sources (verbatim, SHA-256 in `docs/pve/sources/SOURCES.json`): `sources/SnapMon_Combat_Laboratory_Spec_v1.0.md`
(design baseline), `sources/Claude_Combat_Lab_Plan_v0.1.md` (the 25 questions, plan §2),
`sources/SnapMon_Claude_Phase_4_0_Response_v1.2.txt` (owner answers, §C; requirements §B, §D, §E).

Format: each entry has the approved rule as implementation guidance; for D-001…D-025 the owner's answer follows
VERBATIM (Response v1.2 §C item n, answering plan v0.1 §2 item n). Implementation milestone in brackets. A new or
changed decision is appended with a new number and date; entries are never rewritten.

## 2026-12-08 — Response v1.2 (approved by the owner)

### D-001 · P0 Energy: start 4, maximum 10 [4A]

- **Rule:** Each combatant starts a P0 battle with 4 Energy; Energy is clamped to [0, 10].
- **Spec:** §4.1 Costs. **Question:** plan v0.1 §2 item 1.
- **Owner answer (verbatim, Response v1.2 §C.1):** Yes, P0 start Energy 4, max 10.

### D-002 · Integer fixed-point simulated time [4A]

- **Rule:** Simulated time is an integer in 1/1000 time units. Gauge is an integer: per 1/1000 unit an actor gains baseSpeed × rate (rate in basis points, 10000 = 100 %); the threshold 100 gauge = 10^11 points. A ready time is rounded UP to the next 1/1000 unit and the overshoot is kept, so long-run turn ratios are exact. On any rate change the gauge is integrated up to "now" and the actor is rescheduled. Required tests: safe-integer bounds (< 2^53), fractional rate modifiers, integration at rate changes, stable ties, long-run Speed 150/100/80 ratios. Reports must not claim timestamp precision finer than 1/1000 unit.
- **Spec:** §4.1 Clock & gauge; §5.1 (fixed-point timing). **Question:** plan v0.1 §2 item 2.
- **Owner answer (verbatim, Response v1.2 §C.2):** Approve integer simulated time at 1/1000 units, integer gauge and retained overshoot. Verify safe integer bounds, fractional modifiers, gauge integration at rate changes, stable ties and long-run turn ratios; do not overclaim exact event timestamps at sub-tick precision.

### D-003 · One root per scheduled effect activation; one per global recovery boundary [4B]

- **Rule:** Every scheduled activation of an effect instance (a Burn tick, a Poison tick, a routine activation, …) opens its own independent root, even at the same timestamp as others; each global recovery boundary (t = 100, 200, …) opens one root. Both sides get independent budgets in every root. Roots by kind and paid activations per 100 units are measured in 4B (D1); no automatic merging or nerf.
- **Spec:** §1 Chain Capacity; §4.4. **Question:** plan v0.1 §2 item 3.
- **Owner answer (verbatim, Response v1.2 §C.3):** Approve independent root per scheduled effect instance activation; one root per global recovery boundary. Same timestamp does not merge separate effects. Both sides have independent budgets in each root. Measure scaling early in 4B; no automatic nerf or merging.

### D-004 · Roots for turn phases; descendants never get a new budget [4A/4B]

- **Rule:** A scheduled normal turn has independent roots for turn-start, the chosen bonus action (if used), the chosen main action and turn-end. Stun skips the chosen actions, not the turn-start/turn-end passive events. Automatic granted attacks, actions and extra turns and ALL their immediate descendants, including their phase events, stay in the originating root; recategorizing a descendant never yields a new budget. Empty-root overhead may be avoided where logically safe, without changing event or eligibility semantics. If a manual choice is needed inside a root, the root pauses and resumes with its budgets, queue and RNG state intact.
- **Spec:** §5.1 (turn and extra-turn roots). **Question:** plan v0.1 §2 item 4.
- **Owner answer (verbatim, Response v1.2 §C.4):** Approve independent roots for scheduled normal turn-start, manually chosen bonus (if used), manually chosen main and turn-end. Stun skips chosen actions, not normal turn-start/end passive events. Automatic granted attacks/actions/extra turns and ALL their immediate descendants, including their phase events, remain in the originating root; never obtain a new budget by recategorizing a descendant. Avoid empty-root overhead where logically safe; preserve event and eligibility semantics. Pause/resume a root if a manual choice is needed; retain budgets/queue and seed state.

### D-005 · Durations of ticking statuses = tick count × 100 [4B]

- **Rule:** Burn, Regeneration and Shock last 300, Poison 400 (tick count × 100-unit interval). The final tick lands on the expiry timestamp and resolves before the expiry. Non-ticking effects without a stated duration last 200. Redundant Drive adds +100 duration (one more activation) as specified.
- **Spec:** §4.2; §5.2. **Question:** plan v0.1 §2 item 5.
- **Owner answer (verbatim, Response v1.2 §C.5):** Approve tick count x interval duration (Burn/Regen/Shock 300, Poison 400); final tick resolves before expiry. Default non-ticking duration 200. Redundant Drive +100 duration as specified.

### D-006 · Set Routine: first activation 100 after installation [4C]

- **Rule:** A routine activates first 100 units after it is installed (not at the next absolute recovery boundary) and then keeps its declared 100-unit period.
- **Spec:** §6.4 Automatic. **Question:** plan v0.1 §2 item 6.
- **Owner answer (verbatim, Response v1.2 §C.6):** Approve Set Routine first activation 100 units after installation, not at the next absolute recovery boundary; maintain declared periodic timing.

### D-007 · Stun does not stack; Freeze refreshes [4B]

- **Rule:** Stun is non-stacking: a repeated Stun while one is pending does nothing. Re-applying Freeze to a frozen target refreshes it to 100 from now; it never adds time. Lockdown and starvation are tested (max wait, turn share, control uptime), not weakened automatically.
- **Spec:** §4.1 Controls. **Question:** plan v0.1 §2 item 7.
- **Owner answer (verbatim, Response v1.2 §C.7):** Approve Stun nonstacking, repeated Stun does nothing while pending, Freeze refreshes to 100 rather than adding time. Test lockdown and starvation rather than automatically weakening them.

### D-008 · Modifier composition [4B]

- **Rule:** Incoming damage multipliers (e.g. Vulnerability, Guard, resistance, family weakness) multiply in stable definition order. Penetration sources add, capped at 100 %. Crit is applied after accuracy and before defense. Percentage outgoing bonuses may share their appropriate additive bucket; Strength changes A exactly once; flat damage additions stay distinct from percentages; nothing is double counted. The exact formula is written down and tested against independently calculated examples in 4B (owner review of that formula is part of the 4B gate).
- **Spec:** §4.2 Direct damage / Order; §4.4 Modifiers. **Question:** plan v0.1 §2 item 8.
- **Owner answer (verbatim, Response v1.2 §C.8):** Approve multiplicative incoming modifiers, additive penetration capped at 100%, crit before defense after accuracy. Percentage outgoing bonuses may share their appropriate additive bucket, but Strength changes A once; flat damage additions stay distinct from percentages. Do not double count. Document exact formula and test independently calculated examples.

### D-009 · Rounding [4B]

- **Rule:** Round half up, once per damage/heal packet. Multi-source allocations (Bleed shares, Poison per source) use deterministic largest-remainder allocation with stable ties. Fractional resources and copy counts are floored, respecting authored minimums. Cross-runtime replay is checked, not assumed.
- **Spec:** §4.2; §5.4. **Question:** plan v0.1 §2 item 9.
- **Owner answer (verbatim, Response v1.2 §C.9):** Approve round half up once per packet, deterministic largest-remainder source allocation and stable ties; floor fractional resources/copy counts with authored minimums. Check cross-runtime replay rather than assuming it.

### D-010 · Reapplication of statuses and buffs [4B]

- **Rule:** A weaker Burn keeps the stronger source and potency; duration becomes max(remaining, new). New Poison stacks refresh the shared duration to the full 400 and keep per-stack ownership and potency. Same-owner buffs refresh; buffs of distinct owners are tracked separately and the strongest applies. Reapplication never resets the next tick. Capped or zero-added cases follow the authored semantics and the no-op rule (D-011); significant ambiguities are flagged, not decided silently.
- **Spec:** §4.2 Burn/Poison; §5.2. **Question:** plan v0.1 §2 item 10.
- **Owner answer (verbatim, Response v1.2 §C.10):** Approve weaker Burn retaining stronger source/potency and max(remaining,new) duration; Poison new stacks refresh shared full duration (400), preserve per-stack ownership/potency; same owner buffs refresh, distinct owners tracked and strongest applies. Reapplication does not reset next tick. Define capped/zero-added cases consistently with authored semantics and no-op rule; flag a significant ambiguity if needed.

### D-011 · No-op reactions are skipped without spending [4B]

- **Rule:** A reaction that would have truly no effect is skipped, logged with its reason and not charged. "Effect" is judged on the whole authored packet: legitimate overheal, overflow, conversions, consumption and meaningful emitted events count (a full-HP heal that feeds an eligible overheal synergy is not a no-op). Eligibility checks are side-effect-free and consume no RNG or resources; a valid random attempt is never suppressed because its outcome is unknown. Eligibility is rechecked at execution time.
- **Spec:** §1 Chain Capacity; §4.4 Queues. **Question:** plan v0.1 §2 item 11.
- **Owner answer (verbatim, Response v1.2 §C.11):** Approve skipping truly no-effect reactions without spending. Evaluate entire authored packet including legitimate overheal, overflow, conversions, consumption and meaningful emitted events, not just immediate resource increase. A full-HP heal with an eligible overheal synergy is not a no-op. Eligibility checks must be side-effect-free, consume no RNG or resources; do not suppress a valid random attempt simply because its result is unknown. Recheck at execution time; log reason.

### D-012 · Bodyguard interception is a free redirect [4C]

- **Rule:** Interception changes the recipient without a new damage packet and without capacity cost; it uses a finite interception charge, at most once per hit. Any separate triggered effect pays normally.
- **Spec:** §5.1 Targeting; §6.6 Protective. **Question:** plan v0.1 §2 item 12.
- **Owner answer (verbatim, Response v1.2 §C.12):** Approve free Bodyguard redirect: finite interception charge, at most once per hit, no extra damage packet. Any separate triggered effect pays normally.

### D-013 · Shield absorption and break events [4B]

- **Rule:** One logical absorption event per recipient per incoming packet, with a per-grant breakdown; one break event per exhausted grant. Expiry is not a break. Grant ownership and event attribution are preserved.
- **Spec:** §5.2. **Question:** plan v0.1 §2 item 13.
- **Owner answer (verbatim, Response v1.2 §C.13):** Approve one logical absorption event per recipient per incoming packet with per-grant breakdown, and one break event per exhausted grant. Expiry is not break. Preserve grant ownership and event attribution.

### D-014 · Anchored ×1.25 relative; primary-Artifact Corrosion ×1.35 replaces ×1.25 [4C]

- **Rule:** Anchored multiplies the Guard reduction and self-shield amount by 1.25 (Guard 25 % becomes 31.25 %, not 50 %). For primary-identity Artifact shields, Corrosion consumption ×1.35 replaces the generic ×1.25.
- **Spec:** §6.2 Rooted; §6.6 Artifact. **Question:** plan v0.1 §2 item 14.
- **Owner answer (verbatim, Response v1.2 §C.14):** Approve Anchored relative x1.25 (25% becomes 31.25%, not 50%); primary Artifact Corrosion x1.35 replaces generic x1.25.

### D-015 · Generic "marked" = any owner's Hunt or Target [4B/4C]

- **Rule:** A generic "marked" condition is satisfied by any owner's Hunt or Target mark. Explicit ownership ("you marked") or a named mark (Hunt only) is honoured.
- **Spec:** §4.3 Hunt/Target. **Question:** plan v0.1 §2 item 15.
- **Owner answer (verbatim, Response v1.2 §C.15):** Approve any owner's Hunt or Target for generic marked; honor explicit ownership or named mark restrictions.

### D-016 · Taunt: consumed or expires at 200 [4B]

- **Rule:** Taunt is consumed by the taunted actor's next eligible offensive action or expires after 200, whichever first; it only constrains valid single-target offensive choices, never AoE, and clears if the taunter is no longer a valid target.
- **Spec:** §5.1 Targeting. **Question:** plan v0.1 §2 item 16.
- **Owner answer (verbatim, Response v1.2 §C.16):** Approve Taunt consumed by next eligible offensive action or expires at 200, with target validity and AoE exceptions.

### D-017 · What counts as an attack [4B]

- **Rule:** An attack is a chosen or called action that deals direct-hit damage to an enemy; the basic attack counts. The engine distinguishes chosen main action, called attack, direct hit, periodic pulse, reaction and action source; a called attack is not automatically a chosen main action.
- **Spec:** §4.3. **Question:** plan v0.1 §2 item 17.
- **Owner answer (verbatim, Response v1.2 §C.17):** Approve chosen or called action with direct-hit enemy damage as attack, including basic; distinguish chosen main, called attack, direct hit, periodic pulse, reaction and action source. Called attack is not automatically a chosen main action.

### D-018 · Second Wind: release when the budget is insufficient (CHANGED RULE) [4B]

- **Rule:** Replaces "release at exactly zero". When an otherwise eligible own-side reaction is due: compute its discounted cost WITHOUT consuming any limited discount. If the remaining budget covers it, pay. Otherwise release eligible preallocated reserves: owners snapshotted at root start, alive now, in stable owner order, each at most its snapshotted allowance once per root, until the cost is covered or no reserve is left. A release is bookkeeping: no triggerable resource event, no replenishment or reset, and cumulative spend can never exceed the ceiling. If the reaction is then affordable, pay and consume only discounts that actually lowered the paid cost; otherwise skip and log. The other side is independent. Fixture: 1 remaining, cost 2, reserve 3 → release → pay 2 → 2 remaining. Chains stay finite.
- **Spec:** §1 Chain Capacity; §4.4 Ceiling/Queues; §5.1; §6.5 Intelligent; §8 fixtures. **Question:** plan v0.1 §2 item 18.
- **Owner answer (verbatim, Response v1.2 §C.18):** APPROVED CHANGE TO SECOND WIND: release an eligible finite preallocated reserve when the remaining budget is insufficient for an otherwise eligible reaction (not only when exactly zero). Compute discounted cost without consuming discounts first. Use stable order, living eligible reserve owners, at most their snapshotted allowance per root, no replenishment or reset, no extra triggerable resource event, cumulative spend cannot exceed ceiling; multiple eligible reserves may release within ceiling if necessary. Only pay/consume discounts for successful paid activation. If still unaffordable, skip and log. Keep other side independent. Update spec/decision log and fixtures (including 1 remaining, cost 2, reserve 3; 2 remains after activation). Preserve finite chain guarantee.

### D-019 · Discount order [4B]

- **Rule:** Neural Efficiency (static) first, then Predictive Routing, then Optimized; minimum cost 1. A limited discount is consumed only if it actually lowered the successfully paid cost. Definition eligibility is respected.
- **Spec:** §4.4 Costs. **Question:** plan v0.1 §2 item 19.
- **Owner answer (verbatim, Response v1.2 §C.19):** Approve Neural Efficiency static first, Predictive Routing then Optimized, min cost 1. Consume limited discounts only if they actually lower the successfully paid cost. Respect definition eligibility.

### D-020 · Force Bolt mapping; Deep Freeze Freeze branch has no damage [4C]

- **Rule:** Force Bolt uses the original Elemental group's authored default type (Light/Flowing Physical, Hot/Volatile Fire, Cold Frost, Radiant Radiant, Resonant Sonic, Arcane Arcane) and Physical when the Elemental family is acquired without a group. Deep Freeze's Freeze branch (target Chilled) consumes Chill and applies Freeze without direct damage.
- **Spec:** §5.3. **Question:** plan v0.1 §2 item 20.
- **Owner answer (verbatim, Response v1.2 §C.20):** Approve Force Bolt mapping and Physical fallback; Deep Freeze's Freeze branch deals no damage.

### D-021 · primaryEffect mapping for all 86 actives (owner review before Resonant Relic) [4D]

- **Rule:** Before Resonant Relic is implemented, an explicit primaryEffect mapping for all 86 actives is prepared for owner review (this decision approves preparing it, not individual entries). Unsuitable actives are marked ineligible or get an explicitly defined partial effect. A repeat never replays the whole ability, never grants a turn or a new root and never bypasses capacity.
- **Spec:** §6.6 Resonant Relic. **Question:** plan v0.1 §2 item 21.
- **Owner answer (verbatim, Response v1.2 §C.21):** Approve preparing an explicit primaryEffect mapping for all 86 actives for owner review before implementing Resonant Relic (not approval of individual assignments). Mark unsuitable/ineligible or explicitly define partial effects where necessary. Repetition must not replay whole ability, grant fresh turn/root or bypass capacity. This is a 4D decision, not a foundation blocker.

### D-022 · Living Response, Capacitive/High Capacity, Collector, Fortunate [4C/4D]

- **Rule:** Living Response: ×1.25 on the raw eligible Predatory heal before the actual/excess split, no separate event. Capacitive / High Capacity: the gross chosen amount drives power, then the authored retention floor(gross/3) applies where applicable; net spent is tracked separately. Collector: excess per owner's chosen-active activation. Fortunate: the first eligible secondary effect, otherwise one paid Focus per action. Authored trigger limits and context are honoured; remaining ambiguity is asked, not extended to unrelated effects.
- **Spec:** §5.3. **Question:** plan v0.1 §2 item 22.
- **Owner answer (verbatim, Response v1.2 §C.22):** Approve Living Response x1.25 raw eligible Predatory heal before actual/excess split (no separate event); Capacitive/High Capacity use gross chosen amount for power, then authored retention floor(gross/3) where applicable, preserve net spent distinction; Collector excess per owner's chosen active activation; Fortunate first eligible secondary effect otherwise one paid Focus per action. Honor authored trigger limits and context. If ambiguity remains, ask rather than extending to unrelated effects.

### D-023 · Nectar uses A and healing-done modifiers [4C]

- **Rule:** Nectar's "healing power" is A with the applicable healing-done modifiers; no new stat; no healing modifier is applied twice.
- **Spec:** §6.2 Nourishing. **Question:** plan v0.1 §2 item 23.
- **Owner answer (verbatim, Response v1.2 §C.23):** Approve Nectar using A and applicable healing-done modifiers, not a new stat; avoid applying the same healing modifier twice.

### D-024 · Opportunist excludes own kills [4C]

- **Rule:** "Ally" excludes self unless explicitly stated, so Opportunist does not trigger on the owner's own kills.
- **Spec:** §6.1 Organic. **Question:** plan v0.1 §2 item 24.
- **Owner answer (verbatim, Response v1.2 §C.24):** Approve Opportunist excluding own kills; ally excludes self unless explicitly stated.

### D-025 · Lab export: clipboard first [4E]

- **Rule:** Small phone diagnostics/replays are exported via the clipboard. Large simulations primarily use Node CLI JSON/CSV. File/share export only later if size warrants, with separate approval for native changes; no new permission or network.
- **Spec:** §8 Simulation and replay output. **Question:** plan v0.1 §2 item 25.
- **Owner answer (verbatim, Response v1.2 §C.25):** Approve clipboard export for small phone diagnostics/replay. Large simulations primarily Node CLI JSON/CSV; file/share export later if size warrants, separate approval for native changes, no new permission/network.

### D-026 · Post-capture PvE identity boundary [Phase 6+]

- **Rule:** In future integration a monster receives its fixed primary PvE family and group immediately after a SUCCESSFUL capture, from the approved classification of its canonical object id. PvE identity, abilities, passives, specializations and stats never influence the existing pre-capture hunt (encounter, Hunter-vs-wild battle, capture); the two systems stay mechanically separate. The Combat Laboratory does not change the current capture flow. Existing captured monsters need a separately approved, save-compatible integration strategy. A derived primary-identity lookup is acceptable in principle; future classification revisions must not silently invalidate trained builds; migration/rollback of saved player choices needs separate approval.
- **Spec:** §1 Identity and progression; §1 Progression and preservation. **Source:** Owner messages of 2026-12-08 (direction brief; Response v1.2 introduction and §E).

### D-027 · Technical and test requirements for the engine and lab [4A–4F]

- **Rule:** As approved in Response v1.2 §D (quoted below): pure reusable JS engine shared by Node and the WebView; namespaced PvE IDs; hunting and PvE concepts kept separate; versioned data-driven numeric profiles; explicit handlers; seeded independent RNG streams; deterministic decision/replay API and event order; isolated dev-only memory-only UI; Web Worker for batches; full/summary/counters logs with identical outcomes; no new dependencies without approval; hunting code/data unchanged apart from isolated dev entry wiring at the appropriate milestone; all regression tests and baselines preserved; no storage/network/wall-clock dependence in the engine; expected outcomes tested independently; manual decisions inside paused chains; configurable emergency guards returning an unresolved diagnostic; measurements D1–D5; ceilings 16/32/64 and asymmetric rosters; no auto-nerfs or win-rate targets; early phone lab before the full registry.
- **Spec:** §8. **Source:** Response v1.2 §D.

### D-028 · Milestone order and gates [all]

- **Rule:** 4.0a orientation infrastructure (done) → owner review and prompt template (done) → 4.0b decisions/data intake and object-ID investigation (this) → 4A foundation → 4B primitives and Chain Capacity → 4E-1 early playable phone lab → 4C registry by family → 4D inheritance/rarity/specializations → 4E-2 full tools → 4F stress/performance. Each ends with test evidence, journal, checkpoint and an owner gate. A green build is not real-phone verification; no automatically promoted recovery points.
- **Spec:** §8 Milestones. **Source:** Response v1.2 §B.

### D-029 · Canonical object ids for PvE identity [Phase 6]

- **Rule:** Every new normal capture must carry a valid canonical object id before future PvE identity assignment; a current path that violates this is reported with a separately approved fix. Legacy monsters: ownership, capture history, stats and appearance are preserved; a canonical id is recovered only when unambiguous or owner-approved; no arbitrary assignment, deletion or permanent exclusion. Findings: `docs/pve/OBJECT_ID_INVESTIGATION.md`.
- **Spec:** §2 Taxonomy and approved assignments. **Source:** Response v1.2 §E.

### D-030 · Village Laboratory paused, not abandoned [—]

- **Rule:** Village development is paused during the PvE laboratory; its branch, work and recovery points are preserved. The village will later support monster development, training, rarity progression and PvE preparation.
- **Spec:** —. **Source:** Owner direction brief 2026-12-08; Response v1.2 introduction and §B.

## Verbatim owner requirements referenced above (Response v1.2)

### Introduction

```text
We reviewed your complete plan and accept the architecture and milestone order, with the clarifications below. Player enjoyment and earned power fantasy remain the highest design priorities; correctness, reliability and meaningful variety support those goals. All numerical rules are P0 test assumptions, not release balance. Challenge problems and ask for important missing decisions, rather than silently redesigning agreed mechanics. The Village Lab is paused, not abandoned. PvE identity becomes available immediately after successful capture in future integration, and does not affect the existing pre-capture hunt. No live integration now.
```

### §B Branch / milestones

```text
B. BRANCH / MILESTONES
Approved: feature/android-combat-lab from verified feature/android-village-lab checkpoint aaec121 (check actual ancestry, status, refs, CI and harness permissions first; report if mismatched; no bypass). Preserve Village Lab, its branch, all existing tags, build 22 / android-dev-b22 and owner-verified recovery points. Never force-push, rewrite history, uninstall or reset saves. If the harness prevents creating/pushing the named branch, stop and explain the safe option rather than using the stale website checkout. Approved milestone order: 4.0a orientation infrastructure and preservation audit -> owner review and definitive ChatGPT template -> 4.0b remaining decisions/data intake and object-ID investigation -> 4A foundation -> 4B primitives and Chain Capacity -> 4E-1 early playable phone lab -> 4C registry by family -> 4D inheritance/rarity/specializations -> 4E-2 full tools -> 4F stress/performance. Each ends with test evidence, journal, checkpoint and owner gate. A green build is not real-phone verification. No automatically promoted recovery points.
```

### §D Technical / test requirements

```text
D. TECHNICAL / TEST REQUIREMENTS
Approve pure reusable JS engine shared between Node and WebView, namespaced PvE IDs and separate hunting/PvE concepts, versioned data-driven numeric profiles, explicit handlers, seeded independent RNG streams, deterministic decision/replay API and event order, isolated dev-only memory-only UI, Web Worker for batches, and full/summary/counters logs with identical outcomes. No new dependencies unless separately justified/approved. Keep hunting code/data unchanged apart from isolated dev entry wiring at appropriate milestone; preserve all existing regression tests and their baselines. Ensure no permanent storage/network/wall-clock dependence in engine; diagnostic performance timing outside simulation. Test expected outcomes independently, not only fingerprints. Support paused manual decisions inside chains. Make emergency guards configurable; any guard hit returns unresolved diagnostic, never artificial win/loss. Measure D1 in 4B: roots by kind, both sides' paid activations per 100 simulated units, fan-out and queue size vs roster/status count; revisit in 4F. D2 measure costs-tier usage, Energy waste and basic frequency. D3 record longest actor wait, turn share and control uptime. D4 test logging invariance and replay. D5 test stable ordering. Test absolute ceilings 16/32/64 and asymmetric rosters as specified. Do not auto-nerf strong finite builds or enforce win-rate targets. Early phone lab before full registry approved. See master spec for all other requirements.
```

### §E Missing object ids (read-only investigation)

```text
E. INVESTIGATE MISSING OBJECT IDS — READ-ONLY, NO FIX YET
Trace current live camera recognition (all accepted candidate paths, alternative selection, confirmation and resolvePhoto), capture, current developer spawn, save loading/migrations, and legacy category/default/other paths. Identify whether any reachable CURRENT normal capture can produce null or noncanonical obj, distinguish code permissiveness from demonstrated reachability, and identify test/legacy/debug-only cases. Check existing fixtures and synthetic/representative legacy saves; do not inspect private player saves without permission or collect them. Report exact file/functions/conditions, tests or read-only reproductions, evidence limits and counts only if actually measured. Recommend safe future integration for legacy monsters: preserve ownership, capture history and all existing stats/appearance; recover canonical ID only when unambiguous or owner-approved, no arbitrary assignments/deletion/permanent exclusion. Every new normal capture should have a valid canonical ID before future PvE identity assignment; if current paths violate that, report and propose a separately approved fix. No recognition/hunting/capture/save changes now. Derived primary identity lookup is acceptable in principle; future classification revisions must not silently invalidate trained builds, and save choice migration/rollback needs separate approval. This investigation need not block abstract combat lab.
```

## 2026-12-08 — Phase 4.0b acceptance and Phase 4A brief (approved by the owner)

Source (verbatim): `sources/Owner_Phase_4.0b_Acceptance_and_4A_Brief_2026-12-08.txt`. Owner: "D-027 through D-030 are approved as written, with the detailed legacy-monster integration solution deferred until Phase 6."

### D-031 · Second Wind: released capacity is kept when the reaction stays unaffordable (clarifies D-018) [4B]

- **Rule:** If the released eligible reserves still do not cover the due reaction, that reaction is skipped and logged; the released capacity stays available to later eligible own-side reactions in the same root; no discount is consumed for the skipped reaction. All reserve, ceiling, ownership and finite-chain restrictions of D-018 stay. Fixture (4B): reserve-owner eligibility (snapshotted at root start, alive at release; no new reserve from copy/revival/joining) and no repeated release of the same reserve within a root.
- **Owner clarification (verbatim):** D-018: If eligible Second Wind reserves are released but the reaction remains unaffordable, skip the reaction and retain the released capacity for subsequent eligible reactions within the same root. Do not consume discounts for the skipped reaction. Preserve all existing reserve, ceiling, ownership and finite-chain restrictions. Add an appropriate fixture, including reserve-owner eligibility and preventing repeated release.

### D-032 · Attack attempt vs successful hit vs actual damage (clarifies D-017) [4A/4B]

- **Rule:** Three separate facts are recorded: an attack attempt (an action with a direct offensive damage component; one attack event per attack, even if every hit misses or no HP is lost), each successful direct hit (it may be fully prevented later, e.g. by Barrier/Shield, and is still a hit), and actual positive HP damage. Each trigger uses only the condition it explicitly names. Implemented in 4A as the events attack_initiated, hit / avoided, damage (positive HP loss only).
- **Owner clarification (verbatim):** D-017: Distinguish an attack attempt from a successful hit and actual damage. An action containing a direct offensive damage component remains an attack even if it misses or is prevented from dealing HP damage. Individual triggers must respect their explicitly authored conditions.

### D-033 · Legacy object ids: deferred to Phase 6; provenance may be unrecoverable (refines D-029) [Phase 6]

- **Rule:** No legacy-id implementation before Phase 6. A category default inferred during the v1/v2 migration can be indistinguishable from a genuinely recognised id afterwards; provenance is not assumed to be reconstructable where the evidence no longer exists. The detailed legacy-monster integration solution is decided in Phase 6 (D-027…D-030 approved as written).
- **Owner clarification (verbatim):** Legacy object IDs: defer implementation until Phase 6. Note that existing inferred category defaults may be indistinguishable from genuine recognized IDs after migration. Do not assume provenance can be reconstructed when the evidence no longer exists.

### D-034 · Provisional direct-damage formula for 4A (not permanent balance) [4A; reviewed at 4B]

- **Rule:** Provisional formula used and tested in 4A: damage = roundHalfUp( coef × A × (10000 + Σ outgoing bonus bp)/10000 × Π (incoming multiplier bp/10000) × crit × K / (K + D × (10000 − min(10000, Σ penetration bp))/10000) ), with coef in per-mille of the scaling stat (basic attack 800 = 0.8A), K = the profile defense constant (200), crit = profile crit multiplier (15000 bp = 1.5) on a critical direct hit, otherwise 1; minimum 1 for a positive eligible packet. Evaluated exactly with integer (BigInt) arithmetic and rounded once (half up), so every runtime gets the same result. Hit chance = clamp(accuracy − evasion, 5 %, 100 %) in basis points; a random roll is drawn only when the chance is strictly between 0 and 100 %. Crit chance (profile, 10 %) is rolled once per successful direct hit. In 4A the only modifier sources are lab fixtures; Guard, resistance, Vulnerability and family weakness will be incoming multipliers (D-008); Barrier, Shield and interception come in 4B. The exact formula and the multi-source rounding policy remain subject to the agreed 4B review.
- **Owner clarification (verbatim):** The exact damage formula and multi-source rounding policy remain subject to the agreed 4B review. Document and test the provisional direct-damage formula needed for 4A without treating it as permanent balance.

## 2026-12-08 — Phase 4A acceptance and Phase 4B brief (approved by the owner)

Source (verbatim): `sources/Owner_Phase_4A_Acceptance_and_4B_Brief_2026-12-08.txt` (section 1).

### D-035 · Neutral turn-order tie-breaking (replaces permanent team-A priority) [4B (pre-4B correction)]

- **Rule:** Event-order contract (implemented in 4B-pre, `docs/pve/ENGINE.md` §4): (1) when simulated time reaches timestamp T and the first normal turn at T is about to begin, every combatant with a valid ready turn at T forms the batch for T; (2) a batch is contested when both sides have at least one ready combatant; (3) the initial side priority is drawn once at battle creation from the dedicated RNG stream "tiebreak" (independent of "combat" and "ai:*"); (4) a contested batch is interleaved P1, Q1, P2, Q2, … (P = priority side, stable actor order within each side, the longer side's remainder appended in order); an uncontested batch uses stable actor order; (5) after a contested timestamp the priority alternates; it changes at most once per timestamp; (6) a batch member that is defeated, paused, delayed or otherwise no longer ready at T before its slot is skipped without reordering the others; (7) combatants that become ready at T while the batch is running (e.g. advanced to a full gauge) form a follow-up batch at T that uses the same priority value as T (if T's first batch was uncontested, the follow-up's use counts as T's single change) — FLAGGED for owner review; (8) timers, status ticks and expiries at T still run before any turn at T; granted extra turns, called attacks and reactions are not normal turns and never use or change the tie priority; gauge accumulation, overshoot and turn frequency are untouched; (9) the turn forecast applies the same rules to predicted ready times (including the remainder of a running batch) without changing any state or drawing random numbers.
- **Owner decision (verbatim):**

```text
Turn-order ties

Replace the current permanent Team A priority with a neutral, deterministic tie-breaking mechanism:

- Determine the initial side priority using the battle seed and a dedicated RNG stream, independent of combat and AI randomness.
- Alternate which side receives priority at successive simulated timestamps where both sides have combatants ready to act.
- Within a shared timestamp, interleave eligible combatants from opposing sides where possible, retaining stable actor order within each side. For example, A1 → B1 → A2 → B2, followed at the next contested timestamp by B1 → A1 → B2 → A2.
- Preserve the earned Speed advantage of faster combatants. Tie-breaking must not alter gauge accumulation, retained overshoot or actual turn frequency.
- Handle asymmetric rosters, defeated actors, newly ready actors, rescheduling and timeline manipulation consistently.
- Change side priority at most once per contested timestamp. Automatically granted attacks, reactions and extra turns must not manipulate tie priority.
- Ensure the upcoming-turn forecast uses the same ordering rules as the actual scheduler and does not mutate simulation state.

Define the precise event-order contract before implementation. Flag any consequential ambiguity rather than inventing additional gameplay rules.

Rerun the original mirror-match simulations using comparable scenarios and seeds, and report before/after results. Include side-swapped tests, asymmetric teams and deterministic replay verification. Measure remaining bias rather than artificially enforcing a 50% win rate.

Implement this correction before expanding the engine with Phase 4B mechanics.
```

### D-036 · Basic attack Energy timing approved [4A (as implemented)]

- **Rule:** A manually chosen basic attack grants the profile gain (+2) after its attack attempt resolves, whether it hits, misses or crits; capped; automatically called basic attacks grant none by default; a Stun-skipped turn grants none; the gain is part of the originating action root and never opens a new Chain Capacity budget.
- **Owner decision (verbatim):**

```text
Basic attack Energy recovery

Approve the current implementation:

- A manually chosen basic attack grants +2 Energy after resolving the attack attempt, regardless of whether it hits, misses or critically hits.
- The gain is subject to the Energy cap.
- Automatically called basic attacks grant no Energy by default.
- A turn skipped through Stun does not grant basic attack Energy.
- The Energy gain belongs to the originating action root and must not generate a fresh Chain Capacity budget.
```

### D-037 · Draw retained; integer arithmetic and RNG streams retained; outstanding verifications [4B / later]

- **Rule:** The draw (mutual defeat) outcome stays and is tested in 4B through recoil. Integer arithmetic and independent RNG streams stay. Outstanding verification requirements (not yet met): full release-package isolation verification (a complete release build checked by check-web.js) and actual Android runtime determinism (same fingerprints in the WebView on the phone). All P0 numbers remain provisional.
- **Owner decision (verbatim):**

```text
Other findings

- Retain the current draw outcome. Test mutual defeat through recoil or other applicable effects in 4B.
- Retain integer arithmetic and independent RNG streams.
- Keep full release-package isolation verification and actual Android runtime determinism as outstanding verification requirements.
- All P0 numerical values remain provisional.
```

### D-038 · P0 damage formula and modifier composition approved (provisional) [4B gate]

- **Rule:** The exact P0 formula of `docs/pve/ENGINE.md` §7 is approved as the provisional working rule: Strength modifies Attack once; outgoing bonuses add, incoming modifiers multiply; penetration adds, capped at 100 %; one final half-up rounding per packet; each Shock pulse is its own packet; Poison is aggregated per source per tick; Bleed packets are source-attributed with largest-remainder allocation. Not final release balance.
- **Owner decision (verbatim, Owner_Phase_4B_Acceptance_and_4E1_Brief_2026-12-08.txt):**

```text
1. Owner decisions at the 4B gate

Approve the P0 damage formula and modifier composition documented in ENGINE.md §7, including:

- Strength modifying Attack once.
- Additive outgoing bonuses and multiplicative incoming modifiers.
- Additive penetration capped at 100%.
- One final half-up rounding per damage packet.
- Individual Shock pulses as separate packets.
- Poison aggregated per source per tick.
- Source-attributed Bleed packets and deterministic largest-remainder allocation.

These remain provisional working rules, not final release balance.
```

### D-039 · Poison copy/transfer carry the remaining duration and the individual stacks; capped reapplication adds nothing [4B correction (engine 0.6.0)]

- **Rule:** Ordinary Poison application: added stacks refresh the shared duration to max(current expiry, now + 400) (never shortens). Copy/transfer carry the REMAINING duration (× durationBp / × 75 % for transfer, floor, min 1 unit) instead of a fresh 400; joining an existing pool, the shared expiry becomes max(current, carried) — never longer than either. Each copied/transferred stack keeps its own potency × ratio (floor, min 1 milli); copy assigns every stack to the copier, transfer keeps each stack's original owner; one application event per operation. A share of stacks (stacks_bp) takes the oldest stacks first. Bleed copy/transfer carry whole units × ratio (floor, min 1), never rounded up. Transfer ratio (default 75 %, spec §4.5) scales potency and duration; `potency_bp`/`duration_bp` (e.g. 10000 for the future Fluid Motion exception) override each. A Poison application that adds 0 stacks (cap 20) does not refresh and emits only `status_ignored` (reason capped); reactions can check `effects.poisonRoom` so a Poison-only reaction on a capped target is skipped as `no_effect` and not charged (D-011). An authored extend/refresh remains a separate op. Tests: `tests/pve-effects.js` "4B corrections".
- **Owner decision (verbatim, Owner_Phase_4B_Acceptance_and_4E1_Brief_2026-12-08.txt):**

```text
- Poison transfer and copy must not inadvertently reset the copied/transferred effect to a fresh full 400-unit duration when the operation specifies reduced remaining duration. Preserve the approved ordinary new-stack refresh behavior separately. Define and test interaction with an existing Poison pool without silently inventing extra duration.
- Copying mixed-potency Poison stacks must not assign every copied stack the first stack's potency. Preserve or correctly scale the selected individual stack potencies. Copy ownership belongs to the copier; transfer preserves original source attribution.
```

```text
- Verify transfer potency and duration scaling against the authored rules, including the future 100% Fluid Motion exception.
- Check zero-added capped Poison reapplication against D-010/D-011. Ordinary new-stack refresh requires actual added stacks; a separately authored extension or refresh may still apply. Avoid meaningless paid activations.
```

```text
8. Approve copy/transfer semantics subject to the corrections in section 3.
```

### D-040 · Conversion keeps its finite raw budget exactly; conversion into Poison/Bleed deferred to Alchemical (4D) [4B correction (engine 0.6.0) / 4D]

- **Rule:** Conversion into Burn or Shock: total = floor(remaining raw budget × 60 %); the total is split over the 3 ticks (Shock: 3 × 3 pulse packets) by largest remainder with equal weights, residual milli to the EARLIEST packets; no minimum potency, so the scheduled raw sum equals the total exactly (a zero total applies nothing; a zero-raw packet deals nothing). Final mitigated rounding (one half-up rounding, minimum 1 HP per positive packet, D-034/D-038) is a separate, later step and is not part of the raw budget. A `status_convert` event records budget, total and schedule. Copy/transfer of a converted status carry its remaining schedule scaled entry by entry (floor). Merging into an existing same-kind status follows ordinary D-010 reapplication with the floor mean per tick (residual not carried; flagged in ENGINE.md §16). Conversion into Poison/Bleed stays unimplemented until the Alchemical specialization (4D): initial raw budget 60 % of the actual remaining raw damage over three ticks, Poison keeps stack identity, Bleed keeps diminishing damage; the exact normalization and expiry policy goes to the owner before implementation; no free ticks, no silent budget increase.
- **Owner decision (verbatim, Owner_Phase_4B_Acceptance_and_4E1_Brief_2026-12-08.txt):**

```text
Conversion into Poison and Bleed is deferred until the Alchemical specialization in 4D. The intended initial raw converted budget remains 60% of the consumed status's actual remaining raw damage, distributed over three ticks. Poison should retain its stack identity; Bleed should retain diminishing damage. Prepare the exact normalization and expiry policy for review before implementation. Do not introduce free additional ticks or silently increase the converted budget.
```

```text
- Burn/Shock conversion must not increase the initial finite raw budget through rounding or minimum-potency enforcement. Allocate residual raw units deterministically. Explicitly distinguish this from final mitigated damage rounding. Test very small budgets and uneven allocations.
```

```text
10. Accept current Burn/Shock conversion coverage temporarily.
```

### D-041 · Reflection keeps the received damage type, ordinary Defense; mixed-type hits reflect once [4B gate]

- **Rule:** Reflection is a non-direct packet against the attacker with ordinary Defense mitigation and the received damage type. A direct hit is always ONE packet (D-038) whose `damage` event carries the hit's authored damage type, even when an extra component (e.g. typed Empowerment) has another type; reflection uses that type and produces exactly one reflection packet per HP-loss event (no per-component duplication). Tested.
- **Owner decision (verbatim, Owner_Phase_4B_Acceptance_and_4E1_Brief_2026-12-08.txt):**

```text
Reflection retains the received damage type and uses ordinary Defense mitigation. For mixed-type direct hits, explicitly document the reflected type selection without duplicating reflection packets.
```

```text
6. Approve reflection as above.
```

### D-042 · Empowerment retained after a full miss; consumed on the first successful eligible direct hit [4B gate]

- **Rule:** An attack whose every hit misses keeps Empowerment (normal expiry 200 still applies); the first landed eligible direct hit consumes it. A hit blocked by Barrier or absorbed by Shield is a landed hit (consumes it).
- **Owner decision (verbatim, Owner_Phase_4B_Acceptance_and_4E1_Brief_2026-12-08.txt):**

```text
Empowerment is retained after an entirely missed attack, subject to normal expiry, and consumed on the first successful eligible direct hit. Barrier or Shield preventing HP damage does not make that landed hit a miss.
```

```text
7. Approve Empowerment as above.
```

### D-043 · Newest Taunt replaces; same-timestamp follow-up batch approved; explicit recovery/expiry roots retained [4B gate]

- **Rule:** Taunt: newest replaces the previous one; only chosen single-target offensive actions are constrained. D-035 point 7 (follow-up batch at the same timestamp keeps T's priority; extra actions cannot manipulate it) is approved. Every recovery boundary and expiry keeps its own explicit root; an empty-root optimization is deferred until measurements warrant it and must then preserve semantics, capacity, replay and diagnostics.
- **Owner decision (verbatim, Owner_Phase_4B_Acceptance_and_4E1_Brief_2026-12-08.txt):**

```text
The newest Taunt replaces the previous one. Retain the approved chosen-action targeting restrictions.

Approve the same-timestamp follow-up turn-group rule, preserving priority and preventing extra actions from manipulating it.

Retain explicit recovery and expiry roots for now. Defer empty-root optimization until measured performance warrants it. Any future optimization must preserve simulation semantics, capacity, replay and diagnostic consistency.
```

```text
11. Approve newest Taunt replacing previous, with chosen-action restrictions.
```

```text
17. Retain explicit roots.
```

### D-044 · ENGINE.md §15 interpretations reviewed (4B) [4B gate]

- **Rule:** All 18 interpretations of ENGINE.md §15 are approved or accepted as listed, with these conditions: Regenerative's additive timed healing stays an authored exception to strongest-wins Regeneration (4C); copy/transfer only with the D-039 corrections; Burn/Shock conversion accepted temporarily (D-040); defeat snapshots all marks and status provenance later authored triggers need; first-living-ally called attacks are a synthetic fixture only (real abilities define eligibility). Shield edge cases verified (D-039 test block): fractional consumption under Corrosion, zero-capacity grants exhausted without an absorb event, break attributed to the packet's actor; `shield_absorb` lists only grants with positive absorption; a partial absorption that empties a grant (efficiency > 100 %) now emits `shield_break` (was removed silently — corrected).
- **Owner decision (verbatim, Owner_Phase_4B_Acceptance_and_4E1_Brief_2026-12-08.txt):**

```text
2. Review of ENGINE.md §15 interpretations

1. Approve ordinary strongest-wins Regeneration. Explicitly preserve authored exceptions, particularly Regenerative's additive timed healing.
2. Approve integer Bleed pool and source attribution.
3. Approve Poison per source and Shock per pulse.
4. Approve ordinary mitigation for status damage, bypassing Guard and Barrier but not Shield.
5. Approve shield consumption rounding and overflow behavior; test fractional consumption and positive absorption attribution.
6. Approve reflection as above.
7. Approve Empowerment as above.
8. Approve copy/transfer semantics subject to the corrections in section 3.
9. Approve detonation attribution to the detonating actor.
10. Accept current Burn/Shock conversion coverage temporarily.
11. Approve newest Taunt replacing previous, with chosen-action restrictions.
12. Approve Stun until consumed and cleansable Freeze.
13. Approve interception of eligible single-target direct hits only.
14. Approve effect clearing on defeat; snapshot all relevant marks and status provenance needed by later authored triggers.
15. Accept first living ally selection as a synthetic fixture only. Real called-attack abilities define eligibility and choice.
16. Approve living-owner reaction matching for the current authored rules.
17. Retain explicit roots.
18. Approve Safety Net's teammate definition including self.

Record these decisions and deferred requirements in new dated decision entries and corresponding spec amendments. Preserve source history.
```

```text
- Verify fractional shield-consumption edge cases, zero actual absorption and break attribution.
```

### D-045 · Phase 4E-1 early playable phone Combat Laboratory; presentation rules; deferred items [4E-1]

- **Rule:** Scope as quoted: a developer-only, lazy-loaded, memory-only Combat Laboratory in the Android debug APK (Settings → Developer & testing), running the same engine as Node; synthetic presets; manual decisions; AI through the legal decision interface; timeline; inspection; Chain Capacity display; log; seed/restart/replay; clipboard export; accelerating chain playback (P0 seed: faster after 3 and after 10 reactions) that never changes outcomes, time, RNG or fingerprints. Deferred (recorded, not implemented): Alchemical Poison/Bleed conversion normalization (4D); explicit primaryEffect review before Resonant Relic; legacy object IDs (Phase 6); full registry balance diagnostics (after 4C); release-package isolation and real-phone determinism until verified.
- **Owner decision (verbatim, Owner_Phase_4B_Acceptance_and_4E1_Brief_2026-12-08.txt):**

```text
6. Combat presentation and enjoyment

Implement a minimal but readable event playback system, including our approved accelerating chain presentation:

- Early chain events remain individually understandable.
- Longer repeated chains progressively accelerate or compress their presentation.
- Provide a faster playback option and a way to skip lengthy playback to its resolved summary.
- Retain the full event log and important outcome information.
- Clearly show when a chain terminates and why.
- Presentation speed, skipping and animations must never alter engine outcomes, simulated time, RNG or replay fingerprints.
```

```text
Record all deferred items, including:

- Alchemical Poison/Bleed conversion normalization in 4D.
- Explicit primaryEffect review before Resonant Relic implementation.
- Legacy object ID integration in Phase 6.
- Full registry balance diagnostics.
- Release isolation or real-phone verification still outstanding.
```

### D-046 · Quick Action and flexible Main/Quick order (supersedes the bonus-before-main sequence) [4E-1 revision (engine 0.7.0)]

- **Rule:** Player-facing *Bonus Action* → **Quick Action** (supplementary, order-neutral; no extra Speed, gauge progress or separate turn). A normal, non-skipped turn: exactly one chosen Main Action (required) and at most one Quick Action (optional), in either order. The engine keeps explicit per-turn slot state (`S.turn.used = { main, quick }`); one decision request (`slot: 'turn'`) offers both categories with each option's `slot`, `used` and `canEnd`; an executed action consumes its slot (a used slot is shown as `slot_used`); `{ end: true }` (End Turn) is accepted only after the Main Action while the Quick slot is unused; the turn ends by itself once both slots are used or no legal Quick Action remains (no pointless End Turn); invalid choices consume nothing. Legality is recalculated after each action's root has fully resolved (Energy, statuses, cooldowns, deaths, targets). Each chosen action keeps its own root; turn-start/turn-end roots, timing (no time passes between the actions), gauge consumption, recovery, ticks and the D-035 tie order are unchanged. Granted extra turns stay Main-only inside the granting root and never reset or reuse the normal turn's slots; called attacks and reactions consume no slot; a paused root resumes with the slot state intact. Stun, Silence, Taunt, defeat and battle end unchanged. Costs, cooldowns (the Quick tier keeps the legacy profile keys `costs.bonus_low` / `cooldowns.bonus_low`), loadout rules and coefficients unchanged. Internal slot id `'quick'` (was `'bonus'`); root kind `quick`; event `end_turn_chosen` (was `bonus_skipped`). Replay format `snapmon-pve-replay-2`; build-31 records (`-1`, engine ≤ 0.6.0) are rejected with an explanation. AI policies adapted only to the new request (damage-first keeps its habits; random treats End Turn as one option). Interpretations made: (a) with no Quick Action equipped or none legal after the Main Action, the turn ends without a request; (b) a Quick Action's own consumption happens when it is executed, so a Quick Action that defeats the actor ends the turn without the Main Action (defeat exception). Status update: the complete release-package isolation check of D-037 was met in CI run 31 (full release configuration and unsigned release APK), see ENGINE.md §2.
- **Spec:** §3 (main/bonus bullet), §4 turn boundary, §5 roots — marked v1.1 amendments.
- **Owner decision (verbatim, Owner_Phase_4E1_Revision_Quick_Actions_2026-12-08.txt):**

```text
2. Approved gameplay change

Rename the player-facing term Bonus Action to Quick Action throughout the new PvE system.

Quick Action is supplementary and order-neutral. Its name does not imply additional Speed, accelerated gauge progression or a separate turn.

Replace the mandatory bonus-before-main sequence with flexible ordering.

During an ordinary, non-skipped turn:

- Exactly one chosen Main Action is required.
- At most one optional Quick Action may be used.
- Either action may be performed first.
- Both action categories are available for inspection and selection from the beginning of the turn.
- Executing an action consumes its corresponding action slot.
- Once consumed, that slot cannot be used again during the same normal turn, regardless of how many abilities of that category are equipped.
- The player may decline to use the Quick Action.
- Once both slots have been consumed, the turn ends automatically after all immediate effects and reactions resolve.
- If the Main Action has been used but an unused Quick Action remains available, the player may use it or explicitly end the turn.
- Do not require a pointless End Turn confirmation when no Quick Action is equipped or no legal Quick Action remains after the Main Action.
- The player cannot voluntarily end an ordinary turn without performing its Main Action.
- Preserve existing exceptions for Stun, defeat, battle termination and other explicitly authored mechanics.

Examples of intended behavior:

- Quick Action → Main Action → turn ends.
- Main Action → Quick Action → turn ends.
- Main Action → End Turn, preserving unused Energy.
- Basic Attack generates Energy → newly affordable Quick Action becomes available.
- Quick Action generates Energy or applies a buff → newly affordable or enhanced Main Action becomes available.
- Quick Action defeats an enemy → Main Action may target another living enemy.
- Main Action defeats an enemy → Quick Action may target another living enemy.

If the battle ends during either action, do not request another decision.

Preserve all existing Energy costs, cooldowns, loadout rules and numerical coefficients. Quick Actions still occupy ordinary equipped ability slots. This change does not grant an additional loadout slot.
```

```text
4. Engine and causal integrity

Implement explicit per-normal-turn action-slot consumption state rather than relying on a fixed bonus → main stage sequence.

Preserve every existing approved causal and scheduling rule except the action-order restriction being superseded:

- Each independently chosen Main Action and Quick Action starts its own Chain Capacity root.
- Turn-start and turn-end retain their independent roots.
- All immediate descendants of an action retain its originating root, budgets, queue and RNG state.
- Finish resolving the current action's immediate root before allowing another independent chosen action.
- No simulated time passes between Main and Quick Actions belonging to the same normal turn.
- No intervening ordinary enemy turn between the two actions.
- Do not duplicate global Energy recovery, status ticks, gauge consumption or normal-turn start/end events.
- Preserve neutral same-timestamp ordering.
- Preserve the existing main-only rule for explicitly granted extra turns.
- Granted extra turns, called attacks and automatic reactions must not reset or duplicate the original normal turn's Main or Quick Action entitlement.
- A paused root containing a granted extra turn must resume correctly, preserving the original normal turn's consumed slots.
- Preserve current Stun, Silence, Taunt, defeat and action-legality rules.

Do not silently expand the semantics of granted actions or invent new exceptions.

If an existing authored mechanic creates a genuinely ambiguous interaction with flexible ordering, report it explicitly rather than silently deciding a consequential new rule.
```

```text
5. AI, replay and determinism

Adapt the decision interface, AI policies, CLI simulator, manual laboratory control and auto-play to support flexible ordering.

AI must make legal deterministic choices without repeatedly requesting an optional action or becoming stuck waiting for End Turn. Keep AI changes limited to supporting the revised turn model; do not undertake a balance or AI strategy overhaul.

Update replay recording, fingerprints and deterministic state serialization to represent the revised decision model and action-slot state.

Increment the engine version appropriately.

Old Build 31 replay compatibility must not be silently misrepresented. Either support old replay semantics correctly or reject incompatible engine/replay versions with a clear explanation. These are experimental laboratory replays, not player saves.

Regenerate expected deterministic fixtures for the revised engine. Explain why any fingerprints or simulation outcomes changed.

Preserve independence from playback speed, animation, compression, skipping and inspection.
```
