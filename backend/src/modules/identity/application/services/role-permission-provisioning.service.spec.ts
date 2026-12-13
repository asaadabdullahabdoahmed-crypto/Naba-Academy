import { BadRequestException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { PermissionEntity } from '../../infrastructure/persistence/entities/permission.entity';
import { RoleEntity } from '../../infrastructure/persistence/entities/role.entity';
import { RolePermissionProvisioningService } from './role-permission-provisioning.service';

describe('RolePermissionProvisioningService', () => {
  const manager = {
    findOne: jest.fn(),
    query: jest.fn(),
  };
  const dataSource = {
    transaction: jest.fn((callback: (tx: EntityManager) => Promise<unknown>) =>
      callback(manager as unknown as EntityManager),
    ),
  } as unknown as DataSource;
  const service = new RolePermissionProvisioningService(dataSource);
  const approvedMatrix = {
    status: 'approved',
    approvalReference: 'SEC-APPROVAL-42',
    grants: [{ roleCode: 'department_head', permissionCode: 'academic.sections.manage' }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOne.mockImplementation(async (entity: unknown) =>
      entity === RoleEntity ? { id: 'role-id' } : { id: 'permission-id' },
    );
    manager.query.mockResolvedValue([{ role_id: 'role-id' }]);
  });

  it('refuses the proposed matrix and does not open a write transaction', async () => {
    await expect(
      service.provision({ ...approvedMatrix, status: 'proposed' }),
    ).rejects.toThrow(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('rejects duplicate grant entries before opening a transaction', async () => {
    await expect(
      service.provision({
        ...approvedMatrix,
        grants: [...approvedMatrix.grants, ...approvedMatrix.grants],
      }),
    ).rejects.toThrow(/Duplicate/);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('adds only exact canonical-role grants and treats repeat execution as idempotent', async () => {
    const first = await service.provision(approvedMatrix);
    manager.query.mockResolvedValueOnce([]);
    const second = await service.provision(approvedMatrix);

    expect(first).toEqual({ added: 1, alreadyPresent: 0 });
    expect(second).toEqual({ added: 0, alreadyPresent: 1 });
    expect(manager.findOne).toHaveBeenCalledWith(RoleEntity, {
      where: { code: 'department_head' },
    });
    expect(manager.findOne).toHaveBeenCalledWith(PermissionEntity, {
      where: { code: 'academic.sections.manage' },
    });
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT ("role_id", "permission_id") DO NOTHING'),
      ['role-id', 'permission-id', 'SEC-APPROVAL-42'],
    );
  });

  it('denies a grant when its permission definition is absent', async () => {
    manager.findOne.mockImplementation(async (entity: unknown) =>
      entity === RoleEntity ? { id: 'role-id' } : null,
    );

    await expect(service.provision(approvedMatrix)).rejects.toThrow(/Unknown canonical role or permission/);
    expect(manager.query).not.toHaveBeenCalled();
  });

  it('rejects non-canonical roles', async () => {
    await expect(
      service.provision({
        ...approvedMatrix,
        grants: [{ roleCode: 'super_admin', permissionCode: 'academic.sections.manage' }],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });
});
