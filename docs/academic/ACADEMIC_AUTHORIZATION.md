# Academic Authorization Foundation

**Status:** Provisional authorization foundation plus user-approved, default-disabled Batch 3 development workflows. The added code is not institutional production approval; no production flag, role grant, migration, or deployment was activated.

## Trust boundary and enforcement

- `SessionAuthGuard` validates the server-side session and attaches the database-loaded user; it rejects missing, expired, revoked sessions and non-active/unverified accounts. Never derive identity from request parameters, headers, or frontend state.
- `RolesGuard` remains the coarse role gate. It accepts only non-revoked role assignments whose `assigned_at` is not in the future. Role checks do not imply permission, resource ownership, or a wider scope.
- `AcademicAuthorizationService.assertStudentOwns` checks an active, verified session principal, exact owner identity, and an active `student` role assignment regardless of its scope. It is applied to the existing `/students/me/academic-profile` and `/students/me/academic-placement` reads. Their APIs continue deriving user ID from `@CurrentUser`; there is no user-ID route parameter. Self-ownership does not grant access to another student's data or to scoped management operations.
- `AcademicAuthorizationService.assertScopedPermission` is the reusable backend policy for future scoped operations. It requires an active verified principal, one exact non-global scope assignment, a live database scope/hierarchy, and an explicit matching `role_permissions` grant. It rejects missing, revoked, future-dated, mismatched, duplicate/ambiguous, unknown, and inactive assignments/scopes. A global administrator role does not confer access to a department without an explicit department assignment.
- `department` and `program` scopes are checked against active, non-deleted catalog rows and active parents. `course_offering` scopes verify the offering and its course/term hierarchy; an `instructor` is nevertheless denied because a course offering is not a section assignment.

## Current capability and deliberate denials

- Existing student self-reads retain session and student-role guards, no-store responses, server-derived owner IDs, and service-level owner/active-role checks. Batch 3 adds private section/roster/enrollment operations behind `ACADEMIC_OPERATIONS_ENABLED=false` by default.
- Catalog reads remain shared, read-only, session/role gated and feature-disabled by default; they expose no private student records and have no mutation endpoints.
- The Batch 3 implementation adds sections, teacher-to-section assignments, roster/enrollment relations, and management/self-service endpoints. A `course_offering` remains distinct from a section and does not establish teacher ownership.
- The identity schema has `department`, `program`, and `course_offering` assignment scopes, but no `section` scope. Role assignments have assignment and revocation timestamps, but no explicit expiration timestamp or independent active flag. The implementation uses non-revoked and not-future-dated assignments; expiration policy remains a schema/product decision.
- `permissions` and `role_permissions` are modeled, but production academic permission codes and grants have not been approved/seeded. The reusable policy denies if no exact grant exists. No role or permission is seeded or implicitly privileged here.

## Test evidence and remaining work

The policy unit tests cover inactive/anonymous identities, self-ownership, missing assignments and permissions, future/revoked assignment query constraints, global-admin-without-local-scope denial, cross-department and cross-offering scope mismatch, inactive/missing scopes, ambiguity, and valid explicitly scoped administrator access. Teachers with course-offering assignments are still denied because section assignments do not exist. Existing RolesGuard tests cover missing identity/role; SessionAuthGuard tests cover anonymous rejection and attaching only the server-validated identity. Student HTTP tests attempt to spoof another user through a query parameter and header and verify the backend still uses the authenticated session user.

These earlier policy tests are repository/mock-based and do not prove production permission seeding. Batch 3 adds an isolated PostgreSQL integration test for exact section ownership, department scope, role revocation, capacity locking, history, and enrollment windows. No production HTTP/browser session or permission-provisioning process is claimed.

## Production blockers and approval boundary

Before any management feature is enabled in a target environment, approve permission codes/grants, which roles may manage each resource, scope inheritance (if any), assignment lifecycle/expiry/revocation, and parent-scope semantics. The development implementation does not add a global-admin bypass. Production feature flags remain disabled pending schema and owner approval.

