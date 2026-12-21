import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { academicOperationsClient, listAllMyEnrollments } from '../../services/academicOperationsClient';
import { ApiError } from '../../services/apiClient';
import { useConfirm } from '../../components/ui/dialog';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false }),
}));

vi.mock('../../services/academicOperationsClient', () => ({
  academicOperationsClient: {
    listAvailableSections: vi.fn(),
    listMyEnrollments: vi.fn(),
    enrollMyself: vi.fn(),
    cancelMyEnrollment: vi.fn(),
  },
  listAllMyEnrollments: vi.fn(),
}));
vi.mock('../../components/ui/dialog', () => ({ useConfirm: vi.fn() }));

vi.mock('../../services/apiClient', () => ({
  ApiError: class ApiError extends Error {
    constructor(message: string, public code: string, public status: number) {
      super(message);
    }
  },
}));

const page = <T,>(data: T[]) => ({
  data,
  meta: {
    page: 1,
    pageSize: 20,
    totalItems: data.length,
    totalPages: data.length ? 1 : 0,
    hasNext: false,
    hasPrevious: false,
  },
});

const section = {
  id: 'section-1',
  courseOfferingId: 'offering-1',
  code: 'SEC-1',
  capacity: 10,
  activeEnrollmentCount: 9,
  seatsAvailable: 1,
  status: 'open' as const,
  schedule: [],
  enrollmentOpensAt: '2026-01-01T00:00:00.000Z',
  enrollmentClosesAt: '2027-01-01T00:00:00.000Z',
  course: {
    id: 'course-1',
    code: 'CS1',
    nameAr: 'مقرر',
    nameEn: 'Course One',
    departmentId: 'department-1',
  },
  term: {
    id: 'term-1',
    code: 'TERM-1',
    nameAr: 'الفصل',
    nameEn: 'Term One',
    startsOn: '2026-01-01',
    endsOn: '2026-12-31',
    status: 'active' as const,
  },
  canEnroll: true,
  eligibilityMessage: null,
};

const emptyEnrollments = page([]);
const operations = vi.mocked(academicOperationsClient);
const confirm = vi.mocked(useConfirm);
const confirmAction = vi.fn().mockResolvedValue(true);

let StudentRegistrationPage: typeof import('./StudentRegistrationPage').StudentRegistrationPage;

beforeEach(async () => {
  vi.clearAllMocks();
  confirmAction.mockClear();
  confirmAction.mockResolvedValue(true);
  confirm.mockReturnValue({ confirm: confirmAction });
  operations.listAvailableSections.mockResolvedValue(page([section]));
  vi.mocked(listAllMyEnrollments).mockResolvedValue([]);
  ({ StudentRegistrationPage } = await import('./StudentRegistrationPage'));
});

afterEach(() => cleanup());

describe('StudentRegistrationPage', () => {
  it('shows server-backed sections and does not report success when enrollment is rejected', async () => {
    operations.enrollMyself.mockRejectedValue(new ApiError('Enrollment window is not open', 'HTTP_409', 409));
    render(<StudentRegistrationPage locale="en" />);

    expect(await screen.findByText('CS1 · Section SEC-1')).toBeTruthy();
    expect(screen.getByText('Course One')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enroll' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Enrollment window is not open');
    expect(operations.enrollMyself).toHaveBeenCalledWith('section-1');
    expect(confirmAction).toHaveBeenCalledOnce();
    expect(operations.listAvailableSections).toHaveBeenCalledTimes(1);
  });

  it('confirms enrollment and shows success only after the backend accepts it', async () => {
    operations.enrollMyself.mockResolvedValue({});
    render(<StudentRegistrationPage locale="en" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Enroll' }));
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(confirmAction).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Confirm enrollment',
      confirmLabel: 'Enroll',
    }));
    expect(operations.enrollMyself).toHaveBeenCalledWith('section-1');
  });

  it('shows the disabled backend feature state without presenting mock sections', async () => {
    operations.listAvailableSections.mockRejectedValue(
      new ApiError('Academic operations are disabled in this environment.', 'HTTP_503', 503),
    );
    render(<StudentRegistrationPage locale="en" />);

    expect(await screen.findByText('This academic feature is disabled in this environment.')).toBeTruthy();
    expect(screen.queryByText('CS1 · Section SEC-1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Enroll' })).toBeNull();
    expect(listAllMyEnrollments).not.toHaveBeenCalled();
  });
});
