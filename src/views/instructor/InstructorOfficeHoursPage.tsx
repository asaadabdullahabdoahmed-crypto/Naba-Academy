import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Plus } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ui/toast';
import { createCalendarEvent, getCalendarFeed } from '../../services/remainingAcademicClient';

interface InstructorOfficeHoursPageProps {
  locale: Locale;
}

export const InstructorOfficeHoursPage: React.FC<InstructorOfficeHoursPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [appointments, setAppointments] = useState<Array<{id:string;title:string;description:string|null;startsAt:string;endsAt:string}>>([]);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [title, setTitle] = useState(isAr ? 'ساعات مكتبية' : 'Office hours');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getCalendarFeed()
      .then(setAppointments)
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل المواعيد.' : 'Unable to load appointments.')));
  }, [isAr, toast]);

  const createSlot = async () => {
    if (!startsAt || !endsAt || !user?.departmentId) {
      toast.error(isAr ? 'يتطلب ذلك قسماً مصرحاً به وتواريخ بداية ونهاية.' : 'A department scope and valid start/end dates are required.');
      return;
    }
    setSaving(true);
    try {
      await createCalendarEvent({
        title,
        description: isAr ? 'موعد إرشاد أكاديمي افتراضي' : 'Virtual academic advising appointment',
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        scopeType: 'department',
        scopeId: user.departmentId,
      });
      toast.success(isAr ? 'تمت إضافة الفترة الإرشادية.' : 'Office-hours slot added.');
      setStartsAt('');
      setEndsAt('');
      setAppointments(await getCalendarFeed());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر إنشاء الفترة.' : 'Unable to create the slot.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalPage
      title={isAr ? 'الساعات المكتبية والإرشاد الأكاديمي' : 'Faculty Office Hours & Advising'}
      subtitle={
        isAr
          ? 'تنظيم فترات الإرشاد الفردي الافتراضي، حجز المواعيد، والتواصل المباشر مع الطلاب'
          : 'Configure virtual advising slots, manage appointments, and connect one-on-one with students'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'الساعات المكتبية' : 'Office Hours' },
      ]}
      locale={locale}
      actions={
        <span className="text-[11px] text-[#607086]">{isAr ? 'فترات مرتبطة بالتقويم الأكاديمي' : 'Department-scoped calendar slots'}</span>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 sm:grid-cols-4">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs"
            aria-label={isAr ? 'عنوان الفترة' : 'Slot title'}
          />
          <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" aria-label={isAr ? 'بداية الفترة' : 'Slot start'} />
          <input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" aria-label={isAr ? 'نهاية الفترة' : 'Slot end'} />
          <button type="button" onClick={createSlot} disabled={saving} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white disabled:opacity-60">
            <Plus size={14} />
            {saving ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'إضافة فترة إرشادية' : 'Add Advising Slot')}
          </button>
        </div>
        {appointments.length > 0 ? (
          <div className="grid gap-3">
            {appointments.map((appointment) => (
              <div key={appointment.id} className="rounded-2xl border border-[#DCE3EB] bg-white p-4">
                <div className="text-sm font-bold text-[#102033]">{appointment.title}</div>
                <div className="mt-1 text-xs text-[#607086]">{new Date(appointment.startsAt).toLocaleString()} — {new Date(appointment.endsAt).toLocaleString()}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-12 text-center shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
              <Calendar size={28} />
            </div>
            <h3 className="text-base font-bold text-[#102033] mb-1">
              {isAr ? 'لا توجد مواعيد ساعات مكتبية مجدولة حالياً' : 'No office hours appointments scheduled currently.'}
            </h3>
            <p className="text-xs text-[#607086] max-w-md mx-auto leading-relaxed mb-6">
              {isAr
                ? 'ستظهر هنا طلبات حجز المواعيد الإرشادية الفردية المقدمة من طلاب الشُعب الأكاديمية.'
                : 'Student requests for one-on-one virtual advising appointments will appear here.'}
            </p>
            <Link
              to={`/${locale}/instructor/dashboard`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-[#EFF3F8] border border-[#DCE3EB] text-[#082B50] rounded-lg text-xs font-bold transition-colors"
            >
              <span>{isAr ? 'العودة للوحة التحكم' : 'Return to Dashboard'}</span>
            </Link>
          </div>
        )}
      </div>
    </PortalPage>
  );
};
