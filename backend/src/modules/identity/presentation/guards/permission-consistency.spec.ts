import { ExecutionContext } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Reflector } from '@nestjs/core';
import { RolePermissionEntity } from '../../infrastructure/persistence/entities/role-permission.entity';
import { UserRoleAssignmentEntity } from '../../infrastructure/persistence/entities/user-role-assignment.entity';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

const migrationDirectory = resolve(__dirname, '../../../../database/migrations');
const administrativeMigration = readFileSync(
  resolve(migrationDirectory, '1793780000000-AddAdministrativePersistence.ts'),
  'utf8',
);
const permissionSeed = administrativeMigration.match(
  /WITH inserted_permissions AS \([\s\S]*?ON CONFLICT/,
)?.[0];
if (!permissionSeed) throw new Error('Unable to read the committed permission seed.');

const permissionCodes = Array.from(
  permissionSeed.matchAll(/\('([a-z][a-z._]+)'/g),
  (match) => match[1],
);
const teacherAssignmentPermissionMigration = readFileSync(
  resolve(migrationDirectory, '1793790000000-AddTeacherAssignmentPermission.ts'),
  'utf8',
);
if (
  teacherAssignmentPermissionMigration.includes(
    "'academic.teacher_assignments.manage'",
  )
) {
  permissionCodes.push('academic.teacher_assignments.manage');
}

describe('committed permission-definition consistency', () => {
  it('contains exactly 23 unique runtime permission definitions', () => {
    expect(new Set(permissionCodes).size).toBe(23);
    expect(permissionCodes).toHaveLength(23);
  });

  it('keeps the owner proposal aligned without assigning unused permission keys', () => {
    const proposal = JSON.parse(
      readFileSync(
        resolve(
          __dirname,
          '../../../../../../docs/academic/role-permission-matrix.proposal.json',
        ),
        'utf8',
      ),
    ) as {
      permissionDefinitions: string[];
      unimplementedPermissionKeys: string[];
      roles: Record<string, { permissions: string[] }>;
    };
    expect([...proposal.permissionDefinitions].sort()).toEqual(
      [...permissionCodes].sort(),
    );
    const proposedGrants = Object.values(proposal.roles).flatMap(
      ({ permissions }) => permissions,
    );
    for (const permission of proposal.unimplementedPermissionKeys) {
      expect(proposedGrants).not.toContain(permission);
    }
  });

  it.each(permissionCodes)(
    'accepts an explicit persisted grant for %s',
    async (permissionCode) => {
      const handler = jest.fn();
      const controller = jest.fn();
      const reflector = {
        getAllAndOverride: jest.fn((key: string) =>
          key === ROLES_KEY ? ['system_admin'] : [permissionCode],
        ),
      } as unknown as Reflector;
      const assignments = {
        find: jest.fn().mockResolvedValue([
          {
            roleId: 'global-admin',
            role: { code: 'system_admin' },
            scopeType: 'global',
            scopeId: null,
          } as UserRoleAssignmentEntity,
        ]),
      };
      const grants = {
        find: jest.fn().mockResolvedValue([
          {
            roleId: 'global-admin',
            permission: { code: permissionCode },
          } as RolePermissionEntity,
        ]),
      };
      const guard = new RolesGuard(reflector, assignments, grants);
      const context = {
        getHandler: () => handler,
        getClass: () => controller,
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'admin-user' } }),
        }),
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(grants.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: [{ roleId: 'global-admin' }],
          relations: ['permission'],
        }),
      );
    },
  );
});
