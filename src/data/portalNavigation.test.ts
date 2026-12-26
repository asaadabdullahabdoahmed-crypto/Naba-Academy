import { describe, expect, it } from 'vitest';
import { getVisiblePortalItems } from '../config/portalNavigation';

describe('Portal navigation', () => {
  it('exposes selected administration functions', () => {
    const ids = getVisiblePortalItems('admin').map(item => item.id);
    expect(ids).toEqual(expect.arrayContaining([
      'adm-dash', 'adm-users', 'adm-roles',
      'adm-students', 'adm-dept', 'adm-courses',
      'adm-terms', 'adm-rep', 'adm-audit', 'adm-status',
    ]));
    expect(ids).toHaveLength(10);
  });

  it('keeps unfinished administrative workflows hidden', () => {
    const ids = getVisiblePortalItems('admin').map(item => item.id);
    expect(ids).not.toContain('adm-sections');
    expect(ids).not.toContain('adm-fin');
  });

  it('does not expose pending instructor functions', () => {
    const items = getVisiblePortalItems('instructor');
    expect(items.every(item => item.availability !== 'pending')).toBe(true);
  });

  it('does not expose administration links in student navigation', () => {
    expect(getVisiblePortalItems('student').every(
      item => item.path.startsWith('/student/')
    )).toBe(true);
  });
});
