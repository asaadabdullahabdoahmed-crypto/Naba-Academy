import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Search, UserRound, Users } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { roleLabel, uniqueDisplayRoles } from '../../services/academicRoleLabels';
import { listAdministrationUsers } from '../../services/completeAcademicClient';
import { AdminAccountForm } from '../../components/academic/AdminAccountForm';

interface AdminUsersPageProps {
  locale: Locale;
}

export const AdminUsersPage: React.FC<AdminUsersPageProps> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const location = useLocation();
  const isStudentsView = location.pathname.includes('/admin/students');
  const [users,setUsers]=useState<Array<{id:string;email:string;nameAr?:string;nameEn?:string;accountStatus:string;emailVerifiedAt:string|null;roles:Array<{code:string;nameEn?:string;nameAr?:string;scopeType:string;scopeId:string|null}>}>>([]);
  const [selectedRole, setSelectedRole] = useState<
    '' | 'system_admin' | 'college_dean' | 'department_head' | 'instructor' | 'student'
  >('');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [error,setError]=useState<string|null>(null);
  const [isLoading,setIsLoading]=useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    setUsers([]);
    listAdministrationUsers({ search, ...(isStudentsView
        ? { role: 'student' as const }
        : selectedRole ? { role: selectedRole } : {}) }, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setUsers(rows); })
      .catch(() => { if (!controller.signal.aborted) setError(isAr ? 'تعذر تحميل الحسابات. تحقق من الصلاحية والاتصال.' : 'Unable to load accounts. Check access and connection.'); })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [isStudentsView, selectedRole, search, revision, isAr]);
  const pageTitle = isStudentsView
    ? t('views.admin.adminPortalStatus.studentsTitle')
    : t('views.admin.adminPortalStatus.usersTitle');

  return (
    <PortalPage
      title={pageTitle}
      subtitle={isAr ? 'دليل الحسابات والأدوار المسندة.' : 'Server-authorized account directory and assigned roles.'}
      breadcrumbs={[
        { label: isAr ? 'بوابة الإدارة' : 'Administrator Portal', path: `/${locale}/admin/dashboard` },
        { label: pageTitle },
      ]}
      locale={locale}
    >
      <section className="mx-auto max-w-5xl rounded-2xl border border-[#DCE3EB] bg-white p-6 shadow-xs">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF3F8] text-[#082B50]">
          {isStudentsView ? <UserRound size={25} /> : <Users size={25} />}
        </div>
        <h2 className="mt-4 text-base font-bold text-[#102033]">
          {isStudentsView ? pageTitle : (isAr ? 'دليل الحسابات' : 'Account Directory')}
        </h2>
        {!isStudentsView && <AdminAccountForm isAr={isAr} onCreated={() => { setSelectedRole(''); setDraft(''); setSearch(''); setRevision(v => v + 1); }} />}
        {!isStudentsView && (
          <label className="mt-4 block text-sm font-semibold">
            {isAr ? 'تصفية حسب الدور' : 'Filter by role'}
            <select
              value={selectedRole}
              onChange={event => setSelectedRole(
                event.target.value as typeof selectedRole
              )}
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
            >
              <option value="">
                {isAr ? 'جميع الأدوار' : 'All roles'}
              </option>
              {(['system_admin', 'college_dean', 'department_head', 'instructor', 'student'] as const).map(role => (
                <option key={role} value={role}>
                  {roleLabel(role, isAr)}
                </option>
              ))}
            </select>
          </label>
        )}
        <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); setSearch(draft.trim()); setRevision(value => value + 1); }}>
          <label className="flex-1 min-w-[12rem] text-sm font-semibold">{isAr ? 'البحث بالاسم أو البريد' : 'Search name or email'}
            <input value={draft} maxLength={254} onChange={event => setDraft(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3" />
          </label>
          <button className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#082B50] px-4 text-sm font-bold text-white"><Search size={16} aria-hidden="true"/>{isAr ? 'بحث' : 'Search'}</button>
        </form>
        {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error} <button onClick={() => setRevision(value => value + 1)} className="underline">{isAr ? 'إعادة المحاولة' : 'Retry'}</button></p>}
        {isLoading && <p role="status" className="mt-4 text-sm text-[#607086]">{t('common.loading')}</p>}
        {!isLoading && !error && users.length === 0 && <p className="mt-4 text-sm text-[#607086]">{t('views.admin.adminPortalStatus.userDirectoryEmpty')}</p>}
        {!isLoading && !error && users.length>0 && <div className="mt-5 space-y-3">
          {users.length === 100 && <p className="text-xs text-slate-600">{isAr ? 'عرض أول 100 نتيجة. ابحث بالاسم أو البريد لتضييق النتائج.' : 'Showing the first 100 results. Search to narrow the results.'}</p>}
          {users.map(user => <Link key={user.id} to={`/${locale}/admin/users/${user.id}`} className="block rounded-xl border border-slate-200 p-4 hover:bg-slate-50">
            <div className="flex items-center gap-2"><UserRound size={18} aria-hidden="true"/><span className="min-w-0 break-words font-bold text-[#082B50]">{(isAr ? user.nameAr || user.nameEn : user.nameEn || user.nameAr) || user.email}</span></div>
            <p className="mt-1 text-xs text-slate-600 break-all">{user.email}</p>
            <p className="mt-1 text-xs text-slate-600">{uniqueDisplayRoles(user.roles).map(role => roleLabel(role.code, isAr)).join(' · ')}</p>
            <p className="mt-1 text-xs text-slate-600">{isAr ? (user.accountStatus === 'active' ? 'نشط' : user.accountStatus === 'disabled' ? 'معطل' : 'بانتظار التحقق') : user.accountStatus}</p>
          </Link>)}
        </div>}
        <Link
          to={`/${locale}/admin/profile`}
          className="mt-6 inline-flex items-center gap-2 rounded-lg border border-[#DCE3EB] px-4 py-2.5 text-xs font-bold text-[#082B50] transition-colors hover:bg-[#EFF3F8]"
        >
          <UserRound size={15} />
          {t('views.admin.adminPortalStatus.profile')}
        </Link>
      </section>
    </PortalPage>
  );
};
