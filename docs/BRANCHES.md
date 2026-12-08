# SNAPMON branch directory — moved to the documentation authority

The branch directory (active work, target branch, branch roles, CI triggers, recovery points, subsystem doc map,
registration rules) lives on **`project-context`**:
```
git fetch origin +refs/heads/project-context:refs/remotes/origin/project-context
git show refs/remotes/origin/project-context:docs/BRANCHES.md
```
This file is only a pointer; do not maintain branch information here.
