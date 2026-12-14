import path from 'node:path';
import { DataSource } from 'typeorm';
import {
  provisionStagingAuthenticationAccounts,
  TEST_ACCOUNTS,
} from './staging-auth-initializer';
import type { StagingAuthApplyOptions } from './staging-auth-initializer';
import { normalizeEmail } from '../modules/identity/infrastructure/security/email-normalizer';
import { formatSafeStartupError } from './safe-startup-error';
import { STAGING_ROLE_ASSIGNMENT_PLAN } from './staging-role-assignment-policy';

const databaseUrl = process.env.STAGING_AUTH_TEST_DATABASE_URL;
const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

if (databaseUrl) {
  const parsedUrl = new URL(databaseUrl);
  if (
    !localHosts.has(parsedUrl.hostname) ||
    parsedUrl.pathname !== '/naba_staging_auth_test' ||
    process.env.NODE_ENV === 'production' ||
    process.env.NODE_ENV === 'staging'
  ) {
    throw new Error(
      'Staging authentication integration tests require the isolated local naba_staging_auth_test database.',
    );
  }
}

const describeWithLocalPostgres = databaseUrl ? describe : describe.skip;

describeWithLocalPostgres(
  'staging authentication initializer (complete local PostgreSQL schema)',
  () => {
    jest.setTimeout(120_000);

    let dataSource: DataSource;
    let ownsDatabaseSchema = false;
    const options: StagingAuthApplyOptions = {
      apply: true,
      resetPasswords: false,
      unlockAccounts: false,
    };
    const testEnvironment: NodeJS.ProcessEnv = Object.fromEntries(
      TEST_ACCOUNTS.map(({ passwordVariable }, index) => [
        passwordVariable,
        `local-integration-password-${index + 1}-unique`,
      ]),
    );
    const normalizedEmails = TEST_ACCOUNTS.map(
      ({ email }) => normalizeEmail(email).normalizedEmail,
    );

    beforeAll(async () => {
      dataSource = new DataSource({
        type: 'postgres',
        url: databaseUrl,
        ssl: false,
        synchronize: false,
        dropSchema: false,
        logging: false,
        migrationsTableName: 'typeorm_migrations',
        migrations: [path.join(__dirname, 'migrations/[0-9]*-*{.ts,.js}')],
      });
      await dataSource.initialize();
      const [existing] = (await dataSource.query(`
        SELECT EXISTS (
          SELECT 1
          FROM information_schema.tables
          WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        ) AS has_tables
      `)) as Array<{ has_tables: boolean }>;
      if (existing.has_tables) {
        throw new Error(
          'The isolated staging authentication test database must be empty.',
        );
      }

      ownsDatabaseSchema = true;
      await dataSource.runMigrations({ transaction: 'all' });
      expect(await dataSource.showMigrations()).toBe(false);
    });

    afterAll(async () => {
      if (dataSource?.isInitialized) {
        try {
          if (ownsDatabaseSchema) await dataSource.dropDatabase();
        } finally {
          await dataSource.destroy();
        }
      }
    });

    it('rolls back earlier account inserts when a later insert fails', async () => {
      const lastAccount = TEST_ACCOUNTS[TEST_ACCOUNTS.length - 1];
      await dataSource.query(
        `INSERT INTO users (
           national_id, name_ar, name_en, email, normalized_email, password_hash,
           email_verified_at, account_status
         )
         VALUES ($1, 'مستخدم تعارض', 'Conflict User', 'conflict@example.test',
                 'conflict@example.test', 'integration-only-hash', now(), 'active')`,
        [lastAccount.nationalId],
      );

      let failureSummary = '';
      try {
        await provisionStagingAuthenticationAccounts(
          dataSource,
          options,
          testEnvironment,
        );
      } catch (error: unknown) {
        failureSummary = formatSafeStartupError(error);
      }
      expect(failureSummary).toBe(
        'Operation failed with database error 23505; details suppressed.',
      );

      const [counts] = (await dataSource.query(
        `SELECT
           (SELECT count(*)::int FROM users WHERE normalized_email = ANY($1::varchar[])) AS account_count,
           (SELECT count(*)::int FROM users WHERE normalized_email = 'conflict@example.test') AS blocker_count,
           (SELECT count(*)::int FROM user_role_assignments) AS assignment_count`,
        [normalizedEmails],
      )) as Array<{
        account_count: number;
        blocker_count: number;
        assignment_count: number;
      }>;
      expect(counts).toEqual({
        account_count: 0,
        blocker_count: 1,
        assignment_count: 0,
      });
      await dataSource.query(
        `DELETE FROM users WHERE normalized_email = 'conflict@example.test'`,
      );
    });

    it('initializes exactly nine accounts idempotently without scoped grants', async () => {
      await provisionStagingAuthenticationAccounts(
        dataSource,
        options,
        testEnvironment,
      );

      const [nationalIdColumn] = (await dataSource.query(
        `SELECT character_maximum_length
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'users'
           AND column_name = 'national_id'`,
      )) as Array<{ character_maximum_length: number }>;
      expect(nationalIdColumn.character_maximum_length).toBe(20);
      expect(
        TEST_ACCOUNTS.every(
          ({ nationalId }) =>
            Array.from(nationalId).length <=
            nationalIdColumn.character_maximum_length,
        ),
      ).toBe(true);

      const [firstResult] = (await dataSource.query(
        `SELECT
           (SELECT count(*)::int FROM users WHERE normalized_email = ANY($1::varchar[])) AS account_count,
           (SELECT count(*)::int
              FROM user_role_assignments ura
              JOIN users u ON u.id = ura.user_id
             WHERE u.normalized_email = ANY($1::varchar[])
               AND ura.scope_type = 'global'
               AND ura.revoked_at IS NULL) AS global_assignment_count,
           (SELECT count(*)::int
              FROM user_role_assignments ura
              JOIN users u ON u.id = ura.user_id
             WHERE u.normalized_email = ANY($1::varchar[])
               AND ura.scope_type <> 'global'
               AND ura.revoked_at IS NULL) AS scoped_assignment_count,
           (SELECT count(*)::int FROM role_permissions) AS permission_grant_count`,
        [normalizedEmails],
      )) as Array<{
        account_count: number;
        global_assignment_count: number;
        scoped_assignment_count: number;
        permission_grant_count: number;
      }>;
      expect(firstResult).toEqual({
        account_count: 9,
        global_assignment_count: 5,
        scoped_assignment_count: 0,
        permission_grant_count: 0,
      });
      expect(
        STAGING_ROLE_ASSIGNMENT_PLAN.filter(
          ({ scopeType }) => scopeType !== 'global',
        ),
      ).toHaveLength(4);

      const accountsBeforeRepeat = await dataSource.query(
        `SELECT id, password_hash
         FROM users
         WHERE normalized_email = ANY($1::varchar[])
         ORDER BY normalized_email`,
        [normalizedEmails],
      );
      await provisionStagingAuthenticationAccounts(
        dataSource,
        options,
        testEnvironment,
      );
      const accountsAfterRepeat = await dataSource.query(
        `SELECT id, password_hash
         FROM users
         WHERE normalized_email = ANY($1::varchar[])
         ORDER BY normalized_email`,
        [normalizedEmails],
      );
      expect(accountsAfterRepeat).toHaveLength(9);
      expect(
        accountsAfterRepeat.every(
          (account: { id: string; password_hash: string }, index: number) =>
            account.id === accountsBeforeRepeat[index]?.id &&
            account.password_hash === accountsBeforeRepeat[index]?.password_hash,
        ),
      ).toBe(true);
      const [repeatResult] = (await dataSource.query(
        `SELECT
           (SELECT count(*)::int FROM users WHERE normalized_email = ANY($1::varchar[])) AS account_count,
           (SELECT count(*)::int FROM user_role_assignments) AS assignment_count,
           (SELECT count(*)::int FROM role_permissions) AS permission_grant_count`,
        [normalizedEmails],
      )) as Array<{
        account_count: number;
        assignment_count: number;
        permission_grant_count: number;
      }>;
      expect(repeatResult).toEqual({
        account_count: 9,
        assignment_count: 5,
        permission_grant_count: 0,
      });
    });
  },
);
