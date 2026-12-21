import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AcademicEnrollment } from '../../contracts/academicOperations';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';
import { ApiError } from '../../services/apiClient';
import { StudentSchedulePage } from './StudentSchedulePage';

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

const section = (id: string, code: string, startsAt: string, endsAt: string): AcademicEnrollment => ({
  enrollmentId: `enrollment-${id}`,
  status: 'active' as const,
  enrolledAt: '2026-01-01T00:00:00.000Z',
  cancelledAt: null,
  section: {
    id: `section-${id}`,
    courseOfferingId: `offering-${id}`,
    code,
    capacity: 10,
    status: 'open' as const,
    schedule: [{ dayOfWeek: 1, startsAt, endsAt }],
    enrollmentOpensAt: null,
    enrollmentClosesAt: null,
    course: { id: `course-${id}`, code, nameAr: code, nameEn: `Course ${code}`, departmentId: 'dept-1' },
    term: { id: 'term-1', code: 'TERM-1', nameAr: 'الفصل', nameEn: 'Term One', startsOn: '2026-01-01', endsOn: '2026-12-31', status: 'active' as const },
  },
});

const page = (data: AcademicEnrollment[]) => ({ data, meta: { page: 1, pageSize: 100, totalItems: data.length, totalPages: 1, hasNext: false, hasPrevious: false } });

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => cleanup());

function renderPage() {
  return render(<MemoryRouter><StudentSchedulePage locale="en" /></MemoryRouter>);
}

describe('StudentSchedulePage', () => {
  it('builds a weekly agenda from real meeting data and flags overlapping classes', async () => {
    vi.mocked(listAllMyEnrollments).mockResolvedValue(
      [section('1', 'CS1', '09:00', '10:30'), section('2', 'MA1', '10:00', '11:00')],
    );
    renderPage();
    expect(await screen.findAllByText(/Overlap/)).toHaveLength(4);
    expect(screen.getAllByText('Monday').length).toBeGreaterThan(0);
    expect(screen.getAllByText('09:00–10:30')).toHaveLength(2);
  });

  it('shows a service-disabled state instead of claiming an empty schedule', async () => {
    vi.mocked(listAllMyEnrollments).mockRejectedValue(
      new ApiError('Academic operations are disabled in this environment.', 'HTTP_503', 503),
    );
    renderPage();
    expect(await screen.findByText('This academic feature is disabled in this environment.')).toBeTruthy();
    expect(screen.queryByText('No active enrollments were returned.')).toBeNull();
  });

  it('distinguishes enrolled sections with no schedule entries', async () => {
    const unscheduled = section('1', 'CS1', '09:00', '10:00');
    unscheduled.section.schedule = [];
    vi.mocked(listAllMyEnrollments).mockResolvedValue([unscheduled]);
    renderPage();
    expect(await screen.findByText('No meeting times are available for your active sections.')).toBeTruthy();
  });
});
