import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CircleAlert } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import type { Locale } from '../../i18n/dictionaries';

interface StudentWorkflowUnavailablePageProps {
  locale: Locale;
}

const ROUTE_LABELS: Array<[string, string, string]> = [
  ['courses/', 'Course activity', 'أنشطة المقرر'],
  ['lessons/', 'Lesson quiz', 'اختبار الدرس'],
  ['lectures', 'Lectures', 'المحاضرات'],
  ['assignments', 'Assignments', 'الواجبات'],
  ['exams', 'Exams', 'الاختبارات'],
  ['grades', 'Grades', 'الدرجات'],
  ['transcript', 'Transcript', 'السجل الأكاديمي'],
  ['attendance', 'Attendance', 'الحضور'],
  ['finance', 'Finance', 'الشؤون المالية'],
  ['advising', 'Academic advising', 'الإرشاد الأكاديمي'],
  ['certificates', 'Certificates', 'الشهادات'],
  ['documents', 'Student documents', 'وثائق الطالب'],
  ['appeals', 'Appeals', 'التظلمات'],
  ['support', 'Student support', 'دعم الطلاب'],
  ['library', 'Library', 'المكتبة'],
  ['forums', 'Forums', 'المنتديات'],
  ['messages', 'Messages', 'الرسائل'],
];

export const StudentWorkflowUnavailablePage: React.FC<StudentWorkflowUnavailablePageProps> = ({ locale }) => {
  const isAr = locale === 'ar';
  const location = useLocation();
  const route = location.pathname.replace(`/${locale}/student/`, '');
  const label = ROUTE_LABELS.find(([prefix]) => route === prefix || route.startsWith(`${prefix}/`));
  const isLessonActivity = route.startsWith('courses/') && route.includes('/lessons/');
  const isCourseQuiz = route.startsWith('courses/') && route.endsWith('/quiz');
  const isExamAttempt = route.startsWith('exams/') && route.endsWith('/attempt');
  const isExamPrecheck = route.startsWith('exams/') && route.endsWith('/precheck');
  let title = label
    ? (isAr ? label[2] : label[1])
    : (isAr ? 'خدمة طلابية غير متاحة' : 'Student service unavailable');
  if (isLessonActivity) title = isAr ? 'المحاضرات والدروس' : 'Lessons';
  else if (isCourseQuiz) title = isAr ? 'اختبار المقرر' : 'Course quiz';
  else if (isExamAttempt) title = isAr ? 'أداء الاختبار' : 'Exam attempt';
  else if (isExamPrecheck) title = isAr ? 'التحقق قبل الاختبار' : 'Exam pre-check';
  const dashboardPath = `/${locale}/student/dashboard`;

  return (
    <PortalPage
      title={title}
      subtitle={isAr ? 'حالة توفر الخدمة الأكاديمية' : 'Academic service availability'}
      breadcrumbs={[
        { label: isAr ? 'بوابة الطالب' : 'Student Portal', path: dashboardPath },
        { label: title },
      ]}
      locale={locale}
    >
      <section className="mx-auto max-w-3xl rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center shadow-sm sm:p-12">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
          <CircleAlert size={25} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-base font-bold text-[#09294D]">{title}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#64748B]" role="status">
          {isAr
            ? 'الخدمة الأكاديمية اللازمة لهذه الصفحة غير متصلة حالياً. لا يتم عرض سجلات افتراضية أو تأكيد عدم وجود سجلات.'
            : 'The academic service needed for this page is not connected. No placeholder records are shown, and this state does not imply that records are absent.'}
        </p>
        <Link
          to={dashboardPath}
          className="mt-6 inline-flex min-h-11 items-center rounded-xl border border-[#CBD5E1] px-4 py-2 text-sm font-bold text-[#09294D] transition-colors hover:bg-[#F1F5F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
        >
          {isAr ? 'العودة إلى لوحة التحكم' : 'Back to dashboard'}
        </Link>
      </section>
    </PortalPage>
  );
};
