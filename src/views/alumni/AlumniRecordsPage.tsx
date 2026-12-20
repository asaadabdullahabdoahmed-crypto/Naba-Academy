import React from 'react';
import { useLocation } from 'react-router-dom';
import { AlertCircle, FileText, FolderArchive } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';

interface AlumniRecordsPageProps {
  locale: Locale;
}

export const AlumniRecordsPage: React.FC<AlumniRecordsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const location = useLocation();
  const isDocumentsView = location.pathname.includes('/alumni/documents');
  const pageTitle = isDocumentsView
    ? (isAr ? 'طلب الوثائق والإفادات الرسمية' : 'Document Orders & Records')
    : (isAr ? 'السجل الأكاديمي الرسمي' : 'Official Academic Transcript');
  const MainIcon = isDocumentsView ? FolderArchive : FileText;

  return (
    <PortalPage
      title={pageTitle}
      subtitle={isAr ? 'عرض السجلات والوثائق الصادرة للخريج.' : 'View academic records and issued documents for alumni.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة الخريجين' : 'Alumni Portal', path: `/${locale}/alumni/dashboard` },
        { label: pageTitle },
      ]}
      locale={locale}
    >
      <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
        <MainIcon size={28} className="mx-auto mb-3 text-[#082B50]" />
        <h2 className="text-sm font-bold text-[#102033]">
          {isDocumentsView
            ? (isAr ? 'سجل وثائق الخريجين غير متصل' : 'Alumni document history is not connected')
            : (isAr ? 'تفاصيل سجل الخريج غير متصلة' : 'Alumni transcript details are not connected')}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#607086]">
          {isDocumentsView
            ? (isAr
              ? 'لا توجد واجهة لاسترجاع طلبات الوثائق أو ملفاتها للخريجين. واجهة طلب الوثائق الحالية متاحة للطلاب فقط.'
              : 'No API retrieves document requests or files for alumni. The current document-request endpoint is student-only.')
            : (isAr
              ? 'لا توجد واجهة للخريجين لاسترجاع المقررات المنجزة أو الساعات المكتسبة أو المعدل التراكمي؛ لا تعني هذه الحالة عدم وجود سجلات.'
              : 'No alumni API retrieves completed courses, earned credits, or cumulative GPA. This state does not imply that records are absent.')}
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#EFF3F8] px-3 py-2 text-xs font-semibold text-[#607086]">
          <AlertCircle size={14} />
          {isAr ? 'يتطلب التكامل واجهات سجلات الخريجين' : 'Requires alumni records APIs'}
        </div>
      </section>
    </PortalPage>
  );
};
