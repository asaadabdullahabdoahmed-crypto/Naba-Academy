# Render staging authentication recovery

The staging API returned `HTTP 500` from `POST /api/v1/auth/login` even for a syntactically valid login with a deliberately invalid password. `/health` reported PostgreSQL and Redis as up, but checks connectivity only; it does not verify the identity schema or test accounts.

The Render Blueprint starts the API with `npm run start:prod` and does not run migrations or seed accounts. TypeORM schema synchronization is disabled, and the repository has no tracked account seed script. This makes an uninitialized identity schema/test-account set the likely cause; confirm the exact PostgreSQL error and migration state before calling it the confirmed runtime root cause.

## One-time secure initialization

The prepared initializer is deliberately separate from application startup and requires all of the following: `NODE_ENV=staging`, the exact Render staging database name and user in `DATABASE_URL`, a Render PostgreSQL hostname, an explicit target confirmation, and a second confirmation plus `--apply` before it changes anything. It applies pending migrations and creates only missing documented test accounts. Existing accounts must be active, verified, and have the supplied password; existing passwords/status are never reset. The operation does not create courses, lessons, services, or resources.

1. In Render, inspect the `naba-academy-staging-api` logs around the failed request. The captured request was at **2026-12-08 10:52:57 UTC**, trace ID `abb3d8e4-4592-412b-8792-6f1ac3d513d5`. Also inspect deploy/start logs for migration output. Record the PostgreSQL error and whether `typeorm_migrations`, `users`, `roles`, `user_role_assignments`, and `user_sessions` exist.
2. Obtain the staging `DATABASE_URL` from the Render dashboard through an approved secret-handling channel. Do not paste it into chat, commit it, put it in command arguments, or print it. Use a protected local terminal with the repository and backend dependencies installed; set the URL and passwords as environment variables only for this one-time invocation. Supply unique passwords of at least 16 characters for `STAGING_TEST_PASSWORD_ADMIN`, `STAGING_TEST_PASSWORD_STUDENT`, `STAGING_TEST_PASSWORD_INSTRUCTOR`, and `STAGING_TEST_PASSWORD_PROCTOR`. Use a password manager or a hidden terminal prompt, not shell-history literals.
3. From `backend/`, first run the read-only preflight:

   ```sh
   NODE_ENV=staging \
   STAGING_DATABASE_CONFIRMATION=naba_academy_staging \
   npm run staging:initialize-auth
   ```

   The environment must also contain the securely supplied `DATABASE_URL`. This reports pending migrations and whether each documented account exists; it makes no changes.
4. Only after explicit authorization to migrate this staging database and create any missing test accounts, run:

   ```sh
   NODE_ENV=staging \
   STAGING_DATABASE_CONFIRMATION=naba_academy_staging \
   STAGING_INIT_CONFIRMATION=naba_academy_staging:apply \
   npm run staging:initialize-auth -- --apply
   ```

   Provide the four password variables securely to that process. The script verifies the connected database identity again, applies migrations transactionally according to TypeORM migration settings, verifies the identity tables, and provisions/validates accounts in one transaction. If an account password or status does not match, it stops without changing that account; resolve it through the approved staging account process rather than resetting it implicitly.
5. After successful initialization, retry login with `admin@naba.test`; verify the response has a session cookie and CSRF token, then check `/api/v1/auth/me` and an admin-only page/API. Do not share session cookies or passwords. Unset the temporary environment variables immediately afterward.

## Remote access required

This workspace has GitHub access but no Render CLI, Render API credential, or staging `DATABASE_URL`. Render service logs and the staging PostgreSQL tables/accounts therefore could not be inspected remotely here, and no remote migration/account operation was attempted. To confirm the exact root cause, provide either (a) read access to the Render API service logs and staging database metadata, or (b) the log excerpt for the trace ID/time above plus the migration list and read-only results for the five table names and four normalized test-account emails. Do not provide database credentials, password values, or cookies.

The deployed frontend points to `https://naba-academy-staging-api.onrender.com/api/v1`, sends credentials, and the API's CORS preflight allows the deployed frontend origin with credentials. Authentication uses opaque server-side sessions stored in PostgreSQL (only token hashes persist), not JWTs. Redis is healthy and used by rate limiting; it is not the session store. No Render deployment, migration, account creation, push, paid resource, or production resource was changed by this preparation.
