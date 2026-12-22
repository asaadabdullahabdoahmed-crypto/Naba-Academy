import { GLOBAL_ADMIN_KEY } from '../decorators/global-admin.decorator';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Repository } from 'typeorm';
import { UserRoleAssignmentEntity } from '../../infrastructure/persistence/entities/user-role-assignment.entity';
import { UserEntity } from '../../infrastructure/persistence/entities/user.entity';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { RolePermissionEntity } from '../../infrastructure/persistence/entities/role-permission.entity';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const handler = jest.fn();
  const controller = jest.fn();
  let reflector: Reflector;
  let getAllAndOverride: jest.SpyInstance;
  let roleAssignmentRepository: jest.Mocked<
    Pick<Repository<UserRoleAssignmentEntity>, 'find'>
  >;
  let rolePermissionRepository: jest.Mocked<
    Pick<Repository<RolePermissionEntity>, 'find'>
  >;
  let guard: RolesGuard;

  function createContext(user?: Pick<UserEntity, 'id'>): ExecutionContext {
    return {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    reflector = new Reflector();
    getAllAndOverride = jest.spyOn(reflector, 'getAllAndOverride');
    roleAssignmentRepository = {
      find: jest.fn(),
    };
    rolePermissionRepository = {
      find: jest.fn(),
    };
    guard = new RolesGuard(reflector, roleAssignmentRepository, rolePermissionRepository);
    getAllAndOverride.mockImplementation((key: string) =>
      key === ROLES_KEY ? ['student'] : undefined,
    );
  });

  it('allows an authenticated user with an active required role', async () => {
    getAllAndOverride.mockImplementation((key: string) =>
      key === ROLES_KEY ? ['student'] : undefined,
    );
    roleAssignmentRepository.find.mockResolvedValue([
      { role: { code: 'student' } } as UserRoleAssignmentEntity,
    ]);

    await expect(
      guard.canActivate(createContext({ id: 'student-1' })),
    ).resolves.toBe(true);
    expect(getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [
      handler,
      controller,
    ]);
    expect(roleAssignmentRepository.find).toHaveBeenCalledWith({
      where: {
        userId: 'student-1',
        revokedAt: expect.anything(),
        assignedAt: expect.anything(),
      },
      relations: ['role'],
    });
  });

  it('denies a user whose active roles do not include a required role', async () => {
    getAllAndOverride.mockReturnValue(['student']);
    roleAssignmentRepository.find.mockResolvedValue([
      { role: { code: 'instructor' } } as UserRoleAssignmentEntity,
    ]);

    await expect(
      guard.canActivate(createContext({ id: 'instructor-1' })),
    ).rejects.toThrow(ForbiddenException);
  });

  it('denies access when role requirements are missing or empty', async () => {
    for (const requiredRoles of [undefined, []]) {
      getAllAndOverride.mockReturnValue(requiredRoles);

      await expect(
        guard.canActivate(createContext({ id: 'user-1' })),
      ).rejects.toThrow(ForbiddenException);
    }

    expect(roleAssignmentRepository.find).not.toHaveBeenCalled();
  });

  it('denies role checks without an authenticated user', async () => {
    getAllAndOverride.mockReturnValue(['student']);

    await expect(guard.canActivate(createContext())).rejects.toThrow(
      ForbiddenException,
    );
    expect(roleAssignmentRepository.find).not.toHaveBeenCalled();
  });

  it('denies an active role when the persisted permission grant is missing', async () => {
    getAllAndOverride.mockImplementation((key: string) =>
      key === ROLES_KEY
        ? ['department_head']
        : key === PERMISSIONS_KEY
          ? ['academic.reports.read']
          : undefined,
    );
    roleAssignmentRepository.find.mockResolvedValue([
      { roleId: 'role-1', role: { code: 'department_head' } } as UserRoleAssignmentEntity,
    ]);
    rolePermissionRepository.find.mockResolvedValue([]);

    await expect(
      guard.canActivate(createContext({ id: 'department-head-1' })),
    ).rejects.toThrow('Missing required permission');
  });

  it('denies a role when permission metadata is configured but empty or invalid', async () => {
    roleAssignmentRepository.find.mockResolvedValue([
      { roleId: 'role-1', role: { code: 'department_head' } } as UserRoleAssignmentEntity,
    ]);

    for (const requiredPermissions of [[], ['']]) {
      getAllAndOverride.mockImplementation((key: string) =>
        key === ROLES_KEY
          ? ['department_head']
          : key === PERMISSIONS_KEY
            ? requiredPermissions
            : undefined,
      );

      await expect(
        guard.canActivate(createContext({ id: 'department-head-1' })),
      ).rejects.toThrow('Permission requirements are invalid');
    }

    expect(rolePermissionRepository.find).not.toHaveBeenCalled();
  });

  it('allows an active role with a matching persisted permission grant', async () => {
    getAllAndOverride.mockImplementation((key: string) =>
      key === ROLES_KEY
        ? ['department_head']
        : key === PERMISSIONS_KEY
          ? ['academic.reports.read']
          : undefined,
    );
    roleAssignmentRepository.find.mockResolvedValue([
      { roleId: 'role-1', role: { code: 'department_head' } } as UserRoleAssignmentEntity,
    ]);
    rolePermissionRepository.find.mockResolvedValue([
      {
        roleId: 'role-1',
        permission: { code: 'academic.reports.read' },
      } as RolePermissionEntity,
    ]);

    await expect(
      guard.canActivate(createContext({ id: 'department-head-1' })),
    ).resolves.toBe(true);
  });

  describe('global administrator protection', () => {
    beforeEach(() => {
      getAllAndOverride.mockImplementation((key: string) =>
        key === ROLES_KEY
          ? ['system_admin']
          : key === GLOBAL_ADMIN_KEY
            ? true
            : key === PERMISSIONS_KEY
              ? ['academic.finance.manage']
              : undefined,
      );
    });

    it.each([
      ['department', 'department-1'],
      ['global', 'unexpected-scope'],
    ])('rejects invalid global scope: %s', async (scopeType, scopeId) => {
      roleAssignmentRepository.find.mockResolvedValue([
        {
          roleId: 'admin-role',
          role: { code: 'system_admin' },
          scopeType,
          scopeId,
        } as UserRoleAssignmentEntity,
      ]);

      await expect(
        guard.canActivate(createContext({ id: 'admin-1' })),
      ).rejects.toThrow(ForbiddenException);

      expect(rolePermissionRepository.find).not.toHaveBeenCalled();
    });

    it.each([false, true])(
      'requires persisted permission for global admin: %s',
      async (hasPermission) => {
        roleAssignmentRepository.find.mockResolvedValue([
          {
            roleId: 'admin-role',
            role: { code: 'system_admin' },
            scopeType: 'global',
            scopeId: null,
          } as UserRoleAssignmentEntity,
        ]);

        rolePermissionRepository.find.mockResolvedValue(
          hasPermission
            ? [{ permission: { code: 'academic.finance.manage' } } as never]
            : [],
        );

        const result = guard.canActivate(
          createContext({ id: 'admin-1' }),
        );

        if (hasPermission) {
          await expect(result).resolves.toBe(true);
        } else {
          await expect(result).rejects.toThrow(ForbiddenException);
        }
      },
    );
  });
});
