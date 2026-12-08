import {
  validateStagingTarget,
  validateUniqueTestPasswords,
} from './staging-auth-initializer';
import { validateStagingMigrationTarget } from './run-staging-migrations';
import { isApprovedStagingDatabaseIdentity } from './staging-database-target';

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

  it.each([
    [
      {
        database_name: 'naba_academy_staging',
        database_user: 'naba_staging_v2',
        schema_name: 'public',
      },
      true,
    ],
    [
      {
        database_name: 'naba_academy_staging',
        database_user: 'naba_staging',
        schema_name: 'public',
      },
      false,
    ],
    [
      {
        database_name: 'naba_academy_staging',
        database_user: 'naba_staging_v2',
        schema_name: 'private',
      },
      false,
    ],
  ])('validates the connected database identity', (identity, expected) => {
    expect(isApprovedStagingDatabaseIdentity(identity)).toBe(expected);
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
