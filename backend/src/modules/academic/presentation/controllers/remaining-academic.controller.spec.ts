import { ROLES_KEY } from '../../../identity/presentation/decorators/roles.decorator';
import { RemainingAcademicController } from './remaining-academic.controller';

describe('RemainingAcademicController scoped administrator roles', () => {
  it('admits system administrators to graduation operations that enforce exact scope in the service', () => {
    const prototype = RemainingAcademicController.prototype;

    expect(Reflect.getMetadata(ROLES_KEY, prototype.reviewProject)).toEqual([
      'instructor',
      'department_head',
      'system_admin',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, prototype.createTraining)).toEqual([
      'department_head',
      'instructor',
      'system_admin',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, prototype.updateTraining)).toEqual([
      'department_head',
      'instructor',
      'system_admin',
    ]);
  });
});
