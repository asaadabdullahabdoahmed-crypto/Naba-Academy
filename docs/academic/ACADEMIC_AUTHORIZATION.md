# Academic Authorization Foundation

**Status:** Provisional authorization foundation plus user-approved, default-disabled Batch 3 development workflows. The added code is not institutional production approval; no production flag, role grant, migration, or deployment was activated.

## Trust boundary and enforcement

- `SessionAuthGuard` validates the server-side session and attaches the database-loaded user; it rejects missing, expired, revoked sessions and non-active/unverified accounts. Never derive identity from request parameters, headers, or frontend state.
- `RolesGuard` remains the coarse role gate. It accepts only non-revoked role assignments whose `assigned_at` is not in the future. Role checks do not imply permission, resource ownership, or a wider scope.
- `AcademicAuthorizationService.assertStudentOwns` checks an active, verified session principal, exact owner identity, and an active `student` role assignment regardless of its scope. It is applied to the existing `/students/me/academic-profile` and `/students/me/academic-placement` reads. Their APIs continue deriving user ID from `@CurrentUser`; there is no user-ID route parameter. Self-ownership does not grant access to another student's data or to scoped management operations.
- `AcademicAuthorizationService.assertScopedPermission` is the reusable backend policy for future scoped operations. It requires an active verified principal, one exact non-global scope assignment, a live database scope/hierarchy, and an explicit matching `role_permissions` grant. It rejects missing, revoked, future-dated, mismatched, duplicate/ambiguous, unknown, and inactive assignments/scopes. A global administrator role does not confer access to a department without an explicit department assignment.
- `AcademicAuthorizationService.assertGlobalPermission` and `@RequireGlobalRoleAssignment()` protect institution-wide operations. These require a non-revoked, already-effective global assignment and the exact persisted permission; a scoped administrator is not a substitute.
- `department` and `program` scopes are checked against active, non-deleted catalog rows and active parents. `course_offering` scopes verify the offering and its course/term hierarchy; an `instructor` is nevertheless denied because a course offering is not a section assignment.

## Current capability and deliberate denials

- Existing student self-reads retain session and student-role guards, no-store responses, server-derived owner IDs, and service-level owner/active-role checks. Batch 3 adds private section/roster/enrollment operations behind `ACADEMIC_OPERATIONS_ENABLED=false` by default.
- Catalog reads remain shared, read-only, session/role gated and feature-disabled by default; they expose no private student records and have no mutation endpoints.
- The Batch 3 implementation adds sections, teacher-to-section assignments, roster/enrollment relations, and management/self-service endpoints. A `course_offering` remains distinct from a section and does not establish teacher ownership.
- The identity schema has `department`, `program`, and `course_offering` assignment scopes, but no `section` scope. Role assignments have assignment and revocation timestamps, but no explicit expiration timestamp or independent active flag. The implementation uses non-revoked and not-future-dated assignments; expiration policy remains a schema/product decision.
- The applied permission definitions are not role grants. The staging baseline contains 23 definitions and zero `role_permissions`; every guarded permission still denies until an explicit grant exists. No feature flag or migration was enabled by this change.

## Test evidence and remaining work

The policy unit tests cover inactive/anonymous identities, self-ownership, missing assignments and permissions, future/revoked assignment query constraints, global-versus-scoped role denial, cross-department and cross-offering scope mismatch, inactive/missing scopes, ambiguity, and valid explicitly scoped administrator access. Instructor operations require both an active exact department role assignment and a non-revoked, effective assignment to the exact section. The 23 permission definitions are dynamically exercised through `RolesGuard`. Existing SessionAuthGuard tests cover anonymous rejection and attaching only the server-validated identity.

The isolated PostgreSQL authorization suite runs synthetic two-department fixtures through the real academic operations controller, `RolesGuard`, authorization service, and PostgreSQL repositories. It also checks read-only dry-run behavior, transaction rollback, deterministic fixture idempotency, no automatic permission grants, cross-department/section denial, enrollment and assignment conditions, and future/revoked assignments. These tests establish local behavior only; they do not prove production permission seeding or a live Render authorization flow. No remote database or browser test was run as part of this remediation.

## Production blockers and approval boundary

Before any management feature is enabled in a target environment, approve permission codes/grants, which roles may manage each resource, scope inheritance (if any), assignment lifecycle/expiry/revocation, and parent-scope semantics. The development implementation does not add a global-admin bypass. Production feature flags remain disabled pending schema and owner approval.

## Batch 3 operations authorization — isolated development

