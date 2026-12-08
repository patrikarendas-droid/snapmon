#!/usr/bin/env bash
# SNAPMON read-only session orientation. Never merges, resets, stashes, switches, commits or pushes; it only fetches
# remote-tracking refs with explicit refspecs and reads files with `git show`. Run it FROM THE AUTHORITY so that a stale
# checkout cannot supply an old copy:
#   git fetch origin +refs/heads/project-context:refs/remotes/origin/project-context \
#     && git show refs/remotes/origin/project-context:docs/tools/orient.sh | bash
# Exit 0 + "ORIENTATION OK", or exit 1 + "ORIENTATION FAILED: <reason>" (stop and report; do not use older sources).
# Testing hook: SNAPMON_AUTHORITY=<branch> overrides the authority branch name (used to prove failure handling).
set -u -o pipefail
AUTH="${SNAPMON_AUTHORITY:-project-context}"
A="refs/remotes/origin/$AUTH"
fail() { echo; echo "ORIENTATION FAILED: $*"; exit 1; }
verline() { grep -o 'Orientation version:\*\* [0-9][0-9.-]*' | head -1 | sed 's/.*\*\* //'; }

git rev-parse --git-dir >/dev/null 2>&1 || fail "not inside a git repository"
echo "== Checkout (as found; not changed)"
echo "repo:     $(git remote get-url origin 2>/dev/null || echo '?')"
echo "branch:   $(git branch --show-current 2>/dev/null || echo '?')   HEAD: $(git rev-parse --short HEAD 2>/dev/null || echo '?')   changed files: $(git status --porcelain 2>/dev/null | wc -l | tr -d ' ')"

echo "== Authority: $AUTH"
remote=$(git ls-remote origin "refs/heads/$AUTH" 2>/dev/null | cut -f1) || fail "cannot reach origin (git ls-remote failed)"
[ -n "$remote" ] || fail "authority branch '$AUTH' does not exist on origin"
git fetch -q origin "+refs/heads/$AUTH:$A" 2>/dev/null || fail "git fetch of '$AUTH' failed"
fetched=$(git rev-parse "$A" 2>/dev/null) || fail "authority ref missing after fetch"
[ "$fetched" = "$remote" ] || fail "stale authority: fetched $fetched but origin has $remote"
for f in CLAUDE.md docs/BRANCHES.md docs/DEVELOPMENT_JOURNAL.md; do
  git cat-file -e "$A:$f" 2>/dev/null || fail "authority file missing: $f"
done
AV=$(git show "$A:CLAUDE.md" | verline)
BV=$(git show "$A:docs/BRANCHES.md" | verline)
[ -n "$AV" ] || fail "no 'Orientation version' in the authority's CLAUDE.md"
[ "$AV" = "$BV" ] || fail "authority inconsistent: CLAUDE.md $AV vs docs/BRANCHES.md $BV"
git show "$A:CLAUDE.md" | head -3 | grep -q 'STATUS: PUBLISHED' || fail "authority status is not PUBLISHED"
echo "commit:   $(git rev-parse --short "$A")  ($(git log -1 --format='%cs %s' "$A" | cut -c1-90))"
echo "version:  $AV (PUBLISHED)"
LV=$( [ -f CLAUDE.md ] && verline < CLAUDE.md )
if [ "$LV" = "$AV" ]; then echo "local CLAUDE.md: same version"
else echo "local CLAUDE.md: ${LV:-no version line} -> STALE; the authority's CLAUDE.md wins: git show $A:CLAUDE.md"; fi

TARGET=$(git show "$A:docs/BRANCHES.md" | grep -m1 '\*\*Target branch\*\*' | grep -o '`[^`]*`' | head -1 | tr -d '`')
[ -n "$TARGET" ] || fail "no Target branch row in docs/BRANCHES.md"
echo "== Target branch: $TARGET"
tr=$(git ls-remote origin "refs/heads/$TARGET" | cut -f1) || fail "cannot reach origin (git ls-remote failed)"
[ -n "$tr" ] || fail "target branch '$TARGET' does not exist on origin"
git fetch -q origin "+refs/heads/$TARGET:refs/remotes/origin/$TARGET" 2>/dev/null || fail "git fetch of '$TARGET' failed"
[ "$(git rev-parse "refs/remotes/origin/$TARGET")" = "$tr" ] || fail "stale target ref"
git log --oneline -5 "refs/remotes/origin/$TARGET" 2>/dev/null || echo "(history not available in this shallow clone)"
cur=$(git branch --show-current 2>/dev/null)
if [ "$cur" = "$TARGET" ]; then
  [ "$(git rev-parse HEAD)" = "$tr" ] && echo "checkout = target, at origin's head" || echo "NOTE: checkout is the target branch but HEAD differs from origin ($(git rev-parse --short HEAD) vs ${tr:0:7})"
else
  echo "NOTE: checkout '$cur' is not the target '$TARGET' -> report; switch only if the task authorizes it"
fi

echo; echo "== docs/BRANCHES.md (startup part)"
git show "$A:docs/BRANCHES.md" | sed -n '1,/^## Tags/p' | sed '$d'
echo "== Journal: Current state"
git show "$A:docs/DEVELOPMENT_JOURNAL.md" | sed -n '/^## Current state/,/^## Log/p' | sed '$d'
echo "ORIENTATION OK (authority $AUTH @ $(git rev-parse --short "$A"), version $AV, target $TARGET @ ${tr:0:7})"
