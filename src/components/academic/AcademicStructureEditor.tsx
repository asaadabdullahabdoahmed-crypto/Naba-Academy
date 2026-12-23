import React, { useEffect, useState } from 'react';
import { ApiError, apiClient } from '../../services/apiClient';
import { academicCatalogClient } from '../../services/academicCatalogClient';
import type { CredentialLevelCatalogItem } from '../../contracts/academicCatalog';

export type StructureKind = 'universities' | 'colleges' | 'departments' | 'programs' | 'credentials' | 'courses';
type EditableRow = { id: string; code: string; nameAr: string; nameEn: string };
export type StructureEditorTarget = { kind: StructureKind; parentId?: string; row?: EditableRow };

type Props = StructureEditorTarget & {
  isAr: boolean;
  onSaved: () => void;
  onCancel: () => void;
};

export function AcademicStructureEditor({ kind, parentId, row, isAr, onSaved, onCancel }: Props) {
  const editing = Boolean(row);
  const requiresParent = !editing && ['colleges', 'departments', 'programs', 'courses'].includes(kind);
  const [code, setCode] = useState(row?.code ?? '');
  const [nameAr, setNameAr] = useState(row?.nameAr ?? '');
  const [nameEn, setNameEn] = useState(row?.nameEn ?? '');
  const [level, setLevel] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [levels, setLevels] = useState<CredentialLevelCatalogItem[]>([]);
  const [parentName, setParentName] = useState('');
  const [loading, setLoading] = useState(requiresParent || (!editing && kind === 'programs'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const t = (ar: string, en: string) => isAr ? ar : en;

  useEffect(() => {
    if (editing || !requiresParent) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const load = async () => {
      if (!parentId) throw new Error('missing parent');
      const parent = kind === 'colleges'
        ? await academicCatalogClient.getUniversity(parentId, controller.signal)
        : kind === 'departments'
          ? await academicCatalogClient.getCollege(parentId, controller.signal)
          : await academicCatalogClient.getDepartment(parentId, controller.signal);
      const credentials = kind === 'programs'
        ? await academicCatalogClient.listCredentialLevels({ page: 1, pageSize: 100 }, controller.signal)
        : null;
      if (!controller.signal.aborted) {
        setParentName(isAr ? parent.nameAr : parent.nameEn);
        if (credentials) {
          const activeLevels = credentials.data.filter(item => item.status === 'active');
          setLevels(activeLevels);
          if (credentials.meta.totalItems === 1 && activeLevels.length === 1) setLevel(activeLevels[0].id);
        }
      }
    };
    void load().catch(() => {
      if (!controller.signal.aborted) {
        setParentName('');
        setError(isAr ? 'اختر سجلاً أباً متاحاً وحاول مجدداً.' : 'Select an available parent and try again.');
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [kind, parentId, editing, requiresParent, isAr]);

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || loading || (requiresParent && !parentName)) return;
    const names = { nameAr: nameAr.trim(), nameEn: nameEn.trim() };
    setBusy(true);
    setError('');
    try {
      const base = '/admin/academic-structure/' + kind;
      if (row) {
        await apiClient.post<{ id: string }>(base + '/' + encodeURIComponent(row.id) + '/rename', names);
      } else {
        await apiClient.post<{ id: string }>(base, {
          ...names, code: code.trim(),
          ...(requiresParent ? { parentId } : {}),
          ...(kind === 'programs' ? { credentialLevelId: level } : {}),
          ...(kind === 'credentials' ? { sortOrder } : {}),
        });
      }
      onSaved();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setError(status === 409 ? t('الرمز مستخدم مسبقاً.', 'Code already exists.') :
        status === 403 ? t('ليست لديك صلاحية التعديل.', 'You are not authorized to edit.') :
        status === 503 ? t('وظائف الكتابة غير مفعّلة.', 'Catalog writes are disabled.') :
        status === 400 ? t('تحقق من البيانات والعلاقات الأكاديمية.', 'Check the data and academic relationships.') :
        t('تعذر الحفظ. تحقق من الاتصال والبيانات.', 'Could not save. Check the connection and the data.'));
    } finally { setBusy(false); }
  };

  const field = 'w-full rounded-lg border border-[#DCE3EB] bg-white px-3 py-2 text-sm';
  const nameLimit = kind === 'credentials' ? 120 : 255;
  return (
    <form onSubmit={save} className="rounded-2xl border border-[#DCE3EB] bg-white p-5 space-y-4" aria-label={t('إدارة سجل أكاديمي', 'Manage catalog record')}>
      <h2 className="font-bold text-[#102033]">{editing ? t('تعديل الاسم', 'Rename record') : kind === 'courses' ? t('إضافة مقرر', 'Add course') : t('إضافة سجل أكاديمي', 'Add catalog record')}</h2>
      {requiresParent && <p className="text-sm text-slate-600">{t('المستوى الأب:', 'Parent:')} {loading ? t('جار التحميل…', 'Loading…') : parentName || t('غير محدد', 'Not selected')}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <label className="block space-y-1 text-sm">
        <span>{t('الرمز', 'Code')}</span>
        <input className={field} required readOnly={editing} maxLength={kind === 'credentials' ? 32 : 64} value={code} onChange={e => setCode(e.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">
        <span>{t('الاسم بالعربية', 'Arabic name')}</span>
        <input dir="rtl" className={field} required maxLength={nameLimit} value={nameAr} onChange={e => setNameAr(e.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">
        <span>{t('الاسم بالإنجليزية', 'English name')}</span>
        <input dir="ltr" className={field} required maxLength={nameLimit} value={nameEn} onChange={e => setNameEn(e.target.value)} />
      </label>
      {!editing && kind === 'programs' && (
        <label className="block space-y-1 text-sm">
          <span>{t('مستوى المؤهل', 'Credential level')}</span>
          <select className={field} required value={level} onChange={e => setLevel(e.target.value)}>
            <option value="">{t('اختر مؤهلاً معتمداً', 'Select an approved level')}</option>
            {levels.map(item => <option key={item.id} value={item.id}>{isAr ? item.nameAr : item.nameEn}</option>)}
          </select>
          {!loading && !levels.length && <span role="status" className="text-amber-700">{t('أضف مستوى مؤهل معتمدًا أولًا.', 'Create an approved credential level first.')}</span>}
        </label>
      )}
      {!editing && kind === 'credentials' && (
        <label className="block space-y-1 text-sm">
          <span>{t('ترتيب العرض', 'Display order')}</span>
          <input type="number" className={field} min={0} max={100000} required value={sortOrder} onChange={e => setSortOrder(Number(e.target.value))} />
        </label>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || loading || (requiresParent && !parentName) || (!editing && kind === 'programs' && !level)} className="rounded-lg bg-[#082B50] px-4 py-2 font-bold text-white disabled:opacity-40">
          {busy ? t('جار الحفظ…', 'Saving…') : t('حفظ', 'Save')}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className="rounded-lg border px-4 py-2">{t('إلغاء', 'Cancel')}</button>
      </div>
    </form>
  );
}
