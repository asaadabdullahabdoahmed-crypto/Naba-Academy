import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AcademicSection } from '../../contracts/academicOperations';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';
import {
  getStudentLearningLessons,
  getStudentLearningModules,
  saveStudentLearningProgress,
} from '../../services/remainingAcademicClient';
import { StudentLessonPage } from './StudentLessonPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../components/ui/toast', () => ({
  useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }),
}));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({ listAllMyEnrollments: vi.fn() }));
vi.mock('../../services/remainingAcademicClient', () => ({
  getStudentLearningLessons: vi.fn(),
  getStudentLearningModules: vi.fn(),
  saveStudentLearningProgress: vi.fn(),
  getStudentLessonMedia: vi.fn(),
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

const enrollment = {
  enrollmentId: 'enrollment-1',
  status: 'active' as const,
  enrolledAt: '2026-01-01T00:00:00.000Z',
  cancelledAt: null,
  section,
};

const module = {
  id: 'module-1',
  sectionId: section.id,
  titleAr: 'الوحدة الأولى',
  titleEn: 'Module One',
  descriptionAr: null,
  descriptionEn: null,
  displayOrder: 1,
};

const lesson = {
  id: 'lesson-1',
  moduleId: module.id,
  titleAr: 'الدرس الأول',
  titleEn: 'Lesson One',
  contentType: 'text' as const,
  textContent: 'Server-backed lesson body.',
  displayOrder: 1,
  progressPercent: 35,
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/en/student/courses/section-1/lessons/lesson-1']}>
      <Routes>
        <Route
          path="/:locale/student/courses/:courseId/lessons/:lessonId"
          element={<StudentLessonPage locale="en" />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listAllMyEnrollments).mockResolvedValue([enrollment]);
  vi.mocked(getStudentLearningModules).mockResolvedValue([module]);
  vi.mocked(getStudentLearningLessons).mockResolvedValue([lesson]);
  vi.mocked(saveStudentLearningProgress).mockResolvedValue({
    id: 'progress-1',
    progressPercent: 100,
    status: 'completed',
  });
});
afterEach(() => cleanup());

describe('StudentLessonPage', () => {
  it('saves completion before navigating to the next lesson',async()=>{
    vi.mocked(getStudentLearningLessons).mockResolvedValue([
      {...lesson,id:'lesson-2',titleEn:'Second lesson',textContent:'Next body',displayOrder:2},lesson,
    ]);
    renderPage();
    fireEvent.click(await screen.findByRole('button',{name:'Complete and continue'}));
    await waitFor(()=>expect(saveStudentLearningProgress).toHaveBeenCalledWith('lesson-1',100));
    expect(await screen.findByText('Next body')).toBeTruthy();
  });
  it('stays in the current lesson if completing it fails',async()=>{
    vi.mocked(getStudentLearningLessons).mockResolvedValue([
      lesson,{...lesson,id:'lesson-2',titleEn:'Second lesson',textContent:'Next body',displayOrder:2},
    ]);
    vi.mocked(saveStudentLearningProgress).mockRejectedValue(new Error('Unavailable'));
    renderPage();fireEvent.click(await screen.findByRole('button',{name:'Complete and continue'}));
    await waitFor(()=>expect(saveStudentLearningProgress).toHaveBeenCalled());
    await waitFor(()=>expect(screen.getByRole('button',{name:'Complete and continue'}).hasAttribute('disabled')).toBe(false));
    expect(screen.getByText('Server-backed lesson body.')).toBeTruthy();expect(screen.queryByText('Next body')).toBeNull();
  });
  it('does not mark a lesson complete when persistence fails', async () => {
    vi.mocked(saveStudentLearningProgress).mockRejectedValue(new Error('Unavailable'));
    renderPage();
    await screen.findByText('Server-backed lesson body.');
    fireEvent.click(screen.getByRole('button',{name:'Complete lesson'}));
    await waitFor(()=>expect(saveStudentLearningProgress).toHaveBeenCalled());
    await waitFor(()=>expect(screen.getByRole('button',{name:'Complete lesson'}).hasAttribute('disabled')).toBe(false));
    expect(screen.getByRole('progressbar',{name:'Lesson progress'}).getAttribute('aria-valuenow')).toBe('35');
  });
  it('loads published lesson content and persists completion through the API', async () => {
    renderPage();

    expect(await screen.findByText('Server-backed lesson body.')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuenow')).toBe('35');
    fireEvent.click(screen.getByRole('button', { name: 'Complete lesson' }));

    await waitFor(() => expect(saveStudentLearningProgress).toHaveBeenCalledWith('lesson-1', 100));
    expect(await screen.findByText('This lesson is marked complete.')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuenow')).toBe('100');
  });

  it('does not render a link target when a lesson resource uses an unsafe protocol', async () => {
    vi.mocked(getStudentLearningLessons).mockResolvedValue([
      { ...lesson, contentType: 'link', textContent: 'javascript:alert(1)' },
    ]);
    renderPage();

    expect(await screen.findByText(/unsupported protocol/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open learning resource' })).toBeNull();
  });

  it('does not fetch lesson content without an active enrollment', async () => {
    vi.mocked(listAllMyEnrollments).mockResolvedValue([{ ...enrollment, status: 'cancelled' }]);
    renderPage();

    expect(await screen.findByText('You are not authorized to view this academic information.')).toBeTruthy();
    expect(getStudentLearningModules).not.toHaveBeenCalled();
    expect(getStudentLearningLessons).not.toHaveBeenCalled();
  });
});
