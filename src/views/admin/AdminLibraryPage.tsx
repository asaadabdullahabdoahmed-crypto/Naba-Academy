import React, { FormEvent, useEffect, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useToast } from '../../components/ui/toast';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import {
  createAdminLibraryResource,
  listAdminLibraryResources,
} from '../../services/completeAcademicClient';

interface LibraryResource {
  id: string;
  titleAr: string;
  titleEn: string;
  resourceType: string;
  isbn: string | null;
  status: string;
}

export const AdminLibraryPage: React.FC<{ locale: Locale }> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const { toast } = useToast();
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [resourceType, setResourceType] = useState('book');
  const [isbn, setIsbn] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(false);
    listAdminLibraryResources(activeSearch)
      .then((result) => {
        if (active) setResources(result);
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSearch, retryKey]);

  const submitResource = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      await createAdminLibraryResource({
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim(),
        resourceType: resourceType.trim(),
        isbn: isbn.trim() || undefined,
      });
      setTitleAr('');
      setTitleEn('');
      setResourceType('book');
      setIsbn('');
      toast.success(t('views.admin.adminLibrary.resourceCreated'));
      setRetryKey((value) => value + 1);
    } catch {
      toast.error(t('views.admin.adminLibrary.resourceCreateFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const inputClassName =
    'w-full rounded-lg border border-[#DCE3EB] bg-white px-3 py-2 text-sm text-[#102033] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#174F89]';

  return (
    <PortalPage
      title={t('views.admin.adminLibrary.title')}
      subtitle={t('views.admin.adminLibrary.subtitle')}
      breadcrumbs={[
        { label: t('views.admin.adminAdmissions.adminPortal'), path: `/${locale}/admin/dashboard` },
        { label: t('views.admin.adminLibrary.title') },
      ]}
      locale={locale}
    >
      <div className="space-y-6">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setActiveSearch(search.trim());
          }}
          className="flex flex-col gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 shadow-xs sm:flex-row"
        >
          <label className="relative flex-1">
            <span className="sr-only">{t('views.admin.adminLibrary.search')}</span>
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#607086]" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('views.admin.adminLibrary.search')}
              className={`${inputClassName} ps-9`}
            />
          </label>
          <button type="submit" className="rounded-lg border border-[#DCE3EB] px-4 py-2 text-sm font-bold text-[#082B50]">
            {t('views.admin.adminLibrary.search')}
          </button>
        </form>

        <form
          onSubmit={submitResource}
          className="grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs sm:grid-cols-2"
        >
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminLibrary.titleArabic')}</span>
            <input required maxLength={255} value={titleAr} onChange={(event) => setTitleAr(event.target.value)} className={inputClassName} />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminLibrary.titleEnglish')}</span>
            <input required maxLength={255} value={titleEn} onChange={(event) => setTitleEn(event.target.value)} className={inputClassName} />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminLibrary.resourceType')}</span>
            <input required maxLength={32} value={resourceType} onChange={(event) => setResourceType(event.target.value)} className={inputClassName} />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminLibrary.isbn')}</span>
            <input maxLength={32} value={isbn} onChange={(event) => setIsbn(event.target.value)} className={inputClassName} />
          </label>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#082B50] px-4 py-2 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-60 sm:col-span-2 sm:justify-self-start"
          >
            <BookOpen size={15} aria-hidden="true" />
            {isSaving
              ? t('views.admin.adminLibrary.addingResource')
              : t('views.admin.adminLibrary.addResource')}
          </button>
        </form>

        <section className="overflow-hidden rounded-2xl border border-[#DCE3EB] bg-white shadow-xs">
          {loadError ? (
            <div className="p-5 text-sm text-rose-800" role="alert">
              <p>{t('views.admin.adminLibrary.resourcesLoadFailed')}</p>
              <button type="button" onClick={() => setRetryKey((value) => value + 1)} className="mt-2 font-bold underline">
                {t('views.admin.adminLibrary.retry')}
              </button>
            </div>
          ) : isLoading ? (
            <p className="p-5 text-sm text-[#607086]" role="status">{t('common.loading')}</p>
          ) : resources.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#607086]">
              {t('views.admin.adminLibrary.noResources')}
            </p>
          ) : (
            <ul className="divide-y divide-[#DCE3EB]">
              {resources.map((resource) => (
                <li key={resource.id} className="p-5">
                  <h2 className="text-sm font-bold text-[#102033]">
                    {(isAr ? resource.titleAr : resource.titleEn) || resource.titleEn || resource.titleAr}
                  </h2>
                  <p className="mt-1 text-xs text-[#607086]">
                    {resource.resourceType} · {t('views.admin.adminLibrary.status')}: {resource.status}
                    {resource.isbn ? ` · ISBN: ${resource.isbn}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PortalPage>
  );
};
