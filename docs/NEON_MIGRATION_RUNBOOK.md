# Neon PostgreSQL Migration Runbook

**Status: prepared for review; not authorization to migrate.** The existing Neon production database must be preserved. This runbook does not configure Render, monitor deployment, troubleshoot infrastructure, connect to Neon, execute migrations, or enable feature flags.

## Safety boundary

- Production migration execution requires a separate, explicit change approval naming the exact Neon database, commit, migration set, operator, and maintenance window.
- Do not use production credentials in local shells, tests, migration rehearsal, backups, or restores. Do not print or commit database URLs.
- Never reset, drop, truncate, repurpose, or restore over the existing Neon database. Do not run `migration:revert` against Neon.
- Keep `synchronize` and `dropSchema` disabled. Keep academic feature flags disabled until their schema, policy, permissions, and release gates are separately approved.
- Render deployment and production monitoring are out of scope for this procedure.

## Current repository baseline

At checkout `main` commit `563d11f` (one commit ahead of `origin/main`), the backend contains 15 timestamped TypeORM migrations. Its CLI data source uses the `typeorm_migrations` table, `synchronize: false`, and `dropSchema: false`.

### Read-only Neon check — 2026-12-21

The existing Neon project `NABA2026` was inspected through the connected read-only MCP server. It has one default `production` branch, database `neondb`, PostgreSQL 18, 15 applied migrations, and 64 public tables. A fresh local PostgreSQL 18.7 migration rehearsal produced the same schema metadata fingerprint as Neon for all 64 relations, including columns, defaults, constraints, and indexes. This is structural comparison only; it is not data validation or migration approval.

Neon returned no explicit project grants, no scheduled snapshots, and no listed snapshots. The production branch is unprotected; public connections are allowed with no IP allowlist. The database has four canonical application roles, 23 permission definitions, and zero role-permission grants. The matrix in current documentation is an unapproved proposal; a separate staging-only matrix exists in Git history and is not production policy (see below). Production readiness remains **NO-GO**; no Neon data, schema, branch, project setting, or permission was changed.

The current `main` checkout contains no Render service descriptor; a staging-branch descriptor was inspected separately below. Render's external dashboard and live environment values remain uninspected, and production secrets remain unknown. Configure verified TLS only through the authorized deployment owner; the app and TypeORM CLI reject any non-loopback database target unless both database TLS settings are true. When both settings are enabled, the app and CLI strip URL-level `ssl`/`sslmode` overrides because node-postgres otherwise lets them supersede the explicit TLS options.

### Continued read-only preflight and Node 22 rehearsal — 2026-12-21

