import { useEffect, useState } from 'react';
import { academicCatalogClient as catalog } from '../../services/academicCatalogClient';
import { collectPages } from '../../utils/collectPages';
import type { AcademicCatalogSummary } from '../../contracts/academicCatalog';

interface Props {
  isAr: boolean;
  includeProgram: boolean;
  onChange: (id: string) => void;
}

export function AcademicRoleScopeSelector({
  isAr,
  includeProgram,
  onChange,
}: Props) {
  const [college, setCollege] = useState('');
  const [department, setDepartment] = useState('');
  const [program, setProgram] = useState('');

  const [colleges, setColleges] = useState<AcademicCatalogSummary[]>([]);
  const [departments, setDepartments] = useState<AcademicCatalogSummary[]>([]);
  const [programs, setPrograms] = useState<AcademicCatalogSummary[]>([]);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    collectPages(
      (page, pageSize) =>
        catalog.listColleges({ page, pageSize }, controller.signal),
      controller.signal,
    ).then(items => {
      if (!controller.signal.aborted) setColleges(items);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });

    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!college) return;

    const controller = new AbortController();

    collectPages(
      (page, pageSize) =>
        catalog.listDepartments(college, { page, pageSize }, controller.signal),
      controller.signal,
    ).then(items => {
      if (!controller.signal.aborted) setDepartments(items);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });

    return () => controller.abort();
  }, [college, revision]);

  useEffect(() => {
    if (!department || !includeProgram) return;

    const controller = new AbortController();

    collectPages(
      (page, pageSize) =>
        catalog.listPrograms(department, { page, pageSize }, controller.signal),
      controller.signal,
    ).then(items => {
      if (!controller.signal.aborted) setPrograms(items);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });

    return () => controller.abort();
  }, [department, includeProgram, revision]);

  const field = (
    label: string,
    value: string,
    items: AcademicCatalogSummary[],
    change: (id: string) => void,
    disabled = false,
  ) => (
    <label className="block space-y-2 text-sm">
      <span>{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={event => change(event.target.value)}
        className="w-full rounded-lg border bg-white p-2"
      >
        <option value="">
          {isAr ? 'اختر' : 'Select'}
        </option>
        {items.map(item => (
          <option key={item.id} value={item.id}>
            {(isAr ? item.nameAr : item.nameEn)} — {item.code}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="grid gap-3">
      {error && (
        <div role="alert">
          <p className="text-sm text-rose-700">
            {isAr ? 'تعذر تحميل البيانات الأكاديمية' : 'Unable to load academic data'}
          </p>
          <button type="button" onClick={() => {
            setError(false);
            setRevision(value => value + 1);
          }}>
            {isAr ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {field(isAr ? 'الكلية' : 'College', college, colleges, id => {
        setCollege(id);
        setDepartment('');
        setProgram('');
        setDepartments([]);
        setPrograms([]);
        onChange('');
      })}

      {field(isAr ? 'القسم' : 'Department', department, departments, id => {
        setDepartment(id);
        setProgram('');
        setPrograms([]);
        onChange(includeProgram ? '' : id);
      }, !college)}

      {includeProgram && field(
        isAr ? 'البرنامج' : 'Program',
        program,
        programs,
        id => {
          setProgram(id);
          onChange(id);
        },
        !department,
      )}
    </div>
  );
}
