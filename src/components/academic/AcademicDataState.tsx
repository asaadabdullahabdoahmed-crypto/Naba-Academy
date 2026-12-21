import React from 'react';
import { AlertCircle, LoaderCircle, RefreshCw, ShieldAlert } from 'lucide-react';
import { ApiError } from '../../services/apiClient';
import type { Locale } from '../../i18n/dictionaries';

export type AcademicDataState =
  | 'loading'
  | 'ready'
  | 'error'
  | 'unauthenticated'
  | 'forbidden'
  | 'disabled';

export function getAcademicDataState(error: unknown): Exclude<AcademicDataState, 'loading' | 'ready'> {
  if (!(error instanceof ApiError)) return 'error';
  if (error.status === 401 || error.code === 'SESSION_REVOKED') return 'unauthenticated';
  if ([
    'ACADEMIC_OPERATIONS_DISABLED',
    'ASSESSMENTS_DISABLED',
    'ACADEMIC_WORKFLOWS_DISABLED',
    'COMPLETE_ACADEMIC_DISABLED',
  ].includes(error.code)) return 'disabled';
  if (error.status === 403) return 'forbidden';
  if (
    error.status === 503
    && /academic operations are disabled/i.test(error.message)
  ) return 'disabled';
  return 'error';
}

interface AcademicDataStateMessageProps {
  state: Exclude<AcademicDataState, 'ready'>;
  locale: Locale;
  resource: string;
  onRetry?: () => void;
}

export const AcademicDataStateMessage: React.FC<AcademicDataStateMessageProps> = ({
  state,
  locale,
  resource,
  onRetry,
}) => {
  const isAr = locale === 'ar';
  const messages = {
    loading: isAr ? `جارٍ تحميل ${resource}...` : `Loading ${resource}...`,
    error: isAr ? `تعذر تحميل ${resource}.` : `Could not load ${resource}.`,
    unauthenticated: isAr
      ? 'يلزم تسجيل الدخول لعرض هذه البيانات.'
      : 'A valid session is required to view this information.',
    forbidden: isAr
      ? 'ليست لديك صلاحية عرض هذه البيانات الأكاديمية.'
      : 'You are not authorized to view this academic information.',
    disabled: isAr
      ? 'هذه الميزة الأكاديمية غير مفعّلة في هذه البيئة.'
      : 'This academic feature is disabled in this environment.',
  };

  if (state === 'loading') {
    return (
      <p role="status" className="flex items-center gap-2 py-5 text-sm text-[#64748B]">
        <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />
        {messages[state]}
      </p>
    );
  }

  const isError = state === 'error';
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-5">
      <p
        role={isError ? 'alert' : 'status'}
        className="flex items-center gap-2 text-sm text-[#64748B]"
      >
        {state === 'forbidden' || state === 'unauthenticated' ? (
          <ShieldAlert size={17} aria-hidden="true" />
        ) : (
          <AlertCircle size={17} aria-hidden="true" />
        )}
        {messages[state]}
      </p>
      {isError && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-bold text-[#09294D] hover:bg-[#F1F5F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
        >
          <RefreshCw size={15} aria-hidden="true" />
          {isAr ? 'إعادة المحاولة' : 'Retry'}
        </button>
      )}
    </div>
  );
};
