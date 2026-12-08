import * as argon2 from 'argon2';
import { AppDataSource } from './data-source';
import {
  inspectStagingDatabaseIdentity,
  inspectStagingTypeOrmUsernameConfiguration,
  STAGING_DATABASE_NAME,
  STAGING_DATABASE_USER,
  validateStagingDatabaseUrl,
} from './staging-database-target';
import { normalizeEmail } from '../modules/identity/infrastructure/security/email-normalizer';

const STAGING_DATABASE_CONFIRMATION = STAGING_DATABASE_NAME;
const APPLY_CONFIRMATION = `${STAGING_DATABASE_NAME}:apply`;

const TEST_ACCOUNTS = [
  {
    email: 'admin@naba.test',
    roleCode: 'system_admin',
    nationalId: 'STG-TEST-ADMIN-01',
    nameAr: 'مدير اختبار',
    nameEn: 'Staging Test Administrator',
    passwordVariable: 'STAGING_TEST_PASSWORD_ADMIN',
  },
  {
    email: 'student@naba.test',
    roleCode: 'student',
    nationalId: 'STG-TEST-STUDENT-01',
    nameAr: 'طالب اختبار',
    nameEn: 'Staging Test Student',
    passwordVariable: 'STAGING_TEST_PASSWORD_STUDENT',
  },
  {
    email: 'instructor@naba.test',
    roleCode: 'instructor',
    nationalId: 'STG-TEST-INSTR-01',
    nameAr: 'مدرس اختبار',
    nameEn: 'Staging Test Instructor',
    passwordVariable: 'STAGING_TEST_PASSWORD_INSTRUCTOR',
  },
  {
    email: 'proctor@naba.test',
    roleCode: 'department_head',
    nationalId: 'STG-TEST-PROCTOR-01',
    nameAr: 'مراقب اختبار',
    nameEn: 'Staging Test Proctor',
    passwordVariable: 'STAGING_TEST_PASSWORD_PROCTOR',
  },
] as const;

type TestAccount = (typeof TEST_ACCOUNTS)[number];

const IDENTITY_TABLES = [
  'users',
  'roles',
  'permissions',
  'role_permissions',
  'user_role_assignments',
  'user_sessions',
  'email_verification_tokens',
  'password_reset_tokens',
  'user_account_status_events',
] as const;

const IDENTITY_CONSTRAINTS = [
  'uq_users_national_id',
  'uq_users_normalized_email',
  'chk_users_account_status',
  'chk_users_failed_login_count',
  'fk_users_disabled_by_user',
  'uq_roles_code',
  'uq_permissions_code',
  'fk_role_permissions_role',
  'fk_role_permissions_permission',
  'fk_user_role_assignments_user',
  'fk_user_role_assignments_role',
  'fk_user_role_assignments_assigned_by',
  'fk_user_role_assignments_revoked_by',
  'chk_user_role_assignments_scope_type',
  'chk_user_role_assignments_scope_consistency',
  'uq_user_sessions_token_hash',
  'fk_user_sessions_user',
  'uq_email_verification_tokens_hash',
  'fk_email_verification_tokens_user',
  'uq_password_reset_tokens_hash',
  'fk_password_reset_tokens_user',
  'fk_user_account_status_events_user',
  'fk_user_account_status_events_actor',
  'chk_user_status_events_new_status',
  'chk_user_status_events_prev_status',
] as const;

const IDENTITY_INDEXES = [
  'idx_user_role_assignments_user_id',
  'idx_user_role_assignments_role_id',
  'uq_active_global_role_assignment',
  'uq_active_scoped_role_assignment',
  'idx_user_sessions_user_id',
  'idx_user_sessions_expires_at',
  'idx_user_sessions_revoked_at',
  'idx_user_sessions_active_lookup',
  'idx_email_verification_tokens_lookup',
  'idx_password_reset_tokens_lookup',
  'idx_user_status_events_user_created',
] as const;

export function validateStagingTarget(
  env: {
    NODE_ENV?: string;
    DATABASE_URL?: string;
    STAGING_DATABASE_CONFIRMATION?: string;
  },
): void {
  if (env.NODE_ENV !== 'staging') {
    throw new Error('NODE_ENV must be exactly "staging".');
  }
  if (env.STAGING_DATABASE_CONFIRMATION !== STAGING_DATABASE_CONFIRMATION) {
    throw new Error(
      `Set STAGING_DATABASE_CONFIRMATION=${STAGING_DATABASE_CONFIRMATION} to confirm the target.`,
    );
  }
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required.');
  }

  validateStagingDatabaseUrl(env.DATABASE_URL);
}

