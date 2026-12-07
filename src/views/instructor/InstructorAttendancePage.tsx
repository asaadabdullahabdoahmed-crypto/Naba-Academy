import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Search, Filter, Calendar, Users, Clock, Download, ArrowRight, ArrowLeft } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { createAttendanceSession, listInstructorAttendance, type InstructorAttendanceSession } from '../../services/academicWorkflowClient';

interface InstructorAttendancePageProps {
  locale: Locale;
}

export const InstructorAttendancePage: React.FC<InstructorAttendancePageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [selectedCourse, setSelectedCourse] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [creating, setCreating] = useState(false);
  const [attendanceSessions, setAttendanceSessions] = useState<InstructorAttendanceSession[]>([]);
  useEffect(() => {
    if (!selectedCourse || selectedCourse === 'ALL') {
      setAttendanceSessions([]);
      return;
    }
    listInstructorAttendance(selectedCourse)
      .then(setAttendanceSessions)
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل جلسات الحضور.' : 'Unable to load attendance sessions.')));
  }, [selectedCourse, isAr, toast, creating]);

  const handleCreateSession = async () => {
    if (!selectedCourse || selectedCourse === 'ALL') {
      toast.error(isAr ? 'اختر معرف الشعبة أولاً.' : 'Select a section first.');
      return;
    }
    setCreating(true);
    try {
      await createAttendanceSession(selectedCourse, `${selectedDate}T09:00:00`);
      toast.success(isAr ? 'تم إنشاء جلسة الحضور.' : 'Attendance session created.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر إنشاء جلسة الحضور.' : 'Unable to create attendance session.'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <PortalPage
      title={isAr ? 'رصد وتحضير المحاضرات' : 'Lecture Attendance & Rosters'}
      subtitle={
        isAr
          ? 'تسجيل حضور وغياب الطلاب للمحاضرات التفاعلية، وإدارة سجلات الحضور للشعب المكلفة'
          : 'Record attendance for live sessions and track academic presence across course sections'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'سجل الحضور' : 'Attendance' },
      ]}
      locale={locale}
      actions={
        <button
          type="button"
          onClick={handleCreateSession}
          disabled={creating}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#082B50] rounded-lg bg-[#082B50] text-white text-xs font-bold transition-colors shadow-xs disabled:opacity-60"
        >
          <Calendar size={14} />
          <span>{creating ? (isAr ? 'جاري الإنشاء…' : 'Creating…') : (isAr ? 'إنشاء جلسة حضور' : 'Create Session')}</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Course & Date Filters */}
        <div className="bg-white rounded-2xl border border-[#DCE3EB] p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#607086] mb-1">
              {isAr ? 'المقرر والشعبة' : 'Course & Section'}
            </label>
            <input
              aria-label={isAr ? 'معرّف الشعبة للحضور' : 'Attendance section UUID'}
              type="text"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              placeholder={isAr ? 'معرّف الشعبة UUID' : 'Section UUID'}
              className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#607086] mb-1">
              {isAr ? 'تاريخ جلسة المحاضرة' : 'Lecture Date'}
            </label>
            <input
              aria-label={isAr ? 'تاريخ جلسة الحضور' : 'Attendance session date'}
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
            />
          </div>
        </div>

        {/* Content or Honest Empty State */}
        <div className="bg-white rounded-2xl border border-[#DCE3EB] shadow-xs overflow-hidden">
          {attendanceSessions.length > 0 ? (
            <div className="divide-y divide-[#DCE3EB]">
              {attendanceSessions.map((session) => (
                <div key={session.id} className="p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs font-bold text-[#102033]">{new Date(session.startsAt).toLocaleString()}</div>
                    <span className="text-[11px] text-[#607086]">{session.closedAt ? (isAr ? 'مغلقة' : 'Closed') : (isAr ? 'نشطة' : 'Active')}</span>
                  </div>
                  {session.records.length > 0 && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {session.records.map((record) => (
                        <div key={record.id} className="rounded-lg border border-[#DCE3EB] bg-[#F7F9FC] px-3 py-2 text-xs">
                          <span className="font-bold text-[#102033]">{isAr ? record.studentNameAr : record.studentNameEn}</span>
                          <span className="ms-2 text-[#607086]">{record.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="py-16 px-4 text-center max-w-md mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-3 border border-[#DCE3EB]">
                <CheckCircle size={24} />
              </div>
              <h4 className="text-sm font-bold text-[#102033] mb-1">
                {isAr ? 'لا توجد جلسات حضور مسجلة حالياً' : 'No attendance sessions recorded currently.'}
              </h4>
              <p className="text-xs text-[#607086] leading-relaxed mb-4">
                {isAr
                  ? 'يتم رصد الحضور تلقائياً أثناء جلسات البث المباشر التفاعلية أو يدوياً عبر جدول المحاضرات المعتمد.'
                  : 'Attendance is recorded automatically during live broadcast sessions or logged manually for scheduled classes.'}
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
      </div>
    </PortalPage>
  );
};