## Batch 3 operations authorization — isolated development

- **Admin:** route role guards admit `system_admin` and `department_head`; service checks additionally require the exact active department assignment and the corresponding persisted permission (`academic.sections.manage`, `academic.teacher_assignments.manage`, or `academic.enrollments.manage`). No global-role bypass exists. A client-supplied department ID only filters a query; the offering's department is loaded and authorized server-side.
- **Teacher:** reads require an active verified principal, active `instructor` assignment and `academic.sections.read` grant for the department, plus a non-revoked assignment to the requested section. Roster queries return active enrollments only.
- **Student:** session-derived identity only; active verified user, active student role and current active placement in the section department are required for writes. Enrollment history and cancellation are owner-checked against the authenticated user; route inputs cannot select another student for self-service.
- The migration seeds no grants. Administrators must not be assumed authorized until valid scoped grants exist. The controller's coarse role decorator is not a substitute for service-level authorization.
- All operations controller routes call the service-side feature gate; the server flag `ACADEMIC_OPERATIONS_ENABLED` defaults to false. Flag activation remains outside this development authorization.
- The isolated integration suite verifies section/department ownership, assignment revocation, student enrollment ownership and concurrent capacity behavior using synthetic users. It is not a production threat model or deployment approval.

Detailed endpoint and verification status is in `MVP_BATCH_3_REPORT.md`.

## RBAC provisioning and proposed matrix — owner approval required

The identity catalog has four canonical roles and 23 permission definitions, including `academic.teacher_assignments.manage`. `role_permissions` currently has **zero grants**. The additive migration defining that permission inserts no grants; no role-permission provisioning or administrator bootstrap was run. The proposal below is not approved, provisioned, or an instruction to activate production access.

### Proposed least-privilege role-permission matrix

`role_permissions` grants capabilities to a role, not a scope. A grant is effective for scoped academic operations only when the server also validates the exact active scope and resource relationship. A `system_admin` global assignment does not inherit department access. Student self-service remains governed by authenticated ownership and active enrollment, not broad role grants.

| Canonical role | Proposed assignment scope | Proposed permission grants |
| --- | --- | --- |
| `system_admin` | Global platform administration; department operations require a separate exact department assignment | `system.health.read`, `academic.catalog.read`, `academic.users.manage`, `academic.roles.manage`, `academic.security.manage`, `academic.audit.read`, `academic.settings.manage`, `academic.structure.manage`, `academic.finance.manage`, `academic.reports.read`, `academic.support.manage` |
| `department_head` | One active department; never global inheritance | `academic.students.read`, `academic.catalog.read`, `academic.sections.read`, `academic.sections.manage`, `academic.teacher_assignments.manage`, `academic.enrollments.manage`, `academic.admissions.manage`, `academic.registration.manage`, `academic.grades.manage`, `academic.assessments.manage`, `academic.documents.manage`, `academic.graduation.manage`, `academic.library.manage`, `academic.support.manage`, `academic.structure.manage` |
| `instructor` | Verified section assignment and the section's active department; the current role-scope schema has no `section` scope | `academic.catalog.read`, `academic.sections.read`, `academic.sections.manage`, `academic.grades.manage`, `academic.assessments.manage`, `academic.graduation.manage` |
| `student` | Authenticated owner and active enrollment only | No proposed role-permission grants; retain self-ownership, enrollment, and route-specific checks |

These are candidates for owner review, not final policy. The existing permission definitions do not provide narrower operation-by-operation grants for several controllers; the proposal must not be used to imply such enforcement. `academic.department.manage`, `academic.department.read`, and singular `academic.section.read` appear in authorization unit fixtures but are not runtime permission requirements; runtime code uses `academic.sections.read`. The actual missing runtime definition is `academic.teacher_assignments.manage`.

### Current endpoint enforcement review