- Node.js `22.24.0` was installed in a private `/tmp` directory and used without modifying the repository or system Node installation. Final results: frontend 52 files / 118 tests; backend 63 suites / 458 tests including isolated PostgreSQL integration; backend E2E 44 tests; both TypeScript checks and production builds passed. The first bounded frontend run timed out one test at its 5-second limit; isolated retry and the complete serial run passed.
- The configured Neon hostname was resolved from the ignored local env file without printing its URL. A read-only TypeORM CLI-data-source query succeeded as `neondb_owner` with TLS 1.3, an encrypted socket, and a certificate that Node authorized when both TLS verification settings were explicitly true. Those settings remain unset in the local ignored `.env`; deployment/runtime owners must set them explicitly. Do not rely on URL `sslmode` alone and do not disable certificate verification.
- The live migration ledger exactly matches the 15 timestamped repository migrations. A fresh isolated PG18 rehearsal database on loopback showed 15 pending, then 15 applied and none pending; the resulting database has 64 public tables. Its relation/column/default/constraint/index metadata fingerprint matched Neon (`d0d47997813ecd29783baef5fc812a22`). The separate academic foundation and operations integration suites passed 4/4 and 1/1 against isolated local PG18/PG16. This changes neither Neon nor the meaning of its migration ledger.
- Current live controls were queried read-only: current identity `neondb_owner` has `BYPASSRLS`; application roles are `student`, `instructor`, `department_head`, `system_admin`; 23 permission definitions have zero grants; public tables have zero RLS policies and zero RLS-enabled/forced tables. The production branch is unprotected, public connections are enabled with no allowlist, and snapshot schedule/list are empty. These findings are production blockers; no grants, roles, RLS, snapshots, IP filters, or branch settings were changed.
- Current local database separation: the earlier PG16 `naba_academic_test` has been used for migration rehearsal and must not be assumed empty. A separate fresh PG18 `naba_academic_test` was used for the integration test suite; PG16 `naba_academic_operations_test` was used for its operations suite. The dedicated PG18 `naba_readiness_rehearsal` holds the 15-migration rehearsal. Never point those URLs at Neon or a shared database.
- The staging blueprint found on `origin/staging/render-preparation` still sets `DATABASE_SSL_REJECT_UNAUTHORIZED=false`. `main` has no Render blueprint, and live Render settings were not accessible. Obtain the provider-approved trust chain and verify the actual service's Node 22 runtime, database target, TLS, flags, storage, Redis, email, and health-check environment through the authorized Render owner. No deployment configuration was changed.
- Storage-dependent assignments/documents/learning media require private S3-compatible credentials, bucket, endpoint, and an observed health check; these production settings were not available for verification. The local service's historical health report listed storage unconfigured. Do not substitute public object access or invent credentials.
- The department violation-review list and human decision UI are now backed by the existing violation records and a department-scope authorization check; focused service, route metadata, UI, and regression tests pass. This does not turn browser events or AI outputs into proof of misconduct and does not approve any role grants or flag activation.

## Read-only Render and GitHub deployment evidence — 2026-12-21

No Render API/CLI tool or authenticated Render dashboard access was available. GitHub's authenticated deployment records and the checked-in staging branch were inspected; these are not a substitute for the live Render service configuration or secret environment.

- `origin/staging/render-preparation` contains the only `render.yaml` found in repository refs. It declares the existing staging API (`naba-academy-staging-api`), static web (`naba-academy-staging-web`), Redis (`naba-academy-staging-redis`), and PostgreSQL 16 staging database (`naba_academy_staging`) in Frankfurt. Auto-deploy and previews are off. Both builds use `npm ci && npm run build`; the API starts with `npm run start:staging` and declares `/health`; the web publishes `./dist` with an SPA rewrite. The manifest declares Node runtime but no explicit Node version; the repository's package manifests specify `22.x`, which does not verify the version of a running Render instance.
- GitHub deployment records show successful Render-bot staging-web and staging-API deployments on `staging/render-preparation` (latest recorded web deployment 2026-12-19; API 2026-12-17). These statuses are deployment acknowledgements, not service or database verification. GitHub exposes no production deployment record in the queried list, `main` has no branch-protection rule, and the staging GitHub environment has no deployment-branch policy.
- Read-only HTTPS checks returned 200 for the production and staging frontends. The production API health response reported PostgreSQL `up`, Redis `unconfigured`, and storage `unconfigured`; this does not prove that the configured database is NABA2026. Staging API `/health` returned only `{"status":"ok"}`, which does not establish database connectivity. The API requests initially timed out and succeeded on retry.
- The staging manifest sets `DATABASE_SSL=true` but `DATABASE_SSL_REJECT_UNAUTHORIZED=false` and comments that Render's internal PostgreSQL certificate is self-signed. This encrypts traffic without verifying the server certificate, conflicts with the current production/staging validation, and is not acceptable as the release target. Obtain and configure the provider-approved CA/trust chain, keep verification enabled, and prove a connection before deployment; do not weaken certificate validation to make startup pass.
- The manifest contains staging variable names and non-secret settings, but not the live Render dashboard values. Production service identity/branch, actual Node runtime, environment values, database target, TLS settings, health-check configuration, and build/start commands therefore remain unverified. `origin/release/naba-render-production` has no Render blueprint. No dashboard settings, secrets, deployments, or services were changed.

