import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AcademicCourseAssignments } from './AcademicCourseAssignments';
import { academicOperationsClient as operations } from '../../services/academicOperationsClient';

vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../hooks/useAcademicReference', () => ({
  useAcademicReference: () => ({
    state: { status: 'ready', data: { data: [], meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0, hasNext: false, hasPrevious: false } } },
    retry: () => undefined,
  }),
}));
vi.mock('../../services/academicOperationsClient', () => ({ academicOperationsClient: {
  ensureDefaultSection: vi.fn(), openSection: vi.fn(), updateSection: vi.fn(), getSection: vi.fn(),
}}));

describe('Simplified course management', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  it('does not create or open any teaching group until explicitly requested', async () => {
    vi.mocked(operations.ensureDefaultSection).mockResolvedValue({
      id: 'existing', courseOfferingId: 'offer-1', capacity: 30, status: 'closed',
      activeEnrollmentCount: 0, enrollmentOpensAt: null, enrollmentClosesAt: null,
      term: { status: 'active' },
    } as never);
    render(<AcademicCourseAssignments offeringId="offer-1" offeringStatus="open"/>);
    expect(operations.ensureDefaultSection).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Manage this course'}));
    await waitFor(() => expect(screen.getByRole('button', {name: 'Enable course'})).toBeTruthy());
    expect(operations.ensureDefaultSection).toHaveBeenCalledWith('offer-1', 30);
    expect(operations.openSection).not.toHaveBeenCalled();
    expect(screen.queryByText('existing')).toBeNull();
  });
});
