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

### D-047 · Finite, budget-aware merge of converted Burn/Shock (Q8; supersedes the D-040 floor-mean merge) [4E-1 revision (engine 0.8.0)]

- **Rule:** When a finite (converted) packet schedule meets an existing Burn/Shock — or any Burn/Shock application meets an instance that already has a schedule — the engine merges by POSITION on the existing instance's cadence: position k = its k-th upcoming tick (a converted schedule's first packet therefore lands on the existing next tick, never an extra tick). Where both have a packet the stronger one (raw sum of its pulses) is kept, ties keep the existing packet, and the weaker packet is lost, never added; positions only one side has keep that side's packet (with its owner). The result is a finite schedule whose expiry is its last packet. Example (owner): existing 100 raw with one tick left + converted 10/10/10 → 100, 10, 10 (lost 10). The total can never exceed existing remaining raw + incoming converted raw; `status_refresh` (merge: finite) reports the lost raw. An ordinary application onto a scheduled instance becomes its own n-tick schedule (n = ticks a fresh instance would get) and merges the same way. A scheduled instance has NO packets beyond its list (no fallback to an ordinary potency); an authored extension adds time but no packets (future abilities that add damage must say so). Ordinary strongest-wins (D-010) for ordinary-on-ordinary is unchanged. Conversion into Poison/Bleed stays deferred (D-040, Phase 4D).
- **Spec:** §4.5 detonation/conversion row — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
### Q8 — Preserve finite conversion damage budgets

The owner agrees that converting a damaging status into Burn or Shock must not unintentionally extend a stronger existing status at its original potency.

Preserve the approved finite conversion calculation, deterministic residual allocation and distinction between raw damage and final mitigated damage rounding.

For example, consider:

- Existing Burn: 100 raw damage, one tick remaining.
- Converted Burn: 10 raw damage per tick, three ticks remaining.

The conversion must not cause the existing 100-potency Burn to deal three ticks of 100.

The combined remaining raw damage must not exceed the sum of the pre-existing effect's remaining raw budget and the permitted incoming conversion budget.

Preserve ordinary strongest-wins reapplication for ordinary authored Burn/Shock applications. Conversion must have a distinct, finite-budget-aware merging policy.

Recommended implementation interpretation:

- Preserve the existing status's scheduled damage and cadence where possible.
- At overlapping eligible tick positions, preserve strongest-wins behavior rather than freely adding two ordinary instances of the same status.
- Any additional duration attributable to conversion may contain only damage supported by the remaining converted budget.
- Never extrapolate a converted schedule's ordinary potency after its finite packets are exhausted.
- Do not silently duplicate residual packets or create free bonus ticks.
- An ordinary refresh must not accidentally turn a finite converted schedule into an unlimited ordinary damage schedule.

For aligned ticks in the example above, a resulting schedule of 100, 10, 10 is consistent with the intended strongest-wins and finite-budget rules; 100, 100, 100 is not.

Inspect the actual implementation and select the simplest deterministic merge representation satisfying these requirements. Document the exact technical interpretation, including any budget lost through strongest-wins overlap, timing or rounding.

Test conversion into an empty target, ordinary existing Burn/Shock, weaker and stronger existing effects, previously converted effects, unequal remaining durations, partially consumed schedules, tiny budgets and uneven residual allocation.

Also address the previously identified fallback risk when a finite converted schedule expires or is refreshed/extended. No undocumented fallback damage is permitted.

Explicitly authored future abilities that extend or add damage to a status may define their own additional effects, but do not implement those exceptions speculatively.

Conversion into Poison/Bleed remains deferred to Alchemical in Phase 4D.
```

### D-048 · Copied/transferred Poison keeps its own remaining duration (Q9; supersedes the D-039 shared max) [4E-1 revision (engine 0.8.0)]

- **Rule:** Each Poison stack has an insertion number and an expiry. ORDINARY stacks (direct applications) share one expiry, refreshed by every ordinary application that adds stacks to max(current, now + 400); stacks that arrive by COPY or TRANSFER carry their own remaining time (× duration ratio, floor, min 1 unit) and never inherit the ordinary refresh. Stacks with the same expiry form a cohort. The Poison instance ticks on its one cadence over the stacks still active (expiry ≥ tick time), one packet per source per tick (D-009), as one tick root; each cohort expiry prunes its stacks (`status_stack_expire`) after the tick at that time; the effect ends with its last cohort. Remaining budget, detonation and conversion sum potency × remaining ticks per cohort. Copy/transfer of a mixed pool carries every selected stack's own remaining time. An authored extend moves every cohort by the same amount. Cap 20 across all cohorts; cleanse removes the whole Poison. Copy owner = copier, transfer keeps each stack's owner. Rounding: potency floor with a 1-milli minimum, duration floor with a 1-unit minimum, Bleed units floor with a 1-unit minimum (these minimums are the documented exceptions to strict downward rounding).
- **Spec:** §4.5 status operations row — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
### Q9 — Independent duration for copied/transferred Poison

Owner decision: do not share duration when copied or transferred Poison joins an existing Poison pool.

Example:

- Target has eight existing stacks with 100 time units remaining.
- Four copied stacks arrive with 250 time units remaining.

Expected:

- The original eight expire after their remaining 100 time units.
- The four incoming stacks expire after their remaining 250 time units.
- Neither group inherits the other's longer or shorter duration merely because they share a target.

The reverse case must also work.

Implement independent remaining expiry for carried stacks or deterministic expiry cohorts, without unnecessarily duplicating the entire Poison subsystem.

Preserve:

- The total 20-stack cap across the target's Poison.
- Individual stack potency.
- Original source ownership on transfer.
- Copier ownership on copy.
- Existing approved potency/duration scaling.
- Ordinary new-stack refresh behavior for ordinary Poison applications.
- No refresh when a capped ordinary application adds zero stacks.
- Poison cleansing as removal of the entire Poison effect unless a specific authored mechanic explicitly says otherwise.
- Source-attributed damage aggregation.

Implementation interpretation for mixed pools:

- Ordinary Poison stacks may retain their established shared refresh behavior.
- Independently carried stacks must not inherit that ordinary refresh merely because they coexist with ordinary stacks.
- Subsequent copying/transferring must carry each selected stack's actual remaining duration, not a single maximum duration for the whole target.
- Explicit authored extension or refresh operations should have documented semantics; do not inadvertently extend every cohort through a generic ordinary application.
- Preserve the existing tick cadence where appropriate and prohibit free immediate damage ticks from copying/transferring.

Use a deterministic representation that respects expiry ordering, remaining-budget calculations, detonation, conversion and source-specific damage.

Do not create a new independent Chain Capacity root for every Poison stack. Preserve the existing meaningful aggregation of Poison packets per source at a tick and avoid accidental capacity multiplication merely because different expiry cohorts now exist.

Update status inspection to expose different remaining durations clearly, grouping stacks where sensible.

Test mixed-potency, mixed-source and mixed-duration pools, both directions of duration inequality, partial expiration, cap handling, ordinary reapplication, repeated copying/transferring, cleansing, remaining-budget calculations and deterministic replay.

Check transfer rounding documentation: current minimum-unit exceptions must be distinguished from strict downward rounding. Avoid unrelated numerical balance changes.
```

### D-049 · Newest Poison stacks first (Q10) [4E-1 revision (engine 0.8.0)]

- **Rule:** When only a share of a Poison pool is copied (`stacks_bp`, n = max(1, floor(count × share))), the n NEWEST stacks by insertion order are selected (application order; stacks applied in one step keep their listed order; a copied/transferred batch keeps its source order). When the recipient's cap limits a batch, the newest entries of the batch are the ones accepted. Potencies, remaining times and ownership rules of D-048 apply.
- **Spec:** §4.5 status operations row — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
### Q10 — Copy newest Poison stacks first

Owner decision: newest stacks first when copying only a fraction of a Poison pool.

For four stacks ordered from oldest to newest, copying 50% selects stacks three and four.

Preserve the selected stacks' individual potencies, remaining durations and the existing copy-ownership rule.

Define newest by deterministic application/insertion order, not strongest potency.

Use stable ordering for stacks applied simultaneously. Preserve a deterministic and documented order when a copied or transferred batch contains multiple stacks.

When recipient capacity limits the number accepted, ensure selection and insertion behavior remain consistent with newest-first priority.

Do not change the existing percentage-to-stack-count rounding policy unless a genuine defect requires correction.

Test partial copying, equal-potency and mixed-potency stacks, same-timestamp applications, heterogeneous expiries, recipient cap and repeated copies.
```

### D-050 · Mandatory End Turn (supersedes the D-046 automatic turn end) [4E-1 revision (engine 0.8.0)]

- **Rule:** A normal, non-skipped turn ends only through an explicit End Turn decision `{ end: true }`, accepted once the Main Action has resolved — also when both slots are used, Energy is 0, or no Quick Action is equipped or legal. Before the Main Action End Turn is refused. The request carries `canEnd` (Main done) and `complete` (Main done and nothing else legal). One deterministic decision model for player, AI and auto-play (the AI policies submit End Turn themselves). While the engine waits, no simulated time passes, nothing is drawn and the fingerprint does not change; how long a person waits is not recorded. End Turn starts the existing turn-end root, no extra root. Unchanged: flexible Main/Quick order (D-046), one turn start/end, roots, Stun skip, defeat, battle end (no request), Main-only extra turns inside their root (they end when their action resolves; no End Turn).
- **Spec:** §3 main/Quick bullet and §4 turn boundary — marked v1.1 amendments.
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
## 4. Mandatory manual End Turn

The owner reports that automatic progression causes their own monster's actions and the enemy's actions to blend together.

Owner decision: the player must explicitly decide when to end their normal turn, even when there are no remaining usable actions.

This supersedes D-046's automatic turn-ending behavior for completed ordinary player-controlled turns.

Retain flexible Main/Quick ordering:

- One required Main Action.
- At most one optional Quick Action.
- Either order.
- Used slots cannot be reused.
- Both action categories remain visible during the normal turn.

New turn-completion behavior:

- The End Turn button is always visible during a manually controlled normal turn.
- Before a Main Action has been performed, End Turn is disabled.
- During action or reaction playback, End Turn is disabled until the current action and all immediate descendants have resolved.
- After the Main Action has resolved, End Turn becomes available.
- Using both action slots must not automatically advance the turn.
- Having no Energy must not automatically advance the turn.
- Having no legal or equipped Quick Action must not automatically advance the turn.
- The player can inspect the resulting battlefield, statuses, log and timeline indefinitely before pressing End Turn.
- Only pressing End Turn allows the ordinary completed turn to finish and the next combatant to proceed.

When playback is skipped, resolve to the current player's completed action state, not the next combatant's turn.

Prefer a single deterministic engine turn-completion decision model used by both manual play and AI. AI and auto-play should automatically submit the appropriate legal End Turn decision, without requiring human confirmation.

Do not introduce a separate wall-clock-dependent combat engine or make battle fingerprints depend on how long the player waits.

Preserve:

- No simulated time passing while awaiting input.
- One normal-turn start and one normal-turn end.
- Independent chosen Main, Quick, turn-start and turn-end roots.
- All existing causal budget and reaction rules.
- No repeated recovery, ticks or gauge consumption.
- Existing Stun skip, defeat and battle termination rules.
- Existing main-only granted extra turns within their originating roots.

If a granted extra turn, defeat or other exception affects the boundary, make it clear through presentation rather than silently changing the underlying mechanic.

End Turn itself must not create an additional independent action root beyond the already approved turn-end root.
```

### D-051 · Ordinary Taunt may be satisfied by a Quick Action (Q11); stronger Taunt variants deferred [4E-1 revision]

- **Rule:** Retained as implemented: an eligible chosen single-target offensive Quick Action (e.g. jab) must target the taunter and consumes an ordinary Taunt, after which the Main Action may target anyone — in either order. Newest Taunt replaces (D-043); AoE, called attacks and reactions are not constrained. Future design possibility (not implemented, no rules decided): stronger Taunt variants that also forbid Quick Actions.
- **Spec:** §4 controls row (no change; recorded).
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
### Q11 — Ordinary Taunt and Quick Action counterplay

Owner decision: retain current ordinary Taunt behavior.

An eligible chosen single-target offensive Quick Action may satisfy and consume ordinary Taunt, allowing a subsequent Main Action to target another enemy.

Preserve existing behavior for eligible Main Actions, targeting restrictions, charges, newest-Taunt replacement, AoE, called attacks and automatic reactions.

Record a future design possibility for stronger Taunt variants that specifically prohibit Quick Actions.

Do not implement stronger Taunt variants now. Their exact restrictions, duration, consumption rules, availability and balance remain future design decisions.

Q11 ordinary Taunt is settled. Stronger variants are a separate deferred feature, not an unresolved blocker for the current laboratory.
```

### D-052 · Effective combat stats and readable effects in the lab [4E-1 revision (engine 0.8.0)]

- **Rule:** The engine view exposes base and effective stats from the SAME modifier source the attack code uses (`ops.statMods`: Attack × (1 + strongest Strength), Defense × (1 + strongest Fortification), accuracy + Precision, evasion + Evasion, crit + Focus; Speed × gauge rate incl. Haste/Chill). The lab shows e.g. "Attack 125 (+25; base 100)". Modifiers that depend on the incoming attack, type or effect (Vulnerability, Guard, Resistance, Exposure, Decay, Corrosion, Reflection) are listed as conditional, never folded into one number. Effect identifiers are shown as readable names (gauge_lock → Gauge Lock); durations as units left plus end time, with the note that time is simulated (Speed 100 = one gauge cycle per 100 units).
- **Spec:** Lab presentation (no rule change).
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
## 7. Effective combat stats and readable effects

The owner inspected a monster with base Attack 100 and an active +25% Strength effect. The inspection sheet still displayed Attack 100, making the practical effect unclear.

Display base and effective combat values where meaningful.

Examples:

- Attack 125 (+25; base 100).
- Speed 125 effective gauge rate, base Speed 100.
- Clearly identify temporary modifiers and their actual contribution.

For stats that depend on the incoming attack, target, damage type or conditional effects, do not display a misleading universal effective value. Explain conditional modifiers separately.

Reuse the engine's actual calculation logic rather than independently recreating formulas in the UI.

Present internal effect identifiers as human-readable names, for example:

- gauge_lock → Gauge Lock
- strength → Strength

Make remaining duration understandable. Explain that simulated time is not wall-clock seconds and that Speed 100 normally completes a gauge cycle in 100 time units.

Display expiration time alongside remaining duration where useful for laboratory diagnostics.

Preserve access to source, potency, charges, stacks, remaining duration and relevant raw diagnostic values.
```

### D-053 · Seeded 50/50 team priority per contested timestamp (supersedes the D-035 alternation) [4E-1 revision (engine 0.8.0)]

- **Rule:** At every timestamp where both teams have ready normal turns, one draw from the dedicated "tiebreak" stream (`below(2)`: 0 → A first) decides which team goes first; stable within-team order and interleaving (D-035 points 4, 6, 8) stay. One draw per contested timestamp; a follow-up batch at the same timestamp reuses it; uncontested timestamps draw nothing; no draw at battle creation; extra turns and called actions never draw or change it. Only priority is random — never Speed, gauge or overshoot. The forecast replays the same rule with a COPY of the stream's counters (counter-based RNG), so it shows exactly the draws the scheduler will make if nothing changes, and inspecting/scrolling/re-rendering never consumes or rerolls them. Equal-Speed 1v1: one turn each per timestamp, so at most two consecutive natural turns (verified over 200 seeds; report `docs/pve/reports/TIE_PRIORITY_SEEDED_2026-12-09.md`).
- **Spec:** §4 time/tie order (after the D-035 amendment) — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
## 8. Seeded randomized priority at contested timestamps

The owner found the strict alternating equal-time priority rule too predictable.

In an equal-Speed 1v1, the existing rule repeatedly produces:

A → B → B → A → A → B → B → A.

Owner decision: replace strict alternation with independent seeded 50/50 team priority at each contested timestamp.

Important: randomize priority only, never Speed or action-gauge progression.

Requirements:

- When opposing teams have eligible normal turns at exactly the same timestamp, select which team goes first using a fair 50/50 seeded draw.
- Retain stable within-team ordering and interleaving between teams.
- Make one priority draw per contested timestamp, not one draw per actor.
- Follow-up eligible turn batches at the same timestamp retain the priority already chosen for that timestamp.
- Non-contested timestamps do not consume tie-breaking draws.
- Extra turns and called actions cannot manipulate or reroll tie priority.
- Use the dedicated tie-breaking RNG stream, independent of combat and AI randomness.
- Preserve deterministic replays.

The upcoming timeline must preview the same future tie-breaking results that the scheduler will use, assuming no intervening changes.

Inspection, forecast recalculation, scrolling, tooltip display, playback speed and repeated viewing must not consume or reroll the actual RNG stream.

Use a non-mutating copied/preview RNG state or another deterministic mechanism that preserves this property. If future actions change which timestamps are contested, update the forecast consistently and identify it as conditional.

### Maximum consecutive turns requirement

For a 1v1 with identical effective Speed, synchronized gauge eligibility and no timeline manipulation or skipped/granted turns:

- Both monsters receive exactly one normal turn at each shared eligibility timestamp.
- Either monster may act twice consecutively across the boundary between two timestamps.
- Neither monster may act three or more consecutive natural turns solely because of tie-breaking RNG.

This should be guaranteed by correct timestamp batching, not by an artificial global consecutive-turn cap.

Preserve legitimate longer sequences caused by genuine Speed differences, gauge Advance/Delay, Haste, Chill, Freeze, Stun, unequal rosters, defeat or explicitly granted extra actions.

Repeat the prior mirror-battle and side-swap diagnostics with sufficient seeds.

Report team bias, priority distribution, observed turn streaks and variation. Do not automatically rebalance abilities based on the results.
```

### D-054 · Turn separation and slower playback in the lab (provisional presentation) [4E-1 revision]

- **Rule:** Playback is cut into segments, one per resolved decision, each carrying the engine view and forecast taken right after it, so cards, effects and the timeline always match the playback position (later enemy results are never shown early). Turn start/end lines ("▶ … TURN START", "■ … turn over") separate turns in the log; extra actions are labelled as granted, not a normal turn; the acting combatant is highlighted; a turn bar says whose turn it is and when the player's turn is complete and waits for End Turn. End Turn is always visible in a manual turn, disabled before the Main Action and during playback. Skip shows everything resolved up to the next decision. Pacing halved: 1,040 ms per event (was 520), 340 ms accelerated (was 170); acceleration after 3 and compression after 10 reactions kept; speeds 0.5×, 1×, 2×, 4×. Provisional; no effect on simulated time, RNG or results.
- **Spec:** Lab presentation (no rule change).
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
## 5. Clear separation between combatant turns

The owner needs to understand when one combatant finishes acting and another begins.

Improve turn presentation through clear, compact visual cues:

- Distinct active-combatant highlighting.
- Readable turn-start and turn-end messages.
- Clear separation between the player's actions and subsequent enemy actions.
- A visible indication when the player's turn is complete and waiting for End Turn.
- Log grouping or visual separators between normal turns.
- Clearly distinguished extra actions and reactions, without implying they are ordinary turns.

Ensure the presented HP, Shield, Energy, effects, timeline and active combatant correspond to the current playback position.

Do not reveal an enemy's already-calculated future damage while the previous action is still being presented.

Avoid excessive full-screen interruptions, mandatory confirmations during enemy turns or decorative animation work. This remains a functional laboratory.
```

