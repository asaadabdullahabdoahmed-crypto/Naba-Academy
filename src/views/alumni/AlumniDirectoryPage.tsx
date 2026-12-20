import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase, Search, Users } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import type { AlumniDirectoryRecord } from '../../types';
import { getAlumniDirectory } from '../../services/remainingAcademicClient';

interface AlumniDirectoryPageProps {
  locale: Locale;
}

export const AlumniDirectoryPage: React.FC<AlumniDirectoryPageProps> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const [alumniList, setAlumniList] = useState<AlumniDirectoryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAlumniDirectory()
      .then((records) => {
        if (active) setAlumniList(records);
      })
      .catch(() => {
        if (active) setLoadError(t('views.alumni.alumniDirectory.directoryLoadFailed'));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const filtered = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase();
    if (!query) return alumniList;
    return alumniList.filter((alumnus) =>
      [
        alumnus.nameAr,
        alumnus.nameEn,
        alumnus.employer,
        alumnus.jobTitle,
        alumnus.employmentStatus,
      ]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLocaleLowerCase().includes(query)),
    );
  }, [alumniList, searchTerm]);

  return (
    <PortalPage
      title={t('views.alumni.alumniDirectory.globalAlumniDirectory')}
      subtitle={t('views.alumni.alumniDirectory.connectAndNetworkWithFellowGraduates')}
      breadcrumbs={[
        { label: isAr ? 'بوابة الخريجين' : 'Alumni Portal', path: `/${locale}/alumni/dashboard` },
        { label: t('views.alumni.alumniDirectory.directory') },
      ]}
      locale={locale}
    >
      <div className="space-y-6">
        <div className="relative w-full rounded-2xl border border-[#DCE3EB] bg-white p-4 shadow-xs">
          <Search
            className="absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#607086] start-7"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder={t('views.alumni.alumniDirectory.searchOptedInProfiles')}
            aria-label={t('views.alumni.alumniDirectory.searchOptedInProfiles')}
            className="w-full rounded-xl border border-[#DCE3EB] bg-[#EFF3F8] py-2 ps-9 pe-3 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#174F89]"
          />
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#DCE3EB] bg-white shadow-xs">
          {loadError ? (
            <p className="p-5 text-sm text-rose-700" role="alert">{loadError}</p>
          ) : isLoading ? (
            <p className="p-5 text-sm text-[#607086]" role="status">{t('common.loading')}</p>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-16 text-center">
              <Users size={26} className="mx-auto mb-3 text-[#082B50]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#102033]">
                {t('views.alumni.alumniDirectory.noOptedInProfiles')}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#DCE3EB]">
              {filtered.map((alumnus) => (
                <li
                  key={`${alumnus.nameEn}-${alumnus.employer ?? ''}`}
                  className="flex items-start gap-3 p-5"
                >
                  <Briefcase className="mt-0.5 shrink-0 text-[#082B50]" size={18} aria-hidden="true" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[#102033]">
                      {(isAr ? alumnus.nameAr : alumnus.nameEn) || alumnus.nameEn || alumnus.nameAr}
                    </h2>
                    {(alumnus.jobTitle || alumnus.employer) && (
                      <p className="mt-1 text-xs text-[#607086]">
                        {[alumnus.jobTitle, alumnus.employer].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {alumnus.employmentStatus && (
                      <p className="mt-1 text-xs text-[#607086]">
                        {t('views.alumni.alumniDirectory.employmentStatus')}: {alumnus.employmentStatus}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </PortalPage>
  );
};
