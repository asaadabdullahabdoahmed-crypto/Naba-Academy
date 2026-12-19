import { DataSource } from 'typeorm';
import {
  inspectStagingDatabaseIdentity,
  validateStagingDatabaseUrl,
} from './staging-database-target';
import {
  assertStagingDatabaseIdentity,
  STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY,
  validateStagingMigrationTarget,
} from './run-staging-migrations';

const validUrl =
  'postgresql://naba_staging_v2:secret@dpg-dcbslfkipgvc7385qqr0-a:5432/naba_academy_staging';

const validIdentity = {
  database_name: 'naba_academy_staging',
  current_database: 'naba_academy_staging',
  database_user: 'naba_staging',
  current_user: 'naba_staging',
  session_user_name: 'naba_staging_v2',
  session_user: 'naba_staging_v2',
  schema_name: 'public',
  current_schema: 'public',
  role_setting: 'naba_staging',
  search_path: '"$user", public',
  server_version_num: '160016',
  session_user_can_assume_effective_role: true,
  session_user_is_member_of_effective_role: true,
  role_memberships: [
    {
      member: 'naba_staging_v2',
      role: 'naba_staging',
      set_option: true,
    },
  ],
};

describe('staging database identity guard', () => {
  it('accepts the exact approved session/effective-role mapping', () => {
    expect(inspectStagingDatabaseIdentity([validIdentity])).toMatchObject({
      valid: true,
      returnedRowCount: 1,
      mismatches: [],
    });
  });

  it('rejects production and wrong host/database targets', () => {
    expect(() => validateStagingDatabaseUrl(validUrl)).not.toThrow();
    expect(() =>
      validateStagingDatabaseUrl(
        'postgresql://naba_staging_v2:secret@ep-production.example.neon.tech/neondb',
      ),
    ).toThrow('approved Render staging hostname');
    expect(() =>
      validateStagingDatabaseUrl(
        'postgresql://naba_staging_v2:secret@dpg-dcbslfkipgvc7385qqr0-a/naba_academy_production',
      ),
    ).toThrow('naba_academy_staging');
  });

  it('requires staging mode and the approved database URL', () => {
    expect(() =>
      validateStagingMigrationTarget({
        NODE_ENV: 'production',
        DATABASE_URL: validUrl,
      }),
    ).toThrow('Staging migrations require');
    expect(() =>
      validateStagingMigrationTarget({
        NODE_ENV: 'staging',
        DATABASE_URL: validUrl,
      }),
    ).not.toThrow();
  });

  it.each([
    ['database_name', 'naba_academy_production'],
    ['current_database', 'naba_academy_production'],
    ['session_user_name', 'naba_staging'],
    ['session_user', 'naba_other'],
    ['database_user', 'unexpected_effective_role'],
    ['current_user', 'unexpected_effective_role'],
    ['role_setting', 'unexpected_effective_role'],
    ['schema_name', 'private'],
    ['current_schema', 'other_schema'],
  ])('rejects incorrect or unexpected identity field %s', (field, actual) => {
    const diagnostics = inspectStagingDatabaseIdentity([
      { ...validIdentity, [field]: actual },
    ]);
    expect(diagnostics.valid).toBe(false);
    expect(diagnostics.mismatches).toContainEqual(
      expect.objectContaining({ field, actual }),
    );
  });

  it('rejects missing role authorization and arbitrary membership', () => {
    const missingAuthorization = inspectStagingDatabaseIdentity([
      {
        ...validIdentity,
        session_user_can_assume_effective_role: false,
        session_user_is_member_of_effective_role: false,
      },
    ]);
    expect(missingAuthorization.valid).toBe(false);

    const arbitraryMembership = inspectStagingDatabaseIdentity([
      {
        ...validIdentity,
        role_memberships: [
          {
            member: 'naba_staging_v2',
            role: 'another_role',
            set_option: true,
          },
        ],
      },
    ]);
    expect(arbitraryMembership.valid).toBe(false);
  });

  it('rejects membership when SET is not authorized', () => {
    const diagnostics = inspectStagingDatabaseIdentity([
      {
        ...validIdentity,
        role_memberships: [
          {
            member: 'naba_staging_v2',
            role: 'naba_staging',
            set_option: false,
          },
        ],
      },
    ]);
    expect(diagnostics.valid).toBe(false);
  });

  it('uses a read-only diagnostic and fails before migrations', async () => {
    expect(STAGING_DATABASE_IDENTITY_DIAGNOSTIC_QUERY).not.toMatch(
      /\b(INSERT|UPDATE|DELETE|ALTER|CREATE|DROP)\b/i,
    );

    const dataSource = new DataSource({
      type: 'postgres',
      url: validUrl,
    });
    jest.spyOn(dataSource, 'query').mockResolvedValue([
      { ...validIdentity, current_user: 'unexpected_effective_role', database_user: 'unexpected_effective_role' },
    ]);
    jest.spyOn(dataSource, 'initialize').mockResolvedValue(dataSource);
    const runMigrations = jest
      .spyOn(dataSource, 'runMigrations')
      .mockResolvedValue([]);
    jest.spyOn(dataSource, 'destroy').mockResolvedValue(undefined);

    await expect(
      assertStagingDatabaseIdentity(dataSource, {
        NODE_ENV: 'staging',
        DATABASE_URL: validUrl,
      }),
    ).rejects.toThrow(
      'Connected database identity or schema does not match the approved staging target.',
    );
    expect(runMigrations).not.toHaveBeenCalled();
  });
});
