# Future enemy AI and Locked-In intentions — living design note

**Status (2026-12-10):** owner-approved PRODUCT DIRECTION and requirements for future design (D-077, D-078; owner:
"Point 1 and 2 absolutely agreed with every single word. Nothing to add, sounds awesome."). **Nothing here is
implemented**, and nothing here is a finalized algorithm, data schema, roster, level or content assignment. The owner's
words are kept verbatim in `docs/pve/DECISIONS.md` (D-077, D-078) and
`docs/pve/sources/Owner_Build42_Periodic_Effects_and_Future_AI_Direction_2026-12-10.txt`; where this note and those
texts differ, the verbatim texts govern. This note collects what later design work must honour, what is already true in
the engine, and the questions still open. Update it as design reviews settle them (with new dated decisions).

## 1. Placement

- Dedicated AI design and testing come **after** the real ability registry and inheritance (4C / 4D), around the
  advanced lab and balance work, **before** campaign creation. Exact milestone sequencing needs owner approval.
- Future enemy art and PvE structure remain undecided (mostly non-SnapMon opponents contemplated; D-059 direction).
- Today's `damage-first` and `random` policies (`src/pve/sim.js`) and the comparison harness's `status-first` policy
  (`tools/pve/cadence-compare.js`) are TEST policies, not production AI.

## 2. Enemy architecture (D-077, approved direction)

An encounter enemy is assembled from separable layers:

| Layer | Holds | Notes |
|---|---|---|
| Identity | art, name, lore, animation | independent of how it fights |
| Combat build | stats, loadout, passives, unique mechanics | encounter stats may still vary independently |
| AI personality | what it values | e.g. Berserker (damage / pressure), Assassin (finish weak / vulnerable / strategically important targets), Bulwark (protect), Healer (heal / cleanse), Controller (disruption / timeline), Opportunist (weakness / status openings), Strategist (coordination / synergies), Wild (unpredictable legal choices) — examples, roster to be designed |
| AI intelligence / difficulty | how well it pursues that goal | Easy / Medium / Hard are illustrative tiers (e.g. an Easy Assassin targets the lowest HP % with imperfect choices; Medium also weighs mitigation, shields and kill opportunities; Hard also weighs threat / healers, the forecast, Energy management and combos) |

- Encounters combine layers freely (example only: two Assassins at Easy and Medium plus one Hard Bulwark, each with its
  own look, stats and unique abilities). Bosses may add bespoke behaviour on top of shared profiles.
- Difficulty should come mainly from **better decisions**, not HP / Attack inflation.
- **No cheating:** no knowledge of future RNG, no illegal targeting, no hidden Energy, no reading of uncommitted player
  input. **On device:** lightweight deterministic tactical scoring / search; no LLM, no network.

## 3. Locked-In intentions (D-078, approved concept)

- Reveal the intention of **one** enemy only: the first enemy in the current conditional turn forecast, even when allied
  turns come first. No visible intention for any other enemy.
- Show categories (attack, harmful effect, protection, healing, buff, control) and the intended target(s); no exact
  damage, no ability names. A combined action may show several icons; an area action a group indicator. Target marker
  vs arrows and all styling: provisional.
- A displayed plan is a **commitment**: if still legal when its turn arrives, the committed action(s) are executed
  against the committed target(s). Healing or shielding the target, added Strength, changed threat or advantage do not
  by themselves justify replanning — this is the player's counterplay.
- Replan (and show the new intention at the displayed event) when: the target dies; another enemy overtakes the locked
  one (release the old lock, lock / plan the new first upcoming enemy); the locked enemy dies (the lock moves); Silence,
  Energy loss, Taunt or another constraint makes the plan illegal (revalidate / replan within legal choices). A stunned /
  skipped turn is reflected and is not an attack. Invalidity must be distinguished from merely reduced desirability.
- Consider a complete committed turn plan (Main and Quick in either order), showing both categories where appropriate,
  with the remaining actions revalidated as earlier actions and reactions resolve.
- Determinism and fairness: plans use public state and the conditional forecast, with an isolated AI RNG stream or a
  deterministic evaluation — never by advancing combat streams; rendering and inspection never change RNG; lock changes
  follow the DISPLAYED playback position without leaking future state.

## 4. What the engine already offers (facts, 2026-12-10)

- Per-side AI RNG streams (`ai:<side>`) separate from the combat streams (`variance`, hit, crit, ties); views, forecasts
  and inspection draw nothing (tests: `tests/pve-variance.js`, `tests/combat-lab.js`).
- A read-only conditional forecast `battle.timeline(n)` (the lab's pinned turn strip, D-074) and legal decision requests
  with exact target vectors (`req.options`), which an AI and an intention display would both consume.
- The Combat Laboratory already separates engine time from displayed playback (`L.ins`, D-070), the pattern a displayed
  lock would follow.

## 5. Open questions for the dedicated design review

- Exact rules for Freeze, ties, forecast uncertainty, extra turns, reactions and dynamic gauge manipulation.
- When exactly a lock transfers; same-enemy repeat turns; extra actions; plans that become impossible.
- Planning over future affordability, cooldown recovery, status expiry and targets for complete turn plans.
- How personality and intelligence are parameterised (weights, search depth, deliberate imperfection) and tested
  (tactical scenario suites, fairness audits, no-cheat checks, performance on the phone).
- How intention categories map from authored abilities (data-driven, like the concise tooltips, D-071).
