import { AppDataSource } from './data-source';
import {
  assertStagingDatabaseIdentity,
  validateStagingMigrationTarget,
} from './run-staging-migrations';
import { DataSource } from 'typeorm';

type ScalarRow = Record<string, unknown>;

export async function runStagingPreflight(
  env: NodeJS.ProcessEnv = process.env,
  dataSource: DataSource = AppDataSource,
): Promise<void> {
  validateStagingMigrationTarget(env);
  await dataSource.initialize();
  const queryRunner = dataSource.createQueryRunner();
  let connected = false;
  try {
    await queryRunner.connect();
    connected = true;
    await queryRunner.startTransaction();
    await queryRunner.query('SET TRANSACTION READ ONLY');
    await assertStagingDatabaseIdentity(
      {
        options: dataSource.options,
        query: queryRunner.query.bind(queryRunner),
      },
      env,
    );

    const tableCount = await queryRunner.query(
      `SELECT count(*)::text AS count
       FROM pg_tables
       WHERE schemaname = 'public'`,
    ) as ScalarRow[];
    const migrationTable = await queryRunner.query(
      `SELECT to_regclass('public.typeorm_migrations')::text AS relation`,
    ) as ScalarRow[];
    const migrations = migrationTable[0]?.relation
      ? await queryRunner.query(
          `SELECT timestamp::text AS timestamp, name
           FROM typeorm_migrations
           ORDER BY timestamp`,
        ) as ScalarRow[]
      : [];
    const permissionTable = await queryRunner.query(
      `SELECT to_regclass('public.permissions')::text AS relation`,
    ) as ScalarRow[];
    const permissions = permissionTable[0]?.relation
      ? await queryRunner.query(
          `SELECT count(*)::text AS count FROM permissions`,
        ) as ScalarRow[]
      : [];
    const grantTable = await queryRunner.query(
      `SELECT to_regclass('public.role_permissions')::text AS relation`,
    ) as ScalarRow[];
    const grants = grantTable[0]?.relation
      ? await queryRunner.query(
          `SELECT count(*)::text AS count FROM role_permissions`,
        ) as ScalarRow[]
      : [];
    const roleTable = await queryRunner.query(
      `SELECT to_regclass('public.roles')::text AS relation`,
    ) as ScalarRow[];
    const roleGrants =
      grantTable[0]?.relation && permissionTable[0]?.relation && roleTable[0]?.relation
        ? await queryRunner.query(
            `SELECT roles.code AS role_code, permissions.code AS permission_code
             FROM role_permissions
             JOIN roles ON roles.id = role_permissions.role_id
             JOIN permissions ON permissions.id = role_permissions.permission_id
             ORDER BY roles.code, permissions.code`,
          ) as ScalarRow[]
        : [];
    const migration179378Applied = migrations.some(
      (row) => row.timestamp === '1793780000000' ||
        row.name === 'AddAdministrativePersistence1793780000000',
    );

    console.info(JSON.stringify({
      event: 'staging_read_only_preflight',
      publicTableCount: Number(tableCount[0]?.count ?? 0),
      migrationCount: migrations.length,
      migrations: migrations.map((row) => ({
        timestamp: row.timestamp,
        name: row.name,
      })),
      permissionDefinitionCount: Number(permissions[0]?.count ?? 0),
      roleGrantCount: Number(grants[0]?.count ?? 0),
      roleGrants: roleGrants.map((grant) => ({
        role: grant.role_code,
        permission: grant.permission_code,
      })),
      migration179378Applied,
      mutations: false,
    }));
  } finally {
    try {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
    } finally {
      try {
        if (connected) {
          await queryRunner.release();
        }
      } finally {
        await dataSource.destroy();
      }
    }
  }
}

if (require.main === module) {
  runStagingPreflight().catch((error: unknown) => {
    console.error('Staging read-only preflight failed:', error);
    process.exitCode = 1;
  });
}
