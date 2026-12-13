import { ConflictException, ForbiddenException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { RoleEntity } from '../../infrastructure/persistence/entities/role.entity';
import { UserEntity } from '../../infrastructure/persistence/entities/user.entity';
import { UserRoleAssignmentEntity } from '../../infrastructure/persistence/entities/user-role-assignment.entity';
import { AdministratorBootstrapService } from './administrator-bootstrap.service';

describe('AdministratorBootstrapService', () => {
  const selectedUser = {
    id: 'd8e66c88-0f47-4a2d-a645-000000000001',
    accountStatus: 'active',
    emailVerifiedAt: new Date('2026-01-01T00:00:00Z'),
    disabledAt: null,
  } as UserEntity;
  const manager = {
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn((_entity: unknown, values: object) => values),
    save: jest.fn(),
  };
  const dataSource = {
    transaction: jest.fn((callback: (tx: EntityManager) => Promise<unknown>) =>
      callback(manager as unknown as EntityManager),
    ),
  } as unknown as DataSource;
  const service = new AdministratorBootstrapService(dataSource);

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOne.mockImplementation(async (entity: unknown) =>
      entity === UserEntity ? { ...selectedUser } : { id: 'system-admin-role' },
    );
    manager.find.mockResolvedValue([]);
    manager.save.mockResolvedValue(undefined);
  });

  it('requires an exact valid account identifier', async () => {
    await expect(service.bootstrap('not-a-uuid', 'APPROVAL-1', false)).rejects.toThrow(ConflictException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('requires an owner approval reference before any transaction', async () => {
    await expect(service.bootstrap(selectedUser.id, ' ', false)).rejects.toThrow(ConflictException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it.each([
    { accountStatus: 'disabled', emailVerifiedAt: selectedUser.emailVerifiedAt },
    { accountStatus: 'pending_verification', emailVerifiedAt: null },
  ])('refuses an inactive or unverified account', async (identity) => {
    manager.findOne.mockResolvedValue(identity);
    await expect(service.bootstrap(selectedUser.id, 'APPROVAL-1', false)).rejects.toThrow(ForbiddenException);
    expect(manager.find).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('never promotes or mutates an existing student account', async () => {
    manager.find.mockResolvedValue([
      { role: { code: 'student' }, revokedAt: null } as UserRoleAssignmentEntity,
    ]);

    await expect(service.bootstrap(selectedUser.id, 'APPROVAL-1', false)).rejects.toThrow(
      /explicit student-preservation option/,
    );
    expect(manager.save).not.toHaveBeenCalled();
    expect(manager.findOne).toHaveBeenCalledWith(UserEntity, expect.any(Object));
  });

  it('preserves a selected student assignment when the owner explicitly approves dual-role bootstrap', async () => {
    const studentAssignment = {
      role: { code: 'student' },
      revokedAt: null,
      scopeType: 'global',
      scopeId: null,
    } as UserRoleAssignmentEntity;
    manager.find.mockResolvedValue([studentAssignment]);

    await expect(
      service.bootstrap(selectedUser.id, 'OWNER-APPROVAL-42', true),
    ).resolves.toBe('created');
    expect(manager.save).toHaveBeenCalledTimes(1);
    expect(studentAssignment).toMatchObject({
      role: { code: 'student' },
      revokedAt: null,
      scopeType: 'global',
      scopeId: null,
    });
  });

  it('creates only a global system_admin assignment for an eligible selected account', async () => {
    const originalUser = { ...selectedUser };

    await expect(service.bootstrap(selectedUser.id, 'OWNER-APPROVAL-42', false)).resolves.toBe('created');
    expect(manager.create).toHaveBeenCalledWith(
      UserRoleAssignmentEntity,
      expect.objectContaining({
        userId: selectedUser.id,
        roleId: 'system-admin-role',
        scopeType: 'global',
        scopeId: null,
        assignedByUserId: null,
        approvalReference: 'OWNER-APPROVAL-42',
      }),
    );
    expect(manager.save).toHaveBeenCalledWith(UserRoleAssignmentEntity, expect.any(Object));
    expect(selectedUser).toEqual(originalUser);
  });

  it('is idempotent for the same existing global administrator', async () => {
    manager.find.mockResolvedValue([
      {
        role: { code: 'system_admin' },
        scopeType: 'global',
        scopeId: null,
        revokedAt: null,
        assignedAt: new Date(Date.now() - 1000),
      } as UserRoleAssignmentEntity,
    ]);

    await expect(service.bootstrap(selectedUser.id, 'OWNER-APPROVAL-42', false)).resolves.toBe('already_bootstrapped');
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('does not convert another role assignment or broaden a department assignment', async () => {
    manager.find.mockResolvedValue([
      {
        role: { code: 'system_admin' },
        scopeType: 'department',
        scopeId: 'department-1',
        revokedAt: null,
        assignedAt: new Date(Date.now() - 1000),
      } as UserRoleAssignmentEntity,
    ]);

    await expect(service.bootstrap(selectedUser.id, 'OWNER-APPROVAL-42', false)).rejects.toThrow(ConflictException);
    expect(manager.save).not.toHaveBeenCalled();
  });
});
