import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Search, Send } from 'lucide-react';
import { AcademicDataStateMessage, getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useToast } from '../../components/ui/toast';
import type { AcademicSectionStudent } from '../../contracts/academicOperations';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { listAllMySections, listAllStudentsInSection } from '../../services/academicOperationsClient';
import { getAcademicInbox, sendAcademicMessage, type AcademicMessage } from '../../services/completeAcademicClient';

interface InstructorMessagesPageProps {
  locale: Locale;
}

interface MessageRecipient {
  student: AcademicSectionStudent;
  sectionCode: string;
  courseCode: string;
}

export const InstructorMessagesPage: React.FC<InstructorMessagesPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [recipients, setRecipients] = useState<MessageRecipient[]>([]);
  const [recipientState, setRecipientState] = useState<AcademicDataState>('loading');
  const [messages, setMessages] = useState<AcademicMessage[]>([]);
  const [inboxState, setInboxState] = useState<AcademicDataState>('loading');
  const [recipientUserId, setRecipientUserId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;

  useEffect(() => {
    const controller = new AbortController();
    setInboxState('loading');
    getAcademicInbox(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setMessages(result);
        setInboxState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setMessages([]);
        setInboxState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    const controller = new AbortController();
    setRecipientState('loading');
    listAllMySections(controller.signal)
      .then(async (sections) => {
        const sectionRosters = await Promise.all(sections.map(async (section) => ({
          section,
          students: await listAllStudentsInSection(section.id, controller.signal),
        })));
        if (controller.signal.aborted) return;
        const records = sectionRosters.flatMap(({ section, students }) => students.map((student) => ({
          student,
          sectionCode: section.code,
          courseCode: section.course.code,
        })));
        setRecipients(records);
        setRecipientUserId((current) => records.some(({ student }) => student.studentUserId === current)
          ? current
          : records[0]?.student.studentUserId ?? '');
        setRecipientState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setRecipients([]);
        setRecipientState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [retry]);

  const filteredMessages = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return messages.filter((message) => [
      message.senderUserId,
      message.subject,
      message.body,
    ].some((value) => value.toLocaleLowerCase().includes(query)));
  }, [messages, search]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!recipientUserId || !subject.trim() || !body.trim() || saving) return;
    setSaving(true);
    try {
      await sendAcademicMessage(recipientUserId, subject.trim(), body.trim());
      toast.success(text('Message sent.', 'تم إرسال الرسالة.'));
      setSubject('');
      setBody('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text('Unable to send the message.', 'تعذر إرسال الرسالة.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalPage
      title={text('Faculty Messages & Inquiries', 'الرسائل والمحادثات الأكاديمية')}
      subtitle={text('Send direct messages to students in assigned section rosters and review your inbox.', 'إرسال رسائل مباشرة إلى طلاب الشعب المسندة ومراجعة صندوق الوارد.')}
      breadcrumbs={[
        { label: text('Faculty Portal', 'بوابة المحاضر'), path: `/${locale}/instructor/dashboard` },
        { label: text('Messages', 'الرسائل') },
      ]}
      locale={locale}
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <form onSubmit={submit} className="h-fit space-y-4 rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <MessageSquare size={18} className="text-[#082B50]" />
            <h2 className="text-sm font-bold text-[#102033]">{text('New message', 'رسالة جديدة')}</h2>
          </div>
          {recipientState !== 'ready' ? (
            <AcademicDataStateMessage state={recipientState} locale={locale} resource={text('assigned student rosters', 'قوائم الطلاب في الشعب المسندة')} onRetry={() => setRetry((value) => value + 1)} />
          ) : recipients.length === 0 ? (
            <p className="rounded-xl bg-[#EFF3F8] p-4 text-xs text-[#607086]">
              {text('No enrolled students were returned for your assigned sections.', 'لم تُرجع الخدمة طلاباً مسجلين في الشعب المسندة إليك.')}
            </p>
          ) : (
            <>
              <label className="block text-xs font-semibold text-[#102033]" htmlFor="message-recipient">
                {text('Student recipient', 'الطالب المستلم')}
                <select id="message-recipient" value={recipientUserId} onChange={(event) => setRecipientUserId(event.target.value)} required className="mt-1.5 min-h-10 w-full rounded-lg border border-[#DCE3EB] px-3 py-2">
                  {recipients.map(({ student, sectionCode, courseCode }, index) => (
                    <option key={`${student.studentUserId}-${sectionCode}-${index}`} value={student.studentUserId}>
                      {isAr ? student.nameAr : student.nameEn} · {courseCode} {sectionCode}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-semibold text-[#102033]" htmlFor="message-subject">
                {text('Subject', 'الموضوع')}
                <input id="message-subject" maxLength={255} required value={subject} onChange={(event) => setSubject(event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-[#DCE3EB] px-3 py-2" />
              </label>
              <label className="block text-xs font-semibold text-[#102033]" htmlFor="message-body">
                {text('Message', 'نص الرسالة')}
                <textarea id="message-body" maxLength={5000} required rows={5} value={body} onChange={(event) => setBody(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#DCE3EB] px-3 py-2" />
              </label>
              <button type="submit" disabled={saving || !recipientUserId || !subject.trim() || !body.trim()} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                <Send size={14} />
                {saving ? text('Sending…', 'جارٍ الإرسال…') : text('Send message', 'إرسال الرسالة')}
              </button>
            </>
          )}
        </form>

        <section className="space-y-4">
          <label className="relative block">
            <span className="sr-only">{text('Search inbox', 'البحث في صندوق الوارد')}</span>
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#607086]" />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('Search messages', 'البحث في الرسائل')} className="min-h-10 w-full rounded-xl border border-[#DCE3EB] bg-white py-2 ps-9 pe-3 text-xs" />
          </label>
          {inboxState !== 'ready' ? (
            <div className="rounded-2xl border border-[#DCE3EB] bg-white p-5">
              <AcademicDataStateMessage state={inboxState} locale={locale} resource={text('message inbox', 'صندوق الرسائل')} onRetry={() => setRetry((value) => value + 1)} />
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
              <MessageSquare size={26} className="mx-auto mb-3 text-[#082B50]" />
              <h2 className="text-sm font-bold text-[#102033]">{text(search ? 'No messages match this search.' : 'No received messages.', search ? 'لا توجد رسائل تطابق البحث.' : 'لا توجد رسائل مستلمة.')}</h2>
              <p className="mt-2 text-xs text-[#607086]">{text('This inbox lists messages received by your account.', 'يعرض صندوق الوارد الرسائل المستلمة على حسابك.')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMessages.map((message) => (
                <article key={message.id} className="rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="break-words text-sm font-bold text-[#102033]">{message.subject}</h3>
                    <time className="text-[11px] text-[#607086]" dateTime={message.sentAt}>{new Date(message.sentAt).toLocaleString(isAr ? 'ar' : 'en')}</time>
                  </div>
                  <p className="mt-2 break-all text-[11px] text-[#607086]">{text('From', 'من')}: {message.senderUserId}</p>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[#102033]">{message.body}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </PortalPage>
  );
};
