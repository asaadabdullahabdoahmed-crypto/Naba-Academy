import { selectAssignedCourse } from '../../services/courseWorkspace';
import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Calendar, FileText, LoaderCircle, Plus, Search } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useToast } from '../../components/ui/toast';
import type { AcademicSection } from '../../contracts/academicOperations';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { ApiError } from '../../services/apiClient';
import { listAllMySections } from '../../services/academicOperationsClient';
import {
  AcademicAssignmentSubmission,
  AcademicAssignmentSummary,
  createAssignment,
  createSubmissionDownloadUrl,
  gradeAssignmentSubmission,
  listAssignmentSubmissions,
  listInstructorAssignments,
  publishAssignment,
} from '../../services/academicWorkflowClient';

interface InstructorAssignmentsPageProps {
  locale: Locale;
  courseId?: string;
  gradingOnly?: boolean;
}

interface AssignmentDraft {
  titleAr: string;
  titleEn: string;
  briefAr: string;
  briefEn: string;
  dueAt: string;
  maxPoints: string;
  allowLate: boolean;
}

const EMPTY_DRAFT: AssignmentDraft = {
  titleAr: '',
  titleEn: '',
  briefAr: '',
  briefEn: '',
  dueAt: '',
  maxPoints: '100',
  allowLate: false,
};

