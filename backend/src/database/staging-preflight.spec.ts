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
  it('uses one verified read-only transaction and emits only safe aggregate diagnostics', async () => {
    const calls: string[] = [];
    const query = jest.fn(async (sql: string) => {
      calls.push(sql);
      if (sql === STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY) return [identity];
      if (sql.includes('information_schema.tables')) {
        return [
          'users',
          'roles',
          'permissions',
          'role_permissions',
          'user_role_assignments',
          'user_sessions',
          'email_verification_tokens',
          'password_reset_tokens',
          'user_account_status_events',
        ].map((table_name) => ({ table_name }));
      }
      if (sql.includes('information_schema.table_constraints')) return [];
      if (sql.includes('FROM pg_indexes')) return [];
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
      if (sql.includes('SELECT count(*)::text AS count FROM users')) {
        return [{ count: '900' }];
      }
      if (sql.includes('FROM user_role_assignments ura') && sql.includes('AS total')) {
        if (sql.includes("r.code = ANY")) {
          return [{ total: '2', active: '1', future_dated: '1' }];
        }
        return [{
          total: '4',
          active: '1',
          inactive: '1',
          revoked: '1',
          future_dated: '1',
        }];
      }
      if (sql.includes('SELECT count(*)::text AS count FROM permissions')) {
        return [{ count: '23' }];
      }
      if (sql.includes('SELECT roles.code AS role_code')) return [];
      if (sql.includes('SELECT count(*)::text AS count FROM role_permissions')) {
        return [{ count: '3' }];
      }
      if (sql.includes('GROUP BY code')) {
        return [
          { code: 'system_admin', count: '1' },
          { code: 'department_head', count: '1' },
          { code: 'instructor', count: '1' },
          { code: 'student', count: '1' },
        ];
      }
      if (sql.includes('FROM users u')) {
        return [{
          normalized_email: 'department-head-b@naba.test',
          account_status: 'active',
          email_verified: true,
          role_code: 'department_head',
          scope_type: 'global',
          scope_id: null,
          assigned_at: '2025-01-01T00:00:00.000Z',
          revoked_at: null,
        }];
      }
      return [];
    });
    let transactionActive = false;
    const queryRunner = {
      connect: jest.fn(async () => undefined),
      startTransaction: jest.fn(async () => {
        transactionActive = true;
      }),
      query,
      get isTransactionActive() {
        return transactionActive;
      },
      rollbackTransaction: jest.fn(async () => {
        transactionActive = false;
      }),
      release: jest.fn(async () => undefined),
    } as unknown as QueryRunner;
    const dataSource = {
      options: { type: 'postgres', url: databaseUrl },
      migrations: [],
      initialize: jest.fn(async () => dataSource),
      createQueryRunner: jest.fn(() => queryRunner),
      destroy: jest.fn(async () => undefined),
    } as unknown as DataSource;
    const log = jest.spyOn(console, 'info').mockImplementation(() => undefined);

    let report: string | undefined;
    try {
      await runStagingPreflight(
        {
          NODE_ENV: 'staging',
          DATABASE_URL: databaseUrl,
          ACADEMIC_CATALOG_READS_ENABLED: 'true',
        },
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
    expect(queryRunner.startTransaction).toHaveBeenCalledWith('REPEATABLE READ');
    expect(calls.every((sql) => /^\s*(SELECT|SET TRANSACTION READ ONLY)/i.test(sql))).toBe(true);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
    expect(dataSource.destroy).toHaveBeenCalledTimes(1);
    expect(report).toBeDefined();
    expect(JSON.parse(report as string)).toMatchObject({
      migration179378Applied: true,
      userCount: 900,
      userRoleAssignments: {
        total: 4,
        active: 1,
        inactive: 1,
        revoked: 1,
        futureDated: 1,
      },
      unexpectedGlobalDepartmentHeadOrInstructorAssignments: {
        total: 2,
        active: 1,
        futureDated: 1,
      },
      plannedSyntheticAccounts: {
        plannedCount: 9,
        existingCount: 1,
        missingCount: 8,
        missingRoleAssignmentAccountCount: 0,
        conflictingAccountCount: 1,
        conflictingAssignmentCount: 1,
      },
      permissionDefinitionCount: 23,
      roleGrantCount: 3,
      roleGrants: [],
      effectiveAcademicFeatureFlags: {
        ACADEMIC_CATALOG_READS_ENABLED: true,
        ACADEMIC_OPERATIONS_ENABLED: false,
        ASSESSMENTS_ENABLED: false,
        ACADEMIC_WORKFLOWS_ENABLED: false,
        COMPLETE_ACADEMIC_ENABLED: false,
      },
      accountInitializer: {
        ready: false,
        readinessScope:
          'database and identity schema prerequisites; password values are not checked',
        passwordRequirements: {
          requiredPerAccount: true,
          nonEmpty: true,
          minimumCharacters: 16,
          lengthMetric: 'JavaScript string length',
          trimmed: false,
          characterClassRequirements: 'none',
          uniquePerAccount: true,
          uniquenessComparison: 'exact string equality',
          valuesInspected: false,
          valuesLogged: false,
        },
        applyRequirements: {
          defaultMode: 'dry-run',
          flag: '--apply',
          databaseTargetConfirmation: {
            environmentVariable: 'STAGING_DATABASE_CONFIRMATION',
            requiredValue: 'naba_academy_staging',
            alwaysRequired: true,
          },
          applyConfirmation: {
            environmentVariable: 'STAGING_INIT_CONFIRMATION',
            requiredValue: 'naba_academy_staging:apply',
          },
        },
        passwordResetRequirements: {
          confirmationEnvironmentVariable: 'STAGING_PASSWORD_RESET_CONFIRMATION',
          requiredConfirmation: 'naba_academy_staging:reset-password',
          requiresApply: true,
        },
        accountUnlockRequirements: {
          confirmationEnvironmentVariable: 'STAGING_ACCOUNT_UNLOCK_CONFIRMATION',
          requiredConfirmation: 'naba_academy_staging:unlock-accounts',
          requiresApply: true,
        },
      },
      mutations: false,
      readOnlyTransactionRolledBack: true,
    });
    expect(report).not.toContain('local-test-only');
    expect(report).not.toContain('@naba.test');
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

  it('redacts connection error details', async () => {
    const dataSource = {
      initialize: jest
        .fn()
        .mockRejectedValue(
          new Error('connection failed: postgresql://user:credential@host/database'),
        ),
    } as unknown as DataSource;
    let failure: unknown;

    try {
      await runStagingPreflight(
        { NODE_ENV: 'staging', DATABASE_URL: databaseUrl },
        dataSource,
      );
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain('sensitive details were redacted');
    expect((failure as Error).message).not.toContain('credential');
    expect((failure as Error).message).not.toContain('postgresql://');
  });
});
