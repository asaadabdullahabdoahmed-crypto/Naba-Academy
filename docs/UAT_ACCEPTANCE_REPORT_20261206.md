# Naba Academy UAT Acceptance Report

Date: 2026-12-06

## UAT environment

- Preview: `http://127.0.0.1:3000`
- Backend: `http://127.0.0.1:4000`
- Node.js: `22.23.5`
- PostgreSQL: isolated loopback `naba-academic-pg16`, port `55432`
- Redis: isolated loopback port `6379`
- Mailpit: isolated loopback port `1025` / UI `8025`
- RustFS: isolated loopback port `59000`
- Coturn: isolated loopback port `3478`

Development accounts are for isolated UAT only; provide passwords through local secret configuration.

| Account | Role |
|---|---|
| `student@naba.test` | Student |
| `instructor@naba.test` | Instructor |
| `proctor@naba.test` | Department head / instructor |
| `admin@naba.test` | System administrator |

## Execution summary

The comprehensive Chromium UAT pass covered 75 portal route surfaces across student, instructor, department/proctor, and administrator portals. It covered desktop and 360 px, 390 px, 1280 px, and 1920 px checks, RTL Arabic attendance, server-progress persistence, office-hours authorization, and control names.

The broad pass found only one unresolved control-name defect after accessibility fixes. A targeted Chromium rerun of the instructor assignments route passed with:

- Page heading present
- No horizontal overflow
- Zero unnamed form controls

Temporary office-hours browser/API records were removed after verification.

## Passed workflows

| Workflow | Result | Evidence |
|---|---|---|
| Student login and role dashboard | PASS | Server session and canonical student dashboard verified |
| Instructor login and role dashboard | PASS | Server session and canonical instructor dashboard verified |
| Department/proctor login | PASS | Department dashboard and proctor route verified |
| Administrator login and dashboard | PASS | Server session and canonical administrator dashboard verified |
| Student course lesson persistence | PASS | Published lesson returned 100% after refresh/re-login |
| Un-enrolled section denial | PASS | HTTP 403 |
| Student-to-instructor management denial | PASS | HTTP 403 |
| Student attendance | PASS | Live server-backed attendance list and no fabricated values |
| Student academic advising | PASS | Server-persisted helpdesk ticket |
| Student transcript/grades | PASS | Live GPA where approved and published examination grades |
| Instructor attendance | PASS | Assigned-section session read and session creation UI |
| Instructor office-hours authorization | PASS | Valid department scope accepted; cross-department scope denied HTTP 403 |
| Office-hours UI | PASS | Browser form interaction persisted a temporary slot, then test data was removed |
| Arabic RTL attendance | PASS | `lang=ar`, `dir=rtl`, no overflow |
| Portal route breadth | PASS | 75 route surfaces showed headings and no horizontal overflow except fixes completed during UAT |
| Control naming | PASS | Targeted control-name audit passed after fixes |

## Stage 01–31 UAT matrix

| Stage | UAT status | Disposition |
|---|---|---|
| 01–07 | PASS | Core technical, routing, i18n, type, backend, identity, and authorization foundations verified |
| 08 Academic structure | FAILED locally | Catalog exists, but institutional hierarchy and study-plan semantics have no approved institutional policy |
| 09 Admissions | PASS locally | Public submission/status and isolated application/decision persistence verified |
| 10 Student records | EXTERNALLY BLOCKED | GPA foundation exists, but approved standing/transcript rules and official issuance are unresolved |
| 11 Registration | PASS locally | Section, enrollment, capacity, cancellation, and concurrency behavior verified |
| 12 Learning | PASS locally | Bilingual lesson publish/progress and 100% persistence verified |
| 13 Attendance | PASS locally | Scoped attendance session/record read and write workflows verified |
| 14 Assessments | PASS locally | Timers, attempts, answers, grading, and publication verified |
| 15 Exam monitoring | EXTERNALLY BLOCKED | Local signaling/TURN/human review pass; physical identity/public TLS/public NAT remain external |
| 16 Assignments | PASS locally | Private upload/download and grading behavior verified |
| 17 Gradebook | EXTERNALLY BLOCKED | Grade weights and distributions require institutional approval |
| 18 Appeals/violations | PASS locally | Scoped submission and review workflows verified |
| 19 Finance | EXTERNALLY BLOCKED | Ledger foundation passes; fee formulas, provider, and accounting policy remain external |
| 20 Project/field training | FAILED locally | Persistence exists, but supervisor/evaluation/placement workflow acceptance remains incomplete |
| 21 Graduation | EXTERNALLY BLOCKED | Clearance/conferral exists; degree-audit/credential policy remains unresolved |
| 22 Official documents | EXTERNALLY BLOCKED | Request/verification exists; templates, signing authority, and certificate rendering remain external |
| 23 Communication | PARTIAL | Direct messaging and announcements are implemented; discussion-board and production communication acceptance remain incomplete |
| 24 Library | PARTIAL | Resource/reservation persists; repository coverage/search indexing remain incomplete |
| 25 Notifications/calendar | PASS locally | Persistent notifications/calendar pass; external push/calendar production providers remain blocked |
| 26 Support/surveys | PASS locally | Ticket/comment and survey persistence pass; escalation/anonymity/analytics policy remains open |
| 27 Alumni | FAILED locally | Profile/directory foundations exist, but complete eligibility, events, jobs, and network workflows remain incomplete |
| 28 Reporting | EXTERNALLY BLOCKED | Policy-neutral summary exists; approved KPIs and exports remain unresolved |
| 29 Operations/security | PASS locally | Health, audit, sessions, Redis, storage, RBAC, and backup tooling pass isolated verification |
| 30 Accessibility/responsive | PARTIAL | Responsive and control-name spot checks pass; expert WCAG, screen-reader, full load, and physical-device audits remain blocked |
| 31 Production UAT | EXTERNALLY BLOCKED | Isolated role UAT passes; production authorization, deployment, DR, and sign-off remain unauthorized |

## Genuine defects found and resolved

- Office-hours calendar scope allowed null department scopes and cross-department scopes. Fixed to require exact department scope.
- Several form controls lacked explicit accessible names. Added localized `aria-label` values.
- The assignment due-date/title fields lacked accessible names. Fixed and verified.

## Final UAT verdict

**Isolated UAT: PASS for feasible implemented software.**

**Production readiness: BLOCKED**, limited to unapproved institutional policies, external infrastructure, official document policy, expert accessibility/load evidence, and production authorization/sign-off.
