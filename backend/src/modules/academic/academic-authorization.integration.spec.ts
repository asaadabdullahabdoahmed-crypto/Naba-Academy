import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Request } from 'express';
import request from 'supertest';
import { AcademicAuthorizationService } from './application/academic-authorization.service';
import { AcademicOperationsService } from './application/academic-operations.service';
import { AcademicOperationsController } from './presentation/controllers/academic-operations.controller';
import {
  ACADEMIC_ENTITIES,
  AcademicProgramEntity,
  CourseOfferingEntity,
  DepartmentEntity,
} from './infrastructure/persistence/academic-catalog.entity';
import {
  ACADEMIC_OPERATIONS_ENTITIES,
} from './infrastructure/persistence/academic-operations.entity';
import { PermissionEntity } from '../identity/infrastructure/persistence/entities/permission.entity';
import { RoleEntity } from '../identity/infrastructure/persistence/entities/role.entity';
import { RolePermissionEntity } from '../identity/infrastructure/persistence/entities/role-permission.entity';
import { UserEntity } from '../identity/infrastructure/persistence/entities/user.entity';
import { UserRoleAssignmentEntity } from '../identity/infrastructure/persistence/entities/user-role-assignment.entity';
import { SessionAuthGuard } from '../identity/presentation/guards/session-auth.guard';
import { RolesGuard } from '../identity/presentation/guards/roles.guard';
import { runStagingReadOnlyTransaction } from '../../database/staging-read-only-transaction';

const databaseUrl = process.env.ACADEMIC_AUTHORIZATION_TEST_DATABASE_URL;
if (databaseUrl) {
  const parsedUrl = new URL(databaseUrl);
  if (
    !new Set(['localhost', '127.0.0.1', '::1', '[::1]']).has(parsedUrl.hostname) ||
    parsedUrl.pathname !== '/naba_academic_auth_fixture_test' ||
    process.env.NODE_ENV === 'production' ||
    process.env.NODE_ENV === 'staging'
  ) {
    throw new Error(
      'Authorization integration tests require the isolated local naba_academic_auth_fixture_test database.',
    );
  }
}

const describeIfLocalDatabase = databaseUrl ? describe : describe.skip;
const ids = {
  admin: '10000000-0000-4000-8000-000000000001',
  studentA: '10000000-0000-4000-8000-000000000002',
  instructorA: '10000000-0000-4000-8000-000000000003',
  departmentHeadA: '10000000-0000-4000-8000-000000000004',
  departmentHeadB: '10000000-0000-4000-8000-000000000005',
  instructorB: '10000000-0000-4000-8000-000000000006',
  studentB: '10000000-0000-4000-8000-000000000007',
  unassignedInstructor: '10000000-0000-4000-8000-000000000008',
  unenrolledStudent: '10000000-0000-4000-8000-000000000009',
  futureDepartmentHead: '10000000-0000-4000-8000-000000000010',
  revokedDepartmentHead: '10000000-0000-4000-8000-000000000011',
  studentAUnenrolled: '10000000-0000-4000-8000-000000000012',
  studentBUnenrolled: '10000000-0000-4000-8000-000000000013',
};
const fixture = {
  departmentA: '17938000-0000-4000-8000-000000000003',
  departmentB: '17938000-0000-4000-8000-000000000004',
  programA: '17938000-0000-4000-8000-000000000006',
  sectionA1: '17938000-0000-4000-8000-000000000013',
  sectionA2: '17938000-0000-4000-8000-000000000014',
  sectionB1: '17938000-0000-4000-8000-000000000015',
};
const users = [
  [ids.admin, 'OPS-AUTH-001', 'admin@naba.test'],
  [ids.studentA, 'OPS-AUTH-002', 'student@naba.test'],
  [ids.instructorA, 'OPS-AUTH-003', 'instructor@naba.test'],
  [ids.departmentHeadA, 'OPS-AUTH-004', 'proctor@naba.test'],
  [ids.departmentHeadB, 'OPS-AUTH-005', 'department-head-b@naba.test'],
  [ids.instructorB, 'OPS-AUTH-006', 'instructor-b@naba.test'],
  [ids.studentB, 'OPS-AUTH-007', 'student-b@naba.test'],
  [ids.unassignedInstructor, 'OPS-AUTH-008', 'unassigned-instructor@naba.test'],
  [ids.unenrolledStudent, 'OPS-AUTH-009', 'unenrolled-student@naba.test'],
  [ids.futureDepartmentHead, 'OPS-AUTH-010', 'future-department-head@naba.test'],
  [ids.revokedDepartmentHead, 'OPS-AUTH-011', 'revoked-department-head@naba.test'],
  [ids.studentAUnenrolled, 'OPS-AUTH-012', 'student-a-unenrolled@naba.test'],
  [ids.studentBUnenrolled, 'OPS-AUTH-013', 'student-b-unenrolled@naba.test'],
] as const;

