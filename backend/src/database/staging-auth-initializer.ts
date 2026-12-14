import * as argon2 from 'argon2';
import { AppDataSource } from './data-source';
import {
  STAGING_DATABASE_NAME,
  validateStagingDatabaseUrl,
} from './staging-database-target';
import { normalizeEmail } from '../modules/identity/infrastructure/security/email-normalizer';
import { assertStagingDatabaseIdentity } from './run-staging-migrations';
import { DataSource, QueryRunner } from 'typeorm';
import { formatSafeStartupError } from './safe-startup-error';
import { runStagingReadOnlyTransaction } from './staging-read-only-transaction';
import {
  classifyStagingRoleAssignment,
  getStagingRoleAssignmentAction,
  getStagingRoleAssignmentPlan,
  StagingRoleAssignmentState,
} from './staging-role-assignment-policy';

export type { StagingRoleAssignmentState } from './staging-role-assignment-policy';

const STAGING_DATABASE_CONFIRMATION = STAGING_DATABASE_NAME;
const APPLY_CONFIRMATION = `${STAGING_DATABASE_NAME}:apply`;
const PASSWORD_RESET_CONFIRMATION = `${STAGING_DATABASE_NAME}:reset-password`;
const ACCOUNT_UNLOCK_CONFIRMATION = `${STAGING_DATABASE_NAME}:unlock-accounts`;

export const TEST_ACCOUNTS = [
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
  {
    email: 'department-head-b@naba.test',
    roleCode: 'department_head',
    nationalId: 'STG-TEST-DEPT-HEAD-B',
    nameAr: 'رئيس القسم التجريبي ب',
    nameEn: 'Staging Test Department Head B',
    passwordVariable: 'STAGING_TEST_PASSWORD_DEPARTMENT_HEAD_B',
  },
  {
    email: 'instructor-b@naba.test',
    roleCode: 'instructor',
    nationalId: 'STG-TEST-INSTR-B',
    nameAr: 'مدرس اختبار ب',
    nameEn: 'Staging Test Instructor B',
    passwordVariable: 'STAGING_TEST_PASSWORD_INSTRUCTOR_B',
  },
  {
    email: 'student-b@naba.test',
    roleCode: 'student',
    nationalId: 'STG-TEST-STUDENT-B',
    nameAr: 'طالب اختبار ب',
    nameEn: 'Staging Test Student B',
    passwordVariable: 'STAGING_TEST_PASSWORD_STUDENT_B',
  },
  {
    email: 'student-a-unenrolled@naba.test',
    roleCode: 'student',
    nationalId: 'STG-TEST-STU-A-UNR',
    nameAr: 'طالب غير مسجل اختبار أ',
    nameEn: 'Staging Test Unenrolled Student A',
    passwordVariable: 'STAGING_TEST_PASSWORD_STUDENT_A_UNENROLLED',
  },
  {
    email: 'student-b-unenrolled@naba.test',
    roleCode: 'student',
    nationalId: 'STG-TEST-STU-B-UNR',
    nameAr: 'طالب غير مسجل اختبار ب',
    nameEn: 'Staging Test Unenrolled Student B',
    passwordVariable: 'STAGING_TEST_PASSWORD_STUDENT_B_UNENROLLED',
  },
] as const;

export interface StagingAccountDefinition {
  email: string;
  roleCode: string;
  nationalId: string;
  nameAr: string;
  nameEn: string;
  passwordVariable: string;
}

type TestAccount = (typeof TEST_ACCOUNTS)[number];

export interface StagingAccountColumnConstraint {
  table_name: string;
  column_name: string;
  data_type: string;
  character_maximum_length: number | null;
  is_nullable: 'YES' | 'NO';
}

const STAGING_ACCOUNT_COLUMN_KEYS = [
  'users.national_id',
  'users.name_ar',
  'users.name_en',
  'users.email',
  'users.normalized_email',
  'users.password_hash',
  'users.account_status',
  'roles.code',
  'user_role_assignments.scope_type',
  'user_role_assignments.scope_id',
] as const;

const STAGING_ACCOUNT_VARCHAR_COLUMNS = [
  'users.national_id',
  'users.name_ar',
  'users.name_en',
  'users.email',
  'users.normalized_email',
  'users.password_hash',
  'users.account_status',
  'roles.code',
  'user_role_assignments.scope_type',
] as const;

function columnKey(tableName: string, columnName: string): string {
  return `${tableName}.${columnName}`;
}

function databaseCharacterLength(value: string): number {
  return Array.from(value).length;
}

