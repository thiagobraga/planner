Read-only security review of $ARGUMENTS (default: the diff of this branch against `main`).

Do not edit files, run mutating requests or read `.env`, `secrets/` or other credential files.

```bash
git diff origin/main... --stat
git diff origin/main...
```

Check each changed interface (REST route, MCP tool, socket event, script, workflow):

- Authentication and authorization: is ownership or collaborator access checked for every id taken from input?
- Token scopes (`middleware/requireScope.ts`): can a read-only token write, or an API/OAuth token reach a session-only route?
- CSRF applies to cookie-authenticated writes.
- Input is validated at the boundary; SQL is parameterized.
- Path traversal, command injection, open redirect (`utils/safeNext.ts`), unsafe HTML.
- No secrets or tokens in logs, errors, events, exports or client state.
- Data safety: no silent overwrite or delete; migrations stay compatible with the previous version.
- New dependencies: `docker compose exec api npm run audit`.

Report `path:line: severity: problem. fix.` ordered by severity, then what was not checked.
