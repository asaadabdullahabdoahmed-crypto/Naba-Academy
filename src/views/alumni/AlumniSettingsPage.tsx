import React, { FormEvent, useEffect, useState } from 'react';
import { Shield, Save } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { getAlumniProfile, updateAlumniProfile } from '../../services/remainingAcademicClient';

interface AlumniSettingsPageProps {
  locale: Locale;
}

export const AlumniSettingsPage: React.FC<AlumniSettingsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [directoryVisible, setDirectoryVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAlumniProfile()
      .then((profile) => {
        if (active) setDirectoryVisible(profile.directoryVisible);
      })
      .catch(() => {
        if (active) setLoadError(isAr
          ? 'تعذر تحميل تفضيلات الخريج.'
          : 'Unable to load alumni preferences.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAr]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      await updateAlumniProfile({ directoryVisible });
      toast.success(isAr ? 'تم حفظ التفضيلات.' : 'Preferences saved.');
    } catch (error) {
      toast.error(error instanceof Error
        ? error.message
        : (isAr ? 'تعذر حفظ التفضيلات.' : 'Unable to save preferences.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PortalPage
      title={isAr ? 'إعدادات حساب الخريج' : 'Alumni Account Settings'}
      subtitle={
        isAr
          ? 'تفضيلات الحساب، إعدادات الخصوصية، وقنوات التواصل المعتمدة'
          : 'Account preferences, privacy configurations, and communication settings'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة الخريجين' : 'Alumni Portal', path: `/${locale}/alumni/dashboard` },
        { label: isAr ? 'الإعدادات' : 'Settings' },
      ]}
      locale={locale}
    >
      <div className="max-w-3xl mx-auto space-y-6">
        {loadError ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">
            {loadError}
          </p>
        ) : isLoading ? (
          <p className="p-4 text-sm text-[#607086]" role="status">
            {isAr ? 'جارٍ تحميل التفضيلات…' : 'Loading preferences…'}
          </p>
        ) : (
        <form onSubmit={submit} className="bg-white rounded-2xl border border-[#DCE3EB] p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#DCE3EB]">
            <div>
              <h3 className="text-sm font-bold text-[#102033]">
                {isAr ? 'تفضيلات الخصوصية وظهور الملف' : 'Privacy & Directory Visibility'}
              </h3>
              <p className="text-xs text-[#607086] mt-0.5">
                {isAr ? 'التحكم في ظهور بيانات الملف في دليل الخريجين' : 'Manage your profile visibility in the institutional directory'}
              </p>
            </div>
            <Shield size={20} className="text-[#082B50]" />
          </div>

          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-[#DCE3EB]">
              <div>
                <span className="font-bold text-[#102033] block">
                  {isAr ? 'إتاحة الملف المهني في دليل الخريجين' : 'Show Profile in Alumni Directory'}
                </span>
                <span className="text-[#607086] text-[11px]">
                  {isAr ? 'السماح للزملاء الخريجين بالاطلاع على المسمى والجهة' : 'Allow alumni peers to view professional title and employer'}
                </span>
              </div>
              <input
                type="checkbox"
                aria-label={isAr ? 'إتاحة الملف في دليل الخريجين' : 'Show profile in alumni directory'}
                checked={directoryVisible}
                onChange={(event) => setDirectoryVisible(event.target.checked)}
                className="rounded text-[#082B50] w-4 h-4"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#DCE3EB] flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#082B50] text-white rounded-lg text-xs font-bold disabled:opacity-60"
            >
              <Save size={14} />
              <span>{isSaving ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'حفظ التفضيلات' : 'Save Preferences')}</span>
            </button>
          </div>
        </form>
        )}
      </div>
    </PortalPage>
  );
};
