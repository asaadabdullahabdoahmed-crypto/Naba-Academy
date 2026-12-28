import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CircleAlert, UserRound } from 'lucide-react';
import { roleLabel, scopeLabel } from '../../services/academicRoleLabels';
import { AcademicRoleScopeSelector } from '../../components/academic/AcademicRoleScopeSelector';
import { AcademicStudentPlacementEditor } from '../../components/academic/AcademicStudentPlacementEditor';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { ConfirmationDialog } from '../../components/ui/dialog/ConfirmationDialog';
import { useToast } from '../../components/ui/toast';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import {
  AdministrationRoleAssignmentInput,
  AdministrationRoleCode,
  AdministrationScopeType,
  assignAdministrationUserRole,
  getAdministrationUser,
  revokeAdministrationUserRole,
  updateAdministrationUserStatus,
} from '../../services/completeAcademicClient';

interface AdminUserDetailPageProps {
  locale: Locale;
}

type Account = Awaited<ReturnType<typeof getAdministrationUser>>;
type AccountRole = Account['roles'][number];
type PendingAction =
  | { kind: 'status'; status: 'active' | 'disabled' }
  | { kind: 'revoke'; role: AdministrationRoleAssignmentInput };

const isAdministrationRoleCode = (value: string): value is AdministrationRoleCode =>
  ['system_admin', 'department_head', 'instructor', 'student'].includes(value);

const isAdministrationScopeType = (value: string): value is AdministrationScopeType =>
  ['global', 'department', 'program', 'course_offering'].includes(value);


const ROLE_SCOPES: Record<
  AdministrationRoleCode,
  readonly AdministrationScopeType[]
> = {
  system_admin: ['global'],
  department_head: ['department'],
  instructor: ['department'],
  student: ['global', 'department', 'program'],
};

