import { PERMISSIONS_KEY } from '../../../identity/presentation/decorators/permissions.decorator';
import { ROLES_KEY } from '../../../identity/presentation/decorators/roles.decorator';
import { AcademicWorkflowController } from './academic-workflow.controller';

describe('AcademicWorkflowController', () => {
  it('restricts violation review listings to department heads and system administrators with scoped permission', () => {
    const handler = AcademicWorkflowController.prototype.listViolationsForReview;

    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['department_head', 'system_admin']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual([
      'academic.assessments.manage',
    ]);
  });
});
