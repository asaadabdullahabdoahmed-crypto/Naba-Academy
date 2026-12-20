import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdminLibraryPage } from './AdminLibraryPage';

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
vi.mock('../../services/completeAcademicClient', () => ({
  createAdminLibraryResource: vi.fn(),
  listAdminLibraryResources: vi.fn(),
}));

import {
  createAdminLibraryResource,
  listAdminLibraryResources,
} from '../../services/completeAcademicClient';

describe('AdminLibraryPage', () => {
  it('loads the catalog and creates a resource through the administration API', async () => {
    vi.mocked(listAdminLibraryResources).mockResolvedValue([
      {
        id: 'resource-1',
        titleAr: 'كتاب',
        titleEn: 'Book',
        resourceType: 'book',
        isbn: null,
        status: 'available',
        createdAt: '2026-12-20T10:00:00Z',
      },
    ]);
    vi.mocked(createAdminLibraryResource).mockResolvedValue({
      id: 'resource-2',
      status: 'available',
    });

    render(
      <MemoryRouter initialEntries={['/en/admin/library']}>
        <AdminLibraryPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Book' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('titleArabic'), { target: { value: 'مرجع' } });
    fireEvent.change(screen.getByLabelText('titleEnglish'), { target: { value: 'Reference' } });
    fireEvent.click(screen.getByRole('button', { name: 'addResource' }));

    await waitFor(() => {
      expect(createAdminLibraryResource).toHaveBeenCalledWith({
        titleAr: 'مرجع',
        titleEn: 'Reference',
        resourceType: 'book',
        isbn: undefined,
      });
    });
    expect(toast.success).toHaveBeenCalled();
    await waitFor(() => expect(listAdminLibraryResources).toHaveBeenCalledTimes(2));
  });
});
