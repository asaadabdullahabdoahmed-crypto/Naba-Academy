import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AcademicSection } from '../../contracts/academicOperations';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';
import {
  getStudentLearningLessons,
  getStudentLearningModules,
} from '../../services/remainingAcademicClient';
import { ApiError } from '../../services/apiClient';
import { StudentCourseDetailPage } from './StudentCourseDetailPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({ listAllMyEnrollments: vi.fn() }));
vi.mock('../../services/remainingAcademicClient', () => ({
  getStudentLearningLessons: vi.fn(),
  getStudentLearningModules: vi.fn(),
}));
vi.mock('../../services/apiClient', () => ({
  ApiError: class ApiError extends Error {
    constructor(message: string, public code: string, public status: number) {
      super(message);
    }
  },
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
  textContent: 'Lesson content',
  displayOrder: 1,
  progressPercent: 0,
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/en/student/courses/section-1']}>
      <Routes>
        <Route
          path="/:locale/student/courses/:courseId"
          element={<StudentCourseDetailPage locale="en" />}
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
});
afterEach(() => cleanup());

describe('StudentCourseDetailPage', () => {
  it('loads published modules and links each lesson to its server-backed detail page', async () => {
    renderPage();

    expect(await screen.findByText('Module One')).toBeTruthy();
    const lessonLink = await screen.findByRole('link', { name: 'Lesson One' });
    expect(lessonLink.getAttribute('href')).toBe('/en/student/courses/section-1/lessons/lesson-1');
    expect(screen.getByText('0% complete')).toBeTruthy();
  });

  it('shows authorization failure rather than an empty learning-module state', async () => {
    vi.mocked(getStudentLearningModules).mockRejectedValue(
      new ApiError('Forbidden', 'HTTP_403', 403),
    );
    renderPage();

    expect(await screen.findByText('You are not authorized to view this academic information.')).toBeTruthy();
    expect(screen.queryByText('No published learning modules are available for this section.')).toBeNull();
  });

  it('does not load section content when the student has no active enrollment', async () => {
    vi.mocked(listAllMyEnrollments).mockResolvedValue([{ ...enrollment, status: 'cancelled' }]);
    renderPage();

    expect(await screen.findByText('You are not authorized to view this academic information.')).toBeTruthy();
    expect(getStudentLearningModules).not.toHaveBeenCalled();
  });
});

it('shows instructor names from the student enrollment response', async () => {
  vi.mocked(listAllMyEnrollments).mockResolvedValue([{ ...enrollment, section: { ...section, instructors: [{ nameAr: 'مدرس', nameEn: 'Teacher One' }] } }]);
  renderPage();
  expect(await screen.findByText('Instructors: Teacher One')).toBeTruthy();
});
