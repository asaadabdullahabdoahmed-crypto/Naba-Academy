import { Client } from 'pg';
import {
  validateStagingTarget,
  validateUniqueTestPasswords,
} from './staging-auth-initializer';
import { validateStagingMigrationTarget } from './run-staging-migrations';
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
          database_user: 'naba_staging_v2',
          session_user_name: 'naba_staging_v2',
          schema_name: 'public',
          search_path: '"$user", public',
        },
      ]),
    ).toEqual({
      valid: true,
      queryResultShape: 'rows',
      returnedRowCount: 1,
      returnedFields: [
        'database_name',
        'database_user',
        'session_user_name',
        'schema_name',
        'search_path',
      ],
      searchPath: '"$user", public',
      mismatches: [],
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
    ['database_user', 'naba_staging'],
    ['session_user_name', 'other_user'],
    ['schema_name', 'naba_staging_v2'],
  ])('reports a mismatch in %s without accepting the identity', (field, actual) => {
    const diagnostics = inspectStagingDatabaseIdentity([
      {
        database_name: 'naba_academy_staging',
        database_user: 'naba_staging_v2',
        session_user_name: 'naba_staging_v2',
        schema_name: 'public',
        search_path: '"$user", public',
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
