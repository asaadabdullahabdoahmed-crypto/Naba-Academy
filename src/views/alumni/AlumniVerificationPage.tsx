import React, { useState } from 'react';
import { Award, Search, ShieldCheck } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { verifyAcademicDocument } from '../../services/completeAcademicClient';

interface AlumniVerificationPageProps {
  locale: Locale;
  portalKey?: 'alumni' | 'admin';
}

interface VerifiedDocument {
  verificationCode: string;
  documentType: string;
  issuedAt: string | null;
  status: string;
}

export const AlumniVerificationPage: React.FC<AlumniVerificationPageProps> = ({ locale, portalKey = 'alumni' }) => {
  const { isAr } = useTranslation();
  const isAdmin = portalKey === 'admin';
  const [code, setCode] = useState('');
  const [result, setResult] = useState<VerifiedDocument | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim() || loading) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      setResult(await verifyAcademicDocument(code.trim()));
    } catch (cause) {
      setError(cause instanceof Error
        ? cause.message
        : (isAr ? 'تعذر التحقق من الوثيقة.' : 'Unable to verify this document.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <PortalPage
      title={isAr ? (isAdmin ? 'التحقق من الوثائق الأكاديمية' : 'التحقق الرقمي من الوثائق') : 'Academic Document Verification'}
      subtitle={isAr
        ? 'التحقق من رموز الوثائق التي صدرت رسمياً.'
        : 'Verify codes for documents that have been officially issued.'}
      breadcrumbs={[
        {
          label: isAr
            ? (isAdmin ? 'بوابة الإدارة' : 'بوابة الخريجين')
            : (isAdmin ? 'Administration Portal' : 'Alumni Portal'),
          path: `/${locale}/${isAdmin ? 'admin' : 'alumni'}/dashboard`,
        },
        { label: isAr ? 'التحقق من الوثائق' : 'Document Verification' },
      ]}
      locale={locale}
    >
      <div className="mx-auto max-w-3xl space-y-5">
        <form onSubmit={verify} className="flex flex-col gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 shadow-xs sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">{isAr ? 'رمز التحقق' : 'Document verification code'}</span>
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#607086]" />
            <input
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder={isAr ? 'أدخل رمز التحقق' : 'Enter verification code'}
              required
              className="min-h-11 w-full rounded-xl border border-[#DCE3EB] bg-[#EFF3F8] py-2 ps-9 pe-3 text-xs"
            />
          </label>
          <button type="submit" disabled={loading || !code.trim()} className="min-h-11 rounded-xl bg-[#082B50] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
            {loading ? (isAr ? 'جارٍ التحقق…' : 'Verifying…') : (isAr ? 'التحقق' : 'Verify')}
          </button>
        </form>

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>
        )}
        {result ? (
          <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs" role="status">
            <ShieldCheck size={26} className="mb-3 text-emerald-700" />
            <h2 className="text-sm font-bold text-[#102033]">{isAr ? 'تم التحقق من الوثيقة' : 'Document verified'}</h2>
            <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
              <div><dt className="font-semibold text-[#607086]">{isAr ? 'نوع الوثيقة' : 'Document type'}</dt><dd className="text-[#102033]">{result.documentType}</dd></div>
              <div><dt className="font-semibold text-[#607086]">{isAr ? 'الحالة' : 'Status'}</dt><dd className="text-[#102033]">{result.status}</dd></div>
              <div><dt className="font-semibold text-[#607086]">{isAr ? 'تاريخ الإصدار' : 'Issued at'}</dt><dd className="text-[#102033]">{result.issuedAt ? new Date(result.issuedAt).toLocaleString(isAr ? 'ar' : 'en') : '—'}</dd></div>
            </dl>
          </section>
        ) : !error && !loading ? (
          <section className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
            <Award size={28} className="mx-auto mb-3 text-[#082B50]" />
            <p className="text-xs leading-relaxed text-[#607086]">
              {isAr
                ? 'تُظهر الخدمة الوثائق التي تحمل رمزاً صحيحاً وحالة «صادرة» فقط.'
                : 'The service returns only documents with a valid code and “issued” status.'}
            </p>
          </section>
        ) : null}
      </div>
    </PortalPage>
  );
};
