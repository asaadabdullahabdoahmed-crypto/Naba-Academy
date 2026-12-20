import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { createAppeal, listMyAppeals } from '../../services/academicWorkflowClient';
import { createSupportTicket } from '../../services/remainingAcademicClient';
import { StudentAppealsPage } from './StudentAppealsPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicWorkflowClient', () => ({
  createAppeal: vi.fn(),
  listMyAppeals: vi.fn(),
}));
vi.mock('../../services/remainingAcademicClient', () => ({ createSupportTicket: vi.fn() }));

const toast = { success: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast } as never);
  vi.mocked(listMyAppeals).mockResolvedValue([]);
  vi.mocked(createAppeal).mockResolvedValue({ id: 'appeal-1' });
  vi.mocked(createSupportTicket).mockResolvedValue({ id: 'ticket-1' });
});

afterEach(() => cleanup());

describe('StudentAppealsPage', () => {
  it('sends non-grade categories to academic support instead of creating invalid grade appeals', async () => {
    render(
      <MemoryRouter>
        <StudentAppealsPage locale="en" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Appeal type'), { target: { value: 'ABSENCE' } });
    expect((screen.getByLabelText('Academic record UUID') as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Appeal details'), { target: { value: 'I missed the lecture due to illness.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Request' }));

    await waitFor(() => expect(createSupportTicket).toHaveBeenCalledWith(
      'academic_advising',
      'Attendance inquiry',
      'I missed the lecture due to illness.',
      'normal',
    ));
    expect(createAppeal).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('does not constitute approval'));
  });

  it('requires an academic record and creates a grade appeal through the academic workflow', async () => {
    render(
      <MemoryRouter>
        <StudentAppealsPage locale="en" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Academic record UUID'), { target: { value: 'record-1' } });
    fireEvent.change(screen.getByLabelText('Appeal details'), { target: { value: 'Please review this grade.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Request' }));

    await waitFor(() => expect(createAppeal).toHaveBeenCalledWith('record-1', 'Please review this grade.'));
    expect(createSupportTicket).not.toHaveBeenCalled();
  });
});