- **Admin:** route role guards admit `system_admin` and `department_head`; service checks additionally require the exact active department assignment and the permission matching the operation. Read routes use `academic.sections.read`; section mutation, teacher assignment, and enrollment changes use their respective manage permissions. No global-role bypass exists. A client-supplied department ID only filters a query; the offering's department is loaded and authorized server-side.
- **Teacher:** reads require an active verified principal, active instructor assignment and `academic.sections.read` grant for the exact department, plus an effective, non-revoked assignment to the requested section. Mutations check the specific matching permission in the service. Roster queries return active enrollments only.
- **Student:** session-derived identity only; active verified user, active student role and current active placement in the section department are required for writes. Enrollment history and cancellation are owner-checked against the authenticated user; route inputs cannot select another student for self-service.
- The migration seeds no grants. Administrators must not be assumed authorized until valid scoped grants exist. The controller's coarse role decorator is not a substitute for service-level authorization.
- All operations controller routes call the service-side feature gate; the server flag `ACADEMIC_OPERATIONS_ENABLED` defaults to false. Flag activation remains outside this development authorization.
- The isolated integration suite verifies section/department ownership, assignment revocation, student enrollment ownership and concurrent capacity behavior using synthetic users. It is not a production threat model or deployment approval.

Detailed endpoint and verification status is in `MVP_BATCH_3_REPORT.md`.

## RBAC provisioning and proposed matrix — owner approval required

The identity foundation has four canonical roles and 23 permission definitions: 22 from applied migration `1793780000000` and `academic.teacher_assignments.manage` from applied migration `1793790000000`. `role_permissions` currently has **zero grants**. No migration file was modified or replayed. The proposal below is not approved, provisioned, or an instruction to activate production access.

### Proposed least-privilege role-permission matrix

**Staging-only owner decision record:** The owner approved this 23-permission proposal as a staging-testing policy only. The approval is not an operational approval reference, does not authorize role-permission provisioning, account creation, remote fixtures, feature activation, deployment, or production policy adoption. The matrix file intentionally remains `status: "proposal"` with `approvalReference: null`; an actual grant provisioning matrix must use a separate approved status and reference. The six unimplemented keys remain defined but ungranted. Deferred finance, admissions, graduation, and data-retention policies are not activated by this staging-only approval.

`role_permissions` grants capabilities to a role, not a scope. A grant is effective for scoped academic operations only when the server also validates the exact active scope and resource relationship. A `system_admin` global assignment does not inherit department access; institution-wide actions additionally require an explicit global assignment and permission. Student self-service remains governed by authenticated ownership, current academic placement, and active enrollment, not broad role grants.

