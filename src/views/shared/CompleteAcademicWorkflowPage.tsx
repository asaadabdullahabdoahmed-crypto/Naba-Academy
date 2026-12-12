import React, { useEffect, useState } from 'react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import {
  getFinanceBalance,
  getInstitutionalReport,
  getAcademicInbox,
  requestAcademicDocument,
  submitGraduationClearance,
  submitAdmission,
  reserveLibraryResource,
  sendAcademicMessage,
} from '../../services/completeAcademicClient';

interface Props {
  locale: Locale;
  module: 'admissions'|'finance'|'documents'|'messages'|'library'|'graduation'|'reports';
  portalKey: 'student'|'instructor'|'department'|'admin';
}

export const CompleteAcademicWorkflowPage: React.FC<Props> = ({ locale, module, portalKey }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [secondary, setSecondary] = useState('');
  const [items, setItems] = useState<Array<{ title: string; detail: string }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (module === 'finance') getFinanceBalance().then((value) => setItems([{ title: isAr ? 'الرصيد' : 'Balance', detail: `${value.balanceMinor / 100} ${value.currency}` }])).catch((error) => toast.error(error instanceof Error ? error.message : 'Unable to load finance balance.'));
    if (module === 'messages') getAcademicInbox().then((value) => setItems(value.map((message) => ({ title: message.subject, detail: message.body })))).catch((error) => toast.error(error instanceof Error ? error.message : 'Unable to load inbox.'));
    if (module === 'reports') getInstitutionalReport().then((value) => setItems(Object.entries(value).map(([key, detail]) => ({ title: key, detail: String(detail) })))).catch((error) => toast.error(error instanceof Error ? error.message : 'Unable to load report.'));
  }, [module, isAr, toast]);

  const submit = async () => {
    setLoading(true);
    try {
      if (module === 'admissions') {
        const result = await submitAdmission(text, secondary || undefined);
        toast.success(isAr ? `تم تسجيل الطلب ${result.id}` : `Application submitted ${result.id}`);
      } else if (module === 'documents') {
        const result = await requestAcademicDocument(text as 'transcript'|'enrollment_letter'|'certificate'|'document');
        toast.success(isAr ? `تم طلب الوثيقة ${result.verificationCode}` : `Document requested ${result.verificationCode}`);
      } else if (module === 'messages') {
        await sendAcademicMessage(text, secondary || (isAr ? 'رسالة أكاديمية' : 'Academic message'), 'Academic portal message');
        toast.success(isAr ? 'تم إرسال الرسالة.' : 'Message sent.');
      } else if (module === 'library') {
        await reserveLibraryResource(text);
        toast.success(isAr ? 'تم حجز المورد.' : 'Resource reserved.');
      } else if (module === 'graduation') {
        await submitGraduationClearance({ [text || 'general']: secondary || 'completed' });
        toast.success(isAr ? 'تم تقديم بيانات الإخلاء.' : 'Clearance submitted.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تنفيذ العملية.' : 'Unable to complete the operation.'));
    } finally {
      setLoading(false);
    }
  };

  const title = isAr
    ? ({ admissions:'القبول والتسجيل', finance:'الشؤون المالية', documents:'الوثائق الأكاديمية', messages:'الرسائل', library:'المكتبة الرقمية', graduation:'التخرج والإخلاء', reports:'التقارير المؤسسية' }[module])
    : ({ admissions:'Admissions & Enrollment', finance:'Finance & Ledger', documents:'Academic Documents', messages:'Messaging', library:'Digital Library', graduation:'Graduation & Clearance', reports:'Institutional Reports' }[module]);

  return (
    <PortalPage title={title} subtitle={isAr ? 'عمليات مرتبطة ببيانات النظام الفعلية' : 'Operations connected to authoritative system records'} breadcrumbs={[{ label: title }]} locale={locale}>
      <div className="space-y-4">
        {module !== 'finance' && module !== 'messages' && module !== 'reports' && (
          <div className="grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 sm:grid-cols-3">
            <input value={text} onChange={(event) => setText(event.target.value)} placeholder={module === 'documents' ? (isAr ? 'نوع الوثيقة' : 'Document type') : (isAr ? 'المعرف المطلوب' : 'Required ID / key')} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
            <input value={secondary} onChange={(event) => setSecondary(event.target.value)} placeholder={isAr ? 'بيان إضافي' : 'Additional value'} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
            <button type="button" onClick={submit} disabled={loading} className="rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white disabled:opacity-60">
              {loading ? (isAr ? 'جارٍ التنفيذ…' : 'Processing…') : (isAr ? 'تنفيذ' : 'Submit')}
            </button>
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
