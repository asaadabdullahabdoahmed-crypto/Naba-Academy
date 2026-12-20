import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Search } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { useToast } from '../../components/ui/toast';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import {
  listLibraryResources,
  listMyLibraryReservations,
  reserveLibraryResource,
} from '../../services/completeAcademicClient';

interface StudentLibraryPageProps {
  locale: Locale;
}

interface LibraryResource {
  id: string;
  titleAr: string;
  titleEn: string;
  resourceType: string;
  isbn: string | null;
  status: 'available';
}

interface LibraryReservation {
  id: string;
  status: 'reserved' | 'fulfilled' | 'cancelled' | 'expired';
  reservedAt: string;
  titleAr: string;
  titleEn: string;
  resourceType: string;
}

export const StudentLibraryPage: React.FC<StudentLibraryPageProps> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const { toast } = useToast();
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const [searchTerm, setSearchTerm] = useState('');
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reservations, setReservations] = useState<LibraryReservation[]>([]);
  const [reservationLoading, setReservationLoading] = useState(true);
  const [reservationLoadError, setReservationLoadError] = useState(false);
  const [reservingId, setReservingId] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    void listLibraryResources(searchTerm)
      .then((result) => {
        if (active) setResources(result);
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [searchTerm, retryKey]);

  useEffect(() => {
    let active = true;
    setReservationLoading(true);
    setReservationLoadError(false);
    void listMyLibraryReservations()
      .then((result) => {
        if (active) setReservations(result);
      })
      .catch(() => {
        if (active) setReservationLoadError(true);
      })
      .finally(() => {
        if (active) setReservationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  const reserve = async (resource: LibraryResource) => {
    setReservingId(resource.id);
    try {
      await reserveLibraryResource(resource.id);
      setResources((current) => current.filter(({ id }) => id !== resource.id));
      toast.success(isAr ? 'تم حجز المورد.' : 'Resource reserved.');
      try {
        setReservations(await listMyLibraryReservations());
        setReservationLoadError(false);
      } catch {
        setReservationLoadError(true);
        toast.error(isAr ? 'تعذر تحديث قائمة حجوزاتك.' : 'Unable to refresh your reservations.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر حجز المورد.' : 'Unable to reserve this resource.'));
    } finally {
      setReservingId(null);
    }
  };

  return (
    <PortalPage
      title={isAr ? 'المكتبة والمصادر الرقمية' : 'Digital Library & Academic Repository'}
      subtitle={isAr ? 'ابحث في فهرس المصادر الأكاديمية المتاحة.' : 'Search and reserve available academic library resources.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة الطالب' : 'Student Portal', path: `/${locale}/student/dashboard` },
        { label: isAr ? 'المكتبة' : 'Library' },
      ]}
      locale={locale}
    >
      <div className="space-y-6">
        <div className="rounded-2xl border border-[#DCE3EB] bg-white p-4 shadow-xs">
          <label className="relative block">
            <span className="sr-only">{isAr ? 'البحث في فهرس المكتبة' : 'Search the library catalog'}</span>
            <Search className="absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#607086]" />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={isAr ? 'البحث بعنوان المصدر أو رقمه الدولي...' : 'Search by title or ISBN...'}
              className="min-h-11 w-full rounded-xl border border-[#DCE3EB] bg-[#F7F9FC] py-2.5 ps-10 pe-4 text-sm text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
            />
          </label>
        </div>

        {loading && (
          <p role="status" className="rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#607086]">
            {isAr ? 'جارٍ تحميل فهرس المكتبة...' : 'Loading library catalog...'}
          </p>
        )}

        {!loading && loadError && (
          <div role="alert" className="rounded-xl border border-[#F2C6C6] bg-white p-5 text-sm text-[#9B1C1C]">
            <p>{isAr ? 'تعذر تحميل فهرس المكتبة. تحقق من اتصالك وحاول مجدداً.' : 'Unable to load the library catalog. Check your connection and try again.'}</p>
            <button type="button" onClick={() => setRetryKey((value) => value + 1)} className="mt-3 font-bold underline">
              {isAr ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        )}

        {!loading && !loadError && resources.length === 0 && (
          <div className="rounded-3xl border border-[#DCE3EB] bg-white p-10 text-center shadow-xs md:p-14">
            <BookOpen size={32} className="mx-auto mb-4 text-[#082B50]" />
            <h2 className="text-lg font-bold text-[#102033]">
              {isAr ? 'لا توجد مصادر متاحة' : 'No available resources'}
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[#607086]">
              {isAr ? 'لا توجد نتائج مطابقة أو أن فهرس المكتبة فارغ حالياً.' : 'No matching results were found, or the library catalog is currently empty.'}
            </p>
            <a href={`/${locale}/student/courses`} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#082B50] px-5 py-2.5 text-xs font-bold text-white">
              <span>{isAr ? 'استعراض مصادر المقررات' : 'View course resources'}</span>
              <ArrowIcon size={14} />
            </a>
          </div>
        )}

        {!loading && !loadError && resources.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-2">
            {resources.map((resource) => {
              const title = isAr ? resource.titleAr : resource.titleEn;
              return (
                <li key={resource.id} className="flex items-start justify-between gap-4 rounded-xl border border-[#DCE3EB] bg-white p-4">
                  <div className="min-w-0">
                    <h2 className="break-words text-sm font-bold text-[#102033]">{title}</h2>
                    <p className="mt-1 text-xs text-[#607086]">{resource.resourceType}</p>
                    {resource.isbn && <p className="mt-1 text-xs text-[#607086]" dir="ltr">ISBN: {resource.isbn}</p>}
                  </div>
                  <button
                    type="button"
                    disabled={reservingId !== null}
                    onClick={() => void reserve(resource)}
                    className="shrink-0 rounded-lg bg-[#082B50] px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {reservingId === resource.id
                      ? (isAr ? 'جارٍ الحجز...' : 'Reserving...')
                      : (isAr ? 'حجز' : 'Reserve')}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <section className="space-y-3" aria-labelledby="student-library-reservations">
          <h2 id="student-library-reservations" className="text-base font-bold text-[#102033]">
            {t('views.student.studentLibrary.myReservations')}
          </h2>
          {reservationLoading ? (
            <p role="status" className="rounded-xl border border-[#DCE3EB] bg-white p-4 text-sm text-[#607086]">
              {t('common.loading')}
            </p>
          ) : reservationLoadError ? (
            <div role="alert" className="rounded-xl border border-[#F2C6C6] bg-white p-4 text-sm text-[#9B1C1C]">
              <p>{t('views.student.studentLibrary.reservationsLoadError')}</p>
              <button
                type="button"
                onClick={() => setRetryKey((value) => value + 1)}
                className="mt-2 font-bold underline"
              >
                {isAr ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          ) : reservations.length === 0 ? (
            <p className="rounded-xl border border-[#DCE3EB] bg-white p-4 text-sm text-[#607086]">
              {t('views.student.studentLibrary.noReservations')}
            </p>
          ) : (
            <ul className="space-y-2">
              {reservations.map((reservation) => (
                <li key={reservation.id} className="rounded-xl border border-[#DCE3EB] bg-white p-4">
                  <h3 className="text-sm font-bold text-[#102033]">
                    {isAr ? reservation.titleAr : reservation.titleEn}
                  </h3>
                  <p className="mt-1 text-xs text-[#607086]">
                    {t('views.student.studentLibrary.reservationStatus')}: {reservation.status}
                    {' · '}
                    {new Date(reservation.reservedAt).toLocaleDateString(locale)}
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
