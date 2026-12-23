import React, { useEffect, useState } from 'react';
import { AlertCircle, CalendarDays, CheckCircle2, Clock3, MapPin, PlusCircle, Search, Trash2 } from 'lucide-react';
import { AcademicDataStateMessage, getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';
import { useConfirm } from '../../components/ui/dialog';
import { PortalPage } from '../../components/scaffold/PortalPage';
import type { AcademicEnrollment, AcademicSection, EligibleAcademicSection } from '../../contracts/academicOperations';
import { useTranslation } from '../../i18n/dictionaries';
import type { Locale } from '../../i18n/dictionaries';
import { ApiError } from '../../services/apiClient';
import { academicOperationsClient, listAllMyEnrollments } from '../../services/academicOperationsClient';

interface StudentRegistrationPageProps {
  locale: Locale;
}

export const StudentRegistrationPage: React.FC<StudentRegistrationPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { confirm } = useConfirm();
  const [search, setSearch] = useState('');
  const [sections, setSections] = useState<EligibleAcademicSection[]>([]);
  const [enrollments, setEnrollments] = useState<AcademicEnrollment[]>([]);
  const [state, setState] = useState<AcademicDataState>('loading');
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [pendingId, setPendingId] = useState('');
  const [retry, setRetry] = useState(0);
  const [availablePage, setAvailablePage] = useState(1);
  const [availablePageCount, setAvailablePageCount] = useState(1);
  const text = (en: string, ar: string) => isAr ? ar : en;
  const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daysAr = ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    setActionError('');
    academicOperationsClient
      .listAvailableSections(
        { page: availablePage, pageSize: 100, search: search.trim() || undefined },
        controller.signal,
      )
      .then(async (available) => {
        const current = await listAllMyEnrollments(controller.signal);
        if (controller.signal.aborted) return;
        setSections(available.data);
        setAvailablePageCount(available.meta.totalPages);
        setEnrollments(current);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSections([]);
        setEnrollments([]);
        setState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [availablePage, retry, search]);

  const handleRetry = () => setRetry((value) => value + 1);
  const handleSearch = (value: string) => {
    setSearch(value);
    setAvailablePage(1);
  };

  const handleAction = async (
    section: AcademicSection,
    action: 'enroll' | 'cancel',
    enrollmentId?: string,
  ) => {
    const courseName = isAr ? section.course.nameAr : section.course.nameEn;
    const confirmed = await confirm({
      title: action === 'enroll' ? text('Confirm enrollment', 'تأكيد التسجيل') : text('Cancel enrollment', 'تأكيد إلغاء التسجيل'),
      description: action === 'enroll'
        ? text(`Enroll in ${courseName}, section ${section.code}, for ${isAr ? section.term.nameAr : section.term.nameEn}?`, `هل تريد التسجيل في ${courseName}، الشعبة ${section.code}، ضمن ${section.term.nameAr}؟`)
        : text(`Cancel your enrollment in ${courseName}, section ${section.code}?`, `هل تريد إلغاء تسجيلك في ${courseName}، الشعبة ${section.code}؟`),
      confirmLabel: action === 'enroll' ? text('Enroll', 'تسجيل') : text('Cancel enrollment', 'إلغاء التسجيل'),
      cancelLabel: action === 'cancel' ? text('Keep enrollment', 'إبقاء التسجيل') : text('Not now', 'ليس الآن'),
      variant: action === 'cancel' ? 'danger' : 'primary',
    });
    if (!confirmed) return;

    const actionId = enrollmentId || section.id;
    setPendingId(actionId);
    setActionError('');
    setActionMessage('');
    try {
      if (action === 'enroll') {
        await academicOperationsClient.enrollMyself(section.id);
        setActionMessage(text('Enrollment submitted successfully.', 'تم إرسال طلب التسجيل بنجاح.'));
      } else if (enrollmentId) {
        await academicOperationsClient.cancelMyEnrollment(enrollmentId);
        setActionMessage(text('Enrollment cancellation submitted.', 'تم إرسال طلب إلغاء التسجيل.'));
      }
      handleRetry();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setActionError(error.message);
      } else {
        const errorState = getAcademicDataState(error);
        if (errorState !== 'error') setState(errorState);
        else setActionError(text('The request could not be completed. Review the current eligibility and try again.', 'تعذر إكمال الطلب. تحقق من الأهلية الحالية ثم أعد المحاولة.'));
      }
    } finally {
      setPendingId('');
    }
  };

  const eligibilityText = (section: EligibleAcademicSection) => {
    switch (section.eligibilityMessage) {
      case 'section_full':
        return text('Section is full', 'الشعبة مكتملة');
      case 'already_enrolled_in_offering':
        return text('Already enrolled in this course offering', 'مسجل مسبقاً في هذا الطرح');
      case 'enrollment_window_closed':
        return text('Registration window is closed', 'فترة التسجيل مغلقة');
      default:
        return section.canEnroll
          ? text(
            section.seatsAvailable === undefined ? 'Eligible to enroll' : `${section.seatsAvailable} seats available`,
            section.seatsAvailable === undefined ? 'مؤهل للتسجيل' : `المقاعد المتاحة: ${section.seatsAvailable}`,
          )
          : text('Enrollment is unavailable', 'التسجيل غير متاح');
    }
  };

  const meetingsText = (section: EligibleAcademicSection) => {
    if (!section.schedule?.length) return text('Meeting times not provided', 'مواعيد المحاضرات غير متوفرة');
    return section.schedule.map((meeting) => {
      const day = (isAr ? daysAr : daysEn)[meeting.dayOfWeek] || text('Day not provided', 'اليوم غير محدد');
      const time = meeting.startsAt && meeting.endsAt ? `${meeting.startsAt}–${meeting.endsAt}` : text('Time not provided', 'الوقت غير محدد');
      return `${day} ${time}${meeting.location ? ` · ${meeting.location}` : ''}`;
    }).join(' · ');
  };

  return (
    <PortalPage
      title={text('Semester Registration', 'التسجيل الفصلي للمقررات')}
      subtitle={text('Review available sections and the enrollment records returned for your student account.', 'استعرض الشعب المتاحة وسجلات التسجيل التي أُعيدت لحسابك الطلابي.')}
      breadcrumbs={[
        { label: text('Student Portal', 'بوابة الطالب'), path: `/${locale}/student/dashboard` },
        { label: text('Registration', 'التسجيل') },
      ]}
      locale={locale}
    >
      <div className="space-y-5">
        {actionError && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800">
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            {actionError}
          </p>
        )}
        {actionMessage && (
          <p role="status" className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm leading-6 text-green-800">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            {actionMessage}
          </p>
        )}

        {state !== 'ready' ? (
          <section className="rounded-2xl border border-[#CBD5E1] bg-white px-5 shadow-sm" aria-live="polite" aria-busy={state === 'loading'}>
            <AcademicDataStateMessage
              state={state}
              locale={locale}
              resource={text('registration information', 'بيانات التسجيل')}
              onRetry={state === 'error' ? handleRetry : undefined}
            />
          </section>
        ) : (
          <>
            <section className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-[#09294D]">{text('Available sections', 'الشعب المتاحة')}</h2>
                  <p className="mt-1 text-sm text-[#64748B]">{text('Term names and registration eligibility come from the academic service.', 'تُعرض الفصول الدراسية وشروط التسجيل وفق خدمة البيانات الأكاديمية.')}</p>
                </div>
                <button type="button" onClick={handleRetry} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#CBD5E1] px-3 text-sm font-bold text-[#09294D] hover:bg-[#F1F5F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]">
                  {text('Refresh', 'تحديث')}
                </button>
              </div>
              <label htmlFor="registration-search" className="mb-2 block text-sm font-semibold text-[#1E293B]">
                {text('Search available sections', 'البحث في الشعب المتاحة')}
              </label>
              <div className="relative mb-4 max-w-xl">
                <Search size={17} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
                <input
                  id="registration-search"
                  type="search"
                  value={search}
                  onChange={(event) => handleSearch(event.target.value)}
                  placeholder={text('Course name, code, section, or term', 'اسم المقرر أو رمزه أو الشعبة أو الفصل')}
                  className="min-h-11 w-full rounded-xl border border-[#CBD5E1] py-2 ps-10 pe-3 text-sm text-[#1E293B] placeholder:text-[#64748B] focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
                />
              </div>

              {sections.length === 0 ? (
                <p role="status" className="rounded-xl bg-[#F1F5F9] p-5 text-sm leading-6 text-[#64748B]">
                  {text('No available sections were returned for this search and academic placement.', 'لا توجد مقررات متاحة للتسجيل الذاتي حاليًا. يمكن للإدارة تسجيلك مباشرة في المقررات.')}
                </p>
              ) : (
                <div className="grid gap-3 xl:grid-cols-2">
                  {sections.map((section) => (
                    <article key={section.id} className="min-w-0 rounded-xl border border-[#CBD5E1] p-4">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0284C7]">{section.course.code} · {text('Section', 'الشعبة')} {section.code}</p>
                          <h3 className="mt-1 break-words font-bold text-[#09294D]">{isAr ? section.course.nameAr : section.course.nameEn}</h3>
                          <p className="mt-2 flex items-center gap-2 text-sm text-[#64748B]">
                            <CalendarDays size={15} aria-hidden="true" />
                            <span>{isAr ? section.term.nameAr : section.term.nameEn} · {section.term.code}</span>
                          </p>
                          <p className="mt-2 flex items-start gap-2 text-sm text-[#64748B]">
                            {section.schedule?.some((meeting) => meeting.location) ? <MapPin size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> : <Clock3 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />}
                            <span className="break-words">{meetingsText(section)}</span>
                          </p>
                          <p className="mt-2 text-sm text-[#64748B]">
                            {text('Status', 'الحالة')}: {section.status === 'open' ? text('Open', 'مفتوحة') : section.status === 'planned' ? text('Planned', 'مخططة') : text('Closed', 'مغلقة')}
                            {section.activeEnrollmentCount !== undefined && ` · ${section.activeEnrollmentCount}/${section.capacity}`}
                          </p>
                          <p className={`mt-2 text-sm font-semibold ${section.canEnroll ? 'text-green-700' : 'text-amber-700'}`}>
                            {eligibilityText(section)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!section.canEnroll || Boolean(pendingId)}
                          onClick={() => void handleAction(section, 'enroll')}
                          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#09294D] px-4 py-2 text-sm font-bold text-white hover:bg-[#061C35] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
                        >
                          <PlusCircle size={16} aria-hidden="true" />
                          {pendingId === section.id ? text('Submitting…', 'جارٍ الإرسال…') : text('Enroll', 'تسجيل')}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {availablePageCount > 1 && (
                <nav aria-label={text('Available sections pages', 'صفحات الشعب المتاحة')} className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#CBD5E1] pt-4">
                  <button
                    type="button"
                    disabled={availablePage <= 1}
                    onClick={() => setAvailablePage((page) => page - 1)}
                    className="min-h-11 rounded-lg border border-[#CBD5E1] px-4 text-sm font-bold text-[#09294D] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {text('Previous', 'السابق')}
                  </button>
                  <span className="text-sm text-[#64748B]" aria-live="polite">
                    {text(`Page ${availablePage} of ${availablePageCount}`, `الصفحة ${availablePage} من ${availablePageCount}`)}
                  </span>
                  <button
                    type="button"
                    disabled={availablePage >= availablePageCount}
                    onClick={() => setAvailablePage((page) => page + 1)}
                    className="min-h-11 rounded-lg border border-[#CBD5E1] px-4 text-sm font-bold text-[#09294D] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {text('Next', 'التالي')}
                  </button>
                </nav>
              )}
            </section>

            <section className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#CBD5E1] pb-4">
                <div>
                  <h2 className="font-bold text-[#09294D]">{text('My enrollment records', 'سجلات تسجيلاتي')}</h2>
                  <p className="mt-1 text-sm text-[#64748B]">{text('Active and cancelled records returned by the academic service.', 'السجلات النشطة والملغاة الواردة من خدمة البيانات الأكاديمية.')}</p>
                </div>
                <button type="button" onClick={handleRetry} className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm font-bold text-[#09294D] hover:bg-[#F1F5F9]">
                  {text('Refresh', 'تحديث')}
                </button>
              </div>
              {enrollments.length === 0 ? (
                <p role="status" className="rounded-xl bg-[#F1F5F9] p-5 text-sm leading-6 text-[#64748B]">
                  {text('No enrollment records were returned for your account.', 'لم تُرجع الخدمة سجلات تسجيل لهذا الحساب.')}
                </p>
              ) : (
                <div className="grid gap-3 xl:grid-cols-2">
                  {enrollments.map((enrollment) => {
                    const section = enrollment.section;
                    return (
                      <article key={enrollment.enrollmentId} className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-[#CBD5E1] p-4 sm:flex-row sm:items-center">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0284C7]">{section.course.code} · {text('Section', 'الشعبة')} {section.code}</p>
                          <h3 className="mt-1 break-words font-bold text-[#09294D]">{isAr ? section.course.nameAr : section.course.nameEn}</h3>
                          <p className="mt-1 break-words text-sm text-[#64748B]">{isAr ? section.term.nameAr : section.term.nameEn} · {enrollment.status === 'active' ? text('Active', 'نشط') : text('Cancelled', 'ملغي')}</p>
                          <p className="mt-1 text-xs text-[#64748B]">
                            {text('Registered', 'تاريخ التسجيل')}: {new Intl.DateTimeFormat(locale === 'ar' ? 'ar' : 'en', { dateStyle: 'medium' }).format(new Date(enrollment.enrolledAt))}
                          </p>
                        </div>
                        {enrollment.status === 'active' && (
                          <button
                            type="button"
                            disabled={Boolean(pendingId)}
                            onClick={() => void handleAction(section, 'cancel', enrollment.enrollmentId)}
                            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                          >
                            <Trash2 size={16} aria-hidden="true" />
                            {pendingId === enrollment.enrollmentId ? text('Submitting…', 'جارٍ الإرسال…') : text('Cancel enrollment', 'إلغاء التسجيل')}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </PortalPage>
  );
};
