// Validates the approved PvE identity assignments (content/pve/identity/) against their manifest, the current object
// inventory (content/inventory/inventory.csv) and the game's object registry (src/objects.js). Read-only; Node, no
// dependencies. It never changes or remaps anything: every difference is reported for owner review (spec v1.1 §2).
//   node tools/pve/validate-identity.js           human-readable report, exit 1 on any failure
//   node tools/pve/validate-identity.js --json    machine-readable report
// Library use (tests): require('./validate-identity').validate({ jsonText, inventoryText, objects, skipSha })
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const DIR = path.join(ROOT, 'content', 'pve', 'identity');

// RFC 4180 CSV (quoted fields, doubled quotes, commas/newlines inside quotes)
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.length > 1 || r[0] !== '');
  return body.map(r => Object.fromEntries(head.map((h, k) => [h, r[k] ?? ''])));
}
// FNV-1a 32-bit over Unicode code points (the handoff's "over characters"; identical to UTF-16 units for BMP text)
function fnv1a(s) { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
const projection = rows => rows.map(r => [r.id, r.name, r.category, r.group].join('\t')).sort().join('\n');
function loadObjects() {
  const ctx = { console: { log() {}, warn() {} }, Math, Date, JSON }; vm.createContext(ctx);
  const src = ['data.js', 'sprites.js', 'parts.js', 'objects.js', 'labels.js'].map(f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')).join('\n');
  vm.runInContext(src + ';globalThis.__o = OBJECTS;', ctx);
  return ctx.__o;
}

function validate(opts = {}) {
  const manifest = opts.manifest || JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  const jsonText = opts.jsonText != null ? opts.jsonText : fs.readFileSync(path.join(DIR, manifest.file), 'utf8');
  const inventoryText = opts.inventoryText != null ? opts.inventoryText : fs.readFileSync(path.join(ROOT, manifest.inventory.path), 'utf8');
  const objects = opts.objects || loadObjects();
  const checks = [], info = [];
  const check = (id, ok, msg, details) => checks.push({ id, ok: !!ok, msg, ...(details && details.length ? { details: details.slice(0, 20), count: details.length } : {}) });

  // 1. the file is the approved handoff, byte for byte
  const sha = crypto.createHash('sha256').update(Buffer.from(jsonText, 'utf8')).digest('hex');
  if (!opts.skipSha) check('sha256', sha === manifest.sha256, `file SHA-256 ${sha.slice(0, 12)}… = approved ${manifest.sha256.slice(0, 12)}…`);
  let J; try { J = JSON.parse(jsonText); } catch (e) { check('parse', false, 'JSON parses: ' + e.message); return { ok: false, checks, info }; }
  check('header', J.schema_version === manifest.schema_version && J.classification_revision === manifest.classification_revision && J.status === manifest.status && J.approved_date === manifest.approved_date,
    `schema ${J.schema_version}, revision ${J.classification_revision}, status ${J.status}, approved ${J.approved_date}`);

  // 2. taxonomy: exactly the approved 6 families / 34 groups, in order, unique lowercase ids
  const fams = Array.isArray(J.taxonomy) ? J.taxonomy : [];
  const famOf = new Map(), tdiff = [];
  for (const f of fams) for (const g of f.groups || []) { if (famOf.has(g.group_id)) tdiff.push('duplicate group ' + g.group_id); famOf.set(g.group_id, f.family_id); }
  const want = manifest.group_counts;
  const famIds = fams.map(f => f.family_id);
  if (JSON.stringify(famIds) !== JSON.stringify(Object.keys(want))) tdiff.push(`families ${famIds.join(',')} ≠ ${Object.keys(want).join(',')}`);
  for (const f of fams) { const g = (f.groups || []).map(x => x.group_id), w = Object.keys(want[f.family_id] || {}); if (JSON.stringify(g) !== JSON.stringify(w)) tdiff.push(`${f.family_id}: ${g.join(',')} ≠ ${w.join(',')}`); }
  for (const id of [...famIds, ...famOf.keys()]) if (!/^[a-z][a-z_]*$/.test(String(id))) tdiff.push('not a stable lowercase id: ' + id);
  check('taxonomy', tdiff.length === 0, `taxonomy: ${famIds.length} families, ${famOf.size} groups (approved 6 / 34)`, tdiff);

  // 3. assignments: shape, unique ids, membership
  const A = Array.isArray(J.assignments) ? J.assignments : [];
  const keyBad = A.filter(a => JSON.stringify(Object.keys(a)) !== JSON.stringify(manifest.assignment_keys)).map(a => a.object_id);
  check('keys', keyBad.length === 0, `every assignment has exactly ${manifest.assignment_keys.join(', ')}`, keyBad);
  const seen = new Map(), dup = [];
  for (const a of A) { if (seen.has(a.object_id)) dup.push(a.object_id); seen.set(a.object_id, a); }
  check('unique', dup.length === 0 && A.length === manifest.object_count, `${A.length} assignments, ${seen.size} unique object ids (approved ${manifest.object_count})`, dup);
  const memb = A.filter(a => famOf.get(a.primary_group_id) !== a.primary_family_id).map(a => `${a.object_id}: ${a.primary_family_id}/${a.primary_group_id}`);
  check('membership', memb.length === 0, 'every primary group belongs to its primary family', memb);

  // 4. distribution = spec §2 table
  const cnt = {}; for (const a of A) { const k = a.primary_family_id + '/' + a.primary_group_id; cnt[k] = (cnt[k] || 0) + 1; }
  const ddiff = []; for (const [f, gs] of Object.entries(want)) for (const [g, n] of Object.entries(gs)) if ((cnt[f + '/' + g] || 0) !== n) ddiff.push(`${f}/${g}: ${cnt[f + '/' + g] || 0} ≠ ${n}`);
  for (const k of Object.keys(cnt)) { const [f, g] = k.split('/'); if (!want[f] || want[f][g] == null) ddiff.push('unexpected ' + k); }
  const ftot = {}; for (const a of A) ftot[a.primary_family_id] = (ftot[a.primary_family_id] || 0) + 1;
  for (const [f, n] of Object.entries(manifest.family_totals)) if ((ftot[f] || 0) !== n) ddiff.push(`${f} total ${ftot[f] || 0} ≠ ${n}`);
  check('distribution', ddiff.length === 0, 'family and group counts equal the spec §2 table (34/34 groups populated)', ddiff);
  const chargedNames = A.filter(a => a.primary_group_id === 'charged').map(a => a.object_name.toLowerCase()).sort();
  const chargedWant = manifest.charged_members_spec_2.map(s => s.toLowerCase()).sort();
  check('charged', JSON.stringify(chargedNames) === JSON.stringify(chargedWant), `the ${chargedWant.length} owner-approved Charged members (spec §2)`);
  const spot = manifest.spot_checks_spec_2.filter(s => { const a = seen.get(s.object_id); return !a || a.primary_family_id !== s.family || a.primary_group_id !== s.group; }).map(s => s.object_id);
  check('spot', spot.length === 0, 'spec §2 spot checks (Wing → elemental/arcane, Cassette → mechanical/automatic, Cassette tape → electronics/intelligent)', spot);

  // 5. coverage against the CURRENT inventory: exact ids, exact names; differences are reported, never remapped
  const inv = parseCSV(inventoryText), invById = new Map(inv.map(r => [r.id, r]));
  const added = inv.filter(r => !seen.has(r.id)).map(r => r.id), removed = A.filter(a => !invById.has(a.object_id)).map(a => a.object_id);
  check('coverage', !added.length && !removed.length && invById.size === inv.length, `object ids = current inventory (${inv.length} rows): ${added.length} without assignment, ${removed.length} not in inventory`, [...added.map(x => '+' + x), ...removed.map(x => '-' + x)]);
  const renamed = A.filter(a => invById.has(a.object_id) && invById.get(a.object_id).name !== a.object_name).map(a => `${a.object_id}: "${a.object_name}" → "${invById.get(a.object_id).name}"`);
  check('names', renamed.length === 0, 'object_name equals the current inventory name for every id', renamed);
  const fnv = fnv1a(projection(inv));
  check('projection', fnv === manifest.inventory.projection_fnv1a_32, `inventory projection FNV-1a ${fnv} = approved ${manifest.inventory.projection_fnv1a_32} (id, name, hunting category, hunting group unchanged since approval)`);

  // 6. the game's object registry is the same canonical set
  const ids = Object.keys(objects), bad = ids.filter(k => objects[k].id !== k);
  const regAdded = ids.filter(k => !seen.has(k)), regMissing = A.filter(a => !objects[a.object_id]).map(a => a.object_id);
  const regNames = A.filter(a => objects[a.object_id] && objects[a.object_id].name !== a.object_name).map(a => a.object_id);
  check('registry', !bad.length && !regAdded.length && !regMissing.length && !regNames.length, `game registry OBJECTS (${ids.length}) = assignment ids and names`, [...bad, ...regAdded.map(x => '+' + x), ...regMissing.map(x => '-' + x), ...regNames.map(x => 'name ' + x)]);

  if (!opts.inventoryText) {
    try { const blob = require('child_process').execFileSync('git', ['hash-object', path.join(ROOT, manifest.inventory.path)], { encoding: 'utf8' }).trim();
      info.push(`inventory.csv blob ${blob.slice(0, 12)}… ${blob === manifest.inventory.blob_sha_at_approval ? '= the approved snapshot' : '≠ approved ' + manifest.inventory.blob_sha_at_approval.slice(0, 12) + '… (other columns changed; the projection check decides)'}`); } catch (e) {}
  }
  return { ok: checks.every(c => c.ok), checks, info, counts: { assignments: A.length, families: famIds.length, groups: famOf.size, inventory: inv.length, registry: ids.length } };
}
module.exports = { validate, parseCSV, fnv1a, projection };

if (require.main === module) {
  const r = validate();
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    for (const c of r.checks) { console.log((c.ok ? 'ok   ' : 'FAIL ') + c.msg); if (!c.ok && c.details) console.log('       ' + c.details.join('\n       ') + (c.count > c.details.length ? `\n       … ${c.count - c.details.length} more` : '')); }
    for (const i of r.info) console.log('info ' + i);
    console.log(r.ok ? '\nPvE identity assignments valid.' : '\nPvE identity validation FAILED — report the differences to the owner; never remap automatically.');
  }
  process.exit(r.ok ? 0 : 1);
}
