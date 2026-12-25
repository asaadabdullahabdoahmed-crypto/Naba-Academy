import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { Button, Panel } from '../ui/primitives';

interface Instructor {
  id: string;
  nameAr: string;
  nameEn: string;
  departmentId: string;
  departmentNameAr: string;
  departmentNameEn: string;
}

export function DeanInstructors({
  isAr,
}: {
  isAr: boolean;
}) {
  const t = (ar: string, en: string) => isAr ? ar : en;

  const [rows, setRows] = useState<Instructor[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [department, setDepartment] = useState('');

  useEffect(() => {
    let active = true;

    setLoading(true);
    setFailed(false);

    apiClient.get<Instructor[]>('/dean/college/instructors')
      .then(data => {
        if (!Array.isArray(data)) {
          throw new Error('Invalid instructor response');
        }

        if (active) setRows(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [revision]);

  const departments = Array.from(
    new Map(rows.map(row => [
      row.departmentId,
      isAr ? row.departmentNameAr : row.departmentNameEn,
    ])).entries()
  );

  const filtered = rows.filter(row =>
    !department || row.departmentId === department
  );

  const total = new Set(rows.map(row => row.id)).size;

  return (
    <Panel className="space-y-5">
      <h2 className="text-xl font-bold text-[#09294D]">
        {t('إدارة المدرسين', 'Instructor management')}
      </h2>

      {loading ? (
        <p role="status">
          {t('جارٍ تحميل المدرسين...', 'Loading instructors...')}
        </p>
      ) : failed ? (
        <div className="space-y-3">
          <p role="alert" className="text-red-700">
            {t('تعذر تحميل المدرسين', 'Unable to load instructors')}
          </p>

          <Button onClick={() => setRevision(value => value + 1)}>
            {t('إعادة المحاولة', 'Retry')}
          </Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            {t('إجمالي المدرسين', 'Total instructors')}: {total}
          </p>

          <label className="block space-y-2">
            <span>{t('القسم الأكاديمي', 'Department')}</span>

            <select
              className="w-full rounded-lg border bg-white p-3"
              value={department}
              onChange={event => setDepartment(event.target.value)}
            >
              <option value="">
                {t('جميع الأقسام', 'All departments')}
              </option>

              {departments.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </label>

          {!filtered.length ? (
            <p className="rounded-lg bg-slate-50 p-4">
              {t(
                'لا يوجد مدرسون مرتبطون بهذه الأقسام.',
                'No instructors assigned to these departments.',
              )}
            </p>
          ) : (
            <div className="space-y-3">
              {filtered.map(row => (
                <article
                  key={`${row.id}:${row.departmentId}`}
                  className="rounded-xl border p-4"
                >
                  <h3 className="font-bold text-[#09294D]">
                    {(isAr ? row.nameAr : row.nameEn) ||
                      row.nameAr || row.nameEn ||
                      t('اسم غير مسجل', 'Unnamed instructor')}
                  </h3>

                  <p className="mt-2 text-sm text-slate-600">
                    {t('القسم', 'Department')}: {
                      isAr
                        ? row.departmentNameAr
                        : row.departmentNameEn
                    }
                  </p>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
