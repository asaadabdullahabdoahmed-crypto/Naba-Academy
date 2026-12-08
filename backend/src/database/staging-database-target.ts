export const STAGING_DATABASE_NAME = 'naba_academy_staging';
export const STAGING_DATABASE_USER = 'naba_staging_v2';
export const STAGING_DATABASE_HOSTNAME = 'dpg-dcbslfkipgvc7385qqr0-a';

export function validateStagingDatabaseUrl(databaseUrlValue: string): void {
  let databaseUrl: URL;
  try {
    databaseUrl = new URL(databaseUrlValue);
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL URL.');
  }

  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) {
    throw new Error('DATABASE_URL must use PostgreSQL.');
  }
  if (databaseUrl.hostname !== STAGING_DATABASE_HOSTNAME) {
    throw new Error('DATABASE_URL must target the approved Render staging hostname.');
  }
  if (databaseUrl.port && databaseUrl.port !== '5432') {
    throw new Error('DATABASE_URL must use staging PostgreSQL port 5432.');
  }

  let databaseName: string;
  let databaseUser: string;
  try {
    databaseName = decodeURIComponent(databaseUrl.pathname.slice(1));
    databaseUser = decodeURIComponent(databaseUrl.username);
  } catch {
    throw new Error('DATABASE_URL contains invalid encoded identity components.');
  }

  if (databaseName !== STAGING_DATABASE_NAME) {
    throw new Error(`DATABASE_URL must target database "${STAGING_DATABASE_NAME}".`);
  }
  if (databaseUser !== STAGING_DATABASE_USER) {
    throw new Error(`DATABASE_URL must use database user "${STAGING_DATABASE_USER}".`);
  }
}

export function isApprovedStagingDatabaseIdentity(identity: {
  database_name?: unknown;
  database_user?: unknown;
  schema_name?: unknown;
}): boolean {
  return (
    identity.database_name === STAGING_DATABASE_NAME &&
    identity.database_user === STAGING_DATABASE_USER &&
    identity.schema_name === 'public'
  );
}
