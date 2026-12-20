import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { listAppealsForReview, reviewAcademicAppeal } from '../../services/academicWorkflowClient';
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
  reviewAcademicAppeal: vi.fn(),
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
const toast = { success: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast } as never);
  vi.mocked(listAppealsForReview).mockResolvedValue([appeal]);
  vi.mocked(reviewAcademicAppeal).mockResolvedValue({
    id: appeal.id,
    status: 'accepted',
    decisionNotes: 'Reviewed against the record.',
    resolvedAt: '2026-12-02T10:00:00.000Z',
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

  it('explains that violation cases cannot be listed by the current service', async () => {
    render(
      <MemoryRouter>
        <DepartmentAppealsPage locale="en" />
      </MemoryRouter>,
    );
    await screen.findByText(appeal.reason);
    fireEvent.click(screen.getByRole('button', { name: 'Violations & Inquiries' }));
    expect(screen.getByText('Violation review list is not connected')).toBeTruthy();
  });
});
