import { AppDataSource } from './data-source';
import {
  STAGING_DATABASE_NAME,
  validateStagingDatabaseUrl,
} from './staging-database-target';
import { assertStagingDatabaseIdentity } from './run-staging-migrations';
import { DataSource, EntityManager, QueryRunner } from 'typeorm';
import { runStagingReadOnlyTransaction } from './staging-read-only-transaction';
import { formatSafeStartupError } from './safe-startup-error';
import {
  classifyStagingRoleAssignment,
  STAGING_DEPARTMENT_IDS,
  STAGING_ROLE_ASSIGNMENT_PLAN,
  StagingRoleAssignmentState,
} from './staging-role-assignment-policy';

const APPLY_CONFIRMATION = `${STAGING_DATABASE_NAME}:fixtures`;
const FIXTURE_AUDIT_ID = '17938000-0000-4000-8000-000000000001';

const IDS = {
  college: '17938000-0000-4000-8000-000000000002',
  departmentA: STAGING_DEPARTMENT_IDS.departmentA,
  departmentB: STAGING_DEPARTMENT_IDS.departmentB,
  credential: '17938000-0000-4000-8000-000000000005',
  programA: '17938000-0000-4000-8000-000000000006',
  programB: '17938000-0000-4000-8000-000000000007',
  term: '17938000-0000-4000-8000-000000000008',
  courseA: '17938000-0000-4000-8000-000000000009',
  courseB: '17938000-0000-4000-8000-000000000010',
  offeringA: '17938000-0000-4000-8000-000000000011',
  offeringB: '17938000-0000-4000-8000-000000000012',
  sectionA1: '17938000-0000-4000-8000-000000000013',
  sectionA2: '17938000-0000-4000-8000-000000000014',
  sectionB1: '17938000-0000-4000-8000-000000000015',
  sectionB2: '17938000-0000-4000-8000-000000000016',
} as const;

const REQUIRED_USERS = [
  'admin@naba.test',
  'student@naba.test',
  'instructor@naba.test',
  'proctor@naba.test',
  'department-head-b@naba.test',
  'instructor-b@naba.test',
  'student-b@naba.test',
  'student-a-unenrolled@naba.test',
  'student-b-unenrolled@naba.test',
] as const;

type FixtureUsers = Record<(typeof REQUIRED_USERS)[number], string>;

export function getStagingFixtureApplyMode(args: string[]): boolean {
  if (args.length === 0) return false;
  if (args.length === 1 && args[0] === '--apply') return true;
  throw new Error('Usage: npm run staging:initialize-fixtures [-- --apply]');
}

export function validateStagingFixtureTarget(
  env: NodeJS.ProcessEnv,
  apply: boolean,
): void {
  if (env.NODE_ENV !== 'staging') {
    throw new Error('NODE_ENV must be exactly "staging".');
  }
  if (env.STAGING_DATABASE_CONFIRMATION !== STAGING_DATABASE_NAME) {
    throw new Error(
      `Set STAGING_DATABASE_CONFIRMATION=${STAGING_DATABASE_NAME} to confirm the target.`,
    );
  }
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  validateStagingDatabaseUrl(env.DATABASE_URL);
  if (
    apply &&
    env.STAGING_FIXTURE_CONFIRMATION !== APPLY_CONFIRMATION
  ) {
    throw new Error(
      `Set STAGING_FIXTURE_CONFIRMATION=${APPLY_CONFIRMATION} to authorize fixture provisioning.`,
    );
  }
}

async function assertDatabaseIdentity(
  queryRunner: QueryRunner,
): Promise<void> {
  await assertStagingDatabaseIdentity(
    { options: AppDataSource.options, query: queryRunner.query.bind(queryRunner) },
    process.env,
  );
}

async function loadFixtureUsers(
  query: Pick<EntityManager, 'query'>,
  lockRows = false,
): Promise<FixtureUsers> {
  const rows: Array<{
    normalized_email: string;
    id: string;
    account_status: string;
    email_verified_at: Date | null;
  }> = await query.query(
    `SELECT normalized_email, id, account_status, email_verified_at
     FROM users
     WHERE normalized_email = ANY($1::varchar[])
     ${lockRows ? 'FOR UPDATE' : ''}`,
    [REQUIRED_USERS],
  );
  const users = new Map(rows.map((row) => [row.normalized_email, row]));
  const missing = REQUIRED_USERS.filter((email) => {
    const user = users.get(email);
    return !user || user.account_status !== 'active' || !user.email_verified_at;
  });
  if (missing.length) {
    throw new Error(
      `Required active, verified staging accounts are missing: ${missing.join(', ')}. Run the separate authentication initializer first.`,
    );
  }
  return Object.fromEntries(
    REQUIRED_USERS.map((email) => [email, users.get(email)!.id]),
  ) as FixtureUsers;
}

