import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { academicOperationsClient, listAllMySections } from '../../services/academicOperationsClient';
import { listInstructorAttendance, recordAttendance } from '../../services/academicWorkflowClient';
import { InstructorAttendancePage } from './InstructorAttendancePage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({
  academicOperationsClient: { listStudents: vi.fn() },
  listAllMySections: vi.fn(),
}));
vi.mock('../../services/academicWorkflowClient', () => ({
  closeAttendanceSession: vi.fn(),
  createAttendanceSession: vi.fn(),
  listInstructorAttendance: vi.fn(),
  recordAttendance: vi.fn(),
}));

const section = {
  id: 'section-1',
  code: 'SEC-1',
  course: { id: 'course-1', code: 'CS1', nameAr: 'مقرر', nameEn: 'Course One' },
};
const toast = { success: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast } as never);
  vi.mocked(listAllMySections).mockResolvedValue([section] as never);
  vi.mocked(academicOperationsClient.listStudents).mockResolvedValue({
    data: [{
      studentUserId: 'student-1',
      enrollmentId: 'enrollment-1',
      nameAr: 'طالب',
      nameEn: 'Student One',
      enrolledAt: '2026-09-01T00:00:00.000Z',
    }],
    meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1, hasNext: false, hasPrevious: false },
  } as never);
  vi.mocked(listInstructorAttendance).mockResolvedValue([{
    id: 'session-1',
    sectionId: section.id,
    startsAt: '2026-12-20T09:00:00.000Z',
    closedAt: null,
    records: [],
  }]);
  vi.mocked(recordAttendance).mockResolvedValue({ id: 'record-1' });
});

afterEach(() => cleanup());

describe('InstructorAttendancePage', () => {
  it('loads assigned section rosters and records attendance for a selected session', async () => {
    render(
      <MemoryRouter>
        <InstructorAttendancePage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Student One')).toBeTruthy();
    expect(listInstructorAttendance).toHaveBeenCalledWith(section.id, expect.any(AbortSignal));
    fireEvent.change(screen.getByLabelText('Attendance status: Student One'), { target: { value: 'late' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(recordAttendance).toHaveBeenCalledWith('session-1', 'student-1', 'late'));
    expect(toast.success).toHaveBeenCalledWith('Attendance recorded.');
  });
});
