# Naba Academy Release Candidate Acceptance Report

Date: 2026-12-01

## Result

**Core learning acceptance: PASS in the isolated development clone. Release-candidate readiness: BLOCKED; not production-ready.** The instructor-created bilingual text lesson was published, and the enrolled student completed it through the browser. Server progress persisted across refresh, logout, and a subsequent login. Full roadmap acceptance remains blocked by the stage-level gaps below, approval-dependent policies, and production infrastructure that was intentionally not authorized.

## Isolation and authorization boundary

- The application acceptance data is in the cloned database `naba_academic_rc_learning_20261201` on PostgreSQL container `naba-academic-pg16`, bound to loopback port `55432`. The clone has 12 applied migrations. The separate `naba_academic_test` and `naba_academic_operations_test` databases were used for integration tests and are empty again.
- The temporary Node 22 API used for browser testing enabled only `ACADEMIC_OPERATIONS_ENABLED` and `COMPLETE_ACADEMIC_ENABLED`, and connected only to the acceptance clone. That process was stopped after testing. Existing local preview services on ports 3000 and 4000 were preserved.
- The cloned instructor account had an active section assignment but lacked the department-scoped role assignment and `academic.sections.read` grant required by the existing authorization checks. A narrowly scoped test fixture was added to the clone only. It is not a production permission grant or an institutional policy. Production role-permission provisioning remains blocked pending approval.
- No production database, production credential, deployment, remote repository, or production feature flag was accessed or changed. No production migration was run.
- Node.js `v22.23.5` was used for package tests, typechecks, builds, and final Chromium verification, matching both manifests' `22.x` engine requirement.

## Requested learning workflow evidence

1. The instructor signed in, selected the assigned section and already-published module, created the bilingual `RC Published Lesson` text lesson in the instructor content builder, and published it. The published lesson is `e2afec77-3ff3-4035-9391-bf42b2a4e798` in module `ebbd2b8d-650d-4a63-af11-b982620365c5`.
2. The enrolled student opened the lesson from the student course page. The browser displayed the server-provided lesson body and initial 0% progress, then submitted completion; the progress endpoint returned HTTP 201.
3. Refresh showed 100% completion. After logout and a new login, the same lesson still showed 100%. A direct database query confirmed a `published` lesson and one `completed` progress row at 100%, with `completed_at` set and no duplicate progress keys.
4. The student's request for modules in an un-enrolled section returned HTTP 403. The student request to the instructor-only lesson-management endpoint also returned HTTP 403. Backend coverage includes denial for an instructor without a section assignment.
5. A second Node 22 Chromium run rechecked persistence after refresh and re-login, Arabic/English page direction, and responsive/accessibility properties.

## Roadmap acceptance matrix

`PASS` means the stated stage scope has direct implementation/test evidence in the isolated environment. `BLOCKED` means the stage is not fully accepted: some scope remains incomplete, depends on an unapproved institutional policy or external service, or lacks authorized production/UAT evidence. No unresolved regression in the specifically verified learning workflow remains.

