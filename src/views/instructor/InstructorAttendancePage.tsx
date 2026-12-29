import { selectAssignedCourse } from '../../services/courseWorkspace';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Search, Filter, Calendar, Users, Clock, Download, ArrowRight, ArrowLeft } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import type { AcademicSection, AcademicSectionStudent } from '../../contracts/academicOperations';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { academicOperationsClient, listAllMySections } from '../../services/academicOperationsClient';
import { closeAttendanceSession, createAttendanceSession, listInstructorAttendance, recordAttendance, type InstructorAttendanceSession } from '../../services/academicWorkflowClient';

interface InstructorAttendancePageProps {
  locale: Locale;
}

export const InstructorAttendancePage: React.FC<InstructorAttendancePageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [students, setStudents] = useState<AcademicSectionStudent[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [attendanceStatus, setAttendanceStatus] = useState<Record<string, 'present'|'late'|'absent'|'excused'>>({});
  const [startsAt, setStartsAt] = useState(new Date().toISOString().slice(0, 16));
  const [creating, setCreating] = useState(false);
  const [attendanceSessions, setAttendanceSessions] = useState<InstructorAttendanceSession[]>([]);
  const [retry, setRetry] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;

  useEffect(() => {
    const controller = new AbortController();
    listAllMySections(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setSections(items);
        setSelectedSectionId((current) => selectAssignedCourse(items, current));
      })
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : text('Unable to load assigned sections.', 'تعذر تحميل الشعب المسندة.')));
    return () => controller.abort();
  }, [retry, isAr, toast]);

  useEffect(() => {
    if (!selectedSectionId) {
      setAttendanceSessions([]);
      setStudents([]);
      setSelectedSessionId('');
      return;
    }
    const controller = new AbortController();
    Promise.all([
      listInstructorAttendance(selectedSectionId, controller.signal),
      academicOperationsClient.listStudents(selectedSectionId, { page: 1, pageSize: 100 }, controller.signal),
    ])
      .then(([sessions, roster]) => {
        if (controller.signal.aborted) return;
        setAttendanceSessions(sessions);
        setStudents(roster.data);
        setSelectedSessionId((current) =>
          sessions.some((session) => session.id === current)
            ? current
            : sessions.find((session) => !session.closedAt)?.id ?? sessions[0]?.id ?? '',
        );
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : text('Unable to load attendance records.', 'تعذر تحميل سجلات الحضور.'));
      });
    return () => controller.abort();
  }, [selectedSectionId, retry, isAr, toast]);

  const activeSession = attendanceSessions.find((session) => session.id === selectedSessionId);

  const handleCreateSession = async () => {
    if (!selectedSectionId || !startsAt) {
      toast.error(text('Select a section and session time first.', 'اختر الشعبة ووقت الجلسة أولاً.'));
      return;
    }
    setCreating(true);
    try {
      const session = await createAttendanceSession(selectedSectionId, new Date(startsAt).toISOString());
      setSelectedSessionId(session.id);
      toast.success(isAr ? 'تم إنشاء جلسة الحضور.' : 'Attendance session created.');
      setRetry((value) => value + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر إنشاء جلسة الحضور.' : 'Unable to create attendance session.'));
    } finally {
      setCreating(false);
    }
  };

  const handleRecordAttendance = async (studentUserId: string) => {
    if (!activeSession || activeSession.closedAt) return;
    try {
      await recordAttendance(activeSession.id, studentUserId, attendanceStatus[studentUserId] ?? 'present');
      toast.success(text('Attendance recorded.', 'تم تسجيل الحضور.'));
      setRetry((value) => value + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text('Unable to record attendance.', 'تعذر تسجيل الحضور.'));
    }
  };

  const handleCloseSession = async () => {
    if (!activeSession || activeSession.closedAt) return;
    try {
      await closeAttendanceSession(activeSession.id);
      toast.success(text('Attendance session closed.', 'تم إغلاق جلسة الحضور.'));
      setRetry((value) => value + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text('Unable to close attendance session.', 'تعذر إغلاق جلسة الحضور.'));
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
      courseWorkspace={{ sectionId: selectedSectionId }}
      actions={
        <button
          type="button"
          onClick={handleCreateSession}
          disabled={creating || !selectedSectionId}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#082B50] rounded-lg bg-[#082B50] text-white text-xs font-bold transition-colors shadow-xs disabled:opacity-60"
        >
          <Calendar size={14} />
          <span>{creating ? (isAr ? 'جاري الإنشاء…' : 'Creating…') : text('Create Session', 'إنشاء جلسة حضور')}</span>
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
            <select
              aria-label={text('Attendance section', 'شعبة الحضور')}
              value={selectedSectionId}
              onChange={(event) => {
                setSelectedSectionId(event.target.value);
                setSelectedSessionId('');
              }}
              className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
            >
              <option value="">{text('Select an assigned section', 'اختر شعبة مسندة')}</option>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.course.code} · {section.code} · {isAr ? section.course.nameAr : section.course.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#607086] mb-1">
              {text('Session date and time', 'تاريخ ووقت الجلسة')}
            </label>
            <input
              aria-label={text('Attendance session date and time', 'تاريخ ووقت جلسة الحضور')}
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
            />
          </div>
        </div>

        {/* Content or Honest Empty State */}
        <div className="bg-white rounded-2xl border border-[#DCE3EB] shadow-xs overflow-hidden">
          {attendanceSessions.length === 0 ? (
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
          ) : (
            <div className="space-y-4 p-4">
              <label className="block max-w-xl text-xs font-semibold text-[#102033]">
                {text('Attendance session', 'جلسة الحضور')}
                <select
                  aria-label={text('Attendance session', 'جلسة الحضور')}
                  value={selectedSessionId}
                  onChange={(event) => setSelectedSessionId(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#DCE3EB] px-3 py-2"
                >
                  {attendanceSessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {new Date(session.startsAt).toLocaleString()} · {session.closedAt ? text('Closed', 'مغلقة') : text('Open', 'مفتوحة')}
                    </option>
                  ))}
                </select>
              </label>
              {activeSession && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-[#102033]">{text('Enrolled student roster', 'قائمة الطلاب المسجلين')}</h3>
                    {!activeSession.closedAt && (
                      <button type="button" onClick={() => void handleCloseSession()} className="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700">
                        {text('Close attendance session', 'إغلاق جلسة الحضور')}
                      </button>
                    )}
                  </div>
                  {students.length === 0 ? (
                    <p role="status" className="text-sm text-[#607086]">{text('No enrolled students were returned for this section.', 'لم تُرجع الخدمة طلاباً مسجلين لهذه الشعبة.')}</p>
                  ) : (
                    <div className="divide-y divide-[#DCE3EB]">
                      {students.map((student) => {
                        const record = activeSession.records.find((item) => item.studentUserId === student.studentUserId);
                        return (
                          <div key={student.studentUserId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <span className="text-sm font-semibold text-[#102033]">{isAr ? student.nameAr : student.nameEn}</span>
                            <div className="flex items-center gap-2">
                              <select
                                aria-label={`${text('Attendance status', 'حالة الحضور')}: ${isAr ? student.nameAr : student.nameEn}`}
                                value={attendanceStatus[student.studentUserId] ?? record?.status ?? 'present'}
                                disabled={Boolean(activeSession.closedAt)}
                                onChange={(event) => setAttendanceStatus((current) => ({ ...current, [student.studentUserId]: event.target.value as 'present'|'late'|'absent'|'excused' }))}
                                className="min-h-9 rounded-lg border border-[#DCE3EB] px-2 text-xs"
                              >
                                {(['present', 'late', 'absent', 'excused'] as const).map((status) => (
                                  <option key={status} value={status}>{status}</option>
                                ))}
                              </select>
                              {!activeSession.closedAt && (
                                <button type="button" onClick={() => void handleRecordAttendance(student.studentUserId)} className="min-h-9 rounded-lg bg-[#082B50] px-3 text-xs font-bold text-white">
                                  {text('Save', 'حفظ')}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </PortalPage>
  );
};
