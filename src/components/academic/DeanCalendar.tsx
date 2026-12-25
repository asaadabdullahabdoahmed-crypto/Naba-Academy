import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { Button, Input, Panel } from '../ui/primitives';

interface NamedRecord {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  status: string;
}

interface Term extends NamedRecord {
  startsOn: string;
  endsOn: string;
}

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

const base = '/dean/college';

export function DeanCalendar({
  isAr,
}: {
  isAr: boolean;
}) {
  const [courses, setCourses] = useState<NamedRecord[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [offerings, setOfferings] = useState<Offering[]>([]);

  const [courseId, setCourseId] = useState('');
  const [termId, setTermId] = useState('');
  const [code, setCode] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  const t = (ar: string, en: string) => isAr ? ar : en;

  const name = (item: NamedRecord) =>
    (isAr ? item.nameAr : item.nameEn) ||
    item.nameAr || item.nameEn || item.code;

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setFailed(false);

    const options = {
      signal: controller.signal,
      cache: 'no-store' as const,
    };

    Promise.all([
      apiClient.get<NamedRecord[]>(`${base}/courses`, options),
      apiClient.get<Term[]>(`${base}/terms`, options),
      apiClient.get<Offering[]>(`${base}/offerings`, options),
    ])
      .then(([courseRows, termRows, offeringRows]) => {
        if (controller.signal.aborted) return;

        setCourses(
          courseRows.filter(item => item.status === 'active')
        );

        setTerms(termRows);
        setOfferings(offeringRows);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [revision]);

  function selectCourse(value: string) {
    setCourseId(value);

    const course = courses.find(item => item.id === value);
    const term = terms.find(item => item.id === termId);

    setCode(
      course && term
        ? `${course.code}-${term.code}`.slice(0, 64)
        : ''
    );
  }

  function selectTerm(value: string) {
    setTermId(value);

    const course = courses.find(item => item.id === courseId);
    const term = terms.find(item => item.id === value);

    setCode(
      course && term
        ? `${course.code}-${term.code}`.slice(0, 64)
        : ''
    );
  }

  async function createOffering() {
    if (saving || loading || failed) return;

    if (
      !courses.some(item => item.id === courseId) ||
      !terms.some(item => item.id === termId) ||
      !code.trim() ||
      code.trim().length > 64
    ) return;

    setSaving(true);
    setMessage('');
    setSaveFailed(false);

    try {
      await apiClient.post(
        `${base}/courses/${encodeURIComponent(courseId)}/offerings`,
        { termId, code: code.trim() }
      );

      setMessage(
        t('تم طرح المقرر بنجاح.', 'Course offering created.')
      );

      setCourseId('');
      setTermId('');
      setCode('');
      setRevision(value => value + 1);

    } catch {
      setSaveFailed(true);

      setMessage(
        t('تعذر طرح المقرر.', 'Unable to create offering.')
      );
    } finally {
      setSaving(false);
    }
  }

  async function openOffering(item: Offering) {
    if (
      saving ||
      loading ||
      failed ||
      item.status !== 'planned' ||
      item.termStatus !== 'active'
    ) return;

    setSaving(true);
    setMessage('');
    setSaveFailed(false);

    try {
      await apiClient.post(
        `${base}/offerings/${encodeURIComponent(item.id)}/open`,
        {}
      );

      setMessage(
        t('تم فتح المقرر بنجاح.', 'Course offering opened.')
      );

      setRevision(value => value + 1);

    } catch {
      setSaveFailed(true);

      setMessage(
        t('تعذر فتح المقرر.', 'Unable to open offering.')
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel>
      <div className="space-y-5">
        <h2 className="text-xl font-bold text-[#09294D]">
          {t('التقويم وطرح المقررات', 'Calendar and offerings')}
        </h2>

        <Button
          variant="secondary"
          disabled={saving || loading}
          onClick={() => setRevision(value => value + 1)}
        >
          {t('تحديث البيانات', 'Refresh')}
        </Button>

        {loading ? (
          <p role="status">
            {t('جاري التحميل...', 'Loading...')}
          </p>
        ) : failed ? (
          <p role="alert" className="text-red-700">
            {t('تعذر تحميل البيانات.', 'Unable to load data.')}
          </p>
        ) : (
          <>
            <div className="space-y-3">
              <h3 className="font-bold">
                {t('الفصول الدراسية', 'Academic terms')}
              </h3>

              {terms.map(item => (
                <div
                  key={item.id}
                  className="rounded-lg border p-3"
                >
                  <p className="font-medium">{name(item)}</p>

                  <p className="text-sm text-slate-600">
                    {String(item.startsOn).slice(0, 10)}
                    {' — '}
                    {String(item.endsOn).slice(0, 10)}
                  </p>

                  <p className="text-sm">
                    {item.status === 'active'
                      ? t('نشط', 'Active')
                      : t('مخطط', 'Planned')}
                  </p>
                </div>
              ))}

              {!terms.length && (
                <p className="text-amber-700">
                  {t(
                    'يجب على مدير النظام إنشاء فصل دراسي أولًا.',
                    'The system administrator must create a term first.'
                  )}
                </p>
              )}
            </div>

            <div className="space-y-3 border-t pt-4">
              <h3 className="font-bold">
                {t('طرح مقرر جديد', 'Create course offering')}
              </h3>

              <label className="block space-y-2">
                <span>{t('المقرر', 'Course')}</span>

                <select
                  className="block w-full rounded-lg border p-3"
                  value={courseId}
                  disabled={saving}
                  onChange={event => selectCourse(event.target.value)}
                >
                  <option value="">
                    {t('اختر المقرر', 'Select course')}
                  </option>

                  {courses.map(item => (
                    <option key={item.id} value={item.id}>
                      {name(item)} — {item.code}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-2">
                <span>{t('الفصل الدراسي', 'Academic term')}</span>

                <select
                  className="block w-full rounded-lg border p-3"
                  value={termId}
                  disabled={saving}
                  onChange={event => selectTerm(event.target.value)}
                >
                  <option value="">
                    {t('اختر الفصل', 'Select term')}
                  </option>

                  {terms.map(item => (
                    <option key={item.id} value={item.id}>
                      {name(item)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-2">
                <span>{t('رمز الطرح', 'Offering code')}</span>

                <Input
                  value={code}
                  maxLength={64}
                  disabled={saving}
                  onChange={event => setCode(event.target.value)}
                />
              </label>

              <Button
                loading={saving}
                disabled={!courseId || !termId || !code.trim()}
                onClick={createOffering}
              >
                {t('طرح المقرر', 'Create offering')}
              </Button>
            </div>

            <div className="space-y-3 border-t pt-4">
              <h3 className="font-bold">
                {t('المقررات المطروحة', 'Course offerings')}
              </h3>

              {offerings.map(item => (
                <div
                  key={item.id}
                  className="space-y-2 rounded-lg border p-4"
                >
                  <p className="font-bold">
                    {isAr ? item.courseNameAr : item.courseNameEn}
                  </p>

                  <p className="text-sm text-slate-600">
                    {isAr ? item.termNameAr : item.termNameEn}
                    {' — '}
                    {item.code}
                  </p>

                  {item.status === 'open' ? (
                    <p className="text-green-700">
                      {t('المقرر مفتوح', 'Offering open')}
                    </p>
                  ) : (
                    <Button
                      variant="secondary"
                      disabled={
                        saving || item.termStatus !== 'active'
                      }
                      onClick={() => openOffering(item)}
                    >
                      {t('فتح المقرر', 'Open offering')}
                    </Button>
                  )}

                  {item.termStatus !== 'active' && (
                    <p className="text-sm text-amber-700">
                      {t(
                        'بانتظار تفعيل الفصل الدراسي.',
                        'Waiting for term activation.'
                      )}
                    </p>
                  )}
                </div>
              ))}

              {!offerings.length && (
                <p>{t('لا توجد مقررات مطروحة.', 'No offerings.')}</p>
              )}
            </div>
          </>
        )}

        {message && (
          <p
            role={saveFailed ? 'alert' : 'status'}
            className={
              saveFailed ? 'text-red-700' : 'text-green-700'
            }
          >
            {message}
          </p>
        )}
      </div>
    </Panel>
  );
}
