import { PERMISSIONS_KEY } from '../../../identity/presentation/decorators/permissions.decorator';
import { ROLES_KEY } from '../../../identity/presentation/decorators/roles.decorator';
import { RemainingAcademicController } from './remaining-academic.controller';

describe('RemainingAcademicController administration authorization contract', () => {
  it('protects the global support inbox with the existing system-admin permission', () => {
    const handler = RemainingAcademicController.prototype.listAdminTickets;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['system_admin']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual([
      'academic.support.manage',
    ]);
  });

  it('protects administrative support-ticket updates with the existing system-admin permission', () => {
    const handler = RemainingAcademicController.prototype.updateAdminTicket;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['system_admin']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual([
      'academic.support.manage',
    ]);
  });

  it('limits alumni profile reads to the current student or system administrator', () => {
    const handler = RemainingAcademicController.prototype.alumniProfile;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      'student',
      'system_admin',
    ]);
  });
});
