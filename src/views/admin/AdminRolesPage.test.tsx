import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdminRolesPage } from './AdminRolesPage';

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({
    isAr: false,
    t: (key: string) => key.split('.').at(-1),
  }),
}));
vi.mock('../../services/completeAcademicClient', () => ({
  listAdministrationRolePermissions: vi.fn(),
}));

import { listAdministrationRolePermissions } from '../../services/completeAcademicClient';

describe('AdminRolesPage', () => {
  it('renders the configured permission matrix returned by the administration API', async () => {
    vi.mocked(listAdministrationRolePermissions).mockResolvedValue([
      {
        roleCode: 'instructor',
        permissions: [{ code: 'academic.lessons.manage', nameEn: 'Manage lessons', nameAr: 'إدارة الدروس' }],
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/en/admin/roles']}>
        <AdminRolesPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'instructor' })).toBeTruthy();
    expect(screen.getByText('Manage lessons')).toBeTruthy();
    expect(screen.getByText('(academic.lessons.manage)')).toBeTruthy();
  });
});
