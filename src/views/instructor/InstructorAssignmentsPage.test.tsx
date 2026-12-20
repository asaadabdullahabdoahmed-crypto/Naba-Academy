import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { listAllMySections } from '../../services/academicOperationsClient';
import {
  createAssignment,
  gradeAssignmentSubmission,
  listAssignmentSubmissions,
  listInstructorAssignments,
  publishAssignment,
} from '../../services/academicWorkflowClient';
import { InstructorAssignmentsPage } from './InstructorAssignmentsPage';
import { InstructorGradingPage } from './InstructorGradingPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({ listAllMySections: vi.fn() }));
vi.mock('../../services/academicWorkflowClient', () => ({
  createAssignment: vi.fn(),
  createSubmissionDownloadUrl: vi.fn(),
  gradeAssignmentSubmission: vi.fn(),
  listAssignmentSubmissions: vi.fn(),
  listInstructorAssignments: vi.fn(),
  publishAssignment: vi.fn(),
}));

const section = {
  id: 'section-1',
  courseOfferingId: 'offering-1',
  code: 'SEC-1',
  capacity: 10,
  status: 'open' as const,
  schedule: [],
  enrollmentOpensAt: null,
  enrollmentClosesAt: null,
  course: { id: 'course-1', code: 'CS1', nameAr: 'مقرر', nameEn: 'Course One', departmentId: 'department-1' },
  term: { id: 'term-1', code: 'TERM-1', nameAr: 'الفصل', nameEn: 'Term One', startsOn: '2026-01-01', endsOn: '2026-12-31', status: 'active' as const },
};

const assignment = {
  id: 'assignment-1',
  sectionId: section.id,
  titleAr: 'واجب',
  titleEn: 'Essay One',
  briefAr: 'الوصف',
  briefEn: 'Write an essay.',
  dueAt: '2027-01-01T10:00:00.000Z',
  maxPoints: 20,
  allowLate: false,
  status: 'draft' as const,
  createdAt: '2026-12-20T10:00:00.000Z',
  section: {
    id: section.id,
    code: section.code,
    course: { id: 'course-1', code: 'CS1', nameAr: 'مقرر', nameEn: 'Course One' },
    term: { id: 'term-1', code: 'TERM-1', nameAr: 'الفصل', nameEn: 'Term One' },
  },
};

const toast = { success: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast } as never);
  vi.mocked(listAllMySections).mockResolvedValue([section]);
  vi.mocked(listInstructorAssignments).mockResolvedValue([assignment]);
  vi.mocked(listAssignmentSubmissions).mockResolvedValue([]);
  vi.mocked(publishAssignment).mockResolvedValue({ id: assignment.id });
  vi.mocked(createAssignment).mockResolvedValue({ id: 'assignment-2' });
  vi.mocked(gradeAssignmentSubmission).mockResolvedValue({ id: 'submission-1', status: 'graded' });
});

afterEach(() => cleanup());

describe('InstructorAssignmentsPage', () => {
  it('loads real assigned-section assignments and publishes a draft only after the API accepts it', async () => {
    render(
      <MemoryRouter>
        <InstructorAssignmentsPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Essay One')).toBeTruthy();
    expect(listInstructorAssignments).toHaveBeenCalledWith(section.id, expect.any(AbortSignal));

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(publishAssignment).toHaveBeenCalledWith(assignment.id));
    expect(toast.success).toHaveBeenCalledWith('Assignment published.');
  });

  it('creates a bilingual assignment draft with the selected assigned section and due date', async () => {
    render(
      <MemoryRouter>
        <InstructorAssignmentsPage locale="en" />
      </MemoryRouter>,
    );
    await screen.findByText('Essay One');

    fireEvent.change(screen.getByLabelText('Assigned section'), { target: { value: section.id } });
    fireEvent.change(screen.getByLabelText('Arabic title'), { target: { value: 'واجب جديد' } });
    fireEvent.change(screen.getByLabelText('English title'), { target: { value: 'New task' } });
    fireEvent.change(screen.getByLabelText('Arabic assignment brief'), { target: { value: 'الوصف الجديد' } });
    fireEvent.change(screen.getByLabelText('English assignment brief'), { target: { value: 'New brief' } });
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2027-02-01T10:00' } });
    fireEvent.change(screen.getByLabelText('Maximum points'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));

    await waitFor(() => expect(createAssignment).toHaveBeenCalledWith(expect.objectContaining({
      sectionId: section.id,
      titleAr: 'واجب جديد',
      titleEn: 'New task',
      briefAr: 'الوصف الجديد',
      briefEn: 'New brief',
      maxPoints: 25,
    })));
  });

  it('loads and grades real submissions in the grade center without showing assignment publishing controls', async () => {
    vi.mocked(listAssignmentSubmissions).mockResolvedValue([{
      id: 'submission-1',
      studentUserId: 'student-1',
      studentNameAr: 'طالب',
      studentNameEn: 'Student One',
      status: 'submitted',
      awardedPoints: null,
      feedback: null,
      submittedAt: '2026-12-20T10:00:00.000Z',
      gradedAt: null,
    }]);

    render(
      <MemoryRouter>
        <InstructorGradingPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Gradebook & Grading Center')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Create assignment draft' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Review submissions' }));
    expect(await screen.findByText('Student One')).toBeTruthy();
    fireEvent.change(await screen.findByLabelText('Awarded points'), { target: { value: '18' } });
    fireEvent.change(screen.getByLabelText('Feedback'), { target: { value: 'Good work' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save grade' }));

    await waitFor(() => expect(gradeAssignmentSubmission).toHaveBeenCalledWith(
      'submission-1',
      18,
      'Good work',
    ));
  });
});
