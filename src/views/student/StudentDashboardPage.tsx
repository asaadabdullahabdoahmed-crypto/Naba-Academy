import { getDemoDisplayName } from '../../services/demoDisplayName';
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Bell,
  GraduationCap,
  MapPin,
  PlusCircle,
  UserRound,
} from 'lucide-react';
import { AcademicDataStateMessage, getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';
import { PortalPage } from '../../components/scaffold/PortalPage';
import type { StudentAcademicPlacement } from '../../contracts/academicCatalog';
import type { AcademicEnrollment } from '../../contracts/academicOperations';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/dictionaries';
import type { Locale } from '../../i18n/dictionaries';
import { ApiError, apiClient } from '../../services/apiClient';
import { academicCatalogClient } from '../../services/academicCatalogClient';
import { listAllMyEnrollments } from '../../services/academicOperationsClient';
import { getNotifications, markNotificationRead } from '../../services/remainingAcademicClient';
import { useToast } from '../../components/ui/toast';

interface StudentDashboardPageProps {
  locale: Locale;
}

interface StudentAcademicProfile {
  departmentId: string | null;
  departmentAr: string | null;
  departmentEn: string | null;
  collegeAr: string | null;
  collegeEn: string | null;
}

const catalogReadsEnabled = import.meta.env.VITE_ACADEMIC_CATALOG_READS_ENABLED === 'true';

interface WeeklyMeeting {
  enrollment: AcademicEnrollment;
  dayOfWeek: number;
  startsAt: string;
  endsAt: string;
  location?: string;
}

const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export const StudentDashboardPage: React.FC<StudentDashboardPageProps> = ({ locale }) => {
  const { isAr, formatDate } = useTranslation();
  const { toast } = useToast();
  const { user, isLoading: isAuthLoading, refreshUser } = useAuth();
  const [profile, setProfile] = useState<StudentAcademicProfile | null>(null);
  const [profileState, setProfileState] = useState<AcademicDataState>('loading');
  const [placement, setPlacement] = useState<StudentAcademicPlacement | null>(null);
  const [placementState, setPlacementState] = useState<AcademicDataState>(
    catalogReadsEnabled ? 'loading' : 'disabled',
  );
  const [enrollments, setEnrollments] = useState<AcademicEnrollment[]>([]);
  const [enrollmentsState, setEnrollmentsState] = useState<AcademicDataState>('loading');
  const [notifications, setNotifications] = useState<Array<{ id: string; type: string; title: string; body: string; status: string; readAt: string | null }>>([]);
  const [notificationsState, setNotificationsState] = useState<AcademicDataState>('loading');
  const [retry, setRetry] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      setProfileState('unauthenticated');
      setEnrollmentsState('unauthenticated');
      return;
    }

    const profileController = new AbortController();
    const enrollmentsController = new AbortController();
    setProfileState('loading');
    setEnrollmentsState('loading');

    apiClient
      .get<StudentAcademicProfile>('/students/me/academic-profile', { signal: profileController.signal })
      .then((result) => {
        if (profileController.signal.aborted) return;
        setProfile(result);
        setProfileState('ready');
      })
      .catch((error: unknown) => {
        if (profileController.signal.aborted) return;
        setProfileState(getAcademicDataState(error));
        if (error instanceof ApiError && (error.status === 401 || error.code === 'SESSION_REVOKED')) {
          void refreshUser();
        }
      });

    listAllMyEnrollments(enrollmentsController.signal)
      .then((data) => {
        if (enrollmentsController.signal.aborted) return;
        setEnrollments(data);
        setEnrollmentsState('ready');
      })
      .catch((error: unknown) => {
        if (enrollmentsController.signal.aborted) return;
        setEnrollmentsState(getAcademicDataState(error));
        if (error instanceof ApiError && (error.status === 401 || error.code === 'SESSION_REVOKED')) {
          void refreshUser();
        }
      });

    return () => {
      profileController.abort();
      enrollmentsController.abort();
    };
  }, [isAuthLoading, refreshUser, retry, user]);

  useEffect(() => {
    if (!catalogReadsEnabled) {
      setPlacement(null);
      setPlacementState('disabled');
      return;
    }
    if (isAuthLoading) return;
    if (!user) {
      setPlacementState('unauthenticated');
      return;
    }

    const controller = new AbortController();
    setPlacementState('loading');
    academicCatalogClient
      .getMyPlacement(controller.signal)
      .then(({ current }) => {
        if (controller.signal.aborted) return;
        setPlacement(current);
        setPlacementState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setPlacementState(getAcademicDataState(error));
        if (error instanceof ApiError && (error.status === 401 || error.code === 'SESSION_REVOKED')) {
          void refreshUser();
        }
      });

    return () => controller.abort();
  }, [isAuthLoading, refreshUser, retry, user]);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      setNotificationsState('unauthenticated');
      return;
    }

    let active = true;
    setNotificationsState('loading');
    getNotifications()
      .then((result) => {
        if (!active) return;
        setNotifications(result);
        setNotificationsState('ready');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setNotificationsState(getAcademicDataState(error));
        if (error instanceof ApiError && (error.status === 401 || error.code === 'SESSION_REVOKED')) {
          void refreshUser();
        }
      });

    return () => {
      active = false;
    };
  }, [isAuthLoading, refreshUser, retry, user]);

  const markRead = async (notificationId: string) => {
    try {
      const updated = await markNotificationRead(notificationId);
      setNotifications((current) => current.map((notification) => notification.id === notificationId
        ? { ...notification, readAt: updated.readAt || new Date().toISOString() }
        : notification));
    } catch (error) {
      toast.error(text('Unable to mark the notification as read.', 'تعذر تحديد الإشعار كمقروء.'), {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const activeEnrollments = useMemo(
    () => enrollments.filter((enrollment) => enrollment.status === 'active'),
    [enrollments],
  );
  const meetings = useMemo<WeeklyMeeting[]>(() => activeEnrollments.flatMap((enrollment) => (
    enrollment.section.schedule?.map((meeting) => ({ enrollment, ...meeting })) ?? []
  )).filter((meeting) => meeting.dayOfWeek >= 0 && meeting.dayOfWeek < 7)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startsAt.localeCompare(b.startsAt)), [activeEnrollments]);
  const displayName = getDemoDisplayName(user, locale === 'ar', 'student');
  const department = (isAr ? profile?.departmentAr : profile?.departmentEn)
    || (isAr ? profile?.departmentEn : profile?.departmentAr);
  const college = (isAr ? profile?.collegeAr : profile?.collegeEn)
    || (isAr ? profile?.collegeEn : profile?.collegeAr);
  const days = isAr ? DAYS_AR : DAYS_EN;

  return (
    <PortalPage
      title={text('Student Dashboard', 'لوحة تحكم الطالب')}
      subtitle={text('Your academic activity and verified student information.', 'ملخص نشاطك الأكاديمي وبياناتك الطلابية المعتمدة.')}
      breadcrumbs={[
        { label: text('Student Portal', 'بوابة الطالب'), path: `/${locale}/student/dashboard` },
        { label: text('Dashboard', 'لوحة التحكم') },
      ]}
      locale={locale}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            to={`/${locale}/student/registration`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#09294D] px-4 py-2 text-sm font-bold text-white hover:bg-[#061C35] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
          >
            <PlusCircle size={16} aria-hidden="true" />
            {text('Registration', 'التسجيل')}
          </Link>
          <Link
            to={`/${locale}/student/schedule`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-bold text-[#09294D] hover:bg-[#F1F5F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
          >
            <CalendarDays size={16} aria-hidden="true" />
            {text('Timetable', 'الجدول الدراسي')}
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        <section className="rounded-2xl bg-[#09294D] p-5 text-white shadow-sm sm:p-7">
          <p className="text-sm text-sky-100">{text('Welcome back', 'مرحباً بعودتك')}</p>
          <h2 className="mt-1 break-words text-2xl font-bold">{displayName || text('Student', 'الطالب')}</h2>
          <p className="mt-2 text-sm text-sky-100">
            {text('Use this dashboard to review information provided by your academic records.', 'استخدم لوحة التحكم لمراجعة البيانات الواردة من سجلك الأكاديمي.')}
          </p>
        </section>

        <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#CBD5E1] pb-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                <UserRound size={20} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#09294D]">{text('Academic profile', 'الملف الأكاديمي')}</h2>
                <p className="mt-1 text-sm text-[#64748B]">{text('College and department linked to your account.', 'الكلية والقسم المرتبطان بحسابك.')}</p>
              </div>
            </div>
            <Link to={`/${locale}/student/profile`} className="text-sm font-bold text-[#0284C7] underline underline-offset-4">
              {text('View profile', 'عرض الملف')}
            </Link>
          </div>
          {profileState === 'ready' ? (
            <dl className="grid gap-4 pt-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-[#64748B]">{text('College', 'الكلية')}</dt>
                <dd className="mt-1 break-words font-semibold text-[#1E293B]">{college || text('Not available', 'غير متوفر')}</dd>
              </div>
              <div>
                <dt className="text-sm text-[#64748B]">{text('Department', 'القسم')}</dt>
                <dd className="mt-1 break-words font-semibold text-[#1E293B]">{department || text('Not available', 'غير متوفر')}</dd>
              </div>
            </dl>
          ) : (
            <AcademicDataStateMessage
              state={profileState}
              locale={locale}
              resource={text('academic profile', 'الملف الأكاديمي')}
              onRetry={profileState === 'error' ? () => setRetry((value) => value + 1) : undefined}
            />
          )}
        </section>

        <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-3 flex items-center gap-3">
            <GraduationCap size={20} className="text-[#0284C7]" aria-hidden="true" />
            <div>
              <h2 className="font-bold text-[#09294D]">{text('Current program placement', 'التسكين الأكاديمي الحالي')}</h2>
              <p className="mt-1 text-sm text-[#64748B]">{text('Program placement returned by the academic catalog service.', 'بيانات البرنامج الواردة من خدمة الهيكل الأكاديمي.')}</p>
            </div>
          </div>
          {placementState === 'ready' ? (
            placement ? (
              <dl className="grid gap-3 rounded-xl bg-[#F1F5F9] p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-[#64748B]">{text('Program', 'البرنامج')}</dt>
                  <dd className="mt-1 break-words font-semibold text-[#1E293B]">
                    {isAr ? placement.program.nameAr : placement.program.nameEn} · {placement.program.code}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-[#64748B]">{text('Credential level', 'المستوى العلمي')}</dt>
                  <dd className="mt-1 break-words font-semibold text-[#1E293B]">
                    {isAr ? placement.program.credentialLevel.nameAr : placement.program.credentialLevel.nameEn}
                  </dd>
                </div>
              </dl>
            ) : (
              <p role="status" className="rounded-xl bg-[#F1F5F9] p-4 text-sm leading-6 text-[#64748B]">
                {text('No current program placement was returned.', 'لم تُرجع الخدمة تسكيناً أكاديمياً حالياً.')}
              </p>
            )
          ) : !catalogReadsEnabled ? (
            <p role="status" className="rounded-xl bg-[#F1F5F9] p-4 text-sm leading-6 text-[#64748B]">
              {text('Academic catalog reads are disabled in this environment.', 'قراءة بيانات الهيكل الأكاديمي غير مفعّلة في هذه البيئة.')}
            </p>
          ) : (
            <AcademicDataStateMessage
              state={placementState}
              locale={locale}
              resource={text('program placement', 'التسكين الأكاديمي')}
              onRetry={placementState === 'error' ? () => setRetry((value) => value + 1) : undefined}
            />
          )}
        </section>

        <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#CBD5E1] pb-4">
            <div className="flex items-center gap-3">
              <BookOpen size={20} className="text-[#0284C7]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-[#09294D]">{text('My courses', 'مقرراتي الدراسية')}</h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  {text('Enrolled courses returned by the academic service.', 'المقررات المسجلة حسب خدمة البيانات الأكاديمية.')}
                </p>
              </div>
            </div>
            <Link to={`/${locale}/student/courses`} className="inline-flex items-center gap-1 text-sm font-bold text-[#0284C7]">
              {text('All courses', 'كل المقررات')} <ArrowIcon size={16} aria-hidden="true" />
            </Link>
          </div>
          {enrollmentsState !== 'ready' ? (
            <AcademicDataStateMessage
              state={enrollmentsState}
              locale={locale}
              resource={text('enrolled courses', 'المقررات المسجلة')}
              onRetry={enrollmentsState === 'error' ? () => setRetry((value) => value + 1) : undefined}
            />
          ) : activeEnrollments.length === 0 ? (
            <p className="rounded-xl bg-[#F1F5F9] p-5 text-sm leading-6 text-[#64748B]" role="status">
              {text('No active enrollments were returned for your account.', 'لم تُرجع الخدمة تسجيلات نشطة لهذا الحساب.')}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {activeEnrollments.slice(0, 6).map((enrollment) => (
                <Link
                  key={enrollment.enrollmentId}
                  to={`/${locale}/student/courses/${enrollment.section.id}`}
                  className="min-w-0 rounded-xl border border-[#CBD5E1] p-4 transition hover:border-[#0284C7] hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
                >
                  <p className="text-xs font-bold text-[#0284C7]">{enrollment.section.course.code} · {enrollment.section.code}</p>
                  <h3 className="mt-2 break-words font-bold text-[#09294D]">
                    {isAr ? enrollment.section.course.nameAr : enrollment.section.course.nameEn}
                  </h3>
                  <p className="mt-2 break-words text-sm text-[#64748B]">
                    {isAr ? enrollment.section.term.nameAr : enrollment.section.term.nameEn}
                  </p>
                </Link>
              ))}
            </div>
          )}
          {enrollmentsState === 'ready' && activeEnrollments.length > 6 && (
            <p className="mt-3 text-sm text-[#64748B]">{text('Showing the first 6 enrollments.', 'عرض أول 6 تسجيلات.')}</p>
          )}
        </section>

        <div className="grid gap-6 xl:grid-cols-2">
          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center gap-3 border-b border-[#CBD5E1] pb-4">
              <CalendarDays size={20} className="text-[#0284C7]" aria-hidden="true" />
              <div>
                <h2 className="font-bold text-[#09294D]">{text('Weekly meetings', 'المحاضرات الأسبوعية')}</h2>
                <p className="mt-1 text-sm text-[#64748B]">{text('Times attached to your active enrolled sections.', 'المواعيد المرتبطة بشعبك المسجلة النشطة.')}</p>
              </div>
            </div>
            {enrollmentsState !== 'ready' ? (
              <p role={enrollmentsState === 'error' ? 'alert' : 'status'} className="rounded-xl bg-[#F1F5F9] p-4 text-sm leading-6 text-[#64748B]">
                {enrollmentsState === 'loading'
                  ? text('Loading meeting times from your enrollment records…', 'جارٍ تحميل مواعيد المحاضرات من سجلات تسجيلك…')
                  : text('Meeting times cannot be shown until your enrollment data is available above.', 'لا يمكن عرض المواعيد حتى تتوفر بيانات التسجيل أعلاه.')}
              </p>
            ) : meetings.length === 0 ? (
              <p className="rounded-xl bg-[#F1F5F9] p-4 text-sm leading-6 text-[#64748B]" role="status">
                {text('No meeting times are available for your active enrollments.', 'لا تتوفر مواعيد محاضرات للتسجيلات النشطة.')}
              </p>
            ) : (
              <ul className="space-y-3">
                {meetings.slice(0, 4).map((meeting, index) => (
                  <li key={`${meeting.enrollment.enrollmentId}-${meeting.dayOfWeek}-${meeting.startsAt}-${index}`} className="flex min-w-0 items-start justify-between gap-3 rounded-xl bg-[#F1F5F9] p-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1E293B]">
                        {isAr ? meeting.enrollment.section.course.nameAr : meeting.enrollment.section.course.nameEn}
                      </p>
                      <p className="mt-1 text-sm text-[#64748B]">
                        {days[meeting.dayOfWeek]} · {meeting.startsAt || text('Time not provided', 'الوقت غير محدد')}
                        {meeting.endsAt ? `–${meeting.endsAt}` : ''}
                      </p>
                    </div>
                    {meeting.location && (
                      <span className="flex shrink-0 items-center gap-1 text-xs text-[#64748B]">
                        <MapPin size={13} aria-hidden="true" /> {meeting.location}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <Link to={`/${locale}/student/schedule`} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-[#0284C7]">
              {text('Open timetable', 'فتح الجدول')} <ArrowIcon size={16} aria-hidden="true" />
            </Link>
          </section>

          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 border-b border-[#CBD5E1] pb-4 font-bold text-[#09294D]">{text('Academic updates', 'المستجدات الأكاديمية')}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#F1F5F9] p-4">
                <div className="flex items-center gap-2 font-semibold text-[#1E293B]">
                  <ClipboardList size={17} className="text-[#0284C7]" aria-hidden="true" />
                  {text('Assignments', 'الواجبات')}
                </div>
                <p className="mt-2 text-sm leading-6 text-[#64748B]">
                  {text('Assignment records and deadlines are not provided by the available student API.', 'لا توفر واجهة الطالب الحالية سجلات الواجبات أو مواعيدها.')}
                </p>
              </div>
              <div className="rounded-xl bg-[#F1F5F9] p-4">
                <div className="flex items-center gap-2 font-semibold text-[#1E293B]">
                  <Bell size={17} className="text-[#0284C7]" aria-hidden="true" />
                  {text('Notifications', 'الإشعارات')}
                </div>
                {notificationsState === 'ready' ? notifications.length === 0 ? (
                  <p role="status" className="mt-2 text-sm leading-6 text-[#64748B]">{text('No notifications are available.', 'لا توجد إشعارات متاحة.')}</p>
                ) : <ul className="mt-3 space-y-3">
                  {notifications.slice(0, 3).map((notification) => (
                    <li key={notification.id} className="rounded-lg border border-[#CBD5E1] bg-white p-3">
                      <p className="font-semibold text-[#1E293B]">{notification.title}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-[#64748B]">{notification.body}</p>
                      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-[#64748B]">
                        <span>{notification.readAt ? text(`Read ${formatDate(notification.readAt)}`, `مقروء ${formatDate(notification.readAt)}`) : text('Unread', 'غير مقروء')}</span>
                        {!notification.readAt && <button type="button" onClick={() => void markRead(notification.id)} className="font-bold text-[#0284C7] underline underline-offset-2">{text('Mark as read', 'تحديد كمقروء')}</button>}
                      </div>
                    </li>
                  ))}
                </ul> : (
                  <div className="mt-2">
                    <AcademicDataStateMessage
                      state={notificationsState}
                      locale={locale}
                      resource={text('notifications', 'الإشعارات')}
                      onRetry={() => setRetry((value) => value + 1)}
                    />
                  </div>
                )}
              </div>
            </div>
            <Link to={`/${locale}/student/courses`} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-bold text-[#09294D] hover:bg-[#F1F5F9]">
              <GraduationCap size={16} aria-hidden="true" />
              {text('Review courses', 'مراجعة المقررات')}
            </Link>
          </section>
        </div>
      </div>
    </PortalPage>
  );
};
