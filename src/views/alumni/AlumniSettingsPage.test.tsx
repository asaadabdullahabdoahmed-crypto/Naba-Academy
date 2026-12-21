import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlumniSettingsPage } from './AlumniSettingsPage';
import { getAlumniProfile, updateAlumniProfile } from '../../services/remainingAcademicClient';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false }),
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }),
}));
vi.mock('../../services/remainingAcademicClient', () => ({
  getAlumniProfile: vi.fn(),
  updateAlumniProfile: vi.fn(),
}));

describe('AlumniSettingsPage', () => {
  beforeEach(() => {
    vi.mocked(getAlumniProfile).mockResolvedValue({
      nameAr: 'خريج',
      nameEn: 'Alumni',
      email: 'alumni@naba.test',
      directoryVisible: false,
      employmentStatus: null,
      employer: null,
      jobTitle: null,
      linkedinUrl: null,
    });
    vi.mocked(updateAlumniProfile).mockResolvedValue({ id: 'profile-1' });
  });

  afterEach(() => cleanup());

  it('loads and persists directory visibility', async () => {
    render(
      <MemoryRouter>
        <AlumniSettingsPage locale="en" />
      </MemoryRouter>,
    );

    const checkbox = await screen.findByRole('checkbox', { name: 'Show profile in alumni directory' });
    expect((checkbox as HTMLInputElement).checked).toBe(false);
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: 'Save Preferences' }));

    await vi.waitFor(() => {
      expect(updateAlumniProfile).toHaveBeenCalledWith({ directoryVisible: true });
    });
  });
});
