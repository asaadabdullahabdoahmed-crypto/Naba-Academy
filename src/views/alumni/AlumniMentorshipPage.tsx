import React, { FormEvent, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { HeartHandshake, LifeBuoy, AlertCircle, Mail, Headphones, Send } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { createSupportTicket, getTicketInbox } from '../../services/remainingAcademicClient';

interface AlumniMentorshipPageProps {
  locale: Locale;
}

export const AlumniMentorshipPage: React.FC<AlumniMentorshipPageProps> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const { toast } = useToast();
  const location = useLocation();

  const isSupportView = location.pathname.includes('/alumni/support');
  const [tickets, setTickets] = useState<Array<{
    id: string;
    subject: string;
    description: string;
    status: string;
    priority: string;
  }>>([]);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(isSupportView);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!isSupportView) return;
    let active = true;
    getTicketInbox()
      .then((items) => {
        if (active) setTickets(items);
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
  }, [isSupportView]);

  const submitSupportRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      await createSupportTicket('alumni_support', subject.trim(), description.trim(), 'normal');
      setSubject('');
      setDescription('');
      toast.success(t('views.alumni.alumniSupport.ticketSubmitted'));
      try {
        setTickets(await getTicketInbox());
        setLoadError(false);
      } catch {
        setLoadError(true);
        toast.error(t('views.alumni.alumniSupport.ticketsLoadFailed'));
      }
    } catch {
      toast.error(t('views.alumni.alumniSupport.ticketSubmitFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const pageTitle = isSupportView
    ? t('views.alumni.alumniSupport.title')
    : (isAr ? 'برنامج الإرشاد والتوجيه المهني' : 'Alumni Mentorship Initiative');

  const pageSubtitle = isSupportView
    ? t('views.alumni.alumniSupport.subtitle')
    : (isAr
        ? 'مشاركة الخبرات المهنية والتوجيه المعرفي مع طلبة وخريجي الأكاديمية'
        : 'Share career experience, vocational insights, and mentorship with students and graduates');

  const MainIcon = isSupportView ? LifeBuoy : HeartHandshake;

  return (
    <PortalPage
      title={pageTitle}
      subtitle={pageSubtitle}
      breadcrumbs={[
        { label: isAr ? 'بوابة الخريجين' : 'Alumni Portal', path: `/${locale}/alumni/dashboard` },
        { label: pageTitle },
      ]}
      locale={locale}
      actions={!isSupportView ? (
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFF3F8] text-[#607086] text-xs font-semibold border border-[#DCE3EB]">
          <AlertCircle size={14} className="text-[#607086]" />
          <span>{isAr ? 'في انتظار ربط الواجهة الخلفية' : 'Pending Backend Integration'}</span>
        </div>
      ) : undefined}
    >
      <div className="max-w-3xl mx-auto space-y-6">
        {isSupportView ? (
          <>
            <form
              onSubmit={submitSupportRequest}
              className="space-y-4 rounded-2xl border border-[#DCE3EB] bg-white p-6 shadow-xs"
            >
              <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                <span>{t('views.alumni.alumniSupport.subject')}</span>
                <input
                  required
                  maxLength={255}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  className="w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                <span>{t('views.alumni.alumniSupport.description')}</span>
                <textarea
                  required
                  maxLength={5000}
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#082B50] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-60"
              >
                <Send size={14} aria-hidden="true" />
                {isSubmitting
                  ? t('views.alumni.alumniSupport.submitting')
                  : t('views.alumni.alumniSupport.submit')}
              </button>
            </form>

            <section aria-label={t('views.alumni.alumniSupport.title')} className="space-y-3">
              {loadError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">
                  {t('views.alumni.alumniSupport.ticketsLoadFailed')}
                </p>
              ) : isLoading ? (
                <p className="p-4 text-sm text-[#607086]" role="status">{t('common.loading')}</p>
              ) : tickets.length === 0 ? (
                <p className="rounded-xl border border-[#DCE3EB] bg-white p-6 text-sm text-[#607086]">
                  {t('views.alumni.alumniSupport.emptyTickets')}
                </p>
              ) : (
                tickets.map((ticket) => (
                  <article key={ticket.id} className="rounded-xl border border-[#DCE3EB] bg-white p-4">
                    <h2 className="text-sm font-bold text-[#102033]">{ticket.subject}</h2>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-[#607086]">{ticket.description}</p>
                    <p className="mt-3 text-xs text-[#607086]">
                      {t('views.alumni.alumniSupport.ticketStatus')}: {ticket.status}
                      {' · '}
                      {t('views.alumni.alumniSupport.ticketPriority')}: {ticket.priority}
                    </p>
                  </article>
                ))
              )}
            </section>
          </>
        ) : (
        <div className="bg-white rounded-2xl border border-[#DCE3EB] p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-4 pb-4 border-b border-[#DCE3EB]">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center shrink-0">
              <MainIcon size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#102033]">{pageTitle}</h3>
              <p className="text-xs text-[#607086] mt-0.5">{pageSubtitle}</p>
            </div>
          </div>

          <div className="py-8 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-3 border border-[#DCE3EB]">
              <MainIcon size={26} />
            </div>
            <h4 className="text-sm font-bold text-[#102033] mb-1">
              {isSupportView
                ? (isAr ? 'لا توجد طلبات دعم أو تذاكر معلقة حالياً' : 'No Active Support Tickets on Record')
                : (isAr ? 'برنامج الإرشاد والتوجيه قيد الإعداد' : 'Mentorship Program Under Preparation')}
            </h4>
            <p className="text-xs text-[#607086] max-w-md mx-auto leading-relaxed">
              {isSupportView
                ? (isAr
                    ? 'ستتاح خدمة تقديم ومتابعة طلبات الدعم المهني والأكاديمي فور اكتمال الربط مع نظام خدمة المستفيدين المركزي.'
                    : 'Helpdesk ticketing and career support requests will be available once connected to the centralized backend.')
                : (isAr
                    ? 'يجري العمل على إطلاق منصة المواءمة المهنية للإرشاد وربط المرشدين بالطلبة بالتعاون مع وحدة التوجيه والإرشاد.'
                    : 'Mentorship pairing protocols and session bookings will activate upon integration with the university guidance department.')}
            </p>
            <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFF3F8] text-[#607086] text-[11px] font-semibold border border-[#DCE3EB]">
              <AlertCircle size={14} className="text-[#607086]" />
              <span>{isAr ? 'في انتظار ربط الواجهة الخلفية' : 'Pending Backend Integration'}</span>
            </div>
          </div>

          <div className="pt-4 border-t border-[#DCE3EB] flex items-center justify-between">
            <span className="text-xs text-[#607086]">
              {isAr ? 'وحدة شؤون الخريجين' : 'Alumni Relations Unit'}
            </span>
            <button
              type="button"
              disabled
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#DCE3EB] text-[#607086] cursor-not-allowed rounded-lg text-xs font-bold transition-colors"
              title={isAr ? 'يتطلب ربط الواجهة الخلفية لتفعيل الطلبات' : 'Requires backend connection to submit requests'}
            >
              <Send size={13} />
              <span>{isSupportView ? (isAr ? 'تقديم طلب دعم جديد' : 'Submit Support Request') : (isAr ? 'التسجيل كمرشد' : 'Register as Mentor')}</span>
            </button>
          </div>
        </div>
        )}
      </div>
    </PortalPage>
  );
};