```text
## 6. Reduce default combat playback speed by half

Owner decision: current combat events happen too quickly. Try 50% of Build 34's default playback speed.

For example, if an ordinary event currently remains visible for 520 ms, the revised default should be approximately 1,040 ms.

Apply this consistently to the existing presentation timing, including appropriate scaling of accelerated playback.

Retain:

- Readable early reactions.
- Existing acceleration after the first three reactions.
- Existing compression after ten reactions.
- Full combat log.
- Chain-ending explanations.
- Skip to the resolved action state.

Retain playback controls at 1×, 2× and 4× relative to the new default, and add an optional 0.5× slower inspection setting if it fits cleanly.

This is provisional presentation tuning, not a final pacing decision.

No changes to simulated time, Speed stats, gauge progression, RNG, damage, reaction eligibility, Chain Capacity or actual combat outcomes.
```

### D-055 · Hold-to-read information windows [4E-1 revision]

- **Rule:** A press held 450 ms (provisional) on an action (Main or Quick, also when unavailable or used), passive, effect, stat, Energy, Shield or resource shows a floating window built from the action/passive definitions, the profile and the engine view. It is anchored at the FIRST contact point: lower-right press → its bottom-right corner at the finger (extends up-left); lower-left → bottom-left (up-right); upper-right → top-right (down-left); upper-left → top-left (down-right); quadrants of the usable viewport (safe-area insets removed). If it does not fit it flips to the other side, otherwise it is clamped — screen safety wins over exact anchoring. It shows only while the finger is down: release, touch cancel, moving more than 10 px before recognition (scrolling), Back, backgrounding or leaving hides it. After a shown window the release-generated click is swallowed (nothing is selected or executed); short taps are unchanged; native long-press menus and text selection are suppressed only on these targets. The window ignores touches (pointer-events: none) and never touches combat state, time or RNG. Unavailable actions use aria-disabled instead of the disabled attribute so they stay inspectable.
- **Spec:** Lab presentation (no rule change).
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
## 10. Hold-to-read contextual information windows

The owner explicitly wants floating information windows that appear while an eligible element is long-pressed and disappear immediately upon release.

Do not implement these as conventional persistent modals or tap-to-toggle popups.

### Applicable elements

Implement reusable tooltip support for existing Combat Laboratory elements where applicable:

- Active abilities, including Main and Quick Actions.
- Passive abilities where currently exposed.
- Status effects.
- Combat stats.
- Combat resources.
- Specialization information when such elements exist in later milestones.

Do not implement the future ability registry or specializations merely to populate these tooltips.

Use the existing laboratory definitions and engine metadata as the source of truth.

### Tooltip contents

Show concise, player-friendly information.

For active abilities:

- Human-readable name.
- What the ability actually does.
- Action category.
- Energy cost.
- Cooldown and current availability where relevant.
- Valid target type.
- Damage/healing scaling.
- Additional effects, conditions and relevant durations.

For effects:

- Human-readable name and purpose.
- Magnitude.
- Remaining duration.
- Source/owner where relevant.
- Relevant restrictions, stacks or charges.

For passive mechanics, include trigger conditions and Chain Capacity cost where defined.

For resources and stats, explain their role, current values, and relevant generation/consumption rules without inventing unsupported mechanics.

Descriptions should explain gameplay consequences, not merely repeat internal identifiers or raw coefficients.

### Gesture behavior

- A normal short tap preserves its existing behavior.
- A sustained press on an eligible element displays its tooltip.
- The tooltip remains visible only while the initiating finger is held down.
- Releasing the finger dismisses it immediately.
- Touch cancellation, navigation, app backgrounding, battle teardown or losing the relevant target must dismiss it safely.
- Long-pressing an ability must not select, confirm or execute it accidentally.
- A long-press must suppress the corresponding release-generated click.
- Disabled, unaffordable, on-cooldown and already-used abilities remain inspectable.
- Normal scrolling must continue to work; dragging before long-press recognition must cancel the pending tooltip rather than obstruct scrolling.
- Prevent unwanted native context menus or text-selection behavior on dedicated hold-to-inspect targets without disabling normal selection elsewhere.

Choose a reasonable initial long-press threshold and document it as provisional UX tuning.

### Exact finger-relative placement

Use the actual initial touch contact coordinates, not the center or edge of the pressed button.

The tooltip should extend away from the finger and toward the usable screen space.

Use the following quadrant rules:

- Lower-right press: tooltip bottom-right corner anchored to the finger; window extends upward and leftward.
- Lower-left press: tooltip bottom-left corner anchored to the finger; window extends upward and rightward.
- Upper-right press: tooltip top-right corner anchored to the finger; window extends downward and leftward.
- Upper-left press: tooltip top-left corner anchored to the finger; window extends downward and rightward.

Determine upper/lower and left/right using the usable viewport.

The owner accidentally repeated bottom-right when describing the left-side case; the intended behavior is mirrored positioning.

Requirements:

- Anchor to the actual touch location whenever it fits.
- Keep the tooltip entirely within the visible usable screen, accounting for Android status/navigation bars and safe-area insets.
- If the preferred quadrant does not have enough room, intelligently constrain, reposition or flip the tooltip.
- Screen-boundary safety takes priority over exact corner anchoring in exceptional cases.
- Keep information away from the finger as much as possible.
- Handle narrow screens, large text, screen edges and corners, and longer descriptions.
- Do not make the user release the finger to scroll or dismiss a supposedly hold-only tooltip.
- Use compact content and responsive sizing.
- The tooltip itself must not interfere with the initiating touch lifecycle or generate accidental actions.
- Do not alter combat state, simulated time or RNG through tooltip interaction.

Test all four quadrants, exact contact anchoring, edge cases, touch cancellation, release dismissal, disabled ability inspection, normal short taps, scrolling and no accidental action execution.

Keep the implementation reusable for the full future ability registry.
```

### D-056 · Timeline grouped by timestamp [4E-1 revision]

- **Rule:** The forecast is shown as groups, one per timestamp, in chronological order: a "now" group with the combatant whose decision is pending, then each timestamp with its ready combatants in the order the scheduler will use; same-time groups show the seeded priority ("tie: A first"); ↻ marks a combatant acting again right after itself (e.g. across two timestamps). The groups are labelled a forecast that assumes nothing changes; they refresh after each segment.
- **Spec:** Lab presentation (no rule change).
- **Owner decision (verbatim, Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt):**

```text
## 9. Timeline readability

Group upcoming turns by their scheduled timestamp, so equal-time eligibility and within-timestamp ordering are visually apparent.

Retain the chronological order within each group.

Make it easy to distinguish:

- The current acting combatant.
- Other combatants eligible at the current timestamp.
- Future timestamp groups.
- Consecutive turns across timestamp boundaries.

Preserve the dynamic nature of the timeline and update it after relevant Speed, gauge, control and roster changes.

Avoid turning the forecast into a fixed-round display. Combat remains a dynamic action-gauge system.

The timeline must remain compact, horizontally navigable and readable on small Android screens.
```

## 2026-12-09 — Phase 4E-1 corrections and Visual Combat Laboratory v1 brief (owner, after the build-35 phone test)

Source: `sources/Owner_Phase_4E1_Corrections_and_4E1V_Visual_Lab_Brief_2026-12-09.txt` (verbatim). The brief also asked for a wording correction in the tie-priority report (dated note
in `reports/TIE_PRIORITY_SEEDED_2026-12-09.md`; data and scheduler unchanged) — not a decision.

### D-057 · Functional status principle; generic extension of a finite schedule declined [4E-1 corrections (engine 0.9.0)]

- **Rule:** An active effect must still be able to perform its gameplay function. A finite packet schedule (converted
  Burn/Shock) is trimmed to the packets that fit its lifetime, trailing zero packets are dropped and an all-zero schedule
  is not applied (`status_ignored` reason `empty`); when its last positive packet has resolved the effect is removed at
  once (`status_remove` reason `exhausted`), never left as an empty status with empty ticks. An exhausted effect is never
  copied, transferred, extended, detonated or converted (`status_ignored` reason `exhausted`; detonation consumes
  nothing). Copy/transfer carry only the remaining packets of a schedule (no fallback to an ordinary potency); a carried
  payload that cannot tick on the recipient is declined (`no_packets`, the original is kept); Poison cohorts with less
  than one tick interval left are not carried. A detonation with no remaining budget is skipped (`effect_skipped`
  `no_budget`) without consuming the effect. **Conservative extension policy (implementation proposal for owner
  review):** a generic `extend` of a finite schedule is declined (`status_ignored` reason `finite_schedule`, no empty time,
  no potency fallback); ordinary ticking effects still gain ticks at their ordinary potency. Extra packets for a finite
  effect must be defined by an authored mechanic (deferred, with that ability). Conditional, protective, control and
  resource effects waiting for a valid trigger stay active (Barrier/Taunt/interception while charges remain, Bleed while
  its pool remains, Poison while stacks remain); a zero intermediate packet before a later positive packet is not
  exhaustion. Defect reproduced against engine 0.8.0: a converted Burn whose packets were spent could be copied (the copy
  fell back to its potency 5), produced empty ticks at 550/650 and could be detonated with budget 0.
- **Changed test expectation (dated 2026-12-09):** copying a mixed Poison pool no longer carries the 8 stacks with 80
  units left (they could never tick on the recipient); a new scenario keeps cohort independence for cohorts that can tick.
- **Open owner question Q12:** an ORDINARY Burn refreshed to a later expiry (e.g. 400 with its last tick at 350) and a
  Poison cohort whose last tick falls before its expiry keep an end interval with no further tick, as the approved
  D-010/D-048 duration rules define. Removing that tail would change those approved durations, so it is kept and asked:
  should an ordinary effect end at its last possible tick? (Copy, transfer and detonation of such a tail already create
  no damage.)
- **Spec:** §4.5 — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Phase_4E1_Corrections_and_4E1V_Visual_Lab_Brief_2026-12-09.txt):**

```text
A. Functional status effect principle (owner approved)
Every active effect must still be capable of performing its intended gameplay function. A Burn or Shock whose finite damage packets are exhausted must not linger as a fake active damaging effect. An exhausted effect must not subsequently be copied, transferred, extended or detonated to recreate damage. Apply this principle across existing statuses, including finite damage/heal schedules, charges, stacks, pools and conditional effects. A conditional effect waiting for its valid trigger is still functional; an effect with future positive packets is not exhausted merely because an intermediate tick is zero, a target is temporarily immune, or mitigation/overheal reduces actual HP change to zero. Do not remove legitimate conditional, protective, control or resource effects just because they have not triggered yet.

Ordinary Burn duration extensions still add ticks at ordinary potency under existing rules. Converted Burn/Shock merging preserves the approved D-047 finite raw budget; do not reintroduce accidental budget multiplication or potency fallback. An explicitly authored extension that adds damage/healing can be a legitimate synergy, but its additional packets/potency must be defined by that mechanic. Do not simply add empty time to a finite schedule. Where no approved extra-packet rule exists, the conservative implementation is to decline a generic extension of a finite effect (with an accurate reason and no false activation cost where the existing no-op rule applies), rather than fabricate potency or leave an empty status. This conservative policy is an implementation proposal: if the current approved rules require a different behavior, surface the exact conflict and propose a meaningful extension rule for owner review before introducing new damage. Record the unresolved choice of authored extension potency as a deferred design detail if needed; it must not prevent removing exhausted effects now.

Source review of Build 35 found a concrete risk in src/pve/effects.js carried(): when e.schedule exists but e.ticksDone has reached its length, the code can fall back to ordinary e.potency on copy/transfer. Reproduce the issue with a regression fixture against the old engine. Fix all related paths, not just display. Preserve schedule/source attribution, scaled durations, deterministic rounding, valid tick ordering, Poison cohort behavior and cap/newest rules. Audit actual implementations of cleanse, detonate, consume, refresh, extend, copy and transfer. Avoid empty status ticks/reaction triggers. Make sure removal is correctly logged and visuals terminate. Keep Q8-Q11 decisions otherwise unchanged.
```

### D-058 · Complete, self-contained ability and effect explanations [4E-1 corrections]

- **Rule:** Every action, effect, passive and resource explanation in the lab is generated from ONE source
  (`src/combat-lab/model.js`: `describeAction`, `effectText`, `opText`, `passiveInfo`) that reads the actual action
  definition, the active profile (overrides included) and the engine effect defaults (`effects.defaults(P)`); no second
  table of numbers. An action explanation states slot, cost, cooldown, target, every operation with its magnitude and
  duration in simulated time units, resource changes, triggers and restrictions (Silence, Taunt); an applied effect is
  explained by what it does, e.g. Chill: −25 % action-gauge progression for 200 units; Freeze: gauge paused for 100
  units, then it resumes without reset. Live effects show their remaining finite packets. Both views use the same
  explanations and the same hold-to-read windows (450 ms, unchanged).
- **Spec:** Lab presentation (no rule change).
- **Owner decision (verbatim, Owner_Phase_4E1_Corrections_and_4E1V_Visual_Lab_Brief_2026-12-09.txt):**

```text
B. Complete self-contained ability tooltips (owner approved)
The owner long-pressed Chill in Build 35 and saw only 'Target: one enemy. Chill', which is insufficient. Every existing ability tooltip must explain what the ability actually does, including the gameplay meaning and magnitude/duration of each applied effect, rather than naming the effect without explanation. Use the actual resolved action definitions, profile and engine metadata as source of truth; avoid a second independent set of numeric constants. For example, Chill reduces action-gauge progression by 25% for 200 simulated time units under current P0 values; Freeze pauses it for 100 time units, then progression resumes without resetting accumulated gauge. Verify actual values before displaying. Include costs, cooldowns, targeting, scaling, resource changes, triggers and restrictions as applicable. Explain simulated time, human-readable status names and conditional modifiers. Audit every current fixture action and relevant passive/status/resource/stat explanation, including multi-effect actions and unavailable/used actions. Use the same reusable explanation source in both technical and visual modes, suitable for the future actual registry. Preserve hold-to-read behavior (450 ms provisional; release/cancel dismisses, no action execution, exact finger-relative quadrant anchoring and screen-safe clamping, scroll/tap preserved).
```

### D-059 · Limited Visual Combat Laboratory v1 (4E-1V); generic actor visuals [4E-1V (owner approval pending)]

- **Rule:** A developer-only Battle View is added beside the Technical View in the Combat Laboratory. Both run the same
  engine, profile, presets, seeds, decisions, replay/export and diagnostics; the view never changes a result. Synthetic
  test actors wear real catalogue SnapMon appearances (a deterministic presentation-only mapping per preset/seed/slot),
  labelled as such — not legal PvE builds and not final PvE content. **Architecture:** combat actors stay logical engine
  actors; their look comes from a separate visual descriptor (source, render kind, image, aspect, anchor, scale, facing,
  per-asset pixelated sampling) produced by a provider; the catalogue provider is one of them and a placeholder vector
  descriptor shows the seam for future non-catalogue, non-pixel, non-square assets. Prototype assets are placeholders.
  Draft animations and status overlays are derived only from recorded events and engine snapshots.
- **Product direction (recorded, NOT decisions):** most future PvE opponents may be distinct non-SnapMon creatures; a
  contrasting painted / illustrated, paper-cutout-like look is being considered but has NOT been selected; how PvE is
  structured (encounters, exploration, enemy types/factions, bosses, progression, rewards) is undecided; PvP is a separate
  possible context. Player SnapMon keep their curated appearances.
- **Spec:** §5.5 index and §8 roadmap — marked v1.1 amendments.
- **Owner decision (verbatim, Owner_Phase_4E1_Corrections_and_4E1V_Visual_Lab_Brief_2026-12-09.txt):**

```text
2. IMPORTANT PRODUCT DIRECTION — NOT FINAL PvE ART OR CONTENT

The owner clarifies that the ultimate PvE opponents will not necessarily be SnapMon: the current direction is that most enemies will be distinct non-SnapMon creatures. This is a direction and architectural constraint, not a finalized enemy catalogue, encounter system or art specification. The owner is considering a contrasting detailed painted/illustrated, paper-cutout-like look for these opponents rather than pixel art, but has NOT selected this art direction. The owner has not yet decided how PvE itself will be structured (encounters, exploration, enemy types/factions, bosses, progression, rewards, etc.). Record these as future design topics, not implemented decisions. PvP is a separate possible context; do not infer its design from this task.

Existing player SnapMon retain their curated appearances. In the prototype, using catalogue SnapMon on both sides is a convenient test asset choice only; label the presets synthetic. Do not interpret that as final PvE being SnapMon-versus-SnapMon. Do not create a new enemy catalogue, generate permanent enemy art, define enemy factions, world structure, progression or rewards, or commit to a final visual direction.

Design the visual adapter around generic battle actors with independent visual descriptors/assets, rather than assuming every actor has a canonical object ID, rarity, catalogue record, player ownership, inheritance, pixel sprite or fixed square sprite dimensions. The actor/visual mapping is presentation-only: logical combat actor IDs and rules stay in the shared engine. Keep a clean seam for later raster/illustrated/cutout assets, varying aspect ratios, anchors, scale, facing, and enemy sizes. Use per-asset pixelated sampling for the existing pixel sprites; do not enforce pixelation globally. Allow later nonpixel rendering without building a speculative asset pipeline or new enemy system now. Effects and target coordinates must work with different sprite sizes. A boss can be larger visually without implying a stat change. Include at least one test with a generic non-catalogue visual descriptor/placeholder to demonstrate the separation, not as final enemy art.
```

```text
4. VISUAL COMBAT LABORATORY v1 — LIMITED SCOPE

Add a developer-only Battle View alongside the existing Technical View in the Combat Laboratory. Both use the same actual PvE engine, P0 profile, synthetic fixtures, targeting rules, seeds, decisions, replay/export, and diagnostics. Do not create a separate simulator. Use all seven existing presets (Basics & Energy, Speed & Timeline, Damage over time & Control, Healing/Shields/Defence, Prism Circuit, Boss 3v1, Swarm 3v15). Where feasible let the owner select the view before the battle and toggle at a safe decision boundary without resetting state; if mid-battle switching is not safely practical in v1, support choosing the view at battle start and explain the limitation. Same replay should be renderable in either view. No duplicate game state or simulation path.

Use a small stable mapping of actual existing catalogue monster appearances/names/rarity visuals to synthetic test actors. Reuse existing approved sprite rendering/data where possible without changing any curated asset or hunting behavior. Keep the mapping deterministic for a preset/seed; sprite/appearance choice must not affect engine RNG, actor identity, stats or fingerprint. Make clear these are synthetic combatants wearing real SnapMon appearances, NOT actual legal PvE builds. Do not implement real monster selection, legal rarity/loadout/inheritance/specialization editing or the 86 real actives yet. Those depend on 4C, 4D and 4E-2 as planned. No save access/mutation, captured-monster integration, progression or training requirements.

