import { getDemoDisplayName } from '../../services/demoDisplayName';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  GraduationCap,
  UserRound,
} from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useAuth } from '../../context/AuthContext';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { listAllMySections } from '../../services/academicOperationsClient';

interface InstructorDashboardPageProps {
  locale: Locale;
}

export const InstructorDashboardPage: React.FC<InstructorDashboardPageProps> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const { user } = useAuth();
  const [sectionCount, setSectionCount] = useState<number | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const displayName = getDemoDisplayName(user, isAr, 'instructor')
    || t('views.instructor.instructorPortalStatus.profileFallback');

  useEffect(() => {
    const controller = new AbortController();
    setSectionCount(null);
    setLoadError(false);
    listAllMySections(controller.signal)
      .then((sections) => {
        if (!controller.signal.aborted) setSectionCount(sections.length);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [retry]);

  const pendingWorkflows = [
    { label: t('views.instructor.instructorPortalStatus.assignedCourses'), icon: BookOpen, path: 'courses' },
    { label: isAr ? 'قوائم الطلاب والشُعب' : 'Student & Section Rosters', icon: GraduationCap, path: 'sections' },
    { label: isAr ? 'التكليفات ورصد الدرجات' : 'Assignments & Grading', icon: ClipboardCheck, path: 'assignments' },
    { label: isAr ? 'الحضور والشُعب' : 'Attendance', icon: Calendar, path: 'attendance' },
  ];

  return (
    <PortalPage
      title={isAr ? 'لوحة عضو هيئة التدريس' : 'Teacher Dashboard'}
      subtitle={isAr ? 'مساحة التدريس والحساب الأكاديمي' : 'Teaching workspace and account overview'}
      breadcrumbs={[
        { label: isAr ? 'بوابة عضو هيئة التدريس' : 'Teacher Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'لوحة التحكم' : 'Dashboard' },
      ]}
      locale={locale}
      actions={
        <Link
          to={`/${locale}/instructor/profile`}
          className="inline-flex items-center gap-2 rounded-lg bg-[#082B50] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#061E38]"
        >
          <UserRound size={15} />
          {t('views.instructor.instructorPortalStatus.profile')}
        </Link>
      }
    >
      <div className="space-y-6">
        <section className="rounded-2xl bg-[#082B50] p-6 text-white shadow-xs sm:p-8">
          <p className="text-sm text-white/75">{t('views.instructor.instructorPortalStatus.identityDescription')}</p>
          <h2 className="mt-2 text-2xl font-bold">{t('views.instructor.instructorPortalStatus.welcome', { name: displayName })}</h2>
          <p className="mt-2 break-all text-sm text-white/80">{user?.email || '—'}</p>
          <Link
            to={`/${locale}/instructor/profile`}
            className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/30 px-3 py-2 text-xs font-semibold transition-colors hover:bg-white/10"
          >
            <UserRound size={14} />
            {isAr ? 'عرض بيانات الحساب' : 'View account details'}
          </Link>
        </section>

        <section className="rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-start gap-3">
            <BookOpen size={20} className="mt-1 shrink-0 text-[#082B50]" />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-[#102033]">{isAr ? 'شعبي المسندة' : 'My assigned sections'}</h3>
              <p className="mt-1 text-sm leading-6 text-[#607086]" role={loadError ? 'alert' : 'status'}>
                {loadError
                  ? (isAr ? 'تعذر تحميل الشعب المسندة. أعد المحاولة.' : 'Unable to load assigned sections. Retry the request.')
                  : sectionCount === null
                    ? (isAr ? 'جارٍ تحميل الشعب المسندة…' : 'Loading assigned sections…')
                    : isAr ? `الشعب المسندة إلى حسابك: ${sectionCount}` : `Sections assigned to your account: ${sectionCount}`}
              </p>
            </div>
            <button type="button" onClick={() => setRetry((value) => value + 1)} className="min-h-10 rounded-lg border border-[#DCE3EB] px-3 text-xs font-bold text-[#082B50]">
              {isAr ? 'تحديث' : 'Refresh'}
            </button>
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-base font-bold text-[#082B50]">
              {isAr ? 'مسارات العمل الأكاديمية' : 'Academic Workflows'}
            </h3>
            <Link
              to={`/${locale}/instructor/courses`}
              className="text-xs font-semibold text-[#082B50] underline underline-offset-4"
            >
              {isAr ? 'استعراض دليل المقررات' : 'Browse course catalog'}
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {pendingWorkflows.map(({ label, icon: Icon, path }) => (
              <Link key={label} to={`/${locale}/instructor/${path}`} className="rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs transition-colors hover:border-[#174F89]">
                <Icon size={20} className="text-[#082B50]" />
                <h4 className="mt-3 text-sm font-bold text-[#102033]">{label}</h4>
                <p className="mt-2 text-xs leading-5 text-[#607086]">
                  {isAr ? 'فتح مساحة العمل' : 'Open workflow'}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </PortalPage>
  );
};
