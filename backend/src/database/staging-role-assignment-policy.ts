import {
  CanonicalRoleCode,
  IdentityScopeType,
  isValidCanonicalRoleAssignmentScope,
} from '../modules/identity/domain/identity.types';

export const STAGING_DEPARTMENT_IDS = {
  departmentA: '17938000-0000-4000-8000-000000000003',
  departmentB: '17938000-0000-4000-8000-000000000004',
} as const;

export interface StagingRoleAssignmentPlan {
  email: string;
  roleCode: CanonicalRoleCode;
  scopeType: IdentityScopeType;
  scopeId: string | null;
}

export const STAGING_ROLE_ASSIGNMENT_PLAN = [
  {
    email: 'admin@naba.test',
    roleCode: 'system_admin',
    scopeType: 'global',
    scopeId: null,
  },
  {
    email: 'student@naba.test',
    roleCode: 'student',
    scopeType: 'global',
    scopeId: null,
  },
  {
    email: 'instructor@naba.test',
    roleCode: 'instructor',
    scopeType: 'department',
    scopeId: STAGING_DEPARTMENT_IDS.departmentA,
  },
  {
    email: 'proctor@naba.test',
    roleCode: 'department_head',
    scopeType: 'department',
    scopeId: STAGING_DEPARTMENT_IDS.departmentA,
  },
  {
    email: 'department-head-b@naba.test',
    roleCode: 'department_head',
    scopeType: 'department',
    scopeId: STAGING_DEPARTMENT_IDS.departmentB,
  },
  {
    email: 'instructor-b@naba.test',
    roleCode: 'instructor',
    scopeType: 'department',
    scopeId: STAGING_DEPARTMENT_IDS.departmentB,
  },
  {
    email: 'student-b@naba.test',
    roleCode: 'student',
    scopeType: 'global',
    scopeId: null,
  },
  {
    email: 'student-a-unenrolled@naba.test',
    roleCode: 'student',
    scopeType: 'global',
    scopeId: null,
  },
  {
    email: 'student-b-unenrolled@naba.test',
    roleCode: 'student',
    scopeType: 'global',
    scopeId: null,
  },
] as const satisfies readonly StagingRoleAssignmentPlan[];

export interface StagingRoleAssignmentState {
  code: string;
  scope_type: string;
  scope_id: string | null;
  assigned_at: Date | string;
  revoked_at: Date | string | null;
}

export type StagingRoleAssignmentStatus = 'missing' | 'present' | 'conflict';
export type StagingRoleAssignmentAction =
  | 'retain'
  | 'create'
  | 'defer'
  | 'conflict';

export function getStagingRoleAssignmentPlan(
  email: string,
): StagingRoleAssignmentPlan | undefined {
  return STAGING_ROLE_ASSIGNMENT_PLAN.find((entry) => entry.email === email);
}

export function classifyStagingRoleAssignment(
  assignments: readonly StagingRoleAssignmentState[],
  expected: { roleCode: string; scopeType: string; scopeId: string | null },
  now = Date.now(),
): StagingRoleAssignmentStatus {
  if (assignments.length === 0) return 'missing';

  const nonRevoked = assignments.filter((assignment) => assignment.revoked_at === null);
  const assignedAt =
    nonRevoked.length === 1
      ? new Date(nonRevoked[0].assigned_at).getTime()
      : Number.NaN;
  if (
    nonRevoked.length !== 1 ||
    !Number.isFinite(assignedAt) ||
    assignedAt > now ||
    nonRevoked[0].code !== expected.roleCode ||
    nonRevoked[0].scope_type !== expected.scopeType ||
    nonRevoked[0].scope_id !== expected.scopeId ||
    !isValidCanonicalRoleAssignmentScope(
      nonRevoked[0].code,
      nonRevoked[0].scope_type,
      nonRevoked[0].scope_id,
    )
  ) {
    return 'conflict';
  }

  return 'present';
}

export function getStagingRoleAssignmentAction(
  assignments: readonly StagingRoleAssignmentState[],
  expected: StagingRoleAssignmentPlan,
  now = Date.now(),
): StagingRoleAssignmentAction {
  const status = classifyStagingRoleAssignment(assignments, expected, now);
  if (status === 'conflict') return 'conflict';
  if (status === 'present') return 'retain';
  return expected.scopeType === 'global' ? 'create' : 'defer';
}
