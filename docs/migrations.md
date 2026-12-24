# Migrations

Files in `api/src/db/migrations/`, named `NNN_snake_case_description.sql` (NNN = current max + 1), applied in order at API start and before every `api` test run (`src/test/globalSetup.ts`), and tracked in `schema_migrations`. After a merge that brings a migration, the tests need no manual step. The running API does: `docker compose restart api`.

- The runner wraps each file in a transaction: no `BEGIN`/`COMMIT`, no `CREATE INDEX CONCURRENTLY`.
- Migrations run once: no `IF NOT EXISTS` on `CREATE TABLE`.
- Production is blue-green: each migration must work with the previous app version.
- No `DROP TABLE`, `DROP COLUMN` or `DELETE FROM` without an explicit user request. No data backfills; use a separate script.
- Indexes: `idx_{table}_{columns}`. Foreign keys: `ON DELETE CASCADE` for user- or collection-owned rows, `SET NULL` for optional parents.
