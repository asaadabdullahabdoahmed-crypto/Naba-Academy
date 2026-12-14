import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { QueryRunner } from 'typeorm';
import { AppDataSource } from './data-source';
import {
  getStagingAuthApplyOptions,
  hasCurrentRoleAssignment,
  initializeStagingAuthentication,
  StagingAccountColumnConstraint,
  TEST_ACCOUNTS,
  validateStagingAuthConfirmations,
  validateSyntheticAccountDefinitions,
  validateStagingTarget,
  validateUniqueTestPasswords,
} from './staging-auth-initializer';
import {
  getStagingRoleAssignmentAction,
  getStagingRoleAssignmentPlan,
  STAGING_ROLE_ASSIGNMENT_PLAN,
} from './staging-role-assignment-policy';
import {
  createStagingDatabaseIdentityDiagnostic,
  runStagingMigrations,
  STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY,
  validateStagingMigrationTarget,
} from './run-staging-migrations';
import {
  inspectStagingDatabaseIdentity,
  inspectStagingTypeOrmUsernameConfiguration,
} from './staging-database-target';

const validTarget = {
  NODE_ENV: 'staging',
  DATABASE_URL:
    'postgresql://naba_staging_v2:secret@dpg-dcbslfkipgvc7385qqr0-a:5432/naba_academy_staging',
  STAGING_DATABASE_CONFIRMATION: 'naba_academy_staging',
};

const stagingAccountColumnConstraints = [
  {
    table_name: 'users',
    column_name: 'national_id',
    data_type: 'character varying',
    character_maximum_length: 20,
    is_nullable: 'NO',
  },
  {
    table_name: 'users',
    column_name: 'name_ar',
    data_type: 'character varying',
    character_maximum_length: 255,
    is_nullable: 'NO',
  },
  {
    table_name: 'users',
    column_name: 'name_en',
    data_type: 'character varying',
    character_maximum_length: 255,
    is_nullable: 'NO',
  },
  {
    table_name: 'users',
    column_name: 'email',
    data_type: 'character varying',
    character_maximum_length: 320,
    is_nullable: 'NO',
  },
  {
    table_name: 'users',
    column_name: 'normalized_email',
    data_type: 'character varying',
    character_maximum_length: 320,
    is_nullable: 'NO',
  },
  {
    table_name: 'users',
    column_name: 'password_hash',
    data_type: 'character varying',
    character_maximum_length: 255,
    is_nullable: 'NO',
  },
  {
    table_name: 'users',
    column_name: 'account_status',
    data_type: 'character varying',
    character_maximum_length: 32,
    is_nullable: 'NO',
  },
  {
    table_name: 'roles',
    column_name: 'code',
    data_type: 'character varying',
    character_maximum_length: 64,
    is_nullable: 'NO',
  },
  {
    table_name: 'user_role_assignments',
    column_name: 'scope_type',
    data_type: 'character varying',
    character_maximum_length: 32,
    is_nullable: 'NO',
  },
  {
    table_name: 'user_role_assignments',
    column_name: 'scope_id',
    data_type: 'uuid',
    character_maximum_length: null,
    is_nullable: 'YES',
  },
] satisfies StagingAccountColumnConstraint[];

