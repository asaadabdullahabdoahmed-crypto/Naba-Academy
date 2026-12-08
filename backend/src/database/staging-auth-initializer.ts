import * as argon2 from 'argon2';
import { AppDataSource } from './data-source';
import { normalizeEmail } from '../modules/identity/infrastructure/security/email-normalizer';

const STAGING_DATABASE = 'naba_academy_staging';
const STAGING_DATABASE_USER = 'naba_staging';
const STAGING_DATABASE_CONFIRMATION = 'naba_academy_staging';
const APPLY_CONFIRMATION = 'naba_academy_staging:apply';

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

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(env.DATABASE_URL);
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL URL.');
  }

  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) {
    throw new Error('DATABASE_URL must use PostgreSQL.');
  }
  if (!databaseUrl.hostname.endsWith('.render.com')) {
    throw new Error('DATABASE_URL must target a Render PostgreSQL hostname.');
  }
  if (decodeURIComponent(databaseUrl.pathname.slice(1)) !== STAGING_DATABASE) {
    throw new Error(`DATABASE_URL must target database "${STAGING_DATABASE}".`);
  }
  if (decodeURIComponent(databaseUrl.username) !== STAGING_DATABASE_USER) {
    throw new Error(`DATABASE_URL must use database user "${STAGING_DATABASE_USER}".`);
  }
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

async function assertDatabaseIdentity(): Promise<void> {
  const [identity] = await AppDataSource.query(
    'SELECT current_database() AS database_name, current_user AS database_user',
  );
  if (
    identity?.database_name !== STAGING_DATABASE ||
    identity?.database_user !== STAGING_DATABASE_USER
  ) {
    throw new Error('Connected database identity does not match the staging target.');
  }
}

async function listAccountStatus(): Promise<void> {
  const queryRunner = AppDataSource.createQueryRunner();
  const tableNames = [
    'typeorm_migrations',
    'users',
    'roles',
    'user_role_assignments',
    'user_sessions',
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

async function ensureIdentityTables(): Promise<void> {
  const queryRunner = AppDataSource.createQueryRunner();
  try {
    for (const tableName of [
      'users',
      'roles',
      'user_role_assignments',
      'user_sessions',
    ]) {
      if (!(await queryRunner.hasTable(tableName))) {
        throw new Error(`Required identity table "${tableName}" is missing after migrations.`);
      }
    }
  } finally {
    await queryRunner.release();
  }
}

async function provisionAccounts(): Promise<void> {
  const credentials = TEST_ACCOUNTS.map((account) => ({
    account,
    password: getPassword(account),
  }));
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

      const assignmentRows: Array<{ id: string }> = await manager.query(
        `SELECT id
         FROM user_role_assignments
         WHERE user_id = $1 AND role_id = $2
           AND scope_type = 'global' AND scope_id IS NULL AND revoked_at IS NULL`,
        [userId, roleRows[0].id],
      );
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
      `Verified Render staging database ${STAGING_DATABASE}; migrations pending: ${migrationsPending ? 'yes' : 'no'}.`,
    );

    if (!apply) {
      await listAccountStatus();
      console.info('Dry run only. No migrations or account changes were made.');
      return;
    }

    const appliedMigrations = await AppDataSource.runMigrations();
    await ensureIdentityTables();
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
