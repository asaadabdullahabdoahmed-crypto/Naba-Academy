import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AssessmentService } from './assessment.service';

describe('AssessmentService', () => {
  const repository = () => ({ find: jest.fn(), findOne: jest.fn(), findOneByOrFail: jest.fn(), create: jest.fn(), save: jest.fn(), createQueryBuilder: jest.fn() });

  it('blocks all assessment reads when the feature flag is off', async () => {
    const config = { get: jest.fn().mockReturnValue(false) } as unknown as ConfigService;
    const service = new AssessmentService(
      repository() as never,
      repository() as never,
      repository() as never,
      repository() as never,
      repository() as never,
      repository() as never,
      config,
    );

    await expect(service.listForStudent({ id: 'student' } as never)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a student whose account is not active', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const examinations = repository();
    const service = new AssessmentService(
      examinations as never,
      repository() as never,
      repository() as never,
      repository() as never,
      repository() as never,
      repository() as never,
      config,
    );

    await expect(service.startAttempt('11111111-1111-4111-8111-111111111111', {
      consentAccepted: true,
      consentVersion: 'naba-proctoring-v1',
      readiness: { camera: true, microphone: true, network: true },
    }, { id: 'student', accountStatus: 'pending_verification' } as never)).rejects.toThrow('Student account is not active');
  });

  it('rejects unowned attempt mutation', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const attempts = repository();
    attempts.findOne.mockResolvedValue(null);
    const service = new AssessmentService(
      repository() as never,
      repository() as never,
      attempts as never,
      repository() as never,
      repository() as never,
      repository() as never,
      config,
    );

    await expect(service.saveAnswer(
      '22222222-2222-4222-8222-222222222222',
      { questionId: '33333333-3333-4333-8333-333333333333', answerPayload: { selectedIndex: 0 } },
      { id: 'student', accountStatus: 'active' } as never,
    )).rejects.toThrow('Attempt is not owned');
  });

  it('rejects saving an answer after the server timer expires', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const attempts = repository();
    attempts.findOne.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      examinationId: '11111111-1111-4111-8111-111111111111',
      studentUserId: 'student',
      status: 'in_progress',
      serverEndsAt: new Date(Date.now() - 1_000),
    });
    const service = new AssessmentService(
      repository() as never,
      repository() as never,
      attempts as never,
      repository() as never,
      repository() as never,
      repository() as never,
      config,
    );

    await expect(service.saveAnswer(
      '22222222-2222-4222-8222-222222222222',
      { questionId: '33333333-3333-4333-8333-333333333333', answerPayload: { selectedIndex: 0 } },
      { id: 'student', accountStatus: 'active' } as never,
    )).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recovers duplicate-answer upserts from a database unique conflict', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const attempts = repository();
    attempts.findOne.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      examinationId: '11111111-1111-4111-8111-111111111111',
      studentUserId: 'student',
      status: 'in_progress',
      serverEndsAt: new Date(Date.now() + 60_000),
    });
    const questions = repository();
    questions.findOne.mockResolvedValue({ id: '33333333-3333-4333-8333-333333333333' });
    const answers = repository();
    const existing = { attemptId: '22222222-2222-4222-8222-222222222222', questionId: '33333333-3333-4333-8333-333333333333', answerPayload: { selectedIndex: 1 } };
    answers.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    answers.save
      .mockRejectedValueOnce({ code: '23505' })
      .mockResolvedValueOnce(existing);
    const service = new AssessmentService(
      repository() as never,
      questions as never,
      attempts as never,
      answers as never,
      repository() as never,
      repository() as never,
      config,
    );

    await expect(service.saveAnswer(
      '22222222-2222-4222-8222-222222222222',
      { questionId: '33333333-3333-4333-8333-333333333333', answerPayload: { selectedIndex: 0 } },
      { id: 'student', accountStatus: 'active' } as never,
    ).then((result) => result.saved)).resolves.toBe(true);

    expect(answers.save).toHaveBeenCalled();
  });

  it('reconnects to an existing active attempt before enforcing max-attempt limits', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const examinations = repository();
    examinations.findOne.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      sectionId: '44444444-4444-4444-8444-444444444444',
      status: 'scheduled',
      startsAt: new Date(Date.now() - 60_000),
      endsAt: new Date(Date.now() + 60_000),
      durationMinutes: 30,
      maxAttempts: 1,
    });
    examinations.findOneByOrFail.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      durationMinutes: 30,
    });
    const enrollments = repository();
    enrollments.findOne.mockResolvedValue({ status: 'active' });
    const attempts = repository();
    attempts.find.mockResolvedValue([{
      id: '22222222-2222-4222-8222-222222222222',
      examinationId: '11111111-1111-4111-8111-111111111111',
      studentUserId: 'student',
      status: 'in_progress',
      serverEndsAt: new Date(Date.now() + 60_000),
      startedAt: new Date(),
    }]);
    const questions = repository();
    questions.find.mockResolvedValue([]);
    const answers = repository();
    answers.find.mockResolvedValue([]);
    const service = new AssessmentService(
      examinations as never,
      questions as never,
      attempts as never,
      answers as never,
      repository() as never,
      enrollments as never,
      config,
    );

    await expect(service.startAttempt(
      '11111111-1111-4111-8111-111111111111',
      { consentAccepted: true, consentVersion: 'naba-proctoring-v1', readiness: { camera: true, microphone: true, network: true } },
      { id: 'student', accountStatus: 'active' } as never,
    ).then((result) => result.attemptId)).resolves.toBe('22222222-2222-4222-8222-222222222222');
  });

  it('does not allow a global system administrator to bypass section assignment', async () => {
    const config = { get: jest.fn().mockReturnValue(true) } as unknown as ConfigService;
    const assignments = { findOne: jest.fn().mockResolvedValue(null) };
    const dataSource = {
      getRepository: jest.fn(() => assignments),
    };
    const service = new AssessmentService(
      repository() as never,
      repository() as never,
      repository() as never,
      repository() as never,
      repository() as never,
      repository() as never,
      config,
      dataSource as never,
    );

    await expect(service.createExamination({
      sectionId: '11111111-1111-4111-8111-111111111111',
      titleAr: 'اختبار',
      titleEn: 'Exam',
      type: 'quiz',
      durationMinutes: 30,
      maxAttempts: 1,
      totalMarks: 100,
      startsAt: new Date(Date.now() + 60_000).toISOString(),
      endsAt: new Date(Date.now() + 3600_000).toISOString(),
    }, {
      id: 'global-admin',
      accountStatus: 'active',
      emailVerifiedAt: new Date(),
    } as never)).rejects.toThrow('The instructor is not assigned');
  });
});

