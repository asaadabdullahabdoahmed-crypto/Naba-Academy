import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AcademicWorkflowService } from './academic-workflow.service';

describe('AcademicWorkflowService', () => {
  const repo = () => ({ find: jest.fn(), findOne: jest.fn(), findOneBy: jest.fn(), create: jest.fn(), save: jest.fn() });
  const dataSource = { getRepository: jest.fn() } as never;
  const storage = {
    createSignedUploadUrl: jest.fn(),
    createSignedDownloadUrl: jest.fn(),
  } as never;

  it('blocks academic workflows when the feature flag is disabled', async () => {
    const config = { get: jest.fn().mockReturnValue(false) } as unknown as ConfigService;
    const service = new AcademicWorkflowService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, dataSource, config, storage,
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
      repo() as never, repo() as never, enrollments as never, dataSource, config, storage,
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
      repo() as never, repo() as never, repo() as never, dataSource, config, storage,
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
});
