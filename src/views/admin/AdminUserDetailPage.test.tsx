import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminUserDetailPage } from './AdminUserDetailPage';

vi.mock('../../components/academic/AcademicRoleScopeSelector', () => ({
  AcademicRoleScopeSelector: ({ onChange }: { onChange: (id: string) => void }) => (
    <button type="button" onClick={() => onChange('00000000-0000-4000-8000-000000000002')}>
      Select department
    </button>
  ),
}));

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({
    isAr: false,
    t: (key: string) => key.split('.').at(-1),
    formatDate: (value: string) => value,
  }),
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast }),
}));
vi.mock('../../components/ui/dialog/ConfirmationDialog', () => ({
  ConfirmationDialog: () => null,
}));
vi.mock('../../services/completeAcademicClient', () => ({
  getAdministrationUser: vi.fn(),
  updateAdministrationUserStatus: vi.fn(),
  assignAdministrationUserRole: vi.fn(),
  revokeAdministrationUserRole: vi.fn(),
}));

import {
  assignAdministrationUserRole,
  getAdministrationUser,
} from '../../services/completeAcademicClient';

describe('AdminUserDetailPage', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('loads the selected account and assigns a scoped role through the administration API', async () => {
    vi.stubEnv('VITE_ACADEMIC_CATALOG_READS_ENABLED', 'false');
    vi.mocked(getAdministrationUser).mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000001',
      email: 'person@example.edu',
      accountStatus: 'active',
      emailVerifiedAt: null,
      roles: [{ code: 'student', nameEn: 'Student', nameAr: 'طالب', scopeType: 'global', scopeId: null }],
    });
    vi.mocked(assignAdministrationUserRole).mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000001',
      roleCode: 'instructor',
      scopeType: 'department',
      scopeId: '00000000-0000-4000-8000-000000000002',
    });

    render(
      <MemoryRouter initialEntries={['/en/admin/users/00000000-0000-4000-8000-000000000001']}>
        <Routes>
          <Route path="/en/admin/users/:userId" element={<AdminUserDetailPage locale="en" />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('person@example.edu')).toBeTruthy();
    expect(getAdministrationUser).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000001');
    fireEvent.change(screen.getByLabelText('role'), { target: { value: 'instructor' } });
    fireEvent.change(screen.getByLabelText('scope'), { target: { value: 'department' } });
    expect(screen.queryByLabelText('scopeId')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Select department' }));
    fireEvent.click(screen.getByRole('button', { name: 'assignRole' }));

    await waitFor(() => {
      expect(assignAdministrationUserRole).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000001', {
        roleCode: 'instructor',
        scopeType: 'department',
        scopeId: '00000000-0000-4000-8000-000000000002',
      });
    });
    expect(toast.success).toHaveBeenCalledWith('roleAssigned');
  });

  it('displays academic scope names instead of identifiers', async () => {
    const scopeId = '00000000-0000-4000-8000-000000000099';

    vi.mocked(getAdministrationUser).mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000001',
      email: 'teacher@example.edu',
      accountStatus: 'active',
      emailVerifiedAt: null,
      roles: [{
        code: 'instructor',
        nameEn: 'Instructor',
        nameAr: 'مدرس',
        scopeType: 'department',
        scopeId,
        scopeNameEn: 'Artificial Intelligence',
        scopeNameAr: 'الذكاء الاصطناعي',
      }],
    });

    render(
      <MemoryRouter initialEntries={['/en/admin/users/00000000-0000-4000-8000-000000000001']}>
        <Routes>
          <Route
            path="/en/admin/users/:userId"
            element={<AdminUserDetailPage locale="en" />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Artificial Intelligence/)).toBeTruthy();
    expect(screen.queryByText(new RegExp(scopeId))).toBeNull();
  });

});
