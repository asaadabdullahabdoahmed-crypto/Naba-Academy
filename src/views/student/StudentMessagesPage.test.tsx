import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { listAllMyEnrollments, listAllTeachersInSection } from '../../services/academicOperationsClient';
import { getAcademicInbox, sendAcademicMessage } from '../../services/completeAcademicClient';
import { StudentMessagesPage } from './StudentMessagesPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({
  listAllMyEnrollments: vi.fn(),
  listAllTeachersInSection: vi.fn(),
}));
vi.mock('../../services/completeAcademicClient', () => ({
  getAcademicInbox: vi.fn(),
  sendAcademicMessage: vi.fn(),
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
  vi.mocked(listAllMyEnrollments).mockResolvedValue([{
    enrollmentId: 'enrollment-1',
    status: 'active',
    enrolledAt: '2026-09-01T00:00:00.000Z',
    cancelledAt: null,
    section,
  }] as never);
  vi.mocked(listAllTeachersInSection).mockResolvedValue([{
    id: 'assignment-1',
    teacherUserId: 'teacher-1',
    teacherNameAr: 'محاضر',
    teacherNameEn: 'Instructor One',
    status: 'active',
    assignedAt: '2026-08-01T00:00:00.000Z',
    revokedAt: null,
  }]);
  vi.mocked(getAcademicInbox).mockResolvedValue([]);
  vi.mocked(sendAcademicMessage).mockResolvedValue({ id: 'message-1' });
});

afterEach(() => cleanup());

describe('StudentMessagesPage', () => {
  it('loads inbox and assigned instructors, then sends a message to the selected instructor', async () => {
    render(
      <MemoryRouter>
        <StudentMessagesPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('option', { name: 'Instructor One · CS1 SEC-1' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Course question' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Could you clarify this topic?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => expect(sendAcademicMessage).toHaveBeenCalledWith(
      'teacher-1',
      'Course question',
      'Could you clarify this topic?',
    ));
    expect(toast.success).toHaveBeenCalledWith('Message sent.');
  });
});
