import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AcademicWorkflowService } from './academic-workflow.service';

describe('AcademicWorkflowService', () => {
  const repo = () => ({ find: jest.fn(), findOne: jest.fn(), findOneBy: jest.fn(), create: jest.fn(), save: jest.fn() });
  const dataSource = { getRepository: jest.fn(), query: jest.fn() };
  const authorization = {
    assertScopedPermission: jest.fn().mockResolvedValue(undefined),
  };
  const storage = {
    createSignedUploadUrl: jest.fn(),
    createSignedDownloadUrl: jest.fn(),
  } as never;

  it('blocks academic workflows when the feature flag is disabled', async () => {
    const config = { get: jest.fn().mockReturnValue(false) } as unknown as ConfigService;
    const service = new AcademicWorkflowService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, dataSource as never, config, storage,
      authorization as never,
    );
    await expect(service.createAppeal('11111111-1111-4111-8111-111111111111', 'reason', { id: 'student' } as never))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects assignment submission from a non-enrolled student', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const assignments = repo();
    assignments.findOneBy.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      sectionId: '33333333-3333-4333-8333-333333333333',
      status: 'published',
      dueAt: new Date(Date.now() + 60_000),
      allowLate: false,
    });
    const enrollments = repo();
    enrollments.findOne.mockResolvedValue(null);
    const service = new AcademicWorkflowService(
      assignments as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, enrollments as never, dataSource as never, config, storage,
      authorization as never,
    );
    await expect(service.submitAssignment(
      '22222222-2222-4222-8222-222222222222',
      'private/assignment.pdf',
      { id: 'student', accountStatus: 'active', emailVerifiedAt: new Date() } as never,
    )).rejects.toThrow('Student is not enrolled');
  });

  it('returns only the active student attendance records for the authenticated student', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const attendanceRecords = repo();
    attendanceRecords.find.mockResolvedValue([
      {
        id: '44444444-4444-4444-8444-444444444444',
        sessionId: '55555555-5555-4555-8555-555555555555',
        studentUserId: 'student',
        status: 'present',
        notes: null,
        recordedAt: new Date('2026-12-06T10:00:00Z'),
        session: {
          sectionId: '33333333-3333-4333-8333-333333333333',
          startsAt: new Date('2026-12-06T09:00:00Z'),
          closedAt: null,
        },
      },
    ]);
    const service = new AcademicWorkflowService(
      repo() as never, repo() as never, repo() as never, attendanceRecords as never,
      repo() as never, repo() as never, repo() as never, dataSource as never, config, storage,
      authorization as never,
    );
    await expect(service.listStudentAttendance({
      id: 'student',
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
    } as never)).resolves.toEqual([
      expect.objectContaining({
        sessionId: '55555555-5555-4555-8555-555555555555',
        sectionId: '33333333-3333-4333-8333-333333333333',
        status: 'present',
      }),
    ]);
  });

  it('creates an appeal only for the authenticated student’s own academic record', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const appeals = repo();
    const recordId = '66666666-6666-4666-8666-666666666666';
    const user = {
      id: 'student-1',
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
    } as never;
    dataSource.query.mockResolvedValueOnce([{ id: recordId }]);
    appeals.create.mockImplementation((value) => value);
    appeals.save.mockImplementation(async (value) => value);
    const service = new AcademicWorkflowService(
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      appeals as never,
      repo() as never,
      repo() as never,
      dataSource as never,
      config,
      storage,
      authorization as never,
    );

    await expect(service.createAppeal(recordId, 'Review request', user)).resolves.toMatchObject({
      studentUserId: 'student-1',
      academicRecordId: recordId,
    });
    expect(dataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('AND "student_user_id" = $2'),
      [recordId, 'student-1'],
    );
  });

  it('filters appeal review listings to the reviewer’s department scope', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const appeals = repo();
    const now = new Date();
    appeals.find.mockResolvedValue([
      { id: 'appeal-1', submittedAt: now },
      { id: 'appeal-2', submittedAt: now },
    ]);
    dataSource.query.mockResolvedValueOnce([
      { appealId: 'appeal-1', departmentId: 'department-1' },
      { appealId: 'appeal-2', departmentId: 'department-2' },
    ]);
    authorization.assertScopedPermission.mockImplementation(
      async (_user, requirement) => {
        if (requirement.scopeId === 'department-2') throw new ForbiddenException();
      },
    );
    const service = new AcademicWorkflowService(
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      appeals as never,
      repo() as never,
      repo() as never,
      dataSource as never,
      config,
      storage,
      authorization as never,
    );

    await expect(service.listAppealsForReview({
      id: 'reviewer-1',
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
    } as never)).resolves.toEqual([
      { id: 'appeal-1', submittedAt: now, createdAt: now },
    ]);
  });

  it('lists violations only within the reviewer’s authorized departments', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const violations = repo();
    const now = new Date();
    violations.find.mockResolvedValue([
      { id: 'violation-1', reportedAt: now, status: 'reported' },
      { id: 'violation-2', reportedAt: now, status: 'reported' },
    ]);
    dataSource.query.mockResolvedValueOnce([
      { violationId: 'violation-1', departmentId: 'department-1' },
      { violationId: 'violation-2', departmentId: 'department-2' },
    ]);
    authorization.assertScopedPermission.mockImplementation(
      async (_user, requirement) => {
        if (requirement.scopeId === 'department-2') throw new ForbiddenException();
      },
    );
    const service = new AcademicWorkflowService(
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      violations as never,
      repo() as never,
      dataSource as never,
      config,
      storage,
      authorization as never,
    );
    const reviewer = {
      id: 'reviewer-1',
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
    } as never;

    await expect(service.listViolationsForReview(reviewer)).resolves.toEqual([
      { id: 'violation-1', reportedAt: now, status: 'reported' },
    ]);
    expect(authorization.assertScopedPermission).toHaveBeenCalledWith(
      reviewer,
      expect.objectContaining({
        permissionCode: 'academic.assessments.manage',
        roleCodes: ['department_head', 'system_admin'],
        scopeType: 'department',
        scopeId: 'department-1',
      }),
    );
  });

  it('requires enrolled section scope and permission before reporting a violation', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const violations = repo();
    violations.create.mockImplementation((value) => value);
    violations.save.mockImplementation(async (value) => value);
    const enrollments = { findOne: jest.fn().mockResolvedValue({ id: 'enrollment-1' }) };
    const assignments = {
      find: jest.fn().mockResolvedValue([{ role: { code: 'department_head' } }]),
    };
    dataSource.getRepository.mockReturnValue(assignments as never);
    dataSource.query.mockResolvedValueOnce([{ departmentId: 'department-1' }]);
    authorization.assertScopedPermission.mockResolvedValue(undefined);
    const user = {
      id: 'reviewer-1',
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
    } as never;
    const service = new AcademicWorkflowService(
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      violations as never,
      enrollments as never,
      dataSource as never,
      config,
      storage,
      authorization as never,
    );

    await expect(service.reportViolation({
      studentUserId: 'student-1',
      sectionId: 'section-1',
      violationType: 'manual_report',
      description: 'Requires human review',
    }, user)).resolves.toMatchObject({ status: 'reported', sectionId: 'section-1' });
    expect(authorization.assertScopedPermission).toHaveBeenCalledWith(
      user,
      expect.objectContaining({
        permissionCode: 'academic.assessments.manage',
        scopeId: 'department-1',
      }),
    );
    expect(violations.save).toHaveBeenCalledTimes(1);
  });

  it('denies out-of-scope violation review without persisting a decision', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const violations = repo();
    violations.findOneBy.mockResolvedValue({
      id: 'violation-1',
      sectionId: 'section-1',
      attemptId: null,
      status: 'reported',
    });
    dataSource.query.mockResolvedValueOnce([{ departmentId: 'other-department' }]);
    authorization.assertScopedPermission.mockRejectedValue(
      new ForbiddenException(),
    );
    const service = new AcademicWorkflowService(
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      violations as never,
      repo() as never,
      dataSource as never,
      config,
      storage,
      authorization as never,
    );

    await expect(
      service.reviewViolation('violation-1', 'confirmed', 'Reviewed', {
        id: 'reviewer-1',
        accountStatus: 'active',
        emailVerifiedAt: new Date(),
      } as never),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(violations.save).not.toHaveBeenCalled();
  });

  it('lists only published assignments from the student’s active enrollments and omits private object keys', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const assignmentId = '77777777-7777-4777-8777-777777777777';
    const sectionId = '88888888-8888-4888-8888-888888888888';
    const assignments = repo();
    assignments.find.mockResolvedValue([{
      id: assignmentId,
      sectionId,
      titleAr: 'واجب',
      titleEn: 'Assignment',
      briefAr: 'الوصف',
      briefEn: 'Brief',
      dueAt: new Date('2027-01-01T00:00:00Z'),
      maxPoints: 20,
      allowLate: false,
      status: 'published',
      createdAt: new Date('2026-12-01T00:00:00Z'),
      section: {
        id: sectionId,
        code: 'SEC-1',
        courseOffering: {
          course: { id: 'course-1', code: 'CS1', nameAr: 'مقرر', nameEn: 'Course' },
          term: { id: 'term-1', code: 'TERM-1', nameAr: 'الفصل', nameEn: 'Term' },
        },
      },
    }]);
    const enrollments = repo();
    enrollments.find.mockResolvedValue([{ sectionId }]);
    const submissions = repo();
    submissions.find.mockResolvedValue([{
      id: 'submission-1',
      assignmentId,
      privateObjectKey: 'private/student/file.pdf',
      status: 'graded',
      awardedPoints: 18,
      feedback: 'Good work',
      submittedAt: new Date('2026-12-20T00:00:00Z'),
      gradedAt: new Date('2026-12-21T00:00:00Z'),
    }]);
    const service = new AcademicWorkflowService(
      assignments as never,
      submissions as never,
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      enrollments as never,
      dataSource as never,
      config,
      storage,
      authorization as never,
    );

    const result = await service.listMyAssignments({
      id: 'student-1',
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
    } as never);

    expect(enrollments.find).toHaveBeenCalledWith({
      where: { studentUserId: 'student-1', status: 'active' },
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: assignmentId,
      section: { id: sectionId, course: { code: 'CS1' }, term: { code: 'TERM-1' } },
      submission: { id: 'submission-1', awardedPoints: 18, feedback: 'Good work' },
    });
    expect(result[0].submission).not.toHaveProperty('privateObjectKey');
  });

  it('requires active section assignment to list assignments and submissions for grading', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const assignmentId = '99999999-9999-4999-8999-999999999999';
    const sectionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const assignment = {
      id: assignmentId,
      sectionId,
      titleAr: 'واجب',
      titleEn: 'Assignment',
      briefAr: 'الوصف',
      briefEn: 'Brief',
      dueAt: new Date('2027-01-01T00:00:00Z'),
      maxPoints: 20,
      allowLate: false,
      status: 'published',
      createdAt: new Date('2026-12-01T00:00:00Z'),
      section: {
        id: sectionId,
        code: 'SEC-1',
        courseOffering: {
          course: { id: 'course-1', code: 'CS1', nameAr: 'مقرر', nameEn: 'Course' },
          term: { id: 'term-1', code: 'TERM-1', nameAr: 'الفصل', nameEn: 'Term' },
        },
      },
    };
    const assignments = repo();
    assignments.find.mockResolvedValue([assignment]);
    assignments.findOneBy.mockResolvedValue({ id: assignmentId, sectionId });
    const submissions = repo();
    submissions.find.mockResolvedValue([{
      id: 'submission-1',
      studentUserId: 'student-1',
      privateObjectKey: 'private/student/file.pdf',
      status: 'submitted',
      awardedPoints: null,
      feedback: null,
      submittedAt: new Date('2026-12-20T00:00:00Z'),
      gradedAt: null,
      student: { nameAr: 'طالب', nameEn: 'Student' },
    }]);
    const sectionAssignments = repo();
    sectionAssignments.findOne.mockResolvedValue({ id: 'teacher-assignment-1' });
    dataSource.getRepository.mockReturnValue(sectionAssignments as never);
    const service = new AcademicWorkflowService(
      assignments as never,
      submissions as never,
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      dataSource as never,
      config,
      storage,
      authorization as never,
    );
    const instructor = {
      id: 'instructor-1',
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
    } as never;

    await expect(service.listInstructorAssignments(sectionId, instructor)).resolves.toMatchObject([
      { id: assignmentId, section: { code: 'SEC-1' } },
    ]);
    await expect(service.listAssignmentSubmissions(assignmentId, instructor)).resolves.toMatchObject([
      { id: 'submission-1', studentNameEn: 'Student', status: 'submitted' },
    ]);
    expect(sectionAssignments.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { sectionId, teacherUserId: 'instructor-1', status: 'active' },
    }));
    const submissionResult = await service.listAssignmentSubmissions(assignmentId, instructor);
    expect(submissionResult[0]).not.toHaveProperty('privateObjectKey');
  });
});