| Permission | Proposed eligible role | Protected API / current implementation | Required scope, approval, and expected denials |
| --- | --- | --- | --- |
| `system.health.read` | None proposed | No protected route currently uses this key; public `GET /health` returns only generic status/service/timestamp. | No grant until an internal authorized health operation is defined. Never expose dependency diagnostics publicly. |
| `academic.users.manage` | Global `system_admin` | `GET /admin/users` | Exact active global assignment and explicit grant; deny scoped-only admins, missing grants, inactive users. |
| `academic.roles.manage` | None proposed | No protected route currently uses this key. | No grant until role-management routes and approval controls exist. |
| `academic.students.read` | None proposed | No route currently declares this key. | No grant until a student-record route derives and verifies department ownership. |
| `academic.structure.manage` | Global `system_admin`; scoped `department_head`/`system_admin` for prerequisites | `POST /academic/policies`, `POST /academic/prerequisites` | Policies require explicit global assignment; prerequisites require the exact active department scope. Deny cross-department prerequisites and unapproved effective policies. |
| `academic.catalog.read` | `system_admin`, `department_head`, `instructor` | `GET /academic/courses[/:courseId]`, `/academic/courses/:courseId/offerings`, `GET /academic/terms[/:termId]` | Explicit grant plus route role; reference reads only. No private student data or mutations. |
| `academic.sections.manage` | `department_head`; `system_admin` only with exact department assignment; assigned `instructor` for section-owned learning/announcement actions | `POST /academic/sections`, `PATCH /academic/sections/:sectionId`, `POST /academic/sections/:sectionId/open`, `POST /academic/sections/:sectionId/close`, `POST /academic/learning/modules`, `POST /academic/learning/modules/:moduleId/publish`, `POST /academic/learning/modules/:moduleId/lessons`, `POST /academic/learning/lessons/:lessonId/publish`, `POST /academic/calendar/events`, `POST /academic/announcements` | Administrative actions require an exact active department assignment; instructor actions require exact active department plus section assignment. |
| `academic.sections.read` | `department_head`; `system_admin` only with exact department assignment; assigned `instructor` | `GET /academic/sections`, `GET /academic/sections/my`, `GET /academic/sections/:sectionId/teachers`, `GET /academic/sections/:sectionId/students`, `GET /academic/attendance/sections/:sectionId`, `GET /academic/learning/sections/:sectionId/manage/modules`, `GET /academic/learning/modules/:moduleId/manage/lessons`, `POST /academic/assignments`, `POST /academic/assignments/:assignmentId/publish`, `POST /academic/attendance/sessions`, `POST /academic/attendance/sessions/:sessionId/records`, `POST /academic/attendance/sessions/:sessionId/close` | Exact active department and, for instructors, exact effective section assignment. Deny cross-department/section, revoked, future-dated, or inactive scopes. |
| `academic.enrollments.manage` | `department_head`; `system_admin` only with exact department assignment | `POST /academic/sections/:sectionId/enrollments`, `DELETE /academic/enrollments/:enrollmentId` | Exact active section department and student placement; deny cross-department, inactive, or invalid enrollment windows. |
| `academic.admissions.manage` | `department_head`; `system_admin` only with exact department assignment | `POST /academic/admissions/:applicationId/decision` | Program-derived department scope; deny missing program/department or cross-department assignment. |
| `academic.registration.manage` | None proposed | No protected route currently uses this key. | No grant; registration policy/functionality is not implemented. |
| `academic.grades.manage` | `instructor`, `department_head`; `system_admin` only with exact department assignment | `PUT /academic/assignment-submissions/:submissionId/grade`, `GET /assessments/examinations/:examId/grading`, `GET /assessments/attempts/:attemptId/manual-grading`, `PUT /assessments/answers/:answerId/grade`, `POST /assessments/attempts/:attemptId/approve`, `GET /academic/appeals`, `POST /academic/appeals/:appealId/review`, `POST /academic/grades` | Instructors need exact section assignment; department reviewers need exact department scope and explicit grant. Deny unassigned instructors, cross-scope review, missing grants. |
| `academic.assessments.manage` | Assigned `instructor`; `department_head` or `system_admin` with exact department assignment for scoped violation review | `GET /assessments/instructor/examinations`, `POST /assessments/examinations`, `POST /assessments/examinations/:examId/questions`, `POST /assessments/examinations/:examId/schedule`, `POST /assessments/question-banks`, `POST /assessments/question-banks/:bankId/questions`, `GET /assessments/sections/:sectionId/question-banks`, `POST /assessments/examinations/:examId/publish`, `GET /assessments/examinations/:examId/proctor-events`, `POST /assessments/proctor-events/:eventId/review`, `POST /assessments/attempts/:attemptId/identity-review`, `POST /academic/violations`, `POST /academic/violations/:violationId/review` | Instructor operations require exact department and section assignment; violation review requires the resource-derived department. Browser events are never proof of cheating. |
| `academic.finance.manage` | Global `system_admin` | `POST /academic/finance/entries` | Exact active global assignment and explicit grant. Finance policy/formulas remain owner-approval required. |
| `academic.documents.manage` | `department_head`; `system_admin` only with exact department assignment | `GET /academic/documents/verify/:code` | Department derived from the document owner's current active placement; deny ambiguous/missing placement and mismatched department. |
| `academic.graduation.manage` | `department_head`, assigned `instructor`; `system_admin` only with exact department assignment for scoped project review and field training | `POST /academic/graduation-projects/:projectId/review`, instructor-only `POST /academic/graduation-projects/:projectId/milestones`, `POST/PUT /academic/field-training[/:trainingId]` | Resource-derived owner/supervisor/department checks; do not infer graduation policy from the permission. |
| `academic.library.manage` | None proposed | No protected administrative route currently uses this key; students can reserve available resources via owner-checked self-service. | No grant until supported administrative library functions are defined. |
| `academic.reports.read` | Global `system_admin` | `GET /academic/reports/summary` | Exact active global assignment and explicit grant; department-scoped aggregation is not implemented. |
| `academic.audit.read` | Global `system_admin` | `GET /admin/audit` | Exact active global assignment and explicit grant. |
| `academic.security.manage` | Global `system_admin` | `POST /assessments/privacy/purge-expired` | Exact active global assignment and explicit grant; retention policy remains subject to approval. |
| `academic.support.manage` | Scoped `department_head`; global `system_admin` for global operations | `GET /support/tickets`, `PUT /support/tickets/:ticketId`, `POST /academic/notifications`, `POST /academic/surveys`, `POST /academic/notifications/dispatch` | Ticket/recipient scope must be derived; surveys and dispatch require global assignment. Deny cross-department operations and missing grants. |
| `academic.settings.manage` | None proposed | No protected route currently uses this key. | No grant until platform-settings functionality is implemented and policy approved. |
| `academic.teacher_assignments.manage` | `department_head`; `system_admin` only with exact department assignment | `POST/DELETE /academic/sections/:sectionId/teachers` | Derive department from section; deny cross-department assignment and inactive/unverified instructor accounts. |

