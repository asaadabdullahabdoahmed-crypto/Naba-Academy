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

type IdentityMismatch = {
  field: string;
  expected: string;
  actual: string | null;
};

export type StagingDatabaseIdentityDiagnostics = {
  valid: boolean;
  queryResultShape: string;
  returnedRowCount: number | null;
  returnedFields: string[];
  searchPath: string | null;
  mismatches: IdentityMismatch[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeIdentityValue(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return null;
  return `<${typeof value}>`;
}

export function inspectStagingDatabaseIdentity(
  queryResult: unknown,
): StagingDatabaseIdentityDiagnostics {
  const isRows = Array.isArray(queryResult);
  const returnedRowCount = isRows ? queryResult.length : null;
  const identity =
    isRows && queryResult.length > 0 && isRecord(queryResult[0])
      ? queryResult[0]
      : undefined;
  const mismatches: IdentityMismatch[] = [];

  if (!identity) {
    mismatches.push({
      field: 'query_result',
      expected: 'an array containing an identity row',
      actual: isRows ? `array with ${queryResult.length} row(s)` : typeof queryResult,
    });
  } else {
    const expectedFields = [
      ['database_name', STAGING_DATABASE_NAME],
      ['database_user', STAGING_DATABASE_USER],
      ['session_user_name', STAGING_DATABASE_USER],
      ['schema_name', 'public'],
    ] as const;

    for (const [field, expected] of expectedFields) {
      const actual = safeIdentityValue(identity[field]);
      if (actual !== expected) {
        mismatches.push({ field, expected, actual });
      }
    }
  }

  return {
    valid: mismatches.length === 0,
    queryResultShape: isRows ? 'rows' : typeof queryResult,
    returnedRowCount,
    returnedFields: identity ? Object.keys(identity) : [],
    searchPath: safeIdentityValue(identity?.search_path),
    mismatches,
  };
}