function getApplyMode(args: string[]): boolean {
  if (args.length === 0) return false;
  if (args.length === 1 && args[0] === '--apply') return true;
  throw new Error('Usage: npm run staging:initialize-auth [-- --apply]');
}

function getPassword(account: TestAccount): string {
  const password = process.env[account.passwordVariable];
  if (!password || password.length < 16) {
    throw new Error(
      `${account.passwordVariable} must be securely supplied and contain at least 16 characters.`,
    );
  }
  return password;
}

export function validateUniqueTestPasswords(passwords: readonly string[]): void {
  if (new Set(passwords).size !== passwords.length) {
    throw new Error('Each staging test account must have a unique password.');
  }
}

async function assertDatabaseIdentity(): Promise<void> {
  const queryResult: unknown = await AppDataSource.query(
    `SELECT current_database() AS database_name,
            current_user AS database_user,
            session_user AS session_user_name,
            current_schema() AS schema_name,
            current_setting('search_path') AS search_path`,
  );
  const diagnostics = inspectStagingDatabaseIdentity(queryResult);
  if (!diagnostics.valid) {
    const options = AppDataSource.options;
    console.error(
      JSON.stringify({
        event: 'staging_database_identity_mismatch',
        connection: inspectStagingTypeOrmUsernameConfiguration({
          environmentDatabaseUrl: process.env.DATABASE_URL,
          typeOrmUrl: 'url' in options ? options.url : undefined,
          typeOrmUsername: 'username' in options ? options.username : undefined,
          typeOrmExtra: 'extra' in options ? options.extra : undefined,
          pgUserEnvironmentConfigured: Boolean(process.env.PGUSER),
          pgOptionsEnvironmentConfigured: Boolean(process.env.PGOPTIONS),
          databaseUserEnvironmentConfigured: Boolean(process.env.DATABASE_USER),
        }),
        identity: diagnostics,
      }),
    );
    throw new Error(
      'Connected database identity or schema does not match the staging target.',
    );
  }
  console.info(
    `Verified database ${STAGING_DATABASE_NAME}, schema public, user ${STAGING_DATABASE_USER}.`,
  );
}

async function listAccountStatus(): Promise<void> {
  const queryRunner = AppDataSource.createQueryRunner();
  const tableNames = [
    'typeorm_migrations',
    ...IDENTITY_TABLES,
  ];
  const tableStates = new Map<string, boolean>();
  try {
    for (const tableName of tableNames) {
      tableStates.set(tableName, await queryRunner.hasTable(tableName));
    }
  } finally {
    await queryRunner.release();
  }

  for (const tableName of tableNames) {
    console.info(
      `Table ${tableName}: ${tableStates.get(tableName) ? 'present' : 'missing'}`,
    );
  }

  const schema = await inspectIdentitySchema();
  console.info(
    `Identity constraints missing: ${schema.missingConstraints.join(', ') || 'none'}`,
  );
  console.info(`Identity indexes missing: ${schema.missingIndexes.join(', ') || 'none'}`);

  const appliedMigrations = new Set<string>();
  if (tableStates.get('typeorm_migrations')) {
    const ledger: Array<{ name: string; timestamp: string }> =
      await AppDataSource.query(
        'SELECT name, timestamp FROM typeorm_migrations ORDER BY timestamp',
      );
    for (const migration of ledger) {
      appliedMigrations.add(migration.name);
      console.info(`Migration ${migration.name}: applied`);
    }
  } else {
    console.info('Migration ledger is missing.');
  }
  for (const migration of AppDataSource.migrations) {
    const migrationName = migration.name ?? migration.constructor.name;
    if (!appliedMigrations.has(migrationName)) {
      console.info(`Migration ${migrationName}: pending`);
    }
  }

  if (!tableStates.get('users')) {
    console.info('Identity table users: missing; migrations are required.');
    return;
  }

  const normalizedEmails = TEST_ACCOUNTS.map(
    ({ email }) => normalizeEmail(email).normalizedEmail,
  );
  if (tableStates.get('roles') && tableStates.get('user_role_assignments')) {
    const existing: Array<{
      normalized_email: string;
      account_status: string;
      email_verified: boolean;
      role_codes: string[];
    }> = await AppDataSource.query(
      `SELECT u.normalized_email, u.account_status,
              (u.email_verified_at IS NOT NULL) AS email_verified,
              COALESCE(
                array_agg(DISTINCT r.code)
                  FILTER (WHERE r.code IS NOT NULL AND ura.revoked_at IS NULL),
                ARRAY[]::varchar[]
              ) AS role_codes
       FROM users u
       LEFT JOIN user_role_assignments ura ON ura.user_id = u.id
       LEFT JOIN roles r ON r.id = ura.role_id
       WHERE u.normalized_email = ANY($1)
       GROUP BY u.id`,
      [normalizedEmails],
    );
    const byEmail = new Map(existing.map((account) => [account.normalized_email, account]));
    for (const { email } of TEST_ACCOUNTS) {
      const normalizedEmail = normalizeEmail(email).normalizedEmail;
      const account = byEmail.get(normalizedEmail);
      console.info(
        account
          ? `Test account ${email}: ${account.account_status}, verified=${account.email_verified}, roles=${account.role_codes.join(',') || 'none'}`
          : `Test account ${email}: missing`,
      );
    }
  } else {
    const existing: Array<{
      normalized_email: string;
      account_status: string;
      email_verified: boolean;
    }> = await AppDataSource.query(
      `SELECT normalized_email, account_status,
              (email_verified_at IS NOT NULL) AS email_verified
       FROM users
       WHERE normalized_email = ANY($1)`,
      [normalizedEmails],
    );
    const byEmail = new Map(existing.map((account) => [account.normalized_email, account]));
    for (const { email } of TEST_ACCOUNTS) {
      const account = byEmail.get(normalizeEmail(email).normalizedEmail);
      console.info(
        account
          ? `Test account ${email}: ${account.account_status}, verified=${account.email_verified}; role tables missing`
          : `Test account ${email}: missing`,
      );
    }
  }
}

