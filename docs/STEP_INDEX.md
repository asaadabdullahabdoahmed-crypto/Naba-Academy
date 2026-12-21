# NABA ACADEMY — STEP INDEX & ROADMAP MATRIX

| Step | Title | Status | Depends On | Primary Deliverable |
| :--- | :--- | :---: | :--- | :--- |
| **01** | Technical Audit | `COMPLETE` | Initial Codebase | Baseline architectural and technical evaluation |
| **02** | Routing Repair and V1 Scope Cleanup | `COMPLETE` | STEP 01 | Broken routes fixed, v1 non-goal routes removed |
| **03** | UI Feedback and Mobile Foundation | `COMPLETE` | STEP 02 | Toast and Confirmation Dialog systems; native alert elimination |
| **04** | Centralized Internationalization | `COMPLETE` | STEP 03 | Complete i18n migration across all portals, views & shared components |
| **05A** | Shared Frontend Type Foundation | `COMPLETE` | STEP 04 | Unified domain interfaces, API response envelopes, and models in `src/types/` |
| **05B** | Public/Auth/Student Type Migration | `COMPLETE` | STEP 05A | Type-safe state integration for Public, Auth, and Student views |
| **05C** | Instructor/Department/Admin/Alumni Type Migration | `COMPLETE` | STEP 05B | Type-safe state integration for Faculty, Department, Admin, and Alumni views |
| **05D** | API Contracts and Final Type Audit | `COMPLETE` | STEP 05C | Strongly-typed API transport contracts layer under `src/contracts/`, zero-`any` audit |
| **06A** | NestJS Backend Skeleton | `COMPLETE` | STEP 05D | Modular monolith backend scaffold, health module, global pipes, filters, CORS under `backend/` |
| **06B** | Backend Configuration, Security & Observability | `COMPLETE` | STEP 06A | Environment configuration validation, security headers, logging & trace foundation |
| **06C** | PostgreSQL Persistence Foundation | `COMPLETE` | STEP 06B | PostgreSQL schema provisioning, TypeORM Data Mapper foundation, initial migration scripts |
| **06D** | Redis / Worker / Object Storage Foundation | `COMPLETE` | STEP 06C | Redis client, BullMQ job queue module, standalone worker process, S3-compatible private object storage adapter |
| **06E** | Backend Foundation Final Gate | `COMPLETE` | STEP 06D | End-to-end backend foundation verification, health anti-leakage audit, security and build gates |
| **06** | Backend Foundation | `COMPLETE` | STEP 05D | Modular monolith backend scaffold, database foundation, storage, worker foundation |
| **07A** | Identity Persistence Foundation | `COMPLETE` | STEP 06 | User, Role, Permission entities, RolePermission, UserRole, IdentityModule, initial migration |
| **07B** | Registration & Verification Services | `COMPLETE` | STEP 07A | Argon2 password hashing, secure token service, email sender, registration & verification logic |
| **07C** | Login, Session & Cookie Transport | `COMPLETE` | STEP 07B | Session management, HTTP-only cookie transport, CSRF protection, login & logout endpoints (07C-1: COMPLETE, 07C-2: COMPLETE, 07C-3: COMPLETE) |
| **07D** | Password Reset Workflows | `COMPLETE` | STEP 07C | Forgot password token generation, secure reset flows, session revocation, and email notifications |
| **07E** | Identity E2E & Security Hardening | `COMPLETE` | STEP 07D | Comprehensive backend E2E auth security suite, brute-force throttling, security regression gates |
| **07F** | Frontend Auth Integration | `COMPLETE` | STEP 07E | Wire frontend views to real backend endpoints and restrict portal routes by canonical role; backend domain RBAC remains required |
| **08** | Academic Structure Backend | `PARTIAL` | STEP 07 | Provisional catalog, terms, offerings and hierarchy entities/API; institutional hierarchy and curriculum policies pending. |
| **09** | Admissions | `IMPLEMENTED IN ISOLATION` | STEP 08 | Submission and decision lifecycle behind COMPLETE_ACADEMIC_ENABLED; live isolated persistence verified. |
| **10** | Student Records | `PARTIAL` | STEP 09 | Placement/profile/historical placement implemented; GPA, standings and official transcript calculation pending approved policy. |
| **11** | Registration | `IMPLEMENTED IN ISOLATION` | STEP 10 | Sections, assignments, enrollment/cancellation and capacity locking verified behind ACADEMIC_OPERATIONS_ENABLED. |
| **12** | Learning | `PARTIAL` | STEP 11 | Published modules/lessons and server-recorded progress exist behind the complete-academic gate; private video/document delivery remains unavailable. |
| **12A** | Learning Content & Progress | `IMPLEMENTED IN ISOLATION` | STEP 12 | Instructor-created bilingual text lesson publication and active-enrollment-scoped student completion were browser-verified, including refresh and logout/re-login persistence. Private lesson video/document delivery remains unavailable. |
| **13** | Attendance | `IMPLEMENTED IN ISOLATION` | STEP 12 | Scoped attendance sessions and records behind ACADEMIC_WORKFLOWS_ENABLED. |
| **14** | Assessments | `IMPLEMENTED IN ISOLATION` | STEP 13 | Timed attempts, question banks, server grading and publication verified behind ASSESSMENTS_ENABLED. |
| **15** | Exam Monitoring | `IMPLEMENTED IN ISOLATION` | STEP 14 | Consent, events, signed signaling tickets, TURN and human review; public physical verification remains external. |
| **16** | Assignments | `IMPLEMENTED IN ISOLATION` | STEP 12 | Private submissions, RustFS presigned transfer and instructor grading verified behind academic workflow gates. |
| **17** | Gradebook | `PARTIAL` | STEP 14, 16 | Assessment/attempt grading and publication exist; configurable gradebook weights and distributions pending policy. |
| **18** | Appeals & Violations | `IMPLEMENTED IN ISOLATION` | STEP 17 | Appeal/violation submission, department-scoped case listing and human review APIs behind ACADEMIC_WORKFLOWS_ENABLED; no browser/AI signal is a misconduct finding. |
| **19** | Finance | `IMPLEMENTED IN ISOLATION` | STEP 11 | Append-only ledger, balance and posting APIs behind COMPLETE_ACADEMIC_ENABLED; fee policy/provider remain external. |
| **20** | Graduation Project & Field Training | `PARTIAL` | STEP 10 | Project submission, configurable milestones and field-training workflows exist; institutional evaluation policy remains unapproved. |
| **20A** | Graduation Project & Field Training | `IMPLEMENTED IN ISOLATION` | STEP 20 | Project submission, milestones, field-training records and progress persistence implemented; institutional milestone policy remains configurable. |
| **21** | Graduation | `IMPLEMENTED IN ISOLATION` | STEP 20 | Configurable clearance submission and conferral state; degree-audit rules remain policy-dependent. |
| **22** | Documents | `IMPLEMENTED IN ISOLATION` | STEP 10, 21 | Document request/verification and private storage workflow; official templates/signing remain external. |
| **23** | Communication | `IMPLEMENTED IN ISOLATION` | STEP 07 | Direct user messaging behind COMPLETE_ACADEMIC_ENABLED; announcements/discussion boards remain. |
| **24** | Library | `PARTIAL / IMPLEMENTED IN ISOLATION` | STEP 08 | Bounded student title/ISBN search, transactional reservation, reservation history, and system-admin catalog metadata management exist behind COMPLETE_ACADEMIC_ENABLED; digital delivery and broader circulation workflows remain incomplete. |
| **25** | Notifications & Calendar | `IMPLEMENTED IN ISOLATION` | STEP 23 | Pending/delivered notifications and published calendar feed are implemented; production dispatch and external calendar integration are not configured. |
| **25A** | Notifications & Calendar | `IMPLEMENTED IN ISOLATION` | STEP 25 | Pending/delivered notification dispatch and published calendar feed verified. |
| **26** | Support, Complaints & Surveys | `IMPLEMENTED IN ISOLATION` | STEP 07 | Survey responses and helpdesk ticket/comment persistence exist; institutional reporting and escalation policy remain open. |
| **26A** | Helpdesk Support | `IMPLEMENTED IN ISOLATION` | STEP 26 | Helpdesk ticket/comment persistence and role-gated update foundations verified. |
| **27** | Alumni | `IMPLEMENTED IN ISOLATION` | STEP 21 | Alumni profile, visibility-controlled directory and employment data persist; graduate eligibility still depends on approved lifecycle data. |
| **27A** | Alumni Directory & Employment | `IMPLEMENTED IN ISOLATION` | STEP 27 | Visible directory and employment profile persistence verified. |
| **28** | Reporting | `IMPLEMENTED IN ISOLATION` | STEP 10, 19 | Policy-neutral institutional summary endpoint behind COMPLETE_ACADEMIC_ENABLED. |
| **29** | Operations & Security | `PARTIAL` | STEP 07, 28 | Health, sessions, Redis, storage, tracing and audit foundations; production backup/RLS/DR need approval. |
| **30** | Performance, Accessibility, Responsive QA, i18n Regression | `BLOCKED` | STEP 29 | Node 22: frontend 20 files/72 tests, backend 52 suites/360 tests, 5 isolated PostgreSQL integration tests, and 44 backend E2E tests pass. Twenty targeted bilingual Chromium viewport cases pass; expert WCAG, screen-reader, physical-device, and load verification remain. |
| **31** | UAT & Production Readiness | `BLOCKED` | STEP 30 | Isolated 12-migration database and the instructor-to-student learning lifecycle pass. Full role lifecycle UAT, policy approval, production authorization, and sign-off remain outstanding. |