function validateVarcharValue(
  key: (typeof STAGING_ACCOUNT_VARCHAR_COLUMNS)[number],
  value: string,
  columns: ReadonlyMap<string, StagingAccountColumnConstraint>,
  context: string,
): void {
  const column = columns.get(key);
  if (
    !column ||
    column.data_type !== 'character varying' ||
    column.character_maximum_length === null ||
    column.is_nullable !== 'NO'
  ) {
    throw new Error(`Required varchar constraint for ${key} is missing.`);
  }
  if (
    databaseCharacterLength(value) === 0 ||
    databaseCharacterLength(value) > column.character_maximum_length
  ) {
    throw new Error(`${context} exceeds the ${key} database constraint.`);
  }
}

export function validateSyntheticAccountDefinitions(
  accounts: readonly StagingAccountDefinition[],
  constraints: readonly StagingAccountColumnConstraint[],
): void {
  const columns = new Map(
    constraints.map((constraint) => [
      columnKey(constraint.table_name, constraint.column_name),
      constraint,
    ]),
  );
  if (accounts.length !== 9) {
    throw new Error('Exactly nine staging test account definitions are required.');
  }
  for (const key of STAGING_ACCOUNT_COLUMN_KEYS) {
    if (!columns.has(key)) {
      throw new Error(`Required database column constraint for ${key} is missing.`);
    }
  }
  for (const key of STAGING_ACCOUNT_VARCHAR_COLUMNS) {
    const column = columns.get(key);
    if (
      !column ||
      column.data_type !== 'character varying' ||
      column.character_maximum_length === null ||
      column.is_nullable !== 'NO'
    ) {
      throw new Error(`Required varchar constraint for ${key} is missing.`);
    }
  }
  const scopeIdColumn = columns.get('user_role_assignments.scope_id');
  if (scopeIdColumn?.data_type !== 'uuid' || scopeIdColumn.is_nullable !== 'YES') {
    throw new Error('Required nullable UUID constraint for user_role_assignments.scope_id is missing.');
  }

  const normalizedEmails = new Set<string>();
  const nationalIds = new Set<string>();
  const passwordVariables = new Set<string>();
  for (const account of accounts) {
    const normalizedEmail = normalizeEmail(account.email).normalizedEmail;
    const assignment = getStagingRoleAssignmentPlan(account.email);
    if (!assignment || assignment.roleCode !== account.roleCode) {
      throw new Error(`No approved role assignment plan exists for ${account.email}.`);
    }
    if (
      normalizedEmails.has(normalizedEmail) ||
      nationalIds.has(account.nationalId) ||
      passwordVariables.has(account.passwordVariable)
    ) {
      throw new Error(`Staging account ${account.email} has a duplicate identity definition.`);
    }
    normalizedEmails.add(normalizedEmail);
    nationalIds.add(account.nationalId);
    passwordVariables.add(account.passwordVariable);

    validateVarcharValue('users.national_id', account.nationalId, columns, account.email);
    validateVarcharValue('users.name_ar', account.nameAr, columns, account.email);
    validateVarcharValue('users.name_en', account.nameEn, columns, account.email);
    validateVarcharValue('users.email', account.email, columns, account.email);
    validateVarcharValue(
      'users.normalized_email',
      normalizedEmail,
      columns,
      account.email,
    );
    validateVarcharValue('users.account_status', 'active', columns, account.email);
    validateVarcharValue('roles.code', account.roleCode, columns, account.email);
    validateVarcharValue(
      'user_role_assignments.scope_type',
      assignment.scopeType,
      columns,
      account.email,
    );
    if (
      assignment.scopeId !== null &&
      (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        assignment.scopeId,
      ) ||
        scopeIdColumn.data_type !== 'uuid')
    ) {
      throw new Error(`Staging account ${account.email} has an invalid scoped assignment ID.`);
    }
  }
}

