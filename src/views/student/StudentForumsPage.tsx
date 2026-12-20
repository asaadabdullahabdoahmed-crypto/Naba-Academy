import React from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';

interface StudentForumsPageProps {
  locale: Locale;
}

export const StudentForumsPage: React.FC<StudentForumsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();

  return (
    <PortalPage
      title={isAr ? 'منتديات المقررات الدراسية' : 'Course Forums'}
      subtitle={isAr ? 'المناقشات العلمية المرتبطة بالمقررات المسجل بها.' : 'Academic discussions associated with enrolled courses.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة الطالب' : 'Student Portal', path: `/${locale}/student/dashboard` },
        { label: isAr ? 'المنتديات' : 'Forums' },
      ]}
      locale={locale}
    >
      <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
        <MessageSquare size={28} className="mx-auto mb-3 text-[#082B50]" />
        <h2 className="text-sm font-bold text-[#102033]">
          {isAr ? 'منتديات المقررات غير متصلة' : 'Course discussion forums are not connected'}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#607086]">
          {isAr
            ? 'لا توجد خدمة لاسترجاع مواضيع النقاش أو نشرها. للمراسلات المباشرة استخدم صندوق الرسائل الأكاديمية.'
            : 'No service retrieves or publishes discussion threads. Use academic messages for direct communication.'}
        </p>
        <Link to={`/${locale}/student/messages`} className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white">
          {isAr ? 'فتح الرسائل الأكاديمية' : 'Open academic messages'}
        </Link>
      </section>
    </PortalPage>
  );
};
