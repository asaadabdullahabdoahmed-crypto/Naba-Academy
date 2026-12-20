import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserCheck, ArrowRight, ArrowLeft, ShieldCheck, FileText } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { listMyAttendance, type StudentAttendanceRecord } from '../../services/academicWorkflowClient';
import { useToast } from '../../components/ui/toast';

interface StudentAttendancePageProps {
  locale: Locale;
}

export const StudentAttendancePage: React.FC<StudentAttendancePageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [records, setRecords] = useState<StudentAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    listMyAttendance(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setRecords(items);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setRecords([]);
          setLoadError(true);
          toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل سجل الحضور.' : 'Unable to load attendance.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [isAr, retry, toast]);
  const presentCount = records.filter((record) => record.status === 'present').length;
  const excusedCount = records.filter((record) => record.status === 'excused').length;
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <PortalPage
      title={isAr ? 'سجل الحضور والغياب' : 'Attendance & Absence Record'}
      subtitle={
        isAr
          ? 'متابعة نسب حضور المحاضرات الرقمية المباشرة وحالات الأعذار المقبولة'
          : 'Track virtual lecture attendance rates and accepted excused absences'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة الطالب' : 'Student Portal', path: `/${locale}/student/dashboard` },
        { label: isAr ? 'سجل الحضور' : 'Attendance' },
      ]}
      locale={locale}
      actions={
        <Link
          to={`/${locale}/student/appeals`}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#EFF3F8] border border-[#DCE3EB] text-[#082B50] rounded-lg text-xs font-bold transition-colors shadow-xs"
        >
          <FileText size={14} className="text-[#D6A53A]" />
          <span>{isAr ? 'طلب دعم بشأن الحضور' : 'Contact support about attendance'}</span>
        </Link>
      }
    >
      <div className="space-y-6">
        {/* Attendance Regulation Overview Banner */}
        <div className="bg-white rounded-2xl border border-[#DCE3EB] p-5 shadow-xs flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center shrink-0 border border-[#DCE3EB]">
            <ShieldCheck size={22} className="text-[#D6A53A]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#102033]">
              {isAr ? 'ضوابط الحضور في التعليم الإلكتروني' : 'E-Learning Attendance Guidelines'}
            </h3>
            <p className="text-xs text-[#607086] mt-1 leading-relaxed">
              {isAr
                ? 'يتم رصد الحضور إلكترونيًا أثناء بث المحاضرات التفاعلية والأنشطة التعليمية وفق السياسات الأكاديمية للمقرر.'
                : 'Attendance is recorded automatically during virtual classroom sessions and educational activities in accordance with course policies.'}
            </p>
          </div>
        </div>

        {/* Status Indicators (Factual, no fabricated percentages) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-5 text-center shadow-xs">
            <span className="text-xs text-[#607086] font-medium block">
              {isAr ? 'سجلات الحضور المنتظم' : 'Present Records'}
            </span>
            <div className="text-2xl font-black text-[#082B50] mt-1 font-mono">
              {presentCount}
            </div>
            <span className="text-[11px] text-[#607086] mt-1 block">
              {isAr ? 'من السجلات المعادة فقط؛ لا تمثل نسبة رسمية' : 'Returned records only; not an official rate'}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-5 text-center shadow-xs">
            <span className="text-xs text-[#607086] font-medium block">
              {isAr ? 'الأعذار المقبولة' : 'Excused Absences'}
            </span>
            <div className="text-2xl font-black text-[#082B50] mt-1 font-mono">
              {excusedCount || '—'}
            </div>
            <span className="text-[11px] text-[#607086] mt-1 block">
              {isAr ? 'عبر البوابة الأكاديمية' : 'Via academic portal'}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-5 text-center shadow-xs">
            <span className="text-xs text-[#607086] font-medium block">
              {isAr ? 'حالة السجل الأكاديمي' : 'Attendance Standing'}
            </span>
            <div className="text-2xl font-black text-[#082B50] mt-1 font-mono">
              —
            </div>
            <span className="text-[11px] text-[#607086] font-medium mt-1 block">
              {isAr ? 'حالة الحرمان لا تُحسب في هذه الواجهة' : 'Official standing is not calculated here'}
            </span>
          </div>
        </div>

        {loading ? (
          <p role="status" className="rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#607086]">
            {isAr ? 'جارٍ تحميل سجل الحضور…' : 'Loading attendance records…'}
          </p>
        ) : loadError ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
            <p>{isAr ? 'تعذر تحميل السجل؛ لا يمكن استنتاج حالة الحضور من هذا الخطأ.' : 'Attendance could not be loaded; record status cannot be inferred from this error.'}</p>
            <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-2 font-bold underline">
              {isAr ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        ) : records.length > 0 ? (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F7F9FC] text-[#607086]">
                  <tr>
                    <th className="px-4 py-3 text-start">{isAr ? 'تاريخ الجلسة' : 'Session Date'}</th>
                    <th className="px-4 py-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="px-4 py-3 text-start">{isAr ? 'ملاحظات' : 'Notes'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3EB]">
                  {records.map((record) => (
                    <tr key={record.id}>
                      <td className="px-4 py-3 text-[#102033]">{new Date(record.startsAt).toLocaleString()}</td>
                      <td className="px-4 py-3 font-bold text-[#082B50]">{record.status}</td>
                      <td className="px-4 py-3 text-[#607086]">{record.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
        <div className="bg-white rounded-2xl border border-[#DCE3EB] p-10 md:p-16 text-center shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
            <UserCheck size={28} className="text-[#082B50]" />
          </div>

          <h3 className="text-base md:text-lg font-bold text-[#102033] mb-2">
            {isAr ? 'لم تُرجع الخدمة سجلات حضور لحسابك' : 'No attendance records were returned for your account'}
          </h3>

          <p className="text-xs text-[#607086] max-w-lg mx-auto mb-6 leading-relaxed">
            {isAr
              ? 'تعني هذه الحالة عدم ورود سجلات حضور، ولا تؤكد عدم وجود غياب أو محاضرات.'
              : 'This means no attendance records were returned; it does not confirm that absences or lectures do not exist.'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/${locale}/student/schedule`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#082B50] hover:bg-[#061E38] text-white text-xs font-bold transition-colors shadow-xs"
            >
              <span>{isAr ? 'استعراض الجدول الأسبوعي' : 'View Class Timetable'}</span>
              <ArrowIcon size={14} />
            </Link>

            <Link
              to={`/${locale}/student/courses`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white hover:bg-[#EFF3F8] border border-[#DCE3EB] text-[#082B50] text-xs font-semibold transition-colors"
            >
              <span>{isAr ? 'المقررات الدراسية' : 'My Courses'}</span>
            </Link>
          </div>
        </div>
        )}
      </div>
    </PortalPage>
  );
};
