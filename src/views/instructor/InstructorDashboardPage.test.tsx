import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../context/AuthContext';
import { listAllMySections } from '../../services/academicOperationsClient';
import { InstructorDashboardPage } from './InstructorDashboardPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false, t: (key: string) => key }),
}));
vi.mock('../../services/academicOperationsClient', () => ({ listAllMySections: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useAuth).mockReturnValue({ user: { nameEn: 'Teacher' } } as never);
  vi.mocked(listAllMySections).mockResolvedValue([{ id: 'section-1' }] as never);
});

afterEach(() => cleanup());

describe('InstructorDashboardPage', () => {
  it('shows the live assigned-section count and links to teaching workflows', async () => {
    render(
      <MemoryRouter>
        <InstructorDashboardPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Sections assigned to your account: 1')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Assignments & Grading/ }).getAttribute('href')).toBe('/en/instructor/assignments');
    expect(screen.getByRole('link', { name: /Attendance/ }).getAttribute('href')).toBe('/en/instructor/attendance');
  });
});