describeIfLocalDatabase('Authorization over local PostgreSQL and HTTP', () => {
  jest.setTimeout(60_000);

  let dataSource: DataSource;
  let app: INestApplication;

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url: databaseUrl,
      ssl: false,
      synchronize: false,
      dropSchema: false,
      logging: false,
      entities: [
        UserEntity,
        RoleEntity,
        PermissionEntity,
        RolePermissionEntity,
        UserRoleAssignmentEntity,
        ...ACADEMIC_ENTITIES,
        ...ACADEMIC_OPERATIONS_ENTITIES,
      ],
    });
    await dataSource.initialize();

    const [baseline] = (await dataSource.query(`
      SELECT
        (SELECT count(*)::int FROM typeorm_migrations) AS migrations,
        (SELECT count(*)::int FROM permissions) AS permissions,
        (SELECT count(*)::int FROM role_permissions) AS grants
    `)) as Array<{ migrations: number; permissions: number; grants: number }>;
    if (baseline.migrations !== 15 || baseline.permissions !== 23 || baseline.grants !== 0) {
      throw new Error('Authorization integration database is not at the expected clean baseline.');
    }

    for (const [id, nationalId, email] of users) {
      await dataSource.query(
        `INSERT INTO users
          (id, national_id, name_ar, name_en, email, normalized_email, password_hash,
           account_status, email_verified_at)
         VALUES ($1, $2, $3, $3, $4, $4, 'synthetic-test-hash', 'active', now())`,
        [id, nationalId, email, email],
      );
    }

    for (const userId of [
      ids.studentA,
      ids.studentB,
      ids.unenrolledStudent,
      ids.studentAUnenrolled,
      ids.studentBUnenrolled,
    ]) {
      await dataSource.query(
        `INSERT INTO user_role_assignments (user_id, role_id, scope_type, scope_id)
         SELECT $1, id, 'global', NULL FROM roles WHERE code='student'`,
        [userId],
      );
    }
    await dataSource.query(
      `INSERT INTO user_role_assignments (user_id, role_id, scope_type, scope_id)
       SELECT $1, id, 'global', NULL FROM roles WHERE code='system_admin'`,
      [ids.admin],
    );
    await dataSource.query(
      `INSERT INTO user_role_assignments (user_id, role_id, scope_type, scope_id)
       SELECT $1, id, 'department', $2 FROM roles WHERE code='instructor'`,
      [ids.unassignedInstructor, fixture.departmentA],
    );
    await dataSource.query(
      `INSERT INTO user_role_assignments (user_id, role_id, scope_type, scope_id, assigned_at)
       SELECT $1, id, 'department', $2, now() + interval '1 day'
       FROM roles WHERE code='department_head'`,
      [ids.futureDepartmentHead, fixture.departmentA],
    );
    await dataSource.query(
      `INSERT INTO user_role_assignments (user_id, role_id, scope_type, scope_id, revoked_at)
       SELECT $1, id, 'department', $2, now()
       FROM roles WHERE code='department_head'`,
      [ids.revokedDepartmentHead, fixture.departmentA],
    );
  });

  afterAll(async () => {
    if (app) await app.close();
    if (dataSource?.isInitialized) {
      await dataSource.query('DELETE FROM role_permissions');
      await dataSource.destroy();
    }
  });

  it('keeps dry-run reads immutable in a real read-only PostgreSQL transaction', async () => {
    await dataSource.query(
      'CREATE TABLE authorization_read_only_probe (id integer PRIMARY KEY, value text NOT NULL)',
    );
    await dataSource.query(
      `INSERT INTO authorization_read_only_probe (id, value) VALUES (1, 'unchanged')`,
    );
    const runner = dataSource.createQueryRunner();
    await runner.connect();
    try {
      await expect(
        runStagingReadOnlyTransaction(runner, async () => {
          await runner.query('SELECT count(*) FROM authorization_read_only_probe');
          await runner.query(
            `UPDATE authorization_read_only_probe SET value='modified' WHERE id=1`,
          );
        }),
      ).rejects.toMatchObject({ driverError: { code: '25006' } });
      const [row] = (await runner.query(
        'SELECT value FROM authorization_read_only_probe WHERE id=1',
      )) as Array<{ value: string }>;
      expect(row.value).toBe('unchanged');
    } finally {
      await runner.release();
      await dataSource.query('DROP TABLE authorization_read_only_probe');
    }
  });

  it('rolls back all fixture writes after a real PostgreSQL provisioning failure', async () => {
    const { applyStagingFixtures } = await import('../../database/staging-fixture-initializer');
    await dataSource.query(`
      CREATE FUNCTION naba_test_abort_fixture() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'injected fixture rollback';
      END;
      $$
    `);
    await dataSource.query(`
      CREATE TRIGGER naba_test_abort_fixture
      BEFORE INSERT ON academic_sections
      FOR EACH ROW EXECUTE FUNCTION naba_test_abort_fixture()
    `);
    try {
      await expect(applyStagingFixtures(dataSource)).rejects.toThrow(
        'injected fixture rollback',
      );
    } finally {
      await dataSource.query(
        'DROP TRIGGER IF EXISTS naba_test_abort_fixture ON academic_sections',
      );
      await dataSource.query('DROP FUNCTION IF EXISTS naba_test_abort_fixture()');
    }

    const [rollback] = (await dataSource.query(`
      SELECT
        (SELECT count(*)::int FROM colleges WHERE id='17938000-0000-4000-8000-000000000002') AS colleges,
        (SELECT count(*)::int FROM departments WHERE code IN ('STG-A','STG-B')) AS departments,
        (SELECT count(*)::int FROM courses WHERE code IN ('STG-COURSE-A','STG-COURSE-B')) AS courses,
        (SELECT count(*)::int FROM complete_academic_audit_events WHERE action='STAGING_AUTH_FIXTURES_PROVISIONED') AS audit_events
    `)) as Array<Record<string, number>>;
    expect(rollback).toEqual({ colleges: 0, departments: 0, courses: 0, audit_events: 0 });
  });

  it('rejects and preserves pre-existing global or conflicting academic assignments', async () => {
    const { applyStagingFixtures } = await import('../../database/staging-fixture-initializer');
    const conflicts = [
      {
        email: 'instructor@naba.test',
        userId: ids.instructorA,
        roleCode: 'instructor',
        scopeType: 'global',
        scopeId: null,
      },
      {
        email: 'proctor@naba.test',
        userId: ids.departmentHeadA,
        roleCode: 'department_head',
        scopeType: 'global',
        scopeId: null,
      },
      {
        email: 'instructor-b@naba.test',
        userId: ids.instructorB,
        roleCode: 'instructor',
        scopeType: 'department',
        scopeId: fixture.departmentA,
      },
    ] as const;

    for (const conflict of conflicts) {
      await dataSource.query(
        `INSERT INTO user_role_assignments (user_id, role_id, scope_type, scope_id)
         SELECT $1, id, $3, $4 FROM roles WHERE code=$2`,
        [conflict.userId, conflict.roleCode, conflict.scopeType, conflict.scopeId],
      );
      await expect(applyStagingFixtures(dataSource)).rejects.toThrow(
        `Conflicting role assignment state for ${conflict.email}`,
      );
      const retained = (await dataSource.query(
        `SELECT r.code, ura.scope_type, ura.scope_id
         FROM user_role_assignments ura
         JOIN roles r ON r.id=ura.role_id
         WHERE ura.user_id=$1 AND ura.revoked_at IS NULL`,
        [conflict.userId],
      )) as Array<{ code: string; scope_type: string; scope_id: string | null }>;
      expect(retained).toEqual([
        {
          code: conflict.roleCode,
          scope_type: conflict.scopeType,
          scope_id: conflict.scopeId,
        },
      ]);
      const [untouched] = (await dataSource.query(
        `SELECT count(*)::int AS departments
         FROM departments WHERE code IN ('STG-A','STG-B')`,
      )) as Array<{ departments: number }>;
      expect(untouched.departments).toBe(0);
      await dataSource.query(
        'DELETE FROM user_role_assignments WHERE user_id=$1 AND role_id=(SELECT id FROM roles WHERE code=$2)',
        [conflict.userId, conflict.roleCode],
      );
    }
  });

  it('provisions deterministic fixtures idempotently without automatic grants', async () => {
    const { applyStagingFixtures } = await import('../../database/staging-fixture-initializer');
    await applyStagingFixtures(dataSource);
    const [first] = (await dataSource.query(`
      SELECT
        (SELECT count(*)::int FROM departments WHERE code IN ('STG-A','STG-B')) AS departments,
        (SELECT count(*)::int FROM courses WHERE code IN ('STG-COURSE-A','STG-COURSE-B')) AS courses,
        (SELECT count(*)::int FROM course_offerings WHERE code IN ('STG-OFFERING-A','STG-OFFERING-B')) AS offerings,
        (SELECT count(*)::int FROM academic_sections WHERE code IN ('STG-A-01','STG-A-02','STG-B-01','STG-B-02')) AS sections,
        (SELECT count(*)::int FROM student_academic_placements WHERE user_id = ANY($1::uuid[])) AS placements,
        (SELECT count(*)::int FROM academic_teacher_section_assignments) AS teacher_assignments,
        (SELECT count(*)::int FROM academic_student_enrollments) AS enrollments,
        (SELECT count(*)::int FROM role_permissions) AS grants
    `, [[ids.studentA, ids.studentB, ids.studentAUnenrolled, ids.studentBUnenrolled]])) as Array<Record<string, number>>;
    expect(first).toMatchObject({
      departments: 2,
      courses: 2,
      offerings: 2,
      sections: 4,
      placements: 4,
      teacher_assignments: 2,
      enrollments: 2,
      grants: 0,
    });
    const [roleScopes] = (await dataSource.query(`
      SELECT
        count(*)::int AS assignments,
        count(*) FILTER (WHERE r.code='system_admin' AND ura.scope_type='global' AND ura.scope_id IS NULL)::int AS global_admin,
        count(*) FILTER (WHERE r.code='student' AND ura.scope_type='global' AND ura.scope_id IS NULL)::int AS global_students,
        count(*) FILTER (WHERE r.code='department_head' AND ura.scope_type='global')::int AS global_department_heads,
        count(*) FILTER (WHERE r.code='instructor' AND ura.scope_type='global')::int AS global_instructors,
        count(*) FILTER (WHERE u.normalized_email='proctor@naba.test' AND r.code='department_head' AND ura.scope_type='department' AND ura.scope_id='17938000-0000-4000-8000-000000000003')::int AS department_head_a,
        count(*) FILTER (WHERE u.normalized_email='department-head-b@naba.test' AND r.code='department_head' AND ura.scope_type='department' AND ura.scope_id='17938000-0000-4000-8000-000000000004')::int AS department_head_b,
        count(*) FILTER (WHERE u.normalized_email='instructor@naba.test' AND r.code='instructor' AND ura.scope_type='department' AND ura.scope_id='17938000-0000-4000-8000-000000000003')::int AS instructor_a,
        count(*) FILTER (WHERE u.normalized_email='instructor-b@naba.test' AND r.code='instructor' AND ura.scope_type='department' AND ura.scope_id='17938000-0000-4000-8000-000000000004')::int AS instructor_b
      FROM users u
      JOIN user_role_assignments ura ON ura.user_id=u.id AND ura.revoked_at IS NULL
      JOIN roles r ON r.id=ura.role_id
      WHERE u.normalized_email = ANY($1::varchar[])
    `, [[
      'admin@naba.test',
      'student@naba.test',
      'instructor@naba.test',
      'proctor@naba.test',
      'department-head-b@naba.test',
      'instructor-b@naba.test',
      'student-b@naba.test',
      'student-a-unenrolled@naba.test',
      'student-b-unenrolled@naba.test',
    ]])) as Array<Record<string, number>>;
    expect(roleScopes).toEqual({
      assignments: 9,
      global_admin: 1,
      global_students: 4,
      global_department_heads: 0,
      global_instructors: 0,
      department_head_a: 1,
      department_head_b: 1,
      instructor_a: 1,
      instructor_b: 1,
    });
    const sectionScopes = (await dataSource.query(`
      SELECT section_id, teacher_user_id
      FROM academic_teacher_section_assignments
      WHERE teacher_user_id = ANY($1::uuid[])
      ORDER BY section_id
    `, [[ids.instructorA, ids.instructorB]])) as Array<{ section_id: string; teacher_user_id: string }>;
    expect(sectionScopes).toEqual([
      { section_id: fixture.sectionA1, teacher_user_id: ids.instructorA },
      { section_id: fixture.sectionB1, teacher_user_id: ids.instructorB },
    ]);

    await applyStagingFixtures(dataSource);
    const [second] = (await dataSource.query(`
      SELECT
        (SELECT count(*)::int FROM departments WHERE code IN ('STG-A','STG-B')) AS departments,
        (SELECT count(*)::int FROM courses WHERE code IN ('STG-COURSE-A','STG-COURSE-B')) AS courses,
        (SELECT count(*)::int FROM course_offerings WHERE code IN ('STG-OFFERING-A','STG-OFFERING-B')) AS offerings,
        (SELECT count(*)::int FROM academic_sections WHERE code IN ('STG-A-01','STG-A-02','STG-B-01','STG-B-02')) AS sections,
        (SELECT count(*)::int FROM student_academic_placements WHERE user_id = ANY($1::uuid[])) AS placements,
        (SELECT count(*)::int FROM academic_teacher_section_assignments) AS teacher_assignments,
        (SELECT count(*)::int FROM academic_student_enrollments) AS enrollments,
        (SELECT count(*)::int FROM complete_academic_audit_events WHERE action='STAGING_AUTH_FIXTURES_PROVISIONED') AS audit_events,
        (SELECT count(*)::int FROM role_permissions) AS grants
    `, [[ids.studentA, ids.studentB, ids.studentAUnenrolled, ids.studentBUnenrolled]])) as Array<Record<string, number>>;
    expect(second).toMatchObject({ ...first, audit_events: 1 });
  });

  it('exercises the actual RolesGuard and scoped service through academic HTTP routes', async () => {
    await dataSource.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM roles r CROSS JOIN permissions p
      WHERE (r.code='department_head' AND p.code IN (
        'academic.sections.read','academic.sections.manage',
        'academic.teacher_assignments.manage','academic.enrollments.manage'
      ))
         OR (r.code IN ('instructor','system_admin') AND p.code='academic.sections.read')
      ON CONFLICT DO NOTHING
    `);
    await dataSource.query(
      `INSERT INTO student_academic_placements
        (user_id, academic_program_id, effective_from, created_by_user_id)
       VALUES ($1, $2, CURRENT_DATE, $3)`,
      [ids.unenrolledStudent, fixture.programA, ids.admin],
    );
    await dataSource.query(
      `UPDATE academic_sections SET status='closed' WHERE id IN ($1,$2,$3)`,
      [fixture.sectionA1, fixture.sectionA2, fixture.sectionB1],
    );

    const authorization = new AcademicAuthorizationService(
      dataSource.getRepository(UserRoleAssignmentEntity),
      dataSource.getRepository(RolePermissionEntity),
      dataSource.getRepository(DepartmentEntity),
      dataSource.getRepository(AcademicProgramEntity),
      dataSource.getRepository(CourseOfferingEntity),
    );
    const operations = new AcademicOperationsService(
      new ConfigService({ academicOperations: { enabled: true } }),
      dataSource,
      authorization,
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [AcademicOperationsController],
      providers: [
        { provide: AcademicOperationsService, useValue: operations },
        { provide: Reflector, useValue: new Reflector() },
        RolesGuard,
        {
          provide: getRepositoryToken(UserRoleAssignmentEntity),
          useValue: dataSource.getRepository(UserRoleAssignmentEntity),
        },
        {
          provide: getRepositoryToken(RolePermissionEntity),
          useValue: dataSource.getRepository(RolePermissionEntity),
        },
      ],
    })
      .overrideGuard(SessionAuthGuard)
      .useValue({
        canActivate: async (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<
            Request & { user?: UserEntity }
          >();
          const userId = req.header('x-test-user-id');
          if (!userId) throw new UnauthorizedException();
          const user = await dataSource.getRepository(UserEntity).findOneBy({ id: userId });
          if (!user) throw new UnauthorizedException();
          req.user = user;
          return true;
        },
      } satisfies CanActivate)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    const get = (userId: string, route: string) =>
      request(app.getHttpServer()).get(route).set('x-test-user-id', userId);

    await get(ids.departmentHeadA, `/academic/sections/${fixture.sectionA1}/teachers`).expect(200);
    await get(ids.departmentHeadB, `/academic/sections/${fixture.sectionB1}/teachers`).expect(200);
    await get(ids.departmentHeadA, `/academic/sections/${fixture.sectionB1}/teachers`).expect(403);
    await get(ids.departmentHeadB, `/academic/sections/${fixture.sectionA1}/teachers`).expect(403);
    await get(ids.admin, `/academic/sections/${fixture.sectionA1}/teachers`).expect(403);
    await get(ids.futureDepartmentHead, `/academic/sections/${fixture.sectionA1}/teachers`).expect(403);
    await get(ids.revokedDepartmentHead, `/academic/sections/${fixture.sectionA1}/teachers`).expect(403);

    await get(ids.instructorA, `/academic/sections/${fixture.sectionA1}/students`).expect(200);
    await get(ids.instructorB, `/academic/sections/${fixture.sectionB1}/students`).expect(200);
    await get(ids.unassignedInstructor, `/academic/sections/${fixture.sectionA1}/students`).expect(403);
    await get(ids.instructorA, `/academic/sections/${fixture.sectionA2}/students`).expect(403);
    await get(ids.instructorA, `/academic/sections/${fixture.sectionB1}/students`).expect(403);

    await get(ids.studentA, `/academic/sections/${fixture.sectionA1}`).expect(200);
    await get(ids.studentB, `/academic/sections/${fixture.sectionB1}`).expect(200);
    await get(ids.unenrolledStudent, `/academic/sections/${fixture.sectionA1}`).expect(403);
    await get(ids.studentA, `/academic/sections/${fixture.sectionB1}`).expect(403);
  });
});
