import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { listAllMySections, listAllStudentsInSection } from '../../services/academicOperationsClient';
import { getAcademicInbox, sendAcademicMessage } from '../../services/completeAcademicClient';
import { InstructorMessagesPage } from './InstructorMessagesPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({
  listAllMySections: vi.fn(),
  listAllStudentsInSection: vi.fn(),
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
  vi.mocked(listAllMySections).mockResolvedValue([section] as never);
  vi.mocked(listAllStudentsInSection).mockResolvedValue([{
    studentUserId: 'student-1',
    enrollmentId: 'enrollment-1',
    nameAr: 'طالب',
    nameEn: 'Student One',
    enrolledAt: '2026-09-01T00:00:00.000Z',
  }]);
  vi.mocked(getAcademicInbox).mockResolvedValue([{
    id: 'message-1',
    senderUserId: 'student-2',
    recipientUserId: 'teacher-1',
    subject: 'Question',
    body: 'Could you clarify the schedule?',
    sentAt: '2026-12-01T10:00:00.000Z',
    readAt: null,
  }]);
  vi.mocked(sendAcademicMessage).mockResolvedValue({ id: 'message-2' });
});

afterEach(() => cleanup());

describe('InstructorMessagesPage', () => {
  it('loads received messages and sends a direct message to an assigned-section student', async () => {
    render(
      <MemoryRouter>
        <InstructorMessagesPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Could you clarify the schedule?')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Student One · CS1 SEC-1' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Response' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'The class begins at 10.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => expect(sendAcademicMessage).toHaveBeenCalledWith(
      'student-1',
      'Response',
      'The class begins at 10.',
    ));
    expect(toast.success).toHaveBeenCalledWith('Message sent.');
  });
});
