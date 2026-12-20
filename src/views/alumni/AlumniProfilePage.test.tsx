import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AlumniProfilePage } from './AlumniProfilePage';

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
  getAlumniProfile: vi.fn(),
  updateAlumniProfile: vi.fn(),
}));

import { getAlumniProfile, updateAlumniProfile } from '../../services/remainingAcademicClient';

describe('AlumniProfilePage', () => {
  it('loads identity and saves profile fields with explicit directory visibility', async () => {
    vi.mocked(getAlumniProfile).mockResolvedValue({
      nameAr: 'خريج',
      nameEn: 'Graduate',
      email: 'graduate@example.test',
      directoryVisible: false,
      employmentStatus: 'employed',
      employer: 'Example',
      jobTitle: 'Engineer',
      linkedinUrl: null,
    });
    vi.mocked(updateAlumniProfile).mockResolvedValue({ id: 'profile-1' });

    render(
      <MemoryRouter initialEntries={['/en/alumni/profile']}>
        <AlumniProfilePage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Graduate')).toBeTruthy();
    fireEvent.change(screen.getByDisplayValue('Example'), { target: { value: 'Naba Labs' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'saveProfile' }));

    await waitFor(() => {
      expect(updateAlumniProfile).toHaveBeenCalledWith({
        directoryVisible: true,
        employmentStatus: 'employed',
        employer: 'Naba Labs',
        jobTitle: 'Engineer',
        linkedinUrl: '',
      });
    });
    expect(toast.success).toHaveBeenCalled();
  });
});
