import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { StudentLibraryPage } from './StudentLibraryPage';

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false }),
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }),
}));
vi.mock('../../services/completeAcademicClient', () => ({
  listLibraryResources: vi.fn(),
  reserveLibraryResource: vi.fn(),
}));

import { listLibraryResources, reserveLibraryResource } from '../../services/completeAcademicClient';

describe('StudentLibraryPage', () => {
  it('searches the real catalog and reserves an available resource', async () => {
    vi.mocked(listLibraryResources).mockResolvedValue([{
      id: 'resource-1',
      titleAr: 'كتاب',
      titleEn: 'Found book',
      resourceType: 'book',
      isbn: '9780000000000',
      status: 'available',
    }]);
    vi.mocked(reserveLibraryResource).mockResolvedValue({ id: 'reservation-1' });

    render(
      <MemoryRouter>
        <StudentLibraryPage locale="en" />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Found book' });
    const search = screen.getByRole('searchbox', { name: 'Search the library catalog' });
    fireEvent.change(search, { target: { value: '  book  ' } });

    await waitFor(() => expect(listLibraryResources).toHaveBeenLastCalledWith('  book  '));
    fireEvent.click(screen.getByRole('button', { name: 'Reserve' }));

    await waitFor(() => expect(reserveLibraryResource).toHaveBeenCalledWith('resource-1'));
    await screen.findByRole('heading', { name: 'No available resources' });
  });

  it('shows a real service failure and retries the catalog request', async () => {
    vi.mocked(listLibraryResources)
      .mockRejectedValueOnce(new Error('Catalog unavailable'))
      .mockResolvedValueOnce([]);

    render(
      <MemoryRouter>
        <StudentLibraryPage locale="en" />
      </MemoryRouter>,
    );

    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await screen.findByRole('heading', { name: 'No available resources' });
    expect(listLibraryResources).toHaveBeenCalledTimes(2);
  });
});