Present a recognizably game-like, compact, portrait-phone battlefield with simple placeholder scenery, actual sprites on opposing sides, accessible labels, HP/Shield/Energy, readable status icons, current actor and eligible-target emphasis. Use meaningful spatial separation and simple placement; no tactical grid/positioning mechanics. Keep the timeline grouped by timestamp, action categories, mandatory manual End Turn and clear turn boundaries. Keep hold-to-read tooltips and tap-to-inspect; detailed technical information and full log must remain accessible without dominating the battle view. For 3v15, use an adaptable dense layout/scroll or another compact presentation that keeps every legal target reachable, including the final enemy. Avoid overlapping touch targets, tiny illegible labels or offscreen-only actions. Support the actual Android viewport/safe areas, Back navigation and the existing diagnostic/replay flow. No need for final backgrounds or polished UI art.
```

## 2026-12-09 — Build 36 targeted quickfix (owner, partial Build 36 playtest)

Source: `sources/Owner_Build36_Targeted_Quickfix_2026-12-09.txt` (verbatim). The owner has started playing Build 36's Battle View ("looks good so
far"); no Build 36 determinism result and no completed playtest yet — this is NOT an approval of 4E-1 / 4E-1V.

### D-060 · Additive, budget-preserving conversion (supersedes the D-047 strongest-packet merge where it discarded converted damage) [quickfix (engine 0.10.0)]

- **Rule:** A conversion consumes its source once and adds its ENTIRE calculated raw budget (remaining raw × the authored
  rate, P0 60 %, split over the authored ticks by the unchanged largest-remainder rule) to the destination Burn/Shock,
  whether or not the destination is active and however strong it is. On an active destination the packets align with
  its cadence (position k = its k-th upcoming tick; Shock pulse by pulse); a fresh destination starts one interval later
  (no immediate tick). Hand-worked: [100] (one tick left) + 90 → [130, 30, 30] = 190; [100, 100, 100] + 90 → [130, 130,
  130] = 390. Repeated conversions keep adding. **Representation:** one logical Burn/Shock/Regen per holder with an
  ORDINARY component (potency, pulses, owner, nominal duration; ordinary reapplication = strongest wins + duration max,
  D-010, for this component only) and FINITE contributions per upcoming tick ({ owner, raw }); converted damage is never
  promoted into the ordinary potency. **One tick = one packet** (one status activation, one root, the existing
  mitigation / minimum-1 / reaction contracts): Burn = the sum; Shock = the pulse-by-pulse sum (pulse count = the
  longest component, never multiplied).
- **Attribution (implementation choice, for owner review):** a packet with several owners is attributed to the owner
  contributing the most raw to that packet (ties: the earlier component, the ordinary one first); for Shock every pulse
  of that tick. The alternative — one packet per owner per tick, as Poison does — would add damage events, separate
  minimum-1 rounding and extra passive triggers, so it was not chosen without a decision.
- **Carried finite packets (implementation choice, for owner review):** copy / transfer carry both components with the
  existing ratios and remaining-time rules; carried finite packets are ADDED at the recipient (the one finite
  accounting rule), carried ordinary potency follows strongest-wins there.
- **Supersedes:** D-047's strongest-wins / lost-packet merge. Its budget rules (finite raw budget, no fallback to an
  ordinary potency after finite packets, no extra ticks) stay. No conversion into Poison / Bleed (Alchemical, 4D).
- **Spec:** §4.5 — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Build36_Targeted_Quickfix_2026-12-09.txt):**

```text
2. APPROVED CONVERSION REVISION — ADDITIVE, BUDGET-PRESERVING

Supersede the overlapping strongest-packet-wins conversion rule (D-047) where it discards incoming converted damage. Owner: "yes I just wanted to say option 3 sounds best. When player converts, its good to have full conversion potency I think. Conversion rate has to be clearly explained btw in tooltip".

Ordinary Burn retains its existing strongest-potency and duration-refresh rules; ordinary Shock retains its approved ordinary reapplication rules. Conversion is a deliberate exception. It consumes the source effect and contributes the ENTIRE calculated converted raw budget to the destination effect, regardless of whether that destination is already active. The 60% P0 rate and three-tick example are not new balance changes; use the actual authored rate, packet count and profile. Do not confuse preserving 100% of the calculated conversion budget with a 100% conversion rate. Preserve existing rounding/residual allocation policy and ownership/attribution contracts.

Hand-worked acceptance example (raw damage, before mitigation): existing Burn [100] with one tick remaining; Poison remaining raw budget 150; conversion at 60% gives 90 = [30,30,30]. Result [130,30,30], total 190. NOT [100,30,30] (160), NOT [100,100,100] (300). With existing Burn [100,100,100], result [130,130,130], total 390. Preserve existing remaining raw budget + incoming converted raw budget exactly in the absence of another explicit manipulation. Do not restart consumed packets or invent extra ticks. Align with existing destination tick cadence when it exists; fresh destination uses normal first-tick scheduling (no immediate bonus tick). Preserve full incoming budget even when destination is stronger. Apply to supported conversions into Burn and Shock, including conversion onto already converted/mixed effects and repeated conversions.

Keep one logical status per approved status rules, but retain sufficient packet/component provenance so ordinary potency/refresh cannot accidentally multiply finite converted contributions or discard them through a strongest-wins merge. A recommended representation is an ordinary component and finite attributed contributions or equivalent; no mandate to redesign the engine if a smaller correct solution exists. Ordinary reapplications retain ordinary strongest-wins semantics for the ordinary component only. Converted contributions are not promoted into ordinary potency. Preserve source/owner rules and the intended number of status activations/pulses, Chain Capacity roots and damage/mitigation contracts; do not treat each bookkeeping component as a new independent root or grant extra unintended passive activations. Explicitly document attribution and rounding when two owners overlap, especially Shock. If a consequential interaction is genuinely undefined (for example conflicting attribution/pulse semantics), flag it for owner decision rather than silently making a balance change. No conversion into Poison/Bleed yet: their normalization remains deferred to Alchemical in 4D.
```

### D-061 · Periodic effects end after their final functional tick (Q12 closed) [quickfix (engine 0.10.0)]

- **Rule:** The D-057 functional principle also governs ordinary effects. A Burn / Shock / Regen ends right after its
  last tick ("pops its last damage and then disappears"): its expiry is its last tick, and it is removed in that tick's
  own root, after the packet and before any reaction to it (no separate expiry root, no tail). Each Poison cohort ends at
  its own last eligible tick (pruned in that tick; the rest continue; the effect goes with its last cohort); Bleed ends
  when its pool is used up. A refreshed nominal duration (D-010, D-048) still decides how many ticks there are; only the
  tail after the last tick is gone (example: last tick 350, nominal 400 → ends at 350). A duration that is not a whole
  number of intervals adds no fill-in tick. A scheduled heal stays functional at full HP; mitigation, a zero intermediate
  packet or a waiting trigger is not exhaustion. An application that would get no tick at all is not applied
  (`status_ignored` `no_ticks`); carried Poison stacks that cannot reach a tick on the recipient's cadence are not added.
  Snapshots and tooltips show the functional end. Copy / transfer keep carrying the nominal remaining duration (unchanged
  D-039 / D-048 rule); the source can no longer be copied once it is gone.
- **Spec:** §4.5 — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Build36_Targeted_Quickfix_2026-12-09.txt):**

```text
3. Q12 — PERIODIC EFFECTS END AFTER FINAL FUNCTIONAL TICK

Owner: "for Q12 effects should pop their last damage and then disappear". Close Q12 with this decision. D-057 universal functional-status principle applies to ordinary and converted effects, including independently expiring Poison cohorts. After its last scheduled functional damage tick resolves, an ordinary Burn/Shock must disappear, even if its previously advertised nominal expiry was later. Example: last tick at 350, nominal expiry 400 -> effect ends at 350 after the tick, not 400. Each Poison cohort ends at its own last eligible tick; the remaining cohorts continue unchanged; remove Poison entirely when the last cohort is gone. Bleed ends when its remaining pool is exhausted. Apply the same functional rule to periodic healing such as Regen: a scheduled heal remains functional even if currently at full HP, and a conditional effect remains functional while awaiting its legitimate trigger. Do not remove control, mark, guard, charge or other effects merely because they have not triggered yet, or remove a damage effect simply because a tick was mitigated/blocked or a zero packet precedes a later positive one. Exhaustion means no remaining functional scheduled work or other authored function, not zero actual HP loss this instant.

Ensure the final tick, its legitimate reactions and expiry are ordered consistently with the existing tick-before-expiry-before-turn contract. No added instant damage tick to fill a fractional duration. No trailing inactive period during which a consumed/exhausted effect can be copied, transferred, converted, detonated, extended or count as an active status. Remove icons and persistent VFX at the corresponding playback event; retain final transient damage feedback under section 5. Ensure remaining-duration tooltips and snapshots reflect actual functional expiry, not a phantom tail. Audit cohort pruning, refresh/extension and copy/transfer handling for zero eligible ticks, same-timestamp ordering, stale queue entries, and exhausted-state manipulation. Preserve existing transfer/copy ratios, cap 20 and newest-first rules except where an approved decision explicitly changes a result; report any changed fixture with reason.
```

### D-062 · Finite-effect extension, option C: added ticks repeat the final remaining tick (supersedes the D-057 refusal) [quickfix (engine 0.10.0)]

- **Rule:** An explicit duration extension of a still-functional Burn / Shock holding finite (converted / carried)
  packets adds floor(extension ÷ tick interval) ticks, each a copy of its FINAL remaining tick — the same components,
  owners and pulses (not a maximum, an average, the original Burn strength or a tick already dealt). If that final tick
  includes the ordinary component, the ordinary component continues for the added ticks. Example: [130, 30, 30] + 200
  units → [130, 30, 30, 30, 30] (190 → 250). Repeated extensions continue the terminal potency (intended synergy). A part
  of an interval adds nothing (`status_ignored` `partial_tick`; P0 extensions are 100 units = one interval, so no
  current ability is affected). An ordinary-only Burn/Shock extends its nominal duration at its ordinary potency as
  before (so two partial extensions can still add up to one ordinary tick); Poison moves every cohort (D-048). An
  expired effect cannot be extended or revived; ordinary refresh / copy / transfer never add terminal ticks.
- **Spec:** §4.5 — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Build36_Targeted_Quickfix_2026-12-09.txt):**

```text
4. FINITE EFFECT EXTENSION — OPTION C APPROVED

Owner response to the proposed final-scheduled-tick rule: "yes C absolutely". Supersede Build 36's generic refusal of extension on live finite Burn/Shock. A valid explicit duration-extension ability can intentionally increase the damage budget of a still-functional converted/mixed effect. Append the additional eligible ticks at the potency of its FINAL remaining scheduled functional tick, not maximum, average, original Burn strength or the last tick already dealt.

Acceptance example: [130,30,30] plus 200 simulated units (tick interval 100) -> [130,30,30,30,30], total 190 -> 250. Existing packets unchanged. Repeated legitimate extensions may continue the terminal potency; this is intentional synergy. A terminal tick can include multiple attributed/pulse contributions; preserve the terminal packet composition and appropriate attribution, not an artificial summed potency multiplied across pulses. An expired effect cannot be extended or revived. A converted effect cannot acquire an inactive trailing duration.

Use the actual authored extension duration and tick interval. The example uses whole intervals. For an extension shorter than a full new tick, do not invent a free additional tick or a nonfunctional tail; document the handling and flag any unresolved fractional-duration/accumulation rule if it matters to an existing authored ability. Ordinary duration extension continues ordinary potency according to the existing rules. Poison extension still extends each independent cohort, not a newly merged shared expiry. Do not let ordinary refresh/copy/transfer bypass finite accounting; only a genuine authorized extension adds the terminal tick budget. Keep future authored exceptions explicit and owner-reviewed. No speculative registry mechanics.

Update ability/effect tooltips in BOTH views using actual engine/ability/profile data. Conversion must state source consumed, actual conversion percentage, remaining RAW damage (not already dealt damage), number of ticks/pulses, additive behavior with an existing destination, and relevant targeting/cost/cooldown. Example: "Consumes Poison and converts 60% of its remaining raw damage into Burn over 3 ticks. Adds that damage to any existing Burn." Use actual scope (all stacks vs selected amount) and numbers, not hardcoded example values. Extension must explain added ticks retain the last scheduled tick's potency for converted effects. Keep full prior tooltip coverage and gesture behavior.
```

### D-063 · V01 transient over-sprite feedback: readable 1 s, fade 1 s (approved presentation feedback) [quickfix (Battle View)]

- **Rule (implementation):** every short-lived cue drawn over a sprite in the Battle View — damage / DoT-tick / heal /
  shield / Energy numbers, MISS / BLOCKED / crit, status apply / tick / cleanse labels and bursts, reaction, defeat and
  turn bursts — has its own life: a quick entrance (180 ms), fully readable until 1,000 ms, a smooth fade to 0 by
  2,000 ms, then removal. Movement (lunge, projectile, AoE band, shake) and loose particles keep their short beat-scaled
  timing; persistent status overlays follow the engine state. **Wall clock (provisional interpretation):** the 1 s + 1 s
  do not scale with playback speed, add no simulation or playback delay and never block decisions or AI; later beats,
  turns and reactions never cut an earlier cue short. Skip, restart, view switch, Back, a hidden app and teardown clear
  them at once. Rapid cues on one actor take compact slots above it (4 rows, then a second column left / right; modest
  jitter from a local hash; clamped inside the field). Compressed chain beats stay compressed (no animation storm).
  Reduced motion: a static hold + fade. **Bounds:** at most 64 transient elements; at saturation motion and particles are
  dropped first, then the oldest burst, then (only with 64 readable cues on screen) the oldest number (counted in the
  view's stats); up to 24 numbers per beat (raised from 8 so a whole 15-target sweep shows every number); the log keeps
  everything.
- **Spec:** Lab presentation (no rule change).
- **Owner feedback (verbatim, Owner_Build36_Targeted_Quickfix_2026-12-09.txt):**

```text
5. V01 — UNIVERSAL TRANSIENT OVER-SPRITE FEEDBACK

Owner feedback: "when hits land and damage shows up, the animation is good enough for now, but it disappears very quickly. Its ok if it appears quick, but I propose it to stay for one second and then fade out during another second. Quick successive damages should stack on top with a bit of variety in their xy positioning(never too extreme) for each additional damage display. And those also each follow the 1 second show 1 second fade out rule."

Owner clarified: "this behaviour should go for every damage or status or basically any anymation that displays over the sprites and are short lived. (ofc not for poison states, but for poison dmg ticks yes)".

Implement a reusable transient feedback lifecycle in Battle View. Preserve current attack/projectile/impact motion timing and draft VFX; do not redesign the battlefield or create bespoke assets. Distinguish semantic over-actor feedback (numbers, labels, status application/tick bursts or short-lived indicators, etc.) from movement/projectile travel/impact trajectories and persistent state overlays. Allow a short natural entrance or burst, then ensure the readable feedback or remaining visual cue holds for 1,000 ms and fades smoothly to zero over the next 1,000 ms; remove it at ~2,000 ms. No need to freeze a moving weapon/projectile or retain a dense burst of particles at full intensity. Apply to direct damage, every shown DoT tick, healing, shield gain/loss, miss/dodge/block/crit indicators, status apply/removal, resource change, passive activation and other existing brief above/on-sprite feedback where applicable. Do not invent notifications for nonexistent mechanics or duplicate existing messages unnecessarily.

Each visible cue has an independent creation time and lifetime; later beats, turns, attacks and reactions must not cancel earlier numbers or shorten their hold/fade. No new simulation or playback delay, no wait for fade before choosing actions or advancing AI. Interpret the owner-specified 1+1 seconds as wall-clock visual lifetime, independent of playback speed (provisional presentation interpretation; explicitly report if implementation differs). Keep current chain acceleration, intentional compression and Skip. Compressed beats remain compressed; do not replay every omitted packet as a new visual storm. Non-compressed feedback must follow the lifecycle. Skip, view switch, Back, restart, replay restart, backgrounding and teardown safely clear obsolete transients; no late callbacks, leaks or stale sprites. Persistent status visuals follow actual active effect state, not the two-second rule; remove them at expiry/cleanse/consumption/defeat according to existing semantics. Final damage numbers may remain briefly after the status overlay disappears.

For rapid successive cues on one actor: use compact collision-aware slots/offsets around its visible sprite, with modest horizontal jitter and vertical stacking, separate each cue enough to read. Reuse slots when cues expire. Avoid extreme displacement, clipping, obscuring nearby actors or hiding controls/timeline. On 320/360/412 px and dense swarm layouts keep target association clear. Preserve readable damage values and signs; retain semantic colors/critical distinction and reduced-motion behavior (static hold + fade is sufficient). Cosmetic positioning must not consume combat RNG or change results/replay. Existing 64-transient cap and reuse/cleanup safeguards must remain effective; if saturation requires a bounded overflow summary/omission, preserve full log and actual health changes, document what is omitted and test it. Do not silently drop routine hits or truncate visible lifetimes merely because the next beat starts. Keep animations lightweight.
```

## 2026-12-09 — Build 38 targeted combat refinement (owner, partial Build 38 playtest)

Source: `sources/Owner_Build38_Combat_Refinement_2026-12-09.txt` (verbatim). The owner has partially played Build 38 ("feels good so far"); no Build 38
determinism result was supplied; this is NOT an approval of 4E-1 / 4E-1V. **Approval status:** variance (D-064) and V02
(D-067) are the owner's approved direction; the exact per-owner packet policy (D-065) and the retained carried-finite
additivity (D-066) are ChatGPT RECOMMENDATIONS implemented under the owner's "lets inplement the list now" — open for
explicit owner confirmation.

### D-064 · Universal damage and healing variance, ±15 % provisional default [refinement (engine 0.11.0, profile p0@0.3.0)]

- **Rule:** One shared mechanism: an eligible positive damage / heal packet gets ONE multiplier v, a uniform integer in
  [10000 − r, 10000 + r] bp (inclusive; P0 r = 1500 for damage and healing, profile `variance.damage_bp` / `heal_bp`,
  validated 0…5000), drawn from a dedicated `variance` RNG stream (counter-based; never `combat`, `ai:*`, `tiebreak`
  or presentation randomness). r = 0 → v = 10000 and no draw. v is a factor inside the existing exact rational packet
  formula (direct: with the crit multiplier, i.e. a crit multiplies the rolled damage; non-direct and healing: the
  same), followed by the ONE final half-up rounding and the unchanged minimum-positive rule. The roll is made when the
  packet resolves, before Barrier / Shield / HP and before the heal cap (overheal accounting uses the rolled amount).
- **Eligible (one roll each):** every successful direct hit per target (each hit of a multi-hit attack, each target of
  an area attack; the type components of one hit share its roll; misses do not roll); Burn per tick per owner packet;
  Poison per owner's aggregated packet per tick (not per stack); Shock per pulse per owner; Bleed per owner-share packet
  (the pool, halving and allocation never change); converted ticks like ordinary ones; coefficient splash, recoil and
  heals; `heal_missing` (a direct heal); Regeneration per tick.
- **Never rolled (exact):** amounts derived from resolved damage / healing or exact stored budgets — reflection,
  lifesteal-style reaction heals, detonation, event-field (`field`) damage / heals, conversion and its schedule, copy,
  transfer, extension, status potency, Bleed pool, lab fixture packets; shield generation, Energy, durations, gauges,
  charges, capacities and buff magnitudes. Tooltips, forecasts, inspection, replay presentation and diagnostics never
  draw. Stored schedules and budgets stay BASE values (e.g. after a rolled first tick of [100, 100, 100] the remaining
  base budget is 200; a 60 % conversion of it is exactly 120). Events: `hit.variance_bp`, `damage.variance_bp` (+ the
  unrolled `raw_milli`), `heal` / `overheal` `variance_bp` + `raw_milli` for rolled packets.
- **Interpretations (for review):** `heal_missing` rolls (it is direct healing, not derived from resolved damage);
  recoil rolls (authored coefficient damage); lab-fixture `damage` events never roll (arithmetic fixtures).
- **Spec:** §4.2 — marked v1.1 amendment.
- **Owner direction (verbatim, Owner_Build38_Combat_Refinement_2026-12-09.txt):**

```text
2. OWNER DECISIONS AND OPEN IMPLEMENTATION INTERPRETATIONS

Owner's approved direction, verbatim excerpts:
- "Yes add it as you advised, but now im kinda thinking to randomize each tick a bit, aaah dont wanna overcomplicate but that sound so cool and feels so natural. Dont wanna throw a brick into our engine tho at all, so maybe there is an elegant approach to this"
- Following the explanation of separating base damage budgets from independently rolled ticks: "yeah this sounds good. Also another thing, abilities that do several hits at once, like the strikers \"Double\" still resolves both hits very fast, feels like almost at once. There i would also like a bit of delay between the hits, something like 07 seconds perhaps"
- "lets inplement the list now, because ill soon stop for today"

Implement the approved variance and V02 presentation requirements below. The earlier pending list also includes multi-owner attribution, additive finite copy/transfer and the documentation safeguard. The owner's consolidated instruction is understood as authorizing the recommended implementation of the list; the precise ownership and copy/transfer policies below were ChatGPT recommendations, not separately confirmed owner answers. Record that distinction honestly; make these explicit review items in the final report. If a consequential ambiguity cannot be resolved within these requirements, do not invent a rule; isolate/report it for review without blocking unrelated work unnecessarily.
```

```text
3. UNIVERSAL DAMAGE AND HEALING VARIANCE

