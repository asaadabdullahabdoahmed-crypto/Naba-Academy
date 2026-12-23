import { useEffect, useState } from 'react';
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
  const [query, setQuery] = useState('');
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
    setQuery('');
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
    const term = query.trim();

    setResults([]);
    setSelected('');
    setBusy(false);

    if (!editing || term.length < 2) return;

    setBusy(true);
    setMessage('');

    const timer = setTimeout(async () => {
      try {
        const data = await apiClient.get<Candidate[]>(
          '/admin/college-deans/candidates?search=' +
          encodeURIComponent(term)
        );

        if (!active) return;

        if (!Array.isArray(data)) {
          throw new Error('Invalid candidate response');
        }

        setResults(data);
        setFailed(false);
      } catch {
        if (active) {
          setFailed(true);
          setMessage(isAr
            ? 'تعذر البحث عن المستخدمين'
            : 'Search failed');
        }
      } finally {
        if (active) setBusy(false);
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, editing, isAr]);

  async function save() {
    if (!selected || busy || saving) return;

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
      setQuery('');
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
    <section className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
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

      <button
        type="button"
        disabled={saving || loading}
        onClick={() => setEditing(!editing)}
        className="w-full rounded-xl border border-[#082B50] p-3 font-bold text-[#082B50]"
      >
        {editing
          ? t('إلغاء', 'Cancel')
          : current
            ? t('تغيير العميد', 'Change dean')
            : t('تعيين عميد', 'Appoint dean')}
      </button>

      {editing && (
        <div className="space-y-3">
          <label className="block font-medium">
            {t('البحث عن المستخدم بالاسم', 'Search by name')}
            <input
              value={query}
              disabled={saving}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('اكتب حرفين على الأقل', 'Enter two characters')}
              className="mt-2 block w-full rounded-xl border p-3"
            />
          </label>

          {busy && (
            <p role="status">{t('جارٍ البحث...', 'Searching...')}</p>
          )}

          {!busy && !failed &&
            query.trim().length >= 2 &&
            results.length === 0 && (
              <p>{t('لا توجد نتائج مطابقة', 'No matching users')}</p>
          )}

          {results.map(user => (
            <button
              key={user.id}
              type="button"
              disabled={saving}
              aria-pressed={selected === user.id}
              onClick={() => setSelected(user.id)}
              className={
                'block w-full rounded-xl border p-3 text-start ' +
                (selected === user.id
                  ? 'border-blue-600 bg-blue-50'
                  : 'bg-white')
              }
            >
              <span className="block font-bold">
                {getDemoDisplayName(user, isAr, 'college_dean')}
              </span>
              <span className="block break-all text-xs text-slate-500">
                {user.email}
              </span>
            </button>
          ))}

          <button
            type="button"
            disabled={!selected || busy || saving}
            onClick={() => void save()}
            className="w-full rounded-xl bg-[#082B50] p-3 font-bold text-white disabled:opacity-40"
          >
            {saving
              ? t('جارٍ الحفظ...', 'Saving...')
              : t('تأكيد تعيين العميد', 'Confirm appointment')}
          </button>
        </div>
      )}

      {message && (
        <p role="status"
          className={failed ? 'text-red-700' : 'text-green-700'}>
          {message}
        </p>
      )}
    </section>
  );
}
