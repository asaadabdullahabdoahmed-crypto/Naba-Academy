import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdminReportsPage } from './AdminReportsPage';

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false }),
}));
vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../services/completeAcademicClient', () => ({
  getInstitutionalReport: vi.fn(),
}));

import { getInstitutionalReport } from '../../services/completeAcademicClient';

describe('AdminReportsPage', () => {
  it('renders policy-neutral counts returned by the institutional report API', async () => {
    vi.mocked(getInstitutionalReport).mockResolvedValue({
      users: 12,
      admissions: 3,
      financeEntries: 4,
      documents: 5,
      surveys: 6,
      libraryReservations: 7,
      graduationClearances: 8,
    });

    render(
      <MemoryRouter initialEntries={['/en/admin/reports']}>
        <AdminReportsPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('12')).toBeTruthy();
    expect(screen.getByText('Accounts')).toBeTruthy();
    expect(screen.getByText('Graduation clearances')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
  });
});
