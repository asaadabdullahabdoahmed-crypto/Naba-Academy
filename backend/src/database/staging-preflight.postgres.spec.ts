import { DataSource } from 'typeorm';
import { collectStagingPreflightDiagnostics } from './staging-preflight';
import { runStagingReadOnlyTransaction } from './staging-read-only-transaction';

const TEST_DATABASE_NAME = 'naba_staging_preflight_test';
const TEST_TABLES = [
  'users',
  'roles',
  'permissions',
  'role_permissions',
  'user_role_assignments',
  'user_sessions',
  'email_verification_tokens',
  'password_reset_tokens',
  'user_account_status_events',
  'typeorm_migrations',
];

function assertIsolatedLocalDatabase(databaseUrl: string): URL {
  const parsed = new URL(databaseUrl);
  if (
    !['127.0.0.1', '::1', 'localhost'].includes(parsed.hostname) ||
    decodeURIComponent(parsed.pathname.slice(1)) !== TEST_DATABASE_NAME
  ) {
    throw new Error(
      `PostgreSQL preflight tests require the local ${TEST_DATABASE_NAME} database.`,
    );
  }
  return parsed;
}

const databaseUrl = process.env.STAGING_PREFLIGHT_TEST_DATABASE_URL;
const describeWithLocalPostgres = databaseUrl ? describe : describe.skip;

describeWithLocalPostgres('staging preflight PostgreSQL diagnostics', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    const parsedUrl = assertIsolatedLocalDatabase(databaseUrl as string);
    dataSource = new DataSource({
      type: 'postgres',
      host: parsedUrl.hostname,
      port: Number(parsedUrl.port || 5432),
      username: decodeURIComponent(parsedUrl.username) || undefined,
      password: decodeURIComponent(parsedUrl.password) || undefined,
      database: TEST_DATABASE_NAME,
      migrations: [],
    });
    await dataSource.initialize();

    const existing = (await dataSource.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [TEST_TABLES],
    )) as Array<{ table_name: string }>;
    if (existing.length > 0) {
      await dataSource.destroy();
      throw new Error(
        'The isolated PostgreSQL preflight test database must not contain pre-existing test tables.',
      );
    }

    await dataSource.query(`
      CREATE TABLE users (
        id uuid,
        normalized_email varchar,
        account_status varchar,
        email_verified_at timestamptz
      );
      CREATE TABLE roles (id uuid, code varchar);
      CREATE TABLE permissions (id uuid, code varchar);
      CREATE TABLE role_permissions (role_id uuid, permission_id uuid);
      CREATE TABLE user_role_assignments (
        user_id uuid,
        role_id uuid,
        scope_type varchar,
        scope_id uuid,
        assigned_at timestamptz,
        revoked_at timestamptz
      );
      CREATE TABLE user_sessions (id uuid);
      CREATE TABLE email_verification_tokens (id uuid);
      CREATE TABLE password_reset_tokens (id uuid);
      CREATE TABLE user_account_status_events (id uuid);
      CREATE TABLE typeorm_migrations (timestamp bigint, name varchar);
    `);
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await dataSource.query(
      `DROP TABLE IF EXISTS ${TEST_TABLES.map((table) => `public.${table}`).join(', ')}`,
    );
    await dataSource.destroy();
  });

  it('executes aggregate diagnostics in a rollback-only read-only transaction', async () => {
    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    try {
      const report = await runStagingReadOnlyTransaction(
        queryRunner,
        async () => {
          expect(await queryRunner.query('SHOW transaction_read_only')).toEqual([
            { transaction_read_only: 'on' },
          ]);
          return collectStagingPreflightDiagnostics(queryRunner, {}, dataSource);
        },
      );

      expect(queryRunner.isTransactionActive).toBe(false);
      expect(report).toMatchObject({
        publicTableCount: 10,
        migrationCount: 0,
        migration179378Applied: false,
        userCount: 0,
        userRoleAssignments: {
          total: 0,
          active: 0,
          inactive: 0,
          revoked: 0,
          futureDated: 0,
        },
        unexpectedGlobalDepartmentHeadOrInstructorAssignments: {
          total: 0,
          active: 0,
          futureDated: 0,
        },
        plannedSyntheticAccounts: {
          plannedCount: 9,
          existingCount: 0,
          missingCount: 9,
          missingRoleAssignmentAccountCount: 0,
          conflictingAccountCount: 0,
          conflictingAssignmentCount: 0,
        },
        permissionDefinitionCount: 0,
        roleGrantCount: 0,
        roleGrants: [],
        mutations: false,
      });

      const unchangedCounts = await dataSource.query(
        `SELECT
           (SELECT count(*) FROM users)::text AS users,
           (SELECT count(*) FROM user_role_assignments)::text AS assignments,
           (SELECT count(*) FROM role_permissions)::text AS grants`,
      );
      expect(unchangedCounts[0]).toEqual({
        users: '0',
        assignments: '0',
        grants: '0',
      });
    } finally {
      await queryRunner.release();
    }
  });
});
