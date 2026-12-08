import { AppDataSource } from './data-source';

const STAGING_DATABASE = 'naba_academy_staging';
const STAGING_DATABASE_USER = 'naba_staging';

export function validateStagingMigrationTarget(env: {
  NODE_ENV?: string;
  DATABASE_URL?: string;
}): void {
  if (env.NODE_ENV !== 'staging' || !env.DATABASE_URL) {
    throw new Error('Staging migrations require NODE_ENV=staging and DATABASE_URL.');
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(env.DATABASE_URL);
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL URL.');
  }

  if (
    !['postgres:', 'postgresql:'].includes(databaseUrl.protocol) ||
    !databaseUrl.hostname.endsWith('.render.com') ||
    decodeURIComponent(databaseUrl.pathname.slice(1)) !== STAGING_DATABASE ||
    decodeURIComponent(databaseUrl.username) !== STAGING_DATABASE_USER
  ) {
    throw new Error('DATABASE_URL does not identify the approved Render staging database.');
  }
}

async function assertDatabaseIdentity(): Promise<void> {
  const [identity] = await AppDataSource.query(
    `SELECT current_database() AS database_name,
            current_user AS database_user,
            current_schema() AS schema_name`,
  );
  if (
    identity?.database_name !== STAGING_DATABASE ||
    identity?.database_user !== STAGING_DATABASE_USER ||
    identity?.schema_name !== 'public'
  ) {
    throw new Error(
      'Connected database identity or schema does not match the approved staging target.',
    );
  }
  console.info(`Verified staging database ${STAGING_DATABASE}, schema public.`);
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