Goal: modest natural variation, not a balance overhaul. Introduce configurable symmetric ±15% variance as the provisional PvE default (damage and healing); allow zero for deterministic arithmetic regression fixtures. Use a single shared resolution mechanism, not per-ability ad hoc randomness. Keep architecture capable of future ability-specific ranges without authoring such abilities now. Use basis-point integer multipliers, symmetric uniform inclusive draws (e.g. 8500–11500), exact existing rational arithmetic and final rounding rules; do not introduce floating-point drift or an extra damage rounding stage. Validate profile bounds, regenerate packaged profile and hashes, version engine/profile/replay as appropriate. Record the exact distribution, multiplier placement and RNG semantics.

Use a dedicated seeded variance stream (separate from hit/crit, AI and tie priority); never presentation randomness or Math.random in the engine. A successful eligible positive damage/heal packet receives exactly one roll. At 0% use multiplier 10000 and consume no variance draw. Misses, immune/zero raw and excluded packets must not invent damage. Specify draw handling for fully shielded or capped results consistently: the attack/heal resolves its roll before absorption/cap, not based on what happens visually. Never consume a roll in tooltips, forecasts, inspection, replay presentation or diagnostics. Preserve critical, dodge, resistance, shield, outgoing/incoming modifiers, and current minimum-positive/rounding rules. Apply variance in the exact formula before final rounding, not to an already rounded HP result. Crit multiplier still applies normally to rolled damage.

Eligibility:
- Direct attacks: independent roll per actual successful hit and per target, including each hit in a multi-hit attack and each target in an AoE. Mixed damage types composing one hit share that hit's roll; do not split one hit into multiple random rolls merely because it has multiple type components.
- Burn: per tick, with fixed underlying potency. Poison: per owner's aggregated damage packet per tick, not per stack. Shock: per actual pulse (per owner where applicable, see section 4). Bleed: per owner share's damage packet per tick, without altering the underlying pool/halving/share allocation. Converted Burn/Shock ticks use the same variance rule as ordinary ones; no extra roll when creating the conversion schedule.
- Direct healing and Regeneration: independent roll per resolved heal packet/tick. Preserve actual heal, overheal, modifiers and cap accounting. Damage-derived healing/lifesteal, reflection of resolved damage, absorbed-damage-derived effects, detonation, and other amounts calculated from already resolved damage/healing or exact stored budgets do not receive a second variance roll. Audit each existing packet-producing path (including splash/recoil/reaction fixtures); distinguish newly authored independent base damage/heal from derived quantities. Do not blindly randomize every call to statusDamage/heal. Document eligibility and any ambiguity. Fixed Shield generation, Energy, durations, gauges, charges, capacities and buff magnitudes remain fixed.
- Conversion and detonation arithmetic remain exact, deterministic calculations from the unrolled remaining RAW/BASE budget. No roll on status application, stack potency, copying, transfer, extension, conversion schedule construction or Bleed pool depletion. No change to source consumption, D-060 additive finite schedules, D-061 immediate functional expiry or D-062 extension at the final scheduled tick.

Examples (raw units, before modifiers/mitigation): 100 base direct damage may roll 85–115; 100 base Burn with three ticks stores [100,100,100] and may deal [92,113,97]. After the first tick its remaining base budget is 200 regardless of the previous roll. A 60% conversion then produces exactly 120 base damage, which can vary when its future ticks resolve. [130,30,30] extended by 200 units remains base [130,30,30,30,30]; no snapshot of prior rolled damage. Conversion's exact conservation guarantee concerns the base budget, not realized rolled damage.

Expose meaningful damage/healing ranges in ability tooltips and status inspection (explicitly label pre-mitigation/base ranges where target modifiers are not known). Calculate ranges using the same profile/definitions and rounding conventions, not hardcoded approximations or random sampling. For mixed/multi-hit/AoE attacks explain per-hit/per-target ranges and conditional effects. Preserve detailed conversion rate, remaining base budget, extension and other tooltip information. Do not represent a fixed budget as a guaranteed realized damage total. Debug diagnostics/logs should expose base raw amount, variance multiplier, rolled raw/equivalent exact inputs and final damage/heal as appropriate, including explicit excluded/no-roll policy. Avoid misleading raw values or altering stored schedules.
```

### D-065 · One packet per owner within a shared tick (supersedes the D-060 largest-contributor attribution) [refinement (engine 0.11.0) — recommended interpretation, owner confirmation pending]

- **Rule:** In one Burn / Shock / Regen tick every distinct contributing owner keeps its own packet (same-owner
  contributions aggregated): Burn / Regen one packet per owner; Shock one packet per owner per authored pulse position
  (pulse-major order). Stable order: the ordinary component's owner first, then first appearance in the finite order.
  Still ONE activation (one `status_tick`, with `owners` when several), one root, the existing side budgets; no new roots
  or capacity resets per owner or pulse. Each owner packet is its own variance roll (D-064) and its own mitigation /
  minimum-positive rounding / shield consumption / reactions — realised damage can differ from one combined packet
  (tested: two owners × 1 raw = 2 HP, one combined 2-raw packet would be 1 HP). The aggregate BASE budget is exact.
  Example: original Burn A 100 + converted B 30 at one tick → base 130, packets A 100 and B 30, one root; if A owns both,
  one packet of 130. Poison / Bleed attribution unchanged.
- **Spec:** §4.5 — marked v1.1 amendment.
- **Owner direction (verbatim, Owner_Build38_Combat_Refinement_2026-12-09.txt):**

```text
4. MULTI-OWNER DAMAGE ATTRIBUTION AND FINITE COPY/TRANSFER

Resolve the Build 38 largest-contributor-wins review item using the recommended Poison-style ownership interpretation. Preserve each contributing owner's own damage credit; no owner receives the entire combined packet merely because it is largest. Aggregate contributions of the same owner per tick (and, for Shock, per pulse position). Burn: one positive packet per distinct contributing owner per tick. Shock: preserve authored pulse positions and use one positive packet per owner per pulse position, not per individual component. Stable order: ordinary contributor first where present, then first appearance in the finite component order; use documented deterministic ordering. Each owner packet receives its own variance roll when eligible. Preserve exact aggregate BASE budget across all packets. One status activation / tick event and one causal root, with the existing side budgets; no new roots or capacity resets per owner or pulse. Reactions must use real packet ownership; keep legitimate multiple eligible reactions bounded by existing Chain Capacity, not artificial blanket suppression. Existing Poison/Bleed attribution remains. Do not change ordinary strongest-wins except where required by these decisions. Do not introduce converted healing mechanics not already defined.

Separate packets can change mitigation/rounding, shield consumption, minimum-positive rounding, lethality and passive triggers compared to the largest-owner shortcut. Do not pretend identical realized damage is guaranteed. Preserve existing per-packet rules and document/test these consequences. Example: original Burn A contributes 100, converted B contributes 30 in one tick: base total 130, credit A=100/B=30, one shared tick root. If A contributes both, one packet of 130. For Shock, aggregate each owner's raw contribution at each shared pulse position. Keep full owner provenance for extension and transfer; copy follows existing copier ownership rule. Visual feedback may group same-tick numbers only if clear and no damage/reaction information is lost; no new visual aggregation required for this pass.

Retain current D-060 additive finite copy/transfer: carried finite contributions add to recipient schedules, subject to existing potency/duration scaling, cadence, no-free-tick and functional eligibility rules. Ordinary components use strongest-wins; never promote finite contributions into ordinary potency, lose budget by overlap or create damage via fallback. Do not change established Poison cohorts/newest-first rules. Record this as a proposed interpretation included in the consolidated request for owner review.

Preserve owner's explicit final-tick semantics: final damage/heal is applied, exhausted status disappears before queued reactions, damage-event reactions can still qualify using event provenance; live-status predicates must see the effect gone. No revival/extension/copy/detonation of an exhausted effect. Add focused regression evidence, including final Poison cohort pruning and a live-status vs event-source reaction fixture where feasible, without starting 4C.
```

### D-066 · Carried finite packets keep adding at the recipient (D-060 additivity retained) [refinement — recommended interpretation, owner confirmation pending]

- **Rule (unchanged behaviour, now recorded):** copy / transfer carry finite contributions with the existing potency /
  duration scaling, cadence, no-free-tick and functional-eligibility rules and ADD them to the recipient's schedule; the
  carried ordinary component follows strongest-wins; finite contributions are never promoted into the ordinary potency,
  never lost by overlap and never fall back to a potency. Copy: the copier owns the copied packets; transfer: owners kept.
  Poison cohorts / newest-first unchanged. Final-tick semantics unchanged (D-061: the last packet resolves, the effect is
  gone before queued reactions; damage-event reactions still qualify by event provenance; live-status predicates see it
  gone — tested).
- **Spec:** covered by the D-060 · D-061 · D-062 amendment and D-065.
- **Source:** section 4 of the brief (quoted under D-065).

### D-067 · V02: successive hits of one attack are separate impacts ~700 ms apart (Battle View) [refinement (presentation)]

- **Rule (implementation):** the Battle View's attack grouping (D-059) starts a new impact beat whenever the authored hit
  index of the SAME attack changes; the previous impact waits `PACE.impact` = 700 ms at 1× (provisional; divided by the
  playback speed; ≈ 229 ms in accelerated reaction phases; compressed chains stay compressed); the last impact keeps the
  attack's own delay. An area hit (one index, many targets) stays one simultaneous beat. Each impact reveals only its own
  events (HP / shield update at that hit; no later result early) and replays the attack's motion with its own feedback
  (numbers keep the V01 1 s + 1 s life and stack). Events, their order and every engine result are unchanged (engine =
  sole authority; tested: Battle View = Technical View = Node). The engine resolves a multi-hit AREA attack target by
  target, so such an attack shows its hits in that order (no such fixture exists today). Technical View unchanged.
- **Spec:** Lab presentation (no rule change).
- **Owner feedback (verbatim, Owner_Build38_Combat_Refinement_2026-12-09.txt):**

```text
5. V02 — SEQUENTIAL MULTI-HIT PRESENTATION

Owner wants Striker's Double and similar sequential multi-hit abilities to show each hit distinctly, approximately 0.7 seconds between impacts at 1×. Keep current attack animation style, but separate authored hit indices. The existing model groups events by attack; inspect actual event contracts and avoid confusing AoE target fan-out with multiple strikes. One AoE hit still affects all its targets together. A multi-hit AoE separates authored successive hit groups, not individual simultaneous targets. Use stable event IDs/indices, not action-name special cases. Respect actual event ordering; never fabricate hits (misses have feedback; skipped hits on defeated targets do not play). Each visible hit updates the presented HP/shield/etc when that hit resolves, with its own impact, damage/crit/miss/block feedback. Do not reveal future hit results during earlier impacts. Preserve reaction ordering, chains, logs and timeline; keep the engine as the sole authority. No simulated time, RNG, cooldown, gauge or root changes from presentation.

Add a configurable provisional 700 ms impact interval at 1×, scaled by playback speed and existing accelerated/compressed chain rules. Do not add a full ordinary event beat for every subevent; aim for coherent attacks. Preserve V01: each transient semantic cue has independent real-time 1 s hold / 1 s fade (not scaled by playback), with subtle stacking, no premature removal due to subsequent hits, and existing bounded overflow/cleanup policy. Skip resolves current presentation immediately to the correct decision boundary, clearing timers/effects, not automatically ending the player's turn. Back, restart, hidden page, reduced motion and view switching retain safeguards. Implement primarily in Battle View, retain Technical View as precise diagnostic presentation; both identical engine results. Record any timing trade-offs.
```

## 2026-12-10 — Build 39 combat UI, tooltip and combat-cycle refinement (owner-approved)

Source: `sources/Owner_Build39_Combat_UI_and_Cycle_Refinement_2026-12-10.txt` (verbatim). The owner reports on-phone damage popups now feel good; no Build 39
determinism result was supplied. This is NOT an approval of Build 39 or of the 4E-1 / 4E-1V milestone. **Approval
status:** everything below is the owner's approved scope (V03–V11, Combat Cycles, the principles, the confirmations);
the items marked "implementation choice" are mine and open for review.

### D-068 · D-065 and D-066 confirmed; missing-HP healing is exact (D-064 adjustment) [engine 0.12.0]

- **Confirmed (owner, 2026-12-10):** D-065 (one packet per contributing owner per tick, Shock per owner per pulse, own
  roll / rounding / reactions, one root and shared budgets; rounding differences accepted) and D-066 (carried finite
  converted packets keep adding under the copy / transfer scaling and duration; ordinary strongest-wins unchanged). No
  rework.
- **Rule change:** healing a percentage of MISSING HP (`heal_missing`) is exact: no variance roll and no draw; the
  existing missing-HP formula, healing modifiers (e.g. Decay), the HP cap, rounding and events are unchanged ("exact" means
  no variance, not a guaranteed final HP: modifiers still apply). Authored direct heals and Regeneration keep ±15 %;
  coefficient (Attack-scaled) recoil rolls; amounts derived from resolved damage stay exact.
- **Effect on results:** no current fixture action uses `heal_missing`; with the old version string the 14 recorded
  battles still give `b9a1ce6e4b5b9247`. The new expected digest `f6be4af36bc18d08` differs only because the engine version
  (0.12.0-4E1) is part of every fingerprint. Older replays are refused with an explanation.
- **Final-tick order (re-confirmed, unchanged):** the damage / heal resolves, the exhausted status disappears, then queued
  reactions run; reactions qualifying by the damage event still do, current-status checks see the effect gone.
- **Spec:** §4.2 — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Build39_Combat_UI_and_Cycle_Refinement_2026-12-10.txt):**

```text
7. BUILD 39 DECISION CONFIRMATIONS AND ONLY MECHANICAL CORRECTION
Owner explicitly approves D-065 (one packet per contributing owner per tick, Shock per owner per pulse, own roll/rounding/reactions, one causal root and shared budgets; accepts rounding differences) and D-066 (carried finite converted packets retain additive nature under applicable copy/transfer scaling and duration; ordinary strongest-wins unchanged). Record dated approval; do not reimplement or rework these rules. D-064 variance remains approved with one adjustment: healing specified as a percentage of missing HP must be EXACT with respect to variance, using the existing missing-HP formula and normal healing modifiers, caps, rounding and event semantics; do not roll variance or consume a variance draw for heal_missing. Preserve other direct authored heals/Regen ±15%; coefficient/Attack-scaled recoil rolls; recoil or other amounts derived from already-resolved damage remain exact with no second roll. No new recoil ability or mechanic needed. Update exact descriptions and tests accordingly, with precise distinction between no variance and guaranteed final HP (modifiers still apply). Confirm final-tick order: damage/heal happens, exhausted status disappears, queued reactions process; event-based damage reactions eligible, current-status checks see expired state. Maintain all D-060–064 and D-067 behavior. Engine/profile/replay compatibility/version handling must follow existing policy for actual mechanic change; explain any digest or outcome differences and why, no forced old digest. Do not claim UI-only changes changed simulation. Existing hand-computed 0-variance baselines and all tests must remain meaningful.
```

```text
Owner's final confirmation, 10 December 2026 (verbatim):
“Absolutely agree with all, the subtle cycle boundary is a stellar idea too. Remaining decision recommendations approved.”
```

### D-069 · V03–V05: target first, prepare, execute (both views) [Build 39 UI]

- **Rule (implementation):** a short tap on a living monster selects it at once (UI-only `pick`, also during playback);
  a second tap on the SAME monster within 300 ms (provisional) opens its inspection; taps never execute. Ability buttons
  have four states from the engine's legal options and exact target vectors: neutral (no compatible selection; tap → "Select
  a target first"), eligible (yellow), prepared (green, "Tap again to use", pulsing glow + moving shimmer, static under
  reduced motion) and unavailable (subdued, reason on tap) plus a mismatch hint for an incompatible selection. Self actions
  need the acting monster itself; all-enemy / no-target actions are eligible without a selection and use the engine's exact
  vector. A preparation is bound to the decision identity (events seen, actor, slot, used slots), action and exact vector;
  another monster, another ability, Back, End Turn, AI move, auto-play, a view switch or a new decision cancels it; the
  same monster keeps it. The second tap revalidates against the current options, submits once through the existing path;
  no queueing during playback. Hold-to-read works in every state and never prepares, cancels or executes. Selection is
  kept across turns and view switches and cleared only when the displayed playback shows the defeat (or on restart /
  exit). Keyboard: I on a focused monster inspects. Engine unchanged.
- **Implementation choices:** 300 ms double-tap window; a mismatch tap explains instead of re-selecting; an unsupported
  future target mode is shown as unavailable with that reason (never guessed).
- **Owner decision (verbatim, Owner_Build39_Combat_UI_and_Cycle_Refinement_2026-12-10.txt):**

```text
3. V03–V05 — TARGET FIRST, PREPARE, EXECUTE
A. Targeting. A short single tap on any living combatant (enemy, ally, or acting monster) selects it immediately, even during enemy/AI turns, reaction playback or animation. Selection is a UI-only actor ID independent of action preparation, not a pending engine decision. A second short tap on the SAME monster in quick succession (provisional ~300 ms, tune if needed) opens its inspection panel; the first tap must not wait for a double-tap timer. Double tap must never execute an action. Defeated monsters may be inspected but cannot be selected as legal living targets. Preserve selection across actions and turns while alive; clear on observed defeat, restart/new battle/exit and other invalidation. Do not clear early because the engine has already simulated future events: use the displayed playback state. Changing view must not alter combat or lose valid selection unnecessarily. Use clearly distinct selected-target and current-actor indicators (suggest cyan crosshair/outline and existing gold acting highlight); both may coexist on the same actor. Preserve visibility of status overlays and readability. Provide a keyboard/accessibility-equivalent inspection interaction without adding a redundant target-choice menu. Keep the existing hold-to-read on nested status/resource chips, and ensure it never counts as a tap or double tap; cancel gesture history on scroll/drag, pointercancel, navigation, background and incompatible interactions. Avoid native double-tap zoom and ghost clicks while preserving normal scrolling/accessibility.

B. All Main/Quick ability buttons show four clear states (use existing dark palette, readable labels and non-color cues):
- Neutral: no selected compatible target, otherwise potentially legal. Short tap on a targeted action with no selection produces a small nonblocking “Select a target first” message. Incompatible target: no yellow highlight; short tap explains mismatch succinctly if useful. Never auto-select another monster.
- Eligible: yellowish highlight when the action is legal with the current selected target, including energy, cooldown, slot, Taunt, Silence and other actual engine restrictions.
- Prepared: first short tap on an eligible ability turns only it greenish and shows “Tap again to use”. Subtle animated charging appearance: soft pulsing border/glow, restrained moving shimmer or gently pulsing energy line; no layout shift, flashing, countdown, forced waiting or automatic cast. Use cheap transform/opacity CSS where possible, reduced-motion static equivalent. Second short tap on the SAME still-valid prepared action with its bound target executes once through the existing submit path.
- Unavailable: visually subdued for cooldown, insufficient Energy, Silence, used slot etc.; show concise reason on short tap, no state changes or execution. Long press must still work. Do not rely solely on color; aria state and readable text/indicators.

C. Target modes (owner explicitly rejected auto-self): single enemy requires selected legal enemy; single ally requires selected legal ally (not self if excluded); teammate-or-self uses selected eligible member; SELF actions REQUIRE deliberate selection of the acting monster itself even if only one valid target. Spark, Sharpen etc. must not silently target self while an enemy is selected. All-enemy/all-ally and genuinely targetless actions are automatic group/none exceptions: eligible without selection, independent of selected actor, use exact engine-provided legal target vector, no arbitrary single-target substitution. They still require the same two short taps. Inspect real registry target modes/req.options; do not invent engine targeting rules. Future target modes unsupported by this UI must be surfaced, not silently guessed.

