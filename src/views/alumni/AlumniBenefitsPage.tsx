import React from 'react';
import { AlertCircle, Gift } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';

interface AlumniBenefitsPageProps {
  locale: Locale;
}

export const AlumniBenefitsPage: React.FC<AlumniBenefitsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();

  return (
    <PortalPage
      title={isAr ? 'مزايا وخدمات الخريجين' : 'Alumni Privileges & Services'}
      subtitle={isAr ? 'الخدمات والمزايا المعتمدة لأعضاء رابطة الخريجين.' : 'Approved services and benefits for alumni members.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة الخريجين' : 'Alumni Portal', path: `/${locale}/alumni/dashboard` },
        { label: isAr ? 'المزايا والخدمات' : 'Benefits' },
      ]}
      locale={locale}
    >
      <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
        <Gift size={28} className="mx-auto mb-3 text-[#082B50]" />
        <h2 className="text-sm font-bold text-[#102033]">
          {isAr ? 'دليل المزايا غير متصل' : 'The alumni benefits catalog is not connected'}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#607086]">
          {isAr
            ? 'لا توجد خدمة لاسترجاع المزايا أو الشراكات المعتمدة؛ لذلك لا يمكن عرض قائمة أو تأكيد أهلية الاستفادة.'
            : 'No service retrieves approved benefits or partnerships, so this page cannot list offerings or confirm eligibility.'}
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#EFF3F8] px-3 py-2 text-xs font-semibold text-[#607086]">
          <AlertCircle size={14} />
          {isAr ? 'يتطلب التكامل سجل مزايا معتمد' : 'Requires an approved benefits service'}
        </div>
      </section>
    </PortalPage>
  );
};
