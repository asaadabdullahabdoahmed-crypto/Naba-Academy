import React, { useState } from 'react';
import { Award, FileText, PlusCircle, ShieldCheck } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { requestAcademicDocument } from '../../services/completeAcademicClient';

interface StudentCertificatesPageProps {
  locale: Locale;
}

type DocumentType = 'transcript' | 'enrollment_letter' | 'certificate' | 'document';

export const StudentCertificatesPage: React.FC<StudentCertificatesPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [docType, setDocType] = useState<DocumentType>('enrollment_letter');
  const [saving, setSaving] = useState(false);
  const [lastRequestId, setLastRequestId] = useState('');

  const handleRequestDocument = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const request = await requestAcademicDocument(docType);
      setLastRequestId(request.id);
      setShowRequestModal(false);
      toast.success(isAr ? 'تم تسجيل طلب الوثيقة.' : 'Document request submitted.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تقديم طلب الوثيقة.' : 'Unable to submit the document request.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalPage
      title={isAr ? 'الوثائق والشهادات الأكاديمية' : 'Certificates & Documents'}
      subtitle={isAr ? 'تقديم طلبات الوثائق الأكاديمية الرسمية.' : 'Submit requests for official academic documents.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة الطالب' : 'Student Portal', path: `/${locale}/student/dashboard` },
        { label: isAr ? 'الوثائق والشهادات' : 'Certificates' },
      ]}
      locale={locale}
      actions={
        <button type="button" onClick={() => setShowRequestModal(true)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white">
          <PlusCircle size={15} />
          {isAr ? 'طلب وثيقة' : 'Request Document'}
        </button>
      }
    >
      <div className="space-y-5">
        <section className="flex items-start gap-4 rounded-2xl border border-[#DCE3EB] bg-white p-5">
          <ShieldCheck size={22} className="shrink-0 text-[#082B50]" />
          <div>
            <h2 className="text-sm font-bold text-[#102033]">{isAr ? 'معالجة وإصدار الوثائق' : 'Document processing and issuance'}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#607086]">
              {isAr
                ? 'يمكن تسجيل الطلب، لكن لا تتوفر واجهة لمراجعته أو إصدار الملف. رقم الطلب لا يعني أن الوثيقة صدرت أو أصبحت قابلة للتحقق.'
                : 'Requests can be recorded, but no interface is available to review or issue files. A request ID does not mean a document has been issued or can be verified.'}
            </p>
          </div>
        </section>

        {lastRequestId ? (
          <section className="rounded-2xl border border-[#DCE3EB] bg-white p-6" role="status">
            <Award size={24} className="mb-3 text-[#082B50]" />
            <h2 className="text-sm font-bold text-[#102033]">{isAr ? 'تم تسجيل طلب الوثيقة' : 'Document request recorded'}</h2>
            <p className="mt-2 break-all font-mono text-xs text-[#607086]">{lastRequestId}</p>
          </section>
        ) : (
          <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center">
            <FileText size={28} className="mx-auto mb-3 text-[#082B50]" />
            <h2 className="text-sm font-bold text-[#102033]">{isAr ? 'لم يتم تسجيل طلب في هذه الجلسة' : 'No request submitted in this session'}</h2>
            <p className="mt-2 text-xs text-[#607086]">
              {isAr ? 'يمكنك تقديم طلب جديد؛ ستظهر رسالة تأكيد ورقم الطلب بعد نجاح الإرسال.' : 'Submit a request to receive a confirmation and request ID.'}
            </p>
          </section>
        )}
      </div>

      {showRequestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="document-request-title" className="w-full max-w-md space-y-4 rounded-2xl border border-[#DCE3EB] bg-white p-6 shadow-2xl">
            <FileText size={24} className="mx-auto text-[#082B50]" />
            <h2 id="document-request-title" className="text-center text-base font-bold text-[#102033]">
              {isAr ? 'طلب وثيقة أكاديمية' : 'Request Academic Document'}
            </h2>
            <form onSubmit={handleRequestDocument} className="space-y-4">
              <label className="block text-xs font-bold text-[#102033]" htmlFor="document-type">
                {isAr ? 'نوع الوثيقة المطلوبة' : 'Document type'}
                <select
                  id="document-type"
                  value={docType}
                  onChange={(event) => setDocType(event.target.value as DocumentType)}
                  className="mt-2 w-full rounded-xl border border-[#DCE3EB] bg-[#F7F9FC] px-3 py-2.5 text-xs"
                >
                  <option value="enrollment_letter">{isAr ? 'إفادة قيد' : 'Enrollment letter'}</option>
                  <option value="transcript">{isAr ? 'كشف درجات' : 'Transcript'}</option>
                  <option value="certificate">{isAr ? 'شهادة' : 'Certificate'}</option>
                  <option value="document">{isAr ? 'وثيقة أكاديمية أخرى' : 'Other academic document'}</option>
                </select>
              </label>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowRequestModal(false)} className="min-h-10 rounded-lg border border-[#DCE3EB] px-4 py-2 text-xs font-bold">
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="submit" disabled={saving} className="min-h-10 rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                  {saving ? (isAr ? 'جارٍ التقديم…' : 'Submitting…') : (isAr ? 'تقديم الطلب' : 'Submit Request')}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </PortalPage>
  );
};
