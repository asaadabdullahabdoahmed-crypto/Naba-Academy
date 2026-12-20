import React, { useEffect, useState } from 'react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { getFinanceBalance, getInstitutionalReport } from '../../services/completeAcademicClient';

interface Props {
  locale: Locale;
  module: 'finance'|'graduation'|'reports';
  portalKey: 'student'|'instructor'|'department'|'admin';
}

export const CompleteAcademicWorkflowPage: React.FC<Props> = ({ locale, module, portalKey }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [items, setItems] = useState<Array<{ title: string; detail: string }>>([]);

  useEffect(() => {
    if (module === 'finance') getFinanceBalance().then((value) => setItems([{ title: isAr ? 'الرصيد' : 'Balance', detail: `${value.balanceMinor / 100} ${value.currency}` }])).catch((error) => toast.error(error instanceof Error ? error.message : 'Unable to load finance balance.'));
    if (module === 'reports') getInstitutionalReport().then((value) => setItems(Object.entries(value).map(([key, detail]) => ({ title: key, detail: String(detail) })))).catch((error) => toast.error(error instanceof Error ? error.message : 'Unable to load report.'));
  }, [module, isAr, toast]);

  const title = isAr
    ? ({ finance:'الشؤون المالية', graduation:'التخرج والإخلاء', reports:'التقارير المؤسسية' }[module])
    : ({ finance:'Finance & Ledger', graduation:'Graduation & Clearance', reports:'Institutional Reports' }[module]);
  const portalTitle = isAr
    ? ({ student:'بوابة الطالب', instructor:'بوابة المحاضر', department:'بوابة القسم', admin:'بوابة الإدارة' }[portalKey])
    : ({ student:'Student Portal', instructor:'Faculty Portal', department:'Department Portal', admin:'Administration Portal' }[portalKey]);

  return (
    <PortalPage
      title={title}
      subtitle={isAr ? 'عمليات مرتبطة ببيانات النظام الفعلية' : 'Operations connected to authoritative system records'}
      breadcrumbs={[
        { label: portalTitle, path: `/${locale}/${portalKey}/dashboard` },
        { label: title },
      ]}
      locale={locale}
    >
      <div className="space-y-4">
        {module === 'graduation' && (
          <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900">
            {isAr
              ? 'لا توجد قائمة مؤسسية معتمدة بمتطلبات التخرج أو واجهة لقراءة حالة الإخلاء. لا يمكن تقديم ادعاءات إخلاء عامة حتى تتوفر المتطلبات وآلية المراجعة.'
              : 'No approved institutional graduation requirements or clearance-status read API are available. Generic clearance claims cannot be submitted until requirements and a review workflow are defined.'}
          </div>
        )}
        {items.length > 0 && (
          <div className="grid gap-3">
            {items.map((item, index) => (
              <div key={`${item.title}-${index}`} className="rounded-xl border border-[#DCE3EB] bg-white p-4">
                <div className="text-xs font-bold text-[#082B50]">{item.title}</div>
                <div className="mt-1 text-xs text-[#607086] break-words">{item.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PortalPage>
  );
};
