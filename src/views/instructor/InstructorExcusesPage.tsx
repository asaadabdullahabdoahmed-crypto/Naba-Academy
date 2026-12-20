import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';

interface InstructorExcusesPageProps {
  locale: Locale;
}

export const InstructorExcusesPage: React.FC<InstructorExcusesPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();

  return (
    <PortalPage
      title={isAr ? 'أعذار غياب الطلاب' : 'Student Absence Excuses'}
      subtitle={
        isAr
          ? 'مراجعة وتقييم الأعذار الطبية والرسمية المقدمة من طلاب الشُعب للغياب عن المحاضرات والاختبارات'
          : 'Review and verify medical and institutional absence excuses submitted by students'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'أعذار الطلاب' : 'Excuses' },
      ]}
      locale={locale}
    >
      <div className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
        <FileQuestion size={28} className="mx-auto mb-3 text-[#082B50]" />
        <h3 className="text-sm font-bold text-[#102033]">
          {isAr ? 'مراجعة أعذار الغياب غير متصلة' : 'Absence-excuse review is not connected'}
        </h3>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#607086]">
          {isAr
            ? 'لا توجد خدمة لتقديم مستندات العذر أو استرجاعها ومراجعتها. يمكن تسجيل حالة «معذور» في الحضور، لكن ذلك لا ينشئ طلب عذر أو يثبت اعتماده.'
            : 'There is no service to submit, retrieve, or review excuse documentation. Attendance supports an “excused” status, but recording it does not create or approve an excuse request.'}
        </p>
        <Link
          to={`/${locale}/instructor/attendance`}
          className="mt-5 inline-flex min-h-10 items-center rounded-lg border border-[#DCE3EB] px-4 py-2 text-xs font-bold text-[#082B50]"
        >
          {isAr ? 'إدارة سجلات الحضور' : 'Manage attendance records'}
        </Link>
        </div>
    </PortalPage>
  );
};
