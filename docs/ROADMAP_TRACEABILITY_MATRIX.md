# Naba Academy Stage 08–31 Traceability Matrix

Status values:

- **PASS**: implementation and local evidence are verified.
- **IMPLEMENTED**: code and persistence exist; full institutional or production acceptance remains pending.
- **BLOCKED**: institutional policy or external infrastructure prevents full acceptance.
- **PARTIAL**: technically feasible implementation exists, but broader approved scope remains incomplete.

| Stage | Status | Evidence |
|---|---|---|
| 08 Academic Structure | PARTIAL | Catalog, terms, offerings, sections, and scoped role checks exist; institutional hierarchy and major/study-plan semantics remain approval-required. |
| 09 Admissions | IMPLEMENTED | Isolated application/decision persistence and role guards are implemented. |
| 10 Student Records | BLOCKED | Placement/profile foundations exist; approved GPA, standing, and official transcript rules are unresolved. |
| 11 Registration | PASS | Section, enrollment, capacity, cancellation, and concurrency behavior have isolated integration coverage. |
| 12 Learning | PASS | Published bilingual text lessons and server-persisted progress pass isolated browser acceptance. |
| 13 Attendance | IMPLEMENTED | Session and attendance records exist behind the academic workflow gate. |
| 14 Assessments | PASS | Timers, answers, grading, approval, and publication have server-authoritative implementation and tests. |
| 15 Exam Monitoring | BLOCKED | Local consent, signaling, Coturn, and human review pass; physical-camera and public-network/TLS verification remain external. |
| 16 Assignments | PASS | Private assignment upload/download and grading are verified in isolation. |
| 17 Gradebook | BLOCKED | Assessment scoring exists; institutional weights and distribution rules are unapproved. |
| 18 Appeals and Violations | PASS | Isolated persistence and role review workflows exist. |
| 19 Finance | PARTIAL | Append-only ledger and balance foundation exist; fees, invoices, waivers, and payment-provider policy remain unresolved. |
| 20 Graduation Project/Field Training | PARTIAL | Project, milestone, and field-training persistence exists; institutional evaluation policy remains open. |
| 21 Graduation | BLOCKED | Clearance and conferral states exist; degree-audit and credential policy remain unapproved. |
| 22 Documents | BLOCKED | Request/verification and private storage exist; official templates and signing authority are unresolved. |
| 23 Communication | PARTIAL | Direct messaging exists; announcements and discussion boards remain incomplete. |
| 24 Library | IMPLEMENTED | Resource and reservation persistence exist; repository/search coverage remains scoped. |
| 25 Notifications/Calendar | IMPLEMENTED | Persistent notification and calendar foundations exist; external dispatch/calendar integration remains blocked. |
| 26 Support/Complaints/Surveys | IMPLEMENTED | Ticket/comments and survey responses persist; escalation/anonymity/analytics policy remains open. |
| 27 Alumni | IMPLEMENTED | Profile, directory, and employment status foundations exist. |
| 28 Reporting | PARTIAL | Policy-neutral summary reporting exists; approved KPI formulas and complete exports remain unresolved. |
| 29 Operations/Security | IMPLEMENTED | Health, tracing, RBAC, Redis, storage, sessions, and audit foundations pass local verification; production backup/DR/RLS remains blocked. |
| 30 QA/Accessibility/Responsive | PASS locally | 72 frontend tests, 355 backend unit tests, 44 E2E tests, focused responsive checks, and browser persistence pass. Full expert WCAG, load, and physical-device audits remain outstanding. |
| 31 UAT/Production Readiness | BLOCKED | Isolated UAT and role-negative browser checks pass; production UAT, authorization, migration, deployment, and sign-off remain blocked. |

## 2026-12-06 UAT update

| Stage | UAT disposition | Evidence |
|---|---|---|
| 01–07 | PASS | Live role/session, navigation, i18n, backend, and authorization UAT |
| 09, 11–16, 18, 25–26, 29 | PASS locally | Isolated browser/API/database workflows passed |
| 08, 10, 17, 19–22, 28 | EXTERNALLY BLOCKED | Institutional policy or external provider/signing/credential approval required |
| 20, 23, 24, 27 | PARTIAL/FAILED locally | Technical foundations exist; complete workflow/acceptance coverage remains unfinished |
| 30 | PARTIAL | Responsive/control-name spot checks pass; expert WCAG, load, and physical-device audits remain external |
| 31 | EXTERNALLY BLOCKED | Isolated UAT passes; production authorization/sign-off remains unauthorized |

The full UAT report is `docs/UAT_ACCEPTANCE_REPORT_20261206.md`.

## 2026-12-06 requirement audit implementation continuation

| Area | Status | Evidence |
|---|---|---|
| Student attendance | IMPLEMENTED locally | Server-backed student attendance read API and instructor section-session reader added; 100% data-driven page and scoped role access verified. |
| Academic advising | IMPLEMENTED locally | Student consultation form now creates an authoritative helpdesk ticket through `academic_advising` category; unit and live HTTP evidence pass. |
| Student transcript | IMPLEMENTED locally | GPA endpoint data and print action are connected; official transcript issuance remains policy/document-signing-blocked. |
| Student grades | IMPLEMENTED locally | Published examination results and policy-approved GPA data are connected. |
| Office hours | IMPLEMENTED locally, provisioning-gated | Instructor department-scoped calendar-event creation and live calendar feed are connected to existing persistence; the restored instructor fixture has no department scope and therefore cannot complete the live department-scoped create without role provisioning. |
| Route integration | PASS locally | Student lectures, quiz, advising, attendance, transcript; instructor live, excuses, analytics, office-hours, attendance; and admin curriculum, security, integrations, CMS routes no longer lead to generic unavailable placeholders. |

The complete Stage 01–31 remaining acceptance decisions stay as listed above. This continuation adds software coverage but does not convert institutional policy decisions or external infrastructure items into PASS.

## 2026-12-06 final audit additions

| Area | Status | Evidence |
|---|---|---|
| Public admissions | PASS locally | Public submit/status API and browser form interaction verified against isolated PostgreSQL. |
| Admin audit | PASS locally | Live complete-academic and academic-operation audit records listed through the system-admin API and browser route. |
| Admin support | PASS locally | Live helpdesk ticket list through system-admin API and browser route. |
| Instructor announcements | PASS locally | Active-section notification broadcast persisted and returned recipient count. |
| Admin integrations | PASS locally | Live database/Redis/storage statuses replace static disconnected claims; external provider configuration remains blocked. |
| v1 2FA exclusions | PASS | 2FA controls and mock 2FA policy claims were removed from active UI; email verification OTP remains a separate account-verification workflow. |
