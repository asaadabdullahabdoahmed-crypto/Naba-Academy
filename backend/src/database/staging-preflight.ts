import { CANONICAL_ROLE_CODES } from '../modules/identity/domain/identity.types';
import { normalizeEmail } from '../modules/identity/infrastructure/security/email-normalizer';
import { DataSource, QueryRunner } from 'typeorm';
import {
  inspectIdentitySchema,
  STAGING_AUTH_INITIALIZATION_REQUIREMENTS,
  TEST_ACCOUNTS,
} from './staging-auth-initializer';
import {
  assertStagingDatabaseIdentity,
  validateStagingMigrationTarget,
} from './run-staging-migrations';
import { runStagingReadOnlyTransaction } from './staging-read-only-transaction';
import {
  classifyStagingRoleAssignment,
  getStagingRoleAssignmentPlan,
  StagingRoleAssignmentState,
} from './staging-role-assignment-policy';
import { AppDataSource } from './data-source';

type ScalarRow = Record<string, unknown>;

interface PlannedIdentityRow {
  normalized_email: string;
  account_status: string;
  email_verified: boolean;
  role_code: string | null;
  scope_type: string | null;
  scope_id: string | null;
  assigned_at: Date | string | null;
  revoked_at: Date | string | null;
}

interface PlannedIdentityState {
  accountStatus: string;
  emailVerified: boolean;
  assignments: StagingRoleAssignmentState[];
}

function countValue(
  rows: ScalarRow[],
  field = 'count',
  label = field,
): number {
  if (rows.length !== 1) {
    throw new Error(`Expected one aggregate row for ${label}.`);
  }
  const count = Number(rows[0][field]);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error(`Invalid aggregate value for ${label}.`);
  }
  return count;
}

function isIdentityTablePresent(
  missingTables: readonly string[],
  tableName: string,
): boolean {
  return !missingTables.includes(tableName);
}

