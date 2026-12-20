import React from 'react';
import { Link } from 'react-router-dom';
import { Library } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';

interface InstructorLibraryPageProps {
  locale: Locale;
}

export const InstructorLibraryPage: React.FC<InstructorLibraryPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();

  return (
    <PortalPage
      title={isAr ? 'المراجع والمكتبة الرقمية لعضو هيئة التدريس' : 'Faculty Library & Digital References'}
      subtitle={isAr ? 'الوصول إلى الموارد المعتمدة للمقررات.' : 'Access approved academic resources for teaching.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'المراجع العلمية' : 'Library' },
      ]}
      locale={locale}
    >
      <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
        <Library size={28} className="mx-auto mb-3 text-[#082B50]" />
        <h2 className="text-sm font-bold text-[#102033]">
          {isAr ? 'دليل المكتبة الخاص بالمحاضرين غير متصل' : 'The instructor library catalog is not connected'}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#607086]">
          {isAr
            ? 'الخدمة الحالية تتيح فهرساً وحجوزات للطلاب فقط؛ لا توجد واجهة لربط الموارد بالشعب أو إتاحتها للمحاضرين.'
            : 'The current catalog and reservation endpoints are student-only. No API links library resources to teaching sections or exposes them to instructors.'}
        </p>
        <Link
          to={`/${locale}/instructor/content`}
          className="mt-5 inline-flex min-h-10 items-center rounded-lg border border-[#DCE3EB] px-4 py-2 text-xs font-bold text-[#082B50]"
        >
          {isAr ? 'إدارة دروس المقرر النصية' : 'Manage course text lessons'}
        </Link>
      </section>
    </PortalPage>
  );
};
