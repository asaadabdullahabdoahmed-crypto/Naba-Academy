import React, { useEffect, useState } from 'react';
import { Bell, Send } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { broadcastAnnouncement } from '../../services/remainingAcademicClient';
import type { AcademicSection } from '../../contracts/academicOperations';
import { listAllMySections } from '../../services/academicOperationsClient';

interface InstructorAnnouncementsPageProps {
  locale: Locale;
}

export const InstructorAnnouncementsPage: React.FC<InstructorAnnouncementsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [targetSection, setTargetSection] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    listAllMySections(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setSections(items);
        setTargetSection((current) => items.some((section) => section.id === current) ? current : '');
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل الشعب المسندة.' : 'Unable to load assigned sections.'));
      });
    return () => controller.abort();
  }, [isAr, toast]);

  return (
    <PortalPage
      title={isAr ? 'الإعلانات والتعاميم الأكاديمية' : 'Course Announcements'}
      subtitle={
        isAr
          ? 'نشر التنبيهات العاجلة والمستجدات الدراسية للطلاب في الشُعب المكلفة'
          : 'Broadcast urgent updates, academic notices, and scheduling changes to students'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'الإعلانات الأكاديمية' : 'Announcements' },
      ]}
      locale={locale}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Post Form Shell (1 column) */}
        <div className="lg:col-span-1 bg-white rounded-2xl border border-[#DCE3EB] p-6 shadow-xs space-y-4">
          <div className="pb-3 border-b border-[#DCE3EB]">
            <h3 className="text-sm font-bold text-[#082B50]">
              {isAr ? 'إنشاء إعلان جديد' : 'New Announcement'}
            </h3>
            <p className="text-xs text-[#607086] mt-0.5">
              {isAr ? 'سيصل الإعلان فوراً للطلاب المسجلين في الشعبة المختارة' : 'Broadcast to enrolled students in the selected section'}
            </p>
          </div>

          <form onSubmit={async (event) => {
            event.preventDefault();
            if (!targetSection || !title.trim() || !content.trim() || saving) {
              toast.error(isAr ? 'اختر الشعبة وأدخل العنوان والنص.' : 'Select a section and enter a title and body.');
              return;
            }
            setSaving(true);
            try {
              const result = await broadcastAnnouncement(targetSection, title.trim(), content.trim());
              toast.success(isAr ? `تم إرسال الإعلان إلى ${result.recipientCount} طالب.` : `Announcement sent to ${result.recipientCount} students.`);
              setTitle('');
              setContent('');
            } catch (error) {
              toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر إرسال الإعلان.' : 'Unable to send announcement.'));
            } finally {
              setSaving(false);
            }
          }} className="space-y-4">
            <div>
              <label htmlFor="announcement-section" className="block text-xs font-semibold text-[#102033] mb-1">
                {isAr ? 'الشعبة المستهدفة' : 'Target Section'}
              </label>
              <select
                id="announcement-section"
                aria-label={isAr ? 'الشعبة المستهدفة' : 'Target Section'}
                value={targetSection}
                onChange={(event) => setTargetSection(event.target.value)}
                className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
                required
              >
                <option value="">{isAr ? 'اختر شعبة مسندة' : 'Select an assigned section'}</option>
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>{section.course.code} · {section.code}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="announcement-title" className="block text-xs font-semibold text-[#102033] mb-1">
                {isAr ? 'عنوان الإعلان' : 'Announcement Title'}
              </label>
              <input
                id="announcement-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isAr ? 'أدخل عنواناً واضحاً وموجزاً...' : 'Enter clear subject...'}
                className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
              />
            </div>

            <div>
              <label htmlFor="announcement-body" className="block text-xs font-semibold text-[#102033] mb-1">
                {isAr ? 'نص الإعلان' : 'Message Body'}
              </label>
              <textarea
                id="announcement-body"
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={isAr ? 'اكتب تفاصيل التنبيه الأكاديمي هنا...' : 'Write announcement body here...'}
                className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50] resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={!targetSection || !title.trim() || !content.trim() || saving}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#082B50] text-white rounded-lg text-xs font-semibold border border-[#DCE3EB] disabled:opacity-50"
            >
              <Send size={14} className="text-[#D6A53A]/60" />
              <span>{saving ? (isAr ? 'جارٍ الإرسال…' : 'Sending…') : (isAr ? 'نشر الإعلان للطلاب' : 'Publish Announcement')}</span>
            </button>
          </form>
        </div>

        {/* Announcements List Shell (2 columns) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-4 shadow-xs">
            <h4 className="text-xs font-bold text-[#082B50]">
              {isAr ? 'حالة سجل الإعلانات' : 'Announcement history status'}
            </h4>
          </div>

          <div className="rounded-2xl border border-[#DCE3EB] bg-white p-8 text-center shadow-xs">
            <Bell size={24} className="mx-auto mb-3 text-[#082B50]" />
            <h4 className="text-sm font-bold text-[#102033]">{isAr ? 'سجل الإعلانات غير متصل' : 'Announcement history is not connected'}</h4>
            <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-[#607086]">
              {isAr ? 'تُرسل الإعلانات للشعبة المختارة ويُعرض عدد المستلمين بعد الإرسال؛ لا توفر الخدمة الحالية واجهة لاسترجاع السجل.' : 'Broadcasts target the selected section and return a recipient count; the current service has no history-read endpoint.'}
            </p>
          </div>
        </div>
      </div>
    </PortalPage>
  );
};
