import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdminSupportPage } from './AdminSupportPage';

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false }),
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast }),
}));
vi.mock('../../services/remainingAcademicClient', () => ({
  getTicketList: vi.fn(),
  updateAdminSupportTicket: vi.fn(),
}));

import { getTicketList, updateAdminSupportTicket } from '../../services/remainingAcademicClient';

describe('AdminSupportPage', () => {
  it('loads tickets and persists a resolution through the protected admin API', async () => {
    vi.mocked(getTicketList).mockResolvedValue([{
      id: 'ticket-1',
      requesterUserId: 'student-1',
      subject: 'Access issue',
      description: 'Unable to open the course.',
      status: 'open',
      priority: 'normal',
      assignedToUserId: null,
      resolution: null,
      createdAt: '2026-12-01T10:00:00Z',
    }]);
    vi.mocked(updateAdminSupportTicket).mockResolvedValue({
      id: 'ticket-1',
      status: 'resolved',
      priority: 'normal',
    });

    render(
      <MemoryRouter initialEntries={['/en/admin/support']}>
        <AdminSupportPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Access issue')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'resolved' } });
    fireEvent.change(screen.getByLabelText('Resolution note'), { target: { value: 'Restored access.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save ticket changes' }));

    await waitFor(() => {
      expect(updateAdminSupportTicket).toHaveBeenCalledWith('ticket-1', {
        status: 'resolved',
        priority: 'normal',
        assignedToUserId: undefined,
        resolution: 'Restored access.',
      });
    });
    expect(toast.success).toHaveBeenCalledWith('Support ticket updated.');
  });
});
