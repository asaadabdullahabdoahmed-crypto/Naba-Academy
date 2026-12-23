import React, { useCallback, useState } from 'react';
import { useTranslation } from '../../i18n/dictionaries';
import { useAcademicReference } from '../../hooks/useAcademicReference';
import { AcademicCatalogSelectors, type AcademicCatalogSelection } from './AcademicCatalogSelectors';
import { ReferenceMessage } from './AcademicReferenceBrowser';
import { ApiError, apiClient } from '../../services/apiClient';

interface Placement {
  id: string;
  programId: string;
  effectiveFrom: string;
  nameAr: string;
  nameEn: string;
  code: string;
}

export const emptyPlacementSelection: AcademicCatalogSelection = {
  universityId: null, collegeId: null, departmentId: null, programId: null,
};

export function AcademicStudentPlacementEditor({ userId }: { userId: string }) {
  const { isAr } = useTranslation();
  const t = (ar: string, en: string) => isAr ? ar : en;
  const path = '/admin/academic-structure/students/' + encodeURIComponent(userId) + '/placement';
  const load = useCallback((signal: AbortSignal) => apiClient.get<{ current: Placement | null }>(
    path, { signal, cache: 'no-store' }), [path]);
  const { state, retry } = useAcademicReference(load);
  const [selection, setSelection] = useState(emptyPlacementSelection);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !selection.programId || state.status !== 'ready' || state.data.current) return;
    setBusy(true); setError(''); setSaved(false);
    try {
      await apiClient.post(path, { programId: selection.programId });
      setSaved(true); retry();
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0;
      setError(status === 403 ? t('تحقق من صلاحيات الإدارة ودور الطالب في البرنامج.', 'Check administrator permissions and the student role for this program.')
        : status === 409 ? t('يوجد ارتباط أكاديمي سابق. لا يُغير النظام برنامج الطالب تلقائيًا.', 'An existing placement prevents an implicit program transfer.')
        : status === 400 ? t('تحقق من حالة الحساب والبرنامج الأكاديمي.', 'Check account status and the academic program.')
        : t('تعذر حفظ الارتباط الأكاديمي.', 'Could not save the academic placement.'));
    } finally { setBusy(false); }
  };
  return <section className="space-y-4 rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs">
    <h2 className="text-base font-bold">{t('البرنامج الأكاديمي للطالب', 'Student academic program')}</h2>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {saved && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{t('تم ربط الطالب بالبرنامج. يمكنك الآن تسجيله في مقررات القسم.', 'Student placement saved. The student can now be considered for courses in this department.')}</p>}
    <ReferenceMessage status={state.status} retry={retry}/>
    {state.status === 'ready' && (state.data.current
      ? <div className="space-y-1 rounded-lg bg-[#EFF3F8] p-3">
        <p className="font-semibold">{isAr ? state.data.current.nameAr : state.data.current.nameEn}</p>
        <p className="text-sm">{state.data.current.code} · {state.data.current.effectiveFrom}</p>
        <p className="text-xs text-[#607086]">{t('ارتباط حالي محفوظ. نقل الطالب إلى برنامج آخر يحتاج إجراء مستقلاً.', 'Current placement saved. Program transfer requires a separate workflow.')}</p>
      </div>
      : <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-[#607086]">{t('اختر البرنامج الصحيح للطالب ثم احفظ الارتباط. لن يتم التسجيل في أي مقرر تلقائيًا.', 'Select the correct academic program and save. No course registration occurs automatically.')}</p>
        <AcademicCatalogSelectors value={selection} onChange={value => { setSelection(value); setError(''); }}/>
        <button type="submit" disabled={busy || !selection.programId} className="rounded-lg bg-[#082B50] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? t('جارٍ الحفظ…', 'Saving…') : t('ربط الطالب بالبرنامج', 'Assign student to program')}</button>
      </form>)}
  </section>;
}
