import {
  validateGrantConfiguration,
  assertGrantPreflight,
} from './staging-grant-provisioner';

import {
  validateStagingMigrationTarget,
} from './run-staging-migrations';

jest.mock('./run-staging-migrations', () => ({
  validateStagingMigrationTarget: jest.fn(),
  assertStagingDatabaseIdentity: jest.fn(),
}));

jest.mock('./data-source', () => ({
  AppDataSource: {},
}));

jest.mock('./staging-preflight', () => ({
  collectStagingPreflightDiagnostics: jest.fn(),
}));

const flags = {
  ACADEMIC_CATALOG_READS_ENABLED: 'false',
  ACADEMIC_OPERATIONS_ENABLED: 'false',
  ASSESSMENTS_ENABLED: 'false',
  ACADEMIC_WORKFLOWS_ENABLED: 'false',
  COMPLETE_ACADEMIC_ENABLED: 'false',
};

const validReport = () => ({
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
});

describe('Staging grant configuration', () => {
  test('accepts the approved matrix', () => {
    expect(() =>
      validateGrantConfiguration(flags),
    ).not.toThrow();

    expect(validateStagingMigrationTarget)
      .toHaveBeenCalledWith(flags);
  });

  test.each(Object.keys(flags))(
    'rejects enabled flag %s',
    (flag) => {
      expect(() =>
        validateGrantConfiguration({
          ...flags,
          [flag]: 'true',
        }),
      ).toThrow();
    },
  );

  test('rejects missing feature flags', () => {
    expect(() =>
      validateGrantConfiguration({}),
    ).toThrow();
  });
});

describe('Staging grant preflight', () => {
  test('accepts valid preflight report', () => {
    expect(() =>
      assertGrantPreflight(validReport()),
    ).not.toThrow();
  });

  test.each([
    ['migrationCount', 14],
    ['pendingMigrationCount', 1],
    ['migration179378Applied', false],
    ['userCount', 8],
    ['permissionDefinitionCount', 22],
    ['roleGrantCount', 1],
    ['mutations', true],
  ])('rejects invalid %s', (key, value) => {
    expect(() =>
      assertGrantPreflight({
        ...validReport(),
        [String(key)]: value,
      }),
    ).toThrow();
  });

  test('rejects revoked assignments', () => {
    const report = validReport();
    report.userRoleAssignments.revoked = 1;

    expect(() =>
      assertGrantPreflight(report),
    ).toThrow();
  });

  test('rejects missing accounts', () => {
    const report = validReport();
    report.plannedSyntheticAccounts.missingCount = 1;

    expect(() =>
      assertGrantPreflight(report),
    ).toThrow();
  });

  test('rejects unexpected global assignments', () => {
    const report = validReport();

    report
      .unexpectedGlobalDepartmentHeadOrInstructorAssignments
      .total = 1;

    expect(() =>
      assertGrantPreflight(report),
    ).toThrow();
  });

  test('rejects unready initializer', () => {
    const report = validReport();
    report.accountInitializer.ready = false;

    expect(() =>
      assertGrantPreflight(report),
    ).toThrow();
  });
});
