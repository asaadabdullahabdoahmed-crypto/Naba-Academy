import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AlumniMentorshipPage } from './AlumniMentorshipPage';

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({
    isAr: false,
    t: (key: string) => key.split('.').at(-1),
  }),
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast }),
}));
vi.mock('../../services/remainingAcademicClient', () => ({
  createSupportTicket: vi.fn(),
  getTicketInbox: vi.fn(),
}));

import { createSupportTicket, getTicketInbox } from '../../services/remainingAcademicClient';

describe('AlumniMentorshipPage support workflow', () => {
  it('submits a support request and displays persisted tickets', async () => {
    vi.mocked(getTicketInbox)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        id: 'ticket-1',
        subject: 'Career records',
        description: 'Please help update my details.',
        status: 'open',
        priority: 'normal',
      }]);
    vi.mocked(createSupportTicket).mockResolvedValue({ id: 'ticket-1' });

    render(
      <MemoryRouter initialEntries={['/en/alumni/support']}>
        <AlumniMentorshipPage locale="en" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('subject'), { target: { value: 'Career records' } });
    fireEvent.change(screen.getByLabelText('description'), {
      target: { value: 'Please help update my details.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() => {
      expect(createSupportTicket).toHaveBeenCalledWith(
        'alumni_support',
        'Career records',
        'Please help update my details.',
        'normal',
      );
      expect(screen.getByRole('heading', { name: 'Career records' })).toBeTruthy();
    });
    expect(toast.success).toHaveBeenCalled();
  });
});
