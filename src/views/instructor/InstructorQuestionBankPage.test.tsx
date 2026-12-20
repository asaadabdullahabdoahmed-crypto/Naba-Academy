import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { listAllMySections } from '../../services/academicOperationsClient';
import { listQuestionBanks } from '../../services/assessmentClient';
import { InstructorQuestionBankPage } from './InstructorQuestionBankPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({ listAllMySections: vi.fn() }));
vi.mock('../../services/assessmentClient', () => ({
  addBankQuestion: vi.fn(),
  createQuestionBank: vi.fn(),
  listQuestionBanks: vi.fn(),
}));

const section = {
  id: 'section-1',
  code: 'SEC-1',
  course: { id: 'course-1', code: 'CS1', nameAr: 'مقرر', nameEn: 'Course One' },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast: { success: vi.fn(), error: vi.fn() } } as never);
  vi.mocked(listAllMySections).mockResolvedValue([section] as never);
  vi.mocked(listQuestionBanks).mockResolvedValue([{
    id: 'bank-1',
    sectionId: section.id,
    titleAr: 'بنك',
    titleEn: 'Midterm Bank',
    questions: [{
      id: 'question-1',
      bankId: 'bank-1',
      questionType: 'short_answer',
      textAr: 'سؤال',
      textEn: 'Explain recursion.',
      optionsAr: null,
      optionsEn: null,
      points: 5,
      displayOrder: 1,
    }],
  }]);
});

afterEach(() => cleanup());

describe('InstructorQuestionBankPage', () => {
  it('loads banks and question items for an assigned section and filters returned records', async () => {
    render(
      <MemoryRouter>
        <InstructorQuestionBankPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Explain recursion.')).toBeTruthy();
    expect(listQuestionBanks).toHaveBeenCalledWith(section.id);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search question bank' }), {
      target: { value: 'absent question' },
    });
    expect(screen.queryByText('Explain recursion.')).toBeNull();
    expect(screen.getByText('No questions match the selected bank and filters.')).toBeTruthy();
  });
});