This is a complete **proposal** over the 23 committed permission keys, not a grant plan. All grants, eligible roles, department/section scope, domain rules, and activation require owner approval. `academic.registration.manage`, `academic.library.manage`, `academic.settings.manage`, `academic.roles.manage`, `academic.students.read`, and `system.health.read` currently have no protected runtime endpoint; they are functionality gaps, not permission defects. No obsolete test-only permission identifiers are used.

### Current endpoint enforcement review

- `RolesGuard` enforces explicit persisted permissions and can require a global assignment; it remains a coarse role/permission layer and does not establish resource ownership/scope by itself. Services enforce the resource-derived authorization for the remediated endpoints.
- Batch 3 section management checks an exact department role assignment and a persisted permission. Teacher reads additionally require an active verified instructor and a non-revoked assignment to the requested section. The section assignment relation is not interchangeable with `course_offering` scope. The missing teacher-assignment permission is now defined by a forward migration, but no role receives it.
- Academic appeal/violation/grade and field-training operations use resource-derived department scope and an exact role assignment/grant. Global administrator fallback has been removed. Global-only administrators are denied by these scoped policies unless they also hold the exact active department assignment.
- The scoped/global authorization services check principal activity/email verification, future/revoked assignment status, exact scope identity and active hierarchy, and an explicit persisted permission. Missing or ambiguous assignments, scopes, or grants deny access.
- The management operations/workflow feature flags remain default-disabled. Provisioning a role grant does not enable any feature flag and does not replace route, ownership, enrollment, or teacher-section checks.

### Explicit grant provisioning CLI

`backend/scripts/provision-role-permissions.ts` accepts only an external JSON matrix with `status: "approved"`, a non-empty `approvalReference`, and exact `{ roleCode, permissionCode }` grants. It rejects the proposal status, non-canonical roles, duplicate pairs, and permission codes not present in the database. It inserts only missing pairs using the existing canonical role/permission rows, records the approval reference, and never removes or broadens grants. `ON CONFLICT DO NOTHING` makes repeated application idempotent.

After an owner approves the matrix and records its reference, prepare an approval JSON file and run:

```sh
cd backend
DATABASE_URL='<explicitly approved target>' npm run identity:provision-role-permissions -- \
  --matrix /path/to/owner-approved-role-permissions.json \
  --target '<database-host>:<port>/<database-name>' --apply
```

For non-loopback, production, or staging targets, the operator must separately provide `--allow-production` after the relevant change authorization. This task does not authorize or execute that option. No production URL or grant was used here.

### Administrator bootstrap CLI

`backend/scripts/bootstrap-administrator.ts` selects exactly one account by UUID, requires the same UUID as a confirmation, and requires an owner approval reference. The account must already be active and email-verified; the command does not create credentials, change the account status, or bypass email verification. It adds only the canonical global `system_admin` assignment, stores the approval reference, and is idempotent. Non-student role assignments block bootstrap. Existing student assignments are never removed or changed; adding administrator access to a student additionally requires the explicit `--allow-existing-student` option and recorded owner approval. Do not select or promote any real account during this release task.

```sh
cd backend
DATABASE_URL='<explicitly approved target>' npm run identity:bootstrap-administrator -- \
  --user-id '<selected-user-uuid>' \
  --confirm-user-id '<selected-user-uuid>' \
  --approval-reference '<owner-approval-reference>' \
  --target '<database-host>:<port>/<database-name>'
```

For production/staging, also require separate authorization and `--allow-production`. If the selected identity is an existing student, the additional `--allow-existing-student` option must be supplied deliberately; the original student role assignment remains intact. A global bootstrap assignment does not grant department-scoped academic access.

### Forward migration and release checkpoint

Migrations `1793790000000` and `1793800000000` are additive: the first defines the missing teacher-assignment permission without grants; the second adds nullable approval-reference provenance to role grants and role assignments. Previously applied migrations, user rows, and existing student assignments are untouched. Apply these only to the explicitly isolated verification database during this task; production remains untouched.

Owner approval is still required for the proposed matrix, the scoped `system_admin` policy, the wider route-level permission-enforcement plan, feature activation, production migration, and any real administrator identity selection/bootstrap. Existing student accounts are preserved; no permission matrix or administrator was activated here.
