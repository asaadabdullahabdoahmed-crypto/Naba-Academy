import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import { Filter, Headphones, Search } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useToast } from '../../components/ui/toast';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { getTicketList, updateAdminSupportTicket } from '../../services/remainingAcademicClient';

interface AdminSupportPageProps {
  locale: Locale;
}

type SupportTicket = Awaited<ReturnType<typeof getTicketList>>[number];
type TicketDraft = {
  status: string;
  priority: string;
  assignedToUserId: string;
  resolution: string;
};

const ticketStatuses = ['open', 'in_progress', 'waiting', 'resolved', 'closed', 'cancelled'];
const ticketPriorities = ['low', 'normal', 'high', 'urgent'];

export const AdminSupportPage: React.FC<AdminSupportPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [drafts, setDrafts] = useState<Record<string, TicketDraft>>({});
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;
  const statusLabel = (status: string) => {
    const labels: Record<string, [string, string]> = {
      open: ['Open', 'مفتوحة'],
      in_progress: ['In progress', 'قيد المعالجة'],
      waiting: ['Waiting', 'بانتظار الرد'],
      resolved: ['Resolved', 'تم الحل'],
      closed: ['Closed', 'مغلقة'],
      cancelled: ['Cancelled', 'ملغاة'],
    };
    const label = labels[status];
    return label ? text(label[0], label[1]) : status;
  };
  const priorityLabel = (priority: string) => {
    const labels: Record<string, [string, string]> = {
      low: ['Low', 'منخفضة'],
      normal: ['Normal', 'عادية'],
      high: ['High', 'عالية'],
      urgent: ['Urgent', 'عاجلة'],
    };
    const label = labels[priority];
    return label ? text(label[0], label[1]) : priority;
  };

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadingError(null);
    getTicketList()
      .then((items) => {
        if (!active) return;
        setTickets(items);
        setDrafts(Object.fromEntries(items.map((ticket) => [ticket.id, {
          status: ticket.status,
          priority: ticket.priority,
          assignedToUserId: ticket.assignedToUserId || '',
          resolution: ticket.resolution || '',
        }])));
      })
      .catch((error: unknown) => {
        if (active) setLoadingError(error instanceof Error ? error.message : 'Unable to load support tickets.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  const filtered = useMemo(() => tickets.filter((ticket) => {
    const search = searchTerm.trim().toLowerCase();
    const matchesSearch = !search || [
      ticket.id,
      ticket.subject,
      ticket.description,
      ticket.requesterUserId,
    ].some((value) => value.toLowerCase().includes(search));
    return matchesSearch && (statusFilter === 'ALL' || ticket.status === statusFilter);
  }), [tickets, searchTerm, statusFilter]);

  const updateDraft = (ticketId: string, patch: Partial<TicketDraft>) => {
    setDrafts((current) => ({ ...current, [ticketId]: { ...current[ticketId], ...patch } }));
  };

  const saveTicket = async (event: FormEvent<HTMLFormElement>, ticketId: string) => {
    event.preventDefault();
    const draft = drafts[ticketId];
    if (!draft) return;
    setSavingId(ticketId);
    try {
      await updateAdminSupportTicket(ticketId, {
        status: draft.status,
        priority: draft.priority,
        assignedToUserId: draft.assignedToUserId.trim() || undefined,
        resolution: draft.resolution.trim() || undefined,
      });
      toast.success(text('Support ticket updated.', 'تم تحديث تذكرة الدعم.'));
      setRetryKey((value) => value + 1);
    } catch (error) {
      toast.error(text('Unable to update support ticket.', 'تعذر تحديث تذكرة الدعم.'), {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSavingId(null);
    }
  };

  const inputClassName = 'w-full rounded-lg border border-[#DCE3EB] bg-white px-3 py-2 text-xs text-[#102033]';

  return (
    <PortalPage
      title={text('IT Service Desk & Helpdesk Tickets', 'تذاكر الدعم الفني وخدمة المستفيدين')}
      subtitle={text('Review and update support requests and their assigned staff.', 'مراجعة طلبات الدعم وتحديث حالتها والموظف المسند إليها.')}
      breadcrumbs={[
        { label: text('Admin Portal', 'بوابة الإدارة'), path: `/${locale}/admin/dashboard` },
        { label: text('Support Desk', 'الدعم الفني') },
      ]}
      locale={locale}
      actions={
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3EB] bg-[#EFF3F8] px-3 py-1.5 text-xs font-semibold text-[#607086]">
          <Headphones size={14} />
          <span>{text('Connected to Helpdesk API', 'متصل بواجهة التذاكر')}</span>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 shadow-xs sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">{text('Search tickets', 'البحث في التذاكر')}</span>
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#607086]" aria-hidden="true" />
            <input type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder={text('Search ticket ID, requester, or subject...', 'البحث برقم التذكرة أو صاحب البلاغ أو الموضوع...')} className={`${inputClassName} py-2 ps-9 text-sm`} />
          </label>
          <label className="flex items-center gap-2">
            <Filter size={14} className="text-[#607086]" aria-hidden="true" />
            <span className="sr-only">{text('Ticket status', 'حالة التذكرة')}</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={`${inputClassName} w-auto`}>
              <option value="ALL">{text('All statuses', 'كافة الحالات')}</option>
              {ticketStatuses.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
            </select>
          </label>
        </div>

        <section className="space-y-4">
          {loadingError ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <p>{loadingError}</p>
            <button type="button" onClick={() => setRetryKey((value) => value + 1)} className="mt-2 font-bold underline">{text('Retry', 'إعادة المحاولة')}</button>
          </div> : isLoading ? <p role="status" className="rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#607086]">{text('Loading support tickets...', 'جارٍ تحميل تذاكر الدعم...')}</p> : filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE3EB] bg-white p-10 text-center">
              <Headphones size={26} className="mx-auto text-[#082B50]" />
              <h2 className="mt-3 text-sm font-bold text-[#102033]">{text('No matching support tickets.', 'لا توجد تذاكر دعم مطابقة.')}</h2>
            </div>
          ) : filtered.map((ticket) => {
            const draft = drafts[ticket.id];
            if (!draft) return null;
            return <article key={ticket.id} className="rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#102033]">{ticket.subject}</h2>
                  <p className="mt-1 break-all text-xs text-[#607086]">{ticket.requesterUserId} · {new Date(ticket.createdAt).toLocaleString()}</p>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#334155]">{ticket.description}</p>
                </div>
                <span className="rounded-full bg-[#EFF3F8] px-2.5 py-1 text-[11px] font-semibold text-[#334155]">{ticket.id}</span>
              </div>
              <form onSubmit={(event) => void saveTicket(event, ticket.id)} className="mt-5 grid gap-3 border-t border-[#EDF1F5] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <label className="space-y-1 text-xs font-semibold text-[#334155]">
                  <span>{text('Status', 'الحالة')}</span>
                  <select value={draft.status} onChange={(event) => updateDraft(ticket.id, { status: event.target.value })} className={inputClassName}>
                    {ticketStatuses.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-[#334155]">
                  <span>{text('Priority', 'الأولوية')}</span>
                  <select value={draft.priority} onChange={(event) => updateDraft(ticket.id, { priority: event.target.value })} className={inputClassName}>
                    {ticketPriorities.map((priority) => <option key={priority} value={priority}>{priorityLabel(priority)}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-[#334155]">
                  <span>{text('Assigned staff user ID', 'معرّف الموظف المسند إليه')}</span>
                  <input value={draft.assignedToUserId} onChange={(event) => updateDraft(ticket.id, { assignedToUserId: event.target.value })} className={inputClassName} />
                </label>
                <label className="space-y-1 text-xs font-semibold text-[#334155]">
                  <span>{text('Resolution note', 'ملاحظة الحل')}</span>
                  <input maxLength={5000} value={draft.resolution} onChange={(event) => updateDraft(ticket.id, { resolution: event.target.value })} className={inputClassName} />
                </label>
                <button type="submit" disabled={savingId === ticket.id} className="min-h-10 rounded-lg bg-[#082B50] px-4 py-2 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2 lg:col-span-4 lg:justify-self-start">
                  {savingId === ticket.id ? text('Saving...', 'جارٍ الحفظ...') : text('Save ticket changes', 'حفظ تغييرات التذكرة')}
                </button>
              </form>
            </article>;
          })}
        </section>
      </div>
    </PortalPage>
  );
};
