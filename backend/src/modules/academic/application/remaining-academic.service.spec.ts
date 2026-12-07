import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
    const dataSource = {
      query: jest.fn().mockResolvedValue(undefined),
      getRepository: jest.fn().mockReturnValue(enrollments),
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
      repo() as never,
      repo() as never,
      repo() as never,
      repo() as never,
      calendar as never,
      repo() as never,
      repo() as never,
      dataSource as never,
      { get: jest.fn().mockReturnValue(enabled) } as unknown as ConfigService,
    );
    return { service, repositories, enrollments, dataSource, projects };
  };

  it('fails closed when remaining academic modules are disabled', async () => {
    await expect(
      build(false).service.createTicket('general', 'Test', 'Description', 'normal', active),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires an exact department scope for department calendar events', async () => {
    const { service, repositories } = build(true);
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
    const { service, repositories } = build(true);
    const sectionId = '44444444-4444-4444-8444-444444444444';
    const moduleId = '22222222-2222-4222-8222-222222222222';
    const lessonId = '33333333-3333-4333-8333-333333333333';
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
});
