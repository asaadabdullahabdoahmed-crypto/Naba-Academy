import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, FileCheck, Filter, Search } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { ConfirmationDialog } from '../../components/ui/dialog/ConfirmationDialog';
import { useToast } from '../../components/ui/toast';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { decideAdmission, listAdministrationAdmissions } from '../../services/completeAcademicClient';

interface AdminAdmissionsPageProps {
  locale: Locale;
}

type Admission = Awaited<ReturnType<typeof listAdministrationAdmissions>>[number];
type DecisionStatus = 'accepted' | 'rejected' | 'waitlisted';

export const AdminAdmissionsPage: React.FC<AdminAdmissionsPageProps> = ({ locale }) => {
  const { t, formatDate } = useTranslation();
  const { toast } = useToast();
  const [applications, setApplications] = useState<Admission[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [decisionById, setDecisionById] = useState<Record<string, DecisionStatus>>({});
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [pendingDecision, setPendingDecision] = useState<{ id: string; status: DecisionStatus } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);
    listAdministrationAdmissions()
      .then((result) => {
        if (active) setApplications(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load admission applications.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  const filtered = useMemo(() => applications.filter((application) => {
    const search = searchTerm.trim().toLowerCase();
    const matchSearch = !search || [
      application.id,
      application.email,
      application.programId || '',
    ].some((value) => value.toLowerCase().includes(search));
    const matchStatus = statusFilter === 'all' || application.status === statusFilter;
    return matchSearch && matchStatus;
  }), [applications, searchTerm, statusFilter]);

  const statusLabel = (status: Admission['status']) => {
    const labels: Record<Admission['status'], string> = {
      draft: t('views.admin.adminAdmissions.draft'),
      submitted: t('views.admin.adminAdmissions.submitted'),
      accepted: t('views.admin.adminAdmissions.accepted'),
      rejected: t('views.admin.adminAdmissions.rejected'),
      waitlisted: t('views.admin.adminAdmissions.waitlisted'),
    };
    return labels[status];
  };

  const recordDecision = async () => {
    if (!pendingDecision) return;
    setIsSaving(true);
    try {
      await decideAdmission(
        pendingDecision.id,
        pendingDecision.status,
        notesById[pendingDecision.id]?.trim() || undefined,
      );
      toast.success(t('views.admin.adminAdmissions.decisionSaved'));
      setPendingDecision(null);
      setRetryKey((value) => value + 1);
    } catch (cause) {
      toast.error(t('views.admin.adminAdmissions.decisionFailed'), {
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PortalPage
      title={t('views.admin.adminAdmissions.admissions')}
      subtitle={t('views.admin.adminAdmissions.subtitle')}
      breadcrumbs={[
        { label: t('views.admin.adminAdmissions.adminPortal'), path: `/${locale}/admin/dashboard` },
        { label: t('views.admin.adminAdmissions.admissions') },
      ]}
      locale={locale}
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 shadow-xs sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">{t('views.admin.adminAdmissions.search')}</span>
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#607086]" aria-hidden="true" />
            <input type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder={t('views.admin.adminAdmissions.search')} className="w-full rounded-xl border border-[#DCE3EB] bg-[#EFF3F8] py-2 ps-9 pe-3 text-xs focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#174F89]" />
          </label>
          <label className="flex items-center gap-2">
            <Filter size={14} className="text-[#607086]" aria-hidden="true" />
            <span className="sr-only">{t('views.admin.adminAdmissions.filterStatus')}</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-xl border border-[#DCE3EB] bg-[#EFF3F8] px-3 py-2 text-xs">
              <option value="all">{t('views.admin.adminAdmissions.allStatuses')}</option>
              {(['draft', 'submitted', 'accepted', 'rejected', 'waitlisted'] as const).map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
            </select>
          </label>
        </div>

        <section className="overflow-hidden rounded-2xl border border-[#DCE3EB] bg-white shadow-xs">
          {error ? <div role="alert" className="p-5 text-sm text-rose-800">
            <p>{error}</p>
            <button type="button" onClick={() => setRetryKey((value) => value + 1)} className="mt-3 font-bold underline">{t('views.admin.adminAdmissions.retry')}</button>
          </div> : isLoading ? <p role="status" className="p-5 text-sm text-[#607086]">{t('common.loading')}</p> : filtered.length === 0 ? (
            <div className="p-10 text-center">
              <FileCheck size={26} className="mx-auto text-[#082B50]" />
              <h2 className="mt-3 text-sm font-bold text-[#102033]">{t('views.admin.adminAdmissions.noApplications')}</h2>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-start text-xs">
                <thead className="border-b border-[#DCE3EB] bg-[#EFF3F8] text-[#607086]">
                  <tr>
                    <th className="p-3">{t('views.admin.adminAdmissions.appId')}</th>
                    <th className="p-3">{t('views.admin.adminAdmissions.applicant')}</th>
                    <th className="p-3">{t('views.admin.adminAdmissions.programId')}</th>
                    <th className="p-3">{t('views.admin.adminAdmissions.status')}</th>
                    <th className="p-3">{t('views.admin.adminAdmissions.submittedAt')}</th>
                    <th className="p-3">{t('views.admin.adminAdmissions.decision')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1F5]">
                  {filtered.map((application) => (
                    <tr key={application.id}>
                      <td className="max-w-40 break-all p-3 font-mono">{application.id}</td>
                      <td className="p-3">{application.email}</td>
                      <td className="max-w-40 break-all p-3 font-mono">{application.programId || '—'}</td>
                      <td className="p-3">{statusLabel(application.status)}</td>
                      <td className="p-3">{application.submittedAt ? formatDate(application.submittedAt) : '—'}</td>
                      <td className="min-w-64 p-3">
                        <div className="space-y-2">
                          <select
                            aria-label={t('views.admin.adminAdmissions.decision')}
                            value={decisionById[application.id] || 'accepted'}
                            onChange={(event) => setDecisionById((current) => ({ ...current, [application.id]: event.target.value as DecisionStatus }))}
                            className="w-full rounded-lg border border-[#DCE3EB] px-2 py-1.5"
                          >
                            {(['accepted', 'rejected', 'waitlisted'] as const).map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
                          </select>
                          <input
                            aria-label={t('views.admin.adminAdmissions.decisionNotes')}
                            maxLength={5000}
                            value={notesById[application.id] || ''}
                            onChange={(event) => setNotesById((current) => ({ ...current, [application.id]: event.target.value }))}
                            placeholder={t('views.admin.adminAdmissions.decisionNotes')}
                            className="w-full rounded-lg border border-[#DCE3EB] px-2 py-1.5"
                          />
                          <button
                            type="button"
                            disabled={isSaving || !application.programId}
                            title={!application.programId ? t('views.admin.adminAdmissions.programRequired') : undefined}
                            onClick={() => setPendingDecision({ id: application.id, status: decisionById[application.id] || 'accepted' })}
                            className="w-full rounded-lg bg-[#082B50] px-3 py-2 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                          >{t('views.admin.adminAdmissions.recordDecision')}</button>
                          {!application.programId && <p className="flex items-center gap-1 text-[10px] text-amber-800"><AlertCircle size={12} />{t('views.admin.adminAdmissions.programRequired')}</p>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <ConfirmationDialog
        isOpen={pendingDecision !== null}
        title={t('views.admin.adminAdmissions.confirmDecision')}
        description={t('views.admin.adminAdmissions.confirmDecisionDescription')}
        confirmLabel={t('views.admin.adminAdmissions.recordDecision')}
        variant="warning"
        isLoading={isSaving}
        onConfirm={recordDecision}
        onCancel={() => setPendingDecision(null)}
      />
    </PortalPage>
  );
};
