// Phase 4C registry, 4C-A1 (D-082): content/pve/registry/registry-4c.json = METADATA of the 166 authored definitions.
//   schema: exact counts 166 = 86 actives + 40 shared passives + 40 primary traits; 6 family + 34 group packages with the
//           spec shape; unique stable namespaced ids (slug = name); taxonomy = the approved identity JSON; access labels;
//           choice classes; approved-change references; every numeric seed token recorded
//   verbatim: every authored text, P0 seed fragment, thematic weakness and attached amendment occurs in its own family
//           section of docs/pve/SPEC.md §6 (no paraphrase); all 166 effect lines of §6 are covered exactly once
//   validator: mutation tests (each rule rejects a broken copy)
//   separation: schema validity ≠ implementation coverage — nothing is implemented or executable in A1; no registry id
//           in the battle registries; the synthetic lab fixtures are untouched
//   generated files: src/pve/registry-data.js (WebView copy) and docs/pve/4C_CROSSWALK.md are in sync
//   descriptions: generated from the entry (name, access with profile Energy / cooldown, verbatim text and seed,
//           approved changes, explicit "not playable" status); never a placeholder
//   explicit coefficients: resolve() accepts an authored coef_pm (and rejects ambiguous / invalid ones); damage equals the
//           independently computed packet; the damage-first AI scores explicit coefficients like magnitudes
// Usage: node tests/pve-registry.js
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const E = require('../src/pve/index.js'), R = require('../src/pve/registry.js');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const REG = JSON.parse(read('content/pve/registry/registry-4c.json'));
const TAX = JSON.parse(read('content/pve/identity/SnapMon_PvE_Identity_Assignments_v1.0.json')).taxonomy;
const P0 = JSON.parse(read('content/pve/profiles/p0.json'));
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + (JSON.stringify(a) === JSON.stringify(b) ? '' : ` — got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`));
const clone = x => JSON.parse(JSON.stringify(x));
const D = REG.definitions, byId = R.index(REG);

/* ---------- schema ---------- */
const v = R.validate(REG, { taxonomy: TAX });
eq(v.errors, [], 'the registry passes the schema validator (with the approved identity taxonomy)');
eq(v.counts, { definitions: 166, actives: 86, passives: 40, traits: 40, packages: 40, families: 6, groups: 34 }, 'exact counts: 166 = 86 actives + 40 shared passives + 40 primary traits; 6 family + 34 group packages');
eq(D.filter(d => d.kind === 'active' && d.group == null).length + '/' + D.filter(d => d.kind === 'active' && d.group != null).length, '18/68', 'actives: 18 family (6 × 3) + 68 group (34 × 2)');
eq(new Set(D.map(d => d.id)).size, 166, 'all 166 ids are unique');
ok(D.every(d => d.kind === 'trait' ? d.scope === 'primary' && d.id.split('.')[2] === 'trait' : d.scope === 'shared'), 'traits are primary-only (".trait." ids); actives and passives are shared');
eq(D.filter(d => d.access && d.access.slot === 'quick').map(d => d.id), ['organic.drink.power_sip', 'electronics.intelligent.predictive_routing', 'artifact.resourceful.repurpose'], 'the three Bonus/Low actives are Quick Actions (D-046)');
eq(REG.specializations.length, 30, '30 specializations are listed as deferred references only (4D), not definitions');
ok(!D.some(d => REG.specializations.includes(d.name)), 'no specialization appears among the 166 definitions');