async function inspectIdentitySchema(): Promise<{
  missingTables: string[];
  missingConstraints: string[];
  missingIndexes: string[];
}> {
  const tables: Array<{ table_name: string }> = await AppDataSource.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
    [IDENTITY_TABLES],
  );
  const constraints: Array<{ constraint_name: string }> = await AppDataSource.query(
    `SELECT constraint_name
     FROM information_schema.table_constraints
     WHERE constraint_schema = 'public' AND constraint_name = ANY($1::text[])`,
    [IDENTITY_CONSTRAINTS],
  );
  const indexes: Array<{ indexname: string }> = await AppDataSource.query(
    `SELECT indexname
     FROM pg_indexes
     WHERE schemaname = 'public' AND indexname = ANY($1::text[])`,
    [IDENTITY_INDEXES],
  );
  const existingTables = new Set(tables.map(({ table_name }) => table_name));
  const existingConstraints = new Set(
    constraints.map(({ constraint_name }) => constraint_name),
  );
  const existingIndexes = new Set(indexes.map(({ indexname }) => indexname));

  return {
    missingTables: IDENTITY_TABLES.filter((name) => !existingTables.has(name)),
    missingConstraints: IDENTITY_CONSTRAINTS.filter(
      (name) => !existingConstraints.has(name),
    ),
    missingIndexes: IDENTITY_INDEXES.filter((name) => !existingIndexes.has(name)),
  };
}

async function ensureIdentitySchema(): Promise<void> {
  const schema = await inspectIdentitySchema();
  const missing = [
    ...schema.missingTables.map((name) => `table ${name}`),
    ...schema.missingConstraints.map((name) => `constraint ${name}`),
    ...schema.missingIndexes.map((name) => `index ${name}`),
  ];
  if (missing.length > 0) {
    throw new Error(`Required public identity schema objects are missing: ${missing.join(', ')}.`);
  }
}

