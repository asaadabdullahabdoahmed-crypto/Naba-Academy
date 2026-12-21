import React from 'react';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';
import { ApiError } from '../../services/apiClient';
import { StudentCoursesPage } from './StudentCoursesPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({
  listAllMyEnrollments: vi.fn(),
}));
vi.mock('../../services/apiClient', () => ({
  ApiError: class ApiError extends Error {
    constructor(message: string, public code: string, public status: number) {
      super(message);
    }
  },
}));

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
    schedule: [{ dayOfWeek: 1, startsAt: '09:00', endsAt: '10:00' }],
    enrollmentOpensAt: null,
    enrollmentClosesAt: null,
    course: { id: 'course-1', code: 'CS1', nameAr: 'الحاسوب', nameEn: 'Computer Science', departmentId: 'dept-1' },
    term: { id: 'term-1', code: 'TERM-1', nameAr: 'الفصل الأول', nameEn: 'Term One', startsOn: '2026-01-01', endsOn: '2026-12-31', status: 'active' as const },
  },
};

const page = { data: [enrollment], meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1, hasNext: false, hasPrevious: false } };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listAllMyEnrollments).mockResolvedValue([enrollment]);
});
afterEach(() => cleanup());

function renderPage() {
  return render(<MemoryRouter><StudentCoursesPage locale="en" /></MemoryRouter>);
}

describe('StudentCoursesPage', () => {
  it('renders only server-backed active courses and links to the matching section details', async () => {
    renderPage();
    expect(await screen.findByText('Computer Science')).toBeTruthy();
    expect(screen.getByText('CS1')).toBeTruthy();
    expect(screen.getByText(/Term One · TERM-1/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Course details' }).getAttribute('href')).toBe('/en/student/courses/section-1');
  });

  it('filters returned active courses by code and term', async () => {
    renderPage();
    await screen.findByText('Computer Science');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your courses' }), { target: { value: 'TERM-1' } });
    expect(screen.getByText('Computer Science')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your courses' }), { target: { value: 'biology' } });
    expect(screen.getByText('No active courses match this search.')).toBeTruthy();
  });

  it('does not turn a disabled academic API response into an empty-courses state', async () => {
    vi.mocked(listAllMyEnrollments).mockRejectedValue(
      new ApiError('Academic operations are disabled in this environment.', 'HTTP_503', 503),
    );
    renderPage();
    expect(await screen.findByText('This academic feature is disabled in this environment.')).toBeTruthy();
    expect(screen.queryByText('No active course enrollments were returned.')).toBeNull();
  });
});
