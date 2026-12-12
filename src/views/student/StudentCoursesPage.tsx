import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, CalendarDays, Clock3, PlusCircle, Search } from 'lucide-react';
import { AcademicDataStateMessage, getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';
import { PortalPage } from '../../components/scaffold/PortalPage';
import type { AcademicEnrollment } from '../../contracts/academicOperations';
import { useTranslation } from '../../i18n/dictionaries';
import type { Locale } from '../../i18n/dictionaries';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';

interface StudentCoursesPageProps {
  locale: Locale;
}

export const StudentCoursesPage: React.FC<StudentCoursesPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const [enrollments, setEnrollments] = useState<AcademicEnrollment[]>([]);
  const [state, setState] = useState<AcademicDataState>('loading');
  const [search, setSearch] = useState('');
  const [retry, setRetry] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    listAllMyEnrollments(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setEnrollments(data);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setEnrollments([]);
        setState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [retry]);

  const activeEnrollments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase(locale);
    return enrollments.filter((enrollment) => {
      if (enrollment.status !== 'active') return false;
      if (!query) return true;
      const section = enrollment.section;
      const searchable = [
        section.course.code,
        section.course.nameAr,
        section.course.nameEn,
        section.code,
        section.term.code,
        section.term.nameAr,
        section.term.nameEn,
      ].join(' ').toLocaleLowerCase(locale);
      return searchable.includes(query);
    });
  }, [enrollments, locale, search]);

  const handleRetry = () => setRetry((value) => value + 1);
  const formatMeeting = (enrollment: AcademicEnrollment) => {
    const meetings = enrollment.section.schedule;
    if (!meetings?.length) return text('Meeting times not provided', 'مواعيد المحاضرات غير متوفرة');
    const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const daysAr = ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];
    return meetings.map((meeting) => {
      const day = (isAr ? daysAr : daysEn)[meeting.dayOfWeek] || text('Day not provided', 'اليوم غير محدد');
      const time = meeting.startsAt && meeting.endsAt ? `${meeting.startsAt}–${meeting.endsAt}` : text('Time not provided', 'الوقت غير محدد');
      return `${day} ${time}`;
    }).join(' · ');
  };

  return (
    <PortalPage
      title={text('My Courses', 'مقرراتي الدراسية')}
      subtitle={text('Courses and terms attached to your active academic enrollments.', 'المقررات والفصول المرتبطة بتسجيلاتك الأكاديمية النشطة.')}
      breadcrumbs={[
        { label: text('Student Portal', 'بوابة الطالب'), path: `/${locale}/student/dashboard` },
        { label: text('My Courses', 'مقرراتي الدراسية') },
      ]}
      locale={locale}
      actions={
        <Link
          to={`/${locale}/student/registration`}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#09294D] px-4 py-2 text-sm font-bold text-white hover:bg-[#061C35] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
        >
          <PlusCircle size={16} aria-hidden="true" />
          {text('Course registration', 'التسجيل الفصلي')}
        </Link>
      }
    >
      <div className="space-y-5">
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-sm">
          <label htmlFor="student-course-search" className="mb-2 block text-sm font-semibold text-[#1E293B]">
            {text('Search your courses', 'البحث في مقرراتك')}
          </label>
          <div className="relative max-w-xl">
            <Search size={17} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
            <input
              id="student-course-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={text('Course name, code, section, or term', 'اسم المقرر أو رمزه أو الشعبة أو الفصل')}
              className="min-h-11 w-full rounded-xl border border-[#CBD5E1] bg-white py-2 ps-10 pe-3 text-sm text-[#1E293B] placeholder:text-[#64748B] focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
            />
          </div>
        </div>

        {state !== 'ready' ? (
          <section className="rounded-2xl border border-[#CBD5E1] bg-white px-5 shadow-sm" aria-live="polite" aria-busy={state === 'loading'}>
            <AcademicDataStateMessage
              state={state}
              locale={locale}
              resource={text('enrolled courses', 'المقررات المسجلة')}
              onRetry={state === 'error' ? handleRetry : undefined}
            />
          </section>
        ) : activeEnrollments.length === 0 ? (
          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center shadow-sm sm:p-12" role="status">
            <BookOpen size={30} className="mx-auto text-[#0284C7]" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-[#09294D]">
              {search.trim()
                ? text('No active courses match this search.', 'لا توجد مقررات نشطة تطابق البحث.')
                : text('No active course enrollments were returned.', 'لم تُرجع الخدمة تسجيلات مقررات نشطة.')}
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#64748B]">
              {text('Course records are shown only when returned by the academic service.', 'تُعرض المقررات عند إرجاعها من خدمة البيانات الأكاديمية فقط.')}
            </p>
            {!search.trim() && (
              <Link to={`/${locale}/student/registration`} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#09294D] px-4 py-2 text-sm font-bold text-white">
                <PlusCircle size={16} aria-hidden="true" /> {text('Review registration', 'مراجعة التسجيل')}
              </Link>
            )}
          </section>
        ) : (
          <section aria-label={text('Enrolled courses', 'المقررات المسجلة')} className="grid min-w-0 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {activeEnrollments.map((enrollment) => {
              const { section } = enrollment;
              return (
                <article key={enrollment.enrollmentId} className="flex min-w-0 flex-col rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E0F2FE] px-2.5 py-1 text-xs font-bold text-[#09294D]">
                      <BookOpen size={14} aria-hidden="true" /> {section.course.code}
                    </span>
                    <span className="max-w-[45%] truncate rounded-lg bg-[#F1F5F9] px-2.5 py-1 text-xs font-semibold text-[#334155]">
                      {text('Section', 'الشعبة')} {section.code}
                    </span>
                  </div>
                  <h2 className="mt-4 break-words text-lg font-bold leading-7 text-[#09294D]">
                    {isAr ? section.course.nameAr : section.course.nameEn}
                  </h2>
                  <p className="mt-2 flex items-start gap-2 text-sm text-[#64748B]">
                    <CalendarDays size={16} className="mt-0.5 shrink-0 text-[#0284C7]" aria-hidden="true" />
                    <span className="break-words">{isAr ? section.term.nameAr : section.term.nameEn} · {section.term.code}</span>
                  </p>
                  <p className="mt-2 flex items-start gap-2 text-sm text-[#64748B]">
                    <Clock3 size={16} className="mt-0.5 shrink-0 text-[#0284C7]" aria-hidden="true" />
                    <span className="break-words">{formatMeeting(enrollment)}</span>
                  </p>
                  <p className="mt-2 text-xs leading-5 text-[#64748B]">
                    {text('Instructor details are not included in the student enrollment response.', 'بيانات المحاضر غير متضمنة في استجابة تسجيل الطالب.')}
                  </p>
                  <Link
                    to={`/${locale}/student/courses/${section.id}`}
                    className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl border border-[#0284C7] px-4 py-2 text-sm font-bold text-[#09294D] hover:bg-[#E0F2FE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
                  >
                    {text('Course details', 'تفاصيل المقرر')}
                  </Link>
                </article>
              );
            })}
          </section>
        )}

        {state === 'ready' && enrollments.some((enrollment) => enrollment.status === 'cancelled') && (
          <p className="text-sm text-[#64748B]">
            {text('Cancelled enrollment records remain available in registration history.', 'تظل التسجيلات الملغاة متاحة في سجل التسجيل.')}
          </p>
        )}
      </div>
    </PortalPage>
  );
};
