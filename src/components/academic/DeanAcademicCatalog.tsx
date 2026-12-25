import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { Button, Input, Panel } from '../ui/primitives';

type Kind = 'departments' | 'programs' | 'courses';

interface NamedRecord {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  status?: string;
  departmentId?: string;
  departmentNameAr?: string;
  departmentNameEn?: string;
}

interface CatalogData {
  departments: NamedRecord[];
  programs: NamedRecord[];
  courses: NamedRecord[];
  credentials: NamedRecord[];
}

const base = '/dean/college';

const emptyData: CatalogData = {
  departments: [],
  programs: [],
  courses: [],
  credentials: [],
};

const emptyForm = {
  code: '',
  nameAr: '',
  nameEn: '',
  parentId: '',
  credentialLevelId: '',
};

const selectClass =
  'w-full rounded-lg border border-slate-300 bg-white p-3 text-sm';

export function DeanAcademicCatalog({
  isAr,
}: {
  isAr: boolean;
}) {
  const t = (ar: string, en: string) => isAr ? ar : en;

  const [kind, setKind] = useState<Kind>('departments');
  const [data, setData] = useState<CatalogData>(emptyData);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState('');
  const [message, setMessage] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);

  const titles: Record<Kind, string> = {
    departments: t('الأقسام', 'Departments'),
    programs: t('التخصصات', 'Programs'),
    courses: t('المقررات', 'Courses'),
  };

  const name = (row: NamedRecord) =>
    (isAr ? row.nameAr : row.nameEn) || row.code;

  useEffect(() => {
    let active = true;

    setLoading(true);
    setFailed(false);

    Promise.all([
      apiClient.get<NamedRecord[]>(base + '/departments'),
      apiClient.get<NamedRecord[]>(base + '/programs'),
      apiClient.get<NamedRecord[]>(base + '/courses'),
      apiClient.get<NamedRecord[]>(base + '/credential-levels'),
    ])
      .then(([departments, programs, courses, credentials]) => {
        if (![departments, programs, courses, credentials]
          .every(Array.isArray)) {
          throw new Error('Invalid catalog response');
        }

        if (active) {
          setData({ departments, programs, courses, credentials });
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [revision]);

  function switchKind(next: Kind) {
    if (saving) return;

    setKind(next);
    setEditing(null);
    setForm(emptyForm);
    setFilter('');
    setMessage('');
    setSaveFailed(false);
  }

  function openForm(row?: NamedRecord) {
    setMessage('');
    setSaveFailed(false);
    setEditing(row?.id ?? 'new');

    setForm(row ? {
      code: row.code,
      nameAr: row.nameAr,
      nameEn: row.nameEn,
      parentId: row.departmentId ?? '',
      credentialLevelId: '',
    } : {
      ...emptyForm,
      parentId: filter,
    });
  }

  function update(
    field: keyof typeof emptyForm,
    value: string,
  ) {
    setForm(previous => ({ ...previous, [field]: value }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editing || saving || loading || failed) return;

    const names = {
      nameAr: form.nameAr.trim(),
      nameEn: form.nameEn.trim(),
    };

    if (!names.nameAr || !names.nameEn) return;

    if (editing === 'new') {
      if (!form.code.trim()) return;

      if (kind !== 'departments' &&
        !data.departments.some(row =>
          row.id === form.parentId && row.status === 'active'
        )) return;

      if (kind === 'programs' &&
        !data.credentials.some(row =>
          row.id === form.credentialLevelId
        )) return;
    }

    setSaving(true);
    setMessage('');
    setSaveFailed(false);

    try {
      const endpoint = `${base}/${kind}`;

      if (editing === 'new') {
        await apiClient.post(endpoint, {
          ...names,
          code: form.code.trim(),
          ...(kind !== 'departments'
            ? { parentId: form.parentId } : {}),
          ...(kind === 'programs'
            ? { credentialLevelId: form.credentialLevelId } : {}),
        });
      } else {
        await apiClient.post(
          `${endpoint}/${encodeURIComponent(editing)}/rename`,
          names,
        );
      }

      setEditing(null);
      setForm(emptyForm);
      setMessage(t('تم الحفظ بنجاح', 'Saved successfully'));
      setRevision(value => value + 1);
    } catch {
      setSaveFailed(true);
      setMessage(t(
        'تعذر الحفظ. تحقق من البيانات والصلاحيات والرمز.',
        'Unable to save. Check values, permissions and code.',
      ));
    } finally {
      setSaving(false);
    }
  }

  const rows = data[kind].filter(row =>
    kind === 'departments' ||
    !filter ||
    row.departmentId === filter
  );

  const activeDepartments = data.departments.filter(
    row => row.status === 'active'
  );

  return (
    <Panel className="space-y-5">

      <h2 className="text-xl font-bold text-[#09294D]">
        {t('الإدارة الأكاديمية', 'Academic management')}
      </h2>

      <nav className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        aria-label={t('الإدارة الأكاديمية', 'Academic management')}>
        {(Object.keys(titles) as Kind[]).map(key => (
          <button
            key={key}
            type="button"
            disabled={saving}
            aria-pressed={kind === key}
            onClick={() => switchKind(key)}
            className={
              'rounded-xl border p-4 text-start ' +
              (kind === key
                ? 'bg-[#09294D] text-white'
                : 'bg-slate-50 text-[#09294D]')
            }
          >
            <span className="block font-bold">
              {titles[key]}
            </span>
            <span className="mt-2 block text-2xl">
              {loading || failed ? '—' : data[key].length}
            </span>
          </button>
        ))}
      </nav>

      {loading ? (
        <p role="status">{t('جارٍ التحميل...', 'Loading...')}</p>
      ) : failed ? (
        <div className="space-y-3">
          <p role="alert" className="text-red-700">
            {t('تعذر تحميل البيانات الأكاديمية', 'Unable to load catalog')}
          </p>
          <Button onClick={() => setRevision(value => value + 1)}>
            {t('إعادة المحاولة', 'Retry')}
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold">{titles[kind]}</h3>
            <Button
              disabled={saving || Boolean(editing)}
              onClick={() => openForm()}
            >
              {t('إضافة جديد', 'Add new')}
            </Button>
          </div>

          {kind !== 'departments' && (
            <label className="block space-y-2">
              <span>{t('تصفية حسب القسم', 'Filter by department')}</span>
              <select
                className={selectClass}
                value={filter}
                disabled={saving || Boolean(editing)}
                onChange={event => setFilter(event.target.value)}
              >
                <option value="">{t('جميع الأقسام', 'All departments')}</option>
                {data.departments.map(row => (
                  <option key={row.id} value={row.id}>{name(row)}</option>
                ))}
              </select>
            </label>
          )}

          {editing && (
            <form
              onSubmit={save}
              className="space-y-4 rounded-xl border bg-slate-50 p-4"
            >
              <h3 className="font-bold">
                {editing === 'new'
                  ? t('إضافة سجل أكاديمي', 'Add academic record')
                  : t('تعديل الاسم', 'Rename record')}
              </h3>

              <fieldset disabled={saving} className="space-y-4">
                <label className="block space-y-2">
                  <span>{t('الرمز', 'Code')}</span>
                  <Input
                    required
                    maxLength={64}
                    disabled={editing !== 'new'}
                    value={form.code}
                    onChange={event => update('code', event.target.value)}
                  />
                </label>

                <label className="block space-y-2">
                  <span>{t('الاسم بالعربية', 'Arabic name')}</span>
                  <Input
                    required
                    maxLength={255}
                    value={form.nameAr}
                    onChange={event => update('nameAr', event.target.value)}
                  />
                </label>

                <label className="block space-y-2">
                  <span>{t('الاسم بالإنجليزية', 'English name')}</span>
                  <Input
                    required
                    maxLength={255}
                    value={form.nameEn}
                    onChange={event => update('nameEn', event.target.value)}
                  />
                </label>

                {editing === 'new' && kind !== 'departments' && (
                  <label className="block space-y-2">
                    <span>{t('القسم الأكاديمي', 'Department')}</span>
                    <select
                      required
                      className={selectClass}
                      value={form.parentId}
                      onChange={event => update('parentId', event.target.value)}
                    >
                      <option value="">{t('اختر القسم', 'Select department')}</option>
                      {activeDepartments.map(row => (
                        <option key={row.id} value={row.id}>{name(row)}</option>
                      ))}
                    </select>
                  </label>
                )}

                {editing === 'new' && kind === 'programs' && (
                  <label className="block space-y-2">
                    <span>{t('المؤهل الأكاديمي', 'Credential level')}</span>
                    <select
                      required
                      className={selectClass}
                      value={form.credentialLevelId}
                      onChange={event => update('credentialLevelId', event.target.value)}
                    >
                      <option value="">{t('اختر المؤهل', 'Select credential')}</option>
                      {data.credentials.map(row => (
                        <option key={row.id} value={row.id}>{name(row)}</option>
                      ))}
                    </select>
                    {!data.credentials.length && (
                      <p className="text-amber-700">
                        {t(
                          'يجب على مدير النظام إضافة مؤهل أكاديمي أولاً.',
                          'The system administrator must add a credential first.',
                        )}
                      </p>
                    )}
                  </label>
                )}
              </fieldset>

              <div className="flex flex-wrap gap-3">
                <Button type="submit" loading={saving}>
                  {t('حفظ', 'Save')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => setEditing(null)}
                >
                  {t('إلغاء', 'Cancel')}
                </Button>
              </div>
            </form>
          )}

          {!rows.length ? (
            <p className="rounded-lg bg-slate-50 p-4 text-slate-600">
              {t('لا توجد سجلات حتى الآن', 'No records yet')}
            </p>
          ) : (
            <div className="space-y-3">
              {rows.map(row => (
                <article
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
                >
                  <div>
                    <h4 className="font-bold text-[#09294D]">
                      {name(row)}
                    </h4>
                    <p className="text-sm text-slate-500">
                      {row.code}
                      {row.departmentId && (
                        <> — {isAr
                          ? row.departmentNameAr
                          : row.departmentNameEn}</>
                      )}
                    </p>
                    <p className="text-sm">
                      {row.status === 'active'
                        ? t('نشط', 'Active')
                        : row.status === 'inactive'
                          ? t('غير نشط', 'Inactive')
                          : row.status}
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    disabled={saving || Boolean(editing)}
                    onClick={() => openForm(row)}
                  >
                    {t('تعديل', 'Edit')}
                  </Button>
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
