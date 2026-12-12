import React, { useEffect, useState } from 'react';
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

interface InstructorExamsPageProps {
  locale: Locale;
}

export const InstructorExamsPage: React.FC<InstructorExamsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [sectionId, setSectionId] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [saving, setSaving] = useState(false);
  const [exams, setExams] = useState<ScheduledExamination[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listInstructorExaminations()
      .then((items) => { if (active) setExams(items); })
      .catch((error: unknown) => { if (active) toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل الاختبارات.' : 'Unable to load examinations.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isAr, toast]);

  const handleCreate = async () => {
    if (!sectionId || !titleAr || !titleEn || !startsAt || !endsAt) {
      toast.error(isAr ? 'يرجى إدخال جميع حقول الاختبار.' : 'Please complete all examination fields.');
      return;
    }
    setSaving(true);
    try {
      await createExamination({
        sectionId,
        titleAr,
        titleEn,
        type: 'midterm',
        durationMinutes,
        maxAttempts: 1,
        totalMarks: 100,
        startsAt,
        endsAt,
        requiresProctoring: true,
      });
      toast.success(isAr ? 'تم إنشاء مسودة الاختبار.' : 'Examination draft created.');
      setShowCreate(false);
      setExams(await listInstructorExaminations());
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
      actions={
        <button
          type="button"
          onClick={() => setShowCreate((value) => !value)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#082B50] text-white rounded-lg text-xs font-semibold border border-[#082B50]"
        >
          <Plus size={14} className="text-[#D6A53A]/60" />
          <span>{isAr ? 'إنشاء اختبار جديد' : 'Create Exam'}</span>
        </button>
      }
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
          <div className="grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-5 sm:grid-cols-2">
            {[
              { label: isAr ? 'معرّف الشعبة' : 'Section ID', value: sectionId, setter: setSectionId, type: 'text' },
              { label: isAr ? 'عنوان الاختبار بالعربية' : 'Exam title (Arabic)', value: titleAr, setter: setTitleAr, type: 'text' },
              { label: isAr ? 'عنوان الاختبار بالإنجليزية' : 'Exam title (English)', value: titleEn, setter: setTitleEn, type: 'text' },
              { label: isAr ? 'مدة الاختبار بالدقائق' : 'Duration (minutes)', value: String(durationMinutes), setter: (value: string) => setDurationMinutes(Number(value) || 1), type: 'number' },
              { label: isAr ? 'وقت البدء' : 'Starts at', value: startsAt, setter: setStartsAt, type: 'datetime-local' },
              { label: isAr ? 'وقت الانتهاء' : 'Ends at', value: endsAt, setter: setEndsAt, type: 'datetime-local' },
            ].map((field) => (
              <label key={field.label} className="text-xs font-bold text-[#102033]">
                {field.label}
                <input
                  type={field.type}
                  value={field.value}
                  onChange={(event) => field.setter(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs"
                />
              </label>
            ))}
            <button type="button" onClick={handleCreate} disabled={saving} className="sm:col-span-2 rounded-lg bg-[#082B50] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">
              {saving ? (isAr ? 'جاري الحفظ…' : 'Saving…') : (isAr ? 'إنشاء مسودة الاختبار' : 'Create Examination Draft')}
            </button>
          </div>
        )}

        {/* Exams Content Container or Honest Empty State */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-10 text-center text-xs text-[#607086]">{isAr ? 'جاري تحميل الاختبارات…' : 'Loading examinations…'}</div>
        ) : exams.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {exams.map((exam) => (
              <div key={exam.id} className="rounded-2xl border border-[#DCE3EB] bg-white p-5">
                <div className="text-sm font-bold text-[#102033]">{isAr ? exam.titleAr : exam.titleEn}</div>
                <div className="mt-2 text-[11px] text-[#607086]">{exam.id}</div>
                <div className="mt-2 text-xs text-[#607086]">{new Date(exam.startsAt).toLocaleString()} · {exam.status}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-12 text-center shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
              <Award size={28} />
            </div>
            <h3 className="text-base font-bold text-[#102033] mb-1">
              {isAr ? 'لا توجد اختبارات مجدولة حالياً' : 'No exams currently scheduled.'}
            </h3>
            <p className="text-xs text-[#607086] max-w-md mx-auto leading-relaxed mb-6">
              {isAr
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
