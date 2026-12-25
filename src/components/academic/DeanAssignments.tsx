import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { Button, Input, Panel } from '../ui/primitives';
import { collectPages } from '../../utils/collectPages';
import type { AcademicCatalogPage } from '../../contracts/academicCatalog';

type Kind = 'teacher' | 'student';

interface Offering {
  id: string;
  code: string;
  status: string;
  courseNameAr: string;
  courseNameEn: string;
  departmentNameAr: string;
  departmentNameEn: string;
  termNameAr: string;
  termNameEn: string;
  termStatus: string;
}

interface Candidate {
  id: string;
  nameAr: string;
  nameEn: string;
}

interface Section {
  id: string;
  status: string;
  capacity: number;
}

const base = '/dean/college';

const selectClass =
  'block w-full rounded-lg border border-slate-300 bg-white p-3';

export function DeanAssignments({ isAr }: { isAr: boolean }) {
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);

  const [kind, setKind] = useState<Kind>('teacher');
  const [offeringId, setOfferingId] = useState('');
  const [candidateId, setCandidateId] = useState('');
  const [capacity, setCapacity] = useState('30');

  const [loading, setLoading] = useState(true);
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [candidateFailed, setCandidateFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const [message, setMessage] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [candidateRevision, setCandidateRevision] = useState(0);

  const offering = offerings.find(item => item.id === offeringId);

  const name = (item: Candidate) =>
    (isAr ? item.nameAr : item.nameEn) ||
    item.nameAr ||
    item.nameEn ||
    item.id.slice(0, 8);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setFailed(false);

    apiClient.get<Offering[]>(`${base}/offerings`)
      .then(rows => {
        if (!Array.isArray(rows)) {
          throw new Error('Invalid offerings response');
        }

        if (!cancelled) setOfferings(rows);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();

    setCandidates([]);
    setCandidateId('');
    setCandidateFailed(false);
    setCandidateLoading(false);

    if (!offeringId) {
      return () => controller.abort();
    }

    setCandidateLoading(true);

    const url =
      `${base}/offerings/${encodeURIComponent(offeringId)}` +
      `/eligible-${kind}s`;

    collectPages(
      (page, pageSize) =>
        apiClient.get<AcademicCatalogPage<Candidate>>(
          `${url}?page=${page}&pageSize=${pageSize}`,
          { signal: controller.signal, cache: 'no-store' }
        ),
      controller.signal
    )
      .then(rows => {
        if (!controller.signal.aborted) {
          setCandidates(rows);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCandidateFailed(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCandidateLoading(false);
        }
      });

    return () => controller.abort();
  }, [offeringId, kind, candidateRevision]);

  function changeKind(value: Kind) {
    setKind(value);
    setCandidateId('');
    setCandidates([]);
    setMessage('');
  }

  function changeOffering(value: string) {
    setOfferingId(value);
    setCandidateId('');
    setCandidates([]);
    setMessage('');
  }

  async function save() {
    if (saving || !offering) return;

    if (!candidates.some(item => item.id === candidateId)) {
      return;
    }

    const seats = Number(capacity);

    if (
      !Number.isInteger(seats) ||
      seats < 1 ||
      seats > 10000
    ) {
      setSaveFailed(true);
      setMessage(isAr ? 'السعة غير صحيحة.' : 'Invalid capacity.');
      return;
    }

    setSaving(true);
    setMessage('');
    setSaveFailed(false);

    try {
      const section = await apiClient.post<Section>(
        `${base}/offerings/${encodeURIComponent(offering.id)}/default-section`,
        { capacity: seats }
      );

      if (!section?.id) {
        throw new Error('Invalid section response');
      }

      if (
        kind === 'student' &&
        (
          section.status !== 'open' ||
          offering.status !== 'open' ||
          offering.termStatus !== 'active'
        )
      ) {
        setSaveFailed(true);
        setMessage(
          isAr
            ? 'لا يمكن تسجيل الطالب قبل فتح التسجيل وتفعيل الفصل الدراسي.'
            : 'Enrollment requires an open section, open offering and active term.'
        );
        return;
      }

      const url =
        `${base}/sections/${encodeURIComponent(section.id)}`;

      if (kind === 'teacher') {
        await apiClient.post(
          `${url}/teachers`,
          { teacherUserId: candidateId }
        );
      } else {
        await apiClient.post(
          `${url}/enrollments`,
          { studentUserId: candidateId }
        );
      }

      setMessage(
        isAr
          ? kind === 'teacher'
            ? 'تم إسناد المدرس بنجاح.'
            : 'تم تسجيل الطالب بنجاح.'
          : 'Assignment saved successfully.'
      );

      setCandidateId('');
      setCandidateRevision(value => value + 1);

    } catch {
      setSaveFailed(true);
      setMessage(
        isAr
          ? 'تعذر إتمام الإسناد. تحقق من صلاحيات الحساب وحالة المقرر.'
          : 'Assignment failed. Check permissions and course status.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel>
      <div className="space-y-5">
        <h2 className="text-xl font-bold text-[#09294D]">
          {isAr ? 'الإسناد الأكاديمي' : 'Academic assignments'}
        </h2>

        <p className="text-sm text-slate-600">
          {isAr
            ? 'اختر المقرر ثم اسم المدرس أو الطالب.'
            : 'Select a course and an instructor or student.'}
        </p>

        {loading ? (
          <p role="status">
            {isAr ? 'جاري تحميل المقررات...' : 'Loading courses...'}
          </p>
        ) : failed ? (
          <div className="space-y-3">
            <p role="alert" className="text-red-700">
              {isAr ? 'تعذر تحميل المقررات.' : 'Unable to load courses.'}
            </p>

            <Button
              variant="secondary"
              onClick={() => setRevision(value => value + 1)}
            >
              {isAr ? 'إعادة المحاولة' : 'Retry'}
            </Button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={saving}
                variant={kind === 'teacher' ? 'primary' : 'secondary'}
                onClick={() => changeKind('teacher')}
              >
                {isAr ? 'إسناد مدرس' : 'Assign instructor'}
              </Button>

              <Button
                disabled={saving}
                variant={kind === 'student' ? 'primary' : 'secondary'}
                onClick={() => changeKind('student')}
              >
                {isAr ? 'تسجيل طالب' : 'Enroll student'}
              </Button>
            </div>

            <label className="block space-y-2">
              <span className="font-medium">
                {isAr ? 'المقرر الدراسي' : 'Course'}
              </span>

              <select
                className={selectClass}
                disabled={saving}
                value={offeringId}
                onChange={event => changeOffering(event.target.value)}
              >
                <option value="">
                  {isAr ? 'اختر المقرر' : 'Select course'}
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

            {!offerings.length && (
              <p className="text-amber-700">
                {isAr
                  ? 'لا توجد مقررات مطروحة متاحة للإسناد.'
                  : 'No available course offerings.'}
              </p>
            )}

            {offering && (
              <>
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="font-medium">
                    {isAr
                      ? offering.departmentNameAr
                      : offering.departmentNameEn}
                  </p>

                  <p className="mt-1 text-sm text-slate-600">
                    {isAr
                      ? offering.termNameAr
                      : offering.termNameEn}
                  </p>
                </div>

                <label className="block space-y-2">
                  <span className="font-medium">
                    {isAr
                      ? kind === 'teacher'
                        ? 'اسم المدرس'
                        : 'اسم الطالب'
                      : kind === 'teacher'
                        ? 'Instructor name'
                        : 'Student name'}
                  </span>

                  <select
                    className={selectClass}
                    value={candidateId}
                    disabled={candidateLoading || saving || candidateFailed}
                    onChange={event => setCandidateId(event.target.value)}
                  >
                    <option value="">
                      {candidateLoading
                        ? isAr ? 'جاري التحميل...' : 'Loading...'
                        : isAr ? 'اختر الاسم' : 'Select name'}
                    </option>

                    {candidates.map(item => (
                      <option key={item.id} value={item.id}>
                        {name(item)}
                        {candidates.filter(other =>
                          name(other) === name(item)
                        ).length > 1
                          ? ` (${item.id.slice(0, 8)})`
                          : ''}
                      </option>
                    ))}
                  </select>
                </label>

                {candidateFailed ? (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      setCandidateRevision(value => value + 1)
                    }
                  >
                    {isAr ? 'إعادة تحميل الأسماء' : 'Reload names'}
                  </Button>
                ) : !candidateLoading && !candidates.length ? (
                  <p className="text-amber-700">
                    {isAr
                      ? 'لا توجد أسماء مؤهلة للإسناد حاليًا.'
                      : 'No eligible candidates.'}
                  </p>
                ) : null}

                <label className="block space-y-2">
                  <span className="font-medium">
                    {isAr
                      ? 'السعة عند تجهيز مقرر جديد'
                      : 'Capacity for a new section'}
                  </span>

                  <Input
                    type="number"
                    min={1}
                    max={10000}
                    value={capacity}
                    disabled={saving}
                    onChange={event => setCapacity(event.target.value)}
                  />
                </label>

                <Button
                  loading={saving}
                  disabled={
                    saving ||
                    candidateLoading ||
                    !candidateId ||
                    candidateFailed
                  }
                  onClick={save}
                >
                  {isAr ? 'حفظ الإسناد' : 'Save assignment'}
                </Button>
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
          </>
        )}
      </div>
    </Panel>
  );
}
