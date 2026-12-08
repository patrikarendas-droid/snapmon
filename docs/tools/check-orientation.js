// Self-check of the orientation files (Node, no dependencies, read-only). Run before publishing orientation changes.
//   node docs/tools/check-orientation.js            (in a checkout of the authority or a workstream branch)
// Checks: same "Orientation version" in CLAUDE.md and docs/BRANCHES.md; an authority status line; the journal has
// "## Current state" before "## Log"; every docs/… path named in the orientation files exists; and it prints the size
// of the mandatory startup reading (CLAUDE.md + BRANCHES.md + Current state) with a token estimate (chars / 4).
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const BUDGET_TOKENS = 4000; // soft ceiling for CLAUDE.md + startup slice + Current state (owner target ~1,500–3,000; CLAUDE.md alone is ~2.3k because the permanent rules are kept verbatim)

const claude = read('CLAUDE.md'), branches = read('docs/BRANCHES.md'), journal = read('docs/DEVELOPMENT_JOURNAL.md');
const ver = s => (s.match(/\*\*Orientation version:\*\*\s*([0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]+)/) || [])[1];
ok(ver(claude) && ver(claude) === ver(branches), `orientation version CLAUDE.md=${ver(claude)} BRANCHES.md=${ver(branches)}`);
const status = s => (s.match(/Authority:\*\*[^\n]*?(PENDING|PUBLISHED)/) || [])[1];
ok(status(claude) && status(claude) === status(branches), `authority status CLAUDE.md=${status(claude)} BRANCHES.md=${status(branches)}`);
const cs = journal.indexOf('\n## Current state'), lg = journal.indexOf('\n## Log');
ok(cs > 0 && lg > cs, 'journal: "## Current state" precedes "## Log"');
const current = journal.slice(cs, lg);
for (const [f, s] of [['CLAUDE.md', claude], ['docs/BRANCHES.md', branches], ['docs/DEVELOPMENT_JOURNAL.md', journal]]) {
  const refs = [...s.matchAll(/`((?:docs|tools)\/[A-Za-z0-9_./-]+\.(?:md|js|json|sh))`/g)].map(m => m[1]);
  const absent = [...new Set(refs)].filter(p => !fs.existsSync(path.join(ROOT, p)) && !/^docs\/(pve|village-lab|milestones)\//.test(p));
  ok(absent.length === 0, `${f}: all ${new Set(refs).size} referenced docs/tools paths exist` + (absent.length ? ' — missing: ' + absent.join(', ') : ''));
}
const tags = branches.indexOf('\n## Tags');
ok(tags > 0, 'BRANCHES.md: startup slice ends at "## Tags"');
const parts = { 'CLAUDE.md (auto-loaded)': claude.length, 'BRANCHES.md startup slice': tags, 'journal Current state': current.length };
console.log(`     (BRANCHES.md in full: ${branches.length} chars ≈ ${Math.round(branches.length / 4)} tokens, read on demand)`);
const total = Object.values(parts).reduce((a, b) => a + b, 0);
for (const [k, v] of Object.entries(parts)) console.log(`     ${k.padEnd(24)} ${String(v).padStart(6)} chars ≈ ${Math.round(v / 4)} tokens`);
ok(total / 4 <= BUDGET_TOKENS, `mandatory startup reading ≈ ${Math.round(total / 4)} tokens (soft ceiling ${BUDGET_TOKENS}; estimate = chars/4)`);
console.log(fails ? `\n${fails} check(s) FAILED` : '\nOrientation checks passed.');
process.exit(fails ? 1 : 0);
