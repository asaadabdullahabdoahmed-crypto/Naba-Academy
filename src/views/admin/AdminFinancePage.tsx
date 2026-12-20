import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, CreditCard, Receipt } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useToast } from '../../components/ui/toast';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import {
  listAdministrationFinanceEntries,
  postFinanceEntry,
} from '../../services/completeAcademicClient';

interface AdminFinancePageProps {
  locale: Locale;
}

type FinanceEntry = Awaited<ReturnType<typeof listAdministrationFinanceEntries>>[number];
type FinanceEntryType = 'charge' | 'payment' | 'adjustment' | 'waiver';

export const AdminFinancePage: React.FC<AdminFinancePageProps> = ({ locale }) => {
  const { t, formatDate } = useTranslation();
  const { toast } = useToast();
  const [entries, setEntries] = useState<FinanceEntry[]>([]);
  const [studentUserId, setStudentUserId] = useState('');
  const [entryType, setEntryType] = useState<FinanceEntryType>('charge');
  const [amountMinor, setAmountMinor] = useState('');
  const [currency, setCurrency] = useState('SAR');
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const refreshEntries = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setEntries(await listAdministrationFinanceEntries());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load finance ledger entries.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshEntries();
  }, [refreshEntries, retryKey]);

  const submitEntry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedAmount = Number(amountMinor);
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount === 0) {
      toast.error(t('views.admin.adminFinance.invalidAmount'));
      return;
    }
    setIsSaving(true);
    try {
      await postFinanceEntry({
        studentUserId: studentUserId.trim(),
        entryType,
        amountMinor: parsedAmount,
        currency: currency.trim().toUpperCase(),
        description: description.trim(),
        reference: reference.trim() || undefined,
      });
      setStudentUserId('');
      setAmountMinor('');
      setDescription('');
      setReference('');
      toast.success(t('views.admin.adminFinance.entryPosted'));
      setRetryKey((value) => value + 1);
    } catch (cause) {
      toast.error(t('views.admin.adminFinance.entryPostFailed'), {
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const inputClassName = 'w-full rounded-lg border border-[#DCE3EB] bg-white px-3 py-2 text-sm text-[#102033] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#174F89]';

  return (
    <PortalPage
      title={t('views.admin.adminFinance.title')}
      subtitle={t('views.admin.adminFinance.subtitle')}
      breadcrumbs={[
        { label: t('views.admin.adminFinance.adminPortal'), path: `/${locale}/admin/dashboard` },
        { label: t('views.admin.adminFinance.finance') },
      ]}
      locale={locale}
    >
      <div className="space-y-6">
        <form onSubmit={submitEntry} className="grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminFinance.studentUserId')}</span>
            <input required value={studentUserId} onChange={(event) => setStudentUserId(event.target.value)} className={inputClassName} />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminFinance.entryType')}</span>
            <select value={entryType} onChange={(event) => setEntryType(event.target.value as FinanceEntryType)} className={inputClassName}>
              {(['charge', 'payment', 'adjustment', 'waiver'] as const).map((type) => <option key={type} value={type}>{t(`views.admin.adminFinance.${type}`)}</option>)}
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminFinance.amountMinor')}</span>
            <input required type="number" step="1" value={amountMinor} onChange={(event) => setAmountMinor(event.target.value)} className={inputClassName} />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminFinance.currency')}</span>
            <input required maxLength={3} value={currency} onChange={(event) => setCurrency(event.target.value)} className={inputClassName} />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminFinance.description')}</span>
            <input required maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} className={inputClassName} />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
            <span>{t('views.admin.adminFinance.reference')}</span>
            <input maxLength={128} value={reference} onChange={(event) => setReference(event.target.value)} className={inputClassName} />
          </label>
          <button type="submit" disabled={isSaving} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#082B50] px-4 py-2 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2 lg:col-span-3 lg:justify-self-start">
            <CreditCard size={15} aria-hidden="true" />
            {isSaving ? t('views.admin.adminFinance.posting') : t('views.admin.adminFinance.postEntry')}
          </button>
        </form>

        <section className="overflow-hidden rounded-2xl border border-[#DCE3EB] bg-white shadow-xs">
          <div className="flex items-start gap-3 border-b border-[#DCE3EB] bg-[#EFF3F8] p-4 text-xs leading-5 text-[#607086]">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <p>{t('views.admin.adminFinance.gatewayNotice')}</p>
          </div>
          {error ? <div role="alert" className="p-5 text-sm text-rose-800">
            <p>{error}</p>
            <button type="button" onClick={() => setRetryKey((value) => value + 1)} className="mt-2 font-bold underline">{t('views.admin.adminFinance.retry')}</button>
          </div> : isLoading ? <p role="status" className="p-5 text-sm text-[#607086]">{t('common.loading')}</p> : entries.length === 0 ? (
            <div className="p-8 text-center">
              <Receipt size={26} className="mx-auto text-[#082B50]" />
              <p className="mt-3 text-sm text-[#607086]">{t('views.admin.adminFinance.noEntries')}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-start text-xs">
                <thead className="border-b border-[#DCE3EB] text-[#607086]">
                  <tr>
                    <th className="p-3">{t('views.admin.adminFinance.student')}</th>
                    <th className="p-3">{t('views.admin.adminFinance.entryType')}</th>
                    <th className="p-3">{t('views.admin.adminFinance.amount')}</th>
                    <th className="p-3">{t('views.admin.adminFinance.description')}</th>
                    <th className="p-3">{t('views.admin.adminFinance.reference')}</th>
                    <th className="p-3">{t('views.admin.adminFinance.postedAt')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1F5]">
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="p-3">{entry.studentEmail || entry.studentUserId}</td>
                      <td className="p-3">{t(`views.admin.adminFinance.${entry.entryType}`)}</td>
                      <td className="p-3 font-mono">{entry.amountMinor} {entry.currency}</td>
                      <td className="p-3">{entry.description}</td>
                      <td className="p-3">{entry.reference || '—'}</td>
                      <td className="p-3">{formatDate(entry.postedAt)}{entry.voidedAt ? ` · ${t('views.admin.adminFinance.voided')}` : ''}</td>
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
