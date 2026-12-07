# Assessment and Examination Implementation Checkpoint

## Current state

- Recovery stopped after Steps 01-07 and completed Batch 3 academic operations.
- Assessment foundation added behind the default-off `ASSESSMENTS_ENABLED` feature flag.
- PostgreSQL entities and an additive migration cover examinations, questions, attempts, answers, and proctor events.
- Server APIs enforce session/student roles, active account status, section enrollment, schedule windows, attempt limits, and server timers.
- Question payloads exclude correct answers.
- Objective answers receive server-side grading; short answers remain awaiting manual grading.
- Browser pre-check uses actual `getUserMedia()` device availability and network status; it does not simulate identity verification.
- Visibility changes are persisted as proctor events for authorized human review, not as automatic cheating decisions.

## Not yet completed

- Instructor examination creation and question-bank management endpoints.
- Grade approval, result publication, appeals, violation review, and audit workflows.
- Authorized identity verification infrastructure.
- Full proctor dashboard and retention enforcement.
- Student exam schedule API-backed list and pre-check API integration.
- Production migration execution and feature activation.

## Academic workflow continuation

- Additive workflow migration foundation covers assignments/submissions, attendance, grade appeals, and integrity violations.
- Default-off `ACADEMIC_WORKFLOWS_ENABLED` feature gate added.
- Student assignment submission and appeal routes are connected to form surfaces.
- Instructor attendance session and proctor-monitoring surfaces are connected.
- Assignment and attendance records remain private and scoped to active section/enrollment assignments.

## Verified continuation batch

- Frontend typecheck and production build pass.
- Frontend tests remain: 15 suites / 58 tests.
- Backend typecheck and production build pass.
- Backend tests: 48 suites passed / 340 tests passed; 2 PostgreSQL integration suites remain intentionally skipped.

## Isolated integration checkpoint — 2026-11-30

- PostgreSQL 16 container: `naba-academic-pg16`, loopback port `55432`.
- Isolated application database: `naba_academy_isolated`.
- Isolated migration test database: `naba_academic_test`.
- Isolated operations test database: `naba_academic_operations_test`.
- All 8 migrations are applied to the isolated application database.
- The five formerly skipped database integration tests are active and pass: 4 migration tests and 1 operations-concurrency test.
- Full backend suite: 50 suites / 345 tests passed.
- Frontend suite: 15 suites / 58 tests passed.
- Isolated feature gates were enabled for the development process only:
  - `ASSESSMENTS_ENABLED=true`
  - `ACADEMIC_WORKFLOWS_ENABLED=true`
  - `ACADEMIC_OPERATIONS_ENABLED=true`
- Local preview: frontend `http://127.0.0.1:3000`, backend `http://127.0.0.1:4000`.
- No production database, migration, deployment, or remote branch operation was performed.

## Privacy and monitoring controls

- Examination start requires explicit consent and a consent version.
- Camera, microphone, and network readiness must be supplied by the browser check.
- Identity review remains separate, human-authorized, and starts in `pending`.
- Visibility, fullscreen, and connection events are persisted for authorized review.
- Proctor events receive a 30-day retention date and a system-admin purge endpoint.
- Browser events and AI predictions are never classified as cheating by the backend.

## Isolated demo preview

- Cloud Shell preview host: `https://3000-cs-706238679993-default.cs-europe-west1-xedi.cloudshell.dev`
- Direct local frontend: `http://127.0.0.1:3000`
- Direct local backend/health: `http://127.0.0.1:4000/health`
- Isolated UAT credentials are supplied through local secret configuration and are not stored here.
- Student: `student@naba.test`
- Instructor: `instructor@naba.test`
- Proctor: `proctor@naba.test`
- Administrator: `admin@naba.test`

Demo records include one CS101 section, one student enrollment, one examination with objective and manual questions, one assignment, one attendance session, one appeal, and one violation record.

Verified browser/proxy workflow evidence:
- Login and `/auth/me` pass for all four accounts through the port-3000 proxy.
- Examination list, consented start, answer saving, submission, manual grading, approval, and publication pass.
- Proctor-event persistence and human review pass; events receive 30-day retention and are not classified automatically.
- Assignment submission and instructor grading pass.
- Attendance recording passes as an idempotent update.
- Appeal and integrity-violation review pass for an administrator.

## Cloud Shell blank-page fix — 2026-11-30

- Root cause reproduced: Vite returned `403 Blocked request. This host is not allowed` for the Cloud Shell preview hostname, so `index.html` and the application modules never reached the browser.
- Vite now adds only the current `3000-${WEB_HOST}` preview host to `server.allowedHosts`; no wildcard host allowance was introduced.
- The development API proxy rewrites browser `Origin` to the configured local origin, allowing the backend's strict CORS allowlist to remain unchanged while requests traverse the Cloud Shell proxy.
- Added a bilingual startup fallback, a React render error boundary with reload action, and a favicon to avoid the missing-icon request.
- Rechecked the Cloud Shell `Host` request: Vite now returns `200` for the page and favicon. An external-preview-origin login/session/`/auth/me`/logout round trip through the local proxy returned `200` at every authenticated step.
- Playwright Chromium with a Pixel 7 / Android 14 mobile profile rendered the Arabic login and student dashboard. All four demonstration accounts reached their role dashboards; no uncaught JavaScript errors or missing frontend assets were observed.
- Frontend typecheck, production build, and all 58 frontend tests pass. Both local preview servers remain running on ports 3000 and 4000.
- Screenshots are saved outside the repository at `~/.copilot/session-state/85c85900-365d-4de9-82dc-4c25f76a5caf/files/naba-login-mobile.png` and `naba-student-dashboard-mobile.png`.
- The external preview remains protected by Google Cloud Shell authentication; this workspace's unauthenticated browser/curl session is redirected to Google sign-in. The preview host and external-Origin proxy behavior were verified locally without bypassing that access control.
- Repeated QA exhausted the isolated backend's 15-per-15-minute in-memory login limiter while Redis was unavailable. The backend alone was restarted to clear the transient counter; no database or preview configuration was changed, and all four demo dashboard logins were reverified afterward.

