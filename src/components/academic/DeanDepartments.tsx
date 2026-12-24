import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { Button, Input, Panel } from '../ui/primitives';

interface Department {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  status: string;
}

const endpoint = '/dean/college/departments';

const emptyForm = {
  code: '',
  nameAr: '',
  nameEn: '',
};

export function DeanDepartments({ isAr }: { isAr: boolean }) {
  const t = (ar: string, en: string) => isAr ? ar : en;

  const [items, setItems] = useState<Department[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);

    try {
      const data = await apiClient.get<Department[]>(endpoint);

      if (!Array.isArray(data)) {
        throw new Error('Invalid department response');
      }

      setItems(data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openForm(item?: Department) {
    setMessage('');
    setForm(item ? {
      code: item.code,
      nameAr: item.nameAr,
      nameEn: item.nameEn,
    } : emptyForm);

    setEditing(item?.id ?? 'new');
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();

    if (!editing || saving) return;

    setSaving(true);
    setMessage('');

    const names = {
      nameAr: form.nameAr.trim(),
      nameEn: form.nameEn.trim(),
    };

    try {
      if (editing === 'new') {
        await apiClient.post(endpoint, {
          ...names,
          code: form.code.trim(),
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

      await load();
    } catch {
      setMessage(t(
        'تعذر الحفظ. تحقق من البيانات وعدم تكرار الرمز.',
        'Unable to save. Check the values and code.',
      ));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#09294D]">
          {t('الأقسام الأكاديمية', 'Academic departments')}
        </h2>

        <Button
          disabled={loading || saving || error}
          onClick={() => openForm()}
        >
          {t('إضافة قسم', 'Add department')}
        </Button>
      </div>

      {message && <p role="status">{message}</p>}

      {editing !== null && (
        <form onSubmit={save} className="space-y-3 rounded-xl border p-4">
          <h3 className="font-bold">
            {editing === 'new'
              ? t('إضافة قسم جديد', 'New department')
              : t('تعديل القسم', 'Edit department')}
          </h3>

          <label className="block">
            {t('رمز القسم', 'Department code')}
            <Input
              required
              maxLength={64}
              disabled={editing !== 'new' || saving}
              value={form.code}
              onChange={e => setForm({
                ...form, code: e.target.value,
              })}
            />
          </label>

          <label className="block">
            {t('اسم القسم بالعربية', 'Arabic name')}
            <Input
              required
              maxLength={255}
              disabled={saving}
              value={form.nameAr}
              onChange={e => setForm({
                ...form, nameAr: e.target.value,
              })}
            />
          </label>

          <label className="block">
            {t('اسم القسم بالإنجليزية', 'English name')}
            <Input
              required
              maxLength={255}
              disabled={saving}
              value={form.nameEn}
              onChange={e => setForm({
                ...form, nameEn: e.target.value,
              })}
            />
          </label>

          <div className="flex gap-2">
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

      {loading ? (
        <p role="status">
          {t('جارٍ تحميل الأقسام...', 'Loading departments...')}
        </p>
      ) : error ? (
        <div role="alert" className="space-y-2">
          <p>{t('تعذر تحميل الأقسام', 'Unable to load departments')}</p>
          <Button variant="secondary" onClick={() => void load()}>
            {t('إعادة المحاولة', 'Retry')}
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p>{t('لا توجد أقسام حتى الآن', 'No departments yet')}</p>
      ) : (
        items.map(item => (
          <div
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
          >
            <div>
              <h3 className="font-bold">
                {isAr ? item.nameAr : item.nameEn}
              </h3>
              <p className="text-sm text-slate-500">
                {item.code}
              </p>
              <p className="text-sm">
                {item.status === 'active'
                  ? t('نشط', 'Active')
                  : t('غير نشط', 'Inactive')}
              </p>
            </div>

            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => openForm(item)}
            >
              {t('تعديل', 'Edit')}
            </Button>
          </div>
        ))
      )}
    </Panel>
  );
}