async function upsert(
  manager: EntityManager,
  sql: string,
  values: unknown[],
): Promise<void> {
  await manager.query(sql, values);
}

async function verifyStagingRoleAssignments(
  manager: EntityManager,
  users: FixtureUsers,
): Promise<Set<string>> {
  const rows: Array<
    StagingRoleAssignmentState & { user_id: string }
  > = await manager.query(
    `SELECT ura.user_id, r.code, ura.scope_type, ura.scope_id, ura.assigned_at, ura.revoked_at
     FROM user_role_assignments ura
     JOIN roles r ON r.id = ura.role_id
     WHERE ura.user_id = ANY($1::uuid[])
     FOR UPDATE OF ura`,
    [Object.values(users)],
  );
  const emailByUserId = new Map(
    Object.entries(users).map(([email, userId]) => [userId, email]),
  );
  const assignmentsByEmail = new Map<string, StagingRoleAssignmentState[]>();
  for (const row of rows) {
    const email = emailByUserId.get(row.user_id);
    if (!email) continue;
    const assignments = assignmentsByEmail.get(email) ?? [];
    assignments.push(row);
    assignmentsByEmail.set(email, assignments);
  }

  const existing = new Set<string>();
  for (const expected of STAGING_ROLE_ASSIGNMENT_PLAN) {
    const assignments = assignmentsByEmail.get(expected.email) ?? [];
    const status = classifyStagingRoleAssignment(assignments, expected);
    if (status === 'conflict') {
      throw new Error(
        `Conflicting role assignment state for ${expected.email}; existing assignments were preserved for review.`,
      );
    }
    if (status === 'present') {
      existing.add(expected.email);
    } else if (expected.scopeType === 'global') {
      throw new Error(
        `Required global ${expected.roleCode} assignment is missing for ${expected.email}; run the separate authentication initializer first.`,
      );
    }
  }
  return existing;
}

