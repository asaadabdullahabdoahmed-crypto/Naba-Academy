# Naba Academy Final Functional Acceptance

Date: 2026-12-06

## Result

**Core isolated Release-Candidate acceptance: PASS.**

The isolated PostgreSQL, Redis, Mailpit, RustFS, Coturn, frontend, and backend services are restored and healthy. The published learning workflow, negative authorization checks, responsive spot checks, backup/restore workflow, and final automated suites were verified under Node.js 22.23.5.

**Production Release-Candidate readiness: BLOCKED.**

Institutional approval, production credentials, public network/media transport, and production sign-off remain unauthorized.

## Restored infrastructure

- PostgreSQL 16: `naba-academic-pg16`, loopback `127.0.0.1:55432`
- Application database: `naba_academy_isolated`
- Restore-test database: `naba_academic_restore_test`
- Redis: `naba-academic-redis`, loopback `6379`
- SMTP: `naba-academic-mailpit`, loopback `1025`; UI `8025`
- S3-compatible storage: RustFS, loopback `59000`
- TURN: Coturn, loopback `3478`
- Frontend: `http://127.0.0.1:3000`
- Backend: `http://127.0.0.1:4000`
- Cloud Shell host: `https://3000-cs-706238679993-default.cs-europe-west1-xedi.cloudshell.dev`

## Migration evidence

The isolated database contains all 12 migrations, including:

- 179374 assessment concurrency hardening
- 179375 complete-academic modules
- 179376 learning, projects, training, support, notifications, alumni, and policy foundations
- 179377 prerequisite and academic-grade foundations

## Backup and restoration

The repository backup script created an isolated custom-format dump. The restore script restored that dump into `naba_academic_restore_test` with `NABA_RESTORE_AUTHORIZED=true`.

Restore verification:

- Migration rows: 12
- Public tables: 60
- Restored learning lessons: 2
- Restored learning progress rows: 1

The restore guard rejected all unallowlisted hosts, ports, databases, production/staging environments, and unauthorized restore requests.

## Automated verification

- Frontend lint/typecheck: PASS
- Frontend tests: 20 files / 72 tests PASS
- Frontend production build: PASS
- Backend lint/typecheck: PASS
- Backend unit tests: 50 suites / 355 passed / 5 isolated-PostgreSQL tests skipped from the unit invocation
- Backend E2E: 2 suites / 44 tests PASS
- Migration integration: 1 suite / 4 tests PASS
- Academic operations integration: 1 suite / 1 test PASS
- Backend production build: PASS
- `git diff --check`: PASS

## Browser verification

- Student lesson persisted at 100% after refresh.
- Student lesson remained 100% after logout/re-login.
- Student access to an un-enrolled section returned 403.
- Student access to instructor-only lesson management returned 403.
- All four role accounts reached their expected role dashboard.
- Responsive spot checks passed at 360, 390, 768, 1280, and 1920 px with no horizontal overflow.
- Targeted accessible control-name and page-error checks passed.

This is not a full WCAG expert, screen-reader, physical-device, public-NAT, or production-load audit.

## Development accounts

UAT account passwords are supplied through local secret configuration and are not stored here.

- `admin@naba.test`
- `student@naba.test`
- `instructor@naba.test`
- `proctor@naba.test`

## Release-Candidate verdict

**Technically verified in isolation: YES.**

**Production-ready: NO.**

Genuine blockers are institutional policy approval, production permission provisioning, official document/certificate rules, public TURN/TLS deployment, production mail/storage/Redis configuration, and separate production migration/DR/sign-off authorization.

## 2026-12-06 final audit update

- Public admissions submission and reference-status lookup were verified through live HTTP.
- Admin audit and support listings were verified through live HTTP and browser routes.
- Instructor announcement broadcasting delivered one real notification to an active section enrollment.
- Purpose-built instructor/admin pages replaced remaining route placeholders where existing implementation/API support existed.
- 2FA UI claims were removed to preserve the v1 no-2FA decision.
- Cross-role browser smoke passed for student, instructor, department, administrator, and proctor routes.
- Public and admin route browser checks passed with no page errors or horizontal overflow.

## 2026-12-06 live isolated restoration rerun

- Restored Node.js 22.23.5, PostgreSQL 16, Redis 7, Mailpit, RustFS 1.0.7, and Coturn 4.6.3.
- Restored `naba_academy_isolated` and `naba_academic_restore_test` from repository custom-format backups.
- Application database: 12 migrations, 60 public tables, 2 lessons, and 1 completed 100% progress row.
- Backend health: PostgreSQL `up`, Redis `up`, storage `up`.
- Chromium: student, instructor, department, and administrator routes passed.
- Chromium: published lesson persistence passed after refresh and logout/re-login.
- Chromium: un-enrolled section and student access to instructor lesson management returned 403.
- Chromium: 360, 390, 768, 1280, and 1920 px checks passed without horizontal overflow.
- Node 22 isolated PostgreSQL integration: 2 suites / 5 tests passed.

## 2026-12-06 requirement audit implementation continuation

- Added server-backed attendance reads for students and assigned instructors.
- Replaced route dead ends with existing purpose-built student, instructor, and administrator views.
- Academic advising now creates authoritative helpdesk tickets in the `academic_advising` category.
- Student transcript and grades consume live GPA data and published examination grades.
- Instructor office-hours use department-scoped calendar-event persistence.
- Targeted frontend tests: 2 files / 2 tests passed.
- Focused backend workflow specs: 2 suites / 12 tests passed.
- Chromium workflow audit: 15 routes passed without page errors or horizontal overflow.
- Remaining gaps stay policy-, external-infrastructure-, or production-authorization-blocked where no approved behavior can be invented.
