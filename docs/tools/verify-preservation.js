// Verifies that the Phase 4.0a documentation reorganization is lossless (Node, no dependencies, read-only).
//   node docs/tools/verify-preservation.js              check the migration as published (fixed baseline, see below)
//   node docs/tools/verify-preservation.js --worktree   check the files in the working tree instead (only while preparing
//                                                        a migration; living docs legitimately change after it)
// Fixed baseline: the new files are read from the migration commit recorded in the map ("baseline.commits", first one
// available locally), so later legitimate edits of living documents (docs/project/*, the journal) never break the proof.
// Originals come from Git blobs recorded in docs/history/preservation-map-4.0a.json. If they are missing locally (e.g. a
// clone of project-context only), run: git fetch origin feature/android-village-lab claude/snapmon-game-dev-7o667u
// Checks:
//   1. the journal blocks partition every original line (1..N, no gap, no overlap);
//   2. each block appears VERBATIM and CONTIGUOUSLY in its target file;
//   3. every non-empty original line occurs in the new files (multiset);
//   4. the production branch's journal variant: exactly the recorded "only" lines, each kept verbatim;
//   5. old CLAUDE.md files (Android line + production): every sentence is in the new CLAUDE.md / BRANCHES.md, or is
//      listed in the map as superseded with a reason.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const MAP = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/history/preservation-map-4.0a.json'), 'utf8'));
const FETCH_HINT = 'Run: git fetch origin +refs/heads/feature/android-village-lab:refs/remotes/origin/feature/android-village-lab +refs/heads/claude/snapmon-game-dev-7o667u:refs/remotes/origin/claude/snapmon-game-dev-7o667u +refs/heads/project-context:refs/remotes/origin/project-context';
const gitOut = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const blob = sha => { try { return gitOut('cat-file', '-p', sha); } catch (e) { console.error(`Original blob ${sha} is not available locally. ${FETCH_HINT}`); process.exit(2); } };
let BASE = null;
if (!process.argv.includes('--worktree')) {
  BASE = MAP.baseline.commits.find(c => { try { gitOut('cat-file', '-e', c + '^{commit}'); return true; } catch (e) { return false; } });
  if (!BASE) { console.error(`None of the baseline commits ${MAP.baseline.commits.join(', ')} is available locally. ${FETCH_HINT}`); process.exit(2); }
  console.log(`checking the migration as committed in ${BASE.slice(0, 7)} (fixed baseline)`);
} else console.log('checking the WORKING TREE (--worktree)');
const read = f => BASE ? gitOut('show', `${BASE}:${f}`) : fs.readFileSync(path.join(ROOT, f), 'utf8');
const lines = s => { const a = s.split('\n'); if (a[a.length - 1] === '') a.pop(); return a; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

// 1–3: journal
const J = lines(blob(MAP.source.blob));
ok(J.length === MAP.source.lines, `original journal has ${J.length} lines (map: ${MAP.source.lines})`);
const blocks = [...MAP.blocks].sort((a, b) => a.from - b.from);
let next = 1; for (const b of blocks) { ok(b.from === next, `block "${b.name}" starts at line ${b.from} (expected ${next})`); next = b.to + 1; }
ok(next === J.length + 1, 'blocks cover the whole original journal');
for (const b of blocks) {
  const text = J.slice(b.from - 1, b.to).join('\n');
  ok(read(b.target).includes(text), `lines ${b.from}-${b.to} "${b.name}" verbatim and contiguous in ${b.target} (${b.to - b.from + 1} lines)`);
}
const targets = [...new Set(blocks.map(b => b.target).concat(MAP.productionVariant.target))];
const pool = new Map(); for (const t of targets) for (const l of lines(read(t))) pool.set(l, (pool.get(l) || 0) + 1);
const need = new Map(); for (const l of J) if (l.trim()) need.set(l, (need.get(l) || 0) + 1);
const missing = [...need].filter(([l, n]) => (pool.get(l) || 0) < n);
ok(missing.length === 0, `every non-empty original line present as often as in the original (${need.size} distinct)` + (missing.length ? ': ' + missing.slice(0, 3).map(([l]) => l.slice(0, 60)).join(' | ') : ''));

// 4: production journal variant
const P = lines(blob(MAP.productionVariant.blob)), Jset = new Set(J);
const only = P.map((l, i) => [i + 1, l]).filter(([, l]) => l.trim() && !Jset.has(l));
ok(JSON.stringify(only.map(([n]) => n)) === JSON.stringify(MAP.productionVariant.onlyLines), `production-only lines = ${only.length}, as recorded`);
const vol = read(MAP.productionVariant.target);
ok(only.every(([n, l]) => vol.includes(`${String(n).padStart(3)}| ${l}`)), `all production-only lines kept verbatim in ${MAP.productionVariant.target}`);

// 5: CLAUDE.md sentences
const norm = s => s.replace(/\s+/g, ' ').trim();
const sentences = s => norm(s.replace(/^#.*$/mg, '')).split(/(?<=[.;:!?])\s+(?=[*A-Z0-9(`"'“])/).map(x => x.replace(/^\d+\.\s*/, '').trim()).filter(x => x.length > 3);
const newText = norm(read('CLAUDE.md') + ' ' + read('docs/BRANCHES.md'));
for (const c of MAP.claudeMd) {
  const old = blob(c.blob), sup = new Set(c.superseded.map(x => norm(x.sentence)));
  const sents = sentences(old);
  const lost = sents.filter(s => !newText.includes(s) && !sup.has(s));
  ok(lost.length === 0, `${c.name}: ${sents.length} sentences — ${sents.length - lost.length - [...sup].filter(s => sents.includes(s)).length} carried over verbatim, ${[...sup].filter(s => sents.includes(s)).length} superseded with reason` + (lost.length ? '; NOT accounted for: ' + lost.map(s => '«' + s.slice(0, 90) + '»').join(' ') : ''));
  const stale = [...sup].filter(s => !sents.includes(s));
  ok(stale.length === 0, `${c.name}: every superseded entry matches a real sentence` + (stale.length ? ': ' + stale.join(' | ') : ''));
}
console.log(fails ? `\n${fails} check(s) FAILED` : '\nAll preservation checks passed.');
process.exit(fails ? 1 : 0);