export async function provisionStagingFixtureData(
  manager: EntityManager,
  users: FixtureUsers,
): Promise<void> {
  const adminId = users['admin@naba.test'];
  const existingRoleAssignments = await verifyStagingRoleAssignments(manager, users);

  await upsert(
    manager,
    `INSERT INTO colleges (id, code, name_ar, name_en, status)
     VALUES ($1, 'STAGING-AUTH', 'Staging authorization fixtures', 'Staging authorization fixtures', 'active')
     ON CONFLICT (id) DO UPDATE SET code=EXCLUDED.code, name_ar=EXCLUDED.name_ar, name_en=EXCLUDED.name_en, status='active', deleted_at=NULL`,
    [IDS.college],
  );
  await upsert(
    manager,
    `INSERT INTO departments (id, college_id, code, name_ar, name_en, status)
     VALUES ($1, $2, 'STG-A', 'Staging Department A', 'Staging Department A', 'active')
     ON CONFLICT (id) DO UPDATE SET college_id=EXCLUDED.college_id, code=EXCLUDED.code, name_ar=EXCLUDED.name_ar, name_en=EXCLUDED.name_en, status='active', deleted_at=NULL`,
    [IDS.departmentA, IDS.college],
  );
  await upsert(
    manager,
    `INSERT INTO departments (id, college_id, code, name_ar, name_en, status)
     VALUES ($1, $2, 'STG-B', 'Staging Department B', 'Staging Department B', 'active')
     ON CONFLICT (id) DO UPDATE SET college_id=EXCLUDED.college_id, code=EXCLUDED.code, name_ar=EXCLUDED.name_ar, name_en=EXCLUDED.name_en, status='active', deleted_at=NULL`,
    [IDS.departmentB, IDS.college],
  );
  await upsert(
    manager,
    `INSERT INTO credential_levels (id, code, name_ar, name_en, sort_order, status)
     VALUES ($1, 'STG-UG', 'Staging undergraduate', 'Staging undergraduate', 0, 'active')
     ON CONFLICT (id) DO UPDATE SET code=EXCLUDED.code, name_ar=EXCLUDED.name_ar, name_en=EXCLUDED.name_en, status='active', deleted_at=NULL`,
    [IDS.credential],
  );

  for (const [id, departmentId, code] of [
    [IDS.programA, IDS.departmentA, 'STG-PROGRAM-A'],
    [IDS.programB, IDS.departmentB, 'STG-PROGRAM-B'],
  ]) {
    await upsert(
      manager,
      `INSERT INTO academic_programs (id, department_id, credential_level_id, code, name_ar, name_en, status)
       VALUES ($1, $2, $3, $4, $4, $4, 'active')
       ON CONFLICT (id) DO UPDATE SET department_id=EXCLUDED.department_id, credential_level_id=EXCLUDED.credential_level_id, code=EXCLUDED.code, name_ar=EXCLUDED.name_ar, name_en=EXCLUDED.name_en, status='active', deleted_at=NULL`,
      [id, departmentId, IDS.credential, code],
    );
  }
  await upsert(
    manager,
    `INSERT INTO academic_terms (id, code, name_ar, name_en, starts_on, ends_on, status)
     VALUES ($1, 'STG-TERM', 'Staging test term', 'Staging test term', CURRENT_DATE - 30, CURRENT_DATE + 365, 'active')
     ON CONFLICT (id) DO UPDATE SET code=EXCLUDED.code, name_ar=EXCLUDED.name_ar, name_en=EXCLUDED.name_en, starts_on=EXCLUDED.starts_on, ends_on=EXCLUDED.ends_on, status='active', deleted_at=NULL`,
    [IDS.term],
  );

  for (const [id, departmentId, code] of [
    [IDS.courseA, IDS.departmentA, 'STG-COURSE-A'],
    [IDS.courseB, IDS.departmentB, 'STG-COURSE-B'],
  ]) {
    await upsert(
      manager,
      `INSERT INTO courses (id, department_id, code, name_ar, name_en, status)
       VALUES ($1, $2, $3, $3, $3, 'active')
       ON CONFLICT (id) DO UPDATE SET department_id=EXCLUDED.department_id, code=EXCLUDED.code, name_ar=EXCLUDED.name_ar, name_en=EXCLUDED.name_en, status='active', deleted_at=NULL`,
      [id, departmentId, code],
    );
  }
  for (const [id, courseId, code] of [
    [IDS.offeringA, IDS.courseA, 'STG-OFFERING-A'],
    [IDS.offeringB, IDS.courseB, 'STG-OFFERING-B'],
  ]) {
    await upsert(
      manager,
      `INSERT INTO course_offerings (id, course_id, academic_term_id, code, status)
       VALUES ($1, $2, $3, $4, 'open')
       ON CONFLICT (id) DO UPDATE SET course_id=EXCLUDED.course_id, academic_term_id=EXCLUDED.academic_term_id, code=EXCLUDED.code, status='open', deleted_at=NULL`,
      [id, courseId, IDS.term, code],
    );
  }
  for (const [id, offeringId, code] of [
    [IDS.sectionA1, IDS.offeringA, 'STG-A-01'],
    [IDS.sectionA2, IDS.offeringA, 'STG-A-02'],
    [IDS.sectionB1, IDS.offeringB, 'STG-B-01'],
    [IDS.sectionB2, IDS.offeringB, 'STG-B-02'],
  ]) {
    await upsert(
      manager,
      `INSERT INTO academic_sections (id, course_offering_id, code, capacity, status, enrollment_opens_at, enrollment_closes_at, created_by_user_id, updated_by_user_id)
       VALUES ($1, $2, $3, 30, 'open', now() - interval '1 day', now() + interval '365 days', $4, $4)
       ON CONFLICT (id) DO UPDATE SET course_offering_id=EXCLUDED.course_offering_id, code=EXCLUDED.code, capacity=EXCLUDED.capacity, status='open', enrollment_opens_at=EXCLUDED.enrollment_opens_at, enrollment_closes_at=EXCLUDED.enrollment_closes_at, updated_by_user_id=EXCLUDED.updated_by_user_id`,
      [id, offeringId, code, adminId],
    );
  }

  const usersByEmail: Readonly<Record<string, string>> = users;
  for (const expected of STAGING_ROLE_ASSIGNMENT_PLAN) {
    if (expected.scopeType !== 'department' || existingRoleAssignments.has(expected.email)) {
      continue;
    }
    const userId = usersByEmail[expected.email];
    const roleRows: Array<{ id: string }> = await manager.query(
      'SELECT id FROM roles WHERE code=$1',
      [expected.roleCode],
    );
    if (roleRows.length !== 1) {
      throw new Error(`Required role ${expected.roleCode} is missing or ambiguous.`);
    }
    await manager.query(
      `INSERT INTO user_role_assignments (user_id, role_id, scope_type, scope_id, assigned_by_user_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, roleRows[0].id, expected.scopeType, expected.scopeId, adminId],
    );
  }

  for (const [userId, programId] of [
    [users['student@naba.test'], IDS.programA],
    [users['student-b@naba.test'], IDS.programB],
    [users['student-a-unenrolled@naba.test'], IDS.programA],
    [users['student-b-unenrolled@naba.test'], IDS.programB],
  ]) {
    const current: Array<{ id: string; academic_program_id: string; effective_from: string }> =
      await manager.query(
      `SELECT id, academic_program_id, effective_from FROM student_academic_placements
         WHERE user_id=$1 AND effective_to IS NULL FOR UPDATE`,
        [userId],
      );
    if (
    current.length &&
    (current[0].academic_program_id !== programId ||
      new Date(current[0].effective_from).getTime() >
        new Date().setHours(0, 0, 0, 0))
    ) {
    throw new Error('A fixture student already has a different or future-dated current academic placement; existing placement was preserved.');
    }
    if (!current.length) {
      await upsert(
        manager,
        `INSERT INTO student_academic_placements (id, user_id, academic_program_id, effective_from, created_by_user_id)
         VALUES ($1, $2, $3, CURRENT_DATE, $4)
         ON CONFLICT (user_id) WHERE effective_to IS NULL DO NOTHING`,
        [
          userId === users['student@naba.test']
            ? '17938000-0000-4000-8000-000000000017'
            : userId === users['student-b@naba.test']
              ? '17938000-0000-4000-8000-000000000018'
              : userId === users['student-a-unenrolled@naba.test']
                ? '17938000-0000-4000-8000-000000000019'
                : '17938000-0000-4000-8000-000000000020',
          userId,
          programId,
          adminId,
        ],
      );
    }
  }

  for (const [sectionId, teacherId] of [
    [IDS.sectionA1, users['instructor@naba.test']],
    [IDS.sectionB1, users['instructor-b@naba.test']],
  ]) {
    await upsert(
      manager,
      `INSERT INTO academic_teacher_section_assignments (section_id, teacher_user_id, assigned_by_user_id, status)
       VALUES ($1, $2, $3, 'active')
       ON CONFLICT (section_id, teacher_user_id) WHERE status='active'
       DO NOTHING`,
      [sectionId, teacherId, adminId],
    );
  }
  for (const [sectionId, studentId] of [
    [IDS.sectionA1, users['student@naba.test']],
    [IDS.sectionB1, users['student-b@naba.test']],
  ]) {
    await upsert(
      manager,
      `INSERT INTO academic_student_enrollments (section_id, student_user_id, status, enrolled_by_user_id)
       VALUES ($1, $2, 'active', $3)
       ON CONFLICT (section_id, student_user_id) WHERE status='active'
       DO NOTHING`,
      [sectionId, studentId, adminId],
    );
  }

  await upsert(
    manager,
    `INSERT INTO complete_academic_audit_events (id, actor_user_id, action, entity_type, entity_id, details)
     VALUES ($1, $2, 'STAGING_AUTH_FIXTURES_PROVISIONED', 'staging_fixture_set', $1, $3::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [
      FIXTURE_AUDIT_ID,
      adminId,
      JSON.stringify({
        fixtureVersion: 2,
        departments: 2,
        sections: 4,
        testAccounts: 9,
        enrolledStudents: 2,
        unenrolledStudents: 2,
      }),
    ],
  );
}

export async function applyStagingFixtures(
  dataSource: Pick<DataSource, 'transaction'>,
): Promise<void> {
  await dataSource.transaction(async (manager) => {
    const users = await loadFixtureUsers(manager, true);
    await provisionStagingFixtureData(manager, users);
  });
}

export async function initializeStagingFixtures(
  args: string[] = process.argv.slice(2),
): Promise<void> {
  const apply = getStagingFixtureApplyMode(args);
  validateStagingFixtureTarget(process.env, apply);
  await AppDataSource.initialize();
  try {
    const runner = AppDataSource.createQueryRunner();
    await runner.connect();
    try {
      if (!apply) {
        await runStagingReadOnlyTransaction(runner, async () => {
          await assertDatabaseIdentity(runner);
          const users = await loadFixtureUsers(runner.manager);
          console.info(
            `Staging fixture dry-run validated ${Object.keys(users).length} active accounts and the fixed two-department fixture plan.`,
          );
        });
        console.info('Dry run only. The read-only transaction was rolled back; no fixtures were written.');
      } else {
        await assertDatabaseIdentity(runner);
        const pending = await AppDataSource.showMigrations();
        if (pending) throw new Error('Pending migrations exist; fixture provisioning is blocked.');
        await applyStagingFixtures(AppDataSource);
        console.info('Staging authorization fixtures were provisioned transactionally.');
      }
    } finally {
      await runner.release();
    }
  } finally {
    if (AppDataSource.isInitialized) await AppDataSource.destroy();
  }
}

if (require.main === module) {
  initializeStagingFixtures().catch((error: unknown) => {
    console.error(
      'Staging fixture initialization failed:',
      formatSafeStartupError(error),
    );
    process.exitCode = 1;
  });
}
