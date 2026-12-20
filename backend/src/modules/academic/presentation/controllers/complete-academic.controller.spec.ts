import { PERMISSIONS_KEY } from '../../../identity/presentation/decorators/permissions.decorator';
import { ROLES_KEY } from '../../../identity/presentation/decorators/roles.decorator';
import { CompleteAcademicController } from './complete-academic.controller';

describe('CompleteAcademicController library authorization contract', () => {
  it('protects library catalog management with the existing system-admin permission', () => {
    const handler = CompleteAcademicController.prototype.createLibraryResourceForAdministration;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['system_admin']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual([
      'academic.library.manage',
    ]);
  });

  it('scopes reservation history to the authenticated student', () => {
    const handler = CompleteAcademicController.prototype.listMyLibraryReservations;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['student']);
  });

  it('protects administrative account details with the user-management permission', () => {
    const handler = CompleteAcademicController.prototype.getUser;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['system_admin']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual(['academic.users.manage']);
  });

  it('protects account status and role assignment actions with the existing user-management permission', () => {
    for (const handler of [
      CompleteAcademicController.prototype.updateUserStatus,
      CompleteAcademicController.prototype.assignUserRole,
      CompleteAcademicController.prototype.revokeUserRole,
    ]) {
      expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['system_admin']);
      expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual(['academic.users.manage']);
    }
  });

  it('protects the configured role-permission matrix with the existing role-management permission', () => {
    const handler = CompleteAcademicController.prototype.listRolePermissions;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['system_admin']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual(['academic.roles.manage']);
  });

  it('protects admissions review with the system-admin admission permission', () => {
    const handler = CompleteAcademicController.prototype.listAdmissions;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['system_admin']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual(['academic.admissions.manage']);
  });

  it('protects finance ledger review with the system-admin finance permission', () => {
    const handler = CompleteAcademicController.prototype.listFinanceEntries;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['system_admin']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual(['academic.finance.manage']);
  });
});
