import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { listAllMySections } from '../../services/academicOperationsClient';
import { createExamination, listInstructorExaminations } from '../../services/assessmentClient';
import { InstructorExamsPage } from './InstructorExamsPage';

vi.mock('../../components/scaffold/PortalPage', async () => {
  const {CourseWorkspaceLinks}=await import('../../components/academic/CourseWorkspaceLinks');
  return {PortalPage: ({children,title,courseWorkspace}:{children?:React.ReactNode;title?:string;courseWorkspace?:React.ComponentProps<typeof CourseWorkspaceLinks>}) => <main><h1>{title}</h1>{courseWorkspace&&<CourseWorkspaceLinks {...courseWorkspace} locale="en"/>}{children}</main>};
});
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({ listAllMySections: vi.fn() }));
vi.mock('../../services/assessmentClient', () => ({
  createExamination: vi.fn(),
  listInstructorExaminations: vi.fn(),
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
  vi.mocked(listInstructorExaminations).mockResolvedValue([]);
  vi.mocked(createExamination).mockResolvedValue({ id: 'exam-1', status: 'draft' });
});

afterEach(() => cleanup());

describe('InstructorExamsPage', () => {
  it('creates an examination for an assigned section with validated dates and configured assessment values', async () => {
    render(
      <MemoryRouter>
        <InstructorExamsPage locale="en" />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByText('Add',{selector:'summary'}));
    fireEvent.click(screen.getByText('Examination',{selector:'a'}));
    fireEvent.change(await screen.findByLabelText('Examination type'), { target: { value: 'final' } });
    fireEvent.change(screen.getByLabelText('Exam title (Arabic)'), { target: { value: 'الاختبار النهائي' } });
    fireEvent.change(screen.getByLabelText('Exam title (English)'), { target: { value: 'Final Exam' } });
    fireEvent.change(screen.getByLabelText('Duration (minutes)'), { target: { value: '90' } });
    fireEvent.change(screen.getByLabelText('Starts at'), { target: { value: '2027-01-10T09:00' } });
    fireEvent.change(screen.getByLabelText('Ends at'), { target: { value: '2027-01-10T10:30' } });
    fireEvent.change(screen.getByLabelText('Total marks'), { target: { value: '75' } });
    fireEvent.change(screen.getByLabelText('Maximum attempts'), { target: { value: '2' } });
    fireEvent.click(screen.getByLabelText('Require online proctoring'));
    fireEvent.click(screen.getByRole('button', { name: 'Create Examination Draft' }));

    await waitFor(() => expect(createExamination).toHaveBeenCalledWith({
      sectionId: section.id,
      titleAr: 'الاختبار النهائي',
      titleEn: 'Final Exam',
      type: 'final',
      durationMinutes: 90,
      maxAttempts: 2,
      totalMarks: 75,
      startsAt: new Date('2027-01-10T09:00').toISOString(),
      endsAt: new Date('2027-01-10T10:30').toISOString(),
      requiresProctoring: true,
    }));
    expect(toast.success).toHaveBeenCalledWith('Examination draft created.');
  });
});
