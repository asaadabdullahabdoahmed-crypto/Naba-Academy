import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdminAdmissionsPage } from './AdminAdmissionsPage';

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({
    t: (key: string) => key.split('.').at(-1),
    formatDate: (value: string) => value,
  }),
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast }),
}));
vi.mock('../../components/ui/dialog/ConfirmationDialog', () => ({
  ConfirmationDialog: ({ isOpen, onConfirm }: { isOpen: boolean; onConfirm: () => void }) =>
    isOpen ? <button type="button" onClick={onConfirm}>confirmDecision</button> : null,
}));
vi.mock('../../services/completeAcademicClient', () => ({
  listAdministrationAdmissions: vi.fn(),
  decideAdmission: vi.fn(),
}));

import { decideAdmission, listAdministrationAdmissions } from '../../services/completeAcademicClient';

describe('AdminAdmissionsPage', () => {
  it('loads applications and records a scoped administrative decision with notes', async () => {
    vi.mocked(listAdministrationAdmissions).mockResolvedValue([{
      id: '00000000-0000-4000-8000-000000000001',
      email: 'applicant@example.edu',
      programId: '00000000-0000-4000-8000-000000000002',
      status: 'submitted',
      submittedAt: '2026-12-01T10:00:00Z',
      decidedAt: null,
      decisionNotes: null,
      updatedAt: '2026-12-01T10:00:00Z',
    }]);
    vi.mocked(decideAdmission).mockResolvedValue({ id: '00000000-0000-4000-8000-000000000001' });

    render(
      <MemoryRouter initialEntries={['/en/admin/admissions']}>
        <AdminAdmissionsPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('applicant@example.edu')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('decisionNotes'), { target: { value: 'Reviewed' } });
    fireEvent.click(screen.getByRole('button', { name: 'recordDecision' }));
    fireEvent.click(screen.getByRole('button', { name: 'confirmDecision' }));

    await waitFor(() => {
      expect(decideAdmission).toHaveBeenCalledWith(
        '00000000-0000-4000-8000-000000000001',
        'accepted',
        'Reviewed',
      );
    });
    expect(toast.success).toHaveBeenCalledWith('decisionSaved');
  });
});
