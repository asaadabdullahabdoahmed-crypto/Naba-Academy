# Render staging authentication recovery

Render's staging backend log confirmed the failure: PostgreSQL reports `relation "users" does not exist` for `POST /api/v1/auth/login` (HTTP 500). `/health` returning HTTP 200 confirms connectivity only, not schema readiness. The live staging migration ledger and schema still need to be inspected by the guarded preflight before changes are applied.

The staging API now uses `npm run start:staging`: on each Render start it verifies the exact staging database, current rotated user, internal hostname, and `public` schema, applies pending TypeORM migrations transactionally, verifies no migrations remain, then starts the API. The confirmed target is hostname `dpg-dcbslfkipgvc7385qqr0-a`, database `naba_academy_staging`, user `naba_staging_v2`, port `5432`. This uses the existing free web service's start command (no paid pre-deploy job), keeps `synchronize` and `dropSchema` disabled, and fails closed if the target or migration run is wrong. Blueprint auto-deploy remains off; deploy the staging branch explicitly. Account creation/password initialization is separate and never runs during API startup.

## One-time secure initialization

The guarded initializer requires `NODE_ENV=staging`, the exact Render staging database name, rotated user, and internal hostname in `DATABASE_URL`, an explicit target confirmation, and a second confirmation plus `--apply` before it changes anything. Its dry run reports the migration ledger, required identity tables, identity constraints/indexes, and account status/roles. Applying it runs pending migrations in TypeORM order, verifies the identity schema, creates missing documented test accounts, and initializes passwords of existing active, verified test accounts using Argon2id hashes. The four passwords must be unique and at least 16 characters. For only those four named test identities, it clears login lockout counters; it does not change profile data or account status. Disabled/unverified accounts or unexpected active role assignments stop the transaction for review. It does not create courses, lessons, services, or resources.

1. In Render, confirm the `naba-academy-staging-api` request log showing `relation "users" does not exist`; inspect deploy/start logs and database metadata if available. Obtain the staging `DATABASE_URL` only through Render's dashboard or another approved secret channel. Do not paste it into chat, commit it, print it, or put it in command arguments. If Cloud Shell cannot reach the database, use an approved network that can; do not broaden the database IP allowlist merely to make this procedure work.
2. From the repository's `backend/` directory in a protected interactive Bash terminal, use hidden prompts. Do not enable shell tracing (`set -x`). The inputs are kept in process environment only; use a password manager to supply four different passwords, each at least 16 characters:

   ```sh
   set +x
   read -rsp 'Render staging DATABASE_URL: ' DATABASE_URL; printf '\n'; export DATABASE_URL
   read -rsp 'Unique admin test password: ' STAGING_TEST_PASSWORD_ADMIN; printf '\n'; export STAGING_TEST_PASSWORD_ADMIN
   read -rsp 'Unique student test password: ' STAGING_TEST_PASSWORD_STUDENT; printf '\n'; export STAGING_TEST_PASSWORD_STUDENT
   read -rsp 'Unique instructor test password: ' STAGING_TEST_PASSWORD_INSTRUCTOR; printf '\n'; export STAGING_TEST_PASSWORD_INSTRUCTOR
   read -rsp 'Unique proctor test password: ' STAGING_TEST_PASSWORD_PROCTOR; printf '\n'; export STAGING_TEST_PASSWORD_PROCTOR
   export NODE_ENV=staging
   export STAGING_DATABASE_CONFIRMATION=naba_academy_staging
   export DATABASE_SSL=true
   export DATABASE_SSL_REJECT_UNAUTHORIZED=false
   ```

3. Run the read-only preflight. It verifies database name/user/schema and Render hostname, reports applied/pending migration names, required tables/constraints/indexes, and each test account's state/roles. It makes no changes:

   ```sh
   npm run staging:initialize-auth
   ```

4. Review the preflight output and confirm it identifies only the approved staging database and `public` schema. Then run the authorized, non-destructive migration/account initialization:

   ```sh
   export STAGING_INIT_CONFIRMATION=naba_academy_staging:apply
   npm run staging:initialize-auth -- --apply
   ```

   The command applies all pending migrations in timestamp order via the configured TypeORM DataSource and verifies the identity tables, relationships, indexes, and constraints before account changes. Account creation/password updates and role checks run in one transaction. If an existing account is disabled, unverified, or has unexpected active roles, stop and review rather than changing it.

5. Confirm the final report shows no pending migrations or missing identity schema objects. Clear the shell environment:

   ```sh
   unset DATABASE_URL NODE_ENV STAGING_DATABASE_CONFIRMATION STAGING_INIT_CONFIRMATION
   unset DATABASE_SSL DATABASE_SSL_REJECT_UNAUTHORIZED
   unset STAGING_TEST_PASSWORD_ADMIN STAGING_TEST_PASSWORD_STUDENT
   unset STAGING_TEST_PASSWORD_INSTRUCTOR STAGING_TEST_PASSWORD_PROCTOR
   ```

6. Push/deploy only `staging/render-preparation` through the authorized GitHub/Render controls. Because auto-deploy is off, manually deploy the existing staging API and frontend services; do not create services or plans. The API start logs must show staging database/schema verification, zero pending migrations, and successful startup. Then, for each test account, use the deployed frontend to verify login, dashboard load, refresh/session persistence, logout, and role-scoped access. Confirm the admin-only `/api/v1/admin/users` request succeeds only for the admin and is forbidden for the other three. Never save/share cookies or credentials.

## Remote access status

This workspace has GitHub access but no Render CLI, Render API credential, or staging `DATABASE_URL`. The supplied actual log evidence confirms the missing `users` relation, but the live staging ledger, schema objects, accounts, and deployed authentication could not be inspected or changed from this workspace. The guarded terminal procedure above is required to complete those operations without guessing the database identity.

The deployed frontend points to `https://naba-academy-staging-api.onrender.com/api/v1`, sends credentials, and the API's CORS preflight allows the deployed frontend origin with credentials. Authentication uses opaque server-side sessions stored in PostgreSQL (only token hashes persist), not JWTs. Redis is used by rate limiting; it is not the session store. No production resource or paid resource is part of this procedure.
