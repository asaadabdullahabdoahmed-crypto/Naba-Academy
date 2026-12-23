import { describe, expect, it } from 'vitest';
import { roleLabel, scopeLabel, uniqueDisplayRoles } from './academicRoleLabels';

describe('Arabic role and scope labels', () => {
  it('localizes display without changing identifiers', () => {
    expect(roleLabel('system_admin', true)).toBe('مدير النظام');
    expect(roleLabel('college_dean', true)).toBe('عميد الكلية');
    expect(roleLabel('instructor', true)).toBe('مدرس');
    expect(roleLabel('student', true)).toBe('طالب');
    expect(scopeLabel('department', true)).toBe('القسم');
    expect(roleLabel('instructor', false)).toBe('instructor');
  });
});

it('deduplicates display roles while retaining distinct roles', () => {
  const roles = [{ code: 'system_admin' }, { code: 'system_admin' }, { code: 'student' }];
  expect(uniqueDisplayRoles(roles)).toEqual([roles[0], roles[2]]);
  expect(roles).toHaveLength(3);
});
