import { useEffect, useState } from 'react';
import { Button, Panel } from '../ui/primitives';
import { apiClient } from '../../services/apiClient';
import { getDemoDisplayName } from '../../services/demoDisplayName';

type Candidate = {
  id: string;
  nameAr: string;
  nameEn: string;
  email: string;
};

export function CollegeDeanEditor({
  collegeId,
  isAr,
}: {
  collegeId: string;
  isAr: boolean;
}) {
  const [current, setCurrent] = useState<Candidate | null>(null);
  const [editing, setEditing] = useState(false);
  const [results, setResults] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  const path = '/admin/college-deans/' + encodeURIComponent(collegeId);
  const t = (ar: string, en: string) => isAr ? ar : en;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setCurrent(null);
    setEditing(false);
    setResults([]);
    setSelected('');
    setMessage('');
    setFailed(false);

    apiClient.get<Candidate | null>(path)
      .then(data => {
        if (active) setCurrent(data);
      })
      .catch(() => {
        if (active) {
          setFailed(true);
          setMessage(isAr
            ? 'تعذر تحميل العميد الحالي'
            : 'Could not load current dean');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [path, isAr]);

  useEffect(() => {
    let active = true;

    setResults([]);
    setSelected('');
    setBusy(false);

    if (!editing) return;

    setBusy(true);
    setFailed(false);
    setMessage('');

    apiClient.get<Candidate[]>(
      '/admin/college-deans/candidates?collegeId=' +
      encodeURIComponent(collegeId)
    )
      .then(data => {
        if (!active) return;

        if (!Array.isArray(data)) {
          throw new Error('Invalid candidate response');
        }

        setResults(data);
      })
      .catch(() => {
        if (!active) return;

        setFailed(true);
        setMessage(
          isAr
            ? 'تعذر تحميل قائمة المستخدمين'
            : 'Could not load users'
        );
      })
      .finally(() => {
        if (active) setBusy(false);
      });

    return () => { active = false; };
  }, [collegeId, editing, isAr]);

  async function save() {
    if (
      !selected ||
      busy ||
      saving ||
      failed ||
      !results.some(user => user.id === selected)
    ) return;

    setSaving(true);
    setMessage('');

    try {
      await apiClient.post(path, { userId: selected });

      const updated = await apiClient.get<Candidate | null>(path);

      if (updated?.id !== selected) {
        throw new Error('Appointment verification failed');
      }

      setCurrent(updated);
      setEditing(false);
      setSelected('');
      setFailed(false);
      setMessage(t(
        'تم حفظ تعيين العميد بنجاح',
        'Dean appointment saved'
      ));
    } catch {
      setFailed(true);
      setMessage(t(
        'تعذر تأكيد التعيين، حاول مرة أخرى',
        'Could not confirm appointment'
      ));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel className="mt-6 space-y-4">
      <h3 className="text-lg font-bold text-[#082B50]">
        {t('إدارة عميد الكلية', 'College dean')}
      </h3>

      <div className="rounded-xl bg-slate-50 p-4">
        <p className="text-sm text-slate-500">
          {t('العميد الحالي', 'Current dean')}
        </p>

        <p className="mt-2 text-base font-bold">
          {loading
            ? t('جارٍ التحميل...', 'Loading...')
            : current
              ? getDemoDisplayName(current, isAr, 'college_dean')
              : failed
                ? t('تعذر التحقق', 'Unable to verify')
                : t('لم يتم تعيين عميد', 'No dean appointed')}
        </p>
      </div>

      <Button
        variant="secondary"
        disabled={saving || loading}
        onClick={() => setEditing(!editing)}
        className="w-full"
      >
        {editing
          ? t('إلغاء', 'Cancel')
          : current
            ? t('تغيير العميد', 'Change dean')
            : t('تعيين عميد', 'Appoint dean')}
      </Button>

      {editing && (
        <div className="space-y-3">
          <label className="block font-medium">
            {t('اختر العميد', 'Select dean')}

            <select
              value={selected}
              disabled={busy || saving || failed}
              onChange={e => setSelected(e.target.value)}
              className="mt-2 block w-full rounded-xl border border-slate-300 bg-white p-3"
            >
              <option value="">
                {busy
                  ? t('جارٍ تحميل الأسماء...', 'Loading names...')
                  : t('اختر من القائمة', 'Select from list')}
              </option>

              {results.map(user => (
                <option key={user.id} value={user.id}>
                  {(
                    isAr
                      ? user.nameAr || user.nameEn
                      : user.nameEn || user.nameAr
                  ) || user.email}
                  {results.some(other =>
                    other.id !== user.id &&
                    (isAr
                      ? other.nameAr || other.nameEn
                      : other.nameEn || other.nameAr
                    ) === (isAr
                      ? user.nameAr || user.nameEn
                      : user.nameEn || user.nameAr
                    )
                  ) ? ` (${user.email})` : ''}
                </option>
              ))}
            </select>
          </label>

          {busy && (
            <p role="status">
              {t('جارٍ تحميل المستخدمين...', 'Loading users...')}
            </p>
          )}

          {!busy && !failed && results.length === 0 && (
            <p>
              {t(
                'لا يوجد مستخدمون متاحون للتعيين',
                'No available candidates'
              )}
            </p>
          )}

          <Button
            loading={saving}
            disabled={!selected || busy || failed}
            onClick={() => void save()}
            className="w-full"
          >
            {saving
              ? t('جارٍ الحفظ...', 'Saving...')
              : t('تأكيد تعيين العميد', 'Confirm appointment')}
          </Button>
        </div>
      )}

      {message && (
        <p role="status"
          className={failed ? 'text-red-700' : 'text-green-700'}>
          {message}
        </p>
      )}
    </Panel>
  );
}
