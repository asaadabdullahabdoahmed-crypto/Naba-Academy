import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { ApiError } from '../../services/apiClient';
import {
  listAppealsForReview,
  listViolationsForReview,
  reviewAcademicAppeal,
  reviewAcademicViolation,
} from '../../services/academicWorkflowClient';
import { DepartmentAppealsPage } from './DepartmentAppealsPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicWorkflowClient', () => ({
  listAppealsForReview: vi.fn(),
  listViolationsForReview: vi.fn(),
  reviewAcademicAppeal: vi.fn(),
  reviewAcademicViolation: vi.fn(),
}));

const appeal = {
  id: 'appeal-1',
  studentUserId: 'student-1',
  academicRecordId: 'record-1',
  reason: 'Please review my published result.',
  status: 'submitted' as const,
  reviewedByUserId: null,
  decisionNotes: null,
  submittedAt: '2026-12-01T10:00:00.000Z',
  resolvedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
};
const violation = {
  id: 'violation-1',
  studentUserId: 'student-2',
  sectionId: 'section-1',
  attemptId: null,
  violationType: 'manual_report',
  description: 'Requires human review.',
  status: 'reported' as const,
  reportedByUserId: 'instructor-1',
  reviewedByUserId: null,
  decisionNotes: null,
  reportedAt: '2026-12-01T11:00:00.000Z',
  resolvedAt: null,
};
const toast = { success: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast } as never);
  vi.mocked(listAppealsForReview).mockResolvedValue([appeal]);
  vi.mocked(listViolationsForReview).mockResolvedValue([violation]);
  vi.mocked(reviewAcademicAppeal).mockResolvedValue({
    id: appeal.id,
    status: 'accepted',
    decisionNotes: 'Reviewed against the record.',
    resolvedAt: '2026-12-02T10:00:00.000Z',
  });
  vi.mocked(reviewAcademicViolation).mockResolvedValue({
    id: violation.id,
    status: 'dismissed',
    decisionNotes: 'Reviewed by the department.',
    resolvedAt: '2026-12-02T11:00:00.000Z',
  });
});

afterEach(() => cleanup());

describe('DepartmentAppealsPage', () => {
  it('loads scoped grade appeals and persists a review decision', async () => {
    render(
      <MemoryRouter>
        <DepartmentAppealsPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText(appeal.reason)).toBeTruthy();
    expect(screen.getByText(appeal.studentUserId)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Decision notes'), {
      target: { value: 'Reviewed against the record.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => expect(reviewAcademicAppeal).toHaveBeenCalledWith(
      appeal.id,
      'accepted',
      'Reviewed against the record.',
    ));
    expect(toast.success).toHaveBeenCalledWith('Appeal decision saved.');
    expect(await screen.findByText('accepted')).toBeTruthy();
    expect(screen.getByText('Reviewed against the record.')).toBeTruthy();
  });

  it('shows a disabled-feature state instead of claiming there are no appeals', async () => {
    vi.mocked(listAppealsForReview).mockRejectedValue(
      new ApiError('Academic workflows are not enabled.', 'ACADEMIC_WORKFLOWS_DISABLED', 403),
    );
    render(
      <MemoryRouter>
        <DepartmentAppealsPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('This academic feature is disabled in this environment.')).toBeTruthy();
    expect(screen.queryByText('No grade appeals available for review')).toBeNull();
  });

  it('loads scoped violations and persists a human review decision', async () => {
    render(
      <MemoryRouter>
        <DepartmentAppealsPage locale="en" />
      </MemoryRouter>,
    );
    await screen.findByText(appeal.reason);
    fireEvent.click(screen.getByRole('button', { name: 'Violations & Inquiries' }));
    expect(await screen.findByText(violation.description)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Human review notes'), {
      target: { value: 'Reviewed by the department.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    await waitFor(() => expect(reviewAcademicViolation).toHaveBeenCalledWith(
      violation.id,
      'dismissed',
      'Reviewed by the department.',
    ));
    expect(toast.success).toHaveBeenCalledWith('Violation review decision saved.');
    expect(await screen.findByText('dismissed')).toBeTruthy();
  });
});