async function provisionAccounts(): Promise<void> {
  const credentials = TEST_ACCOUNTS.map((account) => ({
    account,
    password: getPassword(account),
  }));
  validateUniqueTestPasswords(credentials.map(({ password }) => password));
  const hashedPasswords = await Promise.all(
    credentials.map(({ password }) =>
      argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 1,
        hashLength: 32,
      }),
    ),
  );

  await AppDataSource.transaction(async (manager) => {
    for (const [index, { account, password }] of credentials.entries()) {
      const { normalizedEmail } = normalizeEmail(account.email);
      const existingRows: Array<{
        id: string;
        account_status: string;
        email_verified_at: Date | null;
      }> = await manager.query(
        `SELECT id, account_status, email_verified_at
         FROM users
         WHERE normalized_email = $1
         FOR UPDATE`,
        [normalizedEmail],
      );

      let userId: string;
      if (existingRows.length > 0) {
        const existing = existingRows[0];
        if (existing.account_status !== 'active' || !existing.email_verified_at) {
          throw new Error(
            `Existing test account ${account.email} is not active and verified; it was not changed. Review it before rerunning.`,
          );
        }
        userId = existing.id;
        await manager.query(
          `UPDATE users
           SET password_hash = $2,
               failed_login_count = 0,
               locked_until = NULL,
               password_changed_at = now(),
               updated_at = now()
           WHERE id = $1`,
          [userId, hashedPasswords[index]],
        );
      } else {
        const insertRows: Array<{ id: string }> = await manager.query(
          `INSERT INTO users (
             national_id, name_ar, name_en, email, normalized_email, password_hash,
             email_verified_at, account_status
           )
           VALUES ($1, $2, $3, $4, $5, $6, now(), 'active')
           ON CONFLICT (normalized_email) DO NOTHING
           RETURNING id`,
          [
            account.nationalId,
            account.nameAr,
            account.nameEn,
            account.email,
            normalizedEmail,
            hashedPasswords[index],
          ],
        );

        if (insertRows.length === 0) {
          throw new Error(
            `Test account ${account.email} changed concurrently; rerun the initializer to verify it.`,
          );
        }
        userId = insertRows[0].id;
      }

      const roleRows: Array<{ id: string }> = await manager.query(
        'SELECT id FROM roles WHERE code = $1',
        [account.roleCode],
      );
      if (roleRows.length !== 1) {
        throw new Error(`Required role "${account.roleCode}" is missing or ambiguous.`);
      }

      const assignmentRows: Array<{
        code: string;
        scope_type: string;
        scope_id: string | null;
      }> = await manager.query(
        `SELECT r.code, ura.scope_type, ura.scope_id
         FROM user_role_assignments ura
         JOIN roles r ON r.id = ura.role_id
         WHERE ura.user_id = $1 AND ura.revoked_at IS NULL`,
        [userId],
      );
      if (
        assignmentRows.length > 0 &&
        (assignmentRows.length !== 1 ||
          assignmentRows[0].code !== account.roleCode ||
          assignmentRows[0].scope_type !== 'global' ||
          assignmentRows[0].scope_id !== null)
      ) {
        throw new Error(
          `Existing role assignments for ${account.email} do not match the documented staging role; review them before rerunning.`,
        );
      }
      if (assignmentRows.length === 0) {
        await manager.query(
          `INSERT INTO user_role_assignments (user_id, role_id, scope_type, scope_id)
           VALUES ($1, $2, 'global', NULL)`,
          [userId, roleRows[0].id],
        );
      }

      console.info(
        `Verified staging test account ${account.email} with role ${account.roleCode}.`,
      );
    }
  });
}

async function initialize(): Promise<void> {
  const apply = getApplyMode(process.argv.slice(2));
  validateStagingTarget(process.env);
  if (
    apply &&
    process.env.STAGING_INIT_CONFIRMATION !== APPLY_CONFIRMATION
  ) {
    throw new Error(
      `Set STAGING_INIT_CONFIRMATION=${APPLY_CONFIRMATION} to authorize migration and account changes.`,
    );
  }

  await AppDataSource.initialize();
  try {
    await assertDatabaseIdentity();
    const migrationsPending = await AppDataSource.showMigrations();
    console.info(
      `Verified Render staging database ${STAGING_DATABASE_NAME}; migrations pending: ${migrationsPending ? 'yes' : 'no'}.`,
    );

    if (!apply) {
      await listAccountStatus();
      console.info('Dry run only. No migrations or account changes were made.');
      return;
    }

    const appliedMigrations = await AppDataSource.runMigrations();
    await ensureIdentitySchema();
    if (await AppDataSource.showMigrations()) {
      throw new Error('Pending migrations remain after migration execution.');
    }
    console.info(`Applied ${appliedMigrations.length} pending migration(s).`);

    await provisionAccounts();
    console.info('Staging authentication initialization completed.');
  } finally {
    await AppDataSource.destroy();
  }
}

if (require.main === module) {
  initialize().catch((error: unknown) => {
    console.error('Staging authentication initialization failed:', error);
    process.exitCode = 1;
  });
}
