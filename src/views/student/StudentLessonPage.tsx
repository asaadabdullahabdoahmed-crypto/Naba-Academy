import { CourseActivities, LearningOutline, LessonArticle, orderLearningUnits, type LearningUnit } from '../../components/academic/LearningWorkspace';
import { LessonMediaViewer } from '../../components/academic/LessonMedia';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ExternalLink, FileText } from 'lucide-react';
import { AcademicDataStateMessage, getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useToast } from '../../components/ui/toast';
import { useTranslation } from '../../i18n/dictionaries';
import type { Locale } from '../../i18n/dictionaries';
import type { AcademicSection } from '../../contracts/academicOperations';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';
import {
  getStudentLearningLessons,
  getStudentLearningModules,
  saveStudentLearningProgress,
  type StudentLearningLesson,
  type StudentLearningModule,
} from '../../services/remainingAcademicClient';

interface StudentLessonPageProps {
  locale: Locale;
}

type LearningLesson = StudentLearningLesson & { module: StudentLearningModule };
type LessonPageState = AcademicDataState | 'missing';

function safeExternalUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export const StudentLessonPage: React.FC<StudentLessonPageProps> = ({ locale }) => {
  const { courseId: sectionId, lessonId } = useParams<{ courseId: string; lessonId: string }>();
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [section, setSection] = useState<AcademicSection | null>(null);
  const [lesson, setLesson] = useState<LearningLesson | null>(null);
  const [state, setState] = useState<LessonPageState>('loading');
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [units, setUnits] = useState<LearningUnit[]>([]);
  const text = (en: string, ar: string) => isAr ? ar : en;
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  useEffect(() => {
    if (!sectionId || !lessonId) {
      setState('missing');
      return;
    }
    const controller = new AbortController();
    setSection(null);
    setLesson(null);
    setUnits([]);
    setState('loading');

    listAllMyEnrollments(controller.signal)
      .then(async (enrollments) => {
        const enrollment = enrollments.find(
          (item) => item.status === 'active' && item.section.id === sectionId,
        );
        if (controller.signal.aborted) return;
        if (!enrollment) {
          setState('forbidden');
          return;
        }
        if (controller.signal.aborted) return;
        const enrolledSection = enrollment.section;
        const modules = await getStudentLearningModules(sectionId, controller.signal);
        const lessonLists = await Promise.all(
          modules.map(async (module) => ({
            module,
            lessons: await getStudentLearningLessons(module.id, controller.signal),
          })),
        );
        if (controller.signal.aborted) return;
        const ordered = orderLearningUnits(lessonLists.map(({module, lessons}) => ({...module, lessons})));
        setUnits(ordered);
        const match = ordered.flatMap(module => module.lessons.map(item => ({...item, module})))
          .find(item => item.id === lessonId);
        setSection(enrolledSection);
        setLesson(match || null);
        setState(match ? 'ready' : 'missing');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSection(null);
        setLesson(null);
        setState(getAcademicDataState(error));
      });

    return () => controller.abort();
  }, [lessonId, retry, sectionId]);

  const markComplete = async () => {
    if (!lesson || saving || lesson.progressPercent === 100) return;
    setSaving(true);
    try {
      const progress = await saveStudentLearningProgress(lesson.id, 100);
      setLesson(current => current?.id === lesson.id ? {...current, progressPercent: progress.progressPercent} : current);
      setUnits(current => current.map(unit => ({...unit, lessons: unit.lessons.map(item =>
        item.id === lesson.id ? {...item, progressPercent: progress.progressPercent} : item)})));
      toast.success(text('Lesson progress saved.', 'تم حفظ تقدم الدرس.'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text('Unable to save lesson progress.', 'تعذر حفظ تقدم الدرس.'));
    } finally {
      setSaving(false);
    }
  };

  const safeUrl = lesson?.contentType === 'link' ? safeExternalUrl(lesson.textContent) : null;
  const title = lesson ? (isAr ? lesson.titleAr : lesson.titleEn) : text('Learning lesson', 'الدرس التعليمي');

  const curriculum = units.flatMap(unit => unit.lessons);
  const position = curriculum.findIndex(item => item.id === lesson?.id);
  const previous = position > 0 ? curriculum[position - 1] : undefined;
  const next = position >= 0 ? curriculum[position + 1] : undefined;

  return (
    <PortalPage
      title={title}
      subtitle={section
        ? `${section.course.code} · ${isAr ? section.course.nameAr : section.course.nameEn}`
        : text('Published lesson content for your enrolled section.', 'محتوى الدرس المنشور للشعبة المسجل بها الطالب.')}
      breadcrumbs={[
        { label: text('Student Portal', 'بوابة الطالب'), path: `/${locale}/student/dashboard` },
        { label: text('My Courses', 'مقرراتي الدراسية'), path: `/${locale}/student/courses` },
        ...(section ? [{
          label: section.course.code,
          path: `/${locale}/student/courses/${section.id}`,
        }] : []),
        { label: title },
      ]}
      locale={locale}
      actions={
        <Link
          to={sectionId ? `/${locale}/student/courses/${sectionId}` : `/${locale}/student/courses`}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-bold text-[#09294D] hover:bg-[#F1F5F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
        >
          <BackIcon size={16} aria-hidden="true" />
          {text('Back to course', 'العودة إلى المقرر')}
        </Link>
      }
    >
      {state === 'loading' ? (
        <section className="rounded-2xl border border-[#CBD5E1] bg-white px-5 shadow-sm" aria-live="polite" aria-busy="true">
          <AcademicDataStateMessage state="loading" locale={locale} resource={text('lesson content', 'محتوى الدرس')} />
        </section>
      ) : state !== 'ready' && state !== 'missing' ? (
        <section className="rounded-2xl border border-[#CBD5E1] bg-white px-5 shadow-sm" aria-live="polite">
          <AcademicDataStateMessage
            state={state}
            locale={locale}
            resource={text('lesson content', 'محتوى الدرس')}
            onRetry={() => setRetry((value) => value + 1)}
          />
        </section>
      ) : state === 'missing' || !lesson ? (
        <section className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-sm" role="status">
          <p className="font-semibold text-[#334155]">
            {text('This published lesson could not be found for your enrolled section.', 'تعذر العثور على هذا الدرس المنشور ضمن الشعبة المسجل بها الطالب.')}
          </p>
        </section>
      ) : (
        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <aside className="min-w-0 lg:sticky lg:top-24">
            <LearningOutline units={units} sectionId={sectionId!} lessonId={lesson.id} locale={locale} />
          </aside>
          <div className="min-w-0 space-y-5">
          <CourseActivities locale={locale} />
          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                  <BookOpen size={24} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F766E]">
                    {isAr ? lesson.module.titleAr : lesson.module.titleEn}
                  </p>
                  <h2 className="mt-1 break-words text-xl font-bold text-[#09294D]">{title}</h2>
                </div>
              </div>
              <div className="min-w-40">
                <div className="mb-1 flex justify-between gap-3 text-xs text-[#64748B]">
                  <span>{text('Progress', 'التقدم')}</span>
                  <span>{lesson.progressPercent}%</span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded-full bg-[#E2E8F0]"
                  role="progressbar"
                  aria-label={text('Lesson progress', 'تقدم الدرس')}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={lesson.progressPercent}
                >
                  <div className="h-full rounded-full bg-[#0F766E]" style={{ width: `${lesson.progressPercent}%` }} />
                </div>
              </div>
            </div>
          </section>

          <section className="min-h-56 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-7">
            {lesson.contentType === 'text' && lesson.textContent ? (
              <LessonArticle content={lesson.textContent} locale={locale} />

            ) : lesson.contentType === 'document' || lesson.contentType === 'video' ? (
              <LessonMediaViewer
                key={lesson.id}
                lessonId={lesson.id}
                kind={lesson.contentType}
                locale={locale}
              />
            ) : lesson.contentType === 'link' && safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#09294D] px-4 py-2 font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
              >
                <ExternalLink size={17} aria-hidden="true" />
                {text('Open learning resource', 'فتح المورد التعليمي')}
              </a>
            ) : (
              <div className="flex min-h-44 flex-col items-center justify-center text-center">
                <FileText size={28} className="text-[#0284C7]" aria-hidden="true" />
                <p className="mt-3 max-w-xl text-sm leading-6 text-[#64748B]">
                  {lesson.contentType === 'link'
                    ? text('This resource link is unavailable or uses an unsupported protocol.', 'رابط المورد غير متاح أو يستخدم بروتوكولاً غير مدعوم.')
                    : text('No lesson text is available.', 'لا يتوفر نص لهذا الدرس.')}
                </p>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-sm">
            <p className="text-sm text-[#64748B]" role="status" aria-live="polite">
              {lesson.progressPercent === 100
                ? text('This lesson is marked complete.', 'تم تحديد هذا الدرس كمكتمل.')
                : text('Progress is saved to your enrolled course.', 'يُحفظ التقدم ضمن المقرر المسجل به الطالب.')}
            </p>
            <button
              type="button"
              onClick={() => void markComplete()}
              disabled={saving || lesson.progressPercent === 100}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#09294D] px-4 py-2 text-sm font-bold text-white hover:bg-[#061C35] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
            >
              <CheckCircle2 size={17} aria-hidden="true" />
              {saving ? text('Saving…', 'جارٍ الحفظ…') : lesson.progressPercent === 100
                ? text('Completed', 'مكتمل')
                : text('Mark lesson complete', 'تحديد الدرس كمكتمل')}
            </button>
          </div>
          <nav aria-label={text('Lesson navigation', 'التنقل بين الدروس')} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-white p-4">
            {previous ? <Link className="min-h-11 content-center font-bold text-[#0F766E] underline" to={`/${locale}/student/courses/${sectionId}/lessons/${previous.id}`}>{text('Previous lesson', 'الدرس السابق')}</Link> : <span />}
            <span className="text-sm text-slate-600">{position+1} / {curriculum.length}</span>
            {next ? <Link className="min-h-11 content-center font-bold text-[#0F766E] underline" to={`/${locale}/student/courses/${sectionId}/lessons/${next.id}`}>{text('Next lesson', 'الدرس التالي')}</Link> : <Link className="min-h-11 content-center font-bold text-[#0F766E] underline" to={`/${locale}/student/courses/${sectionId}`}>{text('Back to course', 'العودة إلى المقرر')}</Link>}
          </nav>
          </div>
        </div>
      )}
    </PortalPage>
  );
};
