import React, { FormEvent, useEffect, useState } from 'react';
import { Briefcase, User } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { getAlumniProfile, updateAlumniProfile } from '../../services/remainingAcademicClient';

interface AlumniProfilePageProps {
  locale: Locale;
}

interface ProfileForm {
  nameAr: string;
  nameEn: string;
  email: string;
  directoryVisible: boolean;
  employmentStatus: string;
  employer: string;
  jobTitle: string;
  linkedinUrl: string;
}

const EMPTY_PROFILE: ProfileForm = {
  nameAr: '',
  nameEn: '',
  email: '',
  directoryVisible: false,
  employmentStatus: '',
  employer: '',
  jobTitle: '',
  linkedinUrl: '',
};

export const AlumniProfilePage: React.FC<AlumniProfilePageProps> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const { toast } = useToast();
  const [profile, setProfile] = useState<ProfileForm>(EMPTY_PROFILE);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAlumniProfile()
      .then((result) => {
        if (active) {
          setProfile({
            nameAr: result.nameAr,
            nameEn: result.nameEn,
            email: result.email,
            directoryVisible: result.directoryVisible,
            employmentStatus: result.employmentStatus ?? '',
            employer: result.employer ?? '',
            jobTitle: result.jobTitle ?? '',
            linkedinUrl: result.linkedinUrl ?? '',
          });
        }
      })
      .catch(() => {
        if (active) setLoadError(t('views.alumni.alumniProfile.profileLoadFailed'));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      await updateAlumniProfile({
        directoryVisible: profile.directoryVisible,
        employmentStatus: profile.employmentStatus.trim(),
        employer: profile.employer.trim(),
        jobTitle: profile.jobTitle.trim(),
        linkedinUrl: profile.linkedinUrl.trim(),
      });
      toast.success(t('views.alumni.alumniProfile.profileSaved'));
    } catch {
      toast.error(t('views.alumni.alumniProfile.profileSaveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const updateField = (field: keyof ProfileForm, value: string | boolean) => {
    setProfile((current) => ({ ...current, [field]: value }));
  };

  const fieldClassName =
    'w-full rounded-lg border border-[#DCE3EB] bg-white px-3 py-2 text-sm text-[#102033] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#174F89]';

  return (
    <PortalPage
      title={t('views.alumni.alumniProfile.title')}
      subtitle={t('views.alumni.alumniProfile.subtitle')}
      breadcrumbs={[
        { label: isAr ? 'بوابة الخريجين' : 'Alumni Portal', path: `/${locale}/alumni/dashboard` },
        { label: t('views.alumni.alumniProfile.profile') },
      ]}
      locale={locale}
    >
      {loadError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">
          {loadError}
        </p>
      ) : isLoading ? (
        <p className="p-4 text-sm text-[#607086]" role="status">{t('common.loading')}</p>
      ) : (
        <form onSubmit={submit} className="mx-auto max-w-3xl space-y-6">
          <section className="rounded-2xl border border-[#DCE3EB] bg-white p-6 shadow-xs">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-[#102033]">
              <User size={17} aria-hidden="true" />
              {t('views.alumni.alumniProfile.identity')}
            </h2>
            <p className="text-sm font-semibold text-[#102033]">
              {(isAr ? profile.nameAr : profile.nameEn) || profile.nameEn || profile.nameAr}
            </p>
            <p className="mt-1 text-xs text-[#607086]">
              {t('views.alumni.alumniProfile.email')}: {profile.email}
            </p>
          </section>

          <section className="space-y-4 rounded-2xl border border-[#DCE3EB] bg-white p-6 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#102033]">
              <Briefcase size={17} aria-hidden="true" />
              {t('views.alumni.alumniProfile.alumniProfessionalProfile')}
            </h2>
            <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
              <span>{t('views.alumni.alumniProfile.employmentStatus')}</span>
              <input
                value={profile.employmentStatus}
                onChange={(event) => updateField('employmentStatus', event.target.value)}
                maxLength={32}
                className={fieldClassName}
              />
            </label>
            <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
              <span>{t('views.alumni.alumniProfile.employer')}</span>
              <input
                value={profile.employer}
                onChange={(event) => updateField('employer', event.target.value)}
                maxLength={255}
                className={fieldClassName}
              />
            </label>
            <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
              <span>{t('views.alumni.alumniProfile.jobTitle')}</span>
              <input
                value={profile.jobTitle}
                onChange={(event) => updateField('jobTitle', event.target.value)}
                maxLength={255}
                className={fieldClassName}
              />
            </label>
            <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
              <span>{t('views.alumni.alumniProfile.linkedinUrl')}</span>
              <input
                type="url"
                value={profile.linkedinUrl}
                onChange={(event) => updateField('linkedinUrl', event.target.value)}
                maxLength={500}
                className={fieldClassName}
              />
            </label>
            <label className="flex items-start gap-2 text-sm text-[#334155]">
              <input
                type="checkbox"
                checked={profile.directoryVisible}
                onChange={(event) => updateField('directoryVisible', event.target.checked)}
                className="mt-0.5"
              />
              <span>{t('views.alumni.alumniProfile.directoryVisibility')}</span>
            </label>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-[#082B50] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-60"
            >
              {isSaving
                ? t('views.alumni.alumniProfile.savingProfile')
                : t('views.alumni.alumniProfile.saveProfile')}
            </button>
          </section>
        </form>
      )}
    </PortalPage>
  );
};
