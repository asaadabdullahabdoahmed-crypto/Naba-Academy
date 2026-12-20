import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, FileText, CheckCircle2, ChevronRight, ChevronLeft, ArrowRight, ArrowLeft, Clock, ShieldCheck } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { listPublishedExaminationResults, PublishedExaminationResult } from '../../services/assessmentClient';
import { useToast } from '../../components/ui/toast';
import { getGpa } from '../../services/remainingAcademicClient';

interface StudentGradesPageProps {
  locale: Locale;
}

export const StudentGradesPage: React.FC<StudentGradesPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [results, setResults] = useState<PublishedExaminationResult[]>([]);
  const [gpa, setGpa] = useState<number | null>(null);
  const [scale, setScale] = useState<number | null>(null);
  const [resultsLoading, setResultsLoading] = useState(true);
  const [resultsError, setResultsError] = useState(false);
  const [retry, setRetry] = useState(0);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  useEffect(() => {
    let active = true;
    setResultsLoading(true);
    setResultsError(false);
    listPublishedExaminationResults()
      .then((items) => { if (active) setResults(items); })
      .catch((error: unknown) => {
        if (active) {
          setResults([]);
          setResultsError(true);
          toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل الدرجات المنشورة.' : 'Unable to load published grades.'));
        }
      })
      .finally(() => { if (active) setResultsLoading(false); });
    getGpa()
      .then((value) => {
        if (!active) return;
        setGpa(value.gpa);
        setScale(value.scale ?? null);
      })
      .catch((error: unknown) => {
        if (active) toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل المعدل التراكمي.' : 'Unable to load GPA.'));
      });
    return () => { active = false; };
  }, [isAr, retry, toast]);

  return (
    <PortalPage
      title={isAr ? 'السجل والدرجات الأكاديمية' : 'Course Grades & Evaluations'}
      subtitle={
        isAr
          ? 'استعراض درجات أعمال السنة، الاختبارات الفصلية، والمعدل التراكمي'
          : 'Review coursework scores, term assessments, and cumulative evaluations'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة الطالب' : 'Student Portal', path: `/${locale}/student/dashboard` },
        { label: isAr ? 'السجل والدرجات' : 'Grades' },
      ]}
      locale={locale}
      actions={
        <Link
          to={`/${locale}/student/transcript`}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#082B50] hover:bg-[#061E38] text-white rounded-lg text-xs font-bold transition-colors shadow-xs"
        >
          <FileText size={14} className="text-[#D6A53A]" />
          <span>{isAr ? 'السجل الأكاديمي الشامل' : 'Official Transcript'}</span>
        </Link>
      }
    >
      <div className="space-y-6">
        {/* GPA & Assessment Status Shell (Honest, factual data indicators) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-5 text-center shadow-xs">
            <span className="text-xs text-[#607086] font-medium block">
              {isAr ? 'المعدل الفصلي الحالي' : 'Current Term GPA'}
            </span>
            <div className="text-2xl font-black text-[#082B50] mt-1 font-mono">—</div>
            <span className="text-[11px] text-[#607086] mt-1 block">
              {isAr ? 'بيانات المعدل الفصلي غير متاحة من الخدمة الحالية' : 'Term GPA is not provided by the connected service'}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-5 text-center shadow-xs">
            <span className="text-xs text-[#607086] font-medium block">
              {isAr ? 'المعدل التراكمي العام' : 'Cumulative GPA'}
            </span>
            <div className="text-2xl font-black text-[#082B50] mt-1 font-mono">{gpa ?? '—'}{scale ? ` / ${scale}` : ''}</div>
            <span className="text-[11px] text-[#607086] mt-1 block">
              {isAr ? 'حسب السجل الأكاديمي' : 'Per academic record'}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-5 text-center shadow-xs">
            <span className="text-xs text-[#607086] font-medium block">
              {isAr ? 'الساعات المعتمدة المجتازة' : 'Earned Credit Hours'}
            </span>
            <div className="text-2xl font-black text-[#082B50] mt-1 font-mono">
              —
            </div>
            <span className="text-[11px] text-[#607086] mt-1 block">
              {isAr ? 'تفاصيل الخطة الدراسية غير متصلة' : 'Study-plan credit data is not connected'}
            </span>
          </div>
        </div>

        {/* Published examination grades returned only by the academic backend */}
        {resultsLoading ? (
          <p role="status" className="rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#607086]">
            {isAr ? 'جارٍ تحميل النتائج المنشورة…' : 'Loading published results…'}
          </p>
        ) : resultsError ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
            <p>{isAr ? 'تعذر تحميل النتائج؛ لا يمكن استنتاج حالة الدرجات.' : 'Results could not be loaded; grade status cannot be inferred.'}</p>
            <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-2 font-bold underline">
              {isAr ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        ) : results.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {results.map((result) => (
              <div key={result.attemptId} className="rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs">
                <div className="text-sm font-bold text-[#102033]">{isAr ? result.titleAr : result.titleEn}</div>
                <div className="mt-3 flex items-end justify-between">
                  <span className="text-xs text-[#607086]">{isAr ? 'الدرجة النهائية' : 'Final score'}</span>
                  <span className="text-2xl font-black text-[#082B50] font-mono">{result.score ?? '—'} / {result.totalMarks}</span>
                </div>
                <div className="mt-2 text-[10px] text-[#607086]">
                  {result.publishedAt ? new Date(result.publishedAt).toLocaleString() : (isAr ? 'تم الاعتماد والنشر' : 'Approved and published')}
                </div>
              </div>
            ))}
          </div>
        ) : (
        <div className="bg-white rounded-2xl border border-[#DCE3EB] p-10 md:p-16 text-center shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
            <Award size={28} className="text-[#082B50]" />
          </div>

          <h3 className="text-base md:text-lg font-bold text-[#102033] mb-2">
            {isAr ? 'لم تُرجع الخدمة نتائج اختبارات منشورة' : 'No published examination results were returned'}
          </h3>

          <p className="text-xs text-[#607086] max-w-lg mx-auto mb-6 leading-relaxed">
            {isAr
              ? 'تعرض هذه الصفحة نتائج الاختبارات المنشورة فقط. تُراجع درجات التكليفات في صفحة التكليفات؛ ولا توفر الخدمة الحالية كشفاً كاملاً أو معدل الفصل والساعات المكتسبة.'
              : 'This page displays published examination results only. Assignment grades appear with coursework; the current service does not provide a complete transcript, term GPA, or earned credits.'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/${locale}/student/transcript`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#082B50] hover:bg-[#061E38] text-white text-xs font-bold transition-colors shadow-xs"
            >
              <FileText size={14} className="text-[#D6A53A]" />
              <span>{isAr ? 'استعراض السجل الأكاديمي' : 'View Academic Transcript'}</span>
            </Link>

            <Link
              to={`/${locale}/student/courses`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white hover:bg-[#EFF3F8] border border-[#DCE3EB] text-[#082B50] text-xs font-semibold transition-colors"
            >
              <span>{isAr ? 'المقررات الدراسية المسجلة' : 'Registered Courses'}</span>
              <ArrowIcon size={14} />
            </Link>
          </div>
        </div>
        )}
      </div>
    </PortalPage>
  );
};
