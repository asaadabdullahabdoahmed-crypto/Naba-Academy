import React from 'react';

const tools = [
  ['sections', 'المقرر', 'Course'],
  ['content', 'الدروس', 'Lessons'],
  ['assignments', 'الواجبات', 'Assignments'],
  ['exams', 'الاختبارات', 'Exams'],
  ['question-bank', 'بنك الأسئلة', 'Question bank'],
  ['attendance', 'الحضور', 'Attendance'],
  ['grades', 'الدرجات', 'Grades'],
  ['students', 'الطلاب', 'Students'],
] as const;

export function CourseWorkspaceLinks({
  sectionId, locale,
}: {
  sectionId: string;
  locale: 'ar' | 'en';
}) {
  if (!sectionId) return null;

  const pathname = typeof window === 'undefined'
    ? ''
    : window.location.pathname;

  return (
    <nav
      aria-label={locale === 'ar' ? 'أدوات المقرر' : 'Course tools'}
      className="flex max-w-full flex-wrap gap-2"
    >
      {tools.map(([route, ar, en]) => {
        const path = `/${locale}/instructor/${route}`;
        const active = pathname === path;

        return (
          <a
            key={route}
            href={`${path}?sectionId=${encodeURIComponent(sectionId)}`}
            aria-current={active ? 'page' : undefined}
            className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-semibold ${
              active
                ? 'border-[#082B50] bg-[#082B50] text-white'
                : 'border-[#DCE3EB] bg-white text-[#082B50]'
            }`}
          >
            {locale === 'ar' ? ar : en}
          </a>
        );
      })}
    </nav>
  );
}
