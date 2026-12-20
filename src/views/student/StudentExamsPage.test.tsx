import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { listScheduledExaminations } from '../../services/assessmentClient';
import { StudentExamsPage } from './StudentExamsPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/assessmentClient', () => ({
  getScheduledExamination: vi.fn(),
  listScheduledExaminations: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast: { success: vi.fn(), error: vi.fn() } } as never);
  vi.mocked(listScheduledExaminations).mockResolvedValue([]);
});

afterEach(() => cleanup());

describe('StudentExamsPage', () => {
  it('does not present a failed schedule request as an empty exam schedule and supports retry', async () => {
    vi.mocked(listScheduledExaminations)
      .mockRejectedValueOnce(new Error('Service unavailable'))
      .mockResolvedValueOnce([]);
    render(
      <MemoryRouter initialEntries={['/en/student/exams']}>
        <Routes>
          <Route path="/:locale/student/exams" element={<StudentExamsPage locale="en" />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('No examinations currently scheduled')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(listScheduledExaminations).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('No examinations currently scheduled')).toBeTruthy();
  });
});
