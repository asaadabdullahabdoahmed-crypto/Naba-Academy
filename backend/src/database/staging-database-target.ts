export const STAGING_DATABASE_NAME = 'naba_academy_staging';
export const STAGING_DATABASE_USER = 'naba_staging_v2';
export const STAGING_DATABASE_EFFECTIVE_ROLE = 'naba_staging';
export const STAGING_DATABASE_HOSTNAME = 'dpg-dcbslfkipgvc7385qqr0-a';
export const STAGING_DATABASE_SCHEMA = 'public';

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

export type StagingTypeOrmUsernameDiagnostics = {
  databaseUrlUsername: string | null;
  typeOrmUrlUsername: string | null;
  typeOrmExplicitUsername: string | null;
  typeOrmExtraUser: string | null;
  effectiveTypeOrmUsername: string | null;
  databaseUrlMatchesTypeOrmUrl: boolean;
  pgUserEnvironmentConfigured: boolean;
  pgOptionsEnvironmentConfigured: boolean;
  databaseUserEnvironmentConfigured: boolean;
  postgresOptionsParameterConfigured: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeIdentityValue(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return null;
  return `<${typeof value}>`;
}

function parseDatabaseUrlUsername(databaseUrl: unknown): string | null {
  if (typeof databaseUrl !== 'string') return null;
  try {
    return decodeURIComponent(new URL(databaseUrl).username);
  } catch {
    return null;
  }
}

export function inspectStagingTypeOrmUsernameConfiguration(config: {
  environmentDatabaseUrl?: unknown;
  typeOrmUrl?: unknown;
  typeOrmUsername?: unknown;
  typeOrmExtra?: unknown;
  pgUserEnvironmentConfigured: boolean;
  pgOptionsEnvironmentConfigured: boolean;
  databaseUserEnvironmentConfigured: boolean;
}): StagingTypeOrmUsernameDiagnostics {
  const databaseUrlUsername = parseDatabaseUrlUsername(config.environmentDatabaseUrl);
  const typeOrmUrlUsername = parseDatabaseUrlUsername(config.typeOrmUrl);
  const typeOrmExplicitUsername = safeIdentityValue(config.typeOrmUsername);
  const typeOrmExtraUser = isRecord(config.typeOrmExtra)
    ? safeIdentityValue(config.typeOrmExtra.user)
    : null;
  const effectiveTypeOrmUsername =
    typeOrmUrlUsername ?? typeOrmExtraUser ?? typeOrmExplicitUsername;
  let postgresOptionsParameterConfigured = false;
  if (typeof config.typeOrmUrl === 'string') {
    try {
      postgresOptionsParameterConfigured = new URL(config.typeOrmUrl).searchParams.has(
        'options',
      );
    } catch {
      postgresOptionsParameterConfigured = false;
    }
  }

  return {
    databaseUrlUsername,
    typeOrmUrlUsername,
    typeOrmExplicitUsername,
    typeOrmExtraUser,
    effectiveTypeOrmUsername,
    databaseUrlMatchesTypeOrmUrl:
      databaseUrlUsername !== null && databaseUrlUsername === typeOrmUrlUsername,
    pgUserEnvironmentConfigured: config.pgUserEnvironmentConfigured,
    pgOptionsEnvironmentConfigured: config.pgOptionsEnvironmentConfigured,
    databaseUserEnvironmentConfigured: config.databaseUserEnvironmentConfigured,
    postgresOptionsParameterConfigured,
  };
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
      ['current_database', STAGING_DATABASE_NAME],
      ['database_user', STAGING_DATABASE_EFFECTIVE_ROLE],
      ['current_user', STAGING_DATABASE_EFFECTIVE_ROLE],
      ['session_user_name', STAGING_DATABASE_USER],
      ['session_user', STAGING_DATABASE_USER],
      ['schema_name', STAGING_DATABASE_SCHEMA],
      ['current_schema', STAGING_DATABASE_SCHEMA],
    ] as const;

    for (const [field, expected] of expectedFields) {
      const actual = safeIdentityValue(identity[field]);
      if (actual !== expected) {
        mismatches.push({ field, expected, actual });
      }
    }

    if (identity.role_setting !== STAGING_DATABASE_EFFECTIVE_ROLE) {
      mismatches.push({
        field: 'role_setting',
        expected: STAGING_DATABASE_EFFECTIVE_ROLE,
        actual: safeIdentityValue(identity.role_setting),
      });
    }
    if (identity.session_user_can_assume_effective_role !== true) {
      mismatches.push({
        field: 'session_user_can_assume_effective_role',
        expected: 'true',
        actual: safeIdentityValue(identity.session_user_can_assume_effective_role),
      });
    }
    if (identity.session_user_is_member_of_effective_role !== true) {
      mismatches.push({
        field: 'session_user_is_member_of_effective_role',
        expected: 'true',
        actual: safeIdentityValue(identity.session_user_is_member_of_effective_role),
      });
    }

    const memberships = Array.isArray(identity.role_memberships)
      ? identity.role_memberships.filter(isRecord)
      : [];
    const exactMembership = memberships.some(
      (membership) =>
        membership.member === STAGING_DATABASE_USER &&
        membership.role === STAGING_DATABASE_EFFECTIVE_ROLE &&
        membership.set_option === true,
    );
    if (!exactMembership) {
      mismatches.push({
        field: 'role_membership',
        expected: `${STAGING_DATABASE_USER} -> ${STAGING_DATABASE_EFFECTIVE_ROLE} with set_option=true`,
        actual: JSON.stringify(memberships),
      });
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
