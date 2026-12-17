import { collectStagingPreflightDiagnostics } from "./staging-preflight";
import { createHash } from "node:crypto";
import { AppDataSource } from "./data-source";
import {
  assertStagingDatabaseIdentity,
  validateStagingMigrationTarget,
} from "./run-staging-migrations";
import { runStagingReadOnlyTransaction } from "./staging-read-only-transaction";
import {
  STAGING_APPROVED_GRANTS,
  STAGING_APPROVED_GRANTS_SHA256,
} from "./staging-approved-grants";

export function validateGrantConfiguration(
  env: NodeJS.ProcessEnv,
): void {
  validateStagingMigrationTarget(env);

  const flags = [
    "ACADEMIC_CATALOG_READS_ENABLED",
    "ACADEMIC_OPERATIONS_ENABLED",
    "ASSESSMENTS_ENABLED",
    "ACADEMIC_WORKFLOWS_ENABLED",
    "COMPLETE_ACADEMIC_ENABLED",
  ];

  if (flags.some((flag) => env[flag] !== "false")) {
    throw new Error("Academic flags must be explicitly disabled.");
  }

  const hash = createHash("sha256")
    .update(JSON.stringify(STAGING_APPROVED_GRANTS, null, 2) + "\n")
    .digest("hex");

  if (
    hash !== STAGING_APPROVED_GRANTS_SHA256 ||
    hash !== "b151d9513c383e76aa92d0dd1586f79c5b375d6c82be23ce1dfa1c8a06b3da2a" ||
    STAGING_APPROVED_GRANTS.grants.length !== 28
  ) {
    throw new Error("Approved matrix integrity check failed.");
  }
}

export function assertGrantPreflight(
  report: Record<string, unknown>,
): void {
  const expected = {
    migrationCount: 15,
    pendingMigrationCount: 0,
    migration179378Applied: true,
    userCount: 9,
    permissionDefinitionCount: 23,
    roleGrantCount: 0,
    mutations: false,
  };

  for (const [key, value] of Object.entries(expected)) {
    if (report[key] !== value) {
      throw new Error(`Grant preflight failed: ${key}`);
    }
  }

  const groups = {
    userRoleAssignments: {
      total: 9,
      active: 9,
      inactive: 0,
      revoked: 0,
      futureDated: 0,
    },
    plannedSyntheticAccounts: {
      plannedCount: 9,
      existingCount: 9,
      missingCount: 0,
      inactiveOrUnverifiedCount: 0,
      missingRoleAssignmentAccountCount: 0,
      conflictingAccountCount: 0,
      conflictingAssignmentCount: 0,
    },
    unexpectedGlobalDepartmentHeadOrInstructorAssignments: {
      total: 0,
    },
    accountInitializer: {
      ready: true,
    },
  };

  for (const [group, fields] of Object.entries(groups)) {
    const actual = report[group];

    if (!actual || typeof actual !== "object") {
      throw new Error(`Missing preflight group: ${group}`);
    }

    for (const [key, value] of Object.entries(fields)) {
      if ((actual as Record<string, unknown>)[key] !== value) {
        throw new Error(`Grant preflight failed: ${group}.${key}`);
      }
    }
  }
}

export async function runStagingGrantDryRun(): Promise<void> {
  validateGrantConfiguration(process.env);

  await AppDataSource.initialize();

  try {
    const runner = AppDataSource.createQueryRunner();

    try {
      await runner.connect();

      await runStagingReadOnlyTransaction(runner, async () => {
        await assertStagingDatabaseIdentity(
          {
            options: AppDataSource.options,
            query: runner.query.bind(runner),
          },
          process.env,
        );

        const report = await collectStagingPreflightDiagnostics(
          runner,
          process.env,
          AppDataSource,
        );

        assertGrantPreflight(report);

        const existing = await runner.query(
          "SELECT count(*)::int AS count FROM public.role_permissions",
        );

        if (existing[0]?.count !== 0) {
          throw new Error("Unexpected existing role grants.");
        }

        for (const grant of STAGING_APPROVED_GRANTS.grants) {
          const rows = await runner.query(
            `SELECT r.id FROM public.roles r
             CROSS JOIN public.permissions p
             WHERE r.code = $1 AND p.code = $2`,
            [grant.roleCode, grant.permissionCode],
          );

          if (rows.length !== 1) {
            throw new Error("Grant prerequisite missing or ambiguous.");
          }
        }
      });

      console.info(JSON.stringify({
        event: "staging_grant_dry_run",
        validatedGrants: 28,
        existingGrants: 0,
        mutations: false,
        readOnlyTransactionRolledBack: true,
      }));
    } finally {
      await runner.release();
    }
  } finally {
    await AppDataSource.destroy();
  }
}
