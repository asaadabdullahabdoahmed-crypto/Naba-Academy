# Neon PostgreSQL Migration Runbook

**Status: prepared for review; not authorization to migrate.** The existing Neon production database must be preserved. This runbook does not configure Render, monitor deployment, troubleshoot infrastructure, connect to Neon, execute migrations, or enable feature flags.

## Safety boundary

- Production migration execution requires a separate, explicit change approval naming the exact Neon database, commit, migration set, operator, and maintenance window.
- Do not use production credentials in local shells, tests, migration rehearsal, backups, or restores. Do not print or commit database URLs.
- Never reset, drop, truncate, repurpose, or restore over the existing Neon database. Do not run `migration:revert` against Neon.
- Keep `synchronize` and `dropSchema` disabled. Keep academic feature flags disabled until their schema, policy, permissions, and release gates are separately approved.
- Render deployment and production monitoring are out of scope for this procedure.

## Current repository baseline

At `main` commit `1d26cce`, the backend contains 15 timestamped TypeORM migrations. Its CLI data source uses the `typeorm_migrations` table, `synchronize: false`, and `dropSchema: false`. A prior isolated release rehearsal reported 15 migration rows and 64 public tables. Those counts describe that isolated rehearsal only; they are not production expectations or permission to change Neon.

The existing Neon readiness review remains **NO-GO** for production migration and feature enablement. Institutional schema and authorization decisions remain unresolved. Review `docs/academic/NEON_PRODUCTION_READINESS.md`, `docs/academic/ACADEMIC_APPROVAL_DECISIONS.md`, and `docs/academic/ACADEMIC_MIGRATION_PLAN.md` before planning any release.

## Isolated rehearsal procedure

1. Select the exact `main` commit and review every migration in timestamp order. Check that the migration set contains no production configuration, seed data, or destructive operation.
2. Obtain an authorized, access-controlled backup/snapshot through the database owner. If using a restored production-like copy, restore it only to a newly provisioned isolated database, never to Neon or a shared environment.
3. Use the repository's isolated PostgreSQL integration targets only on loopback port `55432` and the explicitly allowlisted test database names. `scripts/isolated-db-backup.mjs` accepts only those loopback targets. `scripts/isolated-db-restore.mjs` additionally requires `NABA_RESTORE_AUTHORIZED=true` and uses `pg_restore --clean`; that restore is destructive to its target and must be run only against an expendable, allowlisted isolated database.
4. Confirm the application and CLI data sources have `synchronize: false` and `dropSchema: false`. Record PostgreSQL version, database name, schema/search path, migration ledger state, table counts, and row counts for data-preservation checks without recording credentials or student PII.
5. Before running CLI commands, verify locally that `NABA_ISOLATED_DATABASE_URL` resolves only to the loopback host, port `55432`, and an approved expendable database. Then use only that URL:

   ```sh
   export NODE_ENV=development
   export DATABASE_URL="$NABA_ISOLATED_DATABASE_URL"
   npm --prefix backend run migration:show
   npm --prefix backend run migration:run
   npm --prefix backend run migration:show
   ```

   The first and last commands should show pending migrations before and none after. TypeORM runs this set in its default all-migrations transaction; do not use `-t none`. Stop if the target identity differs or any migration fails; preserve logs and the isolated copy for diagnosis. Never substitute a Neon or shared database URL.
6. Verify the migration ledger, resulting schema, foreign keys, indexes, constraints, application startup, representative reads/writes, and old-data invariants. Test rollback protection only on an empty disposable test database; once data exists, prefer a forward corrective migration or approved restore plan over destructive rollback.
7. Rehearse restore/recovery into a second isolated database. Compare required pre/post row counts and application behavior. Record duration, lock impact, checks performed, and any unresolved warning.
8. Re-run backend typecheck, unit tests, isolated PostgreSQL integration tests, backend build, and the relevant frontend tests/build on the exact candidate commit. The test suites using `ACADEMIC_TEST_DATABASE_URL` and `ACADEMIC_OPERATIONS_TEST_DATABASE_URL` reject non-loopback hosts, production/staging modes, and unexpected database names.

The repository's isolated backup/restore scripts are development safeguards, not production backup tooling. Do not point them at Neon. The staging migration runner is restricted to its own approved staging identity and is not a Neon or production migration mechanism.

## Production change gate (not authorized by this runbook)

Before any separately approved Neon change, the database owner and application owner must jointly:

- Confirm the exact target identity and schema using a separately approved, read-only preflight; reconcile existing migration ledger entries rather than assuming the database is empty or matches a local fixture.
- Approve a Neon-native recoverable backup/PITR checkpoint and prove restoration to an isolated database.
- Review every pending DDL statement, expected lock level/duration, compatibility with the deployed application, migration transaction behavior, grants, extensions, and data-preservation checks.
- Define abort criteria and a forward-fix/recovery procedure. Do not plan `down` migrations as the default recovery after data has been written.
- Authorize the exact migration execution separately. If approval, target identity, backup, rehearsal, or verification is uncertain, make no change and preserve the database.

After an approved change, an authorized operator—not this runbook—must verify the exact migration ledger delta, schema invariants, application health, and representative data before any separately approved feature activation. This runbook does not authorize deployment or activation.