export const STAGING_AUTH_INITIALIZATION_REQUIREMENTS = {
  passwords: {
    requiredPerAccount: true,
    nonEmpty: true,
    minimumCharacters: 16,
    lengthMetric: 'JavaScript string length',
    trimmed: false,
    characterClassRequirements: 'none',
    uniquePerAccount: true,
    uniquenessComparison: 'exact string equality',
    environmentVariableNames: TEST_ACCOUNTS.map(
      ({ passwordVariable }) => passwordVariable,
    ),
    valuesInspected: false,
    valuesLogged: false,
  },
  apply: {
    defaultMode: 'dry-run',
    flag: '--apply',
    databaseTargetConfirmation: {
      environmentVariable: 'STAGING_DATABASE_CONFIRMATION',
      requiredValue: STAGING_DATABASE_CONFIRMATION,
      alwaysRequired: true,
    },
    applyConfirmation: {
      environmentVariable: 'STAGING_INIT_CONFIRMATION',
      requiredValue: APPLY_CONFIRMATION,
    },
  },
  passwordReset: {
    flag: '--reset-passwords',
    confirmationEnvironmentVariable: 'STAGING_PASSWORD_RESET_CONFIRMATION',
    requiredConfirmation: PASSWORD_RESET_CONFIRMATION,
    requiresApply: true,
  },
  accountUnlock: {
    flag: '--unlock-accounts',
    confirmationEnvironmentVariable: 'STAGING_ACCOUNT_UNLOCK_CONFIRMATION',
    requiredConfirmation: ACCOUNT_UNLOCK_CONFIRMATION,
    requiresApply: true,
  },
} as const;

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

export interface StagingAuthApplyOptions {
  apply: boolean;
  resetPasswords: boolean;
  unlockAccounts: boolean;
}

export function hasCurrentRoleAssignment(
  assignments: readonly StagingRoleAssignmentState[],
  roleCode: string,
  scopeType: string,
  scopeId: string | null,
  now = Date.now(),
): boolean {
  return (
    classifyStagingRoleAssignment(
      assignments,
      { roleCode, scopeType, scopeId },
      now,
    ) === 'present'
  );
}

export function getStagingAuthApplyOptions(args: string[]): StagingAuthApplyOptions {
  const allowed = new Set(['--apply', '--reset-passwords', '--unlock-accounts']);
  if (args.some((argument) => !allowed.has(argument)) || new Set(args).size !== args.length) {
    throw new Error(
      'Usage: npm run staging:initialize-auth [-- --apply [--reset-passwords] [--unlock-accounts]]',
    );
  }
  const options = {
    apply: args.includes('--apply'),
    resetPasswords: args.includes('--reset-passwords'),
    unlockAccounts: args.includes('--unlock-accounts'),
  };
  if ((options.resetPasswords || options.unlockAccounts) && !options.apply) {
    throw new Error('Password reset and account unlocking require --apply.');
  }
  return options;
}

