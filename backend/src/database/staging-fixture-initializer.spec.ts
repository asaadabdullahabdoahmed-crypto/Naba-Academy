import { EntityManager } from 'typeorm';
import {
  applyStagingFixtures,
  getStagingFixtureApplyMode,
  validateStagingFixtureTarget,
} from './staging-fixture-initializer';

const target = {
  NODE_ENV: 'staging',
  DATABASE_URL:
    'postgresql://naba_staging_v2:secret@dpg-dcbslfkipgvc7385qqr0-a:5432/naba_academy_staging',
  STAGING_DATABASE_CONFIRMATION: 'naba_academy_staging',
};

const fixtureUsers = {
  'admin@naba.test': '10000000-0000-4000-8000-000000000001',
  'student@naba.test': '10000000-0000-4000-8000-000000000002',
  'instructor@naba.test': '10000000-0000-4000-8000-000000000003',
  'proctor@naba.test': '10000000-0000-4000-8000-000000000004',
  'department-head-b@naba.test': '10000000-0000-4000-8000-000000000005',
  'instructor-b@naba.test': '10000000-0000-4000-8000-000000000006',
  'student-b@naba.test': '10000000-0000-4000-8000-000000000007',
  'student-a-unenrolled@naba.test': '10000000-0000-4000-8000-000000000008',
  'student-b-unenrolled@naba.test': '10000000-0000-4000-8000-000000000009',
};

describe('staging fixture initializer', () => {
  it('defaults to dry-run and accepts only one explicit apply argument', () => {
    expect(getStagingFixtureApplyMode([])).toBe(false);
    expect(getStagingFixtureApplyMode(['--apply'])).toBe(true);
    expect(() => getStagingFixtureApplyMode(['--apply', '--apply'])).toThrow('Usage:');
  });

  it('rejects production targets and requires exact confirmation for apply', () => {
    expect(() => validateStagingFixtureTarget(target, false)).not.toThrow();
    expect(() =>
      validateStagingFixtureTarget({ ...target, NODE_ENV: 'production' }, false),
    ).toThrow('NODE_ENV');
    expect(() => validateStagingFixtureTarget(target, true)).toThrow(
      'STAGING_FIXTURE_CONFIRMATION=naba_academy_staging:fixtures',
    );
    expect(() =>
      validateStagingFixtureTarget(
        {
          ...target,
          STAGING_FIXTURE_CONFIRMATION: 'naba_academy_staging:fixtures',
        },
        true,
      ),
    ).not.toThrow();
  });

  it('rejects localhost and other non-staging database targets', () => {
    expect(() =>
      validateStagingFixtureTarget(
        {
          ...target,
          DATABASE_URL:
            'postgresql://naba_staging_v2:test@127.0.0.1:55439/naba_academy_staging',
        },
        false,
      ),
    ).toThrow('approved Render staging hostname');
  });

  it('provisions idempotent fixture statements in one transaction without permission grants', async () => {
    const calls: string[] = [];
    const manager = {
      query: jest.fn(async (sql: string) => {
        calls.push(sql);
        if (sql.includes('WHERE normalized_email')) {
          return Object.entries(fixtureUsers).map(([normalized_email, id]) => ({
            normalized_email,
            id,
            account_status: 'active',
            email_verified_at: new Date(),
          }));
        }
        if (sql.includes('SELECT id FROM roles')) return [{ id: 'role-id' }];
        return [];
      }),
    } as unknown as EntityManager;
    const transaction = jest.fn(
      async (callback: (manager: EntityManager) => Promise<void>) =>
        callback(manager),
    );

    await applyStagingFixtures({ transaction } as never);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(calls.some((sql) => sql.includes('role_permissions'))).toBe(false);
    expect(calls.filter((sql) => sql.includes('INSERT INTO')).every((sql) =>
      sql.includes('ON CONFLICT'),
    )).toBe(true);
    expect(calls).toContainEqual(expect.stringContaining('STAGING_AUTH_FIXTURES_PROVISIONED'));
  });

  it('propagates provisioning errors through the transaction boundary for rollback', async () => {
    let rolledBack = false;
    const manager = {
      query: jest.fn(async (sql: string) => {
        if (sql.includes('WHERE normalized_email')) {
          return Object.entries(fixtureUsers).map(([normalized_email, id]) => ({
            normalized_email,
            id,
            account_status: 'active',
            email_verified_at: new Date(),
          }));
        }
        if (sql.includes('SELECT id FROM roles')) return [{ id: 'role-id' }];
        if (sql.includes('INSERT INTO academic_sections')) {
          throw new Error('injected fixture failure');
        }
        return [];
      }),
    } as unknown as EntityManager;
    const transaction = jest.fn(
      async (callback: (manager: EntityManager) => Promise<void>) => {
        try {
          await callback(manager);
        } catch (error) {
          rolledBack = true;
          throw error;
        }
      },
    );

    await expect(
      applyStagingFixtures({ transaction } as never),
    ).rejects.toThrow('injected fixture failure');
    expect(rolledBack).toBe(true);
  });
});
