import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { StudentAttendancePage } from './StudentAttendancePage';

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({ isAr: false }),
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }),
}));
vi.mock('../../services/academicWorkflowClient', () => ({
  listMyAttendance: vi.fn(),
}));

import { listMyAttendance } from '../../services/academicWorkflowClient';

describe('StudentAttendancePage', () => {
  it('renders server-recorded attendance instead of fabricated percentages', async () => {
    vi.mocked(listMyAttendance).mockResolvedValue([
      {
        id: '11111111-1111-4111-8111-111111111111',
        sessionId: '22222222-2222-4222-8222-222222222222',
        sectionId: '33333333-3333-4333-8333-333333333333',
        startsAt: '2026-12-06T09:00:00Z',
        closedAt: null,
        status: 'present',
        notes: null,
        recordedAt: '2026-12-06T09:10:00Z',
      },
    ]);

    render(
      <MemoryRouter>
        <StudentAttendancePage locale="en" />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText('present')).toBeTruthy());
    expect(screen.getByText('100%')).toBeTruthy();
  });
});
