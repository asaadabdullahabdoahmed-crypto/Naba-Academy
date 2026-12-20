import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import {
  createAssignmentUploadUrl,
  listMyAssignments,
  submitAssignment,
} from '../../services/academicWorkflowClient';
import { StudentAssignmentsPage } from './StudentAssignmentsPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicWorkflowClient', () => ({
  createAssignmentUploadUrl: vi.fn(),
  listMyAssignments: vi.fn(),
  submitAssignment: vi.fn(),
}));

const assignment = {
  id: 'assignment-1',
  sectionId: 'section-1',
  titleAr: 'واجب',
  titleEn: 'Essay One',
  briefAr: 'الوصف',
  briefEn: 'Write an essay.',
  dueAt: '2027-01-01T10:00:00.000Z',
  maxPoints: 20,
  allowLate: false,
  status: 'published' as const,
  createdAt: '2026-12-20T10:00:00.000Z',
  section: {
    id: 'section-1',
    code: 'SEC-1',
    course: { id: 'course-1', code: 'CS1', nameAr: 'مقرر', nameEn: 'Course One' },
    term: { id: 'term-1', code: 'TERM-1', nameAr: 'الفصل', nameEn: 'Term One' },
  },
  submission: null,
};

const toast = { success: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast } as never);
  vi.mocked(listMyAssignments).mockResolvedValue([assignment]);
  vi.mocked(createAssignmentUploadUrl).mockResolvedValue({
    key: 'assignments/private-key',
    uploadUrl: 'https://storage.test/upload',
    expiresInSeconds: 900,
  });
  vi.mocked(submitAssignment).mockResolvedValue({ id: 'submission-1' });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('StudentAssignmentsPage', () => {
  it('shows persisted published assignment data and uploads then submits the selected file', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter>
        <StudentAssignmentsPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Essay One')).toBeTruthy();
    expect(screen.getByText('Write an essay.')).toBeTruthy();
    const file = new File(['work'], 'essay.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Submission file for Essay One'), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit assignment' }));

    await waitFor(() => {
      expect(createAssignmentUploadUrl).toHaveBeenCalledWith('assignment-1', 'essay.pdf', 'application/pdf');
      expect(fetchMock).toHaveBeenCalledWith('https://storage.test/upload', expect.objectContaining({ method: 'PUT', body: file }));
      expect(submitAssignment).toHaveBeenCalledWith('assignment-1', 'assignments/private-key');
    });
    expect(toast.success).toHaveBeenCalledWith('Assignment submission recorded.');
  });
});
