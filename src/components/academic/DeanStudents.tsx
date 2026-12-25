import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { Button, Panel } from '../ui/primitives';

interface NamedRecord {
  id: string;
  nameAr: string;
  nameEn: string;
}

interface Program extends NamedRecord {
  code: string;
  status: string;
  departmentNameAr: string;
  departmentNameEn: string;
}

interface Student extends NamedRecord {
  programId: string;
  programNameAr: string;
  programNameEn: string;
  departmentNameAr: string;
  departmentNameEn: string;
}

const base = '/dean/college';

const selectClass =
  'block w-full rounded-lg border border-slate-300 bg-white p-3';

export function DeanStudents({
  isAr,
}: {
  isAr: boolean;
}) {
  const t = (ar: string, en: string) => isAr ? ar : en;

  const [students, setStudents] = useState<Student[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [candidates, setCandidates] = useState<NamedRecord[]>([]);

  const [programId, setProgramId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [filter, setFilter] = useState('');

  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [failed, setFailed] = useState(false);
  const [candidateFailed, setCandidateFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const [revision, setRevision] = useState(0);
  const [candidateRevision, setCandidateRevision] = useState(0);
  const [message, setMessage] = useState('');

  const name = (row: NamedRecord) =>
    (isAr ? row.nameAr : row.nameEn) ||
    row.nameAr ||
    row.nameEn ||
    t('اسم غير مسجل', 'Unnamed user');

  useEffect(() => {
    let active = true;

    setLoading(true);
    setFailed(false);

    Promise.all([
      apiClient.get<Student[]>(base + '/students'),
      apiClient.get<Program[]>(base + '/programs'),
    ])
      .then(([studentRows, programRows]) => {
        if (!Array.isArray(studentRows) ||
            !Array.isArray(programRows)) {
          throw new Error('Invalid student response');
        }

        if (!active) return;

        setStudents(studentRows);
        setPrograms(programRows);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    let active = true;

    setCandidates([]);
    setStudentId('');
    setCandidateFailed(false);
    setCandidateLoading(false);

    if (!editing || !programId) return;

    setCandidateLoading(true);

    apiClient.get<NamedRecord[]>(
      base + '/student-candidates?programId=' +
      encodeURIComponent(programId)
    )
      .then(rows => {
        if (!Array.isArray(rows)) {
          throw new Error('Invalid candidate response');
        }

        if (active) setCandidates(rows);
      })
      .catch(() => {
        if (active) setCandidateFailed(true);
      })
      .finally(() => {
        if (active) setCandidateLoading(false);
      });

    return () => { active = false; };
  }, [editing, programId, candidateRevision]);

  function openForm() {
    setMessage('');
    setSaveFailed(false);
    setProgramId('');
    setStudentId('');
    setEditing(true);
  }

  function closeForm() {
    if (saving) return;

    setEditing(false);
    setProgramId('');
    setStudentId('');
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      saving ||
      loading ||
      failed ||
      candidateLoading ||
      candidateFailed ||
      !programId ||
      !studentId ||
      !candidates.some(row => row.id === studentId) ||
      !programs.some(row =>
        row.id === programId && row.status === 'active'
      )
    ) return;

    setSaving(true);
    setMessage('');
    setSaveFailed(false);

    try {
      await apiClient.post(
        base + '/students/' +
        encodeURIComponent(studentId) +
        '/placement',
        { programId },
      );

      setEditing(false);
      setProgramId('');
      setStudentId('');

      setMessage(t(
        'تم إسناد الطالب إلى التخصص بنجاح',
        'Student assigned successfully',
      ));

      setRevision(value => value + 1);
    } catch {
      setSaveFailed(true);

      setMessage(t(
        'تعذر إسناد الطالب. تحقق من حالته وتخصصه الحالي.',
        'Unable to assign student. Check current placement.',
      ));
    } finally {
      setSaving(false);
    }
  }

  const activePrograms = programs.filter(
    row => row.status === 'active'
  );

  const visibleStudents = students.filter(
    row => !filter || row.programId === filter
  );

  return (
    <Panel className="space-y-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#09294D]">
            {t('إدارة الطلاب', 'Student management')}
          </h2>
          {!loading && !failed && (
            <p className="mt-1 text-sm text-slate-600">
              {t('إجمالي الطلاب', 'Total students')}: {students.length}
            </p>
          )}
        </div>

        <Button
          disabled={loading || failed || saving || editing ||
            activePrograms.length === 0}
          onClick={openForm}
        >
          {t('إسناد طالب', 'Assign student')}
        </Button>
      </div>

      {loading ? (
        <p role="status">
          {t('جارٍ تحميل الطلاب...', 'Loading students...')}
        </p>
      ) : failed ? (
        <div className="space-y-3">
          <p role="alert" className="text-red-700">
            {t('تعذر تحميل الطلاب', 'Unable to load students')}
          </p>
          <Button onClick={() => setRevision(value => value + 1)}>
            {t('إعادة المحاولة', 'Retry')}
          </Button>
        </div>
      ) : (
        <>
          {!activePrograms.length && (
            <p className="rounded-lg bg-slate-50 p-4">
              {t(
                'أضف تخصصًا أكاديميًا نشطًا أولاً.',
                'Create an active academic program first.',
              )}
            </p>
          )}

          {editing && (
            <form
              onSubmit={save}
              className="space-y-4 rounded-xl border bg-slate-50 p-4"
            >
              <h3 className="font-bold">
                {t('إسناد طالب إلى تخصص', 'Assign student to program')}
              </h3>

              <fieldset disabled={saving} className="space-y-4">
                <label className="block space-y-2">
                  <span>{t('التخصص', 'Program')}</span>
                  <select
                    required
                    className={selectClass}
                    value={programId}
                    onChange={event => {
                      setProgramId(event.target.value);
                      setStudentId('');
                      setCandidates([]);
                    }}
                  >
                    <option value="">
                      {t('اختر التخصص', 'Select program')}
                    </option>
                    {activePrograms.map(row => (
                      <option key={row.id} value={row.id}>
                        {name(row)} — {isAr
                          ? row.departmentNameAr
                          : row.departmentNameEn}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-2">
                  <span>{t('اسم الطالب', 'Student name')}</span>
                  <select
                    required
                    className={selectClass}
                    value={studentId}
                    disabled={!programId ||
                      candidateLoading ||
                      candidateFailed}
                    onChange={event => setStudentId(event.target.value)}
                  >
                    <option value="">
                      {candidateLoading
                        ? t('جارٍ تحميل الأسماء...', 'Loading names...')
                        : t('اختر الطالب', 'Select student')}
                    </option>

                    {candidates.map(row => (
                      <option key={row.id} value={row.id}>
                        {name(row)}
                        {candidates.some(other =>
                          other.id !== row.id &&
                          name(other) === name(row)
                        ) ? ` (${row.id.slice(0, 8)})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>

              {candidateFailed && (
                <div className="space-y-2">
                  <p role="alert" className="text-red-700">
                    {t('تعذر تحميل الأسماء', 'Unable to load candidates')}
                  </p>
                  <Button
                    variant="secondary"
                    disabled={saving}
                    onClick={() =>
                      setCandidateRevision(value => value + 1)
                    }
                  >
                    {t('إعادة المحاولة', 'Retry')}
                  </Button>
                </div>
              )}

              {programId &&
                !candidateLoading &&
                !candidateFailed &&
                !candidates.length && (
                  <p className="text-slate-600">
                    {t(
                      'لا يوجد طلاب متاحون للإسناد حاليًا.',
                      'No eligible students available.',
                    )}
                  </p>
              )}

              <div className="flex flex-wrap gap-3">
                <Button
                  type="submit"
                  loading={saving}
                  disabled={!programId || !studentId ||
                    candidateLoading || candidateFailed}
                >
                  {t('تأكيد الإسناد', 'Confirm assignment')}
                </Button>

                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={closeForm}
                >
                  {t('إلغاء', 'Cancel')}
                </Button>
              </div>
            </form>
          )}

          <label className="block space-y-2">
            <span>{t('عرض الطلاب حسب التخصص', 'Filter by program')}</span>
            <select
              className={selectClass}
              value={filter}
              onChange={event => setFilter(event.target.value)}
            >
              <option value="">
                {t('جميع التخصصات', 'All programs')}
              </option>

              {programs.map(row => (
                <option key={row.id} value={row.id}>
                  {name(row)}
                </option>
              ))}
            </select>
          </label>

          {!visibleStudents.length ? (
            <p className="rounded-lg bg-slate-50 p-4 text-slate-600">
              {t('لا يوجد طلاب مسندون', 'No assigned students')}
            </p>
          ) : (
            <div className="space-y-3">
              {visibleStudents.map(row => (
                <article
                  key={`${row.id}:${row.programId}`}
                  className="rounded-xl border p-4"
                >
                  <h3 className="font-bold text-[#09294D]">
                    {name(row)}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600">
                    {t('القسم', 'Department')}: {isAr
                      ? row.departmentNameAr
                      : row.departmentNameEn}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {t('التخصص', 'Program')}: {isAr
                      ? row.programNameAr
                      : row.programNameEn}
                  </p>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {message && (
        <p
          role={saveFailed ? 'alert' : 'status'}
          className={saveFailed ? 'text-red-700' : 'text-green-700'}
        >
          {message}
        </p>
      )}
    </Panel>
  );
}
