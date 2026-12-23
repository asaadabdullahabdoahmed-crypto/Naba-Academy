import React, { useCallback, useState } from 'react';
import { UserPlus, Users, CalendarDays, Check, Search, GraduationCap } from 'lucide-react';
import type { AcademicSection } from '../../contracts/academicOperations';
import { useTranslation } from '../../i18n/dictionaries';
import { useAcademicReference } from '../../hooks/useAcademicReference';
import { academicOperationsClient as operations, type AcademicAssignmentCandidate } from '../../services/academicOperationsClient';
import { ApiError } from '../../services/apiClient';
import { ReferenceMessage, ReferencePagination } from './AcademicReferenceBrowser';

const field = 'block w-full min-w-0 rounded-lg border border-[#DCE3EB] bg-white px-3 py-2 text-sm';
const button = 'rounded-lg border border-[#DCE3EB] px-3 py-2 text-sm font-semibold disabled:opacity-50';
const primary = button + ' bg-[#082B50] text-white';
const errorText = (cause: unknown, ar: boolean) => {
  if (cause instanceof ApiError) {
    if (cause.status === 403) return ar ? 'لا تملك الصلاحية المطلوبة في هذا القسم.' : 'You lack the required permission in this department.';
    if (cause.status === 404) return ar ? 'لم نعثر على حساب طالب نشط ومتحقق بهذا البريد، أو أن المقرر غير متاح.' : 'No active verified student account was found, or the course is unavailable.';
    if (cause.status === 503) return ar ? 'العمليات الأكاديمية غير مفعلة.' : 'Academic operations are disabled.';
    if (cause.status === 409 && cause.message.includes('multiple sections')) return ar ? 'يوجد أكثر من شعبة سابقًا. استخدم الإدارة المتقدمة دون دمج السجلات.' : 'Multiple existing sections require advanced management; no records were merged.';
    if (cause.status === 409 && cause.message.includes('already assigned')) return ar ? 'هذا المدرس مسند للمقرر بالفعل.' : 'This teacher is already assigned.';
    if (cause.status === 409 && cause.message.includes('already enrolled')) return ar ? 'هذا الطالب مسجل في المقرر بالفعل.' : 'This student is already enrolled.';
    if (cause.status === 409 && cause.message.includes('capacity')) return ar ? 'لا توجد مقاعد متاحة أو السعة غير صالحة.' : 'No seats remain or the capacity is invalid.';
    if (cause.status === 409 && cause.message.includes('closed section')) return ar ? 'فعّل المقرر أولًا.' : 'Enable the course first.';
    if (cause.status === 409 && cause.message.includes('active term')) return ar ? 'يجب تفعيل الفصل الأكاديمي أولًا.' : 'Activate the academic term first.';
    if (cause.status === 409 && cause.message.includes('window')) return ar ? 'نافذة التسجيل ليست مفتوحة.' : 'The enrollment window is not open.';
    if (cause.status === 409) return ar ? 'الحالة الحالية أو السعة أو التسجيل السابق لا يسمح بالإجراء.' : 'The current status, capacity, or existing registration prevents this action.';
  }
  return ar ? 'تعذر تنفيذ الطلب. تحقق من البيانات والاتصال.' : 'Could not complete the request. Check the data and connection.';
};

function localTime(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function AcademicCourseAssignments({ offeringId, offeringStatus }: { offeringId: string; offeringStatus: string }) {
  const { isAr } = useTranslation();
  const t = (ar: string, en: string) => isAr ? ar : en;
  const [section, setSection] = useState<AcademicSection | null>(null);
  const [capacity, setCapacity] = useState('30');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const prepare = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try { setSection(await operations.ensureDefaultSection(offeringId, Number(capacity))); }
    catch (cause) { setError(errorText(cause, isAr)); }
    finally { setBusy(false); }
  };
  return <section className="space-y-4 rounded-xl border border-[#DCE3EB] bg-white p-4">
    <h3 className="flex items-center gap-2 text-base font-bold"><Users size={20} aria-hidden="true"/>{t('إسناد المدرسين وتسجيل الطلاب', 'Teacher assignment and student enrollment')}</h3>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {section ? <AssignmentEditor key={section.id} initial={section} offeringStatus={offeringStatus} /> :
      <form onSubmit={prepare} className="space-y-3">
        <p className="text-[#607086]">{t('يستخدم النظام المجموعة الموجودة إن وجدت. تُنشأ مجموعة داخلية فقط عند الحاجة، دون فتح التسجيل تلقائيًا.', 'Existing teaching groups are reused. An internal group is created only if needed; enrollment is not opened automatically.')}</p>
        <label className="block">{t('السعة عند الإنشاء لأول مرة', 'Initial capacity for new courses')}<input className={field} type="number" min={1} max={10000} required value={capacity} onChange={e => setCapacity(e.target.value)} /></label>
        <button className={primary} disabled={busy}>{busy ? t('جارٍ التحميل…', 'Loading…') : t('بدء إدارة المقرر', 'Manage this course')}</button>
      </form>}
  </section>;
}

