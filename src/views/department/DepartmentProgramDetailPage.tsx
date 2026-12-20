import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, GraduationCap, LoaderCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PortalPage } from '../../components/scaffold/PortalPage';
import type { ProgramCatalogDetail } from '../../contracts/academicCatalog';
import { useTranslation } from '../../i18n/dictionaries';
import type { Locale } from '../../i18n/dictionaries';
import { academicCatalogClient } from '../../services/academicCatalogClient';
import { ApiError } from '../../services/apiClient';

interface DepartmentProgramDetailPageProps {
  locale: Locale;
}

type DetailState = 'loading' | 'ready' | 'unavailable' | 'forbidden' | 'failed';
export const DepartmentProgramDetailPage: React.FC<DepartmentProgramDetailPageProps> = ({ locale }) => {
  const { programId } = useParams<{ programId: string }>();
  const { isAr } = useTranslation();
  const [program, setProgram] = useState<ProgramCatalogDetail | null>(null);
  const [state, setState] = useState<DetailState>('loading');
  const [retry, setRetry] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;
  const ArrowIcon = isAr ? ArrowRight : ArrowLeft;

  useEffect(() => {
    if (import.meta.env.VITE_ACADEMIC_CATALOG_READS_ENABLED !== 'true') {
      setProgram(null);
      setState('unavailable');
      return;
    }
    if (!programId) {
      setProgram(null);
      setState('failed');
      return;
    }

    const controller = new AbortController();
    setState('loading');
    academicCatalogClient
      .getProgram(programId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setProgram(result);
        setState('ready');
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setProgram(null);
        setState(
          cause instanceof ApiError && cause.status === 503
            ? 'unavailable'
            : cause instanceof ApiError && cause.status === 403
              ? 'forbidden'
              : 'failed',
        );
      });
    return () => controller.abort();
  }, [programId, retry]);

  const stateMessage: Record<DetailState, string> = {
    loading: text('Loading program record…', 'جارٍ تحميل سجل البرنامج…'),
    ready: '',
    unavailable: text(
      'Academic catalog reads are disabled or unavailable in this environment. No sample program record is shown.',
      'قراءة الدليل الأكاديمي غير مفعّلة أو غير متاحة في هذه البيئة. لا يُعرض سجل برنامج تجريبي.',
    ),
    forbidden: text('Your account is not authorized to view this program record.', 'حسابك غير مخول لعرض سجل هذا البرنامج.'),
    failed: text('The program record could not be loaded. Check the identifier and retry.', 'تعذر تحميل سجل البرنامج. تحقق من المعرّف ثم أعد المحاولة.'),
  };

  return (
    <PortalPage
      title={text('Academic Program Details', 'تفاصيل البرنامج الأكاديمي')}
      subtitle={text('Verified program metadata returned by the academic catalog.', 'بيانات البرنامج الموثقة الواردة من الدليل الأكاديمي.')}
      breadcrumbs={[
        { label: text('Department Portal', 'بوابة رئيس القسم'), path: `/${locale}/department/dashboard` },
        { label: text('Programs', 'البرامج'), path: `/${locale}/department/programs` },
        { label: program?.code ?? programId ?? text('Program', 'البرنامج') },
      ]}
      locale={locale}
      actions={
        <Link to={`/${locale}/department/programs`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#DCE3EB] bg-white px-3 text-sm font-bold text-[#082B50]">
          <ArrowIcon size={15} aria-hidden="true" />
          {text('Back to programs', 'العودة إلى البرامج')}
        </Link>
      }
    >
      {state !== 'ready' ? (
        <div role={state === 'loading' ? 'status' : 'alert'} className="flex items-start gap-3 rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#475569]">
          {state === 'loading' ? <LoaderCircle size={18} className="animate-spin" /> : <AlertCircle size={18} />}
          <span>{stateMessage[state]}</span>
          {state !== 'loading' && (
            <button type="button" className="ms-auto font-bold underline" onClick={() => setRetry((value) => value + 1)}>
              {text('Retry', 'إعادة المحاولة')}
            </button>
          )}
        </div>
      ) : program ? (
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#DCE3EB] bg-white p-5 sm:p-7">
            <div className="flex items-start gap-3">
              <GraduationCap size={24} className="mt-1 shrink-0 text-[#082B50]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-mono text-sm font-bold text-[#174F89]">{program.code}</p>
                <h2 className="mt-1 break-words text-xl font-bold text-[#102033]">{isAr ? program.nameAr : program.nameEn}</h2>
                <p className="mt-2 text-sm text-[#64748B]">
                  {program.status === 'active' ? text('Active', 'نشط') : text('Inactive', 'غير نشط')}
                  {' · '}
                  {isAr ? program.credentialLevel.nameAr : program.credentialLevel.nameEn}
                </p>
              </div>
            </div>
            <dl className="mt-6 grid gap-4 border-t border-[#E2E8F0] pt-5 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">{text('Department', 'القسم')}</dt>
                <dd className="mt-1 text-sm font-bold text-[#102033]">{isAr ? program.department.nameAr : program.department.nameEn}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">{text('College', 'الكلية')}</dt>
                <dd className="mt-1 text-sm font-bold text-[#102033]">{isAr ? program.department.college.nameAr : program.department.college.nameEn}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">{text('University', 'الجامعة')}</dt>
                <dd className="mt-1 text-sm font-bold text-[#102033]">
                  {program.department.college.university
                    ? isAr ? program.department.college.university.nameAr : program.department.college.university.nameEn
                    : text('Not linked in the catalog', 'غير مرتبطة في الدليل')}
                </dd>
              </div>
            </dl>
          </section>
          <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            {text(
              'The current catalog API contains program metadata only; it has no study-plan revisions, course-by-term requirements, credit rules or learning-outcome matrix. Those require an approved institutional curriculum policy and data model.',
              'تتضمن واجهة الدليل الحالية بيانات البرنامج فقط؛ ولا تشمل إصدارات الخطة أو مقررات المستويات أو قواعد الساعات أو مصفوفة مخرجات التعلم. وتتطلب هذه العناصر سياسة مناهج ونموذج بيانات معتمدين مؤسسياً.',
            )}
          </p>
        </div>
      ) : null}
    </PortalPage>
  );
};