D. Preparation is bound to the current decision identity, actor, action, slot, and exact target vector/selected target. Selecting a different monster cancels it, even for group actions; selecting the same monster does not retarget a prepared action. Preparing another legal ability replaces previous preparation. Long press of any ability in any state shows tooltip without preparing, cancelling or submitting. Back cancels preparation before leaving battle (existing sheet-first priority); no separate Confirm/Cancel or Target A/Target B buttons; do not add another confirmation step. Clear prepared state on submit, End Turn, AI move/auto, invalidation, new decision/turn, view/lifecycle transitions as needed. Retain selected living monster independently. Revalidate exact current legal action/target vector immediately before submit, including state changes from Quick/Main, Taunt, defeat, Energy and cooldown. No queueing during playback; duplicate/rapid taps cannot submit twice or leak into next actor's turn. Engine alone authorizes action. Selection/inspection allowed while playing but inspection must use only displayed state, not future precomputed HP/status/forecast. If precise dynamic detail cannot be obtained at a mid-playback position, clearly indicate it is not yet available or use a consistent last-resolved displayed snapshot; do not reveal future state. Maintain mandatory End Turn, optional Quick, both action orders, extra-turn exceptions, AI, Skip, Back, auto, speed, V01 and V02. Apply common gesture/target/prepare logic to both views (Technical View can retain its richer diagnostic display). No engine change for this UI.
```

### D-070 · V08: exact inspection from a read-only projection of the displayed position [Build 39 UI]

- **Rule (implementation):** a new read-only `battle.inspect()` (`effects.inspect`) projects every live effect: upcoming
  BASE packets per tick with their owners (Shock per pulse), next tick, ordinary and finite parts, Poison cohorts and
  per-owner packets, Bleed pool and shares, exact remaining base budget — no events, no state change, no draws (not part of
  fingerprints). The lab stores one projection per playback segment, so inspection uses HP / Shield / Energy as displayed
  and effect details from the last completed step (marked "playback in progress"); later results are never revealed.
  Ranges are exact rolled RAW ranges before mitigation; the HP actually lost is in the log. Timestamps stay in the
  Technical / detail text.
- **Source:** section 4 of the brief (quoted under D-071).

### D-071 · V06, V07, V09: concise player-facing tooltips, Combat Help and the three-layer philosophy [Build 39 UI]

- **Rule (implementation):** the hold tooltip is concise and data-driven (`model.brief` / `effectBrief` from the action
  definitions, profile and effect defaults): title (existing synthetic name), "Main / Quick Action · target category",
  Energy cost, a short specific description (types, percentages of Attack / Defense, hit counts, penetration, on-hit
  conditions, stacks, potency tier, durations in cycles, conversion ratio and additivity, copy / transfer ratios, extension
  rule, recoil, missing-HP share) and one footer per named effect; no cooldown, generic hit / crit / Defense / variance /
  restriction boilerplate or time units. Unknown ops are flagged in development and described truthfully. The detailed
  reference (`describeAction`, `tip('actionFull' / 'effectFull')`) is kept unchanged for inspection and Help. Combat Help
  (menu, searchable sections + detailed per-action reference) explains the clock, slots, targeting, accuracy / crit /
  Defense / variance, stacking / expiry, conversion / copy / transfer / extension, Chain Capacity and Energy.
- **Permanent philosophy (owner-approved):** WHAT does it do (tooltip) · WHAT is happening now (inspection) · HOW
  exactly does it work (Help / technical reference).
- **Owner decision (verbatim, Owner_Build39_Combat_UI_and_Cycle_Refinement_2026-12-10.txt):**

```text
4. V06–V09 — CONCISE TOOLTIP, EXACT INSPECTION, HELP
A. Standard ability hold tooltip is now player-facing: title, Main/Quick Action and intuitive target category (Single enemy, Self, All enemies, etc.), Energy cost, short natural action-specific description, followed by short explanations of any named effects applied/manipulated. Keep actual synthetic names/IDs as-is for now; display the existing name/title, do not rename registry definitions or strip information destructively. A shorter presentation label is acceptable only if it preserves existing name and the detailed reference remains intact. No repeated generic hit/crit/Defense/variance/Taunt/Silence/time-unit boilerplate, raw calculation dump, or cooldown mention in the concise tooltip for now. Show special ability-specific damage types, percentages, attack vs Defense scaling, number of hits, meaningful conditional requirements, resource changes, protection/penetration, effect stacks, potency tiers, and duration using cycles (section 5). Make clear whether effects apply once or on each landed hit; preserve chances and conditional clauses where ability-specific. No invented outcomes or false certainty. Normal damage coefficient describes base damage; general ±15% variance, mitigation, criticals and accuracy explained in Help, precise ranges in inspection/detailed reference. Creative natural wording is welcome if exact meaning survives. Illustrations, not new ability definitions:

Double
Main Action · Single enemy
2 Energy
Strikes the target twice, dealing 60% of Attack as Physical damage with each hit.

Hypothetical Poison version (not an instruction to add Poison to Double): “Strikes the target twice, dealing 60% of Attack as Physical damage with each hit. Applies 4 stacks of medium-potency Poison for 4 cycles.” Footer: “Poison: Deals Toxic damage every cycle. Additional stacks increase its damage.”

Heavy: “Delivers a crushing blow dealing 200% of Attack as Physical damage, ignoring 20% of the target's Defense.”
Transmute: “Consumes the target's Poison, converting 60% of its remaining base damage into Burn over 3 cycles. Adds to any existing Burn.” Include Burn explanation. All numbers/target modes/durations derive from actual definitions/profile; examples are not overrides. Include transfer/copy ratios, extension amount/last-tick rule, meaningful cleanse counts, gauge shifts, self recoil, missing-HP percentage, etc. when applicable. Keep multiple effects explained without repeating identical footers.

B. Implement concise text as a shared data-driven layer on the existing explanation system (src/combat-lab/model.js etc.). Preserve detailed current explanations and correct inaccuracies if found against approved rules; do not silently change mechanics to match text. Keep long-press gesture anchoring, placement/quadrant/safe inset, immediate release hide and suppressed click across neutral/eligible/prepared/unavailable states. Test scroll/drag/cancel and compact mobile sizes; tooltip must not trigger execution or obscure controls permanently. Provide concise status descriptions as appropriate; precise details remain accessible. Cover all current synthetic action op forms and design reusable building blocks for future registry. Unknown ops should be flagged in development and have a truthful readable fallback, not claim completeness or silently omit effects. No hand-coded separate copies for each ability or for each view.

C. Potency classifications Low / Medium / High / Extreme for damage-over-time effects (and periodic healing where meaningful). Classify authored/base coefficient, not current Attack/Defense/stat buffs, RNG or accumulated total; Poison per stack, Burn per tick, Shock account for pulse count per tick, Bleed initial wound pool. Use per-kind configurable provisional bands in a presentation/config layer or dedicated profile fields if appropriate; do NOT rebalance actual P0 values. Thresholds not approved as final balance; explicitly report exact provisional thresholds, classification metric, current fixture assignments and rationale. Handle mixed/derived conversions, unknown dynamic potency or nonstandard effects truthfully rather than inventing a fixed tier; conversion text states its exact ratio and source dependence. Store the method for future balancing. Keep exact numbers available in inspection/help. If a duration or potency tier is essential to a decision, it must be conveyed concisely.

D. Double-tap inspection: preserve existing full stats, effective stats, abilities/passives, effects, resources and shields. Improve active effects with actual exact base remaining budget, ticks remaining, next tick and expiry, per-owner/pulse breakdown when relevant, Poison stack cohorts independently, Bleed current pool and remaining base decay budget, Burn/Shock finite plus ordinary components, Regen remaining healing, exact rolled raw range per eligible packet and clear distinction between base raw and actual mitigated HP outcomes. Do not suggest base budget is guaranteed damage. Include detailed action descriptions, exact cooldowns/durations, scaling and variance; derive from engine view/read-only projection (no RNG consumption, no new state mutation), do not extrapolate incorrectly from a single potency when contributions differ. Keep compact overview with accessible detail rather than overwhelming the panel. Inspect both enemy and ally; exact internal timestamps can remain in Technical/debug details. Verify no future-state leakage during playback, especially multi-hit HP updates and final-tick expiry. If mid-playback snapshots are insufficient, document limitations and use the safest consistent visible detail.

E. Accessible Combat Help / Technical reference from in-lab menu (no need to implement a global game help system). Preserve and expose all detailed D-058/D-064 descriptions and mechanics: accuracy/crit/Defense/variance, action slots, targeting restrictions, cooldown and cycle clock, effect stacking/expiry, conversion/copy/transfer/extension, Chain Capacity and relevant resource mechanics. Searchable or organized sections and detailed per-action reference as feasible, keep native Back/Close behavior. Avoid repeating these generic rules inside every concise tooltip. Document this as the permanent three-layer philosophy: what does it do (tooltip), what is happening now (inspection), how exactly does it work (Help/technical reference).
```

### D-072 · Provisional potency tiers for periodic effects (presentation only) [Build 39 UI — implementation choice for review]

- **Rule (implementation):** Low / Medium / High / Extreme from the AUTHORED base coefficient (per mille of the scaling
  stat), never from current Attack, buffs, RNG or totals; NOT balance, P0 unchanged. Metric and lower bounds of Medium /
  High / Extreme: Burn per tick 150 / 350 / 600; Poison per stack per tick 60 / 150 / 250; Shock per tick (pulses × pulse)
  150 / 350 / 600; Bleed initial wound pool 200 / 500 / 900; Regeneration per tick 150 / 350 / 600. Current fixtures:
  Burn 250, Poison 100, Shock 3 × 80 = 240, Bleed 350, Regen 250 — all Medium (bands centred so each P0 default is
  Medium). Conversions and copies state their exact ratio instead of a tier; effects without an authored coefficient get no
  tier. Bands live in `src/combat-lab/model.js` (`POTENCY_BANDS`) for later balancing.
- **Source:** section 4 C of the brief (quoted under D-071).

### D-073 · Combat Cycles: the player-facing time language [Build 39 UI]

- **Rule:** one Combat Cycle = exactly 100 simulated time units (the time an unmodified Speed 100 combatant needs to fill
  its gauge); presentation only (no scheduler, gauge, tick or expiry change). Concise text uses "for 1 cycle", "every cycle
  for 3 cycles", "half a cycle", "1.5 cycles"; live windows show remaining cycles / ticks; the Technical View, log and
  detailed reference keep exact units and timestamps. Stun, Bleed, charges and consumables keep their own end conditions.
  **Implementation choice:** in the turn strip a turn exactly on a 100-unit boundary closes that cycle (t=100 is cycle 1,
  t=150 and 200 cycle 2), so a Speed 100 combatant acts once per cycle, at its end.
- **Spec:** §8 — marked v1.1 amendment (with D-075).
- **Owner decision (verbatim, Owner_Build39_Combat_UI_and_Cycle_Refinement_2026-12-10.txt):**

```text
5. APPROVED PLAYER-FACING TIME LANGUAGE — COMBAT CYCLES
One Combat Cycle = exactly 100 existing simulated time units; same time an unmodified Speed 100 actor needs to fill its gauge from zero. Speed 50 takes two cycles, Speed 200 half a cycle. Not a round, not a fixed number of turns, not real seconds; faster/slower combatants act at different rates, and control/gauge effects can change turn timing. This is a presentation conversion only: do not change scheduler, gauge, recovery cadence, expiry, ticks, reaction ordering or time arithmetic. One normal periodic tick currently every 100 units; describe as “every cycle” when actual cadence is one cycle, otherwise accurately describe the actual interval. Distinguish elapsed combat cycles and periodic ticks; don't imply all effects tick at global cycle boundaries (individual effect cadence can be offset). Explain the clock once in Help. For timed effects use “for 1 cycle”, “for 2 cycles”, “every cycle for 3 cycles”, etc., preserving fractional durations accurately and naturally (e.g. half a cycle for 50, 1.5 cycles for 150). No player-facing t=400 or “100 time units” in concise descriptions. For live inspection show actual remaining cycles and ticks, not simply original authored duration; Technical View and diagnostics retain exact units and timestamps. Periodic status application duration is nominal for a fresh normal application; functional expiry after last tick, existing cadence, independent cohorts and extensions can change actual remaining time. Distinguish this when needed. Stun lasts until next normal turn is skipped; Bleed until pool depleted; charge effects specify count and time limit, e.g. “Blocks the next direct hit within 2 cycles” when one charge; conditional/consumable/permanent/instant effects described according to actual end condition, not forced into cycles. Use actual definitions/profile, no new duration or balance changes. Use same conversion for cooldown explanation in detailed reference, status tooltips and turn display where appropriate.
```

### D-074 · V10–V11: cooldown bar and pinned turn strip with cycle boundaries [Build 39 UI]

- **Rule (implementation):** an ability on cooldown shows a faint bottom bar = remaining / original cooldown, from
  `cooldownUntil` and the DISPLAYED simulation time (never wall-clock), shown even with another restriction. The Battle
  View's instructional turn banner is replaced by a compact strip pinned between the scrolling area and the actions: the
  current actor first (gold), then the existing conditional forecast (no new mechanic, no RNG), ally / enemy borders, sprite
  icons, same-moment groups bracketed (tie priority in the title), ↻ for a repeated actor, faint cycle marks C1, C2 … and
  "C3–6" when cycles pass without a turn. The Technical View keeps its exact timeline and turn bar.
- **Owner decision (verbatim, Owner_Build39_Combat_UI_and_Cycle_Refinement_2026-12-10.txt):**

```text
6. V10–V11 — COOLDOWN BAR AND PINNED TURN ORDER
A. Faint progress indicator on ability button when active cooldown (e.g. subtle bottom bar shrinking as remaining cooldown decreases). Calculate from actual cooldownUntil, current displayed simulation time, original cooldown length; clamp safely, no wall-clock countdown or animation-based time. Where the exact initial cooldown is not present, derive from the authoritative ability/profile or record accurate read-only presentation info without changing engine rules. Distinguish cooldown from used slot/energy/target invalidity; show even if another restriction applies when useful. Remains inspectable by hold; concise ability tooltip omits cooldown for now, detailed info and Help keep duration. When reaches ready, normal eligibility re-evaluates. No rest-time cooldown advance.