## Database runtime-role preparation

Neon's current database exposes only the owner/BYPASSRLS role; no application-specific least-privilege runtime role was found. Do not run the API as the owner. Prepare separate identities: a non-login privilege role and a narrowly scoped login role for the web service, plus a migration identity used only during an approved migration operation. The runtime role must not own schema objects and must have `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOREPLICATION`, and `NOBYPASSRLS`; grant only the reviewed schema/table/sequence operations required by enabled routes. Do not grant `ALL`, DDL, or audit-ledger mutation. Define and test RLS only after transaction-local identity context can be safely set and reset. Exact table/operation grants require a reviewed endpoint/query inventory and approved authorization policy; no production role or grants were created in this batch.

## Release and production verification checklist

1. Obtain a written production permission matrix and explicit decisions for each open item in `academic/ACADEMIC_AUTHORIZATION.md`. The recovered 28-grant matrix is staging-only.
2. Resolve and verify Render certificate trust with `DATABASE_SSL=true` and `DATABASE_SSL_REJECT_UNAUTHORIZED=true`. Confirm the actual production API service, branch, Node 22 runtime, build/start commands, health check, CORS/frontend origin, and database target through the authorized Render owner without copying secrets into shells or chat.
3. Create and test the separately owned least-privilege runtime/migration identities in isolated PostgreSQL 18 first. Prove the runtime identity cannot create schema objects, assume owner, or bypass RLS; test the exact enabled API workflows and negative cross-scope cases.
4. Close operational blockers before release: protect Git branches, restrict production database network access to verified service egress, create recoverable scheduled backups/PITR, and rehearse a restore into an isolated database. Keep feature flags off until the corresponding schema and authorization gates pass.
5. On the exact candidate commit, run backend/frontend tests, PostgreSQL integration and migration rehearsal, and four distinct browser identities (student, instructor, department head, administrator). Verify real reads/writes, authorization denials, refresh/session behavior, and health. Current stored browser UAT used a combined department-head/instructor test identity; it is not evidence of independent department-head testing for this release.
6. Confirm the Neon migration ledger and schema by read-only preflight. The present 15-migration set already matches the 15 applied migrations, so do not run a production migration unless a later approved commit introduces a reviewed, pending migration.
7. Require explicit commit, branch-protection/release, and deployment approvals. At deploy time record the target service/commit, approved change window, recovery checkpoint, and rollback/forward-fix owner. Verify post-deploy health, database identity, TLS, migrations, role-specific browser workflows, and backup visibility. Keep flags disabled and stop if any target identity or check differs.

## Isolated rehearsal procedure

1. Select the exact `main` commit and review every migration in timestamp order. Check that the migration set contains no production configuration, seed data, or destructive operation.
2. Obtain an authorized, access-controlled backup/snapshot through the database owner. If using a restored production-like copy, restore it only to a newly provisioned isolated database, never to Neon or a shared environment.
3. Use only disposable, loopback-bound integration databases. The current PostgreSQL 18.7 test runtime is isolated on `127.0.0.1:55433` with `naba_academic_test`, `naba_academic_operations_test`, and `naba_academic_schema_parity`; its container uses local test-only authentication and must never be exposed publicly. The separate backup/restore scripts remain restricted to their existing loopback port `55432` and allowlisted database names; do not point them at port `55433`.
4. Confirm the application and CLI data sources have `synchronize: false` and `dropSchema: false`. Record PostgreSQL version, database name, schema/search path, migration ledger state, table counts, and row counts for data-preservation checks without recording credentials or student PII.
5. Before running CLI commands, verify locally that `NABA_ISOLATED_DATABASE_URL` resolves only to the loopback host, the intended isolated test port, and an approved expendable database. Then use only that URL:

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
