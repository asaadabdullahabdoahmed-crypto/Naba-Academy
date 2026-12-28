import React, { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, ShieldCheck } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { roleLabel } from '../../services/academicRoleLabels';
import { enableInstructorTeaching, listAdministrationRolePermissions } from '../../services/completeAcademicClient';

interface AdminRolesPageProps {
  locale: Locale;
}

type RolePermissions = Awaited<ReturnType<typeof listAdministrationRolePermissions>>;

export const AdminRolesPage: React.FC<AdminRolesPageProps> = ({ locale }) => {
  const { isAr, t } = useTranslation();
  const [confirmTeaching, setConfirmTeaching] = useState(false);
  const [savingTeaching, setSavingTeaching] = useState(false);
  const [teachingMessage, setTeachingMessage] = useState('');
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
      {!isLoading && !error && <section className="rounded-2xl border border-[#DCE3EB] bg-white p-5 space-y-3">
        <h2 className="font-bold">{isAr ? 'صلاحيات التدريس' : 'Teaching permissions'}</h2>
        <p className="text-sm">{isAr ? 'راجع منح المدرس أدناه. يمكنك اعتماد عرض المقررات وإدارة المحتوى والاختبارات والدرجات. يظل الوصول مقيدًا بالمقررات المسندة والقسم، ولا يمنح صلاحيات الإدارة.' : 'Review instructor grants below. Approve course reads, learning content, assessments and grades. Access remains restricted to assigned courses and department; no administration permissions are added.'}</p>
        {!confirmTeaching ? <button className="rounded-lg border px-4 py-2" onClick={() => setConfirmTeaching(true)}>{isAr ? 'مراجعة اعتماد الصلاحيات' : 'Review permission approval'}</button> : <div className="space-y-3">
          <p className="text-sm font-semibold">{isAr ? 'سيؤثر الاعتماد على دور المدرس لجميع المدرسين. يُسجل القرار باسمك في سجل العمليات.' : 'Approval affects the instructor role for all instructors and records your decision in the audit log.'}</p>
          <ul className="text-xs font-mono break-all" dir="ltr">{['academic.sections.read','academic.sections.manage','academic.assessments.manage','academic.grades.manage'].map(code => <li key={code}>{code}</li>)}</ul>
          <div className="flex flex-wrap gap-3">
            <button disabled={savingTeaching} className="rounded-lg bg-[#082B50] px-4 py-2 text-white disabled:opacity-50" onClick={async () => {
              setSavingTeaching(true); setTeachingMessage('');
              try {
                const result = await enableInstructorTeaching();
                setTeachingMessage(isAr ? `تم اعتماد الصلاحيات. أضيفت ${result.added}، وموجودة سابقًا ${result.alreadyPresent}.` : `Approved. Added ${result.added}; already present ${result.alreadyPresent}.`);
                setConfirmTeaching(false);
                setRoles(await listAdministrationRolePermissions());
              } catch { setTeachingMessage(isAr ? 'تعذر تأكيد العملية. حدّث الصفحة وراجع المنح قبل إعادة المحاولة.' : 'Could not confirm the operation. Refresh and review grants before retrying.'); }
              finally { setSavingTeaching(false); }
            }}>{savingTeaching ? (isAr ? 'جارٍ الاعتماد…' : 'Approving…') : (isAr ? 'أعتمد هذه الصلاحيات' : 'Approve these permissions')}</button>
            <button disabled={savingTeaching} className="rounded-lg border px-4 py-2" onClick={() => setConfirmTeaching(false)}>{isAr ? 'إلغاء' : 'Cancel'}</button>
          </div>
        </div>}
        {teachingMessage && <p role="status" className="text-sm">{teachingMessage}</p>}
      </section>}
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