B. Remove the redundant instructional turn banner (“Striker's turn — choose the Main Action …”) in the Battle View. Replace its position directly above action controls with compact horizontal always-visible turn order strip, using existing conditional ten-turn forecast, not a new mechanic. Current actor clearly marked, upcoming order readable, distinguish ally/enemy, simultaneous timestamp tie grouping and repeated actors preserved. Owner approves subtle combat-cycle boundaries in this strip: compute from shared clock (global boundaries at multiples of 100 units, including exact boundary timestamps consistently); group/mark future positions without implying all actors get one turn or all effects tick there. If cycles pass without a turn, convey skipped cycles compactly if needed. Use miniature existing sprite icons if straightforward, otherwise concise labels; no final artwork required. Horizontally scrollable if needed, not so tall that it consumes battlefield space. Pin above controls during scrolling, player decisions, enemy/AI turns, reactions and playback; make it independent of the scrolling action area. Retain current actor name, Energy, Main/Quick sections, extra-action indicator and End Turn availability. Playback speed/Skip controls stay available as before. Technical View should retain exact existing forecast/time diagnostics, no duplicate unnecessarily; reuse existing forecast component or presentation model. Never show future simulated events before displayed playback position; forecast conditional, updates when displayed state changes, no RNG mutation. Handle boss/swarm and small viewport/insets. No change to underlying ordering, tie logic or time mechanics.
```

### D-075 · Permanent player-experience principles for tactical combat UI [living design]

- **Principles (owner-approved):** direct battlefield interaction; deliberate two-tap execution; concise descriptions with
  progressive disclosure; precise, inspectable numerical information; comprehensive accessible combat Help; meaningful
  visual state feedback; accessible touch interactions; data-driven shared architecture for future abilities. UI and
  animation never change simulation time, RNG or legal decisions. Final visuals, enemies, PvE structure and balancing
  remain future work.
- **Spec:** §8 — marked v1.1 amendment.
- **Owner decision (verbatim, Owner_Build39_Combat_UI_and_Cycle_Refinement_2026-12-10.txt):**

```text
2. GOAL AND PERMANENT PLAYER EXPERIENCE PRINCIPLES
Make the lab's Battle View a foundation for eventual player-facing tactical combat, not final art or a finished campaign. Keep Technical View useful for precise debugging; both views share the same battle, rules, action decisions and event history. Retain all lab diagnostics, presets and replay tools. The owner explicitly approves V03–V11 below and the Combat Cycle terminology and subtle cycle boundaries. Preserve the existing synthetic ability names/IDs and actual mechanics except the narrowly specified missing-HP healing correction in section 7. Do not start the actual 86-ability registry.

Record these permanent principles in the living subsystem design (marked amendment plus dated decision entries): direct battlefield interaction, deliberate two-tap execution, concise descriptions with progressive disclosure, precise inspectable numerical information, comprehensive accessible combat Help, meaningful visual state feedback, accessible touch interactions, and data-driven shared architecture for future abilities. UI and animations never change simulation time, RNG or legal decisions. Final visuals, enemies, PvE structure and balancing remain future work.
```

## 2026-12-10 — Build 42 follow-up: periodic-effect rhythm (Option C) + future enemy AI / intentions (owner-approved)

Source: `sources/Owner_Build42_Periodic_Effects_and_Future_AI_Direction_2026-12-10.txt` (verbatim). **Approval status:** D-076 records owner evidence; D-077 and D-078 are
owner-approved PRODUCT DIRECTION and requirements for future design (not algorithms, schema or implemented features);
D-079 and the Bleed rhythm of D-080 are the owner-approved provisional P0 experiment implemented now; the Bleed phase
carry rules in D-080 are engineering interpretations for review. Living note: `docs/pve/FUTURE_AI_AND_INTENTIONS.md`.
This is NOT authorization to start 4C or to promote a recovery point (Build 22 stays the primary recovery point).

### D-076 · Build 42 phone test passed (owner-reported); the Build 39 UI refinement is accepted [evidence]

- **Owner evidence (2026-12-10):** the full Build 42 checklist (determinism, targeting / inspection, ability charging,
  tooltips, cooldown, turn order, Help, reaction chains, hunting / progress) is recorded as **owner-reported passed**.
  No phone digest, device timing or measurement was transcribed; the expected digest for Build 42 was
  `f6be4af36bc18d08` (engine 0.12.0-4E1, CI run 48540603820). The UI interaction refinement D-069–D-075 is accepted.
- **Not:** a recovery-point promotion, a milestone approval or a start of 4C.
- **Owner decision (verbatim, Owner_Build42_Periodic_Effects_and_Future_AI_Direction_2026-12-10.txt):**

```text
OWNER EVIDENCE: On 10 December the owner reported verbatim: "Yes latest implementation is an absolute success, phone test passes with all itmes checked!" This follows the full Build 42 checklist including determinism, targeting/inspection, ability charging, tooltips, cooldown, turn order, Help, reaction chains and hunting/progress. Record the checklist as owner-reported passed. Do not invent a separately transcribed phone digest, device timings or measurements; the expected digest is the one above. Build 42's UI interaction refinement is accepted. The owner now wants one final periodic-effect experiment before continuing. This is not authorization to start 4C or to promote a recovery point.
```

### D-077 · Enemy AI architecture and tactical difficulty — a future pillar [approved product direction; not implemented]

- **Approved direction (summary; the verbatim text below governs):** enemies are authored from separable layers —
  identity / art / name / lore / animation; combat build (stats, loadout, passives, unique mechanics); AI personality
  (what it values); AI intelligence / difficulty (how well it pursues that). Encounters combine them freely (e.g. two
  Assassins at Easy and Medium plus a Hard Bulwark); bosses may add bespoke behaviour on top. Example profiles
  (Berserker, Assassin, Bulwark, Healer, Controller, Opportunist, Strategist, Wild) and Easy / Medium / Hard tiers are
  illustrative. Difficulty should come mainly from better decisions, not stat inflation (independent encounter stats
  stay allowed). No cheating: no future-RNG knowledge, illegal targeting, hidden Energy or reading uncommitted player
  input. Lightweight on-device deterministic tactical scoring / search; no LLM or network.
- **Sequencing:** dedicated AI design and testing after the real ability registry and inheritance (4C / 4D), around the
  advanced lab and balance work, before campaign creation; exact milestones need owner approval. Not built now.
- **Engineering notes (today, for later design):** the current `damage-first` and `random` policies — and the harness's
  `status-first` policy in `tools/pve/cadence-compare.js` — are TEST policies, not production AI. The engine already
  separates the side's AI RNG stream (`ai:<side>`) from combat streams and offers a read-only forecast
  (`battle.timeline`) and views, which a future AI must use without advancing combat streams.
- **Owner decision (verbatim, Owner_Build42_Periodic_Effects_and_Future_AI_Direction_2026-12-10.txt):**

```text
2. DURABLE FUTURE DESIGN REQUIREMENTS — DOCUMENT NOW, DO NOT IMPLEMENT NOW

The owner explicitly approved all of the following discussion on 10 December: "Point 1 and 2 absolutely agreed with every single word. Nothing to add, sounds awesome." Record these as approved product direction and requirements for future design, not as finalized algorithms, schema or implemented features. Create a clearly linked living future-AI/intentions design note in docs/pve/ if appropriate; update SPEC.md with marked amendments, DECISIONS.md, README roadmap and LAB.md as relevant, and the authority's project reference/current state as needed. Preserve the owner brief verbatim in docs/pve/sources/ with the established manifest procedure. Use next available decision IDs after D-075; distinguish owner approvals from engineering interpretations. Do not modify previous decisions retroactively.

A. Enemy AI architecture and tactical difficulty (future pillar)
- Reusable enemy design should separate identity/art/name/lore/animation; combat build (stats, loadout, passives, unique mechanics); AI personality (what it values); and AI intelligence/difficulty (how intelligently it pursues that goal). Encounter authoring should permit combinations such as two Assassins with Easy and Medium intelligence and one Hard Bulwark in level 13, with independent looks/stats/unique abilities. Bosses may add bespoke behavior atop shared profiles. Example only, not a level or content assignment.
- Proposed profile examples: Berserker (damage/pressure), Assassin (finish weak/vulnerable or strategically important targets), Bulwark (protect), Healer (heal/cleanse), Controller (disruption/timeline), Opportunist (weakness/status openings), Strategist (coordination/synergies), Wild (unpredictable legal choices). Exact roster and implementation remain to be designed.
- Easy/Medium/Hard are illustrative intelligence tiers: e.g. Easy Assassin lowest HP% and imperfect choices, Medium considers mitigation/shields/kill opportunity, Hard considers threat/healers, forecast, Energy management and combos. Difficulty should meaningfully derive from better decision making rather than just HP/Attack inflation; independent encounter stats still allowed. No cheating, future RNG knowledge, illegal targeting, hidden Energy or reading uncommitted player inputs. Lightweight on-device deterministic tactical scoring/search, no LLM/network required. Current damage-first policy remains a test policy, not production AI.
- Place dedicated AI design and testing after actual ability registry/inheritance (4C/4D), around advanced lab and balance before campaign creation; exact milestone sequencing subject to owner approval. Do not build these now. Existing future enemy art/structure remains undecided (mostly non-SnapMon opponents contemplated).
```

### D-078 · Locked-In intentions — one revealed, committed enemy plan [approved concept; exact design later]

- **Approved concept:** only ONE enemy intention is shown — that of the first enemy in the current conditional turn
  forecast (even when allied turns come first); simple categories (attack, harmful effect, protection, healing, buff,
  control) and intended targets, no exact damage or ability names; combined actions may show several icons, an AoE a
  group marker. The displayed plan is a real commitment: executed against its committed targets when still legal;
  healing / shielding the target, Strength or changed threat do not justify replanning. Replan on the target's death, a
  changed first upcoming enemy (lock moves), the locked enemy's death, or illegality (Silence, Energy loss, Taunt …)
  within legal choices; a skipped (stunned) turn is not an attack. No hidden oracle; isolated AI RNG or deterministic
  evaluation; no RNG change from rendering / inspection; lock changes follow the displayed playback position.
- **Open design questions (deferred to a dedicated review):** exact rules for Freeze, ties, forecast uncertainty, extra
  turns, reactions and gauge manipulation; invalid vs merely less desirable plans; complete turn plans (Main + Quick in
  either order) and their revalidation; future affordability, cooldown recovery, status expiry; timing of lock transfer;
  same-enemy repeat turns; impossible plans; UI marker vs arrows (styling provisional). Nothing implemented; current AI
  unchanged.
- **Owner decision (verbatim, Owner_Build42_Periodic_Effects_and_Future_AI_Direction_2026-12-10.txt):**

```text
B. Locked-In intentions (future approved concept, exact design later)
- Reveal the intention of only ONE upcoming enemy: the first enemy in the current conditional turn forecast, even when allied turns precede it, so the player can respond. No visible intentions for other enemies. Show simple categories (attack, harmful effect, protection, healing, buff, control) and intended target(s), not exact damage or ability names; combined actions can show multiple icons, AoE group indicator. UI styling/target marker versus arrows remains provisional.
- A displayed plan is a real commitment, not an arbitrary prediction. If still legal when its turn arrives, execute the committed action(s) against the committed target(s). Healing or shielding the target, adding Strength, changing threat/advantage etc. do not themselves justify replanning. This gives players meaningful counterplay.
- If a target dies, replan and show updated intention and target at the displayed event. If another enemy overtakes the locked one, release the old lock and lock/replan for the new first upcoming enemy. If the locked enemy dies, move lock. If Silence, Energy loss, Taunt or another constraint makes the plan illegal, revalidate/replan within legal choices. Stun/skip must be reflected; a skipped turn is not an attack. Freeze, ties, forecast uncertainty, extra turns, reactions and dynamic gauge manipulation need exact rules. Distinguish invalidity from merely reduced desirability.
- Consider a committed complete turn plan including Main and Quick in either order; indicate both categories where appropriate, validate remaining actions as earlier actions/reactions resolve. Detailed planning of future affordability, cooldown recovery, status expiry, targets, timing of lock transfer, same-enemy repeat turns, extra actions and impossible plans is deferred to dedicated design review. No hidden oracle of future combat RNG; planning should use public state/conditional forecast, with isolated AI RNG or deterministic evaluation, not advance combat streams. No RNG changes from rendering/inspection. Actual lock changes follow the displayed playback position without future-state leakage. Do not implement plans or alter current AI in this refinement.
```

### D-079 · Option C periodic-effect cadence: activations every half-cycle [owner-approved provisional P0 experiment; engine 0.13.0, profile p0@0.4.0]

- **Rule (implemented):** `statuses.tick_interval` 100 → 50 units with doubled tick counts — Burn 6, Poison 8, Shock 6,
  Regeneration 6 — so ordinary durations stay 3 / 4 cycles (300 / 400 units) and authored potency per tick / pulse is
  unchanged (Burn 25, Poison 10 per stack, Shock 3 × 8, Regeneration 25 raw at Attack 100): ordinary totals double
  (Burn 75 → 150, Poison 40 → 80 per stack, Shock 72 → 144, Regeneration 75 → 150). Conversion keeps the exact rate ×
  remaining BASE budget and spreads over `convert_ticks` 3 → 6 (still 3 cycles; Shock 18 pulse packets by largest
  remainder); it still adds to an existing destination (D-060 / D-066). Extension by +1 cycle now adds 2 ticks (half a
  cycle 1, a part of an interval none) repeating the final scheduled tick with its owner / pulse components (D-062) —
  intentionally more added damage. Copy / transfer / detonation use the actual remaining budgets, durations and
  packets (no double roll, no free instant tick, no exhausted tail). One Combat Cycle stays 100 units; Energy recovery,
  the turn gauge, speed and ties, cooldowns, non-periodic durations, action coefficients, costs, ±15 % variance,
  per-owner packets, one root per activation, Chain Capacity, functional expiry and all UI rules are unchanged. No
  automatic balance compensation; the provisional potency tiers (D-072) stay per tick / per stack.
- **Everything is profile data:** the engine reads interval, counts, `convert_ticks` and the new
  `statuses.bleed.halve_every` (validated ≥ 1) from the profile; no hard-coded 50 / 100 conversion. Authored overrides:
  the lab registry has no explicit periodic duration or tick-count override (audited); explicit time durations would
  stay actual time. Conversion INTO Poison / Bleed stays deferred (unchanged refusal).
- **Fingerprints:** every recorded battle changes (engine 0.13.0-4E1, profile p0@0.4.0); new expected digest
  `ef748e8067aab467`; 0.12.0 replays are refused with an explanation. The hand-computed arithmetic suites
  (`tests/pve-effects.js`, `tests/pve-chain.js`, `tests/pve-variance.js`) pin the Build 42 cadence explicitly as
  fixtures (as they pin zero variance); the new `tests/pve-cadence.js` hand-computes the P0 cadence.
- **Evidence:** `docs/pve/reports/CADENCE_OPTION_C_2026-12-10.md` (2,100 battles per engine + 16 scripted exercises).
- **Owner decision (verbatim, Owner_Build42_Periodic_Effects_and_Future_AI_Direction_2026-12-10.txt):**

```text
3. NOW: OPTION C PERIODIC-EFFECT EXPERIMENT

Owner rejected shortening duration: "Id say B or C, forget A. If dots run out too fast thats a nono. B and C kinda sounds thr same in terms of futhre tinkering. I mean that if we see that something is too op or too weak we would increase or decrease dmg pool either way. So we could even implement C now, because anyway dots now feel too weak to be honest, although i know this is just primitieve simulation". Subsequent owner: "Alright record the future stuff, lets do what we have to now if we need to do a last tweak and then carry on".

Goal: make periodic damage/healing feel more active and impactful while preserving manipulation/synergy windows. Provisional P0 experiment, not final balance. Implement Option C: tick interval 100 -> 50 simulated time units; unchanged duration of ordinary effects and unchanged authored potency per tick/pulse. Do not merely change tick_interval while leaving tick counts unchanged (that would implement rejected A). One Combat Cycle remains 100 units; periodic activation every half-cycle. Keep Energy recovery, turn gauge/speed/tie rules, all cooldowns, control/buff/mark/shield durations, action coefficients, costs and statuses not intended to change as before. Preserve ±15% variance, per-owner packet attribution, per-tick root/Chain Capacity, functional expiration and all UI/playback interaction rules. No automatic balance compensation.

For ordinary full unmodified applications at Attack 100, raw BASE before variance/mitigation:
- Burn: 3 -> 6 ticks, 25/tick, 3 cycles, 75 -> 150 total.
- Poison: 4 -> 8 ticks, 10/stack/tick, 4 cycles, 40 -> 80 per stack. Existing stack cap, normal shared refresh, independent carried cohorts, newest-first selection and ownership rules unchanged.
- Shock: 3 -> 6 ticks, 3 pulses of 8/tick, 3 cycles, 72 -> 144. Do not double pulses or change pulse cap.
- Regeneration: 3 -> 6 ticks, 25/tick, 3 cycles, 75 -> 150. Preserve ordinary strongest and existing finite/ownership behavior; do not implement deferred Regenerative specialization exceptions.
- Adjust P0 tick counts and derived defaultDuration, inspect all explicit authored duration overrides and lab/test fixtures (explicit time durations stay actual time, explicit counts retain meaning unless a specified duration must be preserved). Audit scheduler/expiry, generated profile JS, descriptions and profile validation. Update profile version and engine version as warranted; fresh replays/digests, old incompatible records reject clearly. Do not mutate historical reference fixtures simply to hide regressions. Use profile-derived constants, not unrelated hardcoded 50/100 conversions.

Conversion: preserve EXACT approved rate × remaining BASE source budget. Increase default converted schedule count from 3 to 6 so its nominal 3-cycle duration remains. Example 200 remaining ×60%=120, distribute across 6 x 20 Burn ticks (or exact milli allocation and Shock per-pulse split). If existing destination damage exists, add contributions (D-060/D-066), never double already converted budget or revert to max merge. Preserve explicit authored rates/tick-count exceptions (report any conflict). Detonation/copy/transfer use actual remaining budgets/durations/packets, no double rolling, no free instant tick, no exhausted tails. Explicit +1-cycle extension now adds two half-cycle ticks at the correct ordinary/final scheduled potency, including owner/pulse components (D-062), not one. This intentionally increases added damage. A half-cycle extension adds one tick; partial interval follows existing rules. Audit actual phase alignment and existing copy/transfer scaling/cadence behavior, not just ordinary application. Future conversion INTO Poison/Bleed remains deferred; don't implement.
```

```text
4. PLAYER EXPERIENCE / INSPECTION

Preserve Build 42 UI and D-075 philosophy. Concise tooltips and status explanations describe "every half-cycle" or "twice per cycle" as natural wording. Existing durations remain 3/4 cycles as appropriate. For Bleed explain weakening once per cycle of the effect, with damage every half-cycle. Exact inspection shows actual remaining ticks/pulses, next activation, remaining BASE damage/healing budget, Bleed pool and phase, ownership/cohorts and realistic ranges without future leakage. Keep full technical Help up to date (conversion six ticks, extension counts, cadence, variance, phase). Provisional potency tiers remain per tick/per stack as before, not recalibrated based on doubled total. Ensure no stale text that equates tick with full cycle. Preserve exact simulation units in Technical View/reference, cycles in player-facing text. Preserve 2-second popup lifecycle, 700ms multi-hit pacing, speed controls, compression and cleanup, target first/two-tap/self-selection, long press, cooldown bars, pinned forecast, End Turn, and no UI effect on combat RNG/time. No new UI redesign.
```

### D-080 · Bleed keeps its decay timescale: full pool every half-cycle, halving after every SECOND activation [owner-approved rhythm; phase carry = engineering interpretation for review]

- **Rule (owner-approved, as discussed):** Bleed deals its whole current pool (one packet per owner share) at every
  half-cycle activation and halves (floor; shares re-split by largest remainder) after every second activation, not
  every activation: pool 40 → 40 40 20 20 10 10 5 5 2 2 1 1 = 156 over 6 cycles (was 78). After its last positive
  activation it is removed at once in that root, before current-state reactions (D-061); two activations at pool 1 are
  valid; no zero-pool status. Cap, additive pool, attribution and per-owner rolls unchanged.
- **Phase state and budget (implemented):** each Bleed stores `phase` = activations already dealt at the current pool
  (0 … `halve_every` − 1). The remaining budget is phase-aware — fresh 40 → 156, after the first 40 → 116, after the
  second → 76 — and is what detonation, conversion and inspection use (Bleed → Burn after the first 40: 60 % of 116 =
  69.6 raw, not 93.6).
- **Engineering interpretations (provisional, for owner review — not separately owner-approved):**
  1. A reapplication adds to the existing pool WITHOUT restarting its phase; a fresh Bleed starts its pair (phase 0).
     Consequence: units added between the two halves are dealt once at full size before the halving.
  2. Copy / transfer onto an EMPTY recipient carries the source's phase (an already dealt first half is not regained),
     with the existing potency / owner scaling and the recipient's own cadence (first activation one interval later).
  3. Onto an EXISTING Bleed the destination keeps its own phase and clock and adds the scaled units (the ordinary
     additive pool rule) — without claiming exact budget conservation under a merge.
  4. Bleed has no ordinary expiry, so generic duration extension does not apply to it (unchanged).
  Compatibility checked: D-039 (whole-unit floor carry, min 1) and D-049 unchanged; D-061 holds (removal right after the
  last positive activation); no per-owner phase system, no cap change, no conversion into Bleed.
- **Owner decision (verbatim, Owner_Build42_Periodic_Effects_and_Future_AI_Direction_2026-12-10.txt):**

```text
Bleed special case (as discussed with owner): unlike Burn it has a whole-unit wound pool with floor-halving. Preserve its distinctive decay timescale: deal full current pool each half-cycle, halve it after every SECOND activation, not on every half-cycle. Example initial pool 40, no additions/mitigation/variance: [40,40,20,20,10,10,5,5,2,2,1,1], total 156 across 6 cycles versus 78 before. Last positive tick then immediate removal before current-state reactions; no phantom tail. Keep cap, additive pool, attribution and largest-remainder share redistribution on halving. Two activations at pool=1 are valid; no zero-pool status. Store sufficient deterministic phase state to know whether one or two ticks remain at current pool; remaining budget must be phase-aware: fresh pool 40 -> 156, after first tick -> 116, after second -> 76. Budget for detonation/conversion/inspection includes both pending ticks at each level, exactly accounting for already dealt first tick; not blindly 2× old budget after any tick. Example after first 40 from 40, convert60% of 116 = 69.6 raw, not 93.6. Maintain per-owner rolls and integer halving allocation. Regeneration etc. retain existing separate root per activation.

Bleed engineering interpretation to review and disclose (not a separately owner-approved exact carry rule): reapplication adds to existing pool without restarting its half-cycle phase; new fresh effect starts its two-tick pair. Copy/transfer to empty destination should carry source's remaining phase so already delivered first half is not silently regained, while applying existing potency/owner/cadence scaling; destination with existing Bleed retains destination phase/clock and adds scaled wound pool, as ordinary additive pool rule, without claiming exact budget conservation under merge. Existing carry semantics use pool units, not a finite schedule; don't invent a separate per-owner phase system, alter cap or introduce conversion-into-Bleed. Check whether these provisional interpretations are compatible with existing D-039/D-049/D-061 and author intent. If a consequential conflict or new ambiguous behavior arises, surface it for review rather than silently deciding; isolate/report blocker if necessary. Test reapplication between halves, copying/transferring between halves, merging at differing phases, cap, tiny pool, multiple owners, final expiry, consumption and inspection. Explicitly document phase behavior and any changes vs old rules. Bleed has no ordinary fixed expiry; do not force generic duration extension onto it.
```

## 2026-12-11 — Phase 4E-1 / 4E-1V closed; Build 43 combat-development recovery milestone (owner-approved)

Source: `sources/Owner_Phase_4E1_4E1V_Closure_and_Build43_Recovery_2026-12-11.txt` (verbatim). The owner's separate public-publication sentence, typed in the same
session message (2026-12-11): "I approve publishing build 43 publicly".

### D-081 · 4E-1 interactive lab and 4E-1V visual lab accepted and closed; the Option C baseline accepted; Build 43 = combat-development recovery milestone [owner acceptance]

- **Owner evidence (2026-12-11, owner-reported):** Build 43 on the phone — "dots feel much better now", "All seems to
  work"; determinism MATCH 14/14 · engine 0.13.0-4E1 · profile hash 636a2181d1c7e4d3 · digest `ef748e8067aab467` =
  Node · 209 ms (Android 17, WebView 158.0.8127.92). This equals the Build 43 baseline (code `4a1b514`, CI run 48574459732,
  versionCode 1043). The 209 ms is the phone determinism-check time, not per-action latency or a sustained benchmark.
  No individual checklist items, timings, screenshots or endurance testing are claimed beyond these words; the Build 42
  checklist (D-076) stays historical evidence without a digest.
- **Accepted (milestone gate closure, not a production release):** the revised 4E-1 interactive lab and 4E-1V visual
  lab with both views retained, including the Option C experiment (D-079 / D-080). Current accepted P0 baseline
  (provisional, NOT release balance): half-cycle ticks (50 units), ordinary durations preserved, potency per tick /
  pulse unchanged, doubled ordinary output, six-tick budget-preserving conversion, phase-aware Bleed, the existing UI
  and engine contracts; one Combat Cycle stays 100 units; no other clock rule changed.
- **Retained as provisional implementation choices (NOT separately owner-confirmed):** the three D-080 Bleed
  interpretations — no phase reset on reapplication; the phase carried onto an empty recipient by copy / transfer; an
  existing recipient keeps its phase on a merge (with the known merge-budget trade-off). The owner accepted the overall
  refinement and wanted closure; ChatGPT recommended keeping them provisionally. Open for future review; no code change.
- **Unchanged:** D-077 / D-078 (enemy AI personalities, intelligence-based difficulty, Locked-In intentions) stay
  approved product direction, not implemented (`docs/pve/FUTURE_AI_AND_INTENTIONS.md`). Remaining registry coverage,
  stress, full balance and integration tests remain future work; all deferred questions and dependencies stay.
- **Next eligible stage:** Phase 4C, the family / group registry (86 actives, 40 shared passives, 40 primary traits);
  then 4D (inheritance, rarity / loadouts, 30 specializations), 4E-2, 4F. **4C is not started**; it needs its own
  authorization in a separate, newly oriented session.
- **Recovery (owner-agreed, "agreed, remake the prompt"; publication approved with the exact sentence above):** Build 22
  (`0681beb`, `android-dev-b22`) stays the PRIMARY game recovery point and the emulator drill source. Build 43 is a
  separate combat-development recovery checkpoint preserving the phone-verified synthetic combat foundation before 4C:
  commit `4a1b5147f6d167718bab09c845be3723db1f842f`, versionCode 1043, APK `snapmon-dev-0.6.0-dev.43-4a1b514.apk` SHA-256 `445f567926cddb0c4a9b5beb9fe9130ed6b36cf88e0b2f06ee54193cd1ec3d58`
  (72,747,249 bytes); milestone verify run 48733221054, publish run 48733314629 → annotated tag `android-dev-b43` (→ the
  full original commit) and pre-release https://github.com/patrikarendas-droid/snapmon/releases/tag/android-dev-b43 (not "latest"). Registered in
  `tools/android/recovery-points.json` (drill unchanged) and covered by `tests/save-compat.js`.
- **Owner evidence and instruction (verbatim, Owner_Phase_4E1_4E1V_Closure_and_Build43_Recovery_2026-12-11.txt):**

```text
2. OWNER EVIDENCE AND ACCEPTANCE — PRESERVE EXACTLY
The owner reported on 11 December 2026:

"Okay dots feel much better now I think we got it. All seems to work, determinism:

SnapMon Combat Lab determinism: MATCH 14/14 · engine 0.13.0-4E1 · profile 636a2181d1c7e4d3 · digest ef748e8067aab467 (Node ef748e8067aab467) · 209 ms · Mozilla/5.0 (Linux; Android 17; 2602BPC18G Build/CP2A.260605.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/158.0.8127.92 Mobile Safari/537.36"

The owner's subsequent instruction: "Okay tell me what to give claude to close this stage, then we will carry on with abilities in another claude session".

The owner then asked: "shouldn't we make this build a recovery point too? or not yet". ChatGPT recommended keeping Build 22 as primary game recovery, establishing Build 43 as the combat-development recovery milestone, tagging android-dev-b43, archiving the original APK/checksum and registering it in recovery docs and compatibility tests. The owner replied: "agreed, remake the prompt". Record this as explicit agreement to the additional recovery checkpoint, not as the literal public-publish approval phrase required by the existing workflow.

Record Build 43 as owner-phone-verified and accepted for the current milestone. Match the exact observed result to the Build 43 baseline. The 209 ms is the phone determinism check time, not per-action latency or a sustained performance benchmark. Owner reports the DoT feel is improved and everything appears to work; do not invent individually confirmed checklist items, timing measurements, screenshots, full coverage or extended endurance testing. Build 42's full owner-reported checklist acceptance (D-076) remains historical evidence and does not gain a fabricated digest. Earlier CI/emulator measurements remain separate from this phone result.

Build 43 baseline: code commit 4a1b514, engine 0.13.0-4E1, profile p0@0.4.0 / hash 636a2181d1c7e4d3, debug APK versionCode 1043, CI run 48574459732 (green), artifact 16419759555, https://github.com/patrikarendas-droid/snapmon/actions/runs/48574459732/artifacts/16419759555. Confirm relevant evidence from repo/CI as applicable. Preserve the actual APK-producing SHA separately from any new documentation-only HEAD.
```

- **Closure scope (verbatim, Owner_Phase_4E1_4E1V_Closure_and_Build43_Recovery_2026-12-11.txt):**

```text
3. CLOSE THE CURRENT MILESTONE WITHOUT REOPENING DESIGN
- Accept the revised 4E-1 interactive lab and 4E-1V visual lab, including the Option C experiment D-079/D-080. Half-cycle ticks (50 units), preserved ordinary durations, unchanged potency per tick/pulse, doubled ordinary output, six-tick budget-preserving conversions, phase-aware Bleed and the existing UI/engine contracts are the current accepted P0 baseline. P0 remains provisional, not release balance. Combat Cycle remains 100 units; no change to unrelated clock rules.
- Retain the three implemented Bleed interpretations from D-080 as provisional implementation choices for the accepted baseline: no phase reset on reapplication; phase carried onto an empty recipient by copy/transfer; existing recipient retains its phase on merge. The owner accepted the overall refinement and wants closure; the three individual edge-case policies were not separately explicitly confirmed in the owner's words. ChatGPT recommends retaining them provisionally, including the known merge-budget tradeoff. Do not describe that recommendation as an explicit separate owner decision or a final balance rule. Preserve that distinction for future review; no further code or test cycle is requested.
- Record 4E-1 / 4E-1V as completed/accepted, with the laboratory still available and both views retained for future work. This is a milestone gate closure, not a production release or acceptance of all possible future interactions. Remaining registry coverage, stress, full balance and integration tests remain future tasks.
- D-077/D-078 future enemy AI personalities, intelligence-based difficulty and Locked-In intentions remain approved product direction; do not implement or finalize algorithms now. Retain docs/pve/FUTURE_AI_AND_INTENTIONS.md and its open questions.
- Next eligible stage is Phase 4C, the family/group registry (86 actives, 40 shared passives, 40 primary traits). 4D handles inheritance, rarity/loadouts and 30 specializations; 4E-2 and 4F follow. Phase 4C is NOT started or authorized for implementation by this prompt. A separate Claude session will receive its own task/approval after orientation. Do not produce a detailed 4C plan here. Keep all existing deferred questions and dependencies; no premature Alchemical normalization, Resonant Relic mapping, legacy object integration, future AI or village work.
- Build 22 (0681beb, android-dev-b22) remains PRIMARY game recovery and the unchanged regular emulator recovery drill source. Build 43 is a separately approved combat-development recovery checkpoint: it preserves the completed, phone-verified synthetic combat foundation before 4C. Neither checkpoint replaces the other. The release-packaging exclusion of the PvE engine and dev labs remains unchanged. Save format 3, stable signing and existing package identity remain untouched.
```

## 2026-12-11 — Phase 4C authorized: 4C-A infrastructure and cap experiments (owner-approved)

### D-082 · Phase 4C authorized: 4C-A infrastructure (A1…A7) and cap experiments, then an owner cap checkpoint; R1–R14 are the provisional 4C design contract [owner approval]

- **Owner's exact final message (2026-12-11, verbatim):** "All agree, some extra: / Back button I meant not the android
  back button, but a separate back arrow button on the ability choice interface itself. / Rest approved" (line breaks
  shown as " / "). The owner reviewed the 11 December independent review (Appendix A of the source; archived as
  `docs/pve/sources/Claude_Phase_4C_Independent_Review_2026-12-11.md`) and ChatGPT's adjudication of its Q1–Q16.
- **Authorized now:** 4C-A1…A7 on `feature/android-combat-lab` (registry schema / validator / crosswalk, choice schema
  and replay compatibility, component and modifier hooks, effect-store fixes, event-time provenance, routine / link
  primitives, selectors and called-attack eligibility) plus the bounded cap experiments; then STOP for the owner's
  cap choice and the authorization of 4C-B / 4C-C. The overall 4C-A/B/C/D plan is approved in principle; the six
  family batches (Mechanical → Organic → Botanical → Artifact → Elemental → Electronics), the full contextual choice
  UI (4C-C), 4C-D and 4D are NOT authorized by this decision.
- **Design contract (R1–R14, provisional coefficients, not balance):** contextual choice panel for complex abilities
  with an on-screen BACK ARROW inside the panel (cancels all preparation; not stepwise undo, not Android Back),
  ordinary abilities keep the two-tap flow (R1); Pack Tactics strongest eligible ally (R2); Feast partial consumption
  (R3); explicit copy / transfer / Relay eligibility matrix, numeric buffs scale magnitude and duration (R4); lossless
  transactional transfer (R5); Option C cadence unchanged, Photosynthesis one success per owner per full cycle (R6);
  routines (R7); links and the broadened Relay trigger (R8, a material change of the authored "when you cause"
  wording); hit-gated vs independent components (R9); optional resources (R10); combatant-scoped namespaced traits
  (R11); stronger provisional weaknesses / traits (R12: primary Organic incoming Bleed application +30 %, Botanical Fire
  taken +30 %, Hot Frost taken +30 %, Cold Fire taken +30 %, Mechanical Corroded-and-unshielded outgoing ×0.70,
  Electronics incoming Shock application +30 %, Artifact Corrosion shield consumption ×1.50 REPLACING ×1.25;
  Acceleration +30 % gauge rate, Perfect Alignment +30 percentage points crit vs marks, Made for a Purpose +30 %
  absorption efficiency on grants to other teammates, Structural Integrity own shield consumption ×0.70); additional
  targets by lowest HP % (R13); specific interpretations (R14).
- **Provenance:** the owner's words are the message above; R1–R14, Q1–Q16 and the cap policy are ChatGPT's consolidated
  rules that the owner approved ("All agree … Rest approved"); Claude's recommendations and test evidence are reported
  separately (stage reports, `docs/pve/4C_CROSSWALK.md`). The archived review stays historical evidence.
- **Approved design contract (verbatim, Owner_Phase_4C_Implementation_Authorization_A1-A7_2026-12-11.txt):**

```text
APPROVED R1–R14: DESIGN CONTRACT (provisional coefficients, not final balance)
R1 Contextual choice interface: ordinary abilities retain existing target-first tap target, tap ability to prepare green pulse, tap again to execute; ordinary selection persists as previously accepted. Complex ability press immediately swaps the ordinary ability panel into an inline contextual choice panel; battlefield visible. There is a dedicated small ON-SCREEN BACK ARROW inside this panel that exits the panel and cancels all preparation, returning to ordinary abilities, NOT a stepwise undo and NOT Android Back. Android system Back retains separately accepted safe navigation/back behavior; never cast or spend due to it; do not conflate system Back with arrow. Hold tooltip and double-tap inspection remain safe, no accidental casts. Inside panel choose target then assign an eligible option; green pulsing prepared style, no second tap executes. Each locked pair has distinct matching color on button and target indicator, plus number/icon/label (not color alone); a target can carry several indicators when legal. Current target and eligibility distinct from committed assignments. Tap assignment to unassign/reassign safely; Reset Selections clears preparation. Confirm Choices enabled only if all required roles/effects/modes valid, including optional zero-target choices where authored. Confirm revalidates atomically. Cancel/back/reset/invalid/preview/inspection never change slot, energy, cooldown, simulated time, RNG or chain budget. Targetless choices also supported. Constructive choice schema with per-role eligibility/min/max/distinctness, mode, effect-instance selection (multiple source/status pairs where needed), resource and quantity, not combinatorial vector enumeration. Shared validation for Technical/Battle view, tests, replay and simple AI. Replay version update permitted; parse/convert replay-3 decisions when feasible, but format compatibility != historical deterministic reproduction. Label incompatible engine/profile/registry replay explicitly, do not claim exact reproduction. No advanced AI or Locked-In intentions. A2 only schema, validation, fixtures and necessary compatibility adapter; full choice UI after checkpoint in 4C-C.
R2 Pack Tactics: automatically select other eligible living ally with highest effective Attack, including buffs/debuffs, deterministic tie break. Stunned/Frozen cannot participate, Silence permits basic. Recheck called actor/target eligibility at execution, no free substitution/retarget if invalid or victim dies; 2 capacity before discounts, caller pays, no slot/gauge use or Energy refund; eligible called-attack passives may fire, same root. Q3 below specifies landed marked hit prerequisite.
R3 Feast: consumes up to 3 harmful units, Poison individual stacks newest-first, each other nonstacking instance one; ordinary cleanse still removes whole Poison pool. Heal 0.45A + 0.15A/unit consumed, base even without effects; Digest once per removed instance, not per consumed Poison stack. Q10 specifies order.
R4 Eligibility: explicit operation-specific matrix, no inferred eligibility. Burn/Poison/Bleed copy yes, transfer yes, Relay no; Shock copy/transfer yes, Relay yes on enemy links; Regen copy yes, transfer no, Relay yes ally links; Strength/Fortification/Guard/Haste/Evasion/Precision/Focus copy yes, transfer no, Relay yes ally links; Vulnerability/Exposure/Decay/Corrosion copy/transfer yes, Relay no; Freeze/Stun/Taunt/Barrier/Interception/Hunt/Target/Link Circuit all three no. For unlisted kinds (Silence, Chill, resistance, reflection, Empowerment, Predictive, gauge_lock, routines, etc.), explicitly classify based on approved spec, conservative exclusion for ambiguous charges/relationships; no automatic generic eligibility. Separate copy/transfer/Relay from cleanse/dispel/consume/extend permissions; preserve existing mark rules and authored exceptions. Do not silently change existing operation semantics. If classification is consequential and not established, flag for checkpoint instead of inventing gameplay; implement reusable matrix. Copy/transfer carry remaining duration, source attribution, per-owner packets, stacks/cohorts, finite contributions and Bleed phase, no instant ticks/exhausted tails. Numerical buffs scale magnitude as well as duration; binary effects only duration if explicitly allowed. Default transfer 75% potency AND duration, Fluid Motion 100%; copy owner copier, transfer preserves original status owner, initiator separate. Respect newest-first and all applicable later D-048/049/066/079/080 decisions. Conversion into Poison/Bleed deferred.
R5 Transfer acceptance: source unchanged if nothing accepted. If only 2 of 5 Poison stacks accepted, transfer accepted newest 2 with specified scaling, leave 3 rejected stacks intact on original carrier. Lossless transactional/preflight/commit semantics for partial quantities, preserve provenance and expiry. No remove-then-hope, no silent disappearance, no double scaling; define accepted result for ordinary strongest-wins or mixed finite effects. Actual positive change only triggers Current for initiating actor and allied original carrier; log reason/amount rejected. Tooltip concise: transfer cannot exceed recipient capacity where relevant; adjust if gameplay caps change.
R6 Cadence: ordinary Burn/Poison/Shock/Regen every 50 simulated units (half-cycle), Bleed full pool each half-cycle then halve every second activation; keep D-080 phase carry provisional and exact phase-aware budgets. 100-unit full cycle Energy recovery, Deep Water, routine intervals; no automatic balance compensation. Photosynthesis max one successful Growth gain per owner per full cycle on actual HP restored by owner's Regen to at least one teammate (Q6). Heat Transfer per eligible actual own Burn HP damage event. Ordinary duration unchanged, explicit finite budgets conserved, converted six ticks, exact ownership/rounding/variance rules. No hidden cooldown, gauge or scheduler changes.
R7 Routines: one per caster, new installation replaces old including repair/offensive variant; first activation 100 after install, three full-cycle activations, Redundant Drive +1. Offense retarget lowest HP% eligible if original victim defeated; repair self. Caster death cancels; only natural completion triggers Cycle Completion (+2E); replacement not completion. Non-direct damage, no accuracy/crit/direct-hit passive, independent scheduled root per activation with existing clock/heap. Snapshot potency at install per Q15. Not ordinary copy/transfer/extendable/dispelable unless explicitly authored. Industrial deferred.
R8 Links: exactly two distinct living same-side monsters, either ally pair incl self or enemy pair, three cycles, one per caster (recast replaces own), overlapping links from different casters allowed. No cross-team links. Endpoint OR caster death breaks link, expiry/recast deterministic. Relay broader than original “when you cause”: effects caused by ANY member of link owner's team eligible via that owner's link (link owner must have Relay), copy attributed to that owner, pay own team chain capacity; allowed ally beneficial timed effects or enemy Shock only per R4. Immediate heal/shield/resource transfer not relayable. Base 50% potency AND remaining duration; Low Resistance +25 percentage points potency (75%, not duration). Q1 mandates newly accepted delta ONLY, not accumulated status; eligible copied deltas may propagate through overlapping links, including back edges, if actual meaningful change and paid. No blanket once/root. Explicit event payload/ownership and finite normalization preserve actual packet timing/pulse granularity. Chain Signal separate explicit authored copy per Q2; no capacity charge for active component, subsequent Relay paid. No new linking specializations.
R9 Hit-gated vs independent components: hit-delivered effects require landed hit (Ember/Hunt Down/Frostbite etc.); blocked by shield/Barrier still landed; misses no linked effects. Independent non-attack statuses/utility (Analyze, Scan, chilled Deep Freeze no-damage branch D-020) no accuracy. Authored independent self resource/recoil/buff components may happen despite miss. Classify each component chosen/attempt/hit/crit/actual HP damage/actual heal/overheal/actual gain. Mechanical Cycle chosen main attack resolved incl basic, not called; Blood Trail landed hit marked; Brittle Ice actual direct HP damage while Frozen; Calibration crit marked; Harmonics actual Sonic HP damage. Trigger predicates use event-time marks/type/ownership/Taunt etc.; current eligibility rechecked when executing reaction. No spurious duplicate reactions.
R10 Resources: automatically spend min(available, authored cap normally 3) or all when authored (Discharge, Power Dump), zero-fuel base works. Explicit resource/type/quantity selection only as authored (Repurpose resource, Thaumaturgy optional Essence); no unrestricted partial-spend UI; Capacitive 4D. Gross spend drives scaling; actual gain only triggers gain reactions; transfer after cost, capacity-limited, conserved. High Capacity retain floor(gross/3) in same action, no new gain chain; Circuit Integrity own chosen-active overflow → Energy per unit even capped, distinct actual resource gain. Preserve resource cap and Chain Capacity rules. Q7 Make Do bonus on per-unit component only.
R11 Traits: primary family/group inherent and never inherited, shared actives/passives same strength across origins. Reusable scoped modifier hooks apply to eligible acquired mechanics unless explicitly named only (Thaumaturgy Transmutation); Force of Nature chosen-active damaging statuses across origins. Primary metadata only now; no rarity progression, secondary assignment, loadout legality or specialization implementation. Preserve approved D-014/022/023/024 etc. No generic elemental/family matchup chart.
R12 Approved provisional stronger weaknesses/traits: primary Organic incoming Bleed application +30%; Botanical Fire taken +30%; Hot Frost taken +30%; Cold Fire taken +30%; Mechanical while Corroded and unshielded outgoing ×0.70; Electronics incoming Shock application potency +30% (do not double count copied snapshot); Artifact Corrosion shield consumption ×1.50 REPLACES ordinary ×1.25. Only original primary identity supplies weakness, no inherited secondary weaknesses. Positive primary traits: Acceleration +30% gauge rate Momentum>0; Perfect Alignment +30 percentage points crit vs marks (bounded); Made for a Purpose +30% absorption efficiency of grants to OTHER teammates, not initial grant size (Q9); Structural Integrity own shield consumption ×0.70. No other numerical changes automatically. Profile version bump when real seeds change; retain old baseline reproducibility and exact rational composition. P0 provisional; no balance conclusions.
R13 Additional targets default lowest HP% eligible distinct others up to authored cap, stable tie by stable ID (preserve documented tie-break where explicitly different; record if existing actor order differs). Explicit named priority (Chain Signal partner), authored explicit random and player-selected roles override. This is an approved change from default seeded random for unspecified additional recipients, not global replacement of random effects. True all-target stays all-target, Taunt only eligible single-target offensive choice, no global restriction change.
R14 Interpretations: Center Stage two eligible offensive choices incl Quick, no stronger Taunt change. Rapid Adjustment consecutive landed direct primary damage types, first baseline. Stress Response individual downward 75/50/25 crossings, big hit can trigger multiple, heal above allows recross. Colonize copy only still remaining own Poison from defeated enemy, no duplicate last tick. Full Belly one successful Fortification per owner/root on overheal received. Storage Q5. Adapt choose resistance to last damage type received OR Guard even if type known; Plasticity two distinct Adapt resists, third oldest replaced. Seismic Strike pre-impact shield state determines branch. Repurpose select resource when multiple. Rewrite select eligible allied buff and different recipient, Strength both fallback if none. Reliable Trick Shot cannot miss, ordinary protection/mitigation. Safe Haven team heal THEN cleanse currently lowest HP% living teammate. Detonation choose status vs Charge when both present, zero-fuel base works. Wild Card pick exactly 2 distinct effects: damage 1.3A enemy, shield 0.65A teammate, heal 0.65A teammate; same teammate may receive heal and shield. Preserve precise authored coefficients and access in SPEC and crosswalk; do not reinterpret shorthand as entire definition.
```

- **Authorization and scope (verbatim, Owner_Phase_4C_Implementation_Authorization_A1-A7_2026-12-11.txt):**

```text
PURPOSE AND AUTHORIZATION
The owner has reviewed the 11 December independent review and ChatGPT's adjudication of Q1–Q16. Exact final owner message: “All agree, some extra:

Back button I meant not the android back button, but a separate back arrow button on the ability choice interface itself.

Rest approved”.
This is the separate explicit authorization to begin Phase 4C, starting with A1. The overall 4C-A/B/C/D plan is approved; the authorized execution interval in this prompt ends at the cap checkpoint after infrastructure. Do not start the family rollout, final choice-panel UI rollout, 4C-D, 4D or later work before the next owner authorization. A1–A7 can proceed sequentially without further owner approval if scope and evidence remain sound. The approved future choice UI contract informs A2. Minimal fixture/test UI changes needed to validate infrastructure are permitted, not a full new UI or team builder.
```

```text
STAGED EXECUTION — A1 THROUGH A7 ONLY
Use Appendix A §3/§7/§8 as implementation map, adjusted by approved rules above. About 15 commits overall was an estimate, not a mandatory commit count; A may be split further into focused coherent changes. No big-bang commit. Each A sub-batch has independent hand-computed fixtures, relevant automated tests, full existing CI, and documented actual evidence before next sub-batch. If CI not green or cannot be verified, stop/report; do not claim next step complete. Do not request separate owner approvals for harmless implementation details, but stop for genuine consequential conflicts, inaccessible environment or scope drift. Sequential normal CI; no manual dispatch. No phone installation per intermediate commit.
A1 Registry schema/validator, explicit A/D/flat coefficients, unique stable IDs/scope, generate concise/full description metadata, preserve lab fixtures; fix damage-first scoring for actual coefficient definitions without new tactical intelligence. Use Appendix A stable ID scheme; validate complete crosswalk shape 166 unique/86/40/40/34 groups, no placeholder real behavior claimed. Distinguish schema validation from executable implementation coverage. A1 starts now.
A2 Constructive choice schema and atomic validation; replay version and compatibility strategy, choice-aware simple policies. Test modes, role cardinality, distinctness, same-target, Taunt, invalid/cancel, no RNG/cost, scripts/manual view consistency. Preserve two-tap normal abilities; fixture support only, no full new visual UI yet. Back arrow contract explicitly document for 4C-C.
A3 Attack/heal/shield component extensions, modifier hooks, provisional R12 profile seeds where applicable; named exact source/recipient/protection order; no second variance on exact stored/derived quantities. Increment profile/engine only appropriately, preserve historical baseline data, document exact fingerprint changes. Test direct/non-direct/mixed typed coefficients, conditional crit/pen, rounded values, per-grant efficiency and Corrosion, effective Attack/Defense, resource-keyed rate and history interfaces. No balance retune. Keep actual normal cap seeds unchanged.
A4 Effect-store fixes: transactional transfer/actual acceptance, buff scaling, partial consume, real change detection, explicit overflow, finite normalization, Poison representation, selectors/eligibility filters. Tests zero/partial accepted, no-op identical/weaker effect, full cleanse vs partial consumption, old/new cohort expiry/provenance, carried budget, phase and per-pulse semantics. Run pre/post stress baseline; no premature cap choice.
A5 Event-time provenance and snapshots: hit/damage type/marks/taunted_by before consumption; threshold crossings, per-owner Poison defeat snapshot, history, attack attempted/resolved/hit distinction, removal actor/active/reason, shield grant/recipient/absorption attribution, gauge source, Energy transfer positive actual gain. Avoid duplicate event families triggering twice; trigger event evidence vs execution validity. Tests including stale/dead events, final ticks, marks before/after consumption/interception.
A6 Routine/link primitives and scheduler integration, reaction-scope counters, full-cycle passive hooks, lossless delta payload for Relay, scoped fixture reactions. Preserve independent roots, scheduler ordering, no-op chain cost and reserve/discount behavior. Test replacement/death/expiry/natural completion, overlapping links, snapshots, no active family definitions yet.
A7 Additional-target/splash selectors, called-attack eligibility and selection, pre-hit marks and landed gating support. Deterministic tie rule per approved spec; exact source and target validation. Finish infrastructure regressions and cap experiments. Provide plan/crosswalk update with actual coverage and outstanding decisions Q2 exact packet definition / Q13 exact formula / any unlisted eligibility, no unsupported assertion that all questions are mechanically closed. STOP.

AFTER CHECKPOINT (approved roadmap, NOT execution authorization in this prompt)
4C-B six family batches: Mechanical → Organic → Botanical → Artifact → Elemental → Electronics; all 166 real definitions with focused positive/no-op/boundary tests and exact independent expectations. 4C-C actual contextual choice UI, real descriptions/inspection/help, representative playable scenarios, both views one engine. May overlap later after schema only when authorized; current prompt intentionally defers full C until after cap checkpoint. 4C-D cross-family real synergy/stress, Android CI/emulator, owner phone gate. No automatic progression to 4D. Ability icons are a future visual-polish task, not authorized now; keep stable IDs to support eventual mapping.
```

### D-083 · Q1–Q16 adjudicated: Relay delta, Chain Signal copy, Pack Tactics, Taunt-at-choice, Safety Net / Storage, Photosynthesis window, Make Do, pulse counts, Made for a Purpose, Feast order, Echo, Full Bloom, Detonation, Rally Cry, routine snapshot, Living Response [owner approval of ChatGPT's adjudication]

- **Rule (summary; the verbatim text governs):** Relay copies only the newly ACCEPTED delta of the triggering application,
  never an accumulated instance; back edges allowed when meaningful and paid (Q1). Chain Signal copies one existing Shock
  pulse packet at 75 % (100 % with Low Resistance) as a direct authored component, nothing without Shock (Q2; the exact
  bounded definition of "one Shock pulse packet" is to be reported at the 4C-A checkpoint, NOT implemented in A). Pack
  Tactics calls only after a landed hit on a target marked before the hit (Q3). Attention Seeker uses the Taunt
  attribution captured at choice time (Q4). Safety Net includes the owner as healer; Storage's "own shield" is a shield
  ON the owner (Q5). Photosynthesis window [100k, 100(k+1)) (Q6). Make Do +25 % on the per-unit part only, rounded once
  (Q7). Discharge / Power Dump pulses = 3 + gross Charge spent (13 legal); normal play keeps the current profile cap
  until the cap checkpoint (Q8). Made for a Purpose = absorption ×1.30 (consumption ÷ 1.30), Structural Integrity =
  consumption ×0.70 (Q9). Feast order (Q10). Elemental Echo once per chosen Main Action and target (Q11). Full Bloom
  shortest remaining (Q12). Detonation recoil / splash from the resolved main raw, no extra roll; the exact sequencing
  against D-064 / D-068 is to be confirmed at the checkpoint (Q13). Rally Cry 0–2 player-chosen Taunt targets (Q14).
  Routine potency snapshot at installation; caster defeat cancels routine and link (Q15). Living Response hook with a
  fixture-only source (Q16).
- **Open for the 4C-A checkpoint (not decided here):** Q2's exact packet definition; Q13's exact formula sequencing if
  it conflicts with D-064; any unlisted copy / transfer / Relay classification that is consequential (R4).
- **Adjudication (verbatim, Owner_Phase_4C_Implementation_Authorization_A1-A7_2026-12-11.txt):**

```text
APPROVED Q1–Q16: ADJUDICATION (11 DEC)
These Q numbers are the report's local identifiers, not permanent repo decision IDs. Owner approved ChatGPT's adjudication, including the following clarifications. Use the actual spec and later approved decisions; if a material issue remains unresolved below, record it for the cap checkpoint rather than guessing or reopening settled design.
Q1 Relay copies only triggering application's actually accepted new delta, never entire accumulated instance. Back-edges allowed if meaningful/paid. Ordinary weaker identical reapplications are no-op, cost nothing. Normalize finite contributions losslessly by owner/time/pulse position without collapsing separate Shock pulse/variance semantics. Test mixed and branching networks; the two-node harness is NOT proof of a universal 2x/4x bound. Measure both sides, multiple links, overlapping pairs, capacity and duration, actual packet count/memory, ownership, no false changes. Exact mathematical bounds must include branching, rounding and actual paid capacity. Do not repeatedly copy accumulated finite schedules.
Q2 Chain Signal: no Shock on primary target => no copy; secondary Electric attack still works. Copy one existing Shock pulse packet to prioritized linked partner as direct authored component, 75% potency, 100% with Low Resistance (+25 pp, cap100); not a paid Relay. Subsequent Relay of new accepted contribution follows Q1. IMPORTANT: the owner approved the requirement to define precisely what “one Shock pulse packet” means, not copying the full accumulated instance or every future activation. The report's proposed current ordinary packet plus finite contributions needs an exact bounded definition, including finite-only/mixed target, ownership, remaining duration, multiple eligible partners and deterministic packet selection, consistent with the original authored text. Provide this definition, worked examples and any genuinely consequential alternatives at the A checkpoint before B6. Do not implement Chain Signal or invent additional full-budget duplication in A. Distinguish secondary hit eligibility from the copy component; preserve authored hit gating and request approval if ambiguity materially changes results.
Q3 Pack Tactics: only call after a successful landed attack against an enemy marked (Hunt or Target, any owner) before the hit; unmarked gets ordinary 1.8A attack only. Miss or victim defeated before call => no call or wasted capacity. Barrier/shield still counts as landed. R2 strongest eligible ally.
Q4 Attention Seeker: capture Taunt-at-choice attribution before charge consumed; eligible direct hit on owner triggers even if last Taunt charge disappeared before hit. Historical evidence separate from present eligibility; test Center Stage and interception.
Q5 Safety Net includes owner as healer; any teammate-generated overheal (including owner) converts 60% excess to shield on healed recipient per recipient, eligible paid reaction. Storage “own shield” means shield ON the passive owner, regardless of original grantor; also overheal generated by that owner. +1 Essence per25, max3/event. Preserve distinct grant-source events for Practical Response/Made for a Purpose.
Q6 Photosynthesis fixed global window [100k,100(k+1)); boundary t=100 belongs to window1. At most one successful +1 Growth/owner/window on actual own Regen heal, capped/no-effect does not close window or pay. t100 no HP, t150 actual heal, t200 actual heal => gains at150,200.
Q7 Make Do +25% on per-unit contribution only, exact arithmetic and round once at prescribed final quantity. Power Stroke 3 Momentum bonus .9A*1.25=1.125A; Full Throttle 30*1.25=37.5→38, total58; Repurpose 1/2/3 resources yields 1/3/4 Energy, capacity applies. No baseline amplification.
Q8 Discharge and Power Dump: authored 3+gross Charge spent pulses, including legal13 with primary Electronics/Charged cap10. No arbitrary max12 in final authored formula. Actual technical threshold remains unapproved pending sweeps; current profile caps remain in normal play until checkpoint, experiment via isolated overrides only. Explicit overflow diagnostics in A. No silent loss of earned pulses in final implementation.
Q9 Made for a Purpose = each shield point granted to other teammates absorbs 30% more damage, consumption /1.30 (100 shield absorbs130 before other modifiers). Structural Integrity consumption ×0.70 (100 absorbs about142.86). Neither changes grant size. Exact multiplicative composition with Corrosion, preserve integer rounding and per-grant ownership. Artifact primary Structural Integrity Corroded ×1.50×0.70=1.05; non-Artifact recipient generic Corrosion1.25 /1.30. Do not round ratios prematurely.
Q10 Feast: damaging statuses first, newest-applied first (Poison per stack, newest; Burn/Bleed/Shock each one), then other eligible harmful timed newest-first, up to 3 units. Preserve ordinary cleanse's existing ordering; Digest once per consumed instance; no effect selection UI for Feast.
Q11 Elemental Echo max one successful Vulnerability reaction per chosen Main Action and affected target, not one globally per root. Two damaging status applications on same target => one, three targets can each trigger. Eligible meaningful change and capacity rules unchanged.
Q12 Full Bloom extends one eligible beneficial timed effect per living teammate with shortest remaining duration; ties newest. No manual target/buff selection for this all-team extension. No resurrection of expired effects.
Q13 Detonation: recoil 15% raw main attack including fuel, splash 40% of same resolved raw to up to 2 eligible lowest HP% others per authored non-direct component, no extra variance on derived splash/recoil. Preserve D-064/D-068: independent fresh coefficient packets roll once, exact resolved-derived/stored-budget terms do NOT receive another roll. In particular do not multiply exact consumed status budget by an additional variance factor merely because it joins fresh coefficient damage. Resolve exact formula/crit/mitigation sequencing against existing decisions and test a hand-computed nonzero-variance case (including 0-fuel); if D-064 and report B3/Q13 wording conflict materially, flag exact alternatives at checkpoint rather than silently overwrite the prior variance rule. No Detonation implementation in A; infrastructure must support exact derived and rolled components distinctly.
Q14 Rally Cry: Strength team all; player may deliberately select ZERO, ONE or TWO distinct eligible living enemies to Taunt, confirm valid even if 0 chosen; AI defaults lowest HP% up to2; independent status, no accuracy, not automatic weak-enemy targeting. Owner deliberately wants optional tactical Taunt. Use choice panel in C.
Q15 Routine potency snapshot at installation (effective Attack incl Strength), retarget keeps snapshot, each activation own scheduled root and one eligible variance roll; simultaneous activations existing scheduler sequence. Caster defeat cancels routine and link; endpoint defeat breaks link. No dead-caster ghost links.
Q16 Living Response: implement reusable lifesteal modifier hook, test fixture-only source; no new lifesteal active or Predatory specialization. Trait may be inert in 4C real builds until 4D.
```

### D-084 · Caps: evidence-led policy; normal P0 limits unchanged until the 4C-A cap checkpoint; explicit overflow, gameplay ceiling separate from the technical emergency threshold [owner direction; exact limits NOT decided]

- **Rule:** the active P0 limits stay as they are (Poison 20 stacks, Bleed pool 3 × max HP, Shock 12 pulses per
  ordinary application) until the owner chooses after the 4C-A experiments; the engine may support higher / uncapped
  values only in test-only validated configurations. No silent clipping: overflow is reported explicitly. A GAMEPLAY
  ceiling is a documented rejection with source conservation; a TECHNICAL emergency threshold ends the battle as
  diagnostic `unresolved` (seed / root / state), never a fabricated win / loss or a silent trim. D-010 / D-011 no-op
  semantics, Chain Capacity (base 8 per side, reserves, ceiling 32), shield / Energy / resource caps and the technical
  event / root / time guards stay; no blanket once-per-root restriction; no change to simulation pacing.
- **Status:** the final cap values are an OPEN owner decision at the checkpoint (report with concrete evidence).
- **Cap policy (verbatim, Owner_Phase_4C_Implementation_Authorization_A1-A7_2026-12-11.txt):**

```text
CAP POLICY AND INTERMEDIATE GATE
Owner previously stated: “Agree with everything. About removing caps (or potentially increasing them to a number that is almost unachievable - as a safety barrieer) is subject to auto testing i guess, will see how that behaves. Alright lets involved claude”. Subsequent approval endorses evidence-led approach, not exact final limits. Optimize and instrument now; leave normal active P0 Poison20, Bleed3x maxHP, Shock12 limits until the cap checkpoint, even if engine gains support for higher/uncapped in test-only validated configuration. Do not silently clip overflow: emit explicit diagnostic/overflow outcomes; separate gameplay ceiling (documented rejection, source conservation) from technical emergency threshold (unresolved, seed/root/state, not fabricated win/loss or silent trim). Keep D-010/D-011 no-op semantics, existing Chain Capacity 8 base per side plus finite reserves ceiling32, shield/Energy/resource caps, technical event/root/time guards. No blanket once/root restriction, no changes to simulation pacing. Owner wants spectacular earned finite effects, not arbitrary fear-based limits.
- Poison: lossless cohort/run-length representation with preserved insertion order, individual potencies, original/copy owner, ordinary shared refresh vs independent carried expiries, newest-first selection and partial consumption/transfer. Avoid quadratic recomputation/stale heap and prune cost. A4 fix before raising any actual cap. Test current20 vs 100/1k/10k and larger safe stress (100k application sweep if feasible, bounded with explicit memory/time guard); compare bulk vs incremental, mixed owners, cohorts, prune, Colonize-like propagation/Feast-like consume fixtures, replay/serialization, exact budgets and no-op. Candidate 1k–10k gameplay ceiling only candidate; compare uncapped/diagnostic-only vs high ceiling. Explicitly identify accepted/rejected stacks and never lose rejected transfer source.
- Bleed: recommend no gameplay pool cap, exact arithmetic safety guard after tests; use phase-aware double tick and halving, largest-remainder source shares. Test old3H, 1e3/1e9/2^48 and near/outside safe range with bounded exact calculations; distinguish raw units vs milli, intermediate arithmetic overflow, BigInt/reference comparison, multi-owner, both phases, reapplication, transfer to nonempty pool, budget/detonation and removal. Do not assume safe inputs imply safe products. Guard threshold not yet approved.
- Shock: finite ability-authored pulse counts, 13 legitimate; test 12/13/24/48 and safe higher if justified, original pulse event fanout, variance draws, finite copies/conversion/merge, multi-owner, both sides, performance. Proposed 24 technical threshold is NOT approved permanent limit. Evaluate actual mobile cost before recommendation. Do not collapse distinct pulses into aggregated damage/variance.
- Burn/Regen: strongest ordinary + additive finite preserved; normalize storage without changing precise packet timing or variance stream. No fully stackable Burn, no new Regen stacking (Regenerative 4D exception retained for later).
- Run report §4.3 bounded reproducible sweeps after A4/A6 and A7 as applicable. Include Relay delta networks 2/3/6 members, overlapping links from 3 casters, both teams, 50/75%, no-op/reapply/expiry/death, stress budget and event counts. Compare same seeds/configuration and record timings, peak memory if measurable, application/packet/root counts, queue maxima, digest/serialization, outcomes. Use actual engine and fixtures, distinguish tests of infrastructure from later actual passive code; no claim all abilities exist. Use Node and WebView/emulator via existing infrastructure where possible, and actual CI evidence. If not feasible, explain exact limitation and next evidence needed; do not extrapolate desktop as phone performance. Avoid deliberately exhausting heap or huge unbounded allocation. Preserve diagnostic unresolved semantics. Final cap recommendation with concrete evidence, candidate thresholds and reason; STOP for owner choice. Do not change cap seeds or authorize B automatically.
```