describe('staging authentication initializer target guard', () => {
  it('defines the approved nine-account synthetic identity plan without replacing existing identities', () => {
    expect(TEST_ACCOUNTS).toHaveLength(9);
    expect(TEST_ACCOUNTS.map((account) => account.email)).toEqual([
      'admin@naba.test',
      'student@naba.test',
      'instructor@naba.test',
      'proctor@naba.test',
      'department-head-b@naba.test',
      'instructor-b@naba.test',
      'student-b@naba.test',
      'student-a-unenrolled@naba.test',
      'student-b-unenrolled@naba.test',
    ]);
    expect(
      TEST_ACCOUNTS.map(({ email, roleCode }) => [
        email,
        roleCode,
        getStagingRoleAssignmentPlan(email)?.scopeType,
        getStagingRoleAssignmentPlan(email)?.scopeId,
      ]),
    ).toEqual([
      ['admin@naba.test', 'system_admin', 'global', null],
      ['student@naba.test', 'student', 'global', null],
      ['instructor@naba.test', 'instructor', 'department', '17938000-0000-4000-8000-000000000003'],
      ['proctor@naba.test', 'department_head', 'department', '17938000-0000-4000-8000-000000000003'],
      ['department-head-b@naba.test', 'department_head', 'department', '17938000-0000-4000-8000-000000000004'],
      ['instructor-b@naba.test', 'instructor', 'department', '17938000-0000-4000-8000-000000000004'],
      ['student-b@naba.test', 'student', 'global', null],
      ['student-a-unenrolled@naba.test', 'student', 'global', null],
      ['student-b-unenrolled@naba.test', 'student', 'global', null],
    ]);
    expect(STAGING_ROLE_ASSIGNMENT_PLAN).toHaveLength(9);
    const nationalIds = TEST_ACCOUNTS.map(({ nationalId }) => nationalId);
    expect(new Set(nationalIds).size).toBe(9);
    expect(
      Math.max(...nationalIds.map((nationalId) => Array.from(nationalId).length)),
    ).toBeLessThanOrEqual(20);
    expect(nationalIds.slice(-2)).toEqual([
      'STG-TEST-STU-A-UNR',
      'STG-TEST-STU-B-UNR',
    ]);
  });

  it('validates every synthetic account field against database column constraints', () => {
    expect(() =>
      validateSyntheticAccountDefinitions(
        TEST_ACCOUNTS,
        stagingAccountColumnConstraints,
      ),
    ).not.toThrow();

    const oversizedAccountDefinitions = TEST_ACCOUNTS.map((account, index) =>
      index === 7
        ? { ...account, nationalId: 'STG-TEST-STUDENT-A-UNENROLLED' }
        : account,
    );
    expect(() =>
      validateSyntheticAccountDefinitions(
        oversizedAccountDefinitions,
        stagingAccountColumnConstraints,
      ),
    ).toThrow('users.national_id database constraint');

    const duplicateNationalIds = TEST_ACCOUNTS.map((account, index) =>
      index === 8
        ? { ...account, nationalId: TEST_ACCOUNTS[0].nationalId }
        : account,
    );
    expect(() =>
      validateSyntheticAccountDefinitions(
        duplicateNationalIds,
        stagingAccountColumnConstraints,
      ),
    ).toThrow('duplicate identity definition');
  });

  it('runs the default account initializer path as read-only and rolls it back', async () => {
    const previousEnvironment = {
      NODE_ENV: process.env.NODE_ENV,
      DATABASE_URL: process.env.DATABASE_URL,
      STAGING_DATABASE_CONFIRMATION: process.env.STAGING_DATABASE_CONFIRMATION,
    };
    const identity = {
      database_name: 'naba_academy_staging',
      database_user: 'naba_staging',
      session_user_name: 'naba_staging_v2',
      schema_name: 'public',
      search_path: '"$user", public',
      current_user: 'naba_staging',
      session_user: 'naba_staging_v2',
      current_database: 'naba_academy_staging',
      current_schema: 'public',
      role_setting: 'naba_staging',
      server_version_num: '160016',
      session_user_can_assume_effective_role: true,
      session_user_is_member_of_effective_role: true,
      role_memberships: [
        { member: 'naba_staging_v2', role: 'naba_staging', set_option: true },
      ],
      relevant_roles: [],
    };
    let transactionActive = false;
    const query = jest.fn().mockImplementation(async (sql: string) =>
      sql.includes('pg_auth_members') ? [identity] : [],
    );
    const queryRunner = {
      connect: jest.fn().mockResolvedValue(undefined),
      startTransaction: jest.fn().mockImplementation(async () => {
        transactionActive = true;
      }),
      query,
      hasTable: jest.fn().mockResolvedValue(true),
      rollbackTransaction: jest.fn().mockImplementation(async () => {
        transactionActive = false;
      }),
      release: jest.fn().mockResolvedValue(undefined),
      get isTransactionActive() {
        return transactionActive;
      },
    } as unknown as QueryRunner;
    const initialize = jest
      .spyOn(AppDataSource, 'initialize')
      .mockResolvedValue(AppDataSource);
    const createQueryRunner = jest
      .spyOn(AppDataSource, 'createQueryRunner')
      .mockReturnValue(queryRunner);
    const destroy = jest
      .spyOn(AppDataSource, 'destroy')
      .mockResolvedValue(undefined);
    const info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    process.env.NODE_ENV = 'staging';
    process.env.DATABASE_URL = validTarget.DATABASE_URL;
    process.env.STAGING_DATABASE_CONFIRMATION = 'naba_academy_staging';

    try {
      await initializeStagingAuthentication([]);
      const queries = query.mock.calls.map(([sql]) => sql);
      expect(initialize).toHaveBeenCalledTimes(1);
      expect(createQueryRunner).toHaveBeenCalledTimes(1);
      expect(queryRunner.startTransaction).toHaveBeenCalledWith('REPEATABLE READ');
      expect(queries).toContain('SET TRANSACTION READ ONLY');
      expect(
        queries.every((sql) => /^\s*(SELECT|SET TRANSACTION READ ONLY)/i.test(sql)),
      ).toBe(true);
      expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
      expect(queryRunner.release).toHaveBeenCalledTimes(1);
      expect(destroy).toHaveBeenCalledTimes(1);
      expect(info).toHaveBeenCalledWith(
        'Dry run only. A read-only transaction was rolled back; no database mutations were made.',
      );
      expect(error).not.toHaveBeenCalled();
    } finally {
      if (previousEnvironment.NODE_ENV === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnvironment.NODE_ENV;
      if (previousEnvironment.DATABASE_URL === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousEnvironment.DATABASE_URL;
      if (previousEnvironment.STAGING_DATABASE_CONFIRMATION === undefined) {
        delete process.env.STAGING_DATABASE_CONFIRMATION;
      } else {
        process.env.STAGING_DATABASE_CONFIRMATION =
          previousEnvironment.STAGING_DATABASE_CONFIRMATION;
      }
      jest.restoreAllMocks();
    }
  });

  it('defaults to read-only dry-run and requires explicit apply for resets/unlocks', () => {
    expect(getStagingAuthApplyOptions([])).toEqual({
      apply: false,
      resetPasswords: false,
      unlockAccounts: false,
    });
    expect(getStagingAuthApplyOptions(['--apply'])).toEqual({
      apply: true,
      resetPasswords: false,
      unlockAccounts: false,
    });
    expect(() => getStagingAuthApplyOptions(['--reset-passwords'])).toThrow('--apply');
    expect(() => getStagingAuthApplyOptions(['--apply', '--apply'])).toThrow('Usage:');
  });

  it('requires separate exact confirmations for apply, password reset, and unlock', () => {
    expect(() =>
      validateStagingAuthConfirmations(getStagingAuthApplyOptions(['--apply']), {}),
    ).toThrow('STAGING_INIT_CONFIRMATION=naba_academy_staging:apply');
    expect(() =>
      validateStagingAuthConfirmations(
        getStagingAuthApplyOptions(['--apply', '--reset-passwords']),
        { STAGING_INIT_CONFIRMATION: 'naba_academy_staging:apply' },
      ),
    ).toThrow('STAGING_PASSWORD_RESET_CONFIRMATION=naba_academy_staging:reset-password');
    expect(() =>
      validateStagingAuthConfirmations(
        getStagingAuthApplyOptions(['--apply', '--unlock-accounts']),
        {
          STAGING_INIT_CONFIRMATION: 'naba_academy_staging:apply',
          STAGING_ACCOUNT_UNLOCK_CONFIRMATION: 'incorrect',
        },
      ),
    ).toThrow('STAGING_ACCOUNT_UNLOCK_CONFIRMATION=naba_academy_staging:unlock-accounts');
    expect(() =>
      validateStagingAuthConfirmations(
        getStagingAuthApplyOptions(['--apply', '--reset-passwords', '--unlock-accounts']),
        {
          STAGING_INIT_CONFIRMATION: 'naba_academy_staging:apply',
          STAGING_PASSWORD_RESET_CONFIRMATION: 'naba_academy_staging:reset-password',
          STAGING_ACCOUNT_UNLOCK_CONFIRMATION: 'naba_academy_staging:unlock-accounts',
        },
      ),
    ).not.toThrow();
  });

  it('accepts only the named Render staging database target', () => {
    expect(() => validateStagingTarget(validTarget)).not.toThrow();
  });

  it.each([
    [{ ...validTarget, NODE_ENV: 'production' }, 'NODE_ENV'],
    [
      { ...validTarget, STAGING_DATABASE_CONFIRMATION: 'wrong' },
      'STAGING_DATABASE_CONFIRMATION',
    ],
    [
      {
        ...validTarget,
        DATABASE_URL:
          'postgresql://naba_staging_v2:secret@dpg-other-render-host/naba_academy_staging',
      },
      'approved Render staging hostname',
    ],
    [
      {
        ...validTarget,
        DATABASE_URL:
          'postgresql://naba_staging_v2:secret@dpg-dcbslfkipgvc7385qqr0-a/naba_academy_production',
      },
      'database "naba_academy_staging"',
    ],
    [
      {
        ...validTarget,
        DATABASE_URL:
          'postgresql://naba_staging:secret@dpg-dcbslfkipgvc7385qqr0-a/naba_academy_staging',
      },
      'database user "naba_staging_v2"',
    ],
    [
      {
        ...validTarget,
        DATABASE_URL:
          'postgresql://naba_staging_v2:secret@127.0.0.1:55439/naba_academy_staging',
      },
      'approved Render staging hostname',
    ],
  ])('rejects unsafe target configuration', (env, error) => {
    expect(() => validateStagingTarget(env)).toThrow(error);
  });

  it('accepts the rotated staging username and exact internal hostname for both guards', () => {
    expect(() => validateStagingTarget(validTarget)).not.toThrow();
    expect(() =>
      validateStagingMigrationTarget({
        NODE_ENV: validTarget.NODE_ENV,
        DATABASE_URL: validTarget.DATABASE_URL,
      }),
    ).not.toThrow();
  });

  it.each([
    [
      'postgresql://naba_staging_v2:secret@dpg-dcbslfkipgvc7385qqr0-a/naba_academy_production',
      'database "naba_academy_staging"',
    ],
    [
      'postgresql://naba_staging_v2:secret@dpg-unapproved/naba_academy_staging',
      'approved Render staging hostname',
    ],
    [
      'postgresql://naba_staging:secret@dpg-dcbslfkipgvc7385qqr0-a/naba_academy_staging',
      'database user "naba_staging_v2"',
    ],
  ])('rejects unsafe migration target URLs', (DATABASE_URL, error) => {
    expect(() =>
      validateStagingMigrationTarget({ NODE_ENV: 'staging', DATABASE_URL }),
    ).toThrow(error);
  });

  it('accepts TypeORM PostgreSQL raw rows with the expected aliased identity fields', () => {
    expect(
      inspectStagingDatabaseIdentity([
        {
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
          session_user_can_assume_effective_role: true,
          session_user_is_member_of_effective_role: true,
          role_memberships: [
            {
              member: 'naba_staging_v2',
              role: 'naba_staging',
              set_option: true,
            },
          ],
        },
      ]),
    ).toEqual({
      valid: true,
      queryResultShape: 'rows',
      returnedRowCount: 1,
      returnedFields: [
        'database_name',
        'current_database',
        'database_user',
        'current_user',
        'session_user_name',
        'session_user',
        'schema_name',
        'current_schema',
        'role_setting',
        'search_path',
        'session_user_can_assume_effective_role',
        'session_user_is_member_of_effective_role',
        'role_memberships',
      ],
      searchPath: '"$user", public',
      mismatches: [],
    });
  });

  describe('staging migration identity diagnostic', () => {
    it('uses a read-only query to collect identity, role membership, and role attributes', () => {
      expect(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY).toMatch(/^\s*SELECT\b/i);
      expect(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY).toContain(
        "current_setting('role')",
      );
      expect(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY).toContain(
        "current_setting('search_path')",
      );
      expect(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY).toContain('pg_auth_members');
      expect(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY).toContain(
        "pg_has_role(session_user, current_user, 'SET')",
      );
      expect(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY).toContain("'can_login'");
      expect(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY).toContain("'superuser'");
      expect(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY).not.toMatch(
        /\b(?:INSERT|UPDATE|DELETE|ALTER|CREATE|DROP)\b/i,
      );
    });

    it('logs only allowlisted identity fields and never connection secrets', () => {
      const diagnostic = createStagingDatabaseIdentityDiagnostic(
        {
          current_user: 'naba_staging',
          session_user: 'naba_staging_v2',
          current_database: 'naba_academy_staging',
          current_schema: 'public',
          role_setting: 'naba_staging',
          search_path: '"$user", public',
          server_version_num: '160000',
          session_user_can_assume_effective_role: true,
          session_user_is_member_of_effective_role: true,
          role_memberships: [{ member: 'naba_staging_v2', role: 'naba_staging' }],
          relevant_roles: [
            { name: 'naba_staging', can_login: false, superuser: false, inherit: true },
          ],
          password: 'must-not-be-logged',
          connectionString: 'postgresql://user:must-not-be-logged@host/database',
        },
        'naba_staging_v2',
      );

      expect(diagnostic).toMatchObject({
        event: 'staging_database_identity_diagnostic',
        configuredConnectionUsername: 'naba_staging_v2',
        current_user: 'naba_staging',
        session_user: 'naba_staging_v2',
        session_user_can_assume_effective_role: true,
        role_memberships: [{ member: 'naba_staging_v2', role: 'naba_staging' }],
      });
      expect(JSON.stringify(diagnostic)).not.toContain('must-not-be-logged');
      expect(diagnostic).not.toHaveProperty('connectionString');
    });

    it('logs identity before failing the existing guard and never starts migrations', async () => {
      const dataSource = new DataSource({
        type: 'postgres',
        url: validTarget.DATABASE_URL,
      });
      const query = jest.spyOn(dataSource, 'query').mockResolvedValue([
        {
          database_name: 'naba_academy_staging',
          database_user: 'naba_staging',
          session_user_name: 'naba_staging_v2',
          schema_name: 'public',
          search_path: '"$user", public',
          current_user: 'naba_staging',
          session_user: 'naba_staging_v2',
          current_database: 'naba_academy_staging',
          current_schema: 'public',
          role_setting: 'naba_staging',
          server_version_num: '160000',
          session_user_can_assume_effective_role: true,
          session_user_is_member_of_effective_role: true,
          role_memberships: [],
          relevant_roles: [],
        },
      ]);
      const initialize = jest
        .spyOn(dataSource, 'initialize')
        .mockResolvedValue(dataSource);
      const runMigrations = jest
        .spyOn(dataSource, 'runMigrations')
        .mockResolvedValue([]);
      const destroy = jest.spyOn(dataSource, 'destroy').mockResolvedValue(undefined);
      const info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
      jest.spyOn(console, 'error').mockImplementation(() => undefined);

      try {
        await expect(
          runStagingMigrations(dataSource, {
            NODE_ENV: 'staging',
            DATABASE_URL: validTarget.DATABASE_URL,
          }),
        ).rejects.toThrow(
          'Connected database identity or schema does not match the approved staging target.',
        );

        expect(initialize).toHaveBeenCalledTimes(1);
        expect(query).toHaveBeenCalledTimes(1);
        expect(runMigrations).not.toHaveBeenCalled();
        expect(destroy).toHaveBeenCalledTimes(1);
        expect(
          info.mock.calls
            .map(([message]) => JSON.parse(message as string))
            .find(({ event }) => event === 'staging_database_identity_diagnostic'),
        ).toMatchObject({
          configuredConnectionUsername: 'naba_staging_v2',
          current_user: 'naba_staging',
          session_user: 'naba_staging_v2',
        });
      } finally {
        jest.restoreAllMocks();
      }
    });
  });

  it('uses the URL username as the effective TypeORM PostgreSQL user', () => {
    const diagnostics = inspectStagingTypeOrmUsernameConfiguration({
      environmentDatabaseUrl: validTarget.DATABASE_URL,
      typeOrmUrl: validTarget.DATABASE_URL,
      typeOrmUsername: 'naba_staging',
      typeOrmExtra: { user: 'naba_staging' },
      pgUserEnvironmentConfigured: true,
      pgOptionsEnvironmentConfigured: false,
      databaseUserEnvironmentConfigured: false,
    });

    expect(diagnostics).toEqual({
      databaseUrlUsername: 'naba_staging_v2',
      typeOrmUrlUsername: 'naba_staging_v2',
      typeOrmExplicitUsername: 'naba_staging',
      typeOrmExtraUser: 'naba_staging',
      effectiveTypeOrmUsername: 'naba_staging_v2',
      databaseUrlMatchesTypeOrmUrl: true,
      pgUserEnvironmentConfigured: true,
      pgOptionsEnvironmentConfigured: false,
      databaseUserEnvironmentConfigured: false,
      postgresOptionsParameterConfigured: false,
    });
  });

  it('confirms node-postgres connectionString precedence over an explicit username', () => {
    const client = new Client({
      connectionString: validTarget.DATABASE_URL,
      user: 'naba_staging',
    });
    const connectionParameters = Object.getOwnPropertyDescriptor(
      client,
      'connectionParameters',
    )?.value;

    expect(connectionParameters).toHaveProperty('user', 'naba_staging_v2');
  });

  it.each([
    ['database_name', 'other_database'],
    ['database_user', 'naba_staging_v2'],
    ['current_user', 'naba_staging_v2'],
    ['session_user_name', 'other_user'],
    ['session_user', 'other_user'],
    ['schema_name', 'naba_staging_v2'],
    ['current_schema', 'naba_staging_v2'],
  ])('reports a mismatch in %s without accepting the identity', (field, actual) => {
    const diagnostics = inspectStagingDatabaseIdentity([
      {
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
        session_user_can_assume_effective_role: true,
        session_user_is_member_of_effective_role: true,
        role_memberships: [
          {
            member: 'naba_staging_v2',
            role: 'naba_staging',
            set_option: true,
          },
        ],
        [field]: actual,
      },
    ]);

    expect(diagnostics.valid).toBe(false);
    expect(diagnostics.mismatches).toContainEqual(
      expect.objectContaining({ field, actual }),
    );
  });

  it('diagnoses an unexpected query result shape without exposing the result', () => {
    expect(inspectStagingDatabaseIdentity({ records: [] })).toMatchObject({
      valid: false,
      queryResultShape: 'object',
      returnedRowCount: null,
      returnedFields: [],
      mismatches: [
        {
          field: 'query_result',
          expected: 'an array containing an identity row',
          actual: 'object',
        },
      ],
    });
  });

  it('requires a distinct password for every staging test account', () => {
    expect(() =>
      validateUniqueTestPasswords(['one-long-password', 'another-password']),
    ).not.toThrow();
    expect(() =>
      validateUniqueTestPasswords(['same-long-password', 'same-long-password']),
    ).toThrow('Each staging test account must have a unique password.');
  });

  it('accepts only the exact current role and scope, and rejects conflicting or future assignments', () => {
    expect(
      hasCurrentRoleAssignment(
        [{
          code: 'department_head',
          scope_type: 'department',
          scope_id: 'department-a',
          assigned_at: '2026-01-01T00:00:00Z',
          revoked_at: null,
        }],
        'department_head',
        'department',
        'department-a',
        Date.parse('2026-01-02T00:00:00Z'),
      ),
    ).toBe(true);
    expect(
      hasCurrentRoleAssignment(
        [{
          code: 'department_head',
          scope_type: 'global',
          scope_id: null,
          assigned_at: '2026-01-01T00:00:00Z',
          revoked_at: '2026-01-02T00:00:00Z',
        }],
        'department_head',
        'department',
        'department-a',
        Date.parse('2026-01-03T00:00:00Z'),
      ),
    ).toBe(false);
    expect(
      hasCurrentRoleAssignment(
        [{
          code: 'department_head',
          scope_type: 'department',
          scope_id: 'department-b',
          assigned_at: '2026-01-01T00:00:00Z',
          revoked_at: null,
        }],
        'department_head',
        'department',
        'department-a',
        Date.parse('2026-01-02T00:00:00Z'),
      ),
    ).toBe(false);
    expect(
      hasCurrentRoleAssignment(
        [{
          code: 'department_head',
          scope_type: 'department',
          scope_id: 'department-a',
          assigned_at: '2026-01-03T00:00:00Z',
          revoked_at: null,
        }],
        'department_head',
        'department',
        'department-a',
        Date.parse('2026-01-02T00:00:00Z'),
      ),
    ).toBe(false);
    expect(
      hasCurrentRoleAssignment(
        [
          {
            code: 'department_head',
            scope_type: 'department',
            scope_id: 'department-a',
            assigned_at: '2026-01-01T00:00:00Z',
            revoked_at: null,
          },
          {
            code: 'department_head',
            scope_type: 'global',
            scope_id: null,
            assigned_at: '2026-01-01T00:00:00Z',
            revoked_at: null,
          },
        ],
        'department_head',
        'department',
        'department-a',
        Date.parse('2026-01-02T00:00:00Z'),
      ),
    ).toBe(false);
  });

  it('creates only global identity roles and defers academic roles to scoped fixtures', () => {
    const administrator = getStagingRoleAssignmentPlan('admin@naba.test')!;
    const instructor = getStagingRoleAssignmentPlan('instructor@naba.test')!;
    const instructorAssignment = {
      code: 'instructor',
      scope_type: 'department',
      scope_id: instructor.scopeId,
      assigned_at: '2026-01-01T00:00:00Z',
      revoked_at: null,
    };

    expect(getStagingRoleAssignmentAction([], administrator)).toBe('create');
    expect(getStagingRoleAssignmentAction([], instructor)).toBe('defer');
    expect(
      getStagingRoleAssignmentAction([instructorAssignment], instructor),
    ).toBe('retain');
    expect(
      getStagingRoleAssignmentAction(
        [{ ...instructorAssignment, scope_type: 'global', scope_id: null }],
        instructor,
      ),
    ).toBe('conflict');
  });

  it('allows automatic migrations only for the exact staging database target', () => {
    const target = {
      NODE_ENV: 'staging',
      DATABASE_URL: validTarget.DATABASE_URL,
    };
    expect(() => validateStagingMigrationTarget(target)).not.toThrow();
    expect(() =>
      validateStagingMigrationTarget({ ...target, NODE_ENV: 'production' }),
    ).toThrow('NODE_ENV=staging');
    expect(() =>
      validateStagingMigrationTarget({
        ...target,
        DATABASE_URL:
          'postgresql://naba_staging_v2:secret@dpg-dcbslfkipgvc7385qqr0-a/naba_academy_production',
      }),
    ).toThrow('database "naba_academy_staging"');
  });
});
