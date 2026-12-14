import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Repository } from 'typeorm';
import { UserRoleAssignmentEntity } from '../../infrastructure/persistence/entities/user-role-assignment.entity';
import { UserEntity } from '../../infrastructure/persistence/entities/user.entity';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { GLOBAL_ROLE_ASSIGNMENT_KEY } from '../decorators/global-role-assignment.decorator';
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
      {
        role: { code: 'student' },
        scopeType: 'global',
        scopeId: null,
      } as UserRoleAssignmentEntity,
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
      {
        roleId: 'role-1',
        role: { code: 'department_head' },
        scopeType: 'department',
        scopeId: 'department-1',
      } as UserRoleAssignmentEntity,
    ]);
    rolePermissionRepository.find.mockResolvedValue([]);

    await expect(
      guard.canActivate(createContext({ id: 'department-head-1' })),
    ).rejects.toThrow('Missing required permission');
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
      {
        roleId: 'role-1',
        role: { code: 'department_head' },
        scopeType: 'department',
        scopeId: 'department-1',
      } as UserRoleAssignmentEntity,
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

  it.each([
    ['system_admin', 'program', 'program-1'],
    ['department_head', 'global', null],
    ['instructor', 'program', 'program-1'],
    ['student', 'department', 'department-1'],
  ])('rejects invalid %s assignment scope %s/%s', async (roleCode, scopeType, scopeId) => {
    getAllAndOverride.mockImplementation((key: string) =>
      key === ROLES_KEY ? [roleCode] : undefined,
    );
    roleAssignmentRepository.find.mockResolvedValue([
      {
        role: { code: roleCode },
        scopeType,
        scopeId,
      } as UserRoleAssignmentEntity,
    ]);

    await expect(
      guard.canActivate(createContext({ id: 'user-1' })),
    ).rejects.toThrow('Insufficient role');
  });

  it('requires a global assignment when an endpoint declares global scope', async () => {
    getAllAndOverride.mockImplementation((key: string) =>
      key === ROLES_KEY
        ? ['system_admin']
        : key === PERMISSIONS_KEY
          ? ['academic.reports.read']
          : key === GLOBAL_ROLE_ASSIGNMENT_KEY
            ? true
            : undefined,
    );
    roleAssignmentRepository.find.mockResolvedValue([
      {
        roleId: 'department-admin',
        role: { code: 'system_admin' },
        scopeType: 'department',
        scopeId: 'department-1',
      } as UserRoleAssignmentEntity,
    ]);

    await expect(
      guard.canActivate(createContext({ id: 'admin-1' })),
    ).rejects.toThrow('Insufficient role');
    expect(rolePermissionRepository.find).not.toHaveBeenCalled();
  });

  it('allows a global role only with an explicit persisted permission grant', async () => {
    getAllAndOverride.mockImplementation((key: string) =>
      key === ROLES_KEY
        ? ['system_admin']
        : key === PERMISSIONS_KEY
          ? ['academic.reports.read']
          : key === GLOBAL_ROLE_ASSIGNMENT_KEY
            ? true
            : undefined,
    );
    roleAssignmentRepository.find.mockResolvedValue([
      {
        roleId: 'global-admin',
        role: { code: 'system_admin' },
        scopeType: 'global',
        scopeId: null,
      } as UserRoleAssignmentEntity,
    ]);
    rolePermissionRepository.find.mockResolvedValue([
      {
        roleId: 'global-admin',
        permission: { code: 'academic.reports.read' },
      } as RolePermissionEntity,
    ]);

    await expect(
      guard.canActivate(createContext({ id: 'admin-1' })),
    ).resolves.toBe(true);
  });
});
