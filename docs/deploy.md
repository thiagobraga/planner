# Production deploy

`compose.prod.yml` owns shared PostgreSQL, Redis, and the stable router on `127.0.0.1:8080`. `compose.prod.color.yml` owns per-color app, API, and migration projects on the shared external networks. The router mounts `infra/config/router/`. Deploy state, the deploy lock and backups live in `infra/state/`, which Git ignores. Keep production migrations backward-compatible.

GitHub Actions calls `infra/scripts/deploy/blue-green-deploy.sh <sha>`. It verifies the inactive color and the public router before stopping the old color. The first router bootstrap has a brief port-8080 handoff gap while host nginx stays unchanged.

Roll back with:

```bash
CORS_ORIGIN=https://planner.thiagobraga.dev bash infra/scripts/deploy/blue-green-deploy.sh "$(cat infra/state/.previous-image)"
```

## Google Calendar sync

Optional. With none of the settings the feature is off and hidden. A client id without its secret, or the reverse, stops the API at startup. A missing or malformed encryption key only turns calendar sync off and logs an error.

1. In one Google Cloud project, enable the Google Calendar API and set the consent screen to "In production". In "Testing", Google ends every connection after 7 days.
2. Create an OAuth client of type "Web application" with this authorized redirect URI: `<PUBLIC_BASE_URL>/api/v1/calendar/google/callback`. In production it is `https://planner.thiagobraga.dev/api/v1/calendar/google/callback`. Google accepts only public domains, or `http://localhost`, so a `.local` host cannot connect a real account.
3. In the production checkout, write the two secrets and point `.env` at them:

```bash
printf '%s' '<client secret>' > secrets/google_client_secret
openssl rand -base64 32 > secrets/google_token_encryption_key
cat >> .env <<'EOF'
GOOGLE_CLIENT_ID=<client id>
GOOGLE_CLIENT_SECRET_FILE=./secrets/google_client_secret
GOOGLE_TOKEN_ENCRYPTION_KEY_FILE=./secrets/google_token_encryption_key
EOF
```

The next deploy turns the feature on. Both colors may send during a deploy: a lease in the database lets only one work for a user at a time. A color that is killed instead of stopped delays the sync by up to 2 minutes. To see problems, search the API log for `[google-calendar]`; it holds task ids and Google's reasons, never titles.

The key encrypts the Google refresh tokens in the database, so keep a copy of it outside the server. If it is lost or replaced, connections show "needs reconnect" until the user connects again or the old key returns.

## PostgreSQL, Redis and router images

`.docker/nginx`, `.docker/postgres` and `.docker/redis` build the upstream image plus every released Alpine fix. The `7. Infrastructure images` workflow publishes them to GHCR every Monday, when their files change on `main`, or on demand. It starts each image and stops if an Alpine package still has a fixable high or critical vulnerability.

Deploys keep the running containers, so a new image reaches production only through:

```bash
bash infra/scripts/deploy/refresh-infra.sh
```

Run it from the production checkout in a quiet moment. It pulls the images, takes and restore-checks a database backup, then recreates the router, Redis and PostgreSQL one at a time. Each restart interrupts the service for a few seconds. After each one it checks the container and the API through the router. It shares the deploy lock, so it cannot run during a deploy.

While a service changes, its old image is kept locally as `<image>-previous`. If the change fails or the script is interrupted, the script puts that image back and stops. If the script is killed before it can do that, run it again: it restores the kept image first, then starts over.

Every published build also keeps its own tag, `<image>-<run id>-<attempt>`, for a later manual rollback.

The server must be able to pull `planner-nginx`, `planner-postgres` and `planner-redis` from GHCR, also for normal deploys. New packages can start out private: check their access once after the first publish, before the next deploy.

## Backup and restore

Every deploy runs `infra/scripts/backup/db-backup.sh --docker` (pg_dump with sha256 and row-count sidecars in `infra/state/backups/`) and `infra/scripts/backup/db-restore-check.sh --docker` (restore into a unique scratch database, compare, drop) before migrations. Either failing aborts the deploy.

The `5. Backup` workflow repeats both daily and posts only metadata. `6. Rollback` redeploys a previous image (`app`) or, losing data, restores a named dump over the live database after a safety backup (`db-restore` via `infra/scripts/backup/db-restore.sh`). Database restore waits for a required reviewer on the `production-db-restore` GitHub environment.

## PostgreSQL volume

Production uses PostgreSQL 18 with the existing external `<shared-project>_pgdata18` volume. The cluster's `.planner-upgrade-ready` guard remains required. Never recreate or rename the data volume during deployment.
