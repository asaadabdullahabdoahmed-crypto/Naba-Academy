import { CourseActivities, learningSummary, orderLearningUnits } from '../../components/academic/LearningWorkspace';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Clock3, MapPin } from 'lucide-react';
import { AcademicDataStateMessage, getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';
import { PortalPage } from '../../components/scaffold/PortalPage';
import type { AcademicSection } from '../../contracts/academicOperations';
import { useTranslation } from '../../i18n/dictionaries';
import type { Locale } from '../../i18n/dictionaries';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';
import {
  getStudentLearningLessons,
  getStudentLearningModules,
  type StudentLearningLesson,
  type StudentLearningModule,
} from '../../services/remainingAcademicClient';

interface StudentCourseDetailPageProps {
  locale: Locale;
}

export const StudentCourseDetailPage: React.FC<StudentCourseDetailPageProps> = ({ locale }) => {
  const { courseId: sectionId } = useParams<{ courseId: string }>();
  const { isAr } = useTranslation();
  const [section, setSection] = useState<AcademicSection | null>(null);
  const [state, setState] = useState<AcademicDataState>('loading');
  const [retry, setRetry] = useState(0);
  const [modules, setModules] = useState<Array<StudentLearningModule & { lessons: StudentLearningLesson[] }>>([]);
  const [learningState, setLearningState] = useState<AcademicDataState>('loading');
  const [learningRetry, setLearningRetry] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;
  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const messageState = state === 'ready' ? 'error' : state;

  useEffect(() => {
    if (!sectionId) {
      setState('error');
      return;
    }
    const controller = new AbortController();
    setState('loading');
    setSection(null);
    setModules([]);
    setLearningState('loading');
    listAllMyEnrollments(controller.signal)
      .then((enrollments) => {
        if (controller.signal.aborted) return;
        const enrollment = enrollments.find(
          (item) => item.status === 'active' && item.section.id === sectionId,
        );
        if (!enrollment) {
          setSection(null);
          setState('forbidden');
          return;
        }
        setSection(enrollment.section);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSection(null);
        setState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [retry, sectionId]);

  useEffect(() => {
    if (state !== 'ready' || !section) return;
    const controller = new AbortController();
    setLearningState('loading');
    getStudentLearningModules(section.id, controller.signal)
      .then(async (publishedModules) => {
        const withLessons = await Promise.all(
          publishedModules.map(async (module) => ({
            ...module,
            lessons: await getStudentLearningLessons(module.id, controller.signal),
          })),
        );
        if (controller.signal.aborted) return;
        setModules(orderLearningUnits(withLessons));
        setLearningState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setModules([]);
        setLearningState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [learningRetry, section, state]);

  const summary = learningSummary(modules);
  const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daysAr = ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];

  return (
    <PortalPage
      title={state === 'ready' && section
        ? (isAr ? section.course.nameAr : section.course.nameEn)
        : text('Course Details', 'تفاصيل المقرر')}
      subtitle={text('Course information returned for your enrolled section.', 'بيانات المقرر الواردة للشعبة المسجل بها الطالب.')}
      breadcrumbs={[
        { label: text('Student Portal', 'بوابة الطالب'), path: `/${locale}/student/dashboard` },
        { label: text('My Courses', 'مقرراتي الدراسية'), path: `/${locale}/student/courses` },
        { label: state === 'ready' && section ? section.course.code : text('Course details', 'تفاصيل المقرر') },
      ]}
      locale={locale}
      actions={
        <Link
          to={`/${locale}/student/courses`}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-bold text-[#09294D] hover:bg-[#F1F5F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
        >
          <BackIcon size={16} aria-hidden="true" />
          {text('Back to courses', 'العودة للمقررات')}
        </Link>
      }
    >
      {state !== 'ready' || !section ? (
        <section className="rounded-2xl border border-[#CBD5E1] bg-white px-5 shadow-sm" aria-live="polite" aria-busy={state === 'loading'}>
          <AcademicDataStateMessage
            state={messageState}
            locale={locale}
            resource={text('course details', 'تفاصيل المقرر')}
            onRetry={messageState === 'error' ? () => setRetry((value) => value + 1) : undefined}
          />
        </section>
      ) : (
        <div className="space-y-5">
          <CourseActivities locale={locale} />
          {learningState === 'ready' && summary.total > 0 && (
            <section aria-label={text('Learning progress', 'التقدم الدراسي')} className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="font-bold text-[#09294D]">{text('Completed lessons', 'الدروس المكتملة')}: {summary.completed}/{summary.total}</p>
                <Link to={`/${locale}/student/courses/${section.id}/lessons/${summary.next!.id}`} className="inline-flex min-h-11 items-center rounded-xl bg-[#0F766E] px-5 py-2 font-bold text-white">
                  {summary.completed===summary.total?text('Review course','مراجعة المقرر'):text('Continue learning','متابعة التعلم')}
                </Link>
              </div>
              <progress aria-label={text('Course completion', 'إكمال المقرر')} className="mt-4 h-3 w-full accent-[#0F766E]" max={100} value={summary.percent}>{summary.percent}%</progress>
            </section>
          )}
          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-7">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                <BookOpen size={24} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0284C7]">{section.course.code} · {text('Section', 'الشعبة')} {section.code}</p>
                <h2 className="mt-1 break-words text-xl font-bold text-[#09294D]">{isAr ? section.course.nameAr : section.course.nameEn}</h2>
                <p className="mt-2 break-words text-sm text-[#64748B]">{isAr ? section.term.nameAr : section.term.nameEn} · {section.term.code}</p>
                <p className="mt-2 break-words text-sm text-[#64748B]">{text('Instructors: ', 'المدرسون: ')}{section.instructors?.length
                  ? section.instructors.map(teacher => isAr ? teacher.nameAr || teacher.nameEn : teacher.nameEn || teacher.nameAr).join(' · ')
                  : text('No instructor names available.', 'لا تتوفر أسماء المدرسين حاليًا.')}</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-7">
            <h2 className="mb-4 border-b border-[#CBD5E1] pb-3 font-bold text-[#09294D]">{text('Section timetable', 'جدول الشعبة')}</h2>
            {!section.schedule?.length ? (
              <p role="status" className="rounded-xl bg-[#F1F5F9] p-4 text-sm leading-6 text-[#64748B]">
                {text('No meeting times were provided for this section.', 'لم تُقدّم مواعيد محاضرات لهذه الشعبة.')}
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {section.schedule.map((meeting, index) => (
                  <li key={`${meeting.dayOfWeek}-${meeting.startsAt}-${index}`} className="min-w-0 rounded-xl bg-[#F1F5F9] p-4">
                    <p className="font-bold text-[#09294D]">
                      {(isAr ? daysAr : daysEn)[meeting.dayOfWeek] || text('Day not provided', 'اليوم غير محدد')}
                    </p>
                    <p className="mt-2 flex items-center gap-2 text-sm text-[#334155]">
                      <Clock3 size={15} className="shrink-0 text-[#0284C7]" aria-hidden="true" />
                      {meeting.startsAt || text('Start time not provided', 'وقت البدء غير محدد')}
                      {meeting.endsAt ? `–${meeting.endsAt}` : ` · ${text('End time not provided', 'وقت الانتهاء غير محدد')}`}
                    </p>
                    {meeting.location && (
                      <p className="mt-2 flex items-center gap-2 text-sm text-[#64748B]">
                        <MapPin size={15} className="shrink-0" aria-hidden="true" /> {meeting.location}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-7">
            <h2 className="mb-4 border-b border-[#CBD5E1] pb-3 font-bold text-[#09294D]">
              {text('Learning modules', 'الوحدات التعليمية')}
            </h2>
            {learningState !== 'ready' ? (
              <div aria-live="polite" aria-busy={learningState === 'loading'}>
                <AcademicDataStateMessage
                  state={learningState}
                  locale={locale}
                  resource={text('learning content', 'المحتوى التعليمي')}
                  onRetry={learningState === 'error' ? () => setLearningRetry((value) => value + 1) : undefined}
                />
              </div>
            ) : modules.length === 0 ? (
              <p role="status" className="rounded-xl bg-[#F1F5F9] p-4 text-sm leading-6 text-[#64748B]">
                {text('No published learning modules are available for this section.', 'لا توجد وحدات تعليمية منشورة لهذه الشعبة.')}
              </p>
            ) : (
              <div className="space-y-4">
                {modules.map((module) => (
                  <section key={module.id} className="rounded-xl border border-[#CBD5E1] p-4">
                    <h3 className="font-bold text-[#09294D]">{isAr ? module.titleAr : module.titleEn}</h3>
                    {(isAr ? module.descriptionAr : module.descriptionEn) && (
                      <p className="mt-2 text-sm leading-6 text-[#64748B]">
                        {isAr ? module.descriptionAr : module.descriptionEn}
                      </p>
                    )}
                    {module.lessons.length === 0 ? (
                      <p className="mt-3 text-sm text-[#64748B]">
                        {text('No published lessons in this module.', 'لا توجد دروس منشورة في هذه الوحدة.')}
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-[#E2E8F0]">
                        {module.lessons.map((lesson) => (
                          <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                            <Link
                              to={`/${locale}/student/courses/${section.id}/lessons/${lesson.id}`}
                              className="min-h-11 flex-1 content-center font-semibold text-[#0F766E] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
                            >
                              {isAr ? lesson.titleAr : lesson.titleEn}
                            </Link>
                            <span className="text-sm text-[#64748B]">
                              {lesson.progressPercent}% {text('complete', 'مكتمل')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
            )}
          </section>

          <p className="flex items-start gap-2 rounded-xl border border-[#CBD5E1] bg-white p-4 text-sm leading-6 text-[#64748B]">
            <CalendarDays size={17} className="mt-0.5 shrink-0 text-[#0284C7]" aria-hidden="true" />
            {text('Only published learning content and your server-recorded progress are shown.', 'يُعرض المحتوى التعليمي المنشور وتقدمك المسجل على الخادم فقط.')}
          </p>
        </div>
      )}
    </PortalPage>
  );
};
