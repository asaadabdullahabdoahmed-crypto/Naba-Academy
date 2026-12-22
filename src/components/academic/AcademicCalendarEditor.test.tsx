import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AcademicTermEditor, AcademicOfferingEditor, CalendarStatusAction } from './AcademicCalendarEditor';
import { useAcademicReference } from '../../hooks/useAcademicReference';
import { academicCalendarAdminClient as calendar } from '../../services/academicCalendarAdminClient';

vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../hooks/useAcademicReference', () => ({ useAcademicReference: vi.fn() }));
vi.mock('../../services/academicCalendarAdminClient', () => ({ academicCalendarAdminClient: {
  createTerm: vi.fn(), activateTerm: vi.fn(), createOffering: vi.fn(), openOffering: vi.fn(),
} }));

describe('Academic calendar management', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.values(calendar).forEach(fn => vi.mocked(fn).mockResolvedValue({ id: 'saved' }));
    vi.mocked(useAcademicReference).mockReturnValue({ state: { status: 'ready', data: {
      data: [{ id: 'term-1', status: 'planned', code: 'T1', nameAr: 'فصل', nameEn: 'Term 1' }, { id: 'term-2', status: 'completed', code: 'T2', nameAr: 'منتهٍ', nameEn: 'Completed' }],
      meta: { hasPrevious: false, hasNext: false },
    } }, retry: vi.fn() } as never);
  });
  afterEach(cleanup);

  it('submits term names and calendar dates only after saving', async () => {
    const saved = vi.fn();
    render(<AcademicTermEditor onSaved={saved} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Term code'), { target: { value: '2027-T1' } });
    fireEvent.change(screen.getByLabelText('Arabic name'), { target: { value: 'الفصل الأول' } });
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Term One' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-01-01' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2027-04-01' } });
    expect(calendar.createTerm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(calendar.createTerm).toHaveBeenCalledWith({ code: '2027-T1', nameAr: 'الفصل الأول', nameEn: 'Term One', startsOn: '2027-01-01', endsOn: '2027-04-01' });
  });

  it('only offers planned or active terms and saves a linked offering', async () => {
    const saved = vi.fn();
    render(<AcademicOfferingEditor courseId="course-1" onSaved={saved} onCancel={vi.fn()} />);
    expect(screen.queryByRole('option', { name: /Completed/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Academic term'), { target: { value: 'term-1' } });
    fireEvent.change(screen.getByLabelText('Offering code'), { target: { value: 'AI101-T1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(calendar.createOffering).toHaveBeenCalledWith('course-1', { code: 'AI101-T1', termId: 'term-1' });
  });

  it('requires explicit confirmation to activate a term', async () => {
    const saved = vi.fn();
    render(<CalendarStatusAction kind="term" id="term-1" onSaved={saved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Activate term' }));
    expect(calendar.activateTerm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(calendar.activateTerm).toHaveBeenCalledWith('term-1');
  });
});
