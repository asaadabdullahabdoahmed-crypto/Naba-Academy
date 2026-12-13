import { Client } from 'pg';
import { DataSource } from 'typeorm';
import {
  validateStagingTarget,
  validateUniqueTestPasswords,
} from './staging-auth-initializer';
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

describe('staging authentication initializer target guard', () => {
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
