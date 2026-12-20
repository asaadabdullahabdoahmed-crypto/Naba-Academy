import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdminFinancePage } from './AdminFinancePage';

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
vi.mock('../../services/completeAcademicClient', () => ({
  listAdministrationFinanceEntries: vi.fn(),
  postFinanceEntry: vi.fn(),
}));

import {
  listAdministrationFinanceEntries,
  postFinanceEntry,
} from '../../services/completeAcademicClient';

describe('AdminFinancePage', () => {
  it('loads ledger entries and posts a valid minor-unit transaction', async () => {
    vi.mocked(listAdministrationFinanceEntries).mockResolvedValue([]);
    vi.mocked(postFinanceEntry).mockResolvedValue({ id: 'entry-1' });

    render(
      <MemoryRouter initialEntries={['/en/admin/finance']}>
        <AdminFinancePage locale="en" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('studentUserId'), {
      target: { value: '00000000-0000-4000-8000-000000000001' },
    });
    fireEvent.change(screen.getByLabelText('amountMinor'), { target: { value: '1250' } });
    fireEvent.change(screen.getByLabelText('description'), { target: { value: 'Tuition charge' } });
    fireEvent.click(screen.getByRole('button', { name: 'postEntry' }));

    await waitFor(() => {
      expect(postFinanceEntry).toHaveBeenCalledWith({
        studentUserId: '00000000-0000-4000-8000-000000000001',
        entryType: 'charge',
        amountMinor: 1250,
        currency: 'SAR',
        description: 'Tuition charge',
        reference: undefined,
      });
    });
    expect(toast.success).toHaveBeenCalledWith('entryPosted');
  });
});
