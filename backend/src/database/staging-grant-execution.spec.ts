import { AppDataSource } from './data-source';
import {
  runStagingGrantDryRun,
} from './staging-grant-provisioner';
import {
  STAGING_APPROVED_GRANTS,
} from './staging-approved-grants';
import {
  collectStagingPreflightDiagnostics,
} from './staging-preflight';
import {
  assertStagingDatabaseIdentity,
} from './run-staging-migrations';

jest.mock('./data-source', () => ({
  AppDataSource: {
    initialize: jest.fn(),
    createQueryRunner: jest.fn(),
    destroy: jest.fn(),
    options: {},
  },
}));

jest.mock('./run-staging-migrations', () => ({
  validateStagingMigrationTarget: jest.fn(),
  assertStagingDatabaseIdentity: jest.fn(),
}));

jest.mock('./staging-read-only-transaction', () => ({
  runStagingReadOnlyTransaction: jest.fn(
    async (_runner: unknown, work: () => Promise<void>) => {
      await work();
    },
  ),
}));

jest.mock('./staging-preflight', () => ({
  collectStagingPreflightDiagnostics: jest.fn(),
}));

const ds = AppDataSource as unknown as {
  initialize: jest.Mock;
  createQueryRunner: jest.Mock;
  destroy: jest.Mock;
};

const runner = {
  connect: jest.fn(),
  query: jest.fn(),
  release: jest.fn(),
};

const originalEnv = process.env;

const report = {
  migrationCount: 15,
  pendingMigrationCount: 0,
  migration179378Applied: true,
  userCount: 9,
  permissionDefinitionCount: 23,
  roleGrantCount: 0,
  mutations: false,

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

describe('Staging grant dry-run execution', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    process.env = {
      ...originalEnv,
      ACADEMIC_CATALOG_READS_ENABLED: 'false',
      ACADEMIC_OPERATIONS_ENABLED: 'false',
      ASSESSMENTS_ENABLED: 'false',
      ACADEMIC_WORKFLOWS_ENABLED: 'false',
      COMPLETE_ACADEMIC_ENABLED: 'false',
    };

    ds.createQueryRunner.mockReturnValue(runner);

    runner.query.mockReset();
    runner.query
      .mockResolvedValue([{ id: 'fixture' }])
      .mockResolvedValueOnce([{ count: 0 }]);

    (collectStagingPreflightDiagnostics as jest.Mock)
      .mockResolvedValue(report);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  test('validates all 28 grants without write queries', async () => {
    await runStagingGrantDryRun();

    expect(assertStagingDatabaseIdentity)
      .toHaveBeenCalledTimes(1);

    expect(runner.query).toHaveBeenCalledTimes(29);

    for (const grant of STAGING_APPROVED_GRANTS.grants) {
      expect(runner.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [grant.roleCode, grant.permissionCode],
      );
    }

    for (const [sql] of runner.query.mock.calls) {
      expect(sql.trim()).toMatch(/^SELECT\b/i);
    }

    expect(runner.release).toHaveBeenCalledTimes(1);
    expect(ds.destroy).toHaveBeenCalledTimes(1);
  });

  test('rejects unexpected existing grants', async () => {
    runner.query.mockReset();
    runner.query.mockResolvedValueOnce([{ count: 1 }]);

    await expect(runStagingGrantDryRun())
      .rejects.toThrow();

    expect(runner.release).toHaveBeenCalledTimes(1);
    expect(ds.destroy).toHaveBeenCalledTimes(1);
  });

  test('rejects missing grant prerequisites', async () => {
    runner.query.mockReset();
    runner.query
      .mockResolvedValueOnce([{ count: 0 }])
      .mockResolvedValue([]);

    await expect(runStagingGrantDryRun())
      .rejects.toThrow();

    expect(runner.release).toHaveBeenCalledTimes(1);
    expect(ds.destroy).toHaveBeenCalledTimes(1);
  });

  test('rejects invalid preflight before grant queries', async () => {
    (collectStagingPreflightDiagnostics as jest.Mock)
      .mockResolvedValue({
        ...report,
        userCount: 8,
      });

    await expect(runStagingGrantDryRun())
      .rejects.toThrow();

    expect(runner.query).not.toHaveBeenCalled();
    expect(runner.release).toHaveBeenCalledTimes(1);
    expect(ds.destroy).toHaveBeenCalledTimes(1);
  });
});
