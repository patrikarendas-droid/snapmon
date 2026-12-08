# SnapMon — PvE Combat Laboratory: technical review and implementation plan (v0.1, planning only)

8 Dec 2026 · Reviewer: Claude Code · Inputs: `SnapMon_Combat_Laboratory_Spec_v1.0.md`, `SnapMon_PvE_Identity_Assignments_v1.0_handoff.json`, CLAUDE.md + DEVELOPMENT_JOURNAL.md on `feature/android-village-lab`, repository code.
**Nothing has been changed.** No branch, commit, push, build, save change or deployment was made.

---

## 1. Verified repository state (read-only)

| Item | Finding |
|---|---|
| Latest development line | `feature/android-village-lab` @ `aaec121` (owner's notes on Village Lab build 26). Based on `b4033d2` = build 22 code `0681beb` + recovery docs. |
| Primary recovery point | Build 22, `android-dev-b22`, commit `0681beb`, versionCode 1022 (`tools/android/recovery-points.json`). Unchanged. |
| Android branch | `ccr-6eaf78d0-vj87lh` (CLAUDE.md names it as the Android dev branch). Village Lab was deliberately kept off it. |
| Pages/production branch | `claude/snapmon-game-dev-7o667u` @ `5d9e1af` (catalogue-only website). |
| This session's checkout | `ccr-cb146870-2azjz7` = `5d9e1af` (the **Pages** head). Its CLAUDE.md is the **old** Pages-workflow version. The current Android-only CLAUDE.md is on the village-lab branch. I followed the newer one. |
| Spec's provenance hashes | Match exactly: CLAUDE.md blob `58dfad4…`, journal blob `abca9eb…`, `inventory.csv` blob `6581c57…` on `feature/android-village-lab`. The JSON's SHA-256 matches `26f63a1…`. |
| JSON validation (local script, not committed) | 2,308 assignments; 0 duplicates; IDs are exactly the inventory set (0 missing, 0 extra); all 2,308 `object_name`s match; 6 families / 34 groups; every group belongs to its family; the per-group counts match spec §2; recomputed FNV-1a projection = **3724067248** (matches). |
| Registry arithmetic | 86 actives (6×3 + 34×2), 40 shared passives, 40 primary traits, 30 specializations, 946 ordered cross-family pairings, 23,650 Legendary identity/spec combinations. All consistent. |
| Hunting combat | `src/game.js` (combat, `MECH`, `RNG = Math.random` swappable), `src/data.js` `FAMILIES` = organic, mechanical, elemental, household, food, botanical. Guarded by `rules-trace`, `gameplay-baseline`, `save-compat` and the rest of `tools/android/run-tests.sh`. |
| Village Lab isolation pattern (reusable) | `src/village-lab/` is lazy-loaded from Settings (DEV_TOOLS + unlocked), keeps state in memory only, is left out by `build-web.js` without `--dev-tools`, `check-web.js` fails a release package that contains it, and static tests check it has no storage access. |
| CI | `android-apk.yml` builds a signed debug APK on pushes to `feature/android-**` (versionCode = 1000 + run number, so it always increases). |

### Collisions found
- **Family IDs collide with hunting.** `organic`, `mechanical`, `elemental` and `botanical` exist in both systems with different meanings. `food` is a hunting *family* but a PvE *group*. 1,491 of the 2,308 objects have a hunting family that differs from their PvE family. Every PvE ID must be namespaced, and any later UI must say "hunting family" vs "PvE family" explicitly.
- **Not every captured monster has a canonical object ID.** `createMonster` allows `obj = null` (a category default, or `'other'` + word). Those monsters have no PvE assignment. This has to be solved before integration (see §9).

---

## 2. Contradictions and ambiguities (each has a proposal; none will be applied without your OK)

**A = blocks a deterministic implementation of the milestone named. B = can use the stated P0 default and be revised later.**

### Scheduler and time (4A)
1. **[A] Energy "Start 4/10".** I read this as start 4, max 10. Please confirm.
2. **[A] Representing time.** Speed 150 gives a 66.67-unit turn interval, which is not a whole number. Proposal: integer simulated time in 1/1000 units. Gauge is kept as integer points: per tick each actor gains `baseSpeed × rate_bp` points (rate in basis points, 10000 = 100%), and the threshold is 10¹¹ points. The ready time is rounded **up** to the next 1/1000 unit, and the overshoot is kept as excess gauge, so long-run turn ratios stay exact. Everything stays below 2⁵³, so it is exact in JS. When a rate changes mid-wait, the actor's gauge is integrated up to "now" and the actor is rescheduled.
3. **[A] Root granularity of scheduled activations.** Proposal: **each effect instance's tick is its own root** (Burn on X, Poison on Y and routine Z at the same time are three roots), plus one root per global-recovery boundary. The alternative is one root per timestamp. This choice changes how much reaction capacity a status-heavy or swarm battle generates (see D1).
4. **[A] Turn roots.** Spec §5.1 implies up to four roots per normal turn: turn-start, bonus, main and turn-end, each with fresh budgets for both sides. Please confirm. Also confirm that the turn-start and turn-end events still occur on a Stun-skipped turn, as §5.1 proposes.
5. **[A] Tick counts versus durations.** Proposal: "×3 ticks" means duration = 3 × 100 (Burn 300, Regen 300, Shock 300, Poison ×4 = 400). The final tick lands exactly on expiry and resolves before it. "Default duration 200" applies only to non-ticking effects. A routine with Redundant Drive gets +100 of duration.
6. **[A] Set Routine ticks "at each global tick".** Do routines fire on absolute boundaries (t = 100, 200…, like Deep Water) or 100 after installation (like statuses)? Proposal: offset from installation, like statuses, because "global tick" is used loosely elsewhere. Your call.
7. **[B] Repeated control.** Proposal: Stun does not stack; re-stunning while stunned does nothing. Re-freezing while frozen refreshes to 100 from now and does not add time. Repeated freeze is one of the starvation stress tests.

### Damage and effects (4B)
8. **[A] How modifiers combine.** Proposal: outgoing additive bonuses (Strength changes A, Mass Advantage +20%, Empowerment +flat) form one additive bucket. Incoming multipliers (Vulnerability ×1.20, Guard ×0.75, resistance ×0.80, family weakness ×1.15) **multiply** in a stable definition order. Penetration sources **add** and are capped at 100%. Crit is applied after accuracy and before defense, as in the listed order.
9. **[A] Rounding.** Proposal: round-half-up exactly once per packet. Intermediate values use only `+ − × ÷` doubles, never `Math.pow`, `exp` or trig, so results are identical across devices. Fractional resources and copies are floored with minimum 1 where the spec says so. Multi-source remainders (Bleed shares, Poison) go by the largest remainder, ties broken by stable actor ID.
10. **[A] Reapplying an effect.**
    - Burn: if the new potency is weaker, keep the stronger owner and potency, and set duration to max(remaining, new).
    - Poison: do new stacks reset the shared duration to full (400), or only add stacks? Proposal: reset to full.
    - Buffs: same owner refreshes; different owners are tracked separately and the strongest applies.
11. **[A] Reactions that would do nothing.** Proposal (a general rule): a reaction is *eligible* only if it can produce a positive, meaningful change at execution time. Examples: Hydration with no Haste, Safety Net at the shield cap, a transfer with no room. An ineligible reaction is logged as "skipped: no effect" and is **not charged**. Without this rule, budgets drain on no-ops and loop termination becomes muddy.
12. **[A] Interception (Bodyguard).** Is it a free redirect or a paid reaction? Proposal: free, because it changes the recipient without creating a new packet. It uses up its interception charge, and the loop guard is "once per hit".
13. **[A] Shield events.** I accept the spec's proposal: one logical absorption event per recipient per incoming packet, carrying per-grant amounts, and one break event per exhausted grant. Break passives are per-grant (Practical Response is about "a shield **you** granted", which fits). Please confirm.
14. **[B] Anchored "+25% self shield and Guard reduction".** Is it 25% → 31.25% (×1.25) or +25 percentage points? Proposal: ×1.25. Related: does primary-Artifact Corrosion ×1.35 *replace* the generic ×1.25? Proposal: replace.
15. **[B] "Marked".** Proposal: any owner's Hunt or Target mark counts, unless the text says "you marked" (Motion Sensor) or names Hunt only (Apex Instinct).
16. **[B] Taunt.** Spec proposes expiry at 200 *and* consumption on the eligible action. I'll use both unless you object.
17. **[B] What counts as an "attack" / "main attack".** Proposal: any chosen or called action with at least one direct-hit damage component against an enemy. The basic attack counts, which matters for Mechanical Cycle and Relentless.

### Chain Capacity (4B)
18. **[B] Second Wind edge case.** With 1 capacity left and only cost-2 reactions queued, the reserve is never released, because the budget never reaches exactly 0. That follows the spec literally. Is it intended?
19. **[B] Discount order.** Proposal: Neural Efficiency (static) first, then Predictive Routing (once), then Optimized (once per root), floor 1. A discount counts as consumed only when it actually lowered a paid cost.

### Packages (4C/4D): mostly the spec's own "confirm" items
20. Force Bolt type mapping and Physical fallback. Deep Freeze's Freeze branch deals no damage. Accept both as written?
21. **Resonant Relic** "repeat 30% of the primary effect". Every active needs an explicit `primaryEffect` field in its definition. I would author that field for all 86 actives as data and send the list for your review, rather than guessing silently.
22. Living Response: apply ×1.25 to the raw Predatory heal before the actual/excess split, with no separate event. Capacitive/High Capacity: the gross chosen amount drives power, then retain floor(gross/3). Collector: excess is measured per activation. Fortunate: the first eligible secondary effect, otherwise one paid Focus per action. Accept the spec's proposals?
23. Nectar "scales with healing power": there is no healing-power stat. Proposal: A × healing-done modifiers.
24. Opportunist "an ally defeats": under the default rule (ally excludes self), your own kill does not count. Intended?

### Lab operations
25. **Exporting from the phone.** The APK has no INTERNET permission. Options: (a) copy JSON to the clipboard (no native change), or (b) Android share sheet / Save-as file (small native plugin, no new permission). Proposal: (a) now, (b) only if clipboard size becomes a problem.

---

## 3. Independent design concerns (for discussion, not silent changes)

- **D1 · Capacity scales with the number of roots, not with turns.** Every status tick, turn-start, bonus and main action opens a root with fresh budgets for **both** sides. In 3v15 with Poison on every enemy, the player side's reactive passives get 8 capacity for *each* enemy tick root. Reaction volume per simulated 100 units therefore grows with enemy count × status count. It is all finite and legal under the spec, but it is the main balance and performance unknown. 4F should measure it explicitly (paid activations per 100 time units by roster size). It is not a reason to change the rule now.
- **D2 · Energy economy.** Start 4, +1 per 100 units, +2 for a basic, High costs 5 with a 200 cooldown. High actives may be rare early in a fight. The simulation should report usage per cost tier.
- **D3 · Freeze/delay lock.** Several Cold or Heavy actors plus Chill could starve one target. Needed tests: max wait per actor, and the share of turns.
- **D4 · Log volume.** Up to 64 paid activations plus fan-out per root, over thousands of roots, would make full logs in 10,000-battle batches too large. Logging levels (full / summary / counters) must never change results. A rolling trace hash is always computed, so a summary-level run can still be verified against a full replay.
- **D5 · Hidden-order bugs.** All ordering goes through explicit sort keys (time, phase, stable IDs). Nothing may depend on object-key iteration or insertion order.

---

## 4. Proposed architecture

### 4.1 Principles
- **One pure engine.** No DOM, storage, `Math.random`, `Date` or wall-clock reads. Input = scenario + seed + decisions. Output = state + events. A static test enforces this.
- **Same code in Node (tests, batch simulations) and the WebView (lab).** Plain JS, UMD wrapper (like `src/village-lab/model.js`), no build step, no new dependencies.
- **Data-driven definitions with small named handlers.** Most abilities are lists of generic *effect ops*. Truly bespoke logic (Catalyst Burst, Transmutation, Wild Card…) gets one named handler with its own unit test. Numbers come **only** from a versioned profile, never from code.
- **Everything namespaced:** `pve.fam.organic`, `pve.grp.animal`, `pve.act.animal.hunt_down`, `pve.pas.…`, `pve.trt.…`, `pve.spc.organic.predatory`.

### 4.2 Files (proposal)
```
src/pve/                      engine (dev-only until integration is approved; excluded from release packages)
  core/  rng.js  time.js (fixed-point time + gauge)  heap.js  hash.js
  engine/ state.js  scheduler.js  events.js  chain.js  targeting.js  actions.js
          damage.js  heal.js  shield.js  status.js  resources.js  modifiers.js  battle.js (public API)
  defs/  vocabulary.js  registry.js  organic.js botanical.js elemental.js mechanical.js electronics.js artifact.js
         lab-fixtures.js (synthetic test-only definitions)
  build/ identity.js (rarity gates, inheritance, specializations, loadout validator)
  ai/    policies.js (scripted, damage-first, support-first, seeded random-legal)
  sim/   runner.js  replay.js  metrics.js  export.js
src/combat-lab/               dev-only lab UI (lazy-loaded like Village Lab; Web Worker for batches)
content/pve/  profiles/p0.json  identity/assignments-v1.0.json (verbatim handoff)  SPEC.md (copy of v1.0)
tools/pve/    sim.js (Node batch CLI)  replay.js  validate-identity.js
tests/pve-*.js                registered in tools/android/run-tests.sh
docs/pve/DECISIONS.md         every interpretation choice, with date and owner approval
```

### 4.3 Data model (key shapes)
- **Definition:** `{ id, kind: active|passive|trait|spec, origin:{family, group?}, tier: starter|advanced, slot: main|bonus, cost: low|med|high, tags:[attack, direct, single, multi, heal, shield, status, consume…], target:{side, mode, count}, effects:[op…], trigger?:{event, filter}, reaction?:{baseCost}, primaryEffect?, handler? }`. Magnitudes are referenced as profile keys, e.g. `coef: 'p.animal.hunt_down.A'`.
- **Actor (battle instance):** stable battle actor ID (never an object ID), side, base and current stats, rarity, identity {primary fam/grp, secondary fam/grp, specs}, learned and equipped loadout, Energy and optional resources, cooldowns, gauge, effect instances, alive.
- **Effect instance:** `{ iid, defId/kind, owner, source lineage, holder, potency snapshot, stacks/pool/pulses, appliedAt, expiresAt, nextTickAt, version }`. The version number invalidates stale scheduled events after a refresh or removal.
- **Event:** `{ seq, t, type, rootId, parentSeq, origin category, sourceActor, recipient, ownerOfEffect, amounts{raw, mitigated, actual, excess, absorbed}, refs }`.
- **Root:** `{ id, kind, t, budgets:{A:{base, reserves[], spent, ceiling}, B:{…}}, queue (FIFO), discounts, counters }`.

### 4.4 Main loop
1. Pop the earliest scheduled item. Order: time, then phase (ticks/recovery, then expiries, then turns), then stable key. Discard it if stale.
2. Open a root and snapshot both budgets and reserves.
3. Resolve the parent packet **completely**. Emitted events are buffered and eligible reactions are matched in the order event seq → priority → owner actor ID → definition ID.
4. Drain the FIFO. For each reaction: recheck alive and eligibility, compute cost after discounts, pay the owner's side (or release the reserve at exactly 0), execute it, and enqueue its reactions.
5. Close the root, check the battle outcome, and update the trace hash. If a decision is needed, stop and return `needsDecision` (the UI or AI answers). Simulated time never moves while waiting.
6. Emergency guards (10k events per root, 100k roots, 50k time units) end the run as **unresolved**, with a diagnostic snapshot.

### 4.5 RNG
- Counter-based: `u32 = hash(seed, stream, counter)`, with separate streams for `combat` (accuracy, crit), `target` (explicit random targets) and `ai:<side>`. The whole RNG state is a few integers, trivially stored in snapshots.
- Previews and UI never draw from the RNG.

---

## 5. Branch and rollback strategy

- **Proposed new branch:** `feature/android-combat-lab`, created from `feature/android-village-lab` @ `aaec121`.
  - It keeps the Village Lab working in the same dev APK.
  - The journal continues as a single line of entries.
  - The `feature/android-**` pattern means CI builds a phone-installable debug APK automatically.
  - `feature/android-village-lab`, `ccr-6eaf78d0-vj87lh`, the Pages branch and all tags stay untouched.
  - ⚠ This session's harness assigned `ccr-cb146870-2azjz7`, which points at the stale Pages head and does not trigger APK builds. Using the new branch name needs your explicit approval.
- **Checkpoints:** each milestone ends with a green CI run, a journal entry recording the checkpoint commit SHA and CI run, and a short report. No tags, releases or milestones without approval. Lab builds are **never** recovery points.
- **Rollback:**
  - Inside the lab: revert commits, or branch from a recorded checkpoint SHA. No history rewrite or force-push.
  - On the phone: unchanged (`docs/RECOVERY.md`; build 22 is primary). The lab adds no save data, so installing or rolling back a lab build is save-neutral. This is proven by save-compat staying unchanged and by a static "no storage" test.
- **Isolation guards (CI):**
  1. `build-web.js` leaves out `src/pve/` and `src/combat-lab/` without `--dev-tools`, and `check-web.js` fails a release package that contains them.
  2. `game.js`, `data.js` and hunting UI flows are unchanged. `rules-trace`, `gameplay-baseline`, `generator-snapshot` and `save-compat` must pass byte-for-byte.
  3. A static test checks that no hunting file references `PVE` except the single Settings card loader in `ui.js`.
  4. A static test bans `Math.random`, `Date`, storage and network from `src/pve/`.

---

## 6. Milestones (each independently testable; each ends with an owner gate)

| Stage | Contents | Gate evidence |
|---|---|---|
| **4.0 Decisions + data intake** | Approve this plan and the §2 answers. Commit the spec, JSON (verbatim, SHA-checked), `DECISIONS.md` and `validate-identity.js` (coverage, membership, FNV, counts). No engine code. | CI green; identity validator passes against the current `inventory.csv`. |
| **4A Foundation** | rng, fixed-point time, heap, state, scheduler (gauge, carry-over, global recovery, ties, Haste/Chill rate, Advance/Delay, Freeze/Stun hooks), Energy, cooldowns, basic attack, legal actions/targets, plain damage, defeat/draw/stalemate, decisions API, trace hash, replay, Node CLI. | Speed 150/100/80 turn ratios exact over long runs; tie fixtures; same seed → identical trace; replay hash equality; stalemate detection. |
| **4B Primitives + Chain** | All statuses, marks, buffs, controls; heal (actual/excess/Decay); Shield/Barrier/Guard; resources; complete event contract; roots, two budgets, costs, discounts, reserves, ceiling, skip reasons; emergency guards. Synthetic `lab-fixtures` definitions prove budgets **before** the real packages exist. | Independent-budget fixture (8/5 → 7/5 → 7/4…); Second Wind and cap; synthetic infinite-loop candidates terminate by budget; event-contract unit tests. |
| **4E-1 Minimal phone lab** *(moved earlier)* | Dev-only Settings entry. Scenario picker, battle view (timeline, HP/shield/Energy/statuses, both budgets during chains), manual actions, event log, seed and replay. | You can play abstract battles on the phone early and judge feel and readability before 200 definitions exist. |
| **4C Registry** | Packages in dependency order: Mechanical + Artifact (shields/defense) → Organic + Botanical (heals/marks/Growth) → Elemental (statuses/conversion) → Electronics (Charge/links/Second Wind). One test file per family, one test per definition, plus "promised synergy actually fires" checks. | All 86 / 40 / 40 definitions tested; registry validator (unique IDs, all profile keys exist, no unused keys). |
| **4D Development** | Rarity gates, learnable/equipped sets, inheritance, both specializations (30), composition order, build validator, mirrored identities, 946-pairing coverage, Prism Circuit fixture (with reflection and separate exhaustion). | Gating tests; 30 specs alone plus selected cross-origin pairs; the Prism fixture terminates as the spec describes. |
| **4E-2 Full lab tools** | Build editor with legality messages, profile editor (versioned overrides), AI policies, batch runner in a Web Worker, aggregate tables, replay viewer (step by root/event), JSON export. | Exports replay bit-for-bit in Node. |
| **4F Readiness** | Stress (2v2…3v15, 5v10, reinforcements, duplicates), cap 16/32/64, Speed extremes, memory/queue/time metrics on the phone and in Node, D1–D3 measurements, final report. | Report with failures and risks; no live integration. |

---

## 7. Determinism, testing, simulation and replay

- **Replay record:** engine version + git commit, definitions hash, profile ID + hash + overrides, scenario, seed, RNG algorithm, AI policy versions, the ordered decision list, and periodic snapshot checkpoints (state + RNG counters + trace hash) so a divergence can be located.
- **Golden traces** in `tests/fixtures/pve/` for each required spec fixture. A deliberate rule change re-records them with a reason, like `rules-trace` today.
- **Test layers:**
  - unit tests (each op, status, resource, definition);
  - interaction fixtures (spec §8 lists);
  - property tests over seeded random legal builds: no NaN, HP ∈ [0, max], resources within caps, the clock moves forward, every root finishes, and spend never exceeds the ceiling;
  - batch simulations (Node CLI, not in the fast suite; 100 → 1,000 → 10,000+ as runtime allows);
  - phone performance checks in the lab.
- **Simulation output:** JSON per run (the spec §8 contract) plus a CSV aggregate. Results are classified as *powerful finite build* / *progression-trivialising build* / *defect*. No auto-nerfs and no win-rate thresholds.

---

## 8. Lab UI (phone-first, dev-only)

- Same isolation as Village Lab: a full-screen layer, scoped CSS, memory-only state, hardware Back, and removal of all listeners on exit.
- Battle view layout:
  - timeline strip (next ~8 turns, refreshed after every change);
  - compact actor cards with tap-to-inspect (stats, effects with source/owner/expiry, resources);
  - action sheet with costs, cooldowns, eligibility reasons and non-random previews;
  - chain panel showing both teams' remaining/spent/reserves and the end reason;
  - pacing: speeds up after 3 and 10 reactions, with skip-to-summary. Animation never touches the engine.
- Large rosters (3v15) use a compact list mode.

---

## 9. Future integration of the approved classifications (Phase 6+; not now)

- The primary identity is **derived, not stored**: `pveIdentity(objectId)` is a lookup in generated `src/pve-identity-data.js`, built from the committed JSON and stamped with `classification_revision`. Hunting code never reads it. A test checks that `game.js` is independent of it.
- Saves: nothing is written until an approved integration milestone. After that, only **additive** data: a separate `S.pve` namespace keyed by monster ID, holding player choices (secondary identity, specializations, loadout, training). Existing monster records are untouched, so older builds still load the save (save-compat).
- Validation at integration:
  - match every canonical ID exactly;
  - report objects that were added, removed or renamed since revision 1.0;
  - no automatic remapping.
- **Open items for that phase (your decisions later):**
  - captured monsters with `obj = null` or a non-canonical ID: they need a rule, e.g. no PvE eligibility, or an owner-approved mapping;
  - how to present hunting family vs PvE family side by side;
  - whether the catalogue may show PvE identity read-only.

---

## 10. Decisions needed from you

1. Approve the branch plan: a new `feature/android-combat-lab` from `aaec121`, instead of the session's `ccr-cb146870-2azjz7`.
2. Answer or accept the **[A]** items in §2: 1–6, 8–13.
3. Accept or adjust the **[B]** defaults: 7, 14–24.
4. Phone export method (item 25).
5. Milestone order, including moving a minimal phone lab (4E-1) before the full registry.
6. Whether D1 (capacity per root versus swarm size) should get a dedicated measurement report in 4B rather than 4F.
