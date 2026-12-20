import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { StudentAdvisingPage } from './StudentAdvisingPage';

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false }),
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }),
}));
vi.mock('../../services/remainingAcademicClient', () => ({
  createSupportTicket: vi.fn(),
}));

import { createSupportTicket } from '../../services/remainingAcademicClient';

describe('StudentAdvisingPage', () => {
  it('submits a real support-backed academic consultation', async () => {
    vi.mocked(createSupportTicket).mockResolvedValue({ id: 'ticket-1' });
    render(
      <MemoryRouter>
        <StudentAdvisingPage locale="en" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText('Provide details regarding your academic question or proposed study schedule...'), {
      target: { value: 'Which courses should I register next term?' },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Submit Support Request' }).closest('form')!);

    await waitFor(() => expect(createSupportTicket).toHaveBeenCalledWith(
      'academic_advising',
      'Academic planning consultation',
      'Which courses should I register next term?',
      'normal',
    ));
  });
});
