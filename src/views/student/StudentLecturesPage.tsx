import React from 'react';
import { Link } from 'react-router-dom';
import { Video } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';

interface StudentLecturesPageProps {
  locale: Locale;
}

export const StudentLecturesPage: React.FC<StudentLecturesPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();

  return (
    <PortalPage
      title={isAr ? 'المحاضرات التعليمية والجلسات التفاعلية' : 'Lectures & Interactive Sessions'}
      subtitle={isAr ? 'الوصول إلى محتوى المقررات المسجل بها.' : 'Access learning content for your enrolled courses.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة الطالب' : 'Student Portal', path: `/${locale}/student/dashboard` },
        { label: isAr ? 'المحاضرات' : 'Lectures' },
      ]}
      locale={locale}
    >
      <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
        <Video size={28} className="mx-auto mb-3 text-[#082B50]" />
        <h2 className="text-sm font-bold text-[#102033]">
          {isAr ? 'جدول الجلسات والتسجيلات غير متصل' : 'Lecture schedules and recordings are not connected'}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#607086]">
          {isAr
            ? 'لا توفر الخدمة الحالية قائمة بجلسات المحاضرات أو التسجيلات. الدروس المنشورة متاحة ضمن صفحات المقررات المسجل بها.'
            : 'The current service does not provide a lecture-session or recordings list. Published lessons are available from your enrolled course pages.'}
        </p>
        <Link
          to={`/${locale}/student/courses`}
          className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white"
        >
          {isAr ? 'عرض مقرراتي المسجلة' : 'View my enrolled courses'}
        </Link>
      </section>
    </PortalPage>
  );
};
