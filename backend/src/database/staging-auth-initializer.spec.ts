import {
  validateStagingTarget,
  validateUniqueTestPasswords,
} from './staging-auth-initializer';
import { validateStagingMigrationTarget } from './run-staging-migrations';

const validTarget = {
  NODE_ENV: 'staging',
  DATABASE_URL:
    'postgresql://naba_staging:secret@dpg-example-a.frankfurt-postgres.render.com/naba_academy_staging',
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
          'postgresql://naba_staging:secret@localhost/naba_academy_staging',
      },
      'Render PostgreSQL hostname',
    ],
    [
      {
        ...validTarget,
        DATABASE_URL:
          'postgresql://naba_staging:secret@dpg-example-a.frankfurt-postgres.render.com/production',
      },
      'database "naba_academy_staging"',
    ],
    [
      {
        ...validTarget,
        DATABASE_URL:
          'postgresql://postgres:secret@dpg-example-a.frankfurt-postgres.render.com/naba_academy_staging',
      },
      'database user "naba_staging"',
    ],
  ])('rejects unsafe target configuration', (env, error) => {
    expect(() => validateStagingTarget(env)).toThrow(error);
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
          'postgresql://naba_staging:secret@dpg-example-a.frankfurt-postgres.render.com/production',
      }),
    ).toThrow('approved Render staging database');
  });
});
