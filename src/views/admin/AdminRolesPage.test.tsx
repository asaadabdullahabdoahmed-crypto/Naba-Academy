import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRolesPage } from './AdminRolesPage';

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({
    isAr: false,
    t: (key: string) => key.split('.').at(-1),
  }),
}));
vi.mock('../../services/completeAcademicClient', () => ({
  listAdministrationRolePermissions: vi.fn(),
  enableInstructorTeaching: vi.fn(),
}));

import { enableInstructorTeaching, listAdministrationRolePermissions } from '../../services/completeAcademicClient';

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());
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

it('requires explicit review and approval before writing teaching permissions', async () => {
  vi.mocked(listAdministrationRolePermissions).mockResolvedValue([{ roleCode: 'instructor', permissions: [] }]);
  vi.mocked(enableInstructorTeaching).mockResolvedValue({ added: 4, alreadyPresent: 0 });
  render(<MemoryRouter><AdminRolesPage locale="en" /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Review permission approval' }));
  expect(enableInstructorTeaching).not.toHaveBeenCalled();
  expect(screen.getByText('academic.sections.read')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Approve these permissions' }));
  await screen.findByText('Approved. Added 4; already present 0.');
  expect(enableInstructorTeaching).toHaveBeenCalledTimes(1);
});
