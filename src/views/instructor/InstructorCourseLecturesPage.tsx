import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Video } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';

interface InstructorCourseLecturesPageProps {
  locale: Locale;
}

export const InstructorCourseLecturesPage: React.FC<InstructorCourseLecturesPageProps> = ({ locale }) => {
  const { courseId } = useParams<{ courseId: string }>();
  const { isAr } = useTranslation();

  return (
    <PortalPage
      title={isAr ? 'محاضرات المقرر' : 'Course Lectures'}
      subtitle={isAr ? 'المقرر المرجعي المحدد لا يمثل شعبة تدريس مسندة.' : 'The selected catalog course is not an assigned teaching section.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'المقررات' : 'Courses', path: `/${locale}/instructor/courses` },
        { label: courseId || (isAr ? 'المقرر' : 'Course') },
        { label: isAr ? 'المحاضرات' : 'Lectures' },
      ]}
      locale={locale}
    >
      <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
        <Video size={28} className="mx-auto mb-3 text-[#082B50]" />
        <h2 className="text-sm font-bold text-[#102033]">
          {isAr ? 'محتوى المحاضرات غير متاح لهذا المقرر المرجعي' : 'Lecture content is unavailable for this catalog reference'}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#607086]">
          {isAr
            ? 'لا تربط الخدمة الحالية المقرر المرجعي بشعبة مسندة أو بجدول محاضرات. اختر الشعبة المسندة من منشئ المحتوى لإدارة الدروس النصية.'
            : 'The current service does not connect this catalog course to an assigned section or lecture schedule. Select an assigned section in the content builder to manage text lessons.'}
        </p>
        <Link
          to={`/${locale}/instructor/content`}
          className="mt-5 inline-flex min-h-10 items-center rounded-lg border border-[#DCE3EB] px-4 py-2 text-xs font-bold text-[#082B50]"
        >
          {isAr ? 'فتح منشئ محتوى المقرر' : 'Open course content builder'}
        </Link>
      </section>
    </PortalPage>
  );
};