| Stage | Status | Evidence and remaining gap |
|---|---|---|
| 01 — Technical audit | **PASS** | Recovery, implementation, roadmap, architecture, and working-tree state reviewed; this report records remaining gaps. |
| 02 — Routing and v1 scope | **PASS** | Current route manifest/App routes and frontend regression suite; v1 exclusions remain intact. |
| 03 — Feedback and mobile foundation | **PASS** | Shared toast/confirmation patterns and responsive shell remain; frontend suite passes. |
| 04 — Centralized i18n | **PASS** | Arabic/English dictionaries and RTL/LTR workflow checks pass. Fixed 73 admin/instructor portal-status translation paths that rendered raw keys. |
| 05 — Types and API contracts | **PASS** | Frontend contracts and Node 22 TypeScript check pass. |
| 06 — Backend foundation | **PASS** | NestJS modular monolith, PostgreSQL integration, configuration, and Node 22 build/typecheck pass; 12 migration entries are present in the isolated application clone. |
| 07 — Identity and access | **PASS** | Node 22 backend E2E: 2 suites / 44 tests; session, role, and negative authorization cases pass. |
| 08 — Academic structure | **BLOCKED** | Catalog foundations exist; institutional hierarchy, program semantics, and approved scoped role-permission provisioning are not complete. |
| 09 — Admissions | **PASS** | Policy-neutral submission/decision persistence was verified in the isolated complete-academic workflow; production activation remains default-off. |
| 10 — Student records | **BLOCKED** | Placement/profile foundations exist; approved GPA, standing, and official transcript rules are absent. |
| 11 — Registration | **BLOCKED** | Sections, assignments, enrollment/cancellation, and capacity checks have isolated coverage; prerequisite, credit-load, and scheduling policies are not approved. |
| 12 — Courses and learning | **BLOCKED** | The requested text-lesson publish/progress lifecycle passes. Private lesson video/document delivery and the broader media requirement remain unavailable. |
| 13 — Attendance | **BLOCKED** | Scoped recording foundations exist; absence quotas and warning rules require institutional policy and broader acceptance. |
| 14 — Assessments | **PASS** | Isolated server-authoritative attempts, timers, answer handling, grading, and publication have prior browser/database evidence and current backend test coverage; feature remains default-off. |
| 15 — Exam monitoring | **BLOCKED** | Consent, signaling, TURN, and human-review evidence were verified locally; physical-camera/public-network/TLS acceptance and identity-review operations remain external. |
| 16 — Assignments | **PASS** | Private assignment transfer and grading were verified against isolated RustFS/PostgreSQL; feature remains default-off. |
| 17 — Gradebook | **BLOCKED** | Assessment grading/publication exists; grade weights and distributions require institutional approval. |
| 18 — Appeals and violations | **PASS** | Scoped review workflows have isolated persistence and authorization evidence; feature remains default-off. |
| 19 — Finance | **BLOCKED** | Append-only ledger/balance foundation exists; fee formulas, invoices, waivers, and payment-provider rules are not approved. |
| 20 — Graduation project and field training | **BLOCKED** | Project/milestone and field-training persistence exists; supervisor and institutional evaluation policies remain incomplete. |
| 21 — Graduation | **BLOCKED** | Clearance/conferral foundations exist; degree-audit and credential rules require approval. |
| 22 — Official documents | **BLOCKED** | Request/verification foundations exist; official templates, signing authority, and full private document delivery are not accepted. |
| 23 — Communication | **BLOCKED** | Direct messaging persists; announcements and discussion-board workflows remain incomplete. |
| 24 — Digital library | **BLOCKED** | Resource/reservation foundations exist; repository coverage and search/indexing are incomplete. |
| 25 — Notifications and calendar | **BLOCKED** | In-app notification/calendar foundations exist; production dispatch and external calendar integration are not configured. |
| 26 — Support, complaints, and surveys | **BLOCKED** | Ticket/comment and survey-response foundations exist; escalation, anonymity, and analytics requirements remain incomplete. |
| 27 — Alumni | **BLOCKED** | Alumni profile/directory persistence exists; eligibility, events, and broader network workflows remain incomplete. |
| 28 — Reporting | **BLOCKED** | Policy-neutral summary foundations exist; institutional KPI definitions and complete reporting/export workflows are not approved. |
| 29 — Operations and security | **BLOCKED** | Health, audit, session, Redis, storage, and trace foundations exist; production backup/DR, RLS, and role-permission operations are not approved. |
| 30 — Performance, accessibility, responsive QA, i18n | **BLOCKED** | Node 22 checks and 20 targeted Chromium viewport cases pass with no overflow, unnamed controls, or page errors. Full WCAG expert, screen-reader, load, and physical-device audits remain outstanding. |
| 31 — UAT and production readiness | **BLOCKED** | Instructor-to-student learning and negative access checks pass in isolation. Full role lifecycle UAT, production authorization, deployment, and sign-off are not complete or authorized. |

## Final validation