The current requirement-by-requirement Stage 01–31 PASS/BLOCKED matrix is authoritative in `FINAL_ACCEPTANCE_REPORT_20261201.md`.

### 2026-12-06 implementation audit continuation

- Student attendance read APIs and instructor/ student data views implemented and verified.
- Academic advising consultation submits an authoritative support ticket.
- Transcript/grades use live GPA data and server-authoritative published grades.
- Instructor office-hours use department-scoped calendar-event persistence.
- Previously dead-end route families now reuse purpose-built portal views.
- Remaining policy and external-production gaps stay BLOCKED and are not represented as implemented.

### 2026-12-20 functional workflow continuation

- Connected protected administrative account/role, admissions, finance, library catalog, support, audit, and reporting workflows; connected student notifications and library reservation history; connected alumni profile and directory persistence.
- Verification: frontend 35 files / 90 tests; backend 62 suites / 448 tests, including all 5 isolated PostgreSQL integration tests; backend E2E 2 suites / 44 tests; frontend/backend typechecks and production builds passed.
- All new academic operations remain feature-gated. Policy-dependent features and external integrations remain blocked; no live database or deployment was accessed.
- Continued audit connected protected user and role administration, administrative admissions decisions, finance ledger operations, support-ticket updates, operational reporting counts, accurate audit-event browsing, and student notification read acknowledgements. Existing default-off feature gates and domain permissions remain in force.