## Verification

Run:

```sh
npm run lint
npm test
npm run build
npm --prefix backend run lint
npm --prefix backend test -- --runInBand
npm --prefix backend run build
```

## Continuation checkpoint — 2026-12-01

- Added real student and instructor examination list/detail API connections and question-bank repository listing.
- Corrected the exam UI pre-check so human identity review is not falsely represented as automatically completed.
- Hardened examination submission and answer persistence: server expiry is enforced before answer changes, duplicate answers use a stable upsert path, and concurrent answer/active-attempt conflicts are recovered where a unique row already exists.
- Added additive migration `1793740000000-HardenAssessmentConcurrency.ts` for a partial unique index that permits only one active attempt per student/examination.
- Added student appeal history API/reader and connected it to the student appeals UI.
- Preserved proctor events as human-review evidence; no AI or automatic cheating classification was added.
- Browser automation and live database acceptance remain blocked in this run because no Docker/isolated PostgreSQL service or browser session was available. No production database or migration was accessed.

## Verified continuation checkpoint — 2026-12-01 10:58 UTC

- Recreated isolated PostgreSQL 16 container `naba-academic-pg16` on loopback `127.0.0.1:55432`.
- Applied all 9 migrations to `naba_academy_isolated`; migration ledger verified by `migration:show`.
- Ran isolated migration integration suite: 1 suite / 4 tests passed.
- Ran isolated academic operations concurrency suite: 1 suite / 1 test passed.
- Started local backend with all academic feature gates enabled only against the isolated database.
- Started local frontend preview and completed Playwright Chromium login and published-grade verification.
- Created and scheduled a real examination in PostgreSQL.
- Student readiness, consent, attempt initialization, answer persistence, proctor event persistence, submission, manual grading, approval, publication, and published-result retrieval passed through live HTTP APIs.
- Student appeal submission and authorized administrator resolution passed against PostgreSQL.
- Negative authorization check confirmed a student cannot approve an examination attempt (`403 Forbidden`).
- Human proctor-event review was verified as a dismiss decision with review actor and notes; no misconduct conclusion was inferred.
- Isolated database evidence: 9 migrations, 2 examinations, 3 attempts, 6 answers, 1 proctor event, and 1 resolved appeal were persisted.
- External SMTP/Resend/S3/Redis remain unavailable or optional and are not claimed as verified integrations.

## Real proctoring and infrastructure verification — 2026-12-01

- Added real `getUserMedia()` preview streams to the student pre-check and examination attempt surfaces.
- Added WebRTC peer transport for authorized student/proctor examination rooms.
- Added session-bound, 30-second signaling tickets and a WebSocket relay with student ownership and assigned-instructor checks.
- Added reconnection handling, peer connection status, track-termination events, and explicit media permission revocation recording.
- Verified student and proctor room joins and WebRTC signal relay through the isolated WebSocket server.
- Verified live fake-device video/audio streams through Chromium for the pre-check and examination attempt surfaces.
- Fixed active-attempt reconnect behavior so a student reconnects to the existing attempt without violating the maximum-attempt limit.
- Browser answer persistence and submission completed against the isolated active examination attempt.
- Verified the proctor monitoring route and persisted human-review event visibility in Chromium.
- Redis is live and healthy in the isolated development environment on loopback port 6379.
- Mailpit is live and healthy for SMTP verification on loopback port 1025; a real password-reset message was received.
- MinIO/S3 credentials and a verified S3-compatible container were unavailable; S3 remains unconfigured and external provisioning is a genuine blocker.
- External TURN/STUN policy approval and production TLS/WebSocket/public signaling deployment remain infrastructure decisions.

## Local storage and TURN verification — 2026-12-01

- Replaced the unavailable MinIO container/archive with open-source RustFS 1.0.7 as an isolated S3-compatible service on loopback port 59000.
- Verified private bucket creation and put/get/head/delete operations through AWS SDK.
- Verified assignment signed upload, database submission, signed download, and downloaded file bytes.
- Backend health reports PostgreSQL `up`, Redis `up`, and object storage `up`.
- Coturn 4.6.3 is running on loopback port 3478 with UDP/TCP relay ports 49160–49200.
- An authenticated coturn relay smoke test passed 12 send/receive packets with 0 packet loss.
- The signaling-ticket endpoint now returns ephemeral TURN username/credential and TURN UDP/TCP URLs.
- Separate Chromium contexts loaded fake student/proctor media and the proctor event review surface, but a verified WebRTC `connected` state was not claimed; only synthetic test media was used.

## 2026-12-01 release-candidate verification

- Node 22.23.5 backend validation passed: 52 suites / 360 tests, including 5 isolated PostgreSQL integration tests; backend E2E passed 2 suites / 44 tests. Backend typecheck and build passed.
- Assessment/examination feature activation remains default-off. Existing local fake-media evidence is not physical-camera identity verification; public TURN/TLS deployment and production authorization remain separate blockers.
- The current Stage 01–31 acceptance matrix and learning browser evidence are in `FINAL_ACCEPTANCE_REPORT_20261201.md`.
