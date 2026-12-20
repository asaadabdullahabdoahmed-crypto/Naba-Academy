import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Filter, History, Search } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { listAdministrationAuditEvents } from '../../services/completeAcademicClient';

interface AdminAuditLogsPageProps {
  locale: Locale;
}

type AuditEvent = Awaited<ReturnType<typeof listAdministrationAuditEvents>>[number];

export const AdminAuditLogsPage: React.FC<AdminAuditLogsPageProps> = ({ locale }) => {
  const { t, formatDate } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [logs, setLogs] = useState<AuditEvent[]>([]);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadingError(null);
    listAdministrationAuditEvents()
      .then((events) => {
        if (active) setLogs(events);
      })
      .catch((error: unknown) => {
        if (active) setLoadingError(error instanceof Error ? error.message : 'Unable to load audit events.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  const actions = useMemo(() => [...new Set(logs.map((log) => log.action))].sort(), [logs]);
  const filtered = logs.filter((log) => {
    const search = searchTerm.trim().toLowerCase();
    const searchable = [
      log.actorUserId,
      log.action,
      log.entityType,
      log.entityId || '',
      JSON.stringify(log.details) || '',
    ];
    const matchSearch = !search || searchable.some((value) => value.toLowerCase().includes(search));
    return matchSearch && (actionFilter === 'ALL' || log.action === actionFilter);
  });

  return (
    <PortalPage
      title={t('views.admin.adminAuditLogs.title')}
      subtitle={t('views.admin.adminAuditLogs.subtitle')}
      breadcrumbs={[
        { label: t('views.admin.adminAuditLogs.adminPortal'), path: `/${locale}/admin/dashboard` },
        { label: t('views.admin.adminAuditLogs.auditLogs') },
      ]}
      locale={locale}
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 shadow-xs sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">{t('views.admin.adminAuditLogs.search')}</span>
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#607086]" aria-hidden="true" />
            <input type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder={t('views.admin.adminAuditLogs.search')} className="w-full rounded-xl border border-[#DCE3EB] bg-[#EFF3F8] py-2 ps-9 pe-3 text-xs focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#174F89]" />
          </label>
          <label className="flex items-center gap-2">
            <Filter size={14} className="text-[#607086]" aria-hidden="true" />
            <span className="sr-only">{t('views.admin.adminAuditLogs.actionFilter')}</span>
            <select value={actionFilter} onChange={(event) => setActionFilter(event.target.value)} className="rounded-xl border border-[#DCE3EB] bg-[#EFF3F8] px-3 py-2 text-xs">
              <option value="ALL">{t('views.admin.adminAuditLogs.allActions')}</option>
              {actions.map((action) => <option key={action} value={action}>{action}</option>)}
            </select>
          </label>
        </div>

        <section className="overflow-hidden rounded-2xl border border-[#DCE3EB] bg-white shadow-xs">
          {loadingError ? <div role="alert" className="p-5 text-sm text-rose-800">
            <p>{loadingError}</p>
            <button type="button" onClick={() => setRetryKey((value) => value + 1)} className="mt-3 font-bold underline">{t('views.admin.adminAuditLogs.retry')}</button>
          </div> : isLoading ? <p role="status" className="p-5 text-sm text-[#607086]">{t('common.loading')}</p> : filtered.length === 0 ? (
            <div className="p-10 text-center">
              {logs.length ? <AlertCircle size={25} className="mx-auto text-[#607086]" /> : <History size={25} className="mx-auto text-[#082B50]" />}
              <h2 className="mt-3 text-sm font-bold text-[#102033]">{logs.length ? t('views.admin.adminAuditLogs.noMatches') : t('views.admin.adminAuditLogs.noEvents')}</h2>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-start text-xs">
                <thead className="border-b border-[#DCE3EB] bg-[#EFF3F8] text-[#607086]">
                  <tr>
                    <th className="p-3">{t('views.admin.adminAuditLogs.timestamp')}</th>
                    <th className="p-3">{t('views.admin.adminAuditLogs.actor')}</th>
                    <th className="p-3">{t('views.admin.adminAuditLogs.action')}</th>
                    <th className="p-3">{t('views.admin.adminAuditLogs.entity')}</th>
                    <th className="p-3">{t('views.admin.adminAuditLogs.details')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1F5]">
                  {filtered.map((log) => (
                    <tr key={log.id}>
                      <td className="p-3">{formatDate(log.occurredAt)}</td>
                      <td className="max-w-40 break-all p-3 font-mono">{log.actorUserId}</td>
                      <td className="p-3 font-mono font-bold text-[#082B50]">{log.action}</td>
                      <td className="max-w-48 break-all p-3">{log.entityType}{log.entityId ? ` · ${log.entityId}` : ''}</td>
                      <td className="max-w-80 break-all p-3 text-[#607086]">{JSON.stringify(log.details) || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </PortalPage>
  );
};