function AssignmentEditor({ initial, offeringStatus }: { initial: AcademicSection; offeringStatus: string }) {
  const { isAr } = useTranslation();
  const t = (ar: string, en: string) => isAr ? ar : en;
  const [section, setSection] = useState(initial);
  const [opens, setOpens] = useState(localTime(initial.enrollmentOpensAt));
  const [closes, setCloses] = useState(localTime(initial.enrollmentClosesAt));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [teacher, setTeacher] = useState<AcademicAssignmentCandidate | null>(null);
  const [students, setStudents] = useState<AcademicAssignmentCandidate[]>([]);
  const [email, setEmail] = useState('');
  const [revision, setRevision] = useState(0);
  const loadTeachers = useCallback((signal: AbortSignal) => operations.listTeachers(initial.id, { page: 1, pageSize: 100 }, signal), [initial.id]);
  const [studentPage, setStudentPage] = useState(1);
  const loadStudents = useCallback((signal: AbortSignal) => operations.listStudents(initial.id, { page: studentPage, pageSize: 20 }, signal), [initial.id, studentPage]);
  const teachers = useAcademicReference(loadTeachers);
  const enrolled = useAcademicReference(loadStudents);
  const refresh = async () => {
    teachers.retry(); enrolled.retry(); setRevision(value => value + 1);
    setSection(await operations.getSection(initial.id));
  };
  const customerName = (c: AcademicAssignmentCandidate) => (isAr ? c.nameAr || c.nameEn : c.nameEn || c.nameAr);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setMessage(''); setError('');
    try { await action(); await refresh(); }
    catch (cause) { setError(errorText(cause, isAr)); }
    finally { setBusy(false); }
  };
  const activeTeachers = teachers.state.status === 'ready' ? teachers.state.data.data.filter(row => row.status === 'active') : [];
  const enrollmentOpen = section.status === 'open' && Boolean(section.enrollmentOpensAt && section.enrollmentClosesAt &&
    Date.now() >= Date.parse(section.enrollmentOpensAt) && Date.now() < Date.parse(section.enrollmentClosesAt));
  return <div className="space-y-4" aria-busy={busy}>
    <p>{t('السعة:', 'Capacity:')} {section.activeEnrollmentCount ?? '—'} / {section.capacity}</p>
    {error && <p className="rounded-lg bg-red-50 p-3 text-red-700" role="alert">{error}</p>}
    {message && <p className="rounded-lg bg-green-50 p-3 text-green-800" role="status">{message}</p>}
    {section.status !== 'open' && <div className="space-y-2">
      <p>{t('المقرر غير مفتوح للتسجيل حاليًا.', 'The course is not currently open for enrollment.')}</p>
      {offeringStatus === 'open' && section.term.status === 'active' ?
        <button className={button} disabled={busy} onClick={() => void run(async () => {
          await operations.openSection(section.id); setMessage(t('تم تفعيل المقرر.', 'Course enabled.'));
        })}>{t('تفعيل المقرر', 'Enable course')}</button> :
        <p>{t('فعّل الفصل وافتح الطرح أولًا.', 'Activate the term and open the offering first.')}</p>}
    </div>}
    <div className="space-y-3 border-t pt-3">
      <h4 className="flex items-center gap-2 font-bold"><GraduationCap size={19} aria-hidden="true"/>{t('المدرسون', 'Teachers')}</h4>
      <ReferenceMessage status={teachers.state.status} retry={teachers.retry}/>
      {teachers.state.status === 'ready' && !activeTeachers.length && <p>{t('لا يوجد مدرس مسند.', 'No assigned teachers.')}</p>}
      {activeTeachers.map(row => <div key={row.id} className="flex flex-wrap justify-between gap-2">
        <span>{isAr ? row.teacherNameAr || row.teacherNameEn : row.teacherNameEn || row.teacherNameAr}</span>
        <button className={button} disabled={busy} onClick={() => { if (!window.confirm(t('هل تؤكد إلغاء إسناد المدرس؟', 'Confirm removing the teacher assignment?'))) return; void run(async () => { await operations.unassignTeacher(section.id, row.teacherUserId); setMessage(t('أُلغي الإسناد.', 'Assignment removed.')); }); }}>{t('إلغاء الإسناد', 'Remove assignment')}</button>
      </div>)}
      <CandidatePicker offeringId={initial.courseOfferingId} kind="teacher" revision={revision} selected={teacher ? [teacher] : []} onChange={items => setTeacher(items.at(-1) ?? null)} disabled={busy}/>
      <button className={primary} disabled={busy || !teacher || section.status === 'closed'} onClick={() => void run(async () => {
        if (!teacher) return;
        await operations.assignTeacher(section.id, teacher.id); setTeacher(null); setMessage(t('تم إسناد المدرس.', 'Teacher assigned.'));
      })}><span className="inline-flex items-center gap-2"><UserPlus size={16} aria-hidden="true"/>{t('إسناد المدرس المختار', 'Assign selected teacher')}</span></button>
    </div>
    <div className="space-y-3 border-t pt-3">
      <h4 className="flex items-center gap-2 font-bold"><CalendarDays size={19} aria-hidden="true"/>{t('نافذة التسجيل', 'Enrollment window')}</h4>
      <button type="button" className={button} disabled={busy} onClick={() => { const now = new Date(); const end = new Date(now.getTime() + 7 * 86400000); setOpens(localTime(now.toISOString())); setCloses(localTime(end.toISOString())); }}>{t('اقتراح أسبوع من الآن', 'Suggest next 7 days')}</button>
      <p className="text-xs text-[#607086]">{t('يُسمح بالتسجيل خلال الفترة التي تحفظها هنا فقط. تفعيل المقرر لا يفتح نافذة جديدة تلقائيًا.', 'Enrollment is permitted only within the configured window. Enabling the course does not automatically create one.')}</p>
      <form className="space-y-2" onSubmit={e => {
        e.preventDefault();
        void run(async () => {
          await operations.updateSection(section.id, { enrollmentOpensAt: new Date(opens).toISOString(), enrollmentClosesAt: new Date(closes).toISOString() });
          setMessage(t('حُفظت أوقات التسجيل.', 'Enrollment dates saved.'));
        });
      }}>
        <label>{t('بداية التسجيل', 'Opens')}<input className={field} type="datetime-local" required value={opens} onChange={e => setOpens(e.target.value)}/></label>
        <label>{t('نهاية التسجيل', 'Closes')}<input className={field} type="datetime-local" required value={closes} onChange={e => setCloses(e.target.value)}/></label>
        <button className={button} disabled={busy || !opens || !closes || opens >= closes}>{t('حفظ فترة التسجيل', 'Save enrollment window')}</button>
      </form>
    </div>
    <div className="space-y-3 border-t pt-3">
      <h4 className="flex items-center gap-2 font-bold"><Users size={19} aria-hidden="true"/>{t('الطلاب المسجلون', 'Enrolled students')}</h4>
      <ReferenceMessage status={enrolled.state.status} retry={enrolled.retry}/>
      {enrolled.state.status === 'ready' && <>
        {!enrolled.state.data.data.length && <p>{t('لا يوجد طلاب مسجلون.', 'No enrolled students.')}</p>}
        {enrolled.state.data.data.map(row => <div key={row.enrollmentId} className="flex flex-wrap justify-between gap-2">
          <span>{isAr ? row.nameAr || row.nameEn : row.nameEn || row.nameAr}</span>
          <button className={button} disabled={busy} onClick={() => { if (!window.confirm(t('هل تؤكد إلغاء تسجيل الطالب؟', 'Confirm cancelling student enrollment?'))) return; void run(async () => { await operations.adminCancelEnrollment(row.enrollmentId); setMessage(t('أُلغي التسجيل.', 'Enrollment cancelled.')); }); }}>{t('إلغاء التسجيل', 'Cancel enrollment')}</button>
        </div>)}
        <ReferencePagination meta={enrolled.state.data.meta} setPage={setStudentPage}/>
      </>}
      <form className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3" onSubmit={event => {
        event.preventDefault();
        if (!email.trim() || busy || section.status !== 'open' || offeringStatus !== 'open' || section.term.status !== 'active') return;
        void run(async () => {
          await operations.adminEnrollStudentByEmail(section.id, email.trim());
          setEmail('');
          setMessage(t('تم تسجيل الطالب مباشرة.', 'Student enrolled directly.'));
        });
      }}>
        <h5 className="flex items-center gap-2 font-bold"><UserPlus size={18} aria-hidden="true"/>{t('تسجيل طالب بالبريد', 'Enroll student by email')}</h5>
        <label className="block space-y-1 text-sm">{t('البريد الإلكتروني للطالب', 'Student email')}
          <input className={field} type="email" dir="ltr" autoComplete="off" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} placeholder="student@example.edu"/>
        </label>
        <p className="text-xs text-[#607086]">{t('يُسجل الحساب الطلابي النشط والمتحقق مباشرة في هذا المقرر. لا يُنشئ حسابًا جديدًا ولا يفتح التسجيل العام.', 'Enrolls an existing active verified student directly. Does not create an account or open public registration.')}</p>
        {section.status !== 'open' || offeringStatus !== 'open' || section.term.status !== 'active' ? <p className="text-sm text-amber-700">{t('فعّل المقرر والفصل أولًا.', 'Enable the course and active term first.')}</p> : null}
        <button type="submit" className={primary} disabled={busy || !email.trim() || section.status !== 'open' || offeringStatus !== 'open' || section.term.status !== 'active'}>{t('تسجيل الطالب الآن', 'Enroll student now')}</button>
      </form>
      <CandidatePicker offeringId={initial.courseOfferingId} kind="student" revision={revision} selected={students} onChange={setStudents} disabled={busy}/>
      <p>{t('المحددون:', 'Selected:')} {students.length} / 100</p>
      {!enrollmentOpen && <p className="text-amber-700">{t('فعّل المقرر واضبط نافذة التسجيل قبل إضافة الطلاب.', 'Enable the course and configure an active enrollment window before adding students.')}</p>}
      <button className={primary} disabled={busy || !students.length || !enrollmentOpen} onClick={() => void run(async () => {
        let successes = 0;
        const failures: AcademicAssignmentCandidate[] = [];
        const errors: string[] = [];
        // Each enrollment retains the original atomic capacity and duplicate checks.
        for (const student of students) {
          try { await operations.adminEnrollStudent(section.id, student.id); successes++; }
          catch (cause) { failures.push(student); errors.push(customerName(student) + ': ' + errorText(cause, isAr)); }
        }
        setStudents(failures);
        setMessage(t('تم تسجيل ', 'Enrolled ') + successes + t(' من ', ' of ') + students.length);
        if (errors.length) setError(errors.join('؛ '));
      })}><span className="inline-flex items-center gap-2"><Check size={16} aria-hidden="true"/>{t('تسجيل الطلاب المحددين', 'Enroll selected students')}</span></button>
    </div>
  </div>;
}

