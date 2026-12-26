import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminUsersPage } from './AdminUsersPage';
import { listAdministrationUsers } from '../../services/completeAcademicClient';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false, t: (key: string) => key }),
}));
vi.mock('../../services/completeAcademicClient', () => ({ listAdministrationUsers: vi.fn() }));

describe('Administration student directory', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  it('loads real student accounts and searches the server by email', async () => {
    vi.mocked(listAdministrationUsers).mockResolvedValue([{
      id: 'student-1', email: 'student@example.test', nameEn: 'Test Student',
      accountStatus: 'active', emailVerifiedAt: '2026-12-23', roles: [{ code: 'student', scopeType: 'global', scopeId: null }],
    }]);
    render(<MemoryRouter initialEntries={['/en/admin/students']}><AdminUsersPage locale="en"/></MemoryRouter>);
    expect(await screen.findByText('Test Student')).toBeTruthy();
    expect(listAdministrationUsers).toHaveBeenCalledWith({ search: '', role: 'student' }, expect.any(AbortSignal));
    fireEvent.change(screen.getByLabelText('Search name or email'), { target: { value: 'student@example.test' } });
    fireEvent.click(screen.getByRole('button', {name:'Search'}));
    await waitFor(() => expect(listAdministrationUsers).toHaveBeenCalledWith({ search: 'student@example.test', role: 'student' }, expect.any(AbortSignal)));
  });
});

describe('Administration role filters', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('filters accounts by dean role', async () => {
    vi.mocked(listAdministrationUsers).mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/en/admin/users']}>
        <AdminUsersPage locale="en"/>
      </MemoryRouter>
    );

    fireEvent.change(
      screen.getByLabelText('Filter by role'),
      { target: { value: 'college_dean' } }
    );

    await waitFor(() =>
      expect(listAdministrationUsers).toHaveBeenCalledWith(
        { search: '', role: 'college_dean' },
        expect.any(AbortSignal)
      )
    );
  });
});
