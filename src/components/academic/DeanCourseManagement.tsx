import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { Button, Input, Panel } from '../ui/primitives';
import { collectPages } from '../../utils/collectPages';
import type { AcademicCatalogPage } from '../../contracts/academicCatalog';

interface Offering {
  id: string;
  code: string;
  status: string;
  courseNameAr: string;
  courseNameEn: string;
  termNameAr: string;
  termNameEn: string;
  termStatus: string;
}

interface Section {
  id: string;
  status: string;
  capacity: number;
}

interface Teacher {
  id: string;
  teacherNameAr: string;
  teacherNameEn: string;
  status: string;
}

interface Student {
  enrollmentId: string;
  nameAr: string;
  nameEn: string;
}

const base = '/dean/college';

export function DeanCourseManagement({
  isAr,
}: {
  isAr: boolean;
}) {
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [offeringId, setOfferingId] = useState('');
  const [section, setSection] = useState<Section | null>(null);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [capacity, setCapacity] = useState('30');

  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);

  const t = (ar: string, en: string) => isAr ? ar : en;

  const offering = offerings.find(
    item => item.id === offeringId
  );

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError('');

    apiClient.get<Offering[]>(
      `${base}/offerings`,
      { signal: controller.signal, cache: 'no-store' }
    )
      .then(data => {
        if (!Array.isArray(data)) {
          throw new Error('Invalid offerings');
        }

        if (!controller.signal.aborted) {
          setOfferings(data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError('offerings');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();

    setSection(null);
    setTeachers([]);
    setStudents([]);
    setDetailError('');
    setDetailLoading(false);

    if (!offeringId) {
      return () => controller.abort();
    }

    setDetailLoading(true);

    async function load() {
      const current = await apiClient.get<Section | null>(
        `${base}/offerings/${encodeURIComponent(offeringId)}/section`,
        { signal: controller.signal, cache: 'no-store' }
      );

      if (controller.signal.aborted) return;

      if (!current) return;

      const url =
        `${base}/sections/${encodeURIComponent(current.id)}`;

      const [teacherRows, studentRows] = await Promise.all([
        collectPages(
          (page, pageSize) =>
            apiClient.get<AcademicCatalogPage<Teacher>>(
              `${url}/teachers?page=${page}&pageSize=${pageSize}`,
              { signal: controller.signal, cache: 'no-store' }
            ),
          controller.signal
        ),
        collectPages(
          (page, pageSize) =>
            apiClient.get<AcademicCatalogPage<Student>>(
              `${url}/students?page=${page}&pageSize=${pageSize}`,
              { signal: controller.signal, cache: 'no-store' }
            ),
          controller.signal
        ),
      ]);

      if (controller.signal.aborted) return;

      setSection(current);
      setTeachers(
        teacherRows.filter(item => item.status === 'active')
      );
      setStudents(studentRows);
    }

    load()
      .catch(() => {
        if (!controller.signal.aborted) {
          setDetailError('details');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      });

    return () => controller.abort();
  }, [offeringId, revision]);

  async function execute(
    action: 'prepare' | 'open' | 'close'
  ) {
    if (
      saving ||
      detailLoading ||
      detailError ||
      !offering
    ) return;

    if (action === 'prepare' && section) return;

    if (action !== 'prepare' && !section) return;

    if (
      action === 'open' &&
      (
        offering.status !== 'open' ||
        offering.termStatus !== 'active'
      )
    ) return;

    setSaving(true);
    setMessage('');

    try {
      if (action === 'prepare') {
        const seats = Number(capacity);

        if (
          !Number.isInteger(seats) ||
          seats < 1 ||
          seats > 10000
        ) {
          setMessage('invalid');
          return;
        }

        await apiClient.post(
          `${base}/offerings/${encodeURIComponent(offering.id)}/default-section`,
          { capacity: seats }
        );
      } else if (section) {
        await apiClient.post(
          `${base}/sections/${encodeURIComponent(section.id)}/${action}`,
          {}
        );
      }

      setMessage('success');
      setRevision(value => value + 1);

    } catch {
      setMessage('failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel>
      <div className="space-y-5">
        <h2 className="text-xl font-bold text-[#09294D]">
          {t('إدارة التسجيل', 'Enrollment management')}
        </h2>

        {loading && (
          <p role="status">{t('جاري التحميل...', 'Loading...')}</p>
        )}

        {error && (
          <p role="alert" className="text-red-700">
            {t('تعذر تحميل المقررات.', 'Unable to load courses.')}
          </p>
        )}

        <Button
          variant="secondary"
          disabled={saving || loading || detailLoading}
          onClick={() => setRevision(value => value + 1)}
        >
          {t('تحديث البيانات', 'Refresh')}
        </Button>

        {!loading && !error && (
          <label className="block space-y-2">
            <span>{t('المقرر الدراسي', 'Course')}</span>

            <select
              className="block w-full rounded-lg border p-3"
              value={offeringId}
              disabled={saving}
              onChange={event => {
                setOfferingId(event.target.value);
                setMessage('');
              }}
            >
              <option value="">
                {t('اختر المقرر', 'Select course')}
              </option>

              {offerings.map(item => (
                <option key={item.id} value={item.id}>
                  {isAr ? item.courseNameAr : item.courseNameEn}
                  {' — '}
                  {isAr ? item.termNameAr : item.termNameEn}
                  {' — '}
                  {item.code}
                </option>
              ))}
            </select>
          </label>
        )}

        {detailLoading && (
          <p role="status">
            {t('جاري تحميل التفاصيل...', 'Loading details...')}
          </p>
        )}

        {detailError && (
          <p role="alert" className="text-red-700">
            {t(
              'تعذر تحميل تفاصيل المقرر.',
              'Unable to load course details.'
            )}
          </p>
        )}

        {offering && !detailLoading && !detailError && (
          <>
            {!section ? (
              <div className="space-y-3">
                <p>
                  {t(
                    'المقرر غير مجهز للتسجيل بعد.',
                    'Course is not prepared for enrollment.'
                  )}
                </p>

                <label className="block space-y-2">
                  <span>{t('السعة', 'Capacity')}</span>

                  <Input
                    type="number"
                    min={1}
                    max={10000}
                    value={capacity}
                    disabled={saving}
                    onChange={event =>
                      setCapacity(event.target.value)
                    }
                  />
                </label>

                <Button
                  loading={saving}
                  onClick={() => execute('prepare')}
                >
                  {t('تجهيز المقرر', 'Prepare course')}
                </Button>
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p>{t('السعة', 'Capacity')}</p>
                    <strong>{section.capacity}</strong>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p>{t('المدرسون', 'Instructors')}</p>
                    <strong>{teachers.length}</strong>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p>{t('الطلاب', 'Students')}</p>
                    <strong>{students.length}</strong>
                  </div>
                </div>

                <p className="font-medium">
                  {section.status === 'open'
                    ? t('التسجيل مفتوح', 'Enrollment open')
                    : t('التسجيل غير مفتوح', 'Enrollment not open')}
                </p>

                {section.status === 'open' ? (
                  <Button
                    variant="secondary"
                    loading={saving}
                    onClick={() => execute('close')}
                  >
                    {t('إغلاق التسجيل', 'Close enrollment')}
                  </Button>
                ) : (
                  <Button
                    loading={saving}
                    disabled={
                      offering.status !== 'open' ||
                      offering.termStatus !== 'active'
                    }
                    onClick={() => execute('open')}
                  >
                    {t('فتح التسجيل', 'Open enrollment')}
                  </Button>
                )}

                {(
                  offering.status !== 'open' ||
                  offering.termStatus !== 'active'
                ) && (
                  <p className="text-amber-700">
                    {t(
                      'يتطلب فتح التسجيل مقررًا مفتوحًا وفصلًا نشطًا.',
                      'Opening enrollment requires an open offering and active term.'
                    )}
                  </p>
                )}

                <div className="space-y-2">
                  <h3 className="font-bold">
                    {t('المدرسون المسندون', 'Assigned instructors')}
                  </h3>

                  {teachers.length ? teachers.map(item => (
                    <div key={item.id} className="rounded-lg border p-3">
                      {isAr
                        ? item.teacherNameAr
                        : item.teacherNameEn}
                    </div>
                  )) : (
                    <p>{t('لا يوجد مدرسون.', 'No instructors.')}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="font-bold">
                    {t('الطلاب المسجلون', 'Enrolled students')}
                  </h3>

                  {students.length ? students.map(item => (
                    <div
                      key={item.enrollmentId}
                      className="rounded-lg border p-3"
                    >
                      {isAr ? item.nameAr : item.nameEn}
                    </div>
                  )) : (
                    <p>{t('لا يوجد طلاب.', 'No students.')}</p>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {message && (
          <p
            role={message === 'success' ? 'status' : 'alert'}
            className={
              message === 'success'
                ? 'text-green-700'
                : 'text-red-700'
            }
          >
            {message === 'success'
              ? t('تم حفظ العملية بنجاح.', 'Operation saved.')
              : message === 'invalid'
                ? t('السعة غير صحيحة.', 'Invalid capacity.')
                : t('تعذر تنفيذ العملية.', 'Operation failed.')}
          </p>
        )}
      </div>
    </Panel>
  );
}
