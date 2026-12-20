import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Calendar, CheckCircle2, ClipboardList, LoaderCircle, Search, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useToast } from '../../components/ui/toast';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { ApiError } from '../../services/apiClient';
import {
  createAssignmentUploadUrl,
  listMyAssignments,
  StudentAcademicAssignment,
  submitAssignment,
} from '../../services/academicWorkflowClient';

interface StudentAssignmentsPageProps {
  locale: Locale;
}

export const StudentAssignmentsPage: React.FC<StudentAssignmentsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [assignments, setAssignments] = useState<StudentAcademicAssignment[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<Record<string, File | undefined>>({});
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'submitted'>('all');
  const [submittingId, setSubmittingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listMyAssignments(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setAssignments(result);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setAssignments([]);
          setError(
            cause instanceof ApiError
              ? cause.message
              : text('Unable to load your published assignments.', 'تعذر تحميل التكليفات المنشورة لك.'),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  const visibleAssignments = useMemo(() => assignments.filter((assignment) => {
    const hasSubmission = assignment.submission !== null;
    const matchesStatus = filterStatus === 'all'
      || (filterStatus === 'submitted' ? hasSubmission : !hasSubmission);
    const query = search.trim().toLocaleLowerCase();
    const matchesSearch = !query || [
      assignment.titleAr,
      assignment.titleEn,
      assignment.section.course.code,
      assignment.section.course.nameAr,
      assignment.section.course.nameEn,
    ].some((value) => value.toLocaleLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  }), [assignments, filterStatus, search]);

  const handleSubmit = async (assignment: StudentAcademicAssignment) => {
    const file = selectedFiles[assignment.id];
    if (!file) {
      toast.error(text('Choose a file before submitting.', 'اختر ملفاً قبل التسليم.'));
      return;
    }

    setSubmittingId(assignment.id);
    try {
      const upload = await createAssignmentUploadUrl(
        assignment.id,
        file.name,
        file.type || 'application/octet-stream',
      );
      const response = await fetch(upload.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!response.ok) {
        throw new Error(text('Unable to upload the file to private storage.', 'تعذر رفع الملف إلى التخزين الخاص.'));
      }
      await submitAssignment(assignment.id, upload.key);
      setSelectedFiles((current) => ({ ...current, [assignment.id]: undefined }));
      toast.success(text('Assignment submission recorded.', 'تم تسجيل تسليم التكليف.'));
      setRetry((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : text('Unable to submit assignment.', 'تعذر تسليم التكليف.'));
    } finally {
      setSubmittingId('');
    }
  };

  return (
    <PortalPage
      title={text('Assignments & Coursework', 'التكليفات والواجبات الأكاديمية')}
      subtitle={text('Review published assignments for your active sections, submit work, and see released feedback and marks.', 'استعرض تكليفات شعبك النشطة وسلّم أعمالك واطلع على الملاحظات والدرجات المنشورة.')}
      breadcrumbs={[
        { label: text('Student Portal', 'بوابة الطالب'), path: `/${locale}/student/dashboard` },
        { label: text('Assignments', 'التكليفات') },
      ]}
      locale={locale}
      actions={
        <Link to={`/${locale}/student/courses`} className="inline-flex min-h-10 items-center rounded-lg bg-[#082B50] px-3 text-xs font-bold text-white">
          {text('My Courses', 'المقررات الدراسية')}
        </Link>
      }
    >
      <div className="space-y-5">
        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
            <button type="button" className="ms-auto font-bold underline" onClick={() => setRetry((value) => value + 1)}>
              {text('Retry', 'إعادة المحاولة')}
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#607086]" aria-hidden="true" />
            <input
              aria-label={text('Search assignments', 'البحث في التكليفات')}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={text('Search assignment or course', 'البحث باسم التكليف أو المقرر')}
              className="min-h-11 w-full rounded-lg border border-[#DCE3EB] ps-9 pe-3 text-sm"
            />
          </label>
          <label>
            <span className="sr-only">{text('Filter assignments by submission status', 'تصفية التكليفات حسب حالة التسليم')}</span>
            <select
              aria-label={text('Filter assignments by submission status', 'تصفية التكليفات حسب حالة التسليم')}
              value={filterStatus}
              onChange={(event) => setFilterStatus(event.target.value as typeof filterStatus)}
              className="min-h-11 w-full rounded-lg border border-[#DCE3EB] px-3 text-sm sm:w-48"
            >
              <option value="all">{text('All', 'الكل')}</option>
              <option value="pending">{text('Not submitted', 'غير مسلّم')}</option>
              <option value="submitted">{text('Submitted', 'تم التسليم')}</option>
            </select>
          </label>
        </div>

        {loading ? (
          <div role="status" className="flex items-center gap-2 rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#64748B]">
            <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />{text('Loading assignments…', 'جارٍ تحميل التكليفات…')}
          </div>
        ) : visibleAssignments.length === 0 ? (
          <div role="status" className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center">
            <ClipboardList size={28} className="mx-auto text-[#082B50]" aria-hidden="true" />
            <h2 className="mt-3 font-bold text-[#102033]">
              {assignments.length
                ? text('No assignments match this search and filter.', 'لا توجد تكليفات تطابق البحث والتصفية.')
                : text('No published assignments were returned for your active sections.', 'لم تُرجع الخدمة تكليفات منشورة لشعبك النشطة.')}
            </h2>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleAssignments.map((assignment) => {
              const submission = assignment.submission;
              return (
                <article key={assignment.id} className="rounded-2xl border border-[#DCE3EB] bg-white p-4 sm:p-5">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#607086]">
                        {assignment.section.course.code} · {assignment.section.code} · {assignment.section.term.code}
                      </p>
                      <h2 className="mt-1 break-words font-bold text-[#102033]">{isAr ? assignment.titleAr : assignment.titleEn}</h2>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#475569]">{isAr ? assignment.briefAr : assignment.briefEn}</p>
                      <p className="mt-2 flex items-center gap-2 text-xs text-[#64748B]">
                        <Calendar size={14} aria-hidden="true" />
                        {text('Due', 'موعد التسليم')}: {new Intl.DateTimeFormat(locale === 'ar' ? 'ar' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(assignment.dueAt))}
                        {' · '}{text('Maximum points', 'الدرجة القصوى')}: {assignment.maxPoints}
                        {assignment.allowLate && ` · ${text('Late submissions allowed', 'التسليم المتأخر مسموح')}`}
                      </p>
                    </div>

                    {submission ? (
                      <div className="min-w-64 rounded-xl bg-[#F7F9FC] p-3 text-sm">
                        <p className="flex items-center gap-2 font-bold text-[#102033]">
                          <CheckCircle2 size={16} className="text-green-700" aria-hidden="true" />
                          {submission.status === 'graded' ? text('Graded', 'تم التقييم') : text('Submitted', 'تم التسليم')}
                        </p>
                        <p className="mt-2 text-xs text-[#64748B]">
                          {text('Submitted', 'تاريخ التسليم')}: {new Intl.DateTimeFormat(locale === 'ar' ? 'ar' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(submission.submittedAt))}
                        </p>
                        {submission.awardedPoints !== null && (
                          <p className="mt-2 font-bold text-[#082B50]">{submission.awardedPoints} / {assignment.maxPoints}</p>
                        )}
                        {submission.feedback && <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-[#475569]">{submission.feedback}</p>}
                      </div>
                    ) : (
                      <div className="flex min-w-64 flex-col gap-2 rounded-xl bg-[#F7F9FC] p-3">
                        <label className="text-xs font-semibold text-[#334155]">
                          {text('Choose your submission file', 'اختر ملف التسليم')}
                          <input
                            type="file"
                            aria-label={`${text('Submission file for', 'ملف التسليم للتكليف')} ${isAr ? assignment.titleAr : assignment.titleEn}`}
                            onChange={(event) => setSelectedFiles((current) => ({
                              ...current,
                              [assignment.id]: event.target.files?.[0],
                            }))}
                            className="mt-1 block w-full text-xs"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={submittingId !== '' || !selectedFiles[assignment.id]}
                          onClick={() => void handleSubmit(assignment)}
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#082B50] px-3 text-xs font-bold text-white disabled:opacity-50"
                        >
                          <Upload size={15} aria-hidden="true" />
                          {submittingId === assignment.id ? text('Submitting…', 'جارٍ التسليم…') : text('Submit assignment', 'تسليم التكليف')}
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </PortalPage>
  );
};
