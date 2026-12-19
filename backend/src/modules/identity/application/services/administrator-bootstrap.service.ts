import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RoleEntity } from '../../infrastructure/persistence/entities/role.entity';
import { UserEntity } from '../../infrastructure/persistence/entities/user.entity';
import { UserRoleAssignmentEntity } from '../../infrastructure/persistence/entities/user-role-assignment.entity';

export type AdministratorBootstrapResult = 'created' | 'already_bootstrapped';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class AdministratorBootstrapService {
  constructor(private readonly dataSource: DataSource) {}

  async bootstrap(
    userId: string,
    approvalReference: string,
    allowExistingStudent: boolean,
  ): Promise<AdministratorBootstrapResult> {
    if (!UUID_PATTERN.test(userId)) {
      throw new ConflictException('An exact valid account ID is required');
    }
    if (
      typeof approvalReference !== 'string' ||
      !approvalReference.trim() ||
      approvalReference.trim().length > 120
    ) {
      throw new ConflictException('A valid owner approval reference is required');
    }

    return this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(UserEntity, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user) throw new NotFoundException('The selected account does not exist');
      if (
        user.accountStatus !== 'active' ||
        !user.emailVerifiedAt ||
        user.disabledAt
      ) {
        throw new ForbiddenException('The selected account must be active and email-verified');
      }

      const assignments = await manager.find(UserRoleAssignmentEntity, {
        where: { userId },
        relations: ['role'],
      });

      const hasStudentAssignment = assignments.some(
        (assignment) => assignment.role?.code === 'student',
      );
      if (hasStudentAssignment && !allowExistingStudent) {
        throw new ForbiddenException(
          'Existing student accounts require the explicit student-preservation option',
        );
      }

      const nonRevokedAssignments = assignments.filter(
        (assignment) => assignment.revokedAt === null,
      );
      const nonStudentAssignments = nonRevokedAssignments.filter(
        (assignment) => assignment.role?.code !== 'student',
      );
      if (
        nonStudentAssignments.length === 1 &&
        nonStudentAssignments[0].role?.code === 'system_admin' &&
        nonStudentAssignments[0].scopeType === 'global' &&
        nonStudentAssignments[0].scopeId === null &&
        nonStudentAssignments[0].assignedAt <= new Date()
      ) {
        return 'already_bootstrapped';
      }
      if (nonStudentAssignments.length > 0) {
        throw new ConflictException(
          'Bootstrap requires an account with no active or pending role assignments',
        );
      }

      const administratorRole = await manager.findOne(RoleEntity, {
        where: { code: 'system_admin' },
      });
      if (!administratorRole) {
        throw new ConflictException('The canonical system_admin role is not provisioned');
      }

      const assignment = manager.create(UserRoleAssignmentEntity, {
        userId: user.id,
        roleId: administratorRole.id,
        scopeType: 'global',
        scopeId: null,
        assignedByUserId: null,
        approvalReference: approvalReference.trim(),
      });
      await manager.save(UserRoleAssignmentEntity, assignment);
      return 'created';
    });
  }
}