function CandidatePicker({ offeringId, kind, revision, selected, onChange, disabled }: {
  offeringId: string; kind: 'teacher' | 'student'; revision: number; selected: AcademicAssignmentCandidate[];
  onChange: (items: AcademicAssignmentCandidate[]) => void; disabled: boolean;
}) {
  const { isAr } = useTranslation();
  const t = (ar: string, en: string) => isAr ? ar : en;
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const load = useCallback((signal: AbortSignal) => operations.listCandidates(offeringId, kind, { search, page, pageSize: 20 }, signal), [offeringId, kind, search, page, revision]);
  const { state, retry } = useAcademicReference(load);
  return <div className="space-y-2 rounded-lg border p-3">
    <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); setPage(1); setSearch(draft); retry(); }}>
      <input aria-label={kind === 'teacher' ? t('البحث عن مدرس', 'Find teacher') : t('البحث عن طالب', 'Find student')} className={field} value={draft} maxLength={100} onChange={e => setDraft(e.target.value)} placeholder={t('ابحث باسم الشخص', 'Search by name')}/>
      <button className={button} disabled={disabled}><span className="inline-flex items-center gap-2"><Search size={16} aria-hidden="true"/>{t('بحث', 'Search')}</span></button>
    </form>
    <ReferenceMessage status={state.status} retry={retry}/>
    {state.status === 'ready' && <>
      {!state.data.data.length && <p>{t('لا توجد أسماء جديدة مطابقة. تحقق من الدور والقسم والبرنامج الأكاديمي، أو راجع المسندين أعلاه.', 'No matching new names. Check role, scope, academic placement, or the assigned list above.')}</p>}
      {state.data.data.map(row => {
        const checked = selected.some(item => item.id === row.id);
        return <label key={row.id} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 cursor-pointer">
          <input type={kind === 'teacher' ? 'radio' : 'checkbox'} name={kind + '-candidate'} checked={checked} disabled={disabled || (kind === 'student' && !checked && selected.length >= 100)} onChange={() => {
            if (kind === 'teacher') onChange([row]);
            else if (checked) onChange(selected.filter(item => item.id !== row.id));
            else if (selected.length < 100) onChange([...selected, row]);
          }}/>
          <span className="min-w-0 break-words font-semibold">{isAr ? row.nameAr || row.nameEn : row.nameEn || row.nameAr}
            {row.nameAr && row.nameEn && row.nameAr !== row.nameEn && <span className="block text-xs font-normal text-[#607086]">{isAr ? row.nameEn : row.nameAr}</span>}
            <span className="block text-xs font-normal text-[#607086]">{t('مرجع الحساب:', 'Account reference:')} {row.id.slice(-8)}</span>
          </span>
        </label>;
      })}
      <ReferencePagination meta={state.data.meta} setPage={setPage}/>
    </>}
  </div>;
}
