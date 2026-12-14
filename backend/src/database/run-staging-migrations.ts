import { DataSource } from 'typeorm';
import { AppDataSource } from './data-source';
import { formatSafeStartupError } from './safe-startup-error';
import {
  inspectStagingDatabaseIdentity,
  inspectStagingTypeOrmUsernameConfiguration,
  STAGING_DATABASE_EFFECTIVE_ROLE,
  STAGING_DATABASE_NAME,
  STAGING_DATABASE_SCHEMA,
  STAGING_DATABASE_USER,
  validateStagingDatabaseUrl,
} from './staging-database-target';

export const STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY = `
  SELECT current_database() AS database_name,
         current_user AS database_user,
         session_user AS session_user_name,
         current_schema() AS schema_name,
         current_setting('search_path') AS search_path,
         current_user AS current_user,
         session_user AS session_user,
         current_database() AS current_database,
         current_schema() AS current_schema,
         current_setting('role') AS role_setting,
         current_setting('server_version_num') AS server_version_num,
         pg_has_role(session_user, current_user, 'SET')
           AS session_user_can_assume_effective_role,
         pg_has_role(session_user, current_user, 'MEMBER')
           AS session_user_is_member_of_effective_role,
         (
           SELECT COALESCE(
             jsonb_agg(
               jsonb_build_object(
                 'member', member_role.rolname,
                 'role', granted_role.rolname,
                 'admin_option', membership.admin_option,
                 'inherit_option', to_jsonb(membership)->>'inherit_option',
                 'set_option', (to_jsonb(membership)->>'set_option')::boolean
               )
               ORDER BY member_role.rolname, granted_role.rolname
             ),
             '[]'::jsonb
           )
           FROM pg_auth_members membership
           JOIN pg_roles member_role ON member_role.oid = membership.member
           JOIN pg_roles granted_role ON granted_role.oid = membership.roleid
           WHERE member_role.rolname IN (session_user::text, current_user::text)
              OR granted_role.rolname IN (session_user::text, current_user::text)
         ) AS role_memberships,
         (
           SELECT COALESCE(
             jsonb_agg(
               jsonb_build_object(
                 'name', role_info.rolname,
                 'can_login', role_info.rolcanlogin,
                 'superuser', role_info.rolsuper,
                 'inherit', role_info.rolinherit
               )
               ORDER BY role_info.rolname
             ),
             '[]'::jsonb
           )
           FROM pg_roles role_info
           WHERE role_info.rolname IN (session_user::text, current_user::text)
         ) AS relevant_roles`;

type StagingIdentityDataSource = Pick<DataSource, 'options' | 'query'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function diagnosticString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function diagnosticJsonArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function createStagingDatabaseIdentityDiagnostic(
  identity: unknown,
  configuredConnectionUsername: string | null,
): Record<string, unknown> {
  const row = isRecord(identity) ? identity : {};
  return {
    event: 'staging_database_identity_diagnostic',
    configuredConnectionUsername,
    current_user: diagnosticString(row.current_user),
    session_user: diagnosticString(row.session_user),
    current_database: diagnosticString(row.current_database),
    current_schema: diagnosticString(row.current_schema),
    role_setting: diagnosticString(row.role_setting),
    search_path: diagnosticString(row.search_path),
    server_version_num: diagnosticString(row.server_version_num),
    session_user_can_assume_effective_role:
      typeof row.session_user_can_assume_effective_role === 'boolean'
        ? row.session_user_can_assume_effective_role
        : null,
    session_user_is_member_of_effective_role:
      typeof row.session_user_is_member_of_effective_role === 'boolean'
        ? row.session_user_is_member_of_effective_role
        : null,
    role_memberships: diagnosticJsonArray(row.role_memberships),
    relevant_roles: diagnosticJsonArray(row.relevant_roles),
  };
}

export function validateStagingMigrationTarget(env: {
  NODE_ENV?: string;
  DATABASE_URL?: string;
}): void {
  if (env.NODE_ENV !== 'staging' || !env.DATABASE_URL) {
    throw new Error('Staging migrations require NODE_ENV=staging and DATABASE_URL.');
  }
  validateStagingDatabaseUrl(env.DATABASE_URL);
}

export async function assertStagingDatabaseIdentity(
  dataSource: StagingIdentityDataSource = AppDataSource,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const queryResult: unknown = await dataSource.query(
    STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY,
  );
  const identity = Array.isArray(queryResult) ? queryResult[0] : undefined;
  const options = dataSource.options;
  const connection = inspectStagingTypeOrmUsernameConfiguration({
    environmentDatabaseUrl: env.DATABASE_URL,
    typeOrmUrl: 'url' in options ? options.url : undefined,
    typeOrmUsername: 'username' in options ? options.username : undefined,
    typeOrmExtra: 'extra' in options ? options.extra : undefined,
    pgUserEnvironmentConfigured: Boolean(env.PGUSER),
    pgOptionsEnvironmentConfigured: Boolean(env.PGOPTIONS),
    databaseUserEnvironmentConfigured: Boolean(env.DATABASE_USER),
  });

  console.info(
    JSON.stringify(
      createStagingDatabaseIdentityDiagnostic(
        identity,
        connection.effectiveTypeOrmUsername,
      ),
    ),
  );

  const diagnostics = inspectStagingDatabaseIdentity(queryResult);
  if (!diagnostics.valid) {
    console.error(
      JSON.stringify({
        event: 'staging_database_identity_mismatch',
        connection: {
          effectiveTypeOrmUsername: connection.effectiveTypeOrmUsername,
          databaseUrlMatchesTypeOrmUrl: connection.databaseUrlMatchesTypeOrmUrl,
        },
        identity: {
          valid: diagnostics.valid,
          queryResultShape: diagnostics.queryResultShape,
          returnedRowCount: diagnostics.returnedRowCount,
          returnedFields: diagnostics.returnedFields,
          searchPath: diagnostics.searchPath,
          mismatches: diagnostics.mismatches,
        },
      }),
    );
    throw new Error(
      'Connected database identity or schema does not match the approved staging target.',
    );
  }

  console.info(
    `Verified staging database ${STAGING_DATABASE_NAME}, schema ${STAGING_DATABASE_SCHEMA}, session user ${STAGING_DATABASE_USER}, effective role ${STAGING_DATABASE_EFFECTIVE_ROLE}.`,
  );
}

export async function runStagingMigrations(
  dataSource: DataSource = AppDataSource,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  validateStagingMigrationTarget(env);
  await dataSource.initialize();
  try {
    await assertStagingDatabaseIdentity(dataSource, env);
    const appliedMigrations = await dataSource.runMigrations({
      transaction: 'all',
    });
    if (await dataSource.showMigrations()) {
      throw new Error('Pending TypeORM migrations remain after execution.');
    }
    console.info(
      `Staging migration check complete; applied ${appliedMigrations.length} migration(s).`,
    );
  } finally {
    await dataSource.destroy();
  }
}

if (require.main === module) {
  runStagingMigrations().catch((error: unknown) => {
    console.error(
      'Staging migration failed; application startup is blocked:',
      formatSafeStartupError(error),
    );
    process.exitCode = 1;
  });
}
