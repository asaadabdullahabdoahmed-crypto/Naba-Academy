import React from 'react';
import { useLocation } from 'react-router-dom';
import { AlertCircle, Award, Briefcase } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';

interface AlumniJobsPageProps {
  locale: Locale;
}

export const AlumniJobsPage: React.FC<AlumniJobsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const location = useLocation();
  const isInternshipsView = location.pathname.includes('/alumni/internships');
  const MainIcon = isInternshipsView ? Award : Briefcase;
  const pageTitle = isInternshipsView
    ? (isAr ? 'برامج التدريب والتأهيل المهني' : 'Internships & Professional Training')
    : (isAr ? 'بوابة الفرص الوظيفية' : 'Career & Job Opportunities');

  return (
    <PortalPage
      title={pageTitle}
      subtitle={isAr ? 'فرص التوظيف والتدريب للخريجين.' : 'Employment and internship opportunities for alumni.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة الخريجين' : 'Alumni Portal', path: `/${locale}/alumni/dashboard` },
        { label: pageTitle },
      ]}
      locale={locale}
    >
      <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
        <MainIcon size={28} className="mx-auto mb-3 text-[#082B50]" />
        <h2 className="text-sm font-bold text-[#102033]">
          {isInternshipsView
            ? (isAr ? 'واجهة فرص التدريب غير متصلة' : 'Internship listings are not connected')
            : (isAr ? 'واجهة الفرص الوظيفية غير متصلة' : 'Career listings are not connected')}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#607086]">
          {isAr
            ? 'لا توجد خدمة خلفية لاسترجاع إعلانات الوظائف أو التدريب أو التقديم عليها. لا تعني هذه الحالة عدم وجود فرص لدى المؤسسة.'
            : 'No backend service retrieves or accepts applications for job or internship listings. This state does not imply the institution has no opportunities.'}
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#EFF3F8] px-3 py-2 text-xs font-semibold text-[#607086]">
          <AlertCircle size={14} />
          {isAr ? 'يتطلب التكامل نظام الفرص والتوظيف' : 'Requires a career-opportunities service'}
        </div>
      </section>
    </PortalPage>
  );
};
