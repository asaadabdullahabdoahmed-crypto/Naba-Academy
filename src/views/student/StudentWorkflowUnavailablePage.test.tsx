import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudentWorkflowUnavailablePage } from './StudentWorkflowUnavailablePage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

afterEach(() => cleanup());

describe('StudentWorkflowUnavailablePage', () => {
  it('explains unavailable backend workflows without implying there are no records', () => {
    render(
      <MemoryRouter initialEntries={['/en/student/assignments']}>
        <StudentWorkflowUnavailablePage locale="en" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Assignments')).toBeTruthy();
    expect(screen.getByText(/No placeholder records are shown/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to dashboard' }).getAttribute('href'))
      .toBe('/en/student/dashboard');
  });

  it('labels nested exam routes in Arabic', () => {
    render(
      <MemoryRouter initialEntries={['/ar/student/exams/07d25cf9/precheck']}>
        <StudentWorkflowUnavailablePage locale="ar" />
      </MemoryRouter>,
    );

    expect(screen.getByText('التحقق قبل الاختبار')).toBeTruthy();
  });
});
