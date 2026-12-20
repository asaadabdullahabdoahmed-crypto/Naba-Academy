import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Search, Send } from 'lucide-react';
import { AcademicDataStateMessage, getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useToast } from '../../components/ui/toast';
import type { AcademicEnrollment } from '../../contracts/academicOperations';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { listAllMyEnrollments, listAllTeachersInSection } from '../../services/academicOperationsClient';
import { getAcademicInbox, sendAcademicMessage, type AcademicMessage } from '../../services/completeAcademicClient';

interface StudentMessagesPageProps {
  locale: Locale;
}

interface MessageRecipient {
  teacherUserId: string;
  nameAr: string;
  nameEn: string;
  section: AcademicEnrollment['section'];
}

export const StudentMessagesPage: React.FC<StudentMessagesPageProps> = ({ locale }) => {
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
    listAllMyEnrollments(controller.signal)
      .then(async (enrollments) => {
        const activeEnrollments = enrollments.filter((enrollment) => enrollment.status === 'active');
        const sectionTeachers = await Promise.all(activeEnrollments.map(async (enrollment) => ({
          section: enrollment.section,
          teachers: await listAllTeachersInSection(enrollment.section.id, controller.signal),
        })));
        if (controller.signal.aborted) return;
        const records = sectionTeachers.flatMap(({ section, teachers }) => teachers
          .filter((teacher) => teacher.status === 'active')
          .map((teacher) => ({
            teacherUserId: teacher.teacherUserId,
            nameAr: teacher.teacherNameAr,
            nameEn: teacher.teacherNameEn,
            section,
          })));
        setRecipients(records);
        setRecipientUserId((current) => records.some((recipient) => recipient.teacherUserId === current)
          ? current
          : records[0]?.teacherUserId ?? '');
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
      title={text('Academic Messages', 'الرسائل الأكاديمية')}
      subtitle={text('Send messages to instructors in your enrolled sections and review your inbox.', 'إرسال رسائل إلى محاضري الشعب المسجل بها ومراجعة صندوق الوارد.')}
      breadcrumbs={[
        { label: text('Student Portal', 'بوابة الطالب'), path: `/${locale}/student/dashboard` },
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
            <AcademicDataStateMessage state={recipientState} locale={locale} resource={text('instructors for enrolled sections', 'محاضري الشعب المسجل بها')} onRetry={() => setRetry((value) => value + 1)} />
          ) : recipients.length === 0 ? (
            <p className="rounded-xl bg-[#EFF3F8] p-4 text-xs text-[#607086]">
              {text('No assigned instructors were returned for your active enrollments.', 'لم تُرجع الخدمة محاضرين مسندين لتسجيلاتك النشطة.')}
            </p>
          ) : (
            <>
              <label className="block text-xs font-semibold text-[#102033]" htmlFor="student-message-recipient">
                {text('Instructor recipient', 'المحاضر المستلم')}
                <select id="student-message-recipient" value={recipientUserId} onChange={(event) => setRecipientUserId(event.target.value)} required className="mt-1.5 min-h-10 w-full rounded-lg border border-[#DCE3EB] px-3 py-2">
                  {recipients.map(({ teacherUserId, nameAr, nameEn, section }, index) => (
                    <option key={`${teacherUserId}-${section.id}-${index}`} value={teacherUserId}>
                      {isAr ? nameAr : nameEn} · {section.course.code} {section.code}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-semibold text-[#102033]" htmlFor="student-message-subject">
                {text('Subject', 'الموضوع')}
                <input id="student-message-subject" maxLength={255} required value={subject} onChange={(event) => setSubject(event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-[#DCE3EB] px-3 py-2" />
              </label>
              <label className="block text-xs font-semibold text-[#102033]" htmlFor="student-message-body">
                {text('Message', 'نص الرسالة')}
                <textarea id="student-message-body" maxLength={5000} required rows={5} value={body} onChange={(event) => setBody(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#DCE3EB] px-3 py-2" />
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
