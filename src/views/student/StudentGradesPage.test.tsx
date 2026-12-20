import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { listPublishedExaminationResults } from '../../services/assessmentClient';
import { getGpa } from '../../services/remainingAcademicClient';
import { StudentGradesPage } from './StudentGradesPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/assessmentClient', () => ({ listPublishedExaminationResults: vi.fn() }));
vi.mock('../../services/remainingAcademicClient', () => ({ getGpa: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast: { success: vi.fn(), error: vi.fn() } } as never);
  vi.mocked(listPublishedExaminationResults).mockResolvedValue([]);
  vi.mocked(getGpa).mockResolvedValue({ calculated: true, gpa: 3.2, scale: 4 });
});

afterEach(() => cleanup());

describe('StudentGradesPage', () => {
  it('distinguishes a failed results request from a successful empty result', async () => {
    vi.mocked(listPublishedExaminationResults).mockRejectedValueOnce(new Error('Service unavailable'));
    render(
      <MemoryRouter>
        <StudentGradesPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('No published examination results were returned')).toBeNull();
  });

  it('shows an honest empty state after the results service returns no published exams', async () => {
    render(
      <MemoryRouter>
        <StudentGradesPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('No published examination results were returned')).toBeTruthy();
  });
});