export async function collectStagingPreflightDiagnostics(
  queryRunner: QueryRunner,
  env: NodeJS.ProcessEnv,
  dataSource: DataSource,
): Promise<Record<string, unknown>> {
  const schema = await inspectIdentitySchema(queryRunner);
  const usersTablePresent = isIdentityTablePresent(schema.missingTables, 'users');
  const rolesTablePresent = isIdentityTablePresent(schema.missingTables, 'roles');
  const permissionsTablePresent = isIdentityTablePresent(
    schema.missingTables,
    'permissions',
  );
  const grantsTablePresent = isIdentityTablePresent(
    schema.missingTables,
    'role_permissions',
  );
  const assignmentsTablePresent = isIdentityTablePresent(
    schema.missingTables,
    'user_role_assignments',
  );

  const tableCountRows = (await queryRunner.query(
    `SELECT count(*)::text AS count
     FROM pg_tables
     WHERE schemaname = 'public'`,
  )) as ScalarRow[];
  const migrationTable = (await queryRunner.query(
    `SELECT to_regclass('public.typeorm_migrations')::text AS relation`,
  )) as ScalarRow[];
  const migrationLedgerPresent = Boolean(migrationTable[0]?.relation);
  const migrations = migrationLedgerPresent
    ? ((await queryRunner.query(
        `SELECT timestamp::text AS timestamp, name
         FROM typeorm_migrations
         ORDER BY timestamp`,
      )) as Array<{ timestamp: string; name: string }>)
    : [];
  const appliedMigrationNames = new Set(migrations.map(({ name }) => name));
  const pendingMigrations = dataSource.migrations
    .map((migration) => migration.name ?? migration.constructor.name)
    .filter((name) => !appliedMigrationNames.has(name));
  const migration179378Applied = migrations.some(
    (row) =>
      row.timestamp === '1793780000000' ||
      row.name === 'AddAdministrativePersistence1793780000000',
  );

  const userCount = usersTablePresent
    ? countValue(
        (await queryRunner.query(
          'SELECT count(*)::text AS count FROM users',
        )) as ScalarRow[],
        'count',
        'user count',
      )
    : null;
  const assignmentsAvailable = usersTablePresent && rolesTablePresent && assignmentsTablePresent;
  const assignmentCounts = assignmentsAvailable
    ? ((await queryRunner.query(
        `SELECT
           count(*)::text AS total,
           count(*) FILTER (WHERE ura.revoked_at IS NOT NULL)::text AS revoked,
           count(*) FILTER (
             WHERE ura.revoked_at IS NULL AND ura.assigned_at > CURRENT_TIMESTAMP
           )::text AS future_dated,
           count(*) FILTER (
             WHERE ura.revoked_at IS NULL
               AND ura.assigned_at <= CURRENT_TIMESTAMP
               AND u.account_status = 'active'
           )::text AS active,
           count(*) FILTER (
             WHERE ura.revoked_at IS NULL
               AND ura.assigned_at <= CURRENT_TIMESTAMP
               AND u.account_status <> 'active'
           )::text AS inactive
         FROM user_role_assignments ura
         JOIN users u ON u.id = ura.user_id`,
      )) as ScalarRow[])[0]
    : null;
  const userRoleAssignments = assignmentCounts
    ? {
        total: countValue([assignmentCounts], 'total'),
        active: countValue([assignmentCounts], 'active'),
        inactive: countValue([assignmentCounts], 'inactive'),
        revoked: countValue([assignmentCounts], 'revoked'),
        futureDated: countValue([assignmentCounts], 'future_dated'),
      }
    : null;

  const unexpectedGlobalAcademicAssignments = assignmentsAvailable
    ? ((await queryRunner.query(
        `SELECT
           count(*)::text AS total,
           count(*) FILTER (WHERE ura.assigned_at <= CURRENT_TIMESTAMP)::text AS active,
           count(*) FILTER (WHERE ura.assigned_at > CURRENT_TIMESTAMP)::text AS future_dated
         FROM user_role_assignments ura
         JOIN roles r ON r.id = ura.role_id
         WHERE r.code = ANY($1::varchar[])
           AND ura.scope_type = 'global'
           AND ura.scope_id IS NULL
           AND ura.revoked_at IS NULL`,
        [['department_head', 'instructor']],
      )) as ScalarRow[])[0]
    : null;
  const unexpectedGlobalAssignments = unexpectedGlobalAcademicAssignments
    ? {
        total: countValue([unexpectedGlobalAcademicAssignments], 'total'),
        active: countValue([unexpectedGlobalAcademicAssignments], 'active'),
        futureDated: countValue(
          [unexpectedGlobalAcademicAssignments],
          'future_dated',
        ),
      }
    : null;

  const permissionDefinitionCount = permissionsTablePresent
    ? countValue(
        (await queryRunner.query(
          'SELECT count(*)::text AS count FROM permissions',
        )) as ScalarRow[],
        'count',
        'permission definition count',
      )
    : null;
  const roleGrantCount = grantsTablePresent
    ? countValue(
        (await queryRunner.query(
          'SELECT count(*)::text AS count FROM role_permissions',
        )) as ScalarRow[],
        'count',
        'role grant count',
      )
    : null;
  const roleGrants =
    grantsTablePresent && permissionsTablePresent && rolesTablePresent
      ? ((await queryRunner.query(
          `SELECT roles.code AS role_code, permissions.code AS permission_code
           FROM role_permissions
           JOIN roles ON roles.id = role_permissions.role_id
           JOIN permissions ON permissions.id = role_permissions.permission_id
           ORDER BY roles.code, permissions.code`,
        )) as ScalarRow[]).map((grant) => ({
          role: grant.role_code,
          permission: grant.permission_code,
        }))
      : null;

  let canonicalRoleDefinitionCounts: Record<string, number> | null = null;
  if (rolesTablePresent) {
    const roleRows = (await queryRunner.query(
      `SELECT code, count(*)::text AS count
       FROM roles
       WHERE code = ANY($1::varchar[])
       GROUP BY code`,
      [CANONICAL_ROLE_CODES],
    )) as Array<{ code: string; count: string }>;
    canonicalRoleDefinitionCounts = Object.fromEntries(
      CANONICAL_ROLE_CODES.map((code) => [
        code,
        Number(roleRows.find((row) => row.code === code)?.count ?? 0),
      ]),
    );
  }

  const plannedEmails = TEST_ACCOUNTS.map(
    ({ email }) => normalizeEmail(email).normalizedEmail,
  );
  let plannedAccountState: {
    existingCount: number;
    missingCount: number;
    inactiveOrUnverifiedCount: number;
    missingRoleAssignmentAccountCount: number | null;
    conflictingAccountCount: number | null;
    conflictingAssignmentCount: number | null;
  } | null = null;
  if (usersTablePresent) {
    const rows = assignmentsAvailable
      ? ((await queryRunner.query(
          `SELECT u.normalized_email, u.account_status,
                  (u.email_verified_at IS NOT NULL) AS email_verified,
                  r.code AS role_code, ura.scope_type, ura.scope_id,
                  ura.assigned_at, ura.revoked_at
           FROM users u
           LEFT JOIN user_role_assignments ura ON ura.user_id = u.id
           LEFT JOIN roles r ON r.id = ura.role_id
           WHERE u.normalized_email = ANY($1::varchar[])
           ORDER BY u.normalized_email, ura.assigned_at`,
          [plannedEmails],
        )) as PlannedIdentityRow[])
      : ((await queryRunner.query(
          `SELECT normalized_email, account_status,
                  (email_verified_at IS NOT NULL) AS email_verified,
                  NULL::varchar AS role_code, NULL::varchar AS scope_type,
                  NULL::uuid AS scope_id, NULL::timestamptz AS assigned_at,
                  NULL::timestamptz AS revoked_at
           FROM users
           WHERE normalized_email = ANY($1::varchar[])
           ORDER BY normalized_email`,
          [plannedEmails],
        )) as PlannedIdentityRow[]);
    const plannedAccounts = new Map<string, PlannedIdentityState>();
    for (const row of rows) {
      const state = plannedAccounts.get(row.normalized_email) ?? {
        accountStatus: row.account_status,
        emailVerified: row.email_verified,
        assignments: [],
      };
      if (row.role_code !== null) {
        state.assignments.push({
          code: row.role_code,
          scope_type: row.scope_type ?? 'invalid',
          scope_id: row.scope_id,
          assigned_at: row.assigned_at ?? 'invalid',
          revoked_at: row.revoked_at,
        });
      }
      plannedAccounts.set(row.normalized_email, state);
    }

    let missingRoleAssignmentAccountCount: number | null = null;
    let conflictingAccountCount: number | null = null;
    let conflictingAssignmentCount: number | null = null;
    if (assignmentsAvailable) {
      const evaluatedAccounts = [...plannedAccounts.entries()].map(([email, state]) => {
        const expected = getStagingRoleAssignmentPlan(email);
        if (!expected) {
          throw new Error('A planned synthetic account has no role-scope policy.');
        }
        return {
          state,
          status: classifyStagingRoleAssignment(state.assignments, expected),
        };
      });
      const conflicts = evaluatedAccounts.filter(({ status }) => status === 'conflict');
      missingRoleAssignmentAccountCount = evaluatedAccounts.filter(
        ({ status }) => status === 'missing',
      ).length;
      conflictingAccountCount = conflicts.length;
      conflictingAssignmentCount = conflicts.reduce(
        (sum, { state }) =>
          sum +
          state.assignments.filter((assignment) => assignment.revoked_at === null)
            .length,
        0,
      );
    }
    plannedAccountState = {
      existingCount: plannedAccounts.size,
      missingCount: TEST_ACCOUNTS.length - plannedAccounts.size,
      inactiveOrUnverifiedCount: [...plannedAccounts.values()].filter(
        (state) => state.accountStatus !== 'active' || !state.emailVerified,
      ).length,
      missingRoleAssignmentAccountCount,
      conflictingAccountCount,
      conflictingAssignmentCount,
    };
  }

  const missingPrerequisites = [
    ...schema.missingTables.map((name) => `identity table ${name}`),
    ...schema.missingConstraints.map((name) => `identity constraint ${name}`),
    ...schema.missingIndexes.map((name) => `identity index ${name}`),
    ...(!migrationLedgerPresent ? ['migration ledger table typeorm_migrations'] : []),
    ...pendingMigrations.map((name) => `pending migration ${name}`),
    ...(canonicalRoleDefinitionCounts
      ? Object.entries(canonicalRoleDefinitionCounts)
          .filter(([, count]) => count !== 1)
          .map(([code]) => `canonical role definition ${code}`)
      : []),
    ...(plannedAccountState?.inactiveOrUnverifiedCount
      ? ['inactive or unverified planned synthetic account']
      : []),
    ...(plannedAccountState?.conflictingAccountCount
      ? ['conflicting role assignment for planned synthetic account']
      : []),
    ...(unexpectedGlobalAssignments && unexpectedGlobalAssignments.total > 0
      ? ['unexpected global department_head or instructor assignment']
      : []),
  ];

  return {
    event: 'staging_read_only_preflight',
    publicTableCount: countValue(tableCountRows, 'count', 'public table count'),
    migrationCount: migrations.length,
    migrations: migrations.map((row) => ({
      timestamp: row.timestamp,
      name: row.name,
    })),
    pendingMigrationCount: pendingMigrations.length,
    pendingMigrations,
    migration179378Applied,
    identitySchema: {
      missingTables: schema.missingTables,
      missingConstraints: schema.missingConstraints,
      missingIndexes: schema.missingIndexes,
    },
    userCount,
    userRoleAssignments,
    assignmentStatusDefinition: {
      revoked: 'revoked_at IS NOT NULL',
      futureDated: 'revoked_at IS NULL and assigned_at > transaction timestamp',
      active:
        'not revoked, not future-dated, and the assigned user account_status is active',
      inactive:
        'not revoked, not future-dated, and the assigned user account_status is not active',
    },
    unexpectedGlobalDepartmentHeadOrInstructorAssignments:
      unexpectedGlobalAssignments,
    plannedSyntheticAccounts: {
      plannedCount: TEST_ACCOUNTS.length,
      ...(plannedAccountState ?? {
        existingCount: null,
        missingCount: null,
        inactiveOrUnverifiedCount: null,
        missingRoleAssignmentAccountCount: null,
        conflictingAccountCount: null,
        conflictingAssignmentCount: null,
      }),
    },
    permissionDefinitionCount,
    roleGrantCount,
    roleGrants,
    accountInitializer: {
      ready: missingPrerequisites.length === 0,
      readinessScope: 'database and identity schema prerequisites; password values are not checked',
      missingPrerequisites,
      passwordRequirements: STAGING_AUTH_INITIALIZATION_REQUIREMENTS.passwords,
      applyRequirements: STAGING_AUTH_INITIALIZATION_REQUIREMENTS.apply,
      passwordResetRequirements:
        STAGING_AUTH_INITIALIZATION_REQUIREMENTS.passwordReset,
      accountUnlockRequirements:
        STAGING_AUTH_INITIALIZATION_REQUIREMENTS.accountUnlock,
    },
    effectiveAcademicFeatureFlags: {
      ACADEMIC_CATALOG_READS_ENABLED:
        env.ACADEMIC_CATALOG_READS_ENABLED === 'true',
      ACADEMIC_OPERATIONS_ENABLED:
        env.ACADEMIC_OPERATIONS_ENABLED === 'true',
      ASSESSMENTS_ENABLED: env.ASSESSMENTS_ENABLED === 'true',
      ACADEMIC_WORKFLOWS_ENABLED:
        env.ACADEMIC_WORKFLOWS_ENABLED === 'true',
      COMPLETE_ACADEMIC_ENABLED:
        env.COMPLETE_ACADEMIC_ENABLED === 'true',
    },
    mutations: false,
  };
}

