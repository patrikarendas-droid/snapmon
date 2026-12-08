// Self-check of the orientation files (Node, no dependencies, read-only except `git fetch` of remote-tracking refs with
// explicit refspecs in --remote mode). Run in a checkout/worktree of the authority (project-context) before every push.
//   node docs/tools/check-orientation.js            local checks
//   node docs/tools/check-orientation.js --remote   + every ref/path in docs/BRANCHES.md and CLAUDE.md resolves on origin,
//                                                     recorded heads match, the target branch's CLAUDE.md is identical
// Local checks: same "Orientation version" and authority status in CLAUDE.md and docs/BRANCHES.md; the authority tree
// contains only orientation files (no code, no .github/); the journal has "## Current state" before "## Log";
// orientation paths named in the files exist; no permanent-rule sentence of the baseline disappeared from CLAUDE.md §2
// unless recorded in docs/history/rule-changes.json; size of the mandatory startup reading (estimate: chars / 4).
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const REMOTE = process.argv.includes('--remote');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).replace(/\n$/, '');
const tryGit = (...a) => { try { return git(...a); } catch (e) { return null; } };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const BUDGET_TOKENS = 5000; // CLAUDE.md is long on purpose: complete permanent rules + authorization + procedures (owner decision 2026-12-08: do not shorten safeguards for the token target)
const ORIENTATION = [/^CLAUDE\.md$/, /^docs\/BRANCHES\.md$/, /^docs\/DEVELOPMENT_JOURNAL\.md$/, /^docs\/(project|history|tools)\//];
const isOrientation = p => ORIENTATION.some(r => r.test(p));

const claude = read('CLAUDE.md'), branches = read('docs/BRANCHES.md'), journal = read('docs/DEVELOPMENT_JOURNAL.md');
const ver = s => (s.match(/\*\*Orientation version:\*\*\s*([0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]+)/) || [])[1];
ok(ver(claude) && ver(claude) === ver(branches), `orientation version CLAUDE.md=${ver(claude)} BRANCHES.md=${ver(branches)}`);
const status = s => (s.match(/Authority:\*\*[^\n]*?(PENDING|PUBLISHED)/) || [])[1];
ok(status(claude) && status(claude) === status(branches), `authority status CLAUDE.md=${status(claude)} BRANCHES.md=${status(branches)}`);

// the authority tree holds orientation files only
const tracked = (tryGit('ls-files') || '').split('\n').filter(Boolean);
if (!fs.existsSync(path.join(ROOT, 'src'))) {
  const foreign = tracked.filter(p => !isOrientation(p));
  ok(foreign.length === 0, `authority tree: all ${tracked.length} tracked files are orientation files (no code, no .github/)` + (foreign.length ? ' — foreign: ' + foreign.join(', ') : ''));
}

const cs = journal.indexOf('\n## Current state'), lg = journal.indexOf('\n## Log');
ok(cs > 0 && lg > cs, 'journal: "## Current state" precedes "## Log"');
const current = journal.slice(cs, lg);

// paths: orientation paths must exist here; code/subsystem paths named in CLAUDE.md are checked on origin (--remote)
const PATH_RE = /`((?:docs|tools|tests|src|content|catalogue|android-app|\.github)\/[A-Za-z0-9_./-]+\.(?:md|js|json|sh|yml|txt)|README\.md)`/g;
const refsIn = s => [...new Set([...s.matchAll(PATH_RE)].map(m => m[1]))];
const devPaths = new Set();
for (const [f, s] of [['CLAUDE.md', claude], ['docs/BRANCHES.md', branches], ['docs/DEVELOPMENT_JOURNAL.md', journal]]) {
  const all = refsIn(s), orient = all.filter(isOrientation), absent = orient.filter(p => !fs.existsSync(path.join(ROOT, p)));
  if (f === 'CLAUDE.md') all.filter(p => !isOrientation(p)).forEach(p => devPaths.add(p));
  ok(absent.length === 0, `${f}: all ${orient.length} referenced orientation paths exist` + (absent.length ? ' — missing: ' + absent.join(', ') : ''));
}

// permanent rules guard
const norm = s => s.replace(/\s+/g, ' ').trim();
const sentences = s => norm(s.replace(/^#.*$/mg, '')).split(/(?<=[.;:!?])\s+(?=[*A-Z0-9(`"'“])/).map(x => x.replace(/^\d+\.\s*/, '').trim()).filter(x => x.length > 3);
const base = read('docs/history/permanent-rules-baseline-2026-12-08.md');
const baseRules = base.slice(base.indexOf('<!-- BASELINE START -->') + 24, base.indexOf('<!-- BASELINE END -->'));
const approved = new Set(JSON.parse(read('docs/history/rule-changes.json')).approvedChanges.map(c => norm(c.removed)));
const sect = claude.indexOf('## 2. Permanent rules'), rulesNow = norm(claude.slice(sect));
const baseSents = sentences(baseRules), lost = baseSents.filter(s => !rulesNow.includes(s) && !approved.has(s));
ok(sect > 0 && baseSents.length > 30 && lost.length === 0, `permanent rules: all ${baseSents.length} baseline sentences still in CLAUDE.md (or recorded as approved changes)` + (lost.length ? ' — missing: ' + lost.map(s => '«' + s.slice(0, 80) + '»').join(' ') : ''));

// startup size
const tags = branches.indexOf('\n## Tags');
ok(tags > 0, 'BRANCHES.md: startup slice ends at "## Tags"');
const parts = { 'CLAUDE.md (auto-loaded)': claude.length, 'BRANCHES.md startup slice': tags, 'journal Current state': current.length };
const total = Object.values(parts).reduce((a, b) => a + b, 0);
for (const [k, v] of Object.entries(parts)) console.log(`     ${k.padEnd(26)} ${String(v).padStart(6)} chars ≈ ${Math.round(v / 4)} tokens`);
ok(total / 4 <= BUDGET_TOKENS, `mandatory startup reading ≈ ${Math.round(total / 4)} tokens (soft ceiling ${BUDGET_TOKENS}; estimate = chars/4)`);

if (REMOTE) {
  const fetched = {};
  const remoteRef = ref => { // exact fetch: the remote-tracking ref must equal git ls-remote afterwards
    if (ref in fetched) return fetched[ref];
    const ls = tryGit('ls-remote', 'origin', `refs/heads/${ref}`), sha = ls ? ls.split('\t')[0] : '';
    if (!sha) return (fetched[ref] = null);
    const okFetch = tryGit('fetch', '-q', 'origin', `+refs/heads/${ref}:refs/remotes/origin/${ref}`) !== null;
    return (fetched[ref] = okFetch && tryGit('rev-parse', `refs/remotes/origin/${ref}`) === sha ? sha : null);
  };
  const exists = (ref, p) => tryGit('cat-file', '-e', `refs/remotes/origin/${ref}:${p}`) !== null;
  const dir = branches.slice(branches.indexOf('## Branch directory'), branches.indexOf('\n## ', branches.indexOf('## Branch directory') + 5));
  for (const row of dir.split('\n').filter(l => /^\| `[A-Za-z0-9._/-]+` \|/.test(l))) {
    const cols = row.split('|').map(c => c.trim());
    const name = cols[1].replace(/`/g, ''), head = (cols[3].match(/^`([0-9a-f]{7,40})`$/) || [])[1];
    const sha = remoteRef(name);
    ok(!!sha, `branch ${name} exists on origin and was fetched exactly (${sha ? sha.slice(0, 7) : 'MISSING'})`);
    if (sha && head) ok(sha.startsWith(head), `branch ${name}: recorded head ${head} = origin ${sha.slice(0, 7)}`);
  }
  const sub = branches.slice(branches.indexOf('## Subsystem and workstream docs'), branches.indexOf('## Authority and synchronization'));
  for (const row of sub.split('\n').filter(l => /^\| [^|]+ \| `[^`]+` \|/.test(l))) {
    const cols = row.split('|').map(c => c.trim()), ref = cols[2].replace(/`/g, '');
    if (/\*planned\*/.test(cols[3])) { console.log(`skip ${cols[1]} (planned)`); continue; }
    const paths = [...cols[3].matchAll(/`([^`]+)`/g)].map(m => m[1]);
    const sha = remoteRef(ref), absent = sha ? paths.filter(p => !exists(ref, p)) : paths;
    ok(!!sha && absent.length === 0, `${cols[1]}: ${paths.length} path(s) resolve on ${ref}` + (absent.length ? ' — missing: ' + absent.join(', ') : ''));
  }
  const target = (branches.match(/\*\*Target branch\*\*\s*\|\s*`([^`]+)`/) || [])[1];
  const tsha = target && remoteRef(target);
  ok(!!tsha, `target branch ${target} exists on origin`);
  if (tsha) {
    const absent = [...devPaths].filter(p => !exists(target, p));
    ok(absent.length === 0, `CLAUDE.md: all ${devPaths.size} code/subsystem paths resolve on ${target}` + (absent.length ? ' — missing: ' + absent.join(', ') : ''));
    const copy = tryGit('show', `refs/remotes/origin/${target}:CLAUDE.md`);
    ok(copy !== null && copy + '\n' === claude, `${target}: bootstrap CLAUDE.md byte-identical to the authority's` + (copy !== null && copy + '\n' !== claude ? ` (it has version ${ver(copy) || 'none'}) — sync it (CLAUDE.md §4 step 3) or report it pending` : ''));
  }
}
console.log(fails ? `\n${fails} check(s) FAILED` : '\nOrientation checks passed.');
process.exit(fails ? 1 : 0);