describe('Monitored examination readiness',()=>{
 it('requires hardware readiness for a monitored exam',async()=>{
  const repo=()=>({findOne:jest.fn(),find:jest.fn()});const exams=repo();exams.findOne.mockResolvedValue({id:'exam',status:'scheduled',requiresProctoring:true});
  const service=new AssessmentService(exams as never,repo() as never,repo() as never,repo() as never,repo() as never,repo() as never,{get:()=>true} as never);
  await expect(service.startAttempt('exam',{consentAccepted:true,consentVersion:'v1',readiness:{camera:false,microphone:false,network:true}},{id:'student',accountStatus:'active'} as never)).rejects.toThrow('Camera, microphone, and network readiness');
 });
 it('does not gate a normal exam on camera access',async()=>{
  const repo=()=>({findOne:jest.fn(),find:jest.fn()});const exams=repo();exams.findOne.mockResolvedValue({id:'exam',status:'scheduled',requiresProctoring:false,startsAt:new Date(Date.now()-1000),endsAt:new Date(Date.now()+60000)});
  const enrollments=repo();enrollments.findOne.mockResolvedValue(null);
  const service=new AssessmentService(exams as never,repo() as never,repo() as never,repo() as never,repo() as never,enrollments as never,{get:()=>true} as never);
  await expect(service.startAttempt('exam',{consentAccepted:true,consentVersion:'v1',readiness:{camera:false,microphone:false,network:true}},{id:'student',accountStatus:'active'} as never)).rejects.toThrow('Student is not enrolled');
 });
});