| Check | Result |
|---|---|
| Frontend tests | **PASS** — 20 files, 72 tests |
| Frontend typecheck/lint | **PASS** — `npm run lint` |
| Frontend production build | **PASS** — existing >500 kB chunk advisory remains |
| Backend tests | **PASS** — 52 suites, 360 tests, including 5 isolated PostgreSQL integration tests |
| Backend E2E | **PASS** — 2 suites, 44 tests |
| Backend typecheck/lint | **PASS** — `npm run lint` |
| Backend production build | **PASS** — `npm run build` |
| Browser persistence and authorization | **PASS** — save, refresh, logout/login; non-enrolled and instructor-only requests return 403 |
| Responsive/accessibility spot checks | **PASS** — 360, 390, 768, 1280, and 1920 px for instructor dashboard/content builder and student lesson in English/Arabic; one `h1`, named controls, correct direction, no horizontal overflow or page errors |
| Database integrity | **PASS** — 12 migration entries; published lesson/progress relationship valid; no duplicate progress key |
| `git diff --check` | **PASS** after source and documentation updates |

The first fully concurrent backend run hit the existing 5-second Argon2 test timeout under CPU contention. The isolated Argon2 suite passed, and the complete backend suite was rerun serially on Node 22 with all 360 tests passing. Tests were not weakened.

## Stabilization changes

- Replaced the instructor content-builder shell with assigned-section/module/lesson APIs and bilingual draft/publish text-lesson controls; added scoped backend reads and authorization tests.
- Corrected 73 admin/instructor status translation lookups to use the `views` dictionary namespace and added Arabic/English regression tests.
- Added a localized accessible name to the mobile language-switch button, with regression coverage.
- Student course and lesson content remain enrollment-scoped; progress and publication remain server-authoritative.

## 2026-12-02 continuation verification

- Current baseline: frontend 20 test files / 72 tests pass; frontend typecheck and production build pass.
- Backend baseline: 50 suites / 355 tests pass; 2 PostgreSQL integration suites / 5 tests remain environment-gated and are skipped without an isolated database URL.
- Backend E2E: 2 suites / 44 tests pass.
- Backend typecheck and production build pass.
- The loopback isolated PostgreSQL 55432, Redis 6379, Mailpit 8025, RustFS 59000, frontend 3000, and backend 4000 services are currently unavailable; no containers or locally recoverable container images are present.
- Added isolated-only custom-format backup and authorized restore tooling. Both scripts reject non-loopback hosts, ports other than 55432, unapproved database names, production/staging environments, and restores without explicit `NABA_RESTORE_AUTHORIZED=true`.

## Remaining release blockers

- Approval and provisioning for institutional hierarchy, scoped permissions, prerequisites, grading/GPA, fee, degree-audit, certificate, attendance, and academic-integrity policies.
- Private lesson video/document delivery; incomplete announcements/discussions, repository/search, and some reporting/helpdesk/alumni workflows.
- Full accessibility/performance/load and all-role UAT; expert WCAG and physical-device verification.
- Production email/storage/Redis/media/TURN/TLS and disaster-recovery approvals.
- Production feature activation, migrations, deployment, and sign-off are explicitly not authorized.

## 2026-12-06 live restoration and acceptance rerun

- Node.js 22.23.5, PostgreSQL 16, Redis 7, Mailpit, RustFS 1.0.7, Coturn 4.6.3, frontend 3000, and backend 4000 are restored in loopback-only development mode.
- Existing data was restored from the repository custom-format backups: 12 migrations, 60 public tables, 2 learning lessons, and 1 completed 100% progress row.
- Chromium passed student, instructor, department, and administrator dashboard routes.
- Chromium passed lesson publication visibility, refresh persistence, logout/re-login persistence, and 360/390/768/1280/1920 px viewport checks.
- Chromium passed 403 negative checks for an un-enrolled section and student access to instructor lesson management.
- Backend health reports PostgreSQL `up`, Redis `up`, and storage `up`.
- Isolated PostgreSQL migration and academic operations suites pass 5/5 under Node 22.23.5.
- Production migration, feature activation, institutional policy approval, public media infrastructure, and production sign-off remain blocked.

## 2026-12-06 requirement audit implementation continuation

- Route-level generic placeholders were replaced with existing purpose-built portal views.
- Server-backed attendance reads were added for students and assigned instructors.
- Academic advising submissions create authoritative support tickets.
- Transcript and grade surfaces consume live GPA and published grade APIs.
- Instructor department-scoped office-hours events use existing calendar persistence.
- Targeted frontend tests, backend workflow specs, live API checks, and 15-route Chromium checks passed.
- Remaining Stage 08/10/13/17/19–23/28/30/31 gaps remain policy-, external-infrastructure-, or production-authorization-blocked.