/* ---------- verbatim against SPEC §6 ---------- */
const spec = read('docs/pve/SPEC.md'), s6 = spec.slice(spec.indexOf('## 6. Complete'), spec.indexOf('## 7. Synergy'));
const famBlock = f => { const name = TAX.find(t => t.family_id === f).family_name; const i = s6.search(new RegExp('^## 6\\.\\d ' + name + '$', 'm')); const j = s6.slice(i + 5).search(/^## 6\.\d /m); return j < 0 ? s6.slice(i) : s6.slice(i, i + 5 + j); };
const bad = [];
for (const d of D) {
  const b = famBlock(d.family), lines = b.split('\n');
  const own = d.kind === 'trait' && d.group == null ? lines.filter(l => l === `- **Primary-only family trait:** ${d.name} — ${d.text}`)
    : d.group == null ? lines.filter(l => l === `| ${d.name} · ${d.access ? d.access.label : 'shared passive'} | ${d.text} |`)
    : lines.filter(l => l === `- **${{ active: d.tier === 'starter' ? 'Starter' : 'Advanced', passive: 'Shared passive', trait: 'Primary only' }[d.kind]}:** ${d.name}${d.access ? ' · ' + d.access.label : ''}: ${d.text}`);
  if (own.length !== 1) bad.push(d.id + ' text');
  const p0 = b.slice(b.indexOf('### P0 coefficients'), b.indexOf('#### Specialization coefficients'));
  const row = p0.split('\n').find(l => l.startsWith(`| ${d.group ? TAX.find(t => t.family_id === d.family).groups.find(g => g.group_id === d.group).group_name : 'Family'} |`)) || '';
  for (const s of d.seed.concat(d.weakness ? d.weakness.seed : [])) if (!row.includes(s)) bad.push(d.id + ' seed ' + s);
  if (d.weakness && !lines.includes('- **Thematic weakness:** ' + d.weakness.text)) bad.push(d.id + ' weakness');
  for (const a of d.amendments || []) if (!lines.includes('> ' + a)) bad.push(d.id + ' amendment');
}
eq(bad, [], 'every authored text, seed fragment, thematic weakness and attached amendment is verbatim in its own SPEC §6 family section');
{ // completeness the other way round: every effect line of §6 is one registry definition
  const effectLines = s6.split('\n').filter(l => /^- \*\*(Starter|Advanced|Shared passive|Primary only|Primary-only family trait):\*\* /.test(l) || /^\| [^|]+ · (Main\/(Low|Med|High)|Bonus\/Low|shared passive) \| /.test(l));
  eq(effectLines.length, 166, 'SPEC §6 has exactly 166 effect lines (6 × 5 family + 34 × 4 group)');
  const all = D.map(d => d.text); ok(effectLines.every(l => all.filter(t => l.endsWith(t) || l.endsWith(t + ' |')).length >= 1), 'every SPEC §6 effect line is carried by a registry definition');
}
{ // P0 rows fully consumed: each package row = its definitions' seed fragments in order, joined by "; " (sentence breaks kept)
  let rows = 0, okRows = 0;
  for (const t of TAX) for (const pkg of [null, ...t.groups.map(g => g.group_id)]) {
    rows++;
    const b = famBlock(t.family_id), p0 = b.slice(b.indexOf('### P0 coefficients'), b.indexOf('#### Specialization coefficients'));
    const label = pkg ? t.groups.find(g => g.group_id === pkg).group_name : 'Family', row = p0.split('\n').find(l => l.startsWith(`| ${label} |`));
    const cell = row.split('|')[2].trim(), parts = D.filter(d => d.family === t.family_id && d.group === pkg);
    const frags = []; // order of appearance in the row
    for (const d of parts) for (const s of d.seed.concat(d.weakness ? d.weakness.seed : [])) frags.push([cell.indexOf(s), s]);
    frags.sort((x, y) => x[0] - y[0]);
    let rebuilt = ''; for (const [, s] of frags) { if (rebuilt) rebuilt += cell.startsWith(rebuilt + '; ', 0) ? '; ' : ' '; rebuilt += s; }
    if (rebuilt === cell) okRows++; else console.log('     row', t.family_id, pkg, '\n       cell   ', cell, '\n       rebuilt', rebuilt);
  }
  eq(`${okRows}/${rows}`, '40/40', 'each of the 40 P0 seed rows is exactly the concatenation of its definitions\' seed fragments (nothing dropped)');
}
ok(D.every(d => JSON.stringify(d.values) === JSON.stringify(R.tokens(d.seed.concat(d.weakness ? d.weakness.seed : [])))), 'every numeric seed token is recorded in values, in order');
eq(byId['electronics.family.discharge'].values, ['1.5A', '+0.4A', '3', '12'], 'Discharge keeps its verbatim seed (… max 12); the Q8 change is recorded separately');

/* ---------- approved 4C changes (D-082 / D-083) ---------- */
const refs = id => byId[id].approved.map(a => a.ref);
const R12 = ['organic.family.trait.living_response', 'botanical.family.trait.deep_roots_of_life', 'elemental.family.trait.force_of_nature', 'mechanical.family.trait.built_to_last', 'mechanical.fast.trait.acceleration',
  'mechanical.precise.trait.perfect_alignment', 'electronics.family.trait.circuit_integrity', 'artifact.family.trait.made_for_a_purpose', 'artifact.reinforced.trait.structural_integrity'];
ok(R12.every(id => refs(id).includes('R12')), 'all R12 provisional seed changes are recorded on their nine traits (seven weaknesses + four positive traits)');
eq(D.filter(d => d.approved.some(a => a.ref === 'R12')).map(d => d.id).sort(), R12.slice().sort(), 'no other definition carries an R12 change (no stealth balance edits)');
ok(refs('electronics.family.discharge').includes('Q8') && refs('electronics.charged.power_dump').includes('Q8'), 'Q8 (3 + gross Charge pulses) recorded on Discharge and Power Dump');
ok(byId['artifact.family.trait.made_for_a_purpose'].approved.some(a => a.ref === 'Q9' && /÷ 1\.30/.test(a.change)), 'Q9: Made for a Purpose = absorption (consumption ÷ 1.30)');
ok(byId['electronics.conductive.relay'].approved.some(a => a.ref === 'R8' && /BROADENED/.test(a.change)) && byId['electronics.conductive.relay'].approved.some(a => a.ref === 'Q1' && /delta/.test(a.change)), 'Relay: broadened trigger (R8) and delta-only copies (Q1) recorded');
eq(D.filter(d => d.readiness === 'U').map(d => d.id), ['elemental.volatile.detonation', 'electronics.conductive.chain_signal'], 'only the D-083 checkpoint items stay open (U): Detonation sequencing (Q13), Chain Signal packet (Q2)');

/* ---------- validator mutation tests ---------- */
const mut = (msg, f, pattern) => { const r = clone(REG); f(r); const e = R.validate(r, { taxonomy: TAX }).errors; ok(e.length > 0 && (!pattern || e.some(x => pattern.test(x))), 'validator rejects ' + msg); };
mut('a duplicate id', r => { r.definitions[1].id = r.definitions[2].id; }, /duplicate|slug/);
mut('a missing definition (counts)', r => { r.definitions.pop(); }, /counts|package shape/);
mut('a wrong access label', r => { r.definitions.find(d => d.kind === 'active').access.label = 'Main/Huge'; }, /access/);
mut('a Quick Action with a Main slot', r => { r.definitions.find(d => d.id === 'organic.drink.power_sip').access.slot = 'main'; }, /access/);
mut('a trait marked shared', r => { r.definitions.find(d => d.kind === 'trait').scope = 'shared'; }, /scope/);
mut('a passive id with ".trait."', r => { const d = r.definitions.find(x => x.kind === 'passive'); d.id = d.family + '.' + (d.group || 'family') + '.trait.' + d.id.split('.').pop(); }, /trait/);
mut('an altered seed value', r => { r.definitions[5].values[0] = '9.9A'; }, /values/);
mut('a seed fragment dropped from values', r => { r.definitions.find(d => d.values.length > 1).values.pop(); }, /values/);
mut('an unknown approved reference', r => { r.definitions[0].approved.push({ ref: 'R99', change: 'x' }); }, /approved/);
mut('an unknown choice class', r => { r.definitions.find(d => d.kind === 'active').choice = ['telepathy']; }, /choice/);
mut('a group package outside the taxonomy', r => { const d = r.definitions.find(x => x.group === 'animal'); d.group = 'robot'; d.id = d.id.replace('.animal.', '.robot.'); }, /taxonomy|package|group/);
mut('a missing implemented flag', r => { delete r.definitions[3].implemented; }, /implemented/);
mut('a wrong batch', r => { r.definitions.find(d => d.family === 'mechanical').batch = '4C-B6'; }, /batch/);

/* ---------- separation: metadata only, nothing executable ---------- */
const cov = R.coverage(REG);
eq([cov.implemented, cov.metadataOnly], [0, 166], 'coverage is separate from schema validity: 0 of 166 implemented in 4C-A1 (metadata only)');
ok(D.every(d => !E.actions.REGISTRY[d.id] && !E.passives.LAB[d.id]), 'no registry id is a battle action or passive (no placeholder playable abilities)');
ok(Object.keys(E.actions.REGISTRY).every(id => id === 'basic' || id.startsWith('lab.')) && Object.keys(E.passives.LAB).every(id => id.startsWith('lab.p.')), 'the battle registries still hold only the basic attack and the synthetic lab.* fixtures');
eq(Object.keys(E.actions.REGISTRY).length + '/' + Object.keys(E.passives.LAB).length, '41/16', 'lab fixture counts unchanged since ff71a25 (40 lab actions + basic; 16 lab passives)');

/* ---------- generated files ---------- */
ok(JSON.stringify(require('../src/pve/registry-data.js')) === JSON.stringify(REG), 'src/pve/registry-data.js carries exactly content/pve/registry/registry-4c.json');
{ let out = ''; try { out = cp.execFileSync(process.execPath, [path.join(ROOT, 'tools/pve/build-registry.js'), '--check'], { encoding: 'utf8' }); } catch (e) { out = 'FAILED ' + (e.stderr || e.message); }
  ok(/match the registry \(166 definitions, 0 implemented\)/.test(out), 'tools/pve/build-registry.js --check: generated WebView copy and docs/pve/4C_CROSSWALK.md are up to date'); }
{ const md = read('docs/pve/4C_CROSSWALK.md'); ok(D.every(d => md.includes('`' + d.id + '`')) && /planning coverage, not a completion claim/.test(md), 'the crosswalk lists all 166 ids and says it is planning coverage, not completion'); }

/* ---------- descriptions ---------- */
{ const all = D.map(d => [d, R.describe(d, P0)]);
  ok(all.every(([d, x]) => x.short.startsWith(d.name + ' — ') && x.short.length > d.name.length + 15 && !/\b(TODO|TBD|placeholder|unknown|undefined|null|NaN)\b/.test(x.short + x.full.join('\n'))), 'every definition has a generated short description (name, access, authored text) — no placeholder text');
  ok(all.every(([d, x]) => x.full.some(l => l === 'P0 seed: ' + d.seed.join('; ')) && x.full.some(l => l.startsWith('Effect (spec ') && l.endsWith(d.text)) && x.full[x.full.length - 1] === `Status: registry metadata only — not playable until ${d.batch} implements and tests it.`), 'every full description carries the verbatim text and seed and states that it is not playable yet');
  eq(R.describe(byId['organic.family.pounce'], P0).short, 'Pounce — Main Action · 2 Energy: Deal Physical damage to one enemy; stronger if it is marked.', 'Pounce: Main · Low = 2 Energy, no cooldown (profile)');
  ok(R.describe(byId['organic.drink.power_sip'], P0).short.startsWith('Power Sip — Quick Action · 1 Energy · cooldown 100: '), 'Power Sip: Quick Action · 1 Energy · cooldown 100 (profile bonus_low tier)');
  ok(R.describe(byId['organic.animal.pack_tactics'], P0).short.startsWith('Pack Tactics — Main Action · 5 Energy · cooldown 200: '), 'Pack Tactics: Main · High = 5 Energy, cooldown 200');
  ok(R.describe(byId['artifact.family.trait.made_for_a_purpose'], P0).full.some(l => /^Approved 4C change \(Q9\): absorption = consumption ÷ 1\.30/.test(l)) && R.describe(byId['artifact.family.trait.made_for_a_purpose'], P0).full.some(l => l.startsWith('Thematic weakness: ')), 'a trait description shows its weakness and the approved changes'); }

/* ---------- explicit authored coefficients (resolve, damage, AI) ---------- */
{ const P = E.profile.resolve(P0).profile;
  const def = c => ({ id: 'x.t', name: 'x', slot: 'main', cost: 'low', cooldown: 'low', target: 'enemy', ops: [{ op: 'attack', hits: [Object.assign({ type: 'physical' }, c)] }] });
  ok(!!E.actions.resolve(def({ coef_pm: 1400 }), P), 'resolve accepts an explicit authored coef_pm (1.4A = 1400)');
  for (const [c, msg] of [[{ coef_pm: 1400, magnitude: 'base_attack' }, 'both coef_pm and magnitude'], [{ coef_pm: -1 }, 'a negative coef_pm'], [{ coef_pm: 1.5 }, 'a fractional coef_pm'], [{ magnitude: 'huge' }, 'an unknown magnitude']]) {
    let threw = false; try { E.actions.resolve(def(c), P); } catch (e) { threw = true; } ok(threw, 'resolve rejects ' + msg);
  }
  eq(E.actions.hitCoefPm({ coef_pm: 1900 }, P) + '/' + E.actions.hitCoefPm({ magnitude: 'heavy' }, P) + '/' + E.actions.hitCoefPm({ basic: true }, P), '1900/2000/800', 'hitCoefPm: explicit, magnitude and basic coefficients');
  // damage: A 100, D 100, K 200, 1.4A → 140 × 200 / 300 = 93.33… → 93 (round half up), no crit, no variance, certain hit
  const prof = E.profile.resolve(P0, { variance: { damage_bp: 0, heal_bp: 0 }, hit: { crit_chance_bp: 0 } });
  const reg = Object.assign({}, E.actions.REGISTRY, { 'x.explicit': Object.assign(def({ coef_pm: 1400 }), { id: 'x.explicit' }) });
  const b = E.battle.createBattle({ scenario: { id: 'x', teams: { A: [{ actions: ['x.explicit'] }], B: [{}] } }, profile: prof, seed: 1, registry: reg });
  let st = b.advance(); while (st.status === 'decision' && st.request.actor !== 'A1') { b.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: ['A1'] }); st = b.advance(); }
  ok(b.decide({ action: 'x.explicit', targets: ['B1'] }).ok, 'an action with an explicit coef_pm can be chosen');
  eq(b.events().filter(e => e.type === 'damage' && e.actor === 'A1').map(e => e.amount), [93], 'explicit 1.4A deals the hand-computed 93 (= 1.4 × 100 × 200 / 300, half up)');
  const strike = E.battle.createBattle({ scenario: { id: 'x', teams: { A: [{ actions: ['lab.strike'] }], B: [{}] } }, profile: prof, seed: 1 });
  st = strike.advance(); while (st.status === 'decision' && st.request.actor !== 'A1') { strike.decide(st.request.used && st.request.used.main ? { end: true } : { action: 'basic', targets: ['A1'] }); st = strike.advance(); }
  strike.decide({ action: 'lab.strike', targets: ['B1'] });
  eq(strike.events().filter(e => e.type === 'damage' && e.actor === 'A1').map(e => e.amount), [93], 'the same coefficient through a profile magnitude (lab.strike, base_attack 1400) deals the same 93');
  // AI: damage-first scores an explicit coefficient like a magnitude (before 4C-A1 it scored 0 and was never chosen)
  const reg2 = Object.assign({}, E.actions.REGISTRY, { 'x.big': Object.assign(def({ coef_pm: 2000 }), { id: 'x.big' }) });
  const r = E.sim.run({ scenario: { id: 'ai', teams: { A: [{ actions: ['x.big'] }], B: [{ preset: undefined }] } }, profile: prof, seed: 3, log: 'full', registry: reg2, policies: { A: 'damage-first', B: 'basic' } });
  const firstA = r.record.decisions.find(d => d.actor === 'A1' && d.action);
  eq(firstA && firstA.action, 'x.big', 'damage-first picks the explicit 2.0A action over the 0.8A basic attack (score 2000 > 800)'); }

console.log(errors.length ? `\n${errors.length} registry check(s) FAILED` : '\nall registry checks passed');
process.exit(errors.length ? 1 : 0);
