import React from 'react';
import { Link } from 'react-router-dom';
import { Video } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';

interface InstructorLecturesPageProps {
  locale: Locale;
}

export const InstructorLecturesPage: React.FC<InstructorLecturesPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();

  return (
    <PortalPage
      title={isAr ? 'المحاضرات والتسجيلات التعليمية' : 'Lectures & Recordings'}
      subtitle={isAr ? 'إدارة محتوى المقرر للشعب المسندة إليك.' : 'Manage learning content for your assigned sections.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'المحاضرات' : 'Lectures' },
      ]}
      locale={locale}
      actions={
        <Link
          to={`/${locale}/instructor/live-session`}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white"
        >
          <Video size={15} />
          {isAr ? 'استوديو البث المباشر' : 'Live Studio'}
        </Link>
      }
    >
      <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
        <Video size={28} className="mx-auto mb-3 text-[#082B50]" />
        <h2 className="text-sm font-bold text-[#102033]">
          {isAr ? 'جدولة المحاضرات والتسجيلات غير متصلة' : 'Lecture scheduling and recordings are not connected'}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#607086]">
          {isAr
            ? 'لا توجد واجهة لحفظ مواعيد المحاضرات أو استرجاع التسجيلات. يمكن إنشاء وحدات ودروس نصية منشورة في منشئ المحتوى.'
            : 'There is no API to save lecture schedules or retrieve recordings. Published text modules and lessons are available in the course content builder.'}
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
