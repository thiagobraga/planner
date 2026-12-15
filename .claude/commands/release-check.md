Check whether the current branch is safe to release. Checks only: never merge, tag, push, dispatch a workflow or deploy.

1. Run `/pr-ready`.
2. `git log --oneline origin/main..HEAD`: every commit follows Conventional Commits (release-please builds the changelog from them).
3. If `api/src/db/migrations/` changed: each migration works with the previous app version (blue-green).
4. If compose production files, `scripts/` or `.github/workflows/` changed: read `.claude/docs/deploy.md`, then run the matching `scripts/*.test.sh`.
5. If `.env.example` or compose environment changed: list the variables the server needs before deploy.
6. `gh pr checks` when a PR exists.

Report a table of check, status and evidence, then blockers. Releases come from release-please (`3. Release`) and `4. Deploy`; the owner triggers them.
