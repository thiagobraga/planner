# Production deploy

`compose.prod.yml` owns shared PostgreSQL, Redis, and the stable router on `127.0.0.1:8080`. `compose.prod.color.yml` owns per-color app, API, and migration projects on the shared external networks. The router mounts `infra/config/router/`. Deploy state, the deploy lock and backups live in `infra/state/`, which Git ignores. Keep production migrations backward-compatible.

GitHub Actions calls `infra/scripts/deploy/blue-green-deploy.sh <sha>`. It verifies the inactive color and the public router before stopping the old color. The first router bootstrap has a brief port-8080 handoff gap while host nginx stays unchanged.

Roll back with:

```bash
CORS_ORIGIN=https://planner.thiagobraga.dev bash infra/scripts/deploy/blue-green-deploy.sh "$(cat infra/state/.previous-image)"
```

## Backup and restore

Every deploy runs `infra/scripts/backup/db-backup.sh --docker` (pg_dump with sha256 and row-count sidecars in `infra/state/backups/`) and `infra/scripts/backup/db-restore-check.sh --docker` (restore into a unique scratch database, compare, drop) before migrations. Either failing aborts the deploy.

The `5. Backup` workflow repeats both daily and posts only metadata. `6. Rollback` redeploys a previous image (`app`) or, losing data, restores a named dump over the live database after a safety backup (`db-restore` via `infra/scripts/backup/db-restore.sh`). Database restore waits for a required reviewer on the `production-db-restore` GitHub environment.

## PostgreSQL volume

Production uses PostgreSQL 18 with the existing external `<shared-project>_pgdata18` volume. The cluster's `.planner-upgrade-ready` guard remains required. Never recreate or rename the data volume during deployment.
