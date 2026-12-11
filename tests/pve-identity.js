// PvE identity data (Phase 4.0b): the approved assignments validate against the manifest, the current inventory and
// the game's object registry, and the validator really catches every kind of error (mutation tests). Also isolation:
// the identity data is reference data only — no shipped game file reads it and the APK packaging does not copy it.
// Usage: node tests/pve-identity.js
'use strict';
const fs = require('fs'), path = require('path');
const V = require('../tools/pve/validate-identity.js');
const ROOT = path.join(__dirname, '..');
const R = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };

const manifest = JSON.parse(R('content/pve/identity/manifest.json'));
const jsonText = R('content/pve/identity/' + manifest.file);
const inventoryText = R('content/inventory/inventory.csv');
const real = V.validate();
ok(real.ok, 'approved assignments pass every check: ' + real.checks.filter(c => !c.ok).map(c => c.id).join(','));
ok(real.counts.assignments === 2308 && real.counts.families === 6 && real.counts.groups === 34 && real.counts.inventory === 2308 && real.counts.registry === 2308, '2,308 assignments = 2,308 inventory rows = 2,308 registry objects; 6 families, 34 groups');
ok(V.fnv1a('') === 0x811c9dc5 && V.fnv1a('a') === 0xe40c292c, 'FNV-1a 32 reference values');
ok(V.parseCSV('id,name\n"a,b","say ""hi"""\r\nc,d\n').map(r => r.id + '|' + r.name).join(';') === 'a,b|say "hi";c|d', 'CSV parser: quoted commas, doubled quotes, CRLF');

// mutation tests: each must fail exactly the intended check(s)
const J = () => JSON.parse(jsonText);
const objects = (() => { const o = {}; for (const a of J().assignments) o[a.object_id] = { id: a.object_id, name: a.object_name }; return o; })();
const run = (j, extra = {}) => V.validate({ jsonText: typeof j === 'string' ? j : JSON.stringify(j), inventoryText, objects, skipSha: typeof j !== 'string', ...extra });
const failed = r => r.checks.filter(c => !c.ok).map(c => c.id).sort().join(',');
ok(run(J()).ok, 'control: re-serialized approved data passes the semantic checks (SHA skipped)');
ok(failed(V.validate({ jsonText: jsonText.replace('"Battery"', '"Battery "'), inventoryText, objects })).includes('sha256'), 'one changed byte → SHA-256 check fails');
{ const j = J(); j.assignments[1] = { ...j.assignments[0] }; ok(/unique/.test(failed(run(j))), 'duplicate object id → "unique" fails'); }
{ const j = J(); const a = j.assignments.find(x => x.primary_family_id === 'organic'); a.primary_group_id = 'hot'; ok(/membership/.test(failed(run(j))), 'group from another family → "membership" fails'); }
{ const j = J(); j.assignments.find(x => x.primary_group_id === 'animal').primary_group_id = 'food'; ok(failed(run(j)) === 'distribution', 'a reassignment inside a family → only "distribution" fails'); }
{ const j = J(); j.assignments.pop(); ok(/coverage/.test(failed(run(j))) && /unique/.test(failed(run(j))), 'missing object → "coverage" (and count) fails'); }
{ const j = J(); j.assignments[0].object_name += 'x'; ok(/names/.test(failed(run(j))), 'renamed object_name → "names" fails'); }
{ const j = J(); j.assignments[0].note = 'x'; ok(/keys/.test(failed(run(j))), 'extra field in an assignment → "keys" fails'); }
{ const j = J(); j.taxonomy[0].groups.push({ group_id: 'extra', group_name: 'Extra' }); ok(/taxonomy/.test(failed(run(j))), 'extra group → "taxonomy" fails'); }
{ const j = J(); j.status = 'draft'; ok(/header/.test(failed(run(j))), 'changed status → "header" fails'); }
{ const j = J(); j.assignments.find(x => x.object_id === 'i_wing').primary_group_id = 'radiant'; ok(/spot/.test(failed(run(j))), 'Wing moved → spec spot check fails'); }
{ const inv = inventoryText.replace(/\n$/, '') + '\nzz_new_object,New object,tool,,mechanical,tool,composed,draft,,,,,,,,,,,\n';
  const f = failed(V.validate({ jsonText, inventoryText: inv, objects })); ok(/coverage/.test(f) && /projection/.test(f), 'an object added to the inventory → "coverage" and "projection" fail (reported, never remapped)'); }
{ const o = { ...objects }; delete o.i_wing; ok(/registry/.test(failed(V.validate({ jsonText, inventoryText, objects: o }))), 'object missing from the game registry → "registry" fails'); }

// isolation: reference data only
const shipped = [];
const walk = d => { for (const f of fs.readdirSync(path.join(ROOT, d))) { const p = d + '/' + f; fs.statSync(path.join(ROOT, p)).isDirectory() ? walk(p) : /\.(js|html)$/.test(f) && shipped.push(p); } };
walk('src'); shipped.push('index.html');
const refs = shipped.filter(p => /content\/pve\/identity|PvE_Identity|pve-identity|validate-identity/.test(R(p)));
ok(refs.length === 0, `no shipped game file (${shipped.length} in src/ + index.html) references the PvE identity data` + (refs.length ? ': ' + refs.join(', ') : ''));
const bw = R('tools/android/build-web.js');
ok(!/copyDir\([^)]*['"]content['"]/.test(bw) && !/content\/pve/.test(bw), 'APK packaging (build-web.js) does not copy content/ or content/pve');
{ const pveFiles = fs.existsSync(path.join(ROOT, 'src/pve')) ? fs.readdirSync(path.join(ROOT, 'src/pve')) : [];
  // 4C-A1 (D-082): the family / group registry exists as METADATA only (src/pve/registry.js + generated registry-data.js);
  // no battle module loads it, no other engine file names a family, and there is still no PvE identity lookup (Phase 6)
  const REGF = ['registry.js', 'registry-data.js'], other = pveFiles.filter(f => !REGF.includes(f));
  // profile-p0.js is the generated NUMERIC copy of content/pve/profiles/p0.json (tests/combat-lab.js checks it byte for byte);
  // since p0@0.5.0 its R12 trait values are keyed by identity name (data, not an identity lookup) — code files stay checked
  const code = other.filter(f => f !== 'profile-p0.js');
  ok(!other.some(f => /^defs|registry|famil/i.test(f)) && !code.some(f => /organic|botanical|elemental|mechanical|electronics|artifact/i.test(fs.readFileSync(path.join(ROOT, 'src/pve', f), 'utf8'))), 'apart from the 4C registry metadata, no engine file defines families / groups and there is no PvE identity lookup yet (Phase 6)');
  ok(!other.some(f => /require\(['"]\.\/registry|req\(['"]registry|REGISTRY_4C|PVE\.registry\b/.test(fs.readFileSync(path.join(ROOT, 'src/pve', f), 'utf8'))), 'no battle module loads the 4C registry metadata (nothing in it is executable before 4C-B)'); }

console.log(errors.length ? `\n${errors.length} PvE identity check(s) FAILED` : '\nall PvE identity checks passed');
process.exit(errors.length ? 1 : 0);
