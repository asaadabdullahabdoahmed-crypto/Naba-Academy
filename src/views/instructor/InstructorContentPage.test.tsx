import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AcademicSection } from '../../contracts/academicOperations';
import { listAllMySections } from '../../services/academicOperationsClient';
import {
  createLearningLesson,
  getInstructorLearningLessons,
  getInstructorLearningModules,
  publishLearningLesson,
  type InstructorLearningModule,
} from '../../services/remainingAcademicClient';
import { InstructorContentPage } from './InstructorContentPage';

vi.mock('../../components/scaffold/PortalPage', async () => {
  const {CourseWorkspaceLinks}=await import('../../components/academic/CourseWorkspaceLinks');
  return {PortalPage: ({children,title,courseWorkspace}:{children?:React.ReactNode;title?:string;courseWorkspace?:React.ComponentProps<typeof CourseWorkspaceLinks>}) => <main><h1>{title}</h1>{courseWorkspace&&<CourseWorkspaceLinks {...courseWorkspace} locale="en"/>}{children}</main>};
});
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }),
}));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({
  listAllMySections: vi.fn(),
}));
vi.mock('../../services/remainingAcademicClient', () => ({
  createLearningLesson: vi.fn(),
  uploadLearningMedia: vi.fn(),
  createLearningModule: vi.fn(),
  getInstructorLearningLessons: vi.fn(),
  getInstructorLearningModules: vi.fn(),
  publishLearningLesson: vi.fn(),
  publishLearningModule: vi.fn(),
}));

const section = {
  id: 'section-1',
  courseOfferingId: 'offering-1',
  code: 'SEC-1',
  capacity: 20,
  status: 'open',
  schedule: [],
  enrollmentOpensAt: null,
  enrollmentClosesAt: null,
  course: { id: 'course-1', code: 'CS1', nameAr: 'الحاسوب', nameEn: 'Computer Science', departmentId: 'dept-1' },
  term: { id: 'term-1', code: 'TERM-1', nameAr: 'الفصل الأول', nameEn: 'Term One', startsOn: '2026-01-01', endsOn: '2026-12-31', status: 'active' },
} as AcademicSection;

const module = {
  id: 'module-1',
  sectionId: section.id,
  titleAr: 'الوحدة الثانية',
  titleEn: 'Module Two',
  displayOrder: 2,
  status: 'published',
} satisfies InstructorLearningModule;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listAllMySections).mockResolvedValue([section]);
  vi.mocked(getInstructorLearningModules).mockResolvedValue([module]);
  vi.mocked(getInstructorLearningLessons).mockResolvedValue([]);
  vi.mocked(createLearningLesson).mockResolvedValue({ id: 'lesson-2' });
  vi.mocked(publishLearningLesson).mockResolvedValue({ id: 'lesson-2' });
});
afterEach(() => cleanup());

describe('InstructorContentPage', () => {
  it('loads assigned content and creates then publishes a bilingual text lesson', async () => {
    render(
      <MemoryRouter>
        <InstructorContentPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Module Two')).toBeTruthy();
    expect(getInstructorLearningModules).toHaveBeenCalledWith(section.id, expect.any(AbortSignal));
    fireEvent.click(await screen.findByText('Add',{selector:'summary'}));
    fireEvent.click(screen.getByText('Text lesson',{selector:'a'}));
    await screen.findByRole('button', { name: 'Create text lesson' });
    fireEvent.change(screen.getByLabelText('Arabic lesson title'), { target: { value: 'درس الاختبار' } });
    fireEvent.change(screen.getByLabelText('English lesson title'), { target: { value: 'RC Learning Test' } });
    fireEvent.change(screen.getByLabelText('Text lesson content'), { target: { value: 'A valid published test lesson.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create text lesson' }));

    await waitFor(() => expect(createLearningLesson).toHaveBeenCalledWith('module-1', {
      titleAr: 'درس الاختبار',
      titleEn: 'RC Learning Test',
      contentType: 'text',
      textContent: 'A valid published test lesson.',
      displayOrder: 1,
    }));
    fireEvent.click(await screen.findByRole('button', { name: 'Publish lesson' }));
    await waitFor(() => expect(publishLearningLesson).toHaveBeenCalledWith('lesson-2'));
    expect(await screen.findByText('RC Learning Test')).toBeTruthy();
  });

  it('does not request learning content when no sections are assigned', async () => {
    vi.mocked(listAllMySections).mockResolvedValue([]);
    render(
      <MemoryRouter>
        <InstructorContentPage locale="en" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('No active course sections are assigned to your instructor account.')).toBeTruthy();
    expect(getInstructorLearningModules).not.toHaveBeenCalled();
  });
});
