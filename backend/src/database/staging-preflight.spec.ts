import { DataSource, QueryRunner } from 'typeorm';
import { STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY } from './run-staging-migrations';
import { runStagingPreflight } from './staging-preflight';

const databaseUrl =
  'postgresql://naba_staging_v2:local-test-only@dpg-dcbslfkipgvc7385qqr0-a:5432/naba_academy_staging';

const identity = {
  database_name: 'naba_academy_staging',
  current_database: 'naba_academy_staging',
  database_user: 'naba_staging',
  current_user: 'naba_staging',
  session_user_name: 'naba_staging_v2',
  session_user: 'naba_staging_v2',
  schema_name: 'public',
  current_schema: 'public',
  role_setting: 'naba_staging',
  search_path: '"$user", public',
  server_version_num: '160016',
  session_user_can_assume_effective_role: true,
  session_user_is_member_of_effective_role: true,
  role_memberships: [
    {
      member: 'naba_staging_v2',
      role: 'naba_staging',
      set_option: true,
    },
  ],
};

describe('staging read-only preflight', () => {
  it('uses one read-only transaction and reports whether 179378 is applied', async () => {
    const calls: string[] = [];
    const query = jest.fn(async (sql: string) => {
      calls.push(sql);
      if (sql === STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY) return [identity];
      if (sql.includes('FROM pg_tables')) return [{ count: '60' }];
      if (sql.includes("to_regclass('public.typeorm_migrations')")) {
        return [{ relation: 'public.typeorm_migrations' }];
      }
      if (sql.includes('FROM typeorm_migrations')) {
        return [
          {
            timestamp: '1793780000000',
            name: 'AddAdministrativePersistence1793780000000',
          },
        ];
      }
      if (sql.includes("to_regclass('public.permissions')")) {
        return [{ relation: 'public.permissions' }];
      }
      if (sql.includes('FROM permissions')) return [{ count: '23' }];
      if (sql.includes("to_regclass('public.role_permissions')")) {
        return [{ relation: 'public.role_permissions' }];
      }
      if (sql.includes("to_regclass('public.roles')")) {
        return [{ relation: 'public.roles' }];
      }
      if (sql.includes('SELECT roles.code AS role_code')) return [];
      if (sql.includes('FROM role_permissions')) return [{ count: '0' }];
      return [];
    });
    const queryRunner = {
      connect: jest.fn(async () => undefined),
      startTransaction: jest.fn(async () => undefined),
      query,
      isTransactionActive: true,
      rollbackTransaction: jest.fn(async () => undefined),
      release: jest.fn(async () => undefined),
    } as unknown as QueryRunner;
    const dataSource = {
      options: { type: 'postgres', url: databaseUrl },
      initialize: jest.fn(async () => dataSource),
      createQueryRunner: jest.fn(() => queryRunner),
      destroy: jest.fn(async () => undefined),
    } as unknown as DataSource;
    const log = jest.spyOn(console, 'info').mockImplementation(() => undefined);

    let report: string | undefined;
    try {
      await runStagingPreflight(
        { NODE_ENV: 'staging', DATABASE_URL: databaseUrl },
        dataSource,
      );
      report = log.mock.calls
        .map(([message]) => message)
        .find(
          (message) =>
            typeof message === 'string' &&
            message.includes('"staging_read_only_preflight"'),
        ) as string | undefined;
    } finally {
      log.mockRestore();
    }

    expect(query).toHaveBeenCalledWith('SET TRANSACTION READ ONLY');
    expect(calls[0]).toBe('SET TRANSACTION READ ONLY');
    expect(calls).toContain(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
    expect(dataSource.destroy).toHaveBeenCalledTimes(1);
    expect(report).toBeDefined();
    expect(JSON.parse(report as string)).toMatchObject({
      migration179378Applied: true,
      permissionDefinitionCount: 23,
      roleGrantCount: 0,
      roleGrants: [],
      mutations: false,
    });
  });

  it('rejects non-staging targets before opening a connection', async () => {
    const dataSource = {
      initialize: jest.fn(),
    } as unknown as DataSource;

    await expect(
      runStagingPreflight(
        { NODE_ENV: 'production', DATABASE_URL: databaseUrl },
        dataSource,
      ),
    ).rejects.toThrow('Staging migrations require');
    expect(dataSource.initialize).not.toHaveBeenCalled();
  });
});
