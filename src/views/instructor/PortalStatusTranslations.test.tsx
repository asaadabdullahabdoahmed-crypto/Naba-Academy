import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import type { SafeUserProfile } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { useSystemHealth } from '../../hooks/useSystemHealth';
import { I18nProvider } from '../../i18n/I18nProvider';
import { AdminDashboardPage } from '../admin/AdminDashboardPage';
import { InstructorDashboardPage } from './InstructorDashboardPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children?: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../hooks/useSystemHealth', () => ({ useSystemHealth: vi.fn() }));

const user: SafeUserProfile = {
  id: 'user-1',
  email: 'account@naba.test',
  nameAr: 'مستخدم تجريبي',
  nameEn: 'Test Account',
  accountStatus: 'active',
  primaryRole: 'instructor',
  roles: [],
  emailVerifiedAt: null,
  lastLoginAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function renderPortal(locale: 'ar' | 'en', page: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={[`/${locale}/portal`]}>
      <I18nProvider locale={locale}>{page}</I18nProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({
    user,
    isAuthenticated: true,
    isLoading: false,
    error: null,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    clearError: vi.fn(),
  });
  vi.mocked(useSystemHealth).mockReturnValue({ status: 'loading', refresh: vi.fn() });
});

afterEach(() => cleanup());

describe('portal status translations', () => {
  it.each([
    ['en', 'Account details come from the current authenticated session.'],
    ['ar', 'بيانات الحساب مأخوذة من جلسة الدخول الحالية.'],
  ] as const)('renders instructor status text in %s without unresolved keys', (locale, expected) => {
    renderPortal(locale, <InstructorDashboardPage locale={locale} />);

    expect(screen.getByText(expected)).toBeTruthy();
    expect(document.body.textContent).not.toContain('instructor.instructorPortalStatus.');
  });

  it.each([
    ['en', 'Account details come from the current authenticated session.'],
    ['ar', 'بيانات الحساب مأخوذة من جلسة الدخول الحالية.'],
  ] as const)('renders administrator status text in %s without unresolved keys', (locale, expected) => {
    renderPortal(locale, <AdminDashboardPage locale={locale} />);

    expect(screen.getByText(expected)).toBeTruthy();
    expect(document.body.textContent).not.toContain('admin.adminPortalStatus.');
  });
});
