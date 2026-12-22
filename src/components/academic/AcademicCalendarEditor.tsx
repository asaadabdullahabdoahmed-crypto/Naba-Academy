import React, { useCallback, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/dictionaries';
import { useAcademicReference } from '../../hooks/useAcademicReference';
import { ApiError } from '../../services/apiClient';
import { academicCalendarAdminClient as calendar } from '../../services/academicCalendarAdminClient';
import { teachingCatalogClient } from '../../services/teachingCatalogClient';

const field = 'block w-full min-w-0 rounded-lg border border-[#DCE3EB] bg-white px-3 py-2 text-sm';
const panel = 'space-y-3 rounded-xl border border-[#DCE3EB] bg-white p-4';
const button = 'rounded-lg border border-[#DCE3EB] px-3 py-2 text-sm font-semibold disabled:opacity-40';
const primary = button + ' bg-[#082B50] text-white';
const errorText = (cause: unknown, ar: boolean) => {
  const status = cause instanceof ApiError ? cause.status : 0;
  return status === 403 ? (ar ? 'ليست لديك صلاحية لهذا الإجراء.' : 'You are not authorized for this action.')
    : status === 503 ? (ar ? 'وظائف الكتابة غير مفعّلة.' : 'Catalog writes are disabled.')
      : status === 409 ? (ar ? 'يوجد رمز مكرر أو الحالة الحالية لا تسمح بالإجراء.' : 'Duplicate code or incompatible record status.')
        : status === 400 ? (ar ? 'تحقق من البيانات والتواريخ والعلاقات الأكاديمية.' : 'Check the data, dates and academic relationships.')
          : (ar ? 'تعذر الحفظ. تحقق من الاتصال وأعد المحاولة.' : 'Could not save. Check the connection and retry.');
};

/** The server independently enforces persisted permission, role and global scope. */
export function useCanManageAcademicCatalog(portal: 'admin' | 'instructor'): boolean {
  const { user } = useAuth();
  return portal === 'admin'
    && import.meta.env.VITE_ACADEMIC_CATALOG_READS_ENABLED === 'true'
    && import.meta.env.VITE_ACADEMIC_STRUCTURE_WRITES_ENABLED === 'true'
    && Boolean(user?.roles?.some(role => role.code === 'system_admin' && role.scopeType === 'global' && role.scopeId === null));
}

function Actions({ busy, onCancel, isAr }: { busy: boolean; onCancel: () => void; isAr: boolean }) {
  return <div className="flex flex-wrap gap-2">
    <button type="submit" disabled={busy} className={primary}>{busy ? (isAr ? 'جار الحفظ…' : 'Saving…') : (isAr ? 'حفظ' : 'Save')}</button>
    <button type="button" disabled={busy} onClick={onCancel} className={button}>{isAr ? 'إلغاء' : 'Cancel'}</button>
  </div>;
}

export function AcademicTermEditor({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const { isAr } = useTranslation();
  const t = (ar: string, en: string) => isAr ? ar : en;
  const [form, setForm] = useState({ code: '', nameAr: '', nameEn: '', startsOn: '', endsOn: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const update = (key: keyof typeof form, value: string) => setForm(old => ({ ...old, [key]: value }));
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    if (form.startsOn > form.endsOn) { setError(t('تاريخ النهاية يسبق البداية.', 'End date must not precede start date.')); return; }
    setBusy(true); setError('');
    try {
      await calendar.createTerm({ ...form, code: form.code.trim(), nameAr: form.nameAr.trim(), nameEn: form.nameEn.trim() });
      onSaved();
    } catch (cause) { setError(errorText(cause, isAr)); }
    finally { setBusy(false); }
  };
  return <form onSubmit={submit} className={panel} aria-label={t('إنشاء فصل أكاديمي', 'Create academic term')}>
    <h2 className="font-bold">{t('إنشاء فصل أكاديمي', 'Create academic term')}</h2>
    <p className="text-sm text-[#607086]">{t('يُحفظ الفصل بحالة مخطط حتى يتم تفعيله يدويًا.', 'The term is saved as planned until explicitly activated.')}</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <label className="block text-sm">{t('رمز الفصل', 'Term code')}<input className={field} required maxLength={64} value={form.code} onChange={e => update('code', e.target.value)} /></label>
    <label className="block text-sm">{t('الاسم بالعربية', 'Arabic name')}<input className={field} dir="rtl" required maxLength={255} value={form.nameAr} onChange={e => update('nameAr', e.target.value)} /></label>
    <label className="block text-sm">{t('الاسم بالإنجليزية', 'English name')}<input className={field} dir="ltr" required maxLength={255} value={form.nameEn} onChange={e => update('nameEn', e.target.value)} /></label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block min-w-0 text-sm">{t('تاريخ البداية', 'Start date')}<input className={field} type="date" required value={form.startsOn} onChange={e => update('startsOn', e.target.value)} /></label>
      <label className="block min-w-0 text-sm">{t('تاريخ النهاية', 'End date')}<input className={field} type="date" min={form.startsOn || undefined} required value={form.endsOn} onChange={e => update('endsOn', e.target.value)} /></label>
    </div>
    <Actions busy={busy} onCancel={onCancel} isAr={isAr} />
  </form>;
}

export function AcademicOfferingEditor({ courseId, onSaved, onCancel }: { courseId: string; onSaved: () => void; onCancel: () => void }) {
  const { isAr } = useTranslation();
  const t = (ar: string, en: string) => isAr ? ar : en;
  const [page, setPage] = useState(1);
  const [termId, setTermId] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback((signal: AbortSignal) => teachingCatalogClient.listTerms({ page, pageSize: 20 }, signal), [page]);
  const { state, retry } = useAcademicReference(load);
  const terms = state.status === 'ready' ? state.data.data.filter(term => term.status === 'planned' || term.status === 'active') : [];
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || !terms.some(term => term.id === termId)) return;
    setBusy(true); setError('');
    try { await calendar.createOffering(courseId, { code: code.trim(), termId }); onSaved(); }
    catch (cause) { setError(errorText(cause, isAr)); }
    finally { setBusy(false); }
  };
  return <form onSubmit={submit} className={panel} aria-label={t('طرح المقرر', 'Create course offering')}>
    <h3 className="font-bold">{t('طرح المقرر', 'Create course offering')}</h3>
    <p className="text-sm text-[#607086]">{t('اختر فصلًا مخططًا أو نشطًا. لن يفتح التسجيل تلقائيًا.', 'Choose a planned or active term. Enrollment is not opened automatically.')}</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <label className="block text-sm">{t('الفصل الأكاديمي', 'Academic term')}
      <select className={field} required value={termId} disabled={busy || state.status !== 'ready'} onChange={e => setTermId(e.target.value)}>
        <option value="">{state.status === 'loading' ? t('جار التحميل…', 'Loading…') : t('اختر فصلًا', 'Select a term')}</option>
        {terms.map(term => <option key={term.id} value={term.id}>{(isAr ? term.nameAr : term.nameEn) + ' · ' + term.code}</option>)}
      </select>
    </label>
    {state.status === 'ready' && <div className="flex flex-wrap items-center gap-2 text-xs text-[#607086]">
      {!terms.length && <p>{t('لا توجد فصول متاحة في هذه الصفحة.', 'No eligible terms on this page.')}</p>}
      <button type="button" className={button} disabled={busy || !state.data.meta.hasPrevious} onClick={() => { setTermId(''); setPage(p => p - 1); }}>{t('السابق', 'Previous')}</button>
      <button type="button" className={button} disabled={busy || !state.data.meta.hasNext} onClick={() => { setTermId(''); setPage(p => p + 1); }}>{t('التالي', 'Next')}</button>
    </div>}
    {state.status !== 'ready' && state.status !== 'loading' && <button type="button" className={button} onClick={retry}>{t('تعذر تحميل الفصول. إعادة المحاولة', 'Terms unavailable. Retry')}</button>}
    <label className="block text-sm">{t('رمز الطرح', 'Offering code')}<input className={field} required maxLength={64} value={code} onChange={e => setCode(e.target.value)} /></label>
    <div className="flex flex-wrap gap-2">
      <button type="submit" disabled={busy || !terms.some(term => term.id === termId)} className={primary}>{busy ? t('جار الحفظ…', 'Saving…') : t('حفظ', 'Save')}</button>
      <button type="button" disabled={busy} onClick={onCancel} className={button}>{t('إلغاء', 'Cancel')}</button>
    </div>
  </form>;
}

/** Explicit two-step approval; no automatic lifecycle transitions. */
export function CalendarStatusAction({ kind, id, onSaved, disabled = false }: {
  kind: 'term' | 'offering'; id: string; onSaved: () => void; disabled?: boolean;
}) {
  const { isAr } = useTranslation();
  const t = (ar: string, en: string) => isAr ? ar : en;
  const label = kind === 'term' ? t('تفعيل الفصل', 'Activate term') : t('فتح الطرح', 'Open offering');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    if (!confirm || disabled || busy) return;
    setBusy(true); setError('');
    try {
      if (kind === 'term') await calendar.activateTerm(id);
      else await calendar.openOffering(id);
      setConfirm(false); onSaved();
    } catch (cause) { setError(errorText(cause, isAr)); }
    finally { setBusy(false); }
  };
  return <div className="space-y-2">
    {!confirm ? <button type="button" disabled={disabled} onClick={() => setConfirm(true)} className={button}>{label}</button> :
      <div className="space-y-2 rounded-lg bg-slate-50 p-3">
        <p>{t('هل تعتمد تغيير الحالة؟ لا يُنشئ هذا الإجراء شعبة أو يسجل أي طالب.', 'Confirm the status change? This does not create a section or enroll students.')}</p>
        <button type="button" disabled={busy || disabled} className={primary} onClick={() => void run()}>{busy ? t('جار التنفيذ…', 'Working…') : t('تأكيد', 'Confirm')}</button>
        <button type="button" disabled={busy} className={button} onClick={() => { setConfirm(false); setError(''); }}>{t('إلغاء', 'Cancel')}</button>
      </div>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}
