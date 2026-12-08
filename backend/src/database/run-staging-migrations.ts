import { AppDataSource } from './data-source';
import {
  inspectStagingDatabaseIdentity,
  inspectStagingTypeOrmUsernameConfiguration,
  STAGING_DATABASE_NAME,
  STAGING_DATABASE_USER,
  validateStagingDatabaseUrl,
} from './staging-database-target';

export function validateStagingMigrationTarget(env: {
  NODE_ENV?: string;
  DATABASE_URL?: string;
}): void {
  if (env.NODE_ENV !== 'staging' || !env.DATABASE_URL) {
    throw new Error('Staging migrations require NODE_ENV=staging and DATABASE_URL.');
  }

  validateStagingDatabaseUrl(env.DATABASE_URL);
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
      'Connected database identity or schema does not match the approved staging target.',
    );
  }
  console.info(
    `Verified staging database ${STAGING_DATABASE_NAME}, schema public, user ${STAGING_DATABASE_USER}.`,
  );
}

async function runStagingMigrations(): Promise<void> {
  validateStagingMigrationTarget(process.env);
  await AppDataSource.initialize();
  try {
    await assertDatabaseIdentity();
    const appliedMigrations = await AppDataSource.runMigrations({
      transaction: 'all',
    });
    if (await AppDataSource.showMigrations()) {
      throw new Error('Pending TypeORM migrations remain after execution.');
    }
    console.info(
      `Staging migration check complete; applied ${appliedMigrations.length} migration(s).`,
    );
  } finally {
    await AppDataSource.destroy();
  }
}

if (require.main === module) {
  runStagingMigrations().catch((error: unknown) => {
    console.error('Staging migration failed; application startup is blocked:', error);
    process.exitCode = 1;
  });
}
