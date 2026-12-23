import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AcademicStudentPlacementEditor } from './AcademicStudentPlacementEditor';
import { useAcademicReference } from '../../hooks/useAcademicReference';
import { apiClient } from '../../services/apiClient';

vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../hooks/useAcademicReference', () => ({ useAcademicReference: vi.fn() }));
vi.mock('../../services/apiClient', () => ({ apiClient: { get: vi.fn(), post: vi.fn() }, ApiError: class extends Error {} }));
vi.mock('./AcademicReferenceBrowser', () => ({ ReferenceMessage: () => null }));
vi.mock('./AcademicCatalogSelectors', () => ({ AcademicCatalogSelectors: ({ onChange }: { onChange: (s: { universityId: string; collegeId: string; departmentId: string; programId: string }) => void }) =>
  <button type="button" onClick={() => onChange({ universityId: 'u', collegeId: 'c', departmentId: 'd', programId: 'p' })}>Select program</button> }));

describe('Student academic placement administration', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  it('requires an explicit program selection and save', async () => {
    const retry = vi.fn();
    vi.mocked(useAcademicReference).mockReturnValue({ state: { status: 'ready', data: { current: null } }, retry } as never);
    vi.mocked(apiClient.post).mockResolvedValue({ id: 'saved' });
    render(<AcademicStudentPlacementEditor userId="student-1"/>);
    expect((screen.getByRole('button', {name:'Assign student to program'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Select program' }));
    expect(apiClient.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Assign student to program' }));
    await waitFor(() => expect(retry).toHaveBeenCalled());
    expect(apiClient.post).toHaveBeenCalledWith('/admin/academic-structure/students/student-1/placement', { programId: 'p' });
  });
  it('shows the current program without offering an implicit transfer', () => {
    vi.mocked(useAcademicReference).mockReturnValue({state:{status:'ready',data:{current:{id:'placement',programId:'p',nameEn:'AI Program',code:'AI',effectiveFrom:'2026-12-23'}}},retry:vi.fn()} as never);
    render(<AcademicStudentPlacementEditor userId="student-1"/>);
    expect(screen.getByText('AI Program')).toBeTruthy();
    expect(screen.queryByRole('button', {name:'Assign student to program'})).toBeNull();
  });
});