export const AdminUserDetailPage: React.FC<AdminUserDetailPageProps> = ({ locale }) => {
  const { isAr, t, formatDate } = useTranslation();
  const { toast } = useToast();
  const { userId } = useParams<{ userId: string }>();
  const BackArrow = isAr ? ArrowRight : ArrowLeft;
  const [account, setAccount] = useState<Account | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [roleCode, setRoleCode] = useState<AdministrationRoleCode>('student');
  const [scopeType, setScopeType] = useState<AdministrationScopeType>('global');
  const [scopeId, setScopeId] = useState('');
  const namedScope = scopeType === 'department' || scopeType === 'program';
  const resolvedScopeId = scopeId;
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const refreshAccount = useCallback(async () => {
    if (!userId) {
      setError('The requested account ID is unavailable.');
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      setAccount(await getAdministrationUser(userId));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load account details.');
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refreshAccount();
  }, [refreshAccount]);

  const submitRole = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!account || isSaving) return;

    if (!ROLE_SCOPES[roleCode].includes(scopeType)) {
      toast.error(isAr
        ? 'النطاق غير متوافق مع الدور'
        : 'The scope is incompatible with this role');
      return;
    }


    if (scopeType !== 'global' && !resolvedScopeId) {
      toast.error(isAr
        ? 'يرجى تحديد نطاق الصلاحية'
        : 'Please select a role scope');
      return;
    }

    setIsSaving(true);
    try {
      await assignAdministrationUserRole(account.id, {
        roleCode,
        scopeType,
        scopeId: scopeType === 'global' ? null : resolvedScopeId,
      });
      toast.success(t('views.admin.adminPortalStatus.roleAssigned'));
      await refreshAccount();
    } catch (cause) {
      toast.error(t('views.admin.adminPortalStatus.userActionFailed'), {
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const confirmAction = async () => {
    if (!account || !pendingAction) return;
    setIsSaving(true);
    try {
      if (pendingAction.kind === 'status') {
        await updateAdministrationUserStatus(account.id, pendingAction.status);
        toast.success(t('views.admin.adminPortalStatus.accountStatusUpdated'));
      } else {
        await revokeAdministrationUserRole(account.id, pendingAction.role);
        toast.success(t('views.admin.adminPortalStatus.roleRevoked'));
      }
      setPendingAction(null);
      await refreshAccount();
    } catch (cause) {
      toast.error(t('views.admin.adminPortalStatus.userActionFailed'), {
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const displayRole = (role: AccountRole) => {
    const roleName = isAr ? role.nameAr || role.nameEn : role.nameEn || role.nameAr;
    const scopeName = isAr
      ? role.scopeNameAr || role.scopeNameEn
      : role.scopeNameEn || role.scopeNameAr;

    const scope = role.scopeType === 'global'
      ? t('views.admin.adminPortalStatus.globalScope')
      : `${scopeLabel(role.scopeType, isAr)}: ${
          scopeName || (isAr ? 'النطاق غير متاح' : 'Scope unavailable')
        }`;
    return `${roleName || roleLabel(role.code, isAr)} · ${scope}`;
  };

  const getRevokeInput = (role: AccountRole): AdministrationRoleAssignmentInput | null => {
    if (!isAdministrationRoleCode(role.code) || !isAdministrationScopeType(role.scopeType)) return null;
    return {
      roleCode: role.code,
      scopeType: role.scopeType,
      scopeId: role.scopeType === 'global' ? null : role.scopeId,
    };
  };

  const inputClassName = 'w-full rounded-lg border border-[#DCE3EB] bg-white px-3 py-2 text-sm text-[#102033] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#174F89]';

  return (
    <PortalPage
      title={t('views.admin.adminPortalStatus.usersTitle')}
      subtitle={t('views.admin.adminPortalStatus.userDetailDescription')}
      breadcrumbs={[
        { label: isAr ? 'بوابة الإدارة' : 'Administrator Portal', path: `/${locale}/admin/dashboard` },
        { label: t('views.admin.adminPortalStatus.usersTitle'), path: `/${locale}/admin/users` },
        { label: userId || (isAr ? 'تفاصيل الحساب' : 'Account details') },
      ]}
      locale={locale}
      actions={
        <Link
          to={`/${locale}/admin/users`}
          className="inline-flex items-center gap-2 rounded-lg border border-[#DCE3EB] bg-white px-3.5 py-2 text-xs font-bold text-[#082B50] hover:bg-[#EFF3F8]"
        >
          <BackArrow size={14} />
          {isAr ? 'دليل المستخدمين' : 'User Directory'}
        </Link>
      }
    >
      <div className="mx-auto max-w-4xl space-y-5">
        <section className="rounded-2xl border border-[#DCE3EB] bg-white p-6 shadow-xs">
          {isLoading ? <p className="text-sm text-[#607086]">{t('common.loading')}</p> : null}
          {error && <div role="alert" className="flex items-center gap-3 text-sm text-rose-700"><CircleAlert size={20} />{error}</div>}
          {account && <div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFF3F8] text-[#082B50]"><UserRound size={20} /></span>
                <div>
                  <h2 className="text-base font-bold text-[#102033]">{(isAr ? account.nameAr || account.nameEn : account.nameEn || account.nameAr) || t('views.admin.adminPortalStatus.userAccountDetails')}</h2>
                  <p className="mt-1 break-all text-sm text-[#607086]">{account.email}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setPendingAction({ kind: 'status', status: account.accountStatus === 'disabled' ? 'active' : 'disabled' })}
                className={`rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-50 ${account.accountStatus === 'disabled' ? 'bg-emerald-700' : 'bg-rose-700'}`}
              >
                {account.accountStatus === 'disabled'
                  ? t('views.admin.adminPortalStatus.activateAccount')
                  : t('views.admin.adminPortalStatus.disableAccount')}
              </button>
            </div>
            <dl className="mt-6 grid gap-4 sm:grid-cols-3">
              <div><dt className="text-xs text-[#607086]">{t('views.admin.adminPortalStatus.accountStatus')}</dt><dd className="mt-1 text-sm font-semibold text-[#102033]">{isAr ? ({ active: 'نشط', disabled: 'معطل', pending_verification: 'بانتظار التحقق' }[account.accountStatus] ?? account.accountStatus) : account.accountStatus}</dd></div>
              <div><dt className="text-xs text-[#607086]">{t('views.admin.adminPortalStatus.emailVerified')}</dt><dd className="mt-1 text-sm font-semibold text-[#102033]">{account.emailVerifiedAt ? formatDate(account.emailVerifiedAt) : t('views.admin.adminPortalStatus.notVerified')}</dd></div>
              <div><dt className="text-xs text-[#607086]">{t('views.admin.adminPortalStatus.accountId')}</dt><dd className="mt-1 break-all font-mono text-xs text-[#102033]">{account.id}</dd></div>
            </dl>
          </div>}
        </section>

        {account?.accountStatus === 'active' && account.emailVerifiedAt &&
          account.roles.some(role => role.code === 'student') &&
          import.meta.env.VITE_ACADEMIC_STRUCTURE_WRITES_ENABLED === 'true' &&
          <AcademicStudentPlacementEditor key={account.id} userId={account.id} />}

        {account && <section className="rounded-2xl border border-[#DCE3EB] bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-[#102033]">{t('views.admin.adminPortalStatus.roles')}</h2>
          {account.roles.length ? (
            <ul className="mt-4 divide-y divide-[#EDF1F5]">
              {account.roles.map((role, index) => {
                const revokeInput = getRevokeInput(role);
                return <li key={`${role.code}-${role.scopeType}-${role.scopeId || 'global'}-${index}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="text-sm text-[#334155]">{displayRole(role)}</span>
                  {revokeInput && <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setPendingAction({ kind: 'revoke', role: revokeInput })}
                    className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-700 disabled:opacity-50"
                  >{t('views.admin.adminPortalStatus.revokeRole')}</button>}
                </li>;
              })}
            </ul>
          ) : <p className="mt-3 text-sm text-[#607086]">{t('views.admin.adminPortalStatus.noRoles')}</p>}

          <form onSubmit={submitRole} className="mt-6 grid gap-3 border-t border-[#DCE3EB] pt-5 sm:grid-cols-3">
            <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
              <span>{t('views.admin.adminPortalStatus.role')}</span>
              <select value={roleCode} onChange={(event) => {
                  const nextRole = event.target.value;
                  if (!isAdministrationRoleCode(nextRole)) return;
                  setRoleCode(nextRole);
                  setScopeType(ROLE_SCOPES[nextRole][0]);
                  setScopeId('');

                }} className={inputClassName}>
                {(['system_admin', 'department_head', 'instructor', 'student'] as const).map((role) => <option key={role} value={role}>{roleLabel(role, isAr)}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
              <span>{t('views.admin.adminPortalStatus.scope')}</span>
              <select value={scopeType} onChange={(event) => { setScopeType(event.target.value as AdministrationScopeType); setScopeId('');  }} className={inputClassName}>
                {ROLE_SCOPES[roleCode].map((scope) => <option key={scope} value={scope}>{scopeLabel(scope, isAr)}</option>)}
              </select>
            </label>
            {namedScope && <div className="sm:col-span-3">
              <AcademicRoleScopeSelector
                key={`${account.id}-${roleCode}-${scopeType}`}
                isAr={isAr}
                includeProgram={scopeType === 'program'}
                onChange={setScopeId}
              />
            </div>}
            <button type="submit" disabled={isSaving || (scopeType !== 'global' && !resolvedScopeId)} className="min-h-10 rounded-lg bg-[#082B50] px-4 py-2 text-sm font-bold text-white disabled:opacity-50 sm:col-span-3 sm:justify-self-start">
              {t('views.admin.adminPortalStatus.assignRole')}
            </button>
          </form>
        </section>}
      </div>
      <ConfirmationDialog
        isOpen={pendingAction !== null}
        title={pendingAction?.kind === 'revoke'
          ? t('views.admin.adminPortalStatus.revokeRole')
          : pendingAction?.status === 'disabled'
            ? t('views.admin.adminPortalStatus.disableAccount')
            : t('views.admin.adminPortalStatus.activateAccount')}
        description={pendingAction?.kind === 'revoke'
          ? t('views.admin.adminPortalStatus.confirmRoleRevocation')
          : pendingAction?.status === 'disabled'
            ? t('views.admin.adminPortalStatus.confirmAccountDisable')
            : t('views.admin.adminPortalStatus.confirmAccountActivation')}
        confirmLabel={t('views.admin.adminPortalStatus.confirmAction')}
        variant={pendingAction?.kind === 'revoke' || pendingAction?.status === 'disabled' ? 'danger' : 'primary'}
        isLoading={isSaving}
        onConfirm={confirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </PortalPage>
  );
};
