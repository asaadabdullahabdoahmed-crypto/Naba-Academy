import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRoleAssignmentEntity } from '../../identity/infrastructure/persistence/entities/user-role-assignment.entity';
import {
  AcademicStudentEnrollmentEntity,
  AcademicTeacherSectionAssignmentEntity,
} from '../infrastructure/persistence/academic-operations.entity';
import { RemainingAcademicService } from './remaining-academic.service';

describe('RemainingAcademicService', () => {
  const repo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn((value) => value),
    save: jest.fn(),
  });
  const activeId = '10000000-0000-4000-8000-000000000002';
  const active = { id: activeId, accountStatus: 'active', emailVerifiedAt: new Date() } as never;

  const build = (enabled: boolean) => {
    const modules = repo();
    const lessons = repo();
    const progress = repo();
    const projects = repo();
    const enrollments = { findOne: jest.fn().mockResolvedValue({ id: 'enrollment-id' }) };
    const teacherAssignments = { findOne: jest.fn().mockResolvedValue(null) };
    const roleAssignments = { find: jest.fn().mockResolvedValue([]) };
    const training = repo();
    const tickets = repo();
    const ticketComments = repo();
    const alumni = repo();
    const authorization = {
      assertScopedPermission: jest.fn().mockResolvedValue(undefined),
    };
    const dataSource = {
      query: jest.fn().mockResolvedValue([]),
      getRepository: jest.fn((entity: unknown) => {
        if (entity === AcademicStudentEnrollmentEntity) return enrollments;
        if (entity === AcademicTeacherSectionAssignmentEntity) return teacherAssignments;
        if (entity === UserRoleAssignmentEntity) return roleAssignments;
        return enrollments;
      }),
    };
    const calendar = repo();
    const repositories = {
      modules,
      lessons,
      progress,
      calendar,
    };
    const service = new RemainingAcademicService(
      modules as never,
      lessons as never,
      progress as never,
      projects as never,
      repo() as never,
      training as never,
      tickets as never,
      ticketComments as never,
      repo() as never,
      calendar as never,
      alumni as never,
      repo() as never,
      dataSource as never,
      { get: jest.fn().mockReturnValue(enabled) } as unknown as ConfigService,
      authorization as never,
    );
    return {
      service,
      repositories,
      enrollments,
      teacherAssignments,
      roleAssignments,
      tickets,
      ticketComments,
      alumni,
      dataSource,
      projects,
      training,
      authorization,
    };
  };

  it('fails closed when remaining academic modules are disabled', async () => {
    await expect(
      build(false).service.createTicket('general', 'Test', 'Description', 'normal', active),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lists support tickets for the system-administration view without department filtering', async () => {
    const { service, tickets } = build(true);
    const records = [{ id: 'ticket-1', subject: 'Access issue' }];
    tickets.find.mockResolvedValue(records);

    await expect(service.listTicketsForAdministration(active)).resolves.toBe(records);
    expect(tickets.find).toHaveBeenCalledWith({ order: { createdAt: 'DESC' }, take: 100 });
  });

  it('updates support tickets for system administrators and records an audit event', async () => {
    const { service, tickets, dataSource } = build(true);
    const ticket = {
      id: 'ticket-1',
      requesterUserId: 'requester-1',
      status: 'open',
      priority: 'normal',
      assignedToUserId: null,
      resolution: null,
      resolvedAt: null,
    };
    tickets.findOneBy.mockResolvedValue(ticket);
    tickets.save.mockImplementation(async (value) => value as never);

    await expect(
      service.updateTicketForAdministration('ticket-1', 'resolved', 'high', 'admin-1', 'Fixed', active),
    ).resolves.toMatchObject({
      id: 'ticket-1',
      status: 'resolved',
      priority: 'high',
      assignedToUserId: 'admin-1',
      resolution: 'Fixed',
      resolvedAt: expect.any(Date),
    });
    expect(dataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('complete_academic_audit_events'),
      [activeId, 'HELPDESK_TICKET_UPDATED', 'helpdesk_ticket', 'ticket-1', '{"status":"resolved","priority":"high"}'],
    );
    expect(tickets.save).toHaveBeenCalledTimes(1);
  });

  it('returns only the current user identity and their professional alumni profile', async () => {
    const { service, alumni } = build(true);
    alumni.findOne.mockResolvedValue({
      directoryVisible: true,
      employmentStatus: 'employed',
      employer: 'Example',
      jobTitle: 'Engineer',
      linkedinUrl: 'https://www.linkedin.com/in/example',
    });

    await expect(
      service.getAlumniProfile({
        id: activeId,
        accountStatus: 'active',
        emailVerifiedAt: new Date(),
        nameAr: 'خريج',
        nameEn: 'Graduate',
        email: 'graduate@example.test',
      } as never),
    ).resolves.toEqual({
      nameAr: 'خريج',
      nameEn: 'Graduate',
      email: 'graduate@example.test',
      directoryVisible: true,
      employmentStatus: 'employed',
      employer: 'Example',
      jobTitle: 'Engineer',
      linkedinUrl: 'https://www.linkedin.com/in/example',
    });
    expect(alumni.findOne).toHaveBeenCalledWith({ where: { userId: activeId } });
  });

  it('lists only active, opted-in alumni directory fields', async () => {
    const { service, dataSource } = build(true);
    const records = [{ nameAr: 'خريج', nameEn: 'Graduate', employer: 'Example' }];
    dataSource.query.mockResolvedValue(records);

    await expect(service.directory(active)).resolves.toBe(records);
    expect(dataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('alumni.directory_visible = true'),
    );
    expect(dataSource.query).toHaveBeenCalledWith(
      expect.stringContaining("users.account_status = 'active'"),
    );
  });

  it('requires an exact department scope for department calendar events', async () => {
    const { service, repositories, authorization } = build(true);
    repositories.calendar.save.mockImplementation(async (value) => value);
    const instructor = {
      id: '10000000-0000-4000-8000-000000000003',
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
      departmentId: '20000000-0000-4000-8000-000000000003',
    } as never;

    await expect(service.createCalendarEvent(
      'Office hours',
      'Department advising',
      '2026-12-07T10:00:00Z',
      '2026-12-07T11:00:00Z',
      'department',
      '00000000-0000-4000-8000-000000000099',
      instructor,
    )).rejects.toBeInstanceOf(ForbiddenException);

    await expect(service.createCalendarEvent(
      'Office hours',
      'Department advising',
      '2026-12-07T10:00:00Z',
      '2026-12-07T11:00:00Z',
      'department',
      '20000000-0000-4000-8000-000000000003',
      instructor,
    )).resolves.toBeTruthy();
    expect(authorization.assertScopedPermission)
      .toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          permissionCode: 'academic.sections.manage',
          roleCodes: ['department_head'],
          scopeType: 'department',
        })
      );

  });

  it('does not expose module creator or lesson storage keys to students', async () => {
    const { service, repositories } = build(true);
    const moduleId = '22222222-2222-4222-8222-222222222222';
    const lessonId = '33333333-3333-4333-8333-333333333333';
    repositories.modules.find.mockResolvedValue([
      {
        id: moduleId,
        sectionId: '44444444-4444-4444-8444-444444444444',
        titleAr: 'الدرس',
        titleEn: 'Lesson',
        descriptionAr: null,
        descriptionEn: null,
        displayOrder: 1,
        status: 'published',
        createdByUserId: 'private-creator',
      },
    ]);
    repositories.modules.findOneBy.mockResolvedValue({
      id: moduleId,
      sectionId: '44444444-4444-4444-8444-444444444444',
      status: 'published',
    });
    repositories.lessons.find.mockResolvedValue([
      {
        id: lessonId,
        moduleId,
        titleAr: 'المحتوى',
        titleEn: 'Content',
        contentType: 'document',
        textContent: null,
        privateObjectKey: 'private/material.pdf',
        displayOrder: 1,
        createdByUserId: 'private-creator',
      },
    ]);
    repositories.progress.find.mockResolvedValue([
      { lessonId, progressPercent: 45, status: 'in_progress' },
    ]);

    const modules = await service.listPublishedModules(
      '44444444-4444-4444-8444-444444444444',
      active,
    );
    const lessons = await service.listLessons(moduleId, active);

    expect(modules[0]).not.toHaveProperty('createdByUserId');
    expect(lessons).toEqual([
      {
        id: lessonId,
        moduleId,
        titleAr: 'المحتوى',
        titleEn: 'Content',
        contentType: 'document',
        textContent: null,
        displayOrder: 1,
        progressPercent: 45,
      },
    ]);
  });

  it('lists instructor content only for an assigned section without exposing private keys', async () => {
    const { service, repositories, teacherAssignments } = build(true);
    const sectionId = '44444444-4444-4444-8444-444444444444';
    const moduleId = '22222222-2222-4222-8222-222222222222';
    const lessonId = '33333333-3333-4333-8333-333333333333';
    teacherAssignments.findOne.mockResolvedValue({ id: 'active-assignment' });
    repositories.modules.find.mockResolvedValue([
      {
        id: moduleId,
        sectionId,
        titleAr: 'الوحدة',
        titleEn: 'Module',
        displayOrder: 1,
        status: 'published',
        createdByUserId: 'private-creator',
      },
    ]);
    repositories.modules.findOneBy.mockResolvedValue({ id: moduleId, sectionId });
    repositories.lessons.find.mockResolvedValue([
      {
        id: lessonId,
        moduleId,
        titleAr: 'الدرس',
        titleEn: 'Lesson',
        contentType: 'document',
        displayOrder: 1,
        status: 'published',
        privateObjectKey: 'private/material.pdf',
        textContent: 'private lesson text',
      },
    ]);

    const modules = await service.listInstructorModules(sectionId, active);
    const lessons = await service.listInstructorLessons(moduleId, active);

    expect(modules[0]).not.toHaveProperty('createdByUserId');
    expect(lessons[0]).toEqual({
      id: lessonId,
      moduleId,
      titleAr: 'الدرس',
      titleEn: 'Lesson',
      contentType: 'document',
      displayOrder: 1,
      status: 'published',
    });
  });

  it('denies instructor content listings without an active section assignment', async () => {
    const { service, repositories, enrollments } = build(true);
    enrollments.findOne.mockResolvedValue(null);

    await expect(
      service.listInstructorModules('44444444-4444-4444-8444-444444444444', active),
    ).rejects.toThrow('not assigned');
    expect(repositories.modules.find).not.toHaveBeenCalled();
  });

  it('rejects progress updates for lessons outside an active enrollment', async () => {
    const { service, repositories, enrollments } = build(true);
    const lessonId = '55555555-5555-4555-8555-555555555555';
    repositories.lessons.findOneBy.mockResolvedValue({
      id: lessonId,
      moduleId: '66666666-6666-4666-8666-666666666666',
      status: 'published',
    });
    repositories.modules.findOneBy.mockResolvedValue({
      id: '66666666-6666-4666-8666-666666666666',
      sectionId: '77777777-7777-4777-8777-777777777777',
      status: 'published',
    });
    enrollments.findOne.mockResolvedValue(null);

    await expect(service.updateProgress(lessonId, 100, active)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repositories.progress.save).not.toHaveBeenCalled();
  });

  it('rejects progress updates for unpublished or missing lessons', async () => {
    const { service, repositories } = build(true);
    repositories.lessons.findOneBy.mockResolvedValue(null);

    await expect(
      service.updateProgress('88888888-8888-4888-8888-888888888888', 100, active),
    ).rejects.toThrow('Published lesson not found');
    expect(repositories.progress.save).not.toHaveBeenCalled();
  });

  it('validates progress percentage before persistence', async () => {
    const { service, repositories } = build(true);

    await expect(
      service.updateProgress('11111111-1111-4111-8111-111111111111', 101, active),
    ).rejects.toThrow('Progress');
    expect(repositories.lessons.findOneBy).not.toHaveBeenCalled();
  });

  it('rejects a graduation project owned by another student', async () => {
    const { service, projects } = build(true);
    projects.findOneBy.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      studentUserId: 'another-student',
    });
    await expect(service.submitProject('22222222-2222-4222-8222-222222222222', active)).rejects.toThrow(
      'owner',
    );
  });

  it('rejects project reviews from non-supervisors without an exact department scope', async () => {
    const { service, projects, dataSource } = build(true);
    projects.findOneBy.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      studentUserId: 'another-student',
      supervisorUserId: 'assigned-supervisor',
      status: 'submitted',
    });

    await expect(
      service.reviewProject(
        '22222222-2222-4222-8222-222222222222',
        'approved',
        undefined,
        active,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(projects.save).not.toHaveBeenCalled();
    expect(dataSource.query).toHaveBeenCalledTimes(1);
  });

  it('allows an active assigned project supervisor to review', async () => {
    const { service, projects, dataSource } = build(true);
    const project = {
      id: '22222222-2222-4222-8222-222222222222',
      studentUserId: 'another-student',
      supervisorUserId: activeId,
      status: 'submitted',
    };
    projects.findOneBy.mockResolvedValue(project);
    projects.save.mockImplementation(async (value) => value);

    await expect(
      service.reviewProject(project.id, 'approved', 'Reviewed', active),
    ).resolves.toMatchObject({ status: 'approved' });
    expect(dataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO "complete_academic_audit_events"'),
      expect.any(Array),
    );
  });

  it('allows ticket requesters to post public comments only', async () => {
    const { service, tickets, ticketComments } = build(true);
    tickets.findOneBy.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      requesterUserId: activeId,
      assignedToUserId: null,
    });
    ticketComments.save.mockImplementation(async (value) => value);

    await expect(
      service.addTicketComment(
        '22222222-2222-4222-8222-222222222222',
        'Please help.',
        false,
        active,
      ),
    ).resolves.toMatchObject({ body: 'Please help.', isInternal: false });
    await expect(
      service.addTicketComment(
        '22222222-2222-4222-8222-222222222222',
        'Private note.',
        true,
        active,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(ticketComments.save).toHaveBeenCalledTimes(1);
  });

  it('rejects comments on tickets not owned by or assigned to the caller', async () => {
    const { service, tickets, ticketComments } = build(true);
    tickets.findOneBy.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      requesterUserId: 'another-user',
      assignedToUserId: null,
    });

    await expect(
      service.addTicketComment(
        '22222222-2222-4222-8222-222222222222',
        'Unauthorized comment.',
        false,
        active,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(ticketComments.save).not.toHaveBeenCalled();
  });

  it('allows only assigned staff to add internal ticket comments', async () => {
    const { service, tickets, ticketComments, roleAssignments } = build(true);
    const staffId = '10000000-0000-4000-8000-000000000003';
    const staff = {
      id: staffId,
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
    } as never;
    tickets.findOneBy.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      requesterUserId: 'another-user',
      assignedToUserId: staffId,
    });
    roleAssignments.find.mockResolvedValue([{ role: { code: 'instructor' } }]);
    ticketComments.save.mockImplementation(async (value) => value);

    await expect(
      service.addTicketComment(
        '22222222-2222-4222-8222-222222222222',
        'Internal note.',
        true,
        staff,
      ),
    ).resolves.toMatchObject({ body: 'Internal note.', isInternal: true });

    roleAssignments.find.mockResolvedValue([{ role: { code: 'student' } }]);
    await expect(
      service.addTicketComment(
        '22222222-2222-4222-8222-222222222222',
        'Internal note.',
        true,
        staff,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(ticketComments.save).toHaveBeenCalledTimes(1);
  });

  it('requires an assigned scoped instructor and active enrollment before recording grades', async () => {
    const {
      service,
      dataSource,
      teacherAssignments,
      roleAssignments,
      enrollments,
    } = build(true);
    const section = {
      courseId: 'course-1',
      departmentId: 'department-1',
      termId: 'term-1',
    };
    const input = {
      studentUserId: 'student-1',
      sectionId: 'section-1',
      courseId: 'course-1',
      pointsEarned: 90,
      pointsPossible: 100,
    };
    dataSource.query.mockResolvedValueOnce([section]);
    roleAssignments.find.mockResolvedValue([
      {
        role: { code: 'instructor' },
        scopeType: 'department',
        scopeId: 'department-1',
      },
    ]);
    teacherAssignments.findOne.mockResolvedValue({ id: 'assignment-1' });
    enrollments.findOne.mockResolvedValue(null);

    await expect(service.createGradeRecord(input, active)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(dataSource.query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO "academic_grade_records"'),
      expect.any(Array),
    );
  });

  it('records a grade only for a matching course, term, and active section enrollment', async () => {
    const {
      service,
      dataSource,
      teacherAssignments,
      roleAssignments,
      enrollments,
      authorization,
    } = build(true);
    const section = {
      courseId: 'course-1',
      departmentId: 'department-1',
      termId: 'term-1',
    };
    const record = {
      id: 'grade-1',
      student_user_id: 'student-1',
      section_id: 'section-1',
      course_id: 'course-1',
      points_earned: 90,
      points_possible: 100,
      letter_grade: 'A',
      status: 'approved',
    };
    dataSource.query.mockImplementation(async (statement: string) => {
      if (statement.includes('FROM "academic_sections"')) return [section];
      if (statement.includes('INSERT INTO "academic_grade_records"')) return [record];
      return [];
    });
    roleAssignments.find.mockResolvedValue([
      {
        role: { code: 'instructor' },
        scopeType: 'department',
        scopeId: 'department-1',
      },
    ]);
    teacherAssignments.findOne.mockResolvedValue({ id: 'assignment-1' });
    enrollments.findOne.mockResolvedValue({ id: 'enrollment-1' });

    await expect(
      service.createGradeRecord(
        {
          studentUserId: 'student-1',
          sectionId: 'section-1',
          courseId: 'course-1',
          pointsEarned: 90,
          pointsPossible: 100,
          letterGrade: 'A',
        },
        active,
      ),
    ).resolves.toEqual(record);
    expect(authorization.assertScopedPermission).toHaveBeenCalledWith(
      active,
      expect.objectContaining({
        permissionCode: 'academic.grades.manage',
        roleCodes: ['instructor'],
        scopeType: 'department',
        scopeId: 'department-1',
      }),
    );
    expect(dataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO "academic_grade_records"'),
      ['student-1', 'section-1', 'course-1', 'term-1', 90, 100, 'A', activeId],
    );
  });

  it('rejects a grade course that does not match the section', async () => {
    const { service, dataSource, teacherAssignments } = build(true);
    dataSource.query.mockResolvedValueOnce([
      { courseId: 'actual-course', departmentId: 'department-1', termId: 'term-1' },
    ]);

    await expect(
      service.createGradeRecord(
        {
          studentUserId: 'student-1',
          sectionId: 'section-1',
          courseId: 'other-course',
          pointsEarned: 90,
          pointsPossible: 100,
        },
        active,
      ),
    ).rejects.toThrow('Course does not match');
    expect(teacherAssignments.findOne).not.toHaveBeenCalled();
  });

  it('rejects invalid field-training hour totals', async () => {
    const { service } = build(true);

    await expect(
      service.createTraining(
        activeId,
        'Site',
        'Supervisor',
        '2026-12-01T00:00:00Z',
        '2026-11-01T00:00:00Z',
        100,
        active,
      ),
    ).rejects.toThrow('valid training');
  });

  it('requires scoped graduation permission before creating field training', async () => {
    const { service, dataSource, authorization, training } = build(true);
    dataSource.query.mockResolvedValueOnce([{ departmentId: 'department-1' }]);
    training.save.mockImplementation(async (value) => value);

    await expect(
    service.createTraining(
      'student-1',
      'Placement site',
      'Supervisor',
      '2026-12-01T00:00:00Z',
      '2027-01-01T00:00:00Z',
      100,
      active,
    ),
    ).resolves.toMatchObject({ studentUserId: 'student-1', status: 'planned' });
    expect(authorization.assertScopedPermission).toHaveBeenCalledWith(
    active,
    expect.objectContaining({
      permissionCode: 'academic.graduation.manage',
      scopeType: 'department',
      scopeId: 'department-1',
    }),
    );
    expect(training.save).toHaveBeenCalledTimes(1);
    expect(authorization.assertScopedPermission)
      .toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          permissionCode: 'academic.graduation.manage',
          roleCodes: ['department_head', 'system_admin'],
          scopeType: 'department',
        })
      );

  });

  it('does not allow out-of-scope staff to update another department field training', async () => {
    const { service, dataSource, authorization, training } = build(true);
    dataSource.query.mockResolvedValueOnce([{ departmentId: 'other-department' }]);
    authorization.assertScopedPermission.mockRejectedValue(
    new ForbiddenException(),
    );
    training.findOneBy.mockResolvedValue({
    id: 'training-1',
    studentUserId: 'student-1',
    requiredHours: 100,
    completedHours: 0,
    status: 'planned',
    });

    await expect(
    service.updateTraining('training-1', 10, 'active', undefined, active),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(training.save).not.toHaveBeenCalled();
  });

  it('rejects field training for students without an active department placement', async () => {
    const { service, dataSource, training } = build(true);
    dataSource.query.mockResolvedValueOnce([]);

    await expect(
    service.createTraining(
      'student-1',
      'Placement site',
      'Supervisor',
      '2026-12-01T00:00:00Z',
      '2027-01-01T00:00:00Z',
      100,
      active,
    ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(training.save).not.toHaveBeenCalled();
  });
});
