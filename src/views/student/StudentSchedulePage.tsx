import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarDays, Clock3, MapPin, RotateCw } from 'lucide-react';
import { AcademicDataStateMessage, getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';
import { PortalPage } from '../../components/scaffold/PortalPage';
import type { AcademicEnrollment } from '../../contracts/academicOperations';
import { useTranslation } from '../../i18n/dictionaries';
import type { Locale } from '../../i18n/dictionaries';
import { ApiError } from '../../services/apiClient';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';

interface StudentSchedulePageProps {
  locale: Locale;
}

interface ScheduleMeeting {
  id: string;
  enrollment: AcademicEnrollment;
  dayOfWeek: number;
  startsAt: string;
  endsAt: string;
  location?: string;
  overlaps: boolean;
}

const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function toMinutes(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export const StudentSchedulePage: React.FC<StudentSchedulePageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const [enrollments, setEnrollments] = useState<AcademicEnrollment[]>([]);
  const [state, setState] = useState<AcademicDataState>('loading');
  const [retry, setRetry] = useState(0);
  const [activeDay, setActiveDay] = useState(1);
  const text = (en: string, ar: string) => isAr ? ar : en;
  const days = isAr ? DAYS_AR : DAYS_EN;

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

  const activeEnrollments = useMemo(
    () => enrollments.filter((enrollment) => enrollment.status === 'active'),
    [enrollments],
  );
  const schedule = useMemo(() => {
    const meetings: Omit<ScheduleMeeting, 'overlaps'>[] = activeEnrollments.flatMap((enrollment) =>
      (enrollment.section.schedule ?? [])
        .map((meeting, index) => ({
          id: `${enrollment.enrollmentId}-${index}`,
          enrollment,
          ...meeting,
        }))
        .filter((meeting) => meeting.dayOfWeek >= 0 && meeting.dayOfWeek < 7),
    );
    const conflictingIds = new Set<string>();
    for (let first = 0; first < meetings.length; first += 1) {
      for (let second = first + 1; second < meetings.length; second += 1) {
        const a = meetings[first];
        const b = meetings[second];
        const aStart = toMinutes(a.startsAt);
        const aEnd = toMinutes(a.endsAt);
        const bStart = toMinutes(b.startsAt);
        const bEnd = toMinutes(b.endsAt);
        if (
          a.dayOfWeek === b.dayOfWeek
          && aStart !== null && aEnd !== null && bStart !== null && bEnd !== null
          && aStart < bEnd && bStart < aEnd
        ) {
          conflictingIds.add(a.id);
          conflictingIds.add(b.id);
        }
      }
    }
    return meetings
      .map((meeting) => ({ ...meeting, overlaps: conflictingIds.has(meeting.id) }))
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startsAt.localeCompare(b.startsAt));
  }, [activeEnrollments]);
  const handleRetry = () => setRetry((value) => value + 1);

  const renderMeeting = (meeting: ScheduleMeeting) => (
    <article key={meeting.id} className="min-w-0 rounded-xl border border-[#CBD5E1] bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words font-bold text-[#09294D]">
          {isAr ? meeting.enrollment.section.course.nameAr : meeting.enrollment.section.course.nameEn}
        </p>
        {meeting.overlaps && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800" role="status">
            <AlertTriangle size={13} aria-hidden="true" />
            {text('Overlap', 'تعارض')}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs font-semibold text-[#64748B]">
        {meeting.enrollment.section.course.code} · {text('Section', 'الشعبة')} {meeting.enrollment.section.code}
        {' · '}
        {isAr ? meeting.enrollment.section.term.nameAr : meeting.enrollment.section.term.nameEn}
      </p>
      <p className="mt-3 flex items-center gap-2 text-sm text-[#334155]">
        <Clock3 size={15} className="shrink-0 text-[#0284C7]" aria-hidden="true" />
        <span>
          {meeting.startsAt || text('Start time not provided', 'وقت البدء غير محدد')}
          {meeting.endsAt ? `–${meeting.endsAt}` : ` · ${text('End time not provided', 'وقت الانتهاء غير محدد')}`}
        </span>
      </p>
      {meeting.location && (
        <p className="mt-2 flex items-center gap-2 text-sm text-[#64748B]">
          <MapPin size={15} className="shrink-0" aria-hidden="true" /> {meeting.location}
        </p>
      )}
      <Link
        to={`/${locale}/student/courses/${meeting.enrollment.section.id}`}
        className="mt-3 inline-flex min-h-10 items-center text-sm font-bold text-[#0284C7] underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
      >
        {text('Course details', 'تفاصيل المقرر')}
      </Link>
    </article>
  );

  return (
    <PortalPage
      title={text('Academic Timetable', 'الجدول الدراسي')}
      subtitle={text('Weekly class meetings returned for your active enrolled sections.', 'مواعيد المحاضرات الأسبوعية الواردة لشعبك المسجلة النشطة.')}
      breadcrumbs={[
        { label: text('Student Portal', 'بوابة الطالب'), path: `/${locale}/student/dashboard` },
        { label: text('Timetable', 'الجدول الدراسي') },
      ]}
      locale={locale}
      actions={
        <button
          type="button"
          onClick={handleRetry}
          disabled={state === 'loading'}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-bold text-[#09294D] hover:bg-[#F1F5F9] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
        >
          <RotateCw size={16} aria-hidden="true" />
          {text('Refresh', 'تحديث')}
        </button>
      }
    >
      <div className="space-y-5">
        {state !== 'ready' ? (
          <section className="rounded-2xl border border-[#CBD5E1] bg-white px-5 shadow-sm" aria-live="polite" aria-busy={state === 'loading'}>
            <AcademicDataStateMessage
              state={state}
              locale={locale}
              resource={text('your timetable', 'الجدول الدراسي')}
              onRetry={state === 'error' ? handleRetry : undefined}
            />
          </section>
        ) : activeEnrollments.length === 0 ? (
          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center shadow-sm sm:p-12" role="status">
            <CalendarDays size={30} className="mx-auto text-[#0284C7]" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-[#09294D]">{text('No active enrollments were returned.', 'لم تُرجع الخدمة تسجيلات نشطة.')}</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#64748B]">
              {text('A timetable can be shown when active course enrollments include schedule information.', 'يمكن عرض الجدول عند توفر تسجيلات نشطة تتضمن مواعيد الشعب.')}
            </p>
          </section>
        ) : schedule.length === 0 ? (
          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center shadow-sm sm:p-12" role="status">
            <CalendarDays size={30} className="mx-auto text-[#0284C7]" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-[#09294D]">{text('No meeting times are available for your active sections.', 'لا تتوفر مواعيد محاضرات للشعب النشطة.')}</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#64748B]">
              {text('This means no schedule entries were returned; it does not assert that no lectures exist.', 'تعني هذه الحالة عدم ورود بيانات جدول، ولا تؤكد عدم وجود محاضرات.')}
            </p>
          </section>
        ) : (
          <>
            <section className="hidden overflow-x-auto lg:block" aria-label={text('Weekly schedule', 'الجدول الأسبوعي')}>
              <div className="grid min-w-[72rem] grid-cols-7 gap-3">
                {days.map((day, index) => {
                  const dayMeetings = schedule.filter((meeting) => meeting.dayOfWeek === index);
                  return (
                    <div key={day} className="min-w-0 rounded-2xl border border-[#CBD5E1] bg-[#F1F5F9] p-3">
                      <h2 className="mb-3 break-words border-b border-[#CBD5E1] pb-3 font-bold text-[#09294D]">{day}</h2>
                      {dayMeetings.length === 0 ? (
                        <p className="py-3 text-center text-xs text-[#64748B]">{text('No entries', 'لا توجد مواعيد')}</p>
                      ) : (
                        <div className="space-y-3">{dayMeetings.map(renderMeeting)}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="lg:hidden" aria-label={text('Day-by-day agenda', 'الجدول اليومي')}>
              <div role="group" aria-label={text('Choose a day', 'اختر اليوم')} className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {days.map((day, index) => (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={activeDay === index}
                    onClick={() => setActiveDay(index)}
                    className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] ${
                      activeDay === index
                        ? 'border-[#09294D] bg-[#09294D] text-white'
                        : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#E0F2FE]'
                    }`}
                  >
                    {day}
                  </button>
                ))}
              </div>
              <div className="space-y-3">
                {schedule.filter((meeting) => meeting.dayOfWeek === activeDay).length === 0 ? (
                  <p role="status" className="rounded-xl border border-[#CBD5E1] bg-white p-5 text-center text-sm text-[#64748B]">
                    {text(`No meetings are listed for ${days[activeDay]}.`, `لا توجد مواعيد مدرجة ليوم ${days[activeDay]}.`)}
                  </p>
                ) : (
                  schedule.filter((meeting) => meeting.dayOfWeek === activeDay).map(renderMeeting)
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </PortalPage>
  );
};
