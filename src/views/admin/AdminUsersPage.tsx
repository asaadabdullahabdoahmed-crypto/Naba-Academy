import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CircleAlert, UserRound, Users } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { listAdministrationUsers } from '../../services/completeAcademicClient';

interface AdminUsersPageProps {
  locale: Locale;
}

export const AdminUsersPage: React.FC<AdminUsersPageProps> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const location = useLocation();
  const isStudentsView = location.pathname.includes('/admin/students');
  const [users,setUsers]=useState<Array<{id:string;email:string;accountStatus:string;emailVerifiedAt:string|null;roles:Array<{code:string;nameEn?:string;nameAr?:string;scopeType:string;scopeId:string|null}>}>>([]);
  const [error,setError]=useState<string|null>(null);
  const [isLoading,setIsLoading]=useState(true);
  useEffect(()=>{
    if (isStudentsView) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    listAdministrationUsers().then(setUsers).catch((e:unknown)=>setError(e instanceof Error?e.message:'Unable to load user directory')).finally(()=>setIsLoading(false));
  },[isStudentsView]);
  const pageTitle = isStudentsView
    ? t('views.admin.adminPortalStatus.studentsTitle')
    : t('views.admin.adminPortalStatus.usersTitle');

  return (
    <PortalPage
      title={pageTitle}
      subtitle={isAr ? 'دليل الحسابات والدوار المسندة المعاد من الخادم.' : 'Server-authorized account directory and assigned roles.'}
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
        {isStudentsView && <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-[#607086]">{t('views.admin.adminPortalStatus.academicApprovalBlocker')}</p>}
        {error && <p role="alert" className="mt-3 text-xs text-rose-700">{error}</p>}
        {!isStudentsView && isLoading ? <p className="mt-4 text-sm text-[#607086]">{t('common.loading')}</p> : null}
        {!isStudentsView && !isLoading && !error && users.length === 0 && <p className="mt-4 text-sm text-[#607086]">{t('views.admin.adminPortalStatus.userDirectoryEmpty')}</p>}
        {!isStudentsView && users.length>0 && <div className="mt-5 overflow-x-auto"><table className="w-full text-start text-xs"><thead><tr className="border-b border-[#DCE3EB] text-[#607086]"><th className="p-2">{isAr?'البريد':'Email'}</th><th className="p-2">{isAr?'الحالة':'Status'}</th><th className="p-2">{isAr?'الأدوار':'Roles'}</th></tr></thead><tbody>{users.map(user=><tr key={user.id} className="border-b border-[#EDF1F5]"><td className="p-2 break-all"><Link className="font-semibold text-[#082B50] underline underline-offset-2" to={`/${locale}/admin/users/${user.id}`}>{user.email}</Link></td><td className="p-2">{user.accountStatus}</td><td className="p-2">{user.roles.map(role=>role.code).join(', ')}</td></tr>)}</tbody></table></div>}
        <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#607086]">
          {isStudentsView
            ? null
            : users.length
            ? (isAr ? 'يعرض الخادم فقط الحسابات والأدوار النشطة للمراجعة الإدارية.' : 'The server exposes account identities and active assigned roles for administrative review.')
            : t('views.admin.adminPortalStatus.userDirectoryDetails')}
        </p>
        {isStudentsView && (
          <div className="mx-auto mt-5 flex max-w-xl items-start gap-3 rounded-xl bg-[#EFF3F8] p-4 text-start text-xs leading-5 text-[#607086]">
            <CircleAlert size={17} className="mt-0.5 shrink-0 text-[#082B50]" />
            <span>{t('views.admin.adminPortalStatus.academicApprovalBlocker')}</span>
          </div>
        )}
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
