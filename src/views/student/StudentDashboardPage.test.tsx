import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SafeUserProfile } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { ApiError, apiClient } from '../../services/apiClient';
import { academicCatalogClient } from '../../services/academicCatalogClient';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';
import { getNotifications, markNotificationRead } from '../../services/remainingAcademicClient';
import { StudentDashboardPage } from './StudentDashboardPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({
    isAr: false,
    formatDate: (value: string) => value,
  }),
}));
vi.mock('../../services/apiClient', () => ({
  ApiError: class ApiError extends Error {
    constructor(message: string, public code: string, public status: number) {
      super(message);
    }
  },
  apiClient: { get: vi.fn() },
}));
vi.mock('../../services/academicOperationsClient', () => ({
  listAllMyEnrollments: vi.fn(),
}));
vi.mock('../../services/academicCatalogClient', () => ({
  academicCatalogClient: { getMyPlacement: vi.fn() },
}));
vi.mock('../../services/remainingAcademicClient', () => ({
  getNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast: { error: vi.fn(), success: vi.fn() } }),
}));

const user: SafeUserProfile = {
  id: 'student-1',
  email: 'student@example.test',
  nameAr: 'طالب',
  nameEn: 'Student',
  accountStatus: 'active',
  primaryRole: 'student',
  roles: [{ code: 'student' }],
  emailVerifiedAt: '2026-01-01T00:00:00.000Z',
  lastLoginAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const profile = {
  departmentId: 'department-1',
  departmentAr: 'قسم الحاسوب',
  departmentEn: 'Computer Science',
  collegeAr: 'كلية العلوم',
  collegeEn: 'College of Science',
};

const enrollment = {
  enrollmentId: 'enrollment-1',
  status: 'active' as const,
  enrolledAt: '2026-01-01T00:00:00.000Z',
  cancelledAt: null,
  section: {
    id: 'section-1',
    courseOfferingId: 'offering-1',
    code: 'SEC-1',
    capacity: 10,
    status: 'open' as const,
    schedule: [{ dayOfWeek: 1, startsAt: '09:00', endsAt: '10:00', location: 'Room 12' }],
    enrollmentOpensAt: null,
    enrollmentClosesAt: null,
    course: {
      id: 'course-1',
      code: 'CS1',
      nameAr: 'مقرر الحاسوب',
      nameEn: 'Computer Science',
      departmentId: 'department-1',
    },
    term: {
      id: 'term-1',
      code: 'TERM-1',
      nameAr: 'الفصل الأول',
      nameEn: 'Term One',
      startsOn: '2026-01-01',
      endsOn: '2026-12-31',
      status: 'active' as const,
    },
  },
};

const enrollmentPage = { data: [enrollment], meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1, hasNext: false, hasPrevious: false } };

function renderDashboard() {
  return render(
    <MemoryRouter>
      <StudentDashboardPage locale="en" />
    </MemoryRouter>,
  );
}

describe('StudentDashboardPage', () => {
  const refreshUser = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      user,
      isAuthenticated: true,
      isLoading: false,
      error: null,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      refreshUser,
      clearError: vi.fn(),
    });
    vi.mocked(apiClient.get).mockResolvedValue(profile);
    vi.mocked(listAllMyEnrollments).mockResolvedValue([enrollment]);
    vi.mocked(getNotifications).mockResolvedValue([]);
  });

  afterEach(() => cleanup());

  it('loads real profile, active course and weekly meeting data', async () => {
    renderDashboard();

    expect((await screen.findAllByText('Computer Science')).length).toBeGreaterThan(0);
    expect(screen.getByText('College of Science')).toBeTruthy();
    expect(screen.getByText('CS1 · SEC-1')).toBeTruthy();
    expect(screen.getByText('Monday · 09:00–10:00')).toBeTruthy();
    expect(screen.getByRole('link', { name: /CS1/ })).toBeTruthy();
    expect(apiClient.get).toHaveBeenCalledWith(
      '/students/me/academic-profile',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(listAllMyEnrollments).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(academicCatalogClient.getMyPlacement).not.toHaveBeenCalled();
  });

  it('shows loading feedback while the profile request is pending', () => {
    vi.mocked(apiClient.get).mockReturnValue(new Promise(() => {}));
    renderDashboard();
    expect(screen.getByText('Loading academic profile...')).toBeTruthy();
  });

  it('loads account notifications and marks an unread notification as read', async () => {
    vi.mocked(getNotifications).mockResolvedValue([{
      id: 'notification-1',
      type: 'academic',
      title: 'Registration reminder',
      body: 'Review your course registration.',
      status: 'delivered',
      readAt: null,
    }]);
    vi.mocked(markNotificationRead).mockResolvedValue({
      id: 'notification-1',
      readAt: '2026-12-01T10:00:00Z',
    });

    renderDashboard();
    expect(await screen.findByText('Registration reminder')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
    expect(await screen.findByText('Read 2026-12-01T10:00:00Z')).toBeTruthy();
    expect(markNotificationRead).toHaveBeenCalledWith('notification-1');
  });

  it('shows an explicit disabled state when academic operations are disabled', async () => {
    vi.mocked(listAllMyEnrollments).mockRejectedValue(
      new ApiError('Academic operations are disabled in this environment.', 'HTTP_503', 503),
    );
    renderDashboard();
    expect(await screen.findByText('This academic feature is disabled in this environment.')).toBeTruthy();
    expect(screen.queryByText('CS1 · SEC-1')).toBeNull();
  });

  it('offers retry after a profile load failure', async () => {
    vi.mocked(apiClient.get)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(profile);
    renderDashboard();
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect((await screen.findAllByText('Computer Science')).length).toBeGreaterThan(0);
    expect(apiClient.get).toHaveBeenCalledTimes(2);
  });

  it('refreshes auth for a revoked session', async () => {
    vi.mocked(apiClient.get).mockRejectedValue(
      new ApiError('Session revoked', 'SESSION_REVOKED', 403),
    );
    renderDashboard();
    expect(await screen.findByText('A valid session is required to view this information.')).toBeTruthy();
    expect(refreshUser).toHaveBeenCalledOnce();
  });

  it('shows authorization failures without treating them as empty records', async () => {
    vi.mocked(listAllMyEnrollments).mockRejectedValue(
      new ApiError('Forbidden', 'FORBIDDEN', 403),
    );
    renderDashboard();
    expect(await screen.findByText('You are not authorized to view this academic information.')).toBeTruthy();
    expect(screen.queryByText('No active enrollments were returned for your account.')).toBeNull();
  });
});
