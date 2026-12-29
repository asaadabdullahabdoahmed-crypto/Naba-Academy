import { describe, expect, it } from 'vitest';
import { PORTAL_CONFIGS, getVisiblePortalItems } from '../config/portalNavigation';
import { CANONICAL_ROUTES } from './routeManifest';

describe('academic structure route integration', () => {
  it('exposes the admin academic structure route in the portal and canonical manifest', () => {
    const adminNavigation = PORTAL_CONFIGS.admin.items.find((item) => item.path === '/admin/departments');
    const canonicalRoute = CANONICAL_ROUTES.find((route) => route.path === '/admin/departments');

    expect(adminNavigation).toMatchObject({
      id: 'adm-dept',
      titleAr: 'الهيكل الأكاديمي',
      titleEn: 'Academic Structure',
    });
    expect(canonicalRoute).toMatchObject({
      area: 'ADMIN',
      titleAr: 'الهيكل الأكاديمي',
      titleEn: 'Academic Structure',
    });
  });

  it('keeps reference browsers hidden and exposes the implemented instructor roster', () => {
    expect(PORTAL_CONFIGS.instructor.items.find((item) => item.path === '/instructor/courses'))
      .toMatchObject({ titleEn: 'Course Catalog', availability: 'pending' });
    expect(PORTAL_CONFIGS.instructor.items.find((item) => item.path === '/instructor/terms'))
      .toMatchObject({ titleEn: 'Academic Terms', availability: 'pending' });
    expect(CANONICAL_ROUTES.find((route) => route.path === '/instructor/terms'))
      .toMatchObject({ area: 'INSTRUCTOR', titleEn: 'Academic Terms' });
    const roster = PORTAL_CONFIGS.instructor.items.find(
      item => item.path === '/instructor/students',
    );
    expect(roster).toBeDefined();
    expect(roster?.availability).not.toBe('pending');
    expect(getVisiblePortalItems('instructor').map(item => item.path))
      .toContain('/instructor/students');
    expect(CANONICAL_ROUTES.find(
      route => route.path === '/instructor/students',
    )).toMatchObject({ area: 'INSTRUCTOR' });
  });
});
