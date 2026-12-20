import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, GraduationCap, LoaderCircle, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/dictionaries';
import type { Locale } from '../../i18n/dictionaries';
import type { ProgramCatalogItem } from '../../contracts/academicCatalog';
import { academicCatalogClient } from '../../services/academicCatalogClient';
import { getAcademicDepartmentScopeIds } from '../../services/academicDepartmentScope';
import { ApiError } from '../../services/apiClient';

interface DepartmentProgramsPageProps {
  locale: Locale;
}

type LoadState = 'loading' | 'ready' | 'unavailable' | 'forbidden' | 'failed';
const PAGE_SIZE = 20;

export const DepartmentProgramsPage: React.FC<DepartmentProgramsPageProps> = ({ locale }) => {
  const { user } = useAuth();
  const { isAr } = useTranslation();
  const [departmentId, setDepartmentId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [programs, setPrograms] = useState<ProgramCatalogItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [state, setState] = useState<LoadState>('loading');
  const [retry, setRetry] = useState(0);
  const departmentIds = useMemo(() => getAcademicDepartmentScopeIds(user?.roles), [user?.roles]);
  const text = (en: string, ar: string) => isAr ? ar : en;

  useEffect(() => {
    setDepartmentId((current) =>
      departmentIds.includes(current)
        ? current
        : departmentIds.length === 1
          ? departmentIds[0]
          : '',
    );
  }, [departmentIds]);

  useEffect(() => {
    if (import.meta.env.VITE_ACADEMIC_CATALOG_READS_ENABLED !== 'true') {
      setPrograms([]);
      setTotalPages(0);
      setState('unavailable');
      return;
    }
    if (!departmentId) {
      setPrograms([]);
      setTotalPages(0);
      setState('ready');
      return;
    }

    const controller = new AbortController();
    setState('loading');
    academicCatalogClient
      .listPrograms(
        departmentId,
        { page, pageSize: PAGE_SIZE, search: search.trim() || undefined },
        controller.signal,
      )
      .then((result) => {
        if (controller.signal.aborted) return;
        setPrograms(result.data);
        setTotalPages(result.meta.totalPages);
        setState('ready');
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setPrograms([]);
        setTotalPages(0);
        setState(
          cause instanceof ApiError && cause.status === 503
            ? 'unavailable'
            : cause instanceof ApiError && cause.status === 403
              ? 'forbidden'
              : 'failed',
        );
      });
    return () => controller.abort();
  }, [departmentId, page, retry, search]);

  const stateMessage: Record<LoadState, string> = {
    loading: text('Loading department programs…', 'جارٍ تحميل برامج القسم…'),
    ready: '',
    unavailable: text(
      'Academic catalog reads are disabled or unavailable in this environment. No sample program records are shown.',
      'قراءة الدليل الأكاديمي غير مفعّلة أو غير متاحة في هذه البيئة. لا تُعرض سجلات برامج تجريبية.',
    ),
    forbidden: text('Your account is not authorized to view these program records.', 'حسابك غير مخول لعرض سجلات هذه البرامج.'),
    failed: text('The program records could not be loaded. Retry when the academic service is available.', 'تعذر تحميل سجلات البرامج. أعد المحاولة عند توفر الخدمة الأكاديمية.'),
  };

  return (
    <PortalPage
      title={text('Department Academic Programs', 'البرامج الأكاديمية للقسم')}
      subtitle={text(
        'Program names and status are read from the academic catalog. Study-plan details are not part of the current catalog API.',
        'تُقرأ أسماء البرامج وحالتها من الدليل الأكاديمي. تفاصيل الخطط الدراسية غير متاحة ضمن واجهة الدليل الحالية.',
      )}
      breadcrumbs={[
        { label: text('Department Portal', 'بوابة رئيس القسم'), path: `/${locale}/department/dashboard` },
        { label: text('Programs', 'البرامج الأكاديمية') },
      ]}
      locale={locale}
    >
      <div className="space-y-5">
        {departmentIds.length > 1 && (
          <label className="block max-w-xl text-sm font-semibold text-[#102033]">
            {text('Assigned department', 'القسم المسند')}
            <select
              aria-label={text('Assigned department', 'القسم المسند')}
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
                setPage(1);
              }}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#DCE3EB] bg-white px-3 py-2"
            >
              <option value="">{text('Select an assigned department', 'اختر قسماً مسنداً')}</option>
              {departmentIds.map((id) => <option key={id} value={id}>{id}</option>)}
            </select>
          </label>
        )}

        {departmentIds.length === 0 && (
          <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {text(
              'No active department-scoped role assignment was returned for your account.',
              'لم يُعثر على إسناد دور نشط مرتبط بقسم لحسابك.',
            )}
          </p>
        )}

        <div className="relative max-w-xl">
          <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#607086]" aria-hidden="true" />
          <input
            type="search"
            aria-label={text('Search programs', 'البحث في البرامج')}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={text('Search by program code or name', 'البحث برمز البرنامج أو اسمه')}
            className="min-h-11 w-full rounded-xl border border-[#DCE3EB] bg-white py-2 ps-9 pe-3 text-sm"
          />
        </div>

        {state !== 'ready' ? (
          <div
            role={state === 'loading' ? 'status' : 'alert'}
            className="flex items-start gap-3 rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#475569]"
          >
            {state === 'loading' ? <LoaderCircle size={18} className="animate-spin" /> : <AlertCircle size={18} />}
            <span>{stateMessage[state]}</span>
            {state !== 'loading' && (
              <button type="button" className="ms-auto font-bold underline" onClick={() => setRetry((value) => value + 1)}>
                {text('Retry', 'إعادة المحاولة')}
              </button>
            )}
          </div>
        ) : !departmentId ? (
          <p role="status" className="rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#64748B]">
            {text('Select an assigned department to load its program records.', 'اختر القسم المسند إليك لتحميل سجلات برامجه.')}
          </p>
        ) : programs.length === 0 ? (
          <p role="status" className="rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#64748B]">
            {text('No program records were returned for this department and search.', 'لم تُرجع الخدمة سجلات برامج لهذا القسم والبحث.')}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {programs.map((program) => (
              <article key={program.id} className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-[#DCE3EB] bg-white p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#082B50]">{program.code}</span>
                    <span className="rounded-full bg-[#EFF3F8] px-2 py-1 text-xs text-[#475569]">
                      {program.status === 'active' ? text('Active', 'نشط') : text('Inactive', 'غير نشط')}
                    </span>
                  </div>
                  <h2 className="mt-3 break-words font-bold text-[#102033]">{isAr ? program.nameAr : program.nameEn}</h2>
                  <p className="mt-2 text-sm text-[#64748B]">
                    {isAr ? program.credentialLevel.nameAr : program.credentialLevel.nameEn}
                  </p>
                </div>
                <Link
                  to={`/${locale}/department/programs/${encodeURIComponent(program.id)}`}
                  className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-[#174F89] underline underline-offset-4"
                >
                  <GraduationCap size={16} aria-hidden="true" />
                  {text('View program details', 'عرض تفاصيل البرنامج')}
                </Link>
              </article>
            ))}
          </div>
        )}

        {state === 'ready' && totalPages > 1 && (
          <nav aria-label={text('Program pages', 'صفحات البرامج')} className="flex items-center justify-between gap-3">
            <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#DCE3EB] px-3 text-sm disabled:opacity-50">
              <ChevronLeft size={16} aria-hidden="true" />{text('Previous', 'السابق')}
            </button>
            <span aria-live="polite" className="text-sm text-[#64748B]">
              {text(`Page ${page} of ${totalPages}`, `الصفحة ${page} من ${totalPages}`)}
            </span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#DCE3EB] px-3 text-sm disabled:opacity-50">
              {text('Next', 'التالي')}<ChevronRight size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
    </PortalPage>
  );
};
