import type { SafeUserRole } from './authService';

export function getAcademicDepartmentScopeIds(roles?: readonly SafeUserRole[]): string[] {
  return [...new Set(
    roles?.flatMap((role) =>
      role.code === 'department_head'
      && role.scopeType === 'department'
      && typeof role.scopeId === 'string'
        ? [role.scopeId]
        : [],
    ) ?? [],
  )];
}
