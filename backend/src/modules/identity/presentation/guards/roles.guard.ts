import { GLOBAL_ADMIN_KEY } from '../decorators/global-admin.decorator';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { Request } from 'express';
import { CanonicalRoleCode } from '../../domain/identity.types';
import { UserRoleAssignmentEntity } from '../../infrastructure/persistence/entities/user-role-assignment.entity';
import { UserEntity } from '../../infrastructure/persistence/entities/user.entity';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { RolePermissionEntity } from '../../infrastructure/persistence/entities/role-permission.entity';

type AuthenticatedRequest = Request & {
  user?: Pick<UserEntity, 'id'>;
  session?: { activeRole?: string | null };
};

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(UserRoleAssignmentEntity)
    private readonly roleAssignmentRepository: Pick<
      Repository<UserRoleAssignmentEntity>,
      'find'
    >,
    @Optional()
    @InjectRepository(RolePermissionEntity)
    private readonly rolePermissionRepository?: Pick<
      Repository<RolePermissionEntity>,
      'find'
    >,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<
      readonly CanonicalRoleCode[] | undefined
    >(ROLES_KEY, [context.getHandler(), context.getClass()]);

    if (!requiredRoles || requiredRoles.length === 0) {
      throw new ForbiddenException('No roles are configured for this endpoint');
    }

    const requiredPermissions = this.reflector.getAllAndOverride<
      readonly string[] | undefined
    >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.user?.id;

    if (!userId) {
      throw new ForbiddenException('Authenticated user is required for role authorization');
    }

    const assignments = await this.roleAssignmentRepository.find({
      where: {
        userId,
        revokedAt: IsNull(),
        assignedAt: LessThanOrEqual(new Date()),
      },
      relations: ['role'],
    });
    const allowedRoles = new Set<string>(requiredRoles);

    const requiresGlobalAdmin =
      this.reflector.getAllAndOverride<boolean>(
        GLOBAL_ADMIN_KEY,
        [context.getHandler(), context.getClass()],
      ) === true;

    const eligibleAssignments = assignments.filter(
      (assignment) =>
        assignment.role &&
        allowedRoles.has(assignment.role.code) &&
        (!request.session?.activeRole ||
          assignment.role.code === request.session.activeRole) &&
        (!requiresGlobalAdmin ||
          (assignment.role.code === 'system_admin' &&
            assignment.scopeType === 'global' &&
            assignment.scopeId === null)),
    );

    if (eligibleAssignments.length === 0) {
      throw new ForbiddenException({ code: 'ACTIVE_ROLE_REQUIRED', message: 'The active session role cannot access this endpoint.' });
    }

    if (requiredPermissions !== undefined) {
      if (
        !Array.isArray(requiredPermissions) ||
        requiredPermissions.length === 0 ||
        requiredPermissions.some(
          (permission) => typeof permission !== 'string' || !permission.trim(),
        )
      ) {
        throw new ForbiddenException('Permission requirements are invalid');
      }
      if (!this.rolePermissionRepository) {
        throw new ForbiddenException('Permission policy is unavailable');
      }
      const roleIds = eligibleAssignments
        .filter((assignment) => assignment.role && allowedRoles.has(assignment.role.code))
        .map((assignment) => assignment.roleId);
      if (roleIds.length === 0) {
        throw new ForbiddenException({ code: 'ACTIVE_ROLE_REQUIRED', message: 'The active session role cannot access this endpoint.' });
      }
      const grants = await this.rolePermissionRepository.find({
        where: roleIds.map((roleId) => ({ roleId })),
        relations: ['permission'],
      });
      const granted = new Set(
        grants
          .map((grant) => grant.permission?.code)
          .filter((code): code is string => Boolean(code)),
      );
      if (!requiredPermissions.every((permission) => granted.has(permission))) {
        throw new ForbiddenException({ code: 'ROLE_PERMISSION_MISSING', message: 'Missing required permission' });
      }
    }

    return true;
  }
}
