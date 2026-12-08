#!/usr/bin/env node
// Expected results of the Combat Laboratory determinism check, computed in NODE with the same engine and profile
// (src/combat-lab/model.js DETERMINISM_CASES). The phone/WebView recomputes them and compares (D-045).
//   node tools/pve/lab-expected.js          write src/combat-lab/expected.js
//   node tools/pve/lab-expected.js --check  exit 1 if the file differs (engine, profile or presets changed)
'use strict';
const fs = require('fs'), path = require('path');
const M = require('../../src/combat-lab/model.js'), E = require('../../src/pve/index.js');
const OUT = path.join(__dirname, '../../src/combat-lab/expected.js');
const r = M.determinism(null);
const data = { engine: r.engine, profile_hash: r.profile_hash, digest: r.digest, cases: r.rows.map(x => ({ id: x.id, fingerprint: x.fingerprint, outcome: x.outcome, events: x.events })) };
if (!r.replayOk) { console.error('a determinism case does not replay in Node'); process.exit(1); }
const text = `/* GENERATED in Node by tools/pve/lab-expected.js — do not edit by hand. Expected results of the Combat Laboratory
   determinism check (engine ${data.engine}, profile hash ${data.profile_hash}); the phone recomputes and compares. */
(function (root) {
  'use strict';
  const X = ${JSON.stringify(data)};
  if (typeof module === 'object' && module.exports) module.exports = X;
  else root.CombatLabExpected = X;
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;
if (process.argv.includes('--check')) {
  if ((fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '') !== text) { console.error('src/combat-lab/expected.js is out of date: run node tools/pve/lab-expected.js'); process.exit(1); }
  console.log(`src/combat-lab/expected.js matches Node (${data.cases.length} cases, digest ${data.digest})`);
} else { fs.writeFileSync(OUT, text); console.log(`wrote src/combat-lab/expected.js (${data.cases.length} cases, digest ${data.digest})`); }
