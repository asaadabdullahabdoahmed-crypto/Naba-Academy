import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../context/AuthContext';
import { academicOperationsClient } from '../../services/academicOperationsClient';
import { AdminAcademicOperationsPage } from './AdminAcademicOperationsPage';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false }),
}));

vi.mock('../../services/academicOperationsClient', () => ({
  academicOperationsClient: {
    listSections: vi.fn(),
    listTeachers: vi.fn(),
    listStudents: vi.fn(),
    getSection: vi.fn(),
    createSection: vi.fn(),
    updateSection: vi.fn(),
    assignTeacher: vi.fn(),
    adminEnrollStudent: vi.fn(),
    closeSection: vi.fn(),
    openSection: vi.fn(),
    unassignTeacher: vi.fn(),
    adminCancelEnrollment: vi.fn(),
  },
}));

const operations = vi.mocked(academicOperationsClient);

const page = <T,>(data: T[]) => ({
  data,
  meta: {
    page: 1,
    pageSize: 100,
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
  capacity: 20,
  activeEnrollmentCount: 1,
  status: 'planned' as const,
  schedule: [],
  enrollmentOpensAt: null,
  enrollmentClosesAt: null,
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
    status: 'planned' as const,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useAuth).mockReturnValue({ user: null } as never);
  operations.listSections.mockResolvedValue({
    data: [],
    meta: {
      page: 1,
      pageSize: 100,
      totalItems: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    },
  });
});

afterEach(() => cleanup());

describe('AdminAcademicOperationsPage', () => {
  it('surfaces section creation errors when no section is selected', async () => {
    operations.createSection.mockRejectedValue(new Error('request failed'));
    render(<AdminAcademicOperationsPage locale="en" />);

    fireEvent.change(screen.getByLabelText('Authorized department ID'), {
      target: { value: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Load sections' }));
    await waitFor(() => expect(operations.listSections).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText('Course offering ID'), {
      target: { value: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
    });
    fireEvent.change(screen.getByLabelText('Section code'), { target: { value: 'SEC-1' } });
    fireEvent.change(screen.getByLabelText('Capacity'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create planned section' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'The request failed. Check the service and retry.',
    );
  });

  it('loads persisted sections using the authenticated department scope and supports teacher assignment', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: {
        roles: [{ code: 'department_head', scopeType: 'department', scopeId: 'department-1' }],
      },
    } as never);
    operations.listSections.mockResolvedValue(page([section]));
    operations.getSection.mockResolvedValue(section);
    operations.listTeachers.mockResolvedValue(page([]));
    operations.listStudents.mockResolvedValue(page([]));
    operations.assignTeacher.mockResolvedValue({});

    render(<AdminAcademicOperationsPage locale="en" portalKey="department" mode="assignments" />);

    expect(await screen.findByText('SEC-1 · Course One')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Teaching Assignments' })).toBeTruthy();
    expect(screen.queryByLabelText('Authorized department ID')).toBeNull();
    expect(operations.listSections).toHaveBeenCalledWith(
      expect.objectContaining({ departmentId: 'department-1' }),
      expect.any(AbortSignal),
    );

    fireEvent.click(screen.getByRole('button', { name: /SEC-1 · Course One/ }));
    fireEvent.change(await screen.findByLabelText('Teacher user ID'), {
      target: { value: 'teacher-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }));

    await waitFor(() => {
      expect(operations.assignTeacher).toHaveBeenCalledWith('section-1', 'teacher-1');
    });
  });

  it('does not request or expose section management without an assigned department scope', async () => {
    vi.mocked(useAuth).mockReturnValue({ user: { roles: [] } } as never);
    render(<AdminAcademicOperationsPage locale="en" portalKey="department" />);

    expect((await screen.findByRole('alert')).textContent).toContain('No active department-scoped role assignment');
    expect(operations.listSections).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Create planned section' })).toBeNull();
  });

  it('identifies formal petition approvals as unavailable instead of reporting an empty queue', () => {
    render(<AdminAcademicOperationsPage locale="en" portalKey="department" mode="enrollments" />);

    expect(screen.getByRole('status').textContent).toContain('Prerequisite waivers, credit overloads and course-substitution petitions are not supported');
    expect(screen.queryByText('No pending petitions awaiting decision')).toBeNull();
  });
});

it('prefills the linked department and offering without creating a section', async () => {
  const department = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const offering = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const previous = window.location.href;
  try {
    window.history.replaceState({}, '', '/ar/admin/sections?departmentId=' + department + '&offeringId=' + offering);
    render(<AdminAcademicOperationsPage locale="en" />);
    await waitFor(() => expect(operations.listSections).toHaveBeenCalledWith(expect.objectContaining({ departmentId: department }), expect.any(AbortSignal)));
    expect((screen.getByLabelText('Course offering ID') as HTMLInputElement).value).toBe(offering);
    expect(operations.createSection).not.toHaveBeenCalled();
  } finally {
    window.history.replaceState({}, '', previous);
  }
});