function getPassword(account: TestAccount, env: NodeJS.ProcessEnv): string {
  const password = env[account.passwordVariable];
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

export function validateStagingAuthConfirmations(
  options: StagingAuthApplyOptions,
  env: NodeJS.ProcessEnv,
): void {
  if (options.apply && env.STAGING_INIT_CONFIRMATION !== APPLY_CONFIRMATION) {
    throw new Error(
      `Set STAGING_INIT_CONFIRMATION=${APPLY_CONFIRMATION} to authorize staging account initialization.`,
    );
  }
  if (
    options.resetPasswords &&
    env.STAGING_PASSWORD_RESET_CONFIRMATION !== PASSWORD_RESET_CONFIRMATION
  ) {
    throw new Error(
      `Set STAGING_PASSWORD_RESET_CONFIRMATION=${PASSWORD_RESET_CONFIRMATION} to separately authorize password resets.`,
    );
  }
  if (
    options.unlockAccounts &&
    env.STAGING_ACCOUNT_UNLOCK_CONFIRMATION !== ACCOUNT_UNLOCK_CONFIRMATION
  ) {
    throw new Error(
      `Set STAGING_ACCOUNT_UNLOCK_CONFIRMATION=${ACCOUNT_UNLOCK_CONFIRMATION} to separately authorize account unlocking.`,
    );
  }
}

async function assertDatabaseIdentity(queryRunner: QueryRunner): Promise<void> {
  await assertStagingDatabaseIdentity(
    { options: AppDataSource.options, query: queryRunner.query.bind(queryRunner) },
    process.env,
  );
}

async function listAccountStatus(queryRunner: QueryRunner): Promise<void> {
  const tableNames = [
    'typeorm_migrations',
    ...IDENTITY_TABLES,
  ];
  const tableStates = new Map<string, boolean>();
  for (const tableName of tableNames) {
    tableStates.set(tableName, await queryRunner.hasTable(tableName));
  }

  for (const tableName of tableNames) {
    console.info(
      `Table ${tableName}: ${tableStates.get(tableName) ? 'present' : 'missing'}`,
    );
  }

  const schema = await inspectIdentitySchema(queryRunner);
  console.info(
    `Identity constraints missing: ${schema.missingConstraints.join(', ') || 'none'}`,
  );
  console.info(`Identity indexes missing: ${schema.missingIndexes.join(', ') || 'none'}`);

  const appliedMigrations = new Set<string>();
  if (tableStates.get('typeorm_migrations')) {
    const ledger: Array<{ name: string; timestamp: string }> =
      await queryRunner.query(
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
    }> = await queryRunner.query(
      `SELECT u.normalized_email, u.account_status,
              (u.email_verified_at IS NOT NULL) AS email_verified,
              COALESCE(
                array_agg(DISTINCT r.code)
                  FILTER (WHERE r.code IS NOT NULL AND ura.revoked_at IS NULL),
                ARRAY[]::varchar[]
              ) AS role_codes
       FROM users u
       LEFT JOIN user_role_assignments ura ON ura.user_id = u.id
         AND ura.assigned_at <= now()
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
    }> = await queryRunner.query(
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

export async function inspectIdentitySchema(query: Pick<QueryRunner, 'query'>): Promise<{
  missingTables: string[];
  missingConstraints: string[];
  missingIndexes: string[];
}> {
  const tables: Array<{ table_name: string }> = await query.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
    [IDENTITY_TABLES],
  );
  const constraints: Array<{ constraint_name: string }> = await query.query(
    `SELECT constraint_name
     FROM information_schema.table_constraints
     WHERE constraint_schema = 'public' AND constraint_name = ANY($1::text[])`,
    [IDENTITY_CONSTRAINTS],
  );
  const indexes: Array<{ indexname: string }> = await query.query(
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

async function ensureIdentitySchema(query: QueryRunner): Promise<void> {
  const schema = await inspectIdentitySchema(query);
  const missing = [
    ...schema.missingTables.map((name) => `table ${name}`),
    ...schema.missingConstraints.map((name) => `constraint ${name}`),
    ...schema.missingIndexes.map((name) => `index ${name}`),
  ];
  if (missing.length > 0) {
    throw new Error(`Required public identity schema objects are missing: ${missing.join(', ')}.`);
  }
}

async function validateAccountDefinitionsAgainstDatabase(
  query: Pick<QueryRunner, 'query'>,
): Promise<readonly StagingAccountColumnConstraint[]> {
  const constraints: StagingAccountColumnConstraint[] = await query.query(
    `SELECT table_name, column_name, data_type, character_maximum_length, is_nullable
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name || '.' || column_name = ANY($1::text[])`,
    [STAGING_ACCOUNT_COLUMN_KEYS],
  );
  validateSyntheticAccountDefinitions(TEST_ACCOUNTS, constraints);
  return constraints;
}

export async function provisionStagingAuthenticationAccounts(
  dataSource: DataSource,
  options: StagingAuthApplyOptions,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  await dataSource.transaction(async (manager) => {
    const columnConstraints = await validateAccountDefinitionsAgainstDatabase(manager);
    const existingAccountRows: Array<{ normalized_email: string }> =
      await manager.query(
        `SELECT normalized_email FROM users
         WHERE normalized_email = ANY($1::varchar[]) FOR UPDATE`,
        [TEST_ACCOUNTS.map(({ email }) => normalizeEmail(email).normalizedEmail)],
      );
    const existingEmails = new Set(
      existingAccountRows.map(({ normalized_email }) => normalized_email),
    );
    const passwordAccounts = TEST_ACCOUNTS.filter(
      (account) =>
        options.resetPasswords ||
        !existingEmails.has(normalizeEmail(account.email).normalizedEmail),
    );
    const credentials = passwordAccounts.map((account) => ({
      account,
      password: getPassword(account, env),
    }));
    validateUniqueTestPasswords(credentials.map(({ password }) => password));
    const passwordHashes = new Map(
      await Promise.all(
        credentials.map(async ({ account, password }) => [
          account.email,
          await argon2.hash(password, {
            type: argon2.argon2id,
            memoryCost: 65536,
            timeCost: 3,
            parallelism: 1,
            hashLength: 32,
          }),
        ] as const),
      ),
    );
    const columnMap = new Map(
      columnConstraints.map((constraint) => [
        columnKey(constraint.table_name, constraint.column_name),
        constraint,
      ]),
    );
    for (const hash of passwordHashes.values()) {
      validateVarcharValue(
        'users.password_hash',
        hash,
        columnMap,
        'Generated staging password hash',
      );
    }

    for (const account of TEST_ACCOUNTS) {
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
      let isNewAccount = false;
      if (existingRows.length > 0) {
        const existing = existingRows[0];
        if (existing.account_status !== 'active' || !existing.email_verified_at) {
          throw new Error(
            `Existing test account ${account.email} is not active and verified; it was not changed. Review it before rerunning.`,
          );
        }
        userId = existing.id;
      } else {
        isNewAccount = true;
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
            passwordHashes.get(account.email),
          ],
        );

        if (insertRows.length === 0) {
          throw new Error(
            `Test account ${account.email} changed concurrently; rerun the initializer to verify it.`,
          );
        }
        userId = insertRows[0].id;
      }

      if (options.resetPasswords && !isNewAccount) {
        await manager.query(
          `UPDATE users
           SET password_hash = $2, password_changed_at = now(), updated_at = now()
           WHERE id = $1`,
          [userId, passwordHashes.get(account.email)],
        );
      }
      if (options.unlockAccounts && !isNewAccount) {
        await manager.query(
          `UPDATE users
           SET failed_login_count = 0, locked_until = NULL, updated_at = now()
           WHERE id = $1`,
          [userId],
        );
      }

      const roleRows: Array<{ id: string }> = await manager.query(
        'SELECT id FROM roles WHERE code = $1',
        [account.roleCode],
      );
      if (roleRows.length !== 1) {
        throw new Error(`Required role "${account.roleCode}" is missing or ambiguous.`);
      }

      const assignmentRows: StagingRoleAssignmentState[] = await manager.query(
        `SELECT r.code, ura.scope_type, ura.scope_id, ura.assigned_at, ura.revoked_at
         FROM user_role_assignments ura
         JOIN roles r ON r.id = ura.role_id
         WHERE ura.user_id = $1`,
        [userId],
      );
      const expectedAssignment = getStagingRoleAssignmentPlan(account.email);
      if (!expectedAssignment || expectedAssignment.roleCode !== account.roleCode) {
        throw new Error(`No approved role assignment plan exists for ${account.email}.`);
      }
      const assignmentAction = getStagingRoleAssignmentAction(
        assignmentRows,
        expectedAssignment,
      );
      if (assignmentAction === 'conflict') {
        throw new Error(
          `Conflicting role assignment state for ${account.email}; existing assignments were preserved for review.`,
        );
      }
      if (assignmentAction === 'create') {
        await manager.query(
          `INSERT INTO user_role_assignments (user_id, role_id, scope_type, scope_id)
           VALUES ($1, $2, $3, $4)`,
          [
            userId,
            roleRows[0].id,
            expectedAssignment.scopeType,
            expectedAssignment.scopeId,
          ],
        );
      }

      console.info(
        assignmentAction === 'defer'
          ? `Verified staging test account ${account.email}; scoped role assignment is deferred until fixture provisioning.`
          : `Verified staging test account ${account.email} with canonical role ${account.roleCode}.`,
      );
    }
  });
}

export async function initializeStagingAuthentication(
  args: string[] = process.argv.slice(2),
): Promise<void> {
  const options = getStagingAuthApplyOptions(args);
  validateStagingTarget(process.env);
  validateStagingAuthConfirmations(options, process.env);

  await AppDataSource.initialize();
  try {
    if (!options.apply) {
      const queryRunner = AppDataSource.createQueryRunner();
      await queryRunner.connect();
      try {
        await runStagingReadOnlyTransaction(queryRunner, async () => {
          await assertDatabaseIdentity(queryRunner);
          await listAccountStatus(queryRunner);
        });
      } finally {
        await queryRunner.release();
      }
      console.info('Dry run only. A read-only transaction was rolled back; no database mutations were made.');
      return;
    }

    const identityRunner = AppDataSource.createQueryRunner();
    await identityRunner.connect();
    try {
      await assertDatabaseIdentity(identityRunner);
    } finally {
      await identityRunner.release();
    }
    const migrationsPending = await AppDataSource.showMigrations();
    console.info(
      `Verified Render staging database ${STAGING_DATABASE_NAME}; migrations pending: ${migrationsPending ? 'yes' : 'no'}.`,
    );

    if (await AppDataSource.showMigrations()) {
      throw new Error(
        'Pending migrations remain. Run staging:migrate and verify migrations before account initialization.',
      );
    }
    const schemaRunner = AppDataSource.createQueryRunner();
    await schemaRunner.connect();
    try {
      await ensureIdentitySchema(schemaRunner);
    } finally {
      await schemaRunner.release();
    }

    await provisionStagingAuthenticationAccounts(
      AppDataSource,
      options,
      process.env,
    );
    console.info('Staging authentication initialization completed.');
  } finally {
    await AppDataSource.destroy();
  }
}

if (require.main === module) {
  initializeStagingAuthentication().catch((error: unknown) => {
    console.error(
      'Staging authentication initialization failed:',
      formatSafeStartupError(error),
    );
    process.exitCode = 1;
  });
}
