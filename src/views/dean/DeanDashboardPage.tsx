import { DeanDepartments } from '../../components/academic/DeanDepartments';
import { getDemoDisplayName } from '../../services/demoDisplayName';
import React, { useEffect, useState } from 'react';
import { Locale } from '../../i18n/dictionaries';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../services/apiClient';

interface College {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export const DeanDashboardPage: React.FC<{
  locale: Locale;
}> = ({ locale }) => {
  const isAr = locale === 'ar';
  const { user, logout } = useAuth();

  const [college, setCollege] = useState<College | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    apiClient.get<College | null>('/dean/college')
      .then(data => {
        if (!cancelled) setCollege(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, []);

  return (
    <main className="min-h-screen bg-slate-100 p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="rounded-xl bg-[#09294D] p-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm opacity-80">
                {isAr ? 'أكاديمية نبا' : 'Naba Academy'}
              </p>
              <h1 className="mt-2 text-2xl font-bold">
                {isAr ? 'بوابة عميد الكلية' : 'College Dean Portal'}
              </h1>
            </div>
            <button
              className="rounded-lg border border-white px-4 py-2"
              onClick={async () => {
                await logout();
                window.location.replace(`/${locale}/auth/login`);
              }}
            >
              {isAr ? 'تسجيل الخروج' : 'Sign out'}
            </button>
          </div>
        </header>

        <section className="rounded-xl border bg-white p-6">
          <h2 className="text-xl font-bold text-[#09294D]">
            {isAr ? 'مرحباً' : 'Welcome'}{' '}
            {getDemoDisplayName(user, isAr, 'college_dean')}
          </h2>
          <p className="mt-2 text-slate-500">
            {isAr ? 'الكلية المسندة إليك' : 'Your assigned college'}
          </p>

          {loading ? (
            <p role="status" className="mt-6">
              {isAr ? 'جاري تحميل البيانات...' : 'Loading...'}
            </p>
          ) : failed ? (
            <p role="alert" className="mt-6 text-red-700">
              {isAr ? 'تعذر تحميل بيانات الكلية' : 'Unable to load college'}
            </p>
          ) : college ? (
            <div className="mt-6 rounded-lg bg-slate-50 p-5">
              <h3 className="text-lg font-bold">
                {isAr ? college.nameAr : college.nameEn}
              </h3>
              <p className="mt-2 text-slate-500">{college.code}</p>
            </div>
          ) : (
            <p className="mt-6 text-amber-700">
              {isAr
                ? 'لم يتم إسناد كلية إلى حسابك بعد.'
                : 'No college has been assigned to your account.'}
            </p>
          )}
        </section>

        {college && !loading && !failed && (
          <DeanDepartments isAr={isAr} />
        )}
      </div>
    </main>
  );
};
