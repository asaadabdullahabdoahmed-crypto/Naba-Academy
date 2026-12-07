import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Info } from 'lucide-react';
import { AuthCard } from '../../components/scaffold/AuthCard';
import { Locale } from '../../i18n/dictionaries';
import { useTranslation } from '../../i18n/useTranslation';
import { getPublicAdmissionStatus } from '../../services/completeAcademicClient';

interface ApplicationStatusPageProps {
  locale: Locale;
}

export const ApplicationStatusPage: React.FC<ApplicationStatusPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const [appId, setAppId] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(isAr ? 'جاري الاستعلام…' : 'Checking application status…');
    try {
      const result = await getPublicAdmissionStatus(appId.trim(), nationalId.trim());
      setStatusNotice(
        isAr
          ? `حالة الطلب: ${result.status}${result.decidedAt ? ' — تم البت في الطلب' : ''}`
          : `Application status: ${result.status}${result.decidedAt ? ' — decision recorded' : ''}`,
      );
    } catch {
      setStatusNotice(
        isAr
          ? 'تعذر العثور على الطلب بهذه البيانات. تحقق من الرقم المرجعي والهوية.'
          : 'Application not found with these details. Verify the reference ID and national ID.',
      );
    }
  };

  return (
    <AuthCard
      title={isAr ? 'متابعة حالة الطلب' : 'Application status'}
      subtitle={
        isAr
          ? 'متابعة مسار مراجعة طلب القبول الأكاديمي باستخدام الرقم المرجعي ورقم الهوية'
          : 'Track your admission application review status using your application reference ID'
      }
      locale={locale}
      footerSlot={
        <div>
          <Link to={`/${locale}/auth/login`} className="auth-text-link">
            {isAr ? 'العودة لتسجيل الدخول' : 'Back to Login'}
          </Link>
        </div>
      }
    >
      <form onSubmit={handleSearch} className="space-y-4 mb-6">
        <div>
          <label htmlFor="application-reference" className="auth-label">
            {isAr ? 'الرقم المرجعي للطلب' : 'Application Reference ID'}
          </label>
          <input
            type="text"
            id="application-reference"
            required
            value={appId}
            onChange={(e) => setAppId(e.target.value)}
            placeholder="xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx"
            className="auth-input"
          />
        </div>

        <div>
          <label htmlFor="application-national-id" className="auth-label">
            {isAr ? 'الهوية الوطنية / الإقامة' : 'National ID / Iqama'}
          </label>
          <input
            type="text"
            id="application-national-id"
            required
            value={nationalId}
            onChange={(e) => setNationalId(e.target.value)}
            placeholder="10XXXXXXXX"
            className="auth-input"
          />
        </div>

        <button
          type="submit"
          className="auth-submit"
        >
          <Search size={18} aria-hidden="true" />
          <span>{isAr ? 'استعلام عن الطلب' : 'Track Application'}</span>
        </button>
      </form>

      {statusNotice && (
        <div className="auth-notice" role="status" aria-live="polite">
          <Info size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p className="m-0">
            {statusNotice}
          </p>
        </div>
      )}
    </AuthCard>
  );
};
