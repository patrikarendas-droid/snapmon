/* SnapMon PvE engine — Phase 4C family / group registry: METADATA, validation and descriptions (4C-A1, D-082).
   The 166 authored definitions of spec §6 (86 actives, 40 shared passives, 40 primary-only traits; six family packages
   and 34 group packages) with stable namespaced ids, verbatim authored text and P0 seeds, access, choice classes, the
   approved 4C changes (D-082 / D-083) and crosswalk planning data. Source of truth: content/pve/registry/registry-4c.json
   (generated copy for the WebView: src/pve/registry-data.js, tools/pve/build-registry.js).
   NOTHING here is executable: the battle engine only runs definitions from src/pve/actions.js / passives.js. A registry
   definition becomes playable only when 4C-B implements it with focused tests and sets `implemented: true`; until then
   descriptions say so explicitly. The validator separates SCHEMA validity from implementation coverage. */
(function (root, factory) {
  'use strict';
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.PVE = root.PVE || {}; root.PVE.registry = m; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SCHEMA = 'snapmon-pve-registry-1';
  const KINDS = ['active', 'passive', 'trait'];
  const ACCESS = { 'Main/Low': ['main', 'low'], 'Main/Med': ['main', 'med'], 'Main/High': ['main', 'high'], 'Bonus/Low': ['quick', 'bonus_low'] };
  const CHOICES = ['mode', 'status', 'resource', 'roles', 'effects'];
  const READINESS = ['R', 'E', 'N', 'U'];
  const PRIMITIVES = Array.from({ length: 15 }, (_, i) => 'B' + (i + 1));
  const BATCHES = { mechanical: '4C-B1', organic: '4C-B2', botanical: '4C-B3', artifact: '4C-B4', elemental: '4C-B5', electronics: '4C-B6' };
  const REFS = /^(R(1[0-4]|[1-9])|Q(1[0-6]|[1-9]))$/;
  const ID = /^[a-z]+\.[a-z]+\.(trait\.)?[a-z0-9]+(_[a-z0-9]+)*$/;
  // the numeric tokens of a seed fragment (same rule as the registry's `values`): multipliers incl. Built to Last's
  // ×200/(200+0.2D), Attack / Defense coefficients, percentages / percentage points, then any other number
  const TOKEN = /×\s?\d+(?:\.\d+)?(?:\/\(\d+(?:\.\d+)?\+\d+(?:\.\d+)?D\))?|[+−-]?\d+(?:\.\d+)?\s?(?:A|D)\b|[+−-]?\d+(?:\.\d+)?\s?(?:%|pp)|[+−-]?\d+(?:\.\d+)?/g;
  const tokens = segs => [].concat(...segs.map(s => s.match(TOKEN) || []));
  const slugOf = name => name.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

  /**
   * validate(reg, { taxonomy? }) → { errors: [string], counts } — SCHEMA validation only (shape, ids, counts, taxonomy,
   * access, choice classes, approved-change references, seed tokens). Implementation coverage is separate (coverage()).
   * taxonomy: [{ family_id, family_name, groups: [{ group_id, group_name }] }] — supplied by the build tool / tests (the engine
   * never reads the approved identity data; post-capture boundary D-026).
   */
  function validate(reg, opts) {
    const errors = [], err = m => errors.push(m);
    if (!reg || reg.schema !== SCHEMA) err(`schema must be ${SCHEMA}`);
    const defs = (reg && reg.definitions) || [];
    const ids = new Set();
    for (const d of defs) {
      const at = d.id || '(no id)';
      if (!ID.test(d.id || '')) err(`${at}: id must match <family>.<family|group>.[trait.]<slug>`);
      if (ids.has(d.id)) err(`${at}: duplicate id`); ids.add(d.id);
      if (!KINDS.includes(d.kind)) err(`${at}: kind must be ${KINDS.join(' | ')}`);
      const [f, pkg, third] = String(d.id).split('.');
      if (d.family !== f) err(`${at}: family ${d.family} ≠ id prefix ${f}`);
      if ((d.group || 'family') !== pkg) err(`${at}: group ${d.group} ≠ id package ${pkg}`);
      if ((d.kind === 'trait') !== (third === 'trait')) err(`${at}: only primary-only traits carry ".trait."`);
      const slug = String(d.id).split('.').pop();
      if (slug !== slugOf(d.name || '')) err(`${at}: slug ≠ slug of the name "${d.name}"`);
      if (d.scope !== (d.kind === 'trait' ? 'primary' : 'shared')) err(`${at}: scope must be ${d.kind === 'trait' ? 'primary' : 'shared'}`);
      if (typeof d.text !== 'string' || d.text.length < 10) err(`${at}: authored text missing`);
      if (!Array.isArray(d.seed) || !d.seed.length || d.seed.some(s => typeof s !== 'string' || !s)) err(`${at}: P0 seed fragment(s) missing`);
      if (d.kind === 'active') {
        const a = d.access || {}, want = ACCESS[a.label];
        if (!want || a.slot !== want[0] || a.cost !== want[1]) err(`${at}: access must be one of ${Object.keys(ACCESS).join(', ')} with its slot / cost`);
        if (!['starter', 'advanced'].includes(d.tier)) err(`${at}: tier must be starter | advanced`);
        if (!Array.isArray(d.choice) || d.choice.some(c => !CHOICES.includes(c))) err(`${at}: choice must list ${CHOICES.join(' / ')}`);
      } else if (d.access || d.tier || d.choice) err(`${at}: only actives carry access / tier / choice`);
      if (d.weakness && !(d.kind === 'trait' && d.group == null)) err(`${at}: a thematic weakness belongs to the family trait`);
      if (!Array.isArray(d.approved) || d.approved.some(x => !REFS.test(x.ref) || typeof x.change !== 'string' || !x.change)) err(`${at}: approved changes must cite R1…R14 / Q1…Q16 with text`);
      const want = tokens(d.seed.concat(d.weakness ? d.weakness.seed : []));
      if (JSON.stringify(want) !== JSON.stringify(d.values)) err(`${at}: values must list every numeric seed token in order (${JSON.stringify(want)})`);
      const cw = d.crosswalk || {};
      if (typeof cw.target !== 'string' || typeof cw.operations !== 'string' || !Array.isArray(cw.primitives) || cw.primitives.some(p => !PRIMITIVES.includes(p))) err(`${at}: crosswalk target / operations / primitives (B1…B15)`);
      if (!READINESS.includes(d.readiness)) err(`${at}: readiness must be ${READINESS.join(' / ')}`);
      if (d.batch !== BATCHES[d.family]) err(`${at}: batch must be ${BATCHES[d.family]}`);
      if (typeof d.implemented !== 'boolean') err(`${at}: implemented must be true / false`);
    }
    // package shape: family = 3 actives (2 starter + 1 advanced) + 1 passive + 1 trait; group = 2 actives (starter + advanced) + 1 + 1
    const pk = new Map(); for (const d of defs) { const k = d.family + '.' + (d.group || 'family'); if (!pk.has(k)) pk.set(k, []); pk.get(k).push(d); }
    for (const [k, list] of pk) {
      const n = kind => list.filter(d => d.kind === kind).length, st = list.filter(d => d.tier === 'starter').length, adv = list.filter(d => d.tier === 'advanced').length;
      const fam = k.endsWith('.family');
      if (n('active') !== (fam ? 3 : 2) || n('passive') !== 1 || n('trait') !== 1 || st !== (fam ? 2 : 1) || adv !== 1) err(`${k}: package shape (${fam ? '2 starter + 1 advanced' : '1 starter + 1 advanced'} actives, 1 passive, 1 trait)`);
    }
    if (opts && opts.taxonomy) {
      const want = new Set(); for (const f of opts.taxonomy) { want.add(f.family_id + '.family'); for (const g of f.groups) want.add(f.family_id + '.' + g.group_id); }
      for (const k of pk.keys()) if (!want.has(k)) err(`${k}: not a taxonomy package`);
      for (const k of want) if (!pk.has(k)) err(`${k}: taxonomy package without definitions`);
    }
    const counts = { definitions: defs.length, actives: defs.filter(d => d.kind === 'active').length, passives: defs.filter(d => d.kind === 'passive').length,
      traits: defs.filter(d => d.kind === 'trait').length, packages: pk.size, families: [...pk.keys()].filter(k => k.endsWith('.family')).length, groups: [...pk.keys()].filter(k => !k.endsWith('.family')).length };
    if (counts.definitions !== 166 || counts.actives !== 86 || counts.passives !== 40 || counts.traits !== 40 || counts.families !== 6 || counts.groups !== 34) err(`counts ${JSON.stringify(counts)} ≠ 166 / 86 / 40 / 40, 6 families, 34 groups`);
    return { errors, counts };
  }

  // implementation coverage — separate from schema validity: how many definitions are executable (4C-B) vs metadata only
  function coverage(reg) {
    const defs = reg.definitions, by = (k, f) => defs.reduce((o, d) => (o[d[k]] = (o[d[k]] || 0) + (f ? f(d) : 1), o), {});
    return { definitions: defs.length, implemented: defs.filter(d => d.implemented).length, metadataOnly: defs.filter(d => !d.implemented).length,
      readiness: by('readiness'), byBatch: by('batch'), openQuestions: defs.filter(d => d.readiness === 'U').map(d => d.id) };
  }

  const KIND_NAME = { active: 'Active', passive: 'Shared passive', trait: 'Primary-only trait' };
  const SLOT_NAME = { main: 'Main Action', quick: 'Quick Action' };
  const CHOICE_NAME = { mode: 'choose a variant', status: 'choose an effect', resource: 'choose a resource', roles: 'several target roles', effects: 'choose effects' };
  /**
   * describe(def, profile?) → { short, full: [lines] } — concise and full description metadata generated from the
   * registry entry only (verbatim text and seed, access with Energy / cooldown from the profile, approved changes,
   * status). It never invents behaviour; an unimplemented definition says so.
   */
  function describe(d, profile) {
    const acc = d.access ? (() => {
      const energy = profile ? profile.costs[d.access.cost] : null, cd = profile ? profile.cooldowns[d.access.cost] : null;
      return SLOT_NAME[d.access.slot] + (energy != null ? ` · ${energy} Energy` : '') + (cd ? ` · cooldown ${cd}` : '');
    })() : KIND_NAME[d.kind];
    const short = `${d.name} — ${acc}: ${d.text.replace(/\.$/, '')}.`;
    const full = [`${d.name} (${KIND_NAME[d.kind]}${d.kind === 'active' ? ', ' + d.tier : ''}; ${d.group ? 'group' : 'family'} package ${d.family}${d.group ? ' / ' + d.group : ''}; ${d.scope === 'primary' ? 'primary identity only, never inherited' : 'shared: same strength in either acquired branch'})`];
    if (d.access) full.push(`Access: ${acc} (spec: ${d.access.label})${d.choice.length ? ' · ' + d.choice.map(c => CHOICE_NAME[c]).join(', ') : ''}`);
    full.push(`Effect (spec ${d.section}): ${d.text}`);
    full.push(`P0 seed: ${d.seed.join('; ')}`);
    if (d.weakness) full.push(`Thematic weakness: ${d.weakness.text} (seed: ${d.weakness.seed.join('; ')})`);
    for (const a of d.amendments || []) full.push('Amendment: ' + a.replace(/\*\*/g, ''));
    for (const a of d.approved) full.push(`Approved 4C change (${a.ref}): ${a.change}`);
    full.push(d.implemented ? 'Status: implemented and tested.' : `Status: registry metadata only — not playable until ${d.batch} implements and tests it.`);
    return { short, full };
  }

  /* primaryModifiers(profile): the R12 provisional primary-identity values (D-082) as engine modifiers (hooks in
     src/pve/ops.js), numbers from the profile section `traits` (p0@0.5.0). Identity data lives here, never in engine
     code. Used by tests now; attached by primary identity in 4C-B / 4D (registry definitions stay implemented: false). */
  function primaryModifiers(profile) {
    const P = profile;
    const T = P.traits;
    return {
      'organic.family.weakness': [{ id: 'organic.family.weakness', hook: 'status_potency_in', kinds: ['bleed'], bp: T.organic_bleed_application_bp }],
      'botanical.family.weakness': [{ id: 'botanical.family.weakness', hook: 'type_taken', type: 'fire', bp: T.botanical_fire_taken_bp }],
      'elemental.hot.weakness': [{ id: 'elemental.hot.weakness', hook: 'type_taken', type: 'frost', bp: T.hot_frost_taken_bp }],
      'elemental.cold.weakness': [{ id: 'elemental.cold.weakness', hook: 'type_taken', type: 'fire', bp: T.cold_fire_taken_bp }],
      'mechanical.family.weakness': [{ id: 'mechanical.family.weakness', hook: 'out_mult', bp: T.mechanical_corroded_unshielded_out_bp, when: { self_corroded: true, self_unshielded: true } }],
      'electronics.family.weakness': [{ id: 'electronics.family.weakness', hook: 'status_potency_in', kinds: ['shock'], bp: T.electronics_shock_application_bp }],
      'artifact.family.weakness': [{ id: 'artifact.family.weakness', hook: 'corrosion_consumption', bp: T.artifact_corrosion_consumption_bp }],
      'mechanical.fast.trait.acceleration': [{ id: 'mechanical.fast.trait.acceleration', hook: 'gauge_rate', bp: T.acceleration_rate_bp, when: { resource_gt: { momentum: 0 } } }],
      'mechanical.precise.trait.perfect_alignment': [{ id: 'mechanical.precise.trait.perfect_alignment', hook: 'crit_chance', bp: T.perfect_alignment_crit_bp, when: { target_marked: true } }],
      'artifact.family.trait.made_for_a_purpose': [{ id: 'artifact.family.trait.made_for_a_purpose', hook: 'shield_absorption_given', bp: T.made_for_a_purpose_absorption_bp, when: { to_others: true } }],
      'artifact.reinforced.trait.structural_integrity': [{ id: 'artifact.reinforced.trait.structural_integrity', hook: 'shield_consumption', bp: T.structural_integrity_consumption_bp }],
    };
  }
  function index(reg) { const m = Object.create(null); for (const d of reg.definitions) m[d.id] = d; return m; }
  return { SCHEMA, ACCESS, CHOICES, READINESS, BATCHES, TOKEN, tokens, slugOf, validate, coverage, describe, index, primaryModifiers };
});