export async function runStagingPreflight(
  env: NodeJS.ProcessEnv = process.env,
  dataSource: DataSource = AppDataSource,
): Promise<void> {
  validateStagingMigrationTarget(env);
  let initialized = false;
  let queryRunner: QueryRunner | undefined;
  let connected = false;
  try {
    await dataSource.initialize();
    initialized = true;
    const runner = dataSource.createQueryRunner();
    queryRunner = runner;
    await runner.connect();
    connected = true;
    const report = await runStagingReadOnlyTransaction(runner, async () => {
      await assertStagingDatabaseIdentity(
        {
          options: dataSource.options,
          query: runner.query.bind(runner),
        },
        env,
      );
      return collectStagingPreflightDiagnostics(runner, env, dataSource);
    });
    console.info(
      JSON.stringify({
        ...report,
        databaseIdentityVerified: true,
        readOnlyTransactionRolledBack: true,
      }),
    );
  } catch (error) {
    const errorType = error instanceof Error ? error.name : 'UnknownError';
    throw new Error(
      `Staging read-only preflight failed (${errorType}); sensitive details were redacted.`,
    );
  } finally {
    try {
      try {
        if (queryRunner?.isTransactionActive) {
          await queryRunner.rollbackTransaction();
        }
      } finally {
        try {
          if (connected && queryRunner) {
            await queryRunner.release();
          }
        } finally {
          if (initialized) {
            await dataSource.destroy();
          }
        }
      }
    } catch (error) {
      const errorType = error instanceof Error ? error.name : 'UnknownError';
      throw new Error(
        `Staging preflight cleanup failed (${errorType}); sensitive details were redacted.`,
      );
    }
  }
}

if (require.main === module) {
  runStagingPreflight().catch((error: unknown) => {
    const errorType = error instanceof Error ? error.name : 'UnknownError';
    console.error(
      `Staging read-only preflight failed (${errorType}); sensitive details were redacted.`,
    );
    process.exitCode = 1;
  });
}
