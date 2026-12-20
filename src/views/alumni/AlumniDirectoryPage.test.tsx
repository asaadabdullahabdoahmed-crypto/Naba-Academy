import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AlumniDirectoryPage } from './AlumniDirectoryPage';

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({
    isAr: false,
    t: (key: string) => key.split('.').at(-1),
  }),
}));

vi.mock('../../services/remainingAcademicClient', () => ({
  getAlumniDirectory: vi.fn(),
}));

import { getAlumniDirectory } from '../../services/remainingAcademicClient';

describe('AlumniDirectoryPage', () => {
  it('loads opted-in alumni and filters by professional profile fields', async () => {
    vi.mocked(getAlumniDirectory).mockResolvedValue([
      {
        nameAr: 'خريج',
        nameEn: 'Graduate One',
        employmentStatus: 'employed',
        employer: 'Naba Labs',
        jobTitle: 'Engineer',
      },
      {
        nameAr: 'خريجة',
        nameEn: 'Graduate Two',
        employmentStatus: null,
        employer: null,
        jobTitle: null,
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/en/alumni/directory']}>
        <AlumniDirectoryPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Graduate One' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Graduate Two' })).toBeTruthy();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'naba' } });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Graduate One' })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Graduate Two' })).toBeNull();
    });
  });
});
