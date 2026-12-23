import React, { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, ShieldCheck } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { roleLabel } from '../../services/academicRoleLabels';
import { listAdministrationRolePermissions } from '../../services/completeAcademicClient';

interface AdminRolesPageProps {
  locale: Locale;
}

type RolePermissions = Awaited<ReturnType<typeof listAdministrationRolePermissions>>;

export const AdminRolesPage: React.FC<AdminRolesPageProps> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const [roles, setRoles] = useState<RolePermissions>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listAdministrationRolePermissions()
      .then((result) => {
        if (active) setRoles(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load configured permissions.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PortalPage
      title={isAr ? 'الأدوار وصلاحيات الوصول (RBAC)' : 'Role-Based Access Control (RBAC)'}
      subtitle={t('views.admin.adminPortalStatus.rolePermissionsSubtitle')}
      breadcrumbs={[
        { label: isAr ? 'بوابة الإدارة' : 'Admin Portal', path: `/${locale}/admin/dashboard` },
        { label: isAr ? 'الأدوار والصلاحيات' : 'Roles & Permissions' },
      ]}
      locale={locale}
    >
      {isLoading ? (
        <p role="status" className="rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#607086]">{t('common.loading')}</p>
      ) : error ? (
        <p role="alert" className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          <AlertCircle size={18} />{error}
        </p>
      ) : roles.length === 0 ? (
        <p className="rounded-xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#607086]">{t('views.admin.adminPortalStatus.noConfiguredRoles')}</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {roles.map((role) => (
            <section key={role.roleCode} className="rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-3 border-b border-[#DCE3EB] pb-3">
                <h2 className="text-base font-bold text-[#082B50]">{roleLabel(role.roleCode, isAr)}</h2>
                <ShieldCheck size={18} className="text-[#082B50]" />
              </div>
              <h3 className="mt-4 flex items-center gap-2 text-xs font-bold text-[#334155]">
                <KeyRound size={14} />{t('views.admin.adminPortalStatus.configuredPermissions')}
              </h3>
              {role.permissions.length ? (
                <ul className="mt-3 space-y-2">
                  {role.permissions.map((permission) => (
                    <li key={permission.code} className="text-xs leading-5 text-[#607086]">
                      <span className="font-semibold text-[#334155]">{isAr ? permission.nameAr : permission.nameEn}</span>
                      <span className="ms-1 font-mono text-[10px] text-[#8290A0]">({permission.code})</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-3 text-xs text-[#607086]">{t('views.admin.adminPortalStatus.noPermissions')}</p>}
            </section>
          ))}
        </div>
      )}
    </PortalPage>
  );
};