export const InstructorAssignmentsPage: React.FC<InstructorAssignmentsPageProps> = ({ locale, courseId: requestedCourseId, gradingOnly = false }) => {
  const { courseId: routeCourseId } = useParams<{ courseId?: string }>();
  const courseId = requestedCourseId ?? routeCourseId;
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [assignments, setAssignments] = useState<AcademicAssignmentSummary[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [submissions, setSubmissions] = useState<AcademicAssignmentSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [submissionLoading, setSubmissionLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    void listAllMySections(controller.signal)
      .then(async (mySections) => {
        const perSection = await Promise.all(
          mySections.map((section) => listInstructorAssignments(section.id, controller.signal)),
        );
        if (controller.signal.aborted) return;
        setSections(mySections);
        setAssignments(perSection.flat());
        setSelectedSectionId((current) =>
          selectAssignedCourse(mySections, current, false),
        );
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setSections([]);
        setAssignments([]);
        setError(
          cause instanceof ApiError
            ? cause.message
            : text('Unable to load your assigned sections and assignments.', 'تعذر تحميل الشعب والتكليفات المسندة إليك.'),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (!selectedAssignmentId) {
      setSubmissions([]);
      return;
    }
    const controller = new AbortController();
    setSubmissionLoading(true);
    listAssignmentSubmissions(selectedAssignmentId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setSubmissions(result);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setSubmissions([]);
          toast.error(cause instanceof Error ? cause.message : text('Unable to load submissions.', 'تعذر تحميل التسليمات.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSubmissionLoading(false);
      });
    return () => controller.abort();
  }, [selectedAssignmentId, retry, toast]);

  const visibleAssignments = useMemo(() => assignments.filter((assignment) => {
    const matchesCourse = !courseId || assignment.section.course.id === courseId;
    const matchesSection = !selectedSectionId || assignment.sectionId === selectedSectionId;
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch = !term || [
      assignment.titleAr,
      assignment.titleEn,
      assignment.section.course.code,
      assignment.section.course.nameAr,
      assignment.section.course.nameEn,
    ].some((value) => value.toLocaleLowerCase().includes(term));
    return matchesCourse && matchesSection && matchesSearch;
  }), [assignments, courseId, search, selectedSectionId]);
  const visibleSections = useMemo(
    () => sections.filter((section) => !courseId || section.course.id === courseId),
    [courseId, sections],
  );

  useEffect(() => {
    setSelectedSectionId((current) =>
      visibleSections.some((section) => section.id === current)
        ? current
        : visibleSections.length === 1 && courseId
          ? visibleSections[0].id
          : '',
    );
  }, [courseId, visibleSections]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedSectionId) return;
    setSaving(true);
    try {
      await createAssignment({
        sectionId: selectedSectionId,
        ...draft,
        dueAt: new Date(draft.dueAt).toISOString(),
        maxPoints: Number(draft.maxPoints),
      });
      setDraft(EMPTY_DRAFT);
      toast.success(text('Draft assignment created.', 'تم إنشاء مسودة التكليف.'));
      setRetry((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : text('Unable to create assignment.', 'تعذر إنشاء التكليف.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (assignmentId: string) => {
    try {
      await publishAssignment(assignmentId);
      toast.success(text('Assignment published.', 'تم نشر التكليف.'));
      setRetry((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : text('Unable to publish assignment.', 'تعذر نشر التكليف.'));
    }
  };

  const handleDownload = async (submissionId: string) => {
    try {
      const { downloadUrl } = await createSubmissionDownloadUrl(submissionId);
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : text('Unable to retrieve the private submission.', 'تعذر استرجاع التسليم الخاص.'));
    }
  };

  const handleGrade = async (event: React.FormEvent<HTMLFormElement>, submissionId: string) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const awardedPoints = Number(formData.get('awardedPoints'));
    const feedback = String(formData.get('feedback') || '');
    setSaving(true);
    try {
      await gradeAssignmentSubmission(submissionId, awardedPoints, feedback);
      toast.success(text('Submission grade saved.', 'تم حفظ درجة التسليم.'));
      setRetry((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : text('Unable to save the grade.', 'تعذر حفظ الدرجة.'));
    } finally {
      setSaving(false);
    }
  };

  const selectedAssignment = assignments.find(({ id }) => id === selectedAssignmentId);

  return (
    <PortalPage
      title={gradingOnly ? text('Gradebook & Grading Center', 'مركز رصد الدرجات والتقييم') : text('Coursework & Assignments Management', 'إدارة الواجبات والتكليفات الدراسية')}
      subtitle={gradingOnly
        ? text('Review submissions for your assigned sections and record grades with feedback.', 'راجع تسليمات الشعب المسندة إليك وسجل الدرجات والملاحظات.')
        : text('Create and publish assignments for assigned sections, review student submissions, and record grades.', 'أنشئ تكليفات الشعب المسندة وانشرها وراجع تسليمات الطلاب وسجل الدرجات.')}
      breadcrumbs={[
        { label: text('Faculty Portal', 'بوابة المحاضر'), path: `/${locale}/instructor/dashboard` },
        { label: text('Assignments', 'التكليفات') },
      ]}
      locale={locale}
      courseWorkspace={{ sectionId: selectedSectionId }}
      actions={!gradingOnly ? (
        <Link to={`/${locale}/instructor/grading`} className="inline-flex min-h-10 items-center rounded-lg border border-[#DCE3EB] bg-white px-3 text-xs font-bold text-[#082B50]">
          {text('Grade Center', 'مركز رصد الدرجات')}
        </Link>
      ) : undefined}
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

        {!gradingOnly && <form onSubmit={handleCreate} className="grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
          <h2 className="text-sm font-bold text-[#102033] sm:col-span-2 lg:col-span-3">{text('Create assignment draft', 'إنشاء مسودة تكليف')}</h2>
          <label className="text-xs font-semibold text-[#334155]">
            {text('Assigned section', 'الشعبة المسندة')}
            <select aria-label={text('Assigned section', 'الشعبة المسندة')} required value={selectedSectionId} onChange={(event) => setSelectedSectionId(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[#DCE3EB] px-3">
              <option value="">{text('Select a section', 'اختر شعبة')}</option>
              {visibleSections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.course.code} · {section.code} · {isAr ? section.course.nameAr : section.course.nameEn}
                </option>
              ))}
            </select>
          </label>
          <input aria-label={text('Arabic title', 'العنوان بالعربية')} value={draft.titleAr} onChange={(event) => setDraft({ ...draft, titleAr: event.target.value })} placeholder={text('Arabic title', 'العنوان بالعربية')} required className="min-h-10 rounded-lg border border-[#DCE3EB] px-3 text-xs" />
          <input aria-label={text('English title', 'العنوان بالإنجليزية')} value={draft.titleEn} onChange={(event) => setDraft({ ...draft, titleEn: event.target.value })} placeholder={text('English title', 'العنوان بالإنجليزية')} required className="min-h-10 rounded-lg border border-[#DCE3EB] px-3 text-xs" />
          <textarea aria-label={text('Arabic assignment brief', 'وصف التكليف بالعربية')} value={draft.briefAr} onChange={(event) => setDraft({ ...draft, briefAr: event.target.value })} placeholder={text('Arabic assignment brief', 'وصف التكليف بالعربية')} required rows={2} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
          <textarea aria-label={text('English assignment brief', 'وصف التكليف بالإنجليزية')} value={draft.briefEn} onChange={(event) => setDraft({ ...draft, briefEn: event.target.value })} placeholder={text('English assignment brief', 'وصف التكليف بالإنجليزية')} required rows={2} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
          <label className="text-xs font-semibold text-[#334155]">
            {text('Due date', 'موعد التسليم')}
            <input aria-label={text('Due date', 'موعد التسليم')} type="datetime-local" value={draft.dueAt} onChange={(event) => setDraft({ ...draft, dueAt: event.target.value })} required className="mt-1 min-h-10 w-full rounded-lg border border-[#DCE3EB] px-3" />
          </label>
          <label className="text-xs font-semibold text-[#334155]">
            {text('Maximum points', 'الدرجة القصوى')}
            <input aria-label={text('Maximum points', 'الدرجة القصوى')} type="number" min="0" step="1" value={draft.maxPoints} onChange={(event) => setDraft({ ...draft, maxPoints: event.target.value })} required className="mt-1 min-h-10 w-full rounded-lg border border-[#DCE3EB] px-3" />
          </label>
          <label className="flex min-h-10 items-center gap-2 text-xs text-[#334155]">
            <input type="checkbox" checked={draft.allowLate} onChange={(event) => setDraft({ ...draft, allowLate: event.target.checked })} />
            {text('Allow late submission', 'السماح بالتسليم المتأخر')}
          </label>
          <button type="submit" disabled={saving || loading || !visibleSections.length} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#082B50] px-4 text-xs font-bold text-white disabled:opacity-50">
            <Plus size={15} aria-hidden="true" />
            {saving ? text('Saving…', 'جارٍ الحفظ…') : text('Create draft', 'إنشاء مسودة')}
          </button>
        </form>}

        <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#607086]" aria-hidden="true" />
            <input aria-label={text('Search assignments', 'البحث في التكليفات')} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('Search by assignment or course', 'البحث باسم التكليف أو المقرر')} className="min-h-10 w-full rounded-lg border border-[#DCE3EB] ps-9 pe-3 text-xs" />
          </label>
          <label className="min-w-0 sm:w-80">
            <span className="sr-only">{text('Filter by section', 'تصفية حسب الشعبة')}</span>
            <select aria-label={text('Filter by section', 'تصفية حسب الشعبة')} value={selectedSectionId} onChange={(event) => setSelectedSectionId(event.target.value)} className="min-h-10 w-full rounded-lg border border-[#DCE3EB] px-3 text-xs">
              <option value="">{text('All assigned sections', 'جميع الشعب المسندة')}</option>
              {visibleSections.map((section) => <option key={section.id} value={section.id}>{section.course.code} · {section.code}</option>)}
            </select>
          </label>
        </div>

        {loading ? (
          <div role="status" className="flex items-center gap-2 rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#64748B]">
            <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />{text('Loading assignments…', 'جارٍ تحميل التكليفات…')}
          </div>
        ) : visibleAssignments.length === 0 ? (
          <div role="status" className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center">
            <FileText size={28} className="mx-auto text-[#082B50]" aria-hidden="true" />
            <h2 className="mt-3 font-bold text-[#102033]">{text('No assignments were returned for your assigned sections.', 'لم تُرجع الخدمة تكليفات للشعب المسندة إليك.')}</h2>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleAssignments.map((assignment) => (
              <article key={assignment.id} className="rounded-2xl border border-[#DCE3EB] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#607086]">
                      {assignment.section.course.code} · {assignment.section.code} · {assignment.section.term.code}
                    </p>
                    <h2 className="mt-1 font-bold text-[#102033]">{isAr ? assignment.titleAr : assignment.titleEn}</h2>
                    <p className="mt-1 text-sm text-[#64748B]">{isAr ? assignment.briefAr : assignment.briefEn}</p>
                    <p className="mt-2 flex items-center gap-2 text-xs text-[#64748B]">
                      <Calendar size={14} aria-hidden="true" />
                      {text('Due', 'موعد التسليم')}: {new Intl.DateTimeFormat(locale === 'ar' ? 'ar' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(assignment.dueAt))}
                      {' · '}{text('Maximum', 'الدرجة القصوى')}: {assignment.maxPoints}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#EFF3F8] px-2 py-1 text-xs">{assignment.status}</span>
                    {!gradingOnly && assignment.status === 'draft' && (
                      <button type="button" onClick={() => void handlePublish(assignment.id)} className="min-h-9 rounded-lg bg-[#082B50] px-3 text-xs font-bold text-white">
                        {text('Publish', 'نشر')}
                      </button>
                    )}
                    <button type="button" onClick={() => setSelectedAssignmentId((current) => current === assignment.id ? '' : assignment.id)} className="min-h-9 rounded-lg border border-[#DCE3EB] px-3 text-xs font-bold">
                      {selectedAssignmentId === assignment.id ? text('Hide submissions', 'إخفاء التسليمات') : text('Review submissions', 'مراجعة التسليمات')}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {selectedAssignment && (
          <section aria-label={text('Assignment submissions', 'تسليمات التكليف')} className="space-y-3 rounded-2xl border border-[#DCE3EB] bg-[#F7F9FC] p-4">
            <h2 className="font-bold text-[#102033]">{text('Submissions', 'التسليمات')} · {isAr ? selectedAssignment.titleAr : selectedAssignment.titleEn}</h2>
            {submissionLoading ? (
              <p role="status" className="text-sm text-[#64748B]">{text('Loading submissions…', 'جارٍ تحميل التسليمات…')}</p>
            ) : submissions.length === 0 ? (
              <p role="status" className="text-sm text-[#64748B]">{text('No submissions have been returned.', 'لم تُرجع الخدمة تسليمات.')}</p>
            ) : submissions.map((submission) => (
              <article key={submission.id} className="grid gap-3 rounded-xl border border-[#DCE3EB] bg-white p-3 md:grid-cols-[1fr_auto]">
                <div>
                  <h3 className="text-sm font-bold text-[#102033]">{isAr ? submission.studentNameAr : submission.studentNameEn}</h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {submission.status} · {new Intl.DateTimeFormat(locale === 'ar' ? 'ar' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(submission.submittedAt))}
                    {submission.awardedPoints !== null && ` · ${submission.awardedPoints}/${selectedAssignment.maxPoints}`}
                  </p>
                  <button type="button" onClick={() => void handleDownload(submission.id)} className="mt-2 text-xs font-bold text-[#174F89] underline">
                    {text('Download private submission', 'تنزيل التسليم الخاص')}
                  </button>
                </div>
                {submission.status === 'submitted' ? (
                  <form onSubmit={(event) => void handleGrade(event, submission.id)} className="grid gap-2 md:w-72">
                    <label className="text-xs font-semibold">
                      {text('Awarded points', 'الدرجة الممنوحة')}
                      <input name="awardedPoints" type="number" min="0" max={selectedAssignment.maxPoints} required className="mt-1 min-h-9 w-full rounded border border-[#DCE3EB] px-2" />
                    </label>
                    <label className="text-xs font-semibold">
                      {text('Feedback', 'ملاحظات')}
                      <textarea name="feedback" rows={2} className="mt-1 w-full rounded border border-[#DCE3EB] p-2" />
                    </label>
                    <button type="submit" disabled={saving} className="min-h-9 rounded bg-[#082B50] px-3 text-xs font-bold text-white disabled:opacity-50">
                      {text('Save grade', 'حفظ الدرجة')}
                    </button>
                  </form>
                ) : (
                  <p className="text-sm text-[#475569]">
                    {text('Feedback', 'ملاحظات')}: {submission.feedback || text('No feedback recorded.', 'لا توجد ملاحظات مسجلة.')}
                  </p>
                )}
              </article>
            ))}
          </section>
        )}
      </div>
    </PortalPage>
  );
};
