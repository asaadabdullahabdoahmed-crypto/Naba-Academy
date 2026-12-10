import { DataSource } from 'typeorm';
import { AddAdministrativePersistence1793780000000 } from './1793780000000-AddAdministrativePersistence';

describe('administrative persistence migration safety', () => {
  const createQueryRunner = (initiallyActive = false) => {
    const queryRunner = new DataSource({ type: 'postgres' }).createQueryRunner();
    let transactionActive = initiallyActive;
    Object.defineProperty(queryRunner, 'isTransactionActive', {
      configurable: true,
      get: () => transactionActive,
    });
    const query = jest.spyOn(queryRunner, 'query').mockResolvedValue([]);
    const startTransaction = jest
      .spyOn(queryRunner, 'startTransaction')
      .mockImplementation(async () => {
        transactionActive = true;
      });
    const commitTransaction = jest
      .spyOn(queryRunner, 'commitTransaction')
      .mockImplementation(async () => {
        transactionActive = false;
      });
    const rollbackTransaction = jest
      .spyOn(queryRunner, 'rollbackTransaction')
      .mockImplementation(async () => {
        transactionActive = false;
      });

    return {
      queryRunner,
      query,
      startTransaction,
      commitTransaction,
      rollbackTransaction,
    };
  };

  it('preserves existing permission metadata and tracks only newly added role grants', async () => {
    const { queryRunner, query } = createQueryRunner();

    await new AddAdministrativePersistence1793780000000().up(queryRunner);

    const statements = query.mock.calls.map(([statement]) => statement);
    const schemaAndPermissionSql = statements.join('\n');
    expect(schemaAndPermissionSql).not.toMatch(/CREATE TABLE IF NOT EXISTS/i);
    expect(schemaAndPermissionSql).toContain('ON CONFLICT ("code") DO NOTHING');
    expect(schemaAndPermissionSql).toContain('RETURNING "code","name_ar","name_en"');
    expect(schemaAndPermissionSql).toContain(
      'INSERT INTO "migration_179378_permissions"',
    );
    expect(schemaAndPermissionSql).toContain('INSERT INTO "role_permissions"');
    expect(schemaAndPermissionSql).toContain('RETURNING "role_id", "permission_id", "granted_at"');
    expect(schemaAndPermissionSql).toContain(
      'INSERT INTO "migration_179378_role_permission_grants"',
    );
    expect(schemaAndPermissionSql).toContain(
      "(p.code LIKE 'academic.%' OR p.code = 'system.health.read')",
    );
  });

  it('refuses to roll back when administrative data exists and performs no drops or grant changes', async () => {
    const {
      queryRunner,
      query,
      startTransaction,
      rollbackTransaction,
    } = createQueryRunner();
    query.mockImplementation(async (statement: string) => {
      if (statement.includes('SELECT EXISTS') && statement.includes('"study_plans"')) {
        return [{ has_data: true }];
      }
      return [];
    });

    await expect(
      new AddAdministrativePersistence1793780000000().down(queryRunner),
    ).rejects.toThrow(/study_plans contains records/);

    const statements = query.mock.calls.map(([statement]) => statement);
    expect(startTransaction).toHaveBeenCalledTimes(1);
    expect(statements.slice(0, 3)).toEqual([
      'LOCK TABLE "study_plan_courses" IN ACCESS EXCLUSIVE MODE',
      'LOCK TABLE "study_plans" IN ACCESS EXCLUSIVE MODE',
      'LOCK TABLE "platform_settings" IN ACCESS EXCLUSIVE MODE',
    ]);
    expect(statements.some((statement) => statement.trimStart().startsWith('DELETE'))).toBe(
      false,
    );
    expect(statements.some((statement) => statement.startsWith('DROP TABLE'))).toBe(false);
    expect(rollbackTransaction).toHaveBeenCalledTimes(1);
  });

  it('reverts only role grants recorded as inserted by this migration', async () => {
    const { queryRunner, query, startTransaction, commitTransaction } =
      createQueryRunner();
    query.mockImplementation(async (statement: string) => {
      if (statement.includes('SELECT EXISTS')) return [{ has_data: false }];
      return [];
    });

    await new AddAdministrativePersistence1793780000000().down(queryRunner);

    const statements = query.mock.calls.map(([statement]) => statement);
    const grantCleanup = statements.find((statement) =>
      statement.includes('DELETE FROM "role_permissions"'),
    );
    expect(startTransaction).toHaveBeenCalledTimes(1);
    expect(grantCleanup).toContain('"migration_179378_role_permission_grants"');
    expect(grantCleanup).toContain('role_permission."granted_at" = migration_grant."granted_at"');
    const permissionCleanup = statements.find((statement) =>
      statement.includes('DELETE FROM "permissions"'),
    );
    expect(permissionCleanup).toContain('"migration_179378_permissions"');
    expect(permissionCleanup).toContain('IS NOT DISTINCT FROM');
    expect(permissionCleanup).toContain('NOT EXISTS');
    expect(statements.indexOf(grantCleanup!)).toBeLessThan(
      statements.indexOf('DROP TABLE "study_plan_courses";'),
    );
    expect(commitTransaction).toHaveBeenCalledTimes(1);
  });

  it('leaves transaction ownership to the migration runner', async () => {
    const {
      queryRunner,
      query,
      startTransaction,
      commitTransaction,
      rollbackTransaction,
    } = createQueryRunner(true);
    query.mockImplementation(async (statement: string) => {
      if (statement.includes('SELECT EXISTS')) return [{ has_data: false }];
      return [];
    });

    await new AddAdministrativePersistence1793780000000().down(queryRunner);

    expect(startTransaction).not.toHaveBeenCalled();
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
  });
});
