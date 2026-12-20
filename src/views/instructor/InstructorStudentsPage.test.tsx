import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listAllMySections, listAllStudentsInSection } from '../../services/academicOperationsClient';
import { InstructorStudentsPage } from './InstructorStudentsPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({
  listAllMySections: vi.fn(),
  listAllStudentsInSection: vi.fn(),
}));

const section = {
  id: 'section-1',
  code: 'SEC-1',
  course: { id: 'course-1', code: 'CS1', nameAr: 'مقرر', nameEn: 'Course One' },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listAllMySections).mockResolvedValue([section] as never);
  vi.mocked(listAllStudentsInSection).mockResolvedValue([{
      studentUserId: 'student-1',
      enrollmentId: 'enrollment-1',
      nameAr: 'طالب',
      nameEn: 'Student One',
      enrolledAt: '2026-09-01T00:00:00.000Z',
    }] as never);
});

afterEach(() => cleanup());

describe('InstructorStudentsPage', () => {
  it('loads real assigned-section rosters and filters their students', async () => {
    render(
      <MemoryRouter>
        <InstructorStudentsPage locale="en" />
      </MemoryRouter>,
    );

    expect(listAllMySections).toHaveBeenCalled();
    expect(await screen.findByText('Student One')).toBeTruthy();
    expect(screen.getByText('student-1')).toBeTruthy();
    expect(listAllStudentsInSection).toHaveBeenCalledWith(
      section.id,
      expect.any(AbortSignal),
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Search students' }), { target: { value: 'absent' } });
    expect(screen.queryByText('Student One')).toBeNull();
  });
});
