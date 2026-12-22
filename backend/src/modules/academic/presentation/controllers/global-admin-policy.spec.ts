
import 'reflect-metadata';
import { GLOBAL_ADMIN_KEY } from
  '../../../identity/presentation/decorators/global-admin.decorator';
import { ROLES_KEY } from
  '../../../identity/presentation/decorators/roles.decorator';
import { PERMISSIONS_KEY } from
  '../../../identity/presentation/decorators/permissions.decorator';
import { CompleteAcademicController } from './complete-academic.controller';
import { RemainingAcademicController } from './remaining-academic.controller';
import { AssessmentController } from './assessment.controller';
describe('Central administrator endpoint policy', () => {
  it('requires global scope and permissions for all 18 admin methods', () => {
    let count = 0;

    for (const controller of [CompleteAcademicController, RemainingAcademicController, AssessmentController]) {
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        if (name === 'constructor') continue;

        const handler = Object.getOwnPropertyDescriptor(
          controller.prototype, name
        )?.value;

        if (typeof handler !== 'function') continue;

        const roles = Reflect.getMetadata(ROLES_KEY, handler)
          ?? Reflect.getMetadata(ROLES_KEY, controller);

        if (!Array.isArray(roles)
          || roles.length !== 1
          || roles[0] !== 'system_admin') continue;

        count++;

        expect(Reflect.getMetadata(GLOBAL_ADMIN_KEY, handler)).toBe(true);

        const permissions = Reflect.getMetadata(PERMISSIONS_KEY, handler)
          ?? Reflect.getMetadata(PERMISSIONS_KEY, controller);

        expect(Array.isArray(permissions)).toBe(true);
        expect(permissions.length).toBeGreaterThan(0);
      }
    }

    expect(count).toBe(18);
  });
});
