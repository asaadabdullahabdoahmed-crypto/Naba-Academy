import { ExaminationWorkspace } from '../../components/academic/ExaminationWorkspace';
import { selectAssignedCourse } from '../../services/courseWorkspace';
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  Plus,
  Calendar,
  Search,
  Award,
} from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { createExamination, listInstructorExaminations, ScheduledExamination } from '../../services/assessmentClient';
import type { AcademicSection } from '../../contracts/academicOperations';
import { listAllMySections } from '../../services/academicOperationsClient';

interface InstructorExamsPageProps {
  locale: Locale;
}

export const InstructorExamsPage: React.FC<InstructorExamsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreate, setShowCreate] = useState(()=>new URLSearchParams(window.location.search).get('create')==='exam');
  const [sectionId, setSectionId] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [examType, setExamType] = useState<ScheduledExamination['type']>('midterm');
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [totalMarks, setTotalMarks] = useState(100);
  const [requiresProctoring, setRequiresProctoring] = useState(false);
  const [workspaceExamId, setWorkspaceExamId] = useState('');
  const [saving, setSaving] = useState(false);
  const [exams, setExams] = useState<ScheduledExamination[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [sectionsLoading, setSectionsLoading] = useState(true);

  const filteredExams = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase();
    return exams.filter((exam) => !query || [
      exam.titleAr,
      exam.titleEn,
      exam.sectionId,
      exam.id,
    ].some((value) => value.toLocaleLowerCase().includes(query)));
  }, [exams, searchTerm]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    listInstructorExaminations()
      .then((items) => { if (active) setExams(items); })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : (isAr ? 'تعذر تحميل الاختبارات.' : 'Unable to load examinations.');
        setLoadError(message);
        toast.error(message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isAr, retry, toast]);

  useEffect(() => {
    const controller = new AbortController();
    listAllMySections(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setSections(items);
        setSectionId((current) => selectAssignedCourse(items, current));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل الشعب المسندة.' : 'Unable to load assigned sections.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setSectionsLoading(false);
      });
    return () => controller.abort();
  }, [isAr, toast]);

  const handleCreate = async () => {
    const start = new Date(startsAt);
    const end = new Date(endsAt);
    if (!sectionId || !titleAr.trim() || !titleEn.trim() || !startsAt || !endsAt ||
      Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start ||
      durationMinutes < 1 || durationMinutes > 1440 ||
      maxAttempts < 1 || maxAttempts > 10 || totalMarks < 1 || totalMarks > 1000) {
      toast.error(isAr ? 'يرجى إدخال جميع حقول الاختبار.' : 'Please complete all examination fields.');
      return;
    }
    setSaving(true);
    try {
      await createExamination({
        sectionId,
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim(),
        type: examType,
        durationMinutes,
        maxAttempts,
        totalMarks,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        requiresProctoring,
      });
      toast.success(isAr ? 'تم إنشاء مسودة الاختبار.' : 'Examination draft created.');
      setShowCreate(false);
      try {
        setExams(await listInstructorExaminations());
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : (isAr ? 'تعذر تحديث قائمة الاختبارات.' : 'Examination created, but the list could not be refreshed.'));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر إنشاء الاختبار.' : 'Unable to create the examination.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalPage
      title={isAr ? 'إدارة ومواعيد الاختبارات' : 'Course Examinations & Schedules'}
      subtitle={
        isAr
          ? 'جدولة الاختبارات الدورية والنصفيّة والنهائية للشُعب المكلفة'
          : 'Schedule midterm and final examinations for assigned course sections'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'إدارة الاختبارات' : 'Exams' },
      ]}
      locale={locale}
      courseWorkspace={{ sectionId: sectionId, onCreate: kind=>{
        if(kind!=='exam')return false;
        setShowCreate(value=>!value);return true;
      } }}

    >
      <div className="space-y-4">
        {/* Search Filter */}
        <div className="bg-white rounded-2xl border border-[#DCE3EB] p-4 shadow-xs">
          <div className="relative">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[#607086]" />
            <input
              aria-label={isAr ? 'البحث في الاختبارات' : 'Search examinations'}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isAr ? 'بحث بعنوان الاختبار أو المقرر...' : 'Search by exam title or course...'}
              className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg ps-9 pe-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
            />
          </div>
        </div>

        {showCreate && (
          <form onSubmit={(event) => { event.preventDefault(); void handleCreate(); }} className="grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-5 sm:grid-cols-2">
            <label className="text-xs font-bold text-[#102033]">
              {isAr ? 'الشعبة المسندة' : 'Assigned section'}
              <select aria-label={isAr ? 'الشعبة المسندة' : 'Assigned section'} value={sectionId} onChange={(event) => setSectionId(event.target.value)} required disabled={sectionsLoading} className="mt-2 w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs">
                <option value="">{sectionsLoading ? (isAr ? 'جارٍ التحميل…' : 'Loading…') : (isAr ? 'اختر شعبة' : 'Select a section')}</option>
                {sections.map((section) => <option key={section.id} value={section.id}>{section.course.code} · {section.code}</option>)}
              </select>
            </label>
            {[
              { label: isAr ? 'عنوان الاختبار بالعربية' : 'Exam title (Arabic)', value: titleAr, setter: setTitleAr, type: 'text' },
              { label: isAr ? 'عنوان الاختبار بالإنجليزية' : 'Exam title (English)', value: titleEn, setter: setTitleEn, type: 'text' },
              { label: isAr ? 'مدة الاختبار بالدقائق' : 'Duration (minutes)', value: String(durationMinutes), setter: (value: string) => setDurationMinutes(Number(value)), type: 'number', min: 1, max: 1440 },
              { label: isAr ? 'وقت البدء' : 'Starts at', value: startsAt, setter: setStartsAt, type: 'datetime-local' },
              { label: isAr ? 'وقت الانتهاء' : 'Ends at', value: endsAt, setter: setEndsAt, type: 'datetime-local' },
            ].map((field) => (
              <label key={field.label} className="text-xs font-bold text-[#102033]">
                {field.label}
                <input
                  type={field.type}
                  min={field.type === 'number' ? field.min : undefined}
                  max={field.type === 'number' ? field.max : undefined}
                  required
                  value={field.value}
                  onChange={(event) => field.setter(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs"
                />
              </label>
            ))}
            <label className="text-xs font-bold text-[#102033]">
              {isAr ? 'نوع الاختبار' : 'Examination type'}
              <select value={examType} onChange={(event) => setExamType(event.target.value as ScheduledExamination['type'])} className="mt-2 w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs">
                <option value="quiz">{isAr ? 'اختبار قصير' : 'Quiz'}</option>
                <option value="midterm">{isAr ? 'اختبار منتصف الفصل' : 'Midterm'}</option>
                <option value="final">{isAr ? 'اختبار نهائي' : 'Final'}</option>
              </select>
            </label>
            <label className="text-xs font-bold text-[#102033]">
              {isAr ? 'الدرجة الكلية' : 'Total marks'}
              <input aria-label={isAr ? 'الدرجة الكلية' : 'Total marks'} type="number" min={1} max={1000} required value={totalMarks} onChange={(event) => setTotalMarks(Number(event.target.value))} className="mt-2 w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-bold text-[#102033]">
              {isAr ? 'عدد المحاولات' : 'Maximum attempts'}
              <input aria-label={isAr ? 'عدد المحاولات' : 'Maximum attempts'} type="number" min={1} max={10} required value={maxAttempts} onChange={(event) => setMaxAttempts(Number(event.target.value))} className="mt-2 w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-[#102033]">
              <input type="checkbox" checked={requiresProctoring} onChange={(event) => setRequiresProctoring(event.target.checked)} />
              {isAr ? 'يتطلب مراقبة إلكترونية' : 'Require online proctoring'}
            </label>
            <button type="submit" disabled={saving || sectionsLoading || sections.length === 0} className="sm:col-span-2 rounded-lg bg-[#082B50] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">
              {saving ? (isAr ? 'جاري الحفظ…' : 'Saving…') : (isAr ? 'إنشاء مسودة الاختبار' : 'Create Examination Draft')}
            </button>
          </form>
        )}

        {workspaceExamId && <ExaminationWorkspace key={workspaceExamId} examId={workspaceExamId} locale={locale} onChanged={()=>setRetry(value=>value+1)} />}
        {/* Exams Content Container or Honest Empty State */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-10 text-center text-xs text-[#607086]">{isAr ? 'جاري تحميل الاختبارات…' : 'Loading examinations…'}</div>
        ) : loadError ? (
          <div role="alert" className="rounded-2xl border border-[#DCE3EB] bg-white p-6 text-sm text-rose-700">
            <p>{loadError}</p>
            <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-3 font-bold underline">{isAr ? 'إعادة المحاولة' : 'Retry'}</button>
          </div>
        ) : filteredExams.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredExams.map((exam) => (
              <div key={exam.id} className="rounded-2xl border border-[#DCE3EB] bg-white p-5">
                <button type="button" className="mb-3 min-h-11 rounded-xl border px-4 py-2 font-bold text-[#09294D]" onClick={()=>setWorkspaceExamId(current=>current===exam.id?'':exam.id)}>{isAr?'الأسئلة والجدولة والتصحيح':'Questions, schedule and grading'}</button>
                <div className="text-sm font-bold text-[#102033]">{isAr ? exam.titleAr : exam.titleEn}</div>
                <div className="mt-2 text-[11px] text-[#607086]">{sections.find((section) => section.id === exam.sectionId)?.course.code ?? exam.sectionId}</div>
                <div className="mt-2 text-xs text-[#607086]">{new Date(exam.startsAt).toLocaleString(isAr ? 'ar' : 'en')} · {exam.status}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-12 text-center shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
              <Award size={28} />
            </div>
            <h3 className="text-base font-bold text-[#102033] mb-1">
              {exams.length && searchTerm.trim()
                ? (isAr ? 'لا توجد اختبارات مطابقة للبحث' : 'No examinations match the search')
                : (isAr ? 'لا توجد اختبارات مجدولة حالياً' : 'No exams currently scheduled.')}
            </h3>
            <p className="text-xs text-[#607086] max-w-md mx-auto leading-relaxed mb-6">
              {exams.length && searchTerm.trim()
                ? (isAr ? 'غيّر عبارة البحث لرؤية اختبارات أخرى.' : 'Adjust your search to see other examinations.')
                : isAr
                ? 'ستظهر هنا مواعيد الاختبارات النصفية والنهائية للشُعب المكلفة فور اعتمادها في التقويم الأكاديمي.'
                : 'Midterm and final exam schedules for your assigned sections will appear here once approved.'}
            </p>
            <Link
              to={`/${locale}/instructor/dashboard`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-[#EFF3F8] border border-[#DCE3EB] text-[#082B50] rounded-lg text-xs font-bold transition-colors"
            >
              <span>{isAr ? 'العودة للوحة التحكم' : 'Return to Dashboard'}</span>
            </Link>
          </div>
        )}
      </div>
    </PortalPage>
  );
};
