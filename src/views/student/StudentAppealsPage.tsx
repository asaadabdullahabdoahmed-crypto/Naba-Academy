import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, FilePlus, Send, ShieldCheck, LifeBuoy } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { createAppeal, listMyAppeals } from '../../services/academicWorkflowClient';
import { createSupportTicket } from '../../services/remainingAcademicClient';

interface StudentAppealsPageProps {
  locale: Locale;
}

export const StudentAppealsPage: React.FC<StudentAppealsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();

  const [appealType, setAppealType] = useState<'GRADE'|'ABSENCE'|'EXAM_CONFLICT'|'GENERAL_SUPPORT'>('GRADE');
  const [courseCode, setCourseCode] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [appeals, setAppeals] = useState<Array<{ id: string; reason: string; status: string; createdAt: string }>>([]);

  useEffect(() => {
    listMyAppeals()
      .then(setAppeals)
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل التظلمات.' : 'Unable to load appeals.')));
  }, [isAr, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || (appealType === 'GRADE' && !courseCode.trim())) {
      toast.error(isAr ? 'يرجى إدخال سبب الطلب ومعرّف السجل لتظلم الدرجات.' : 'Enter the request details and an academic record ID for grade appeals.');
      return;
    }
    setSubmitting(true);
    try {
      if (appealType === 'GRADE') {
        await createAppeal(courseCode.trim(), reason.trim());
        setAppeals(await listMyAppeals());
        toast.success(isAr ? 'تم إرسال التظلم للمراجعة.' : 'Grade appeal submitted for review.');
      } else {
        const subjects: Record<string, [string, string]> = {
          ABSENCE: ['Attendance inquiry', 'استفسار عن الحضور'],
          EXAM_CONFLICT: ['Examination schedule conflict', 'تعارض جدول الاختبارات'],
          GENERAL_SUPPORT: ['Academic support inquiry', 'استفسار دعم أكاديمي'],
        };
        const [subjectEn, subjectAr] = subjects[appealType];
        await createSupportTicket(
          'academic_advising',
          isAr ? subjectAr : subjectEn,
          reason.trim(),
          'normal',
        );
        toast.success(isAr ? 'تم إرسال الطلب إلى الدعم الأكاديمي. لا يُعد ذلك اعتماداً لعذر أو استثناء.' : 'Request sent to academic support. This does not constitute approval of an excuse or exception.');
      }
      setReason('');
      setCourseCode('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر إرسال التظلم.' : 'Unable to submit appeal.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalPage
      title={isAr ? 'التظلمات الأكاديمية والدعم الطلابي' : 'Academic Appeals & Student Support'}
      subtitle={
        isAr
          ? 'تقديم طلبات مراجعة الدرجات، الأعذار المقبولة، والاستفسارات الأكاديمية'
          : 'Submit grade review requests, attendance excuses, and academic inquiries'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة الطالب' : 'Student Portal', path: `/${locale}/student/dashboard` },
        { label: isAr ? 'التظلمات والدعم' : 'Appeals & Support' },
      ]}
      locale={locale}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Appeal Submission Form (2 Cols) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#DCE3EB] p-6 md:p-8 shadow-xs space-y-5">
          <div>
            <h3 className="text-sm font-bold text-[#102033]">
              {isAr ? 'تقديم تظلم درجات أو طلب دعم أكاديمي' : 'Submit a Grade Appeal or Academic Support Request'}
            </h3>
            <p className="text-xs text-[#607086] mt-0.5">
              {isAr
                ? 'تُرسل تظلمات الدرجات للمراجعة؛ أما الاستفسارات الأخرى فتُسجل كتذاكر دعم ولا تمثل قرارات اعتماد.'
                : 'Grade appeals enter the review workflow; other inquiries are support tickets, not approval decisions.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#102033] mb-1.5">
                  {isAr ? 'نوع الطلب' : 'Request Category'}
                </label>
                <select
                  aria-label={isAr ? 'نوع التظلم' : 'Appeal type'}
                  value={appealType}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === 'GRADE' || value === 'ABSENCE' || value === 'EXAM_CONFLICT' || value === 'GENERAL_SUPPORT') {
                      setAppealType(value);
                    }
                  }}
                  className="w-full bg-[#F7F9FC] border border-[#DCE3EB] rounded-xl px-3.5 py-2.5 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50] cursor-pointer"
                >
                  <option value="GRADE">{isAr ? 'إعادة مراجعة رصد درجة' : 'Grade Verification / Re-check'}</option>
                  <option value="ABSENCE">{isAr ? 'عذر غياب عن محاضرة أو اختبار' : 'Absence or Exam Excuse'}</option>
                  <option value="EXAM_CONFLICT">{isAr ? 'تعارض مواعيد الاختبارات' : 'Exam Schedule Conflict'}</option>
                  <option value="GENERAL_SUPPORT">{isAr ? 'دعم فني أو أكاديمي عام' : 'General Academic Support'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#102033] mb-1.5">
                  {isAr ? 'معرّف السجل الأكاديمي' : 'Academic Record ID'}
                </label>
                <input
                  aria-label={isAr ? 'معرّف السجل الأكاديمي' : 'Academic record UUID'}
                  type="text"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder={isAr ? 'UUID للسجل الأكاديمي' : 'Academic record UUID'}
                  required={appealType === 'GRADE'}
                  disabled={appealType !== 'GRADE'}
                  className="w-full bg-[#F7F9FC] border border-[#DCE3EB] rounded-xl px-3.5 py-2.5 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#102033] mb-1.5">
                {isAr ? 'بيان أسباب الطلب ومبرراته' : 'Detailed Justification & Background'}
              </label>
              <textarea
                aria-label={isAr ? 'تفاصيل التظلم' : 'Appeal details'}
                rows={5}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  isAr
                    ? 'وضح بالتفصيل حيثيات طلبك والمستندات الداعمة له...'
                    : 'Provide comprehensive explanation and supporting circumstances...'
                }
                className="w-full bg-[#F7F9FC] border border-[#DCE3EB] rounded-xl p-3.5 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
                required
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#082B50] hover:bg-[#061E38] text-white rounded-lg text-xs font-bold transition-colors shadow-xs cursor-pointer disabled:opacity-60"
              >
                <Send size={14} className="text-[#D6A53A]" />
                <span>{submitting ? (isAr ? 'جارٍ الإرسال…' : 'Submitting…') : (isAr ? 'إرسال الطلب' : 'Submit Request')}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Regulations & Past Status (1 Col) */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#082B50]" />
              <h3 className="text-xs font-bold text-[#102033]">
                {isAr ? 'ضوابط التظلمات الأكاديمية' : 'Appeals Regulations'}
              </h3>
            </div>
            <p className="text-[11px] text-[#607086] leading-relaxed">
              {isAr
                ? 'يتم تقديم طلبات التظلم والاستفسارات الأكاديمية وفق الضوابط واللوائح الأكاديمية، ويتم إشعار الطالب بقرار اللجنة عبر المنصة.'
                : 'Academic appeals and inquiries are processed in accordance with academic regulations.'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-[#102033]">
              {isAr ? 'تظلمات الدرجات السابقة' : 'Past Grade Appeals'}
            </h3>
            {appeals.length === 0 ? (
              <div className="text-center py-6 text-xs text-[#607086]">
                <LifeBuoy size={24} className="mx-auto mb-2 text-[#082B50]" />
                <p>{isAr ? 'لا توجد طلبات تظلم سابقة' : 'No prior appeals found'}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {appeals.map((appeal) => (
                  <div key={appeal.id} className="rounded-lg border border-[#DCE3EB] p-3">
                    <div className="text-[10px] font-bold text-[#082B50]">{appeal.status}</div>
                    <p className="mt-1 text-[11px] text-[#607086] line-clamp-2">{appeal.reason}</p>
                    <div className="mt-1 text-[9px] text-[#607086]">{new Date(appeal.createdAt).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PortalPage>
  );
};