- `RolesGuard` is a coarse canonical-role check and does not consult `role_permissions` or establish resource ownership/scope. It still protects a number of existing APIs by role only, including administrative account/audit routes and several admission, finance, support, assessment, learning, and catalog routes. The matrix alone cannot strengthen those routes.
- Batch 3 section management checks an exact department role assignment and a persisted permission. Teacher reads additionally require an active verified instructor and a non-revoked assignment to the requested section. The section assignment relation is not interchangeable with `course_offering` scope. The missing teacher-assignment permission is now defined by a forward migration, but no role receives it.
- Academic appeal/violation/grade and field-training operations use resource-derived department scope and an exact role assignment/grant. Global administrator fallback has been removed. Global-only administrators are denied by these scoped policies unless they also hold the exact active department assignment.
- The scoped authorization service still checks principal activity/email verification, future/revoked assignment status, exact scope identity and active hierarchy, and an explicit persisted permission. Missing or ambiguous assignments, scopes, or grants deny access.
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

### Recovered staging grants and production approval boundary — 2026-12-21

Read-only Neon inspection found four canonical roles, 23 permission definitions, and zero `role_permissions` grants. The matrix in `role-permission-matrix.proposal.json` remains an unapproved proposal with a null approval reference.

A separate staging-only grant map exists in Git history at `origin/staging/render-preparation`, commit `6cf1d9e` (`backend/src/database/staging-approved-grants.ts`). That file marks a 28-grant matrix approved under reference `NABA-STAGING-OWNER-20261215-28`; it is associated with staging services and synthetic staging accounts, not the NABA2026 production database. The commit has no associated GitHub pull request, and no separate approval record was accessible from this workspace. Treat it as evidence of a staging-scoped decision only; it is not production authorization.

| Staging role | Recorded grant set |
|---|---|
| `system_admin` (13) | `academic.catalog.read`, `academic.users.manage`, `academic.sections.read`, `academic.sections.manage`, `academic.teacher_assignments.manage`, `academic.enrollments.manage`, `academic.grades.manage`, `academic.assessments.manage`, `academic.documents.manage`, `academic.audit.read`, `academic.structure.manage`, `academic.reports.read`, `academic.support.manage` |
| `department_head` (10) | `academic.catalog.read`, `academic.sections.read`, `academic.sections.manage`, `academic.teacher_assignments.manage`, `academic.enrollments.manage`, `academic.grades.manage`, `academic.assessments.manage`, `academic.documents.manage`, `academic.support.manage`, `academic.structure.manage` |
| `instructor` (5) | `academic.catalog.read`, `academic.sections.read`, `academic.grades.manage`, `academic.assessments.manage`, `academic.sections.manage` |
| `student` (0) | No role-permission grants; self-service remains owner/enrollment checked. |

This exact staging matrix was applied through the repository provisioning CLI to the isolated local PostgreSQL 18.7 schema-parity database. The first run added 28 grants, the second added 0 and found 28 already present, and counts matched the per-role map above. The 28 test rows were then removed and the isolated table returned to zero rows. No Neon or Render database was modified.

Production permission decisions still need explicit institutional approval: whether the staging map applies at all to production; whether instructors may receive the broad `academic.sections.manage` capability (and its precise assigned-section boundary); which department-head and system-administrator operations require grants for admissions, finance, library, graduation, roles, security, and settings; how global administration differs from department scope; and how permission checks are enforced on currently role-only endpoints. Do not copy the staging map or the broader proposal into production by inference. The authorization guard remains fail-closed when required permission metadata is empty/invalid or the persisted grant is absent.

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

Migrations `1793790000000` and `1793800000000` are additive: the first defines the teacher-assignment permission without grants; the second adds nullable approval-reference provenance to role grants and role assignments. They are included in the repository's 15-migration set and have been exercised only on the isolated local PostgreSQL 18.7 schema-parity database. The live Neon migration ledger was inspected read-only; no production grants, user rows, or settings were changed.

Owner approval is still required for the proposed matrix, the scoped `system_admin` policy, the wider route-level permission-enforcement plan, feature activation, production migration, and any real administrator identity selection/bootstrap. Existing student accounts are preserved; no permission matrix or administrator was activated here.
