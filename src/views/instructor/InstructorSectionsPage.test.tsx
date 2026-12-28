import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { InstructorSectionsPage } from './InstructorSectionsPage';
import { listAllMySections, listAllStudentsInSection } from '../../services/academicOperationsClient';
import { ApiError } from '../../services/apiClient';
vi.mock('../../components/scaffold/PortalPage', () => ({ PortalPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({ listAllMySections: vi.fn(), listAllStudentsInSection: vi.fn() }));
const section = { id: 'section-one', code: 'AI101', term: { code: '2027' }, course: { nameEn: 'Artificial Intelligence' }, capacity: 30, status: 'open' };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listAllMySections).mockResolvedValue([section] as never);
  vi.mocked(listAllStudentsInSection).mockResolvedValue([{ enrollmentId: 'enrollment', nameEn: 'Student One', enrolledAt: '2026-12-01' }] as never);
});
afterEach(cleanup);
const open = () => render(<MemoryRouter><InstructorSectionsPage locale="en" /></MemoryRouter>);
it('loads the assigned course roster and teaching links', async () => {
  open();
  expect(await screen.findByText('Student One')).toBeTruthy();
  expect(listAllStudentsInSection).toHaveBeenCalledWith('section-one', expect.any(AbortSignal));
  expect(screen.getByRole('link', { name: 'Content and lessons' }).getAttribute('href')).toBe('/en/instructor/content');
});
it('explains missing permissions without claiming there are no assignments', async () => {
  vi.mocked(listAllMySections).mockRejectedValue(new ApiError('Denied', 'ROLE_PERMISSION_MISSING', 403));
  open();
  expect((await screen.findByRole('alert')).textContent).toContain('missing a required permission');
  expect(listAllStudentsInSection).not.toHaveBeenCalled();
});
it('clears the previous roster when assignment reload is denied', async () => {
  open();
  await screen.findByText('Student One');
  vi.mocked(listAllMySections).mockRejectedValue(new ApiError('Denied', 'ACTIVE_ROLE_REQUIRED', 403));
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByRole('alert');
  await waitFor(() => expect(screen.queryByText('Student One')).toBeNull());
});
