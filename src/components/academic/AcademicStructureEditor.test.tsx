import { cleanup as cleanupEditor } from "@testing-library/react";
import { afterEach as afterEditorTest } from "vitest";
afterEditorTest(cleanupEditor);
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AcademicStructureEditor } from './AcademicStructureEditor';
import { apiClient } from '../../services/apiClient';
import { academicCatalogClient } from '../../services/academicCatalogClient';

vi.mock('../../services/academicCatalogClient', () => ({ academicCatalogClient: { getDepartment: vi.fn() } }));

vi.mock('../../services/apiClient', () => ({
  ApiError: class extends Error {},
  apiClient: { post: vi.fn() },
}));

describe('AcademicStructureEditor', () => {
  beforeEach(() => { vi.clearAllMocks(); vi.mocked(apiClient.post).mockResolvedValue({ id: 'new-id' }); });
  it('creates a record only on submit', async () => {
    const onSaved = vi.fn();
    render(<AcademicStructureEditor kind="universities" isAr={false} onSaved={onSaved} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'NABA' } });
    fireEvent.change(screen.getByLabelText('Arabic name'), { target: { value: 'نبأ' } });
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Naba' } });
    expect(apiClient.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiClient.post).toHaveBeenCalledWith('/admin/academic-structure/universities', { code: 'NABA', nameAr: 'نبأ', nameEn: 'Naba' });
  });
  it('creates a course only under the selected department', async () => {
    vi.mocked(academicCatalogClient.getDepartment).mockResolvedValue({ id: 'department', nameAr: 'الحاسوب', nameEn: 'Computing' } as never);
    const onSaved = vi.fn();
    render(<AcademicStructureEditor kind="courses" parentId="department" isAr={false} onSaved={onSaved} onCancel={vi.fn()} />);
    await screen.findByText(/Parent:.*Computing/);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'CS101' } });
    fireEvent.change(screen.getByLabelText('Arabic name'), { target: { value: 'الحوسبة' } });
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Computing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiClient.post).toHaveBeenCalledWith('/admin/academic-structure/courses', { code: 'CS101', nameAr: 'الحوسبة', nameEn: 'Computing', parentId: 'department' });
  });
  it('renames without allowing identifiers or relationships to change', async () => {
    const onSaved = vi.fn();
    render(<AcademicStructureEditor kind="universities" isAr={false} row={{ id: 'existing', code: 'NABA', nameAr: 'نبأ', nameEn: 'Naba' }} onSaved={onSaved} onCancel={vi.fn()} />);
    expect((screen.getByLabelText('Code') as HTMLInputElement).readOnly).toBe(true);
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Naba Academy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiClient.post).toHaveBeenCalledWith('/admin/academic-structure/universities/existing/rename', { nameAr: 'نبأ', nameEn: 'Naba Academy' });
  });
});
