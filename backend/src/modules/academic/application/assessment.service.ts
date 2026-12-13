import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { UserEntity } from '../../identity/infrastructure/persistence/entities/user.entity';
import { AcademicStudentEnrollmentEntity } from '../infrastructure/persistence/academic-operations.entity';
import {
  ExaminationAnswerEntity,
  ExaminationAttemptEntity,
  ExaminationEntity,
  ExaminationProctorEventEntity,
  ExaminationQuestionEntity,
  ExaminationQuestionBankEntity,
  ExaminationBankQuestionEntity,
} from '../infrastructure/persistence/assessment.entity';
import { SaveAnswerDto, SubmitAttemptDto, ProctorEventDto } from '../presentation/dto/assessment.dto';
import { AcademicTeacherSectionAssignmentEntity, AcademicSectionEntity } from '../infrastructure/persistence/academic-operations.entity';
import { UserRoleAssignmentEntity } from '../../identity/infrastructure/persistence/entities/user-role-assignment.entity';

@Injectable()
export class AssessmentService {
  constructor(
    @InjectRepository(ExaminationEntity) private readonly examinations: Repository<ExaminationEntity>,
    @InjectRepository(ExaminationQuestionEntity) private readonly questions: Repository<ExaminationQuestionEntity>,
    @InjectRepository(ExaminationAttemptEntity) private readonly attempts: Repository<ExaminationAttemptEntity>,
    @InjectRepository(ExaminationAnswerEntity) private readonly answers: Repository<ExaminationAnswerEntity>,
    @InjectRepository(ExaminationProctorEventEntity) private readonly proctorEvents: Repository<ExaminationProctorEventEntity>,
    @InjectRepository(AcademicStudentEnrollmentEntity) private readonly enrollments: Repository<AcademicStudentEnrollmentEntity>,
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource?: DataSource,
  ) {}

  private assertEnabled(): void {
    if (this.config.get<boolean>('assessment.enabled') !== true) {
      throw new ForbiddenException({
        code: 'ASSESSMENTS_DISABLED',
        message: 'Assessment workflows are not enabled.',
      });
    }
  }

  async listForStudent(user: UserEntity) {
    this.assertEnabled();
    const enrollmentSectionIds = await this.enrollments
      .createQueryBuilder('enrollment')
      .select('enrollment.sectionId', 'sectionId')
      .where('enrollment.studentUserId = :studentId', { studentId: user.id })
      .andWhere('enrollment.status = :status', { status: 'active' })
      .getRawMany<{ sectionId: string }>();

    const sectionIds = enrollmentSectionIds.map((row) => row.sectionId);
    if (!sectionIds.length) return [];
    return this.examinations.find({
      where: sectionIds.map((sectionId) => ({ sectionId, status: 'scheduled' })),
      order: { startsAt: 'ASC' },
    });
  }

  async listPublishedResultsForStudent(user: UserEntity) {
    this.assertEnabled();
    if (user.accountStatus !== 'active') throw new ForbiddenException('Student account is not active.');
    const attempts = await this.attempts
      .createQueryBuilder('attempt')
      .innerJoinAndSelect('attempt.examination', 'examination')
      .where('attempt.studentUserId = :studentId', { studentId: user.id })
      .andWhere('attempt.status = :status', { status: 'published' })
      .orderBy('attempt.publishedAt', 'DESC')
      .getMany();
    return attempts.map((attempt) => ({
      attemptId: attempt.id,
      examinationId: attempt.examinationId,
      titleAr: attempt.examination.titleAr,
      titleEn: attempt.examination.titleEn,
      type: attempt.examination.type,
      totalMarks: attempt.examination.totalMarks,
      score: attempt.score,
      approvedAt: attempt.approvedAt,
      publishedAt: attempt.publishedAt,
    }));
  }

  async getForStudent(examinationId: string, user: UserEntity) {
    this.assertEnabled();
    const examination = await this.examinations.findOneBy({ id: examinationId });
    if (!examination) throw new NotFoundException('Examination not found.');
    const enrolled = await this.enrollments.findOne({
      where: { sectionId: examination.sectionId, studentUserId: user.id, status: 'active' },
    });
    if (!enrolled) throw new ForbiddenException('Student is not enrolled in this examination section.');
    return examination;
  }

  async listForInstructor(user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipalForAssessment(user);
    if (!this.dataSource) throw new ForbiddenException('Assessment persistence is unavailable.');
    const assignments = await this.dataSource.getRepository(AcademicTeacherSectionAssignmentEntity).find({
      where: {
        teacherUserId: user.id,
        status: 'active',
        revokedAt: IsNull(),
        assignedAt: LessThanOrEqual(new Date()),
      },
    });
    if (!assignments.length) return [];
    const authorizedAssignments: AcademicTeacherSectionAssignmentEntity[] = [];
    for (const assignment of assignments) {
      try {
        await this.assertAssignedInstructor(
          assignment.sectionId,
          user,
          'academic.assessments.manage',
        );
        authorizedAssignments.push(assignment);
      } catch (error) {
        if (!(error instanceof ForbiddenException)) throw error;
      }
    }
    const sectionIds = authorizedAssignments.map((assignment) => assignment.sectionId);
    if (!sectionIds.length) return [];
    return this.examinations
      .createQueryBuilder('examination')
      .where('examination.sectionId IN (:...sectionIds)', { sectionIds })
      .orderBy('examination.startsAt', 'ASC')
      .getMany();
  }

  private async assertActivePrincipalForAssessment(user: UserEntity): Promise<void> {
    if (user.accountStatus !== 'active' || !user.emailVerifiedAt) {
      throw new ForbiddenException('An active authenticated identity is required.');
    }
  }

  async startAttempt(examinationId: string, consent: { consentAccepted: boolean; consentVersion: string; readiness?: Record<string, unknown> }, user: UserEntity) {
    this.assertEnabled();
    if (user.accountStatus !== 'active') throw new ForbiddenException('Student account is not active.');
    if (!consent?.consentAccepted) throw new BadRequestException('Explicit proctoring consent is required.');
    if (!consent.consentVersion) throw new BadRequestException('A consent version is required.');
    if (!consent.readiness || (
      consent.readiness.camera !== true ||
      consent.readiness.microphone !== true ||
      consent.readiness.network !== true
    )) {
      throw new BadRequestException('Camera, microphone, and network readiness are required.');
    }

    const examination = await this.examinations.findOne({ where: { id: examinationId } });
    if (!examination) throw new NotFoundException('Examination not found.');
    if (examination.status !== 'scheduled') throw new BadRequestException('Examination is not available.');

    const now = new Date();
    if (now < examination.startsAt) throw new BadRequestException('Examination has not started.');
    if (now > examination.endsAt) throw new BadRequestException('Examination window has closed.');

    const eligible = await this.enrollments.findOne({
      where: { sectionId: examination.sectionId, studentUserId: user.id, status: 'active' },
    });
    if (!eligible) throw new ForbiddenException('Student is not enrolled in this examination section.');

    const existing = await this.attempts.find({
      where: { examinationId, studentUserId: user.id },
      order: { startedAt: 'DESC' },
    });
    const active = existing.find((attempt) => attempt.status === 'in_progress');
    if (active) {
      if (active.serverEndsAt <= now) return this.submitAttempt(active.id, user, {});
      return this.bootstrapAttempt(active);
    }
    if (existing.length >= examination.maxAttempts) {
      throw new BadRequestException('Maximum examination attempts reached.');
    }

    const scheduledEnd = new Date(now.getTime() + examination.durationMinutes * 60_000);
    const serverEndsAt = scheduledEnd < examination.endsAt ? scheduledEnd : examination.endsAt;
    try {
      const attempt = await this.attempts.save(this.attempts.create({
        examinationId,
        studentUserId: user.id,
        status: 'in_progress',
        startedAt: now,
        serverEndsAt,
        consentAccepted: true,
        consentVersion: consent.consentVersion,
        consentAcceptedAt: now,
        identityReviewStatus: 'pending',
      }));
      return this.bootstrapAttempt(attempt);
    } catch (error) {
      const dbError = error as { code?: string };
      if (dbError.code !== '23505') throw error;
      const concurrent = await this.attempts.findOne({
        where: { examinationId, studentUserId: user.id, status: 'in_progress' },
      });
      if (!concurrent) throw error;
      if (concurrent.serverEndsAt <= now) return this.submitAttempt(concurrent.id, user, {});
      return this.bootstrapAttempt(concurrent);
    }
  }

  private async bootstrapAttempt(attempt: ExaminationAttemptEntity) {
    const examination = await this.examinations.findOneByOrFail({ id: attempt.examinationId });
    const questionRows = await this.questions.find({
      where: { examinationId: attempt.examinationId },
      order: { displayOrder: 'ASC' },
    });
    const savedAnswerRows = await this.answers.find({
      where: { attemptId: attempt.id },
      order: { updatedAt: 'ASC' },
    });
    const remainingSeconds = Math.max(0, Math.floor((attempt.serverEndsAt.getTime() - Date.now()) / 1000));
    return {
      attemptId: attempt.id,
      examId: attempt.examinationId,
      startTime: attempt.startedAt,
      durationMinutes: examination.durationMinutes,
      remainingSeconds,
      serverEndsAt: attempt.serverEndsAt,
      savedAnswers: savedAnswerRows.map((answer) => ({
        questionId: answer.questionId,
        answerPayload: answer.answerPayload,
      })),
      questions: questionRows.map((question, index) => ({
        id: question.id,
        questionNumber: index + 1,
        questionType: question.questionType,
        textAr: question.textAr,
        textEn: question.textEn,
        optionsAr: question.optionsAr,
        optionsEn: question.optionsEn,
        points: question.points,
      })),
    };
  }

  async saveAnswer(attemptId: string, dto: SaveAnswerDto, user: UserEntity) {
    this.assertEnabled();
    const attempt = await this.ownedActiveAttempt(attemptId, user);
    const question = await this.questions.findOne({
      where: { id: dto.questionId, examinationId: attempt.examinationId },
    });
    if (!question) throw new NotFoundException('Question not found for this examination.');

    const existing = await this.answers.findOne({ where: { attemptId, questionId: dto.questionId } });
    if (existing) {
      existing.answerPayload = dto.answerPayload;
      await this.answers.save(existing);
    } else {
      try {
        await this.answers.save(this.answers.create({
          attemptId,
          questionId: dto.questionId,
          answerPayload: dto.answerPayload,
        }));
      } catch (error) {
        const dbError = error as { code?: string };
        if (dbError.code !== '23505') throw error;
        const concurrent = await this.answers.findOne({ where: { attemptId, questionId: dto.questionId } });
        if (!concurrent) throw error;
        concurrent.answerPayload = dto.answerPayload;
        await this.answers.save(concurrent);
      }
    }
    return { saved: true, questionId: dto.questionId, savedAt: new Date() };
  }

  async submitAttempt(attemptId: string, user: UserEntity, dto: SubmitAttemptDto) {
    this.assertEnabled();
    const attempt = await this.ownedAttempt(attemptId, user);
    if (attempt.status !== 'in_progress') {
      return { attemptId, submittedAt: attempt.submittedAt, status: attempt.status };
    }
    if (attempt.serverEndsAt <= new Date()) {
      // Expiry is server-authoritative: an expired attempt is still finalized, not silently extended.
    } else if (dto.answers) {
      for (const answer of dto.answers) await this.saveAnswer(attemptId, answer, user);
    }

    const questionRows = await this.questions.find({ where: { examinationId: attempt.examinationId } });
    const answerRows = await this.answers.find({ where: { attemptId } });
    let objectiveScore = 0;
    let requiresManualGrading = false;

    for (const answer of answerRows) {
      const question = questionRows.find((row) => row.id === answer.questionId);
      if (!question) continue;
      if (question.questionType === 'short_answer') {
        requiresManualGrading = true;
        continue;
      }
      const payload = answer.answerPayload as { selectedIndex?: number; value?: boolean };
      const correct = question.correctAnswer as { selectedIndex?: number; value?: boolean } | null;
      if (correct && (
        (typeof payload.selectedIndex === 'number' && payload.selectedIndex === correct.selectedIndex) ||
        (typeof payload.value === 'boolean' && payload.value === correct.value)
      )) {
        objectiveScore += question.points;
        answer.awardedPoints = question.points;
      } else {
        answer.awardedPoints = 0;
      }
      await this.answers.save(answer);
    }

    attempt.submittedAt = new Date();
    attempt.status = requiresManualGrading ? 'grading' : 'graded';
    attempt.score = requiresManualGrading ? null : objectiveScore;
    await this.attempts.save(attempt);
    return {
      attemptId,
      submittedAt: attempt.submittedAt,
      status: requiresManualGrading ? 'UNDER_GRADING' : 'GRADED',
      scorePublished: !requiresManualGrading,
    };
  }

  async recordProctorEvent(attemptId: string, dto: ProctorEventDto, user: UserEntity) {
    this.assertEnabled();
    await this.ownedActiveAttempt(attemptId, user);
    const retentionUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await this.proctorEvents.save(this.proctorEvents.create({
      attemptId,
      eventType: dto.eventType,
      severity: dto.severity,
      details: dto.details || null,
      retentionUntil,
    }));
    return { recorded: true };
  }

  private async assertAssignedInstructor(
    sectionId: string,
    user: UserEntity,
    permissionCode = 'academic.assessments.manage',
  ): Promise<void> {
    if (user.accountStatus !== 'active' || !user.emailVerifiedAt) {
      throw new ForbiddenException('An active authenticated instructor identity is required.');
    }
    if (!this.dataSource) throw new ForbiddenException('Assessment persistence is unavailable.');
    const section = await this.dataSource.getRepository(AcademicSectionEntity).findOne({
      where: { id: sectionId },
      relations: { courseOffering: { course: true } },
    });
    if (!section) throw new NotFoundException('Academic section not found.');
    const departmentId = section.courseOffering.course.departmentId;
    const roleAssignments = await this.dataSource
      .getRepository(UserRoleAssignmentEntity)
      .find({
        where: {
          userId: user.id,
          revokedAt: IsNull(),
          assignedAt: LessThanOrEqual(new Date()),
        },
        relations: { role: true },
      });
    const instructors = roleAssignments.filter(
      (assignment) =>
        assignment.role?.code === 'instructor' &&
        assignment.scopeType === 'department' &&
        assignment.scopeId === departmentId,
    );
    if (instructors.length !== 1) {
      throw new ForbiddenException('An exact active instructor department assignment is required.');
    }
    const grants: Array<{ granted: boolean }> = await this.dataSource.query(
      `SELECT EXISTS (
         SELECT 1 FROM role_permissions rp
         JOIN permissions p ON p.id=rp.permission_id
         WHERE rp.role_id=$1 AND p.code=$2
       ) AS granted`,
      [instructors[0].roleId, permissionCode],
    );
    if (grants[0]?.granted !== true) {
      throw new ForbiddenException('The required assessment permission is not granted.');
    }
    const assignment = await this.dataSource.getRepository(AcademicTeacherSectionAssignmentEntity).findOne({
      where: {
        sectionId,
        teacherUserId: user.id,
        status: 'active',
        revokedAt: IsNull(),
        assignedAt: LessThanOrEqual(new Date()),
      },
    });
    if (!assignment) throw new ForbiddenException('The instructor is not assigned to this section.');
  }

  private async assertExaminationInstructor(
    examinationId: string,
    user: UserEntity,
    permissionCode = 'academic.assessments.manage',
  ): Promise<ExaminationEntity> {
    const examination = await this.examinations.findOne({ where: { id: examinationId } });
    if (!examination) throw new NotFoundException('Examination not found.');
    await this.assertAssignedInstructor(examination.sectionId, user, permissionCode);
    return examination;
  }

  async createExamination(input: {
    sectionId: string;
    titleAr: string;
    titleEn: string;
    type: 'quiz' | 'midterm' | 'final';
    durationMinutes: number;
    maxAttempts: number;
    totalMarks: number;
    startsAt: string;
    endsAt: string;
    requiresProctoring?: boolean;
    instructions?: Record<string, string[]>;
  }, user: UserEntity) {
    this.assertEnabled();
    await this.assertAssignedInstructor(input.sectionId, user, 'academic.assessments.manage');
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || startsAt <= new Date() || endsAt <= startsAt) {
      throw new BadRequestException('A valid future examination window is required.');
    }
    if (!this.dataSource) throw new ForbiddenException('Assessment persistence is unavailable.');
    const section = await this.dataSource.getRepository(AcademicSectionEntity).findOneBy({ id: input.sectionId });
    if (!section) throw new NotFoundException('Academic section not found.');
    const examination = this.examinations.create({
      sectionId: input.sectionId,
      titleAr: input.titleAr,
      titleEn: input.titleEn,
      type: input.type,
      durationMinutes: input.durationMinutes,
      maxAttempts: input.maxAttempts,
      totalMarks: input.totalMarks,
      startsAt,
      endsAt,
      status: 'draft',
      requiresProctoring: input.requiresProctoring === true,
      instructions: input.instructions || null,
      createdByUserId: user.id,
    });
    return this.examinations.save(examination);
  }

  async addExaminationQuestion(examinationId: string, input: {
    questionType: 'multiple_choice' | 'true_false' | 'short_answer';
    textAr: string;
    textEn: string;
    optionsAr?: string[];
    optionsEn?: string[];
    correctAnswer?: Record<string, unknown>;
    points: number;
    displayOrder: number;
  }, user: UserEntity) {
    this.assertEnabled();
    const examination = await this.assertExaminationInstructor(examinationId, user);
    if (examination.status !== 'draft') throw new BadRequestException('Questions can only be changed while the examination is a draft.');
    const existing = await this.questions.findOne({ where: { examinationId, displayOrder: input.displayOrder } });
    if (existing) throw new BadRequestException('A question already uses this display order.');
    const question = this.questions.create({
      examinationId,
      questionType: input.questionType,
      textAr: input.textAr,
      textEn: input.textEn,
      optionsAr: input.optionsAr || null,
      optionsEn: input.optionsEn || null,
      correctAnswer: input.correctAnswer || null,
      points: input.points,
      displayOrder: input.displayOrder,
    });
    return this.questions.save(question);
  }

  async scheduleExamination(examinationId: string, user: UserEntity) {
    this.assertEnabled();
    const examination = await this.assertExaminationInstructor(examinationId, user);
    if (examination.status !== 'draft') throw new BadRequestException('Only a draft examination can be scheduled.');
    if (examination.startsAt <= new Date()) throw new BadRequestException('Examination start time must be in the future.');
    const count = await this.questions.count({ where: { examinationId } });
    if (count === 0) throw new BadRequestException('Add at least one question before scheduling.');
    const sum = await this.questions.sum('points', { examinationId });
    if (sum !== examination.totalMarks) throw new BadRequestException('Question points must equal total marks.');
    examination.status = 'scheduled';
    return this.examinations.save(examination);
  }

  async createQuestionBank(sectionId: string, titleAr: string, titleEn: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertAssignedInstructor(sectionId, user, 'academic.assessments.manage');
    if (!this.dataSource) throw new ForbiddenException('Assessment persistence is unavailable.');
    const bank = this.dataSource.getRepository(ExaminationQuestionBankEntity).create({
      sectionId,
      titleAr,
      titleEn,
      createdByUserId: user.id,
    });
    return this.dataSource.getRepository(ExaminationQuestionBankEntity).save(bank);
  }

  async addBankQuestion(bankId: string, input: {
    questionType: 'multiple_choice' | 'true_false' | 'short_answer';
    textAr: string;
    textEn: string;
    optionsAr?: string[];
    optionsEn?: string[];
    correctAnswer?: Record<string, unknown>;
    points: number;
    displayOrder: number;
  }, user: UserEntity) {
    this.assertEnabled();
    if (!this.dataSource) throw new ForbiddenException('Assessment persistence is unavailable.');
    const bankRepo = this.dataSource.getRepository(ExaminationQuestionBankEntity);
    const bank = await bankRepo.findOneBy({ id: bankId });
    if (!bank) throw new NotFoundException('Question bank not found.');
    await this.assertAssignedInstructor(bank.sectionId, user, 'academic.assessments.manage');
    const repo = this.dataSource.getRepository(ExaminationBankQuestionEntity);
    const existing = await repo.findOne({ where: { bankId, displayOrder: input.displayOrder } });
    if (existing) throw new BadRequestException('A bank question already uses this display order.');
    return repo.save(repo.create({ ...input, bankId }));
  }

  async listQuestionBanks(sectionId: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertAssignedInstructor(sectionId, user, 'academic.assessments.manage');
    if (!this.dataSource) throw new ForbiddenException('Assessment persistence is unavailable.');
    const banks = await this.dataSource.getRepository(ExaminationQuestionBankEntity).find({
      where: { sectionId },
      order: { createdAt: 'DESC' },
    });
    const repo = this.dataSource.getRepository(ExaminationBankQuestionEntity);
    return Promise.all(banks.map(async (bank) => ({
      ...bank,
      questions: await repo.find({ where: { bankId: bank.id }, order: { displayOrder: 'ASC' } }),
    })));
  }

  async listGradingAttempts(examinationId: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertExaminationInstructor(examinationId, user, 'academic.grades.manage');
    return this.attempts.find({
      where: { examinationId },
      order: { startedAt: 'ASC' },
    });
  }

  async getManualAnswers(attemptId: string, user: UserEntity) {
    this.assertEnabled();
    const attempt = await this.attempts.findOneBy({ id: attemptId });
    if (!attempt) throw new NotFoundException('Attempt not found.');
    await this.assertExaminationInstructor(attempt.examinationId, user, 'academic.grades.manage');
    const questions = await this.questions.find({
      where: { examinationId: attempt.examinationId, questionType: 'short_answer' },
      order: { displayOrder: 'ASC' },
    });
    const answerRows = await this.answers.find({ where: { attemptId } });
    return {
      attemptId,
      status: attempt.status,
      score: attempt.score,
      answers: answerRows
        .filter((answer) => questions.some((question) => question.id === answer.questionId))
        .map((answer) => ({
          answerId: answer.id,
          questionId: answer.questionId,
          question: questions.find((question) => question.id === answer.questionId),
          answerPayload: answer.answerPayload,
          awardedPoints: answer.awardedPoints,
          graderNotes: answer.graderNotes,
        })),
    };
  }

  async gradeManualAnswer(answerId: string, awardedPoints: number, graderNotes: string | undefined, user: UserEntity) {
    this.assertEnabled();
    const answer = await this.answers.findOne({ where: { id: answerId }, relations: ['attempt'] });
    if (!answer) throw new NotFoundException('Answer not found.');
    await this.assertExaminationInstructor(answer.attempt.examinationId, user, 'academic.grades.manage');
    const question = await this.questions.findOneBy({ id: answer.questionId });
    if (!question || question.questionType !== 'short_answer') {
      throw new BadRequestException('Only short-answer items can be manually graded.');
    }
    if (awardedPoints > question.points) throw new BadRequestException('Awarded points exceed the question maximum.');
    answer.awardedPoints = awardedPoints;
    answer.graderNotes = graderNotes || null;
    answer.gradedByUserId = user.id;
    answer.gradedAt = new Date();
    await this.answers.save(answer);

    const allAnswers = await this.answers.find({ where: { attemptId: answer.attemptId } });
    const attempt = await this.attempts.findOneByOrFail({ id: answer.attemptId });
    const manualComplete = allAnswers.every((row) => row.awardedPoints !== null);
    if (manualComplete) {
      const objectiveAndManual = allAnswers.reduce((sum, row) => sum + (row.awardedPoints || 0), 0);
      attempt.score = objectiveAndManual;
      attempt.status = 'graded';
      await this.attempts.save(attempt);
    }
    return { graded: true, manualComplete };
  }

  async approveAttempt(attemptId: string, user: UserEntity) {
    this.assertEnabled();
    const attempt = await this.attempts.findOneBy({ id: attemptId });
    if (!attempt) throw new NotFoundException('Attempt not found.');
    await this.assertExaminationInstructor(attempt.examinationId, user, 'academic.grades.manage');
    if (attempt.status !== 'graded') throw new BadRequestException('The attempt must be fully graded before approval.');
    attempt.approvedByUserId = user.id;
    attempt.approvedAt = new Date();
    await this.attempts.save(attempt);
    return { approved: true };
  }

  async publishExamination(examinationId: string, user: UserEntity) {
    this.assertEnabled();
    const examination = await this.assertExaminationInstructor(examinationId, user);
    const attempts = await this.attempts.find({ where: { examinationId } });
    const pending = attempts.some((attempt) => attempt.status !== 'graded' || !attempt.approvedAt);
    if (pending) throw new BadRequestException('All submitted attempts must be graded and approved before publication.');
    for (const attempt of attempts) {
      attempt.status = 'published';
      attempt.publishedAt = new Date();
    }
    if (attempts.length) await this.attempts.save(attempts);
    examination.status = 'published';
    await this.examinations.save(examination);
    return { published: true };
  }

  async listProctorEvents(examinationId: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertExaminationInstructor(examinationId, user);
    if (!this.dataSource) throw new ForbiddenException('Assessment persistence is unavailable.');
    return this.dataSource
      .getRepository(ExaminationProctorEventEntity)
      .createQueryBuilder('event')
      .innerJoin('event.attempt', 'attempt')
      .where('attempt.examinationId = :examinationId', { examinationId })
      .orderBy('event.occurredAt', 'DESC')
      .getMany();
  }

  async reviewProctorEvent(eventId: string, reviewStatus: 'reviewed' | 'dismissed', reviewNotes: string | undefined, user: UserEntity) {
    this.assertEnabled();
    if (!this.dataSource) throw new ForbiddenException('Assessment persistence is unavailable.');
    const event = await this.dataSource.getRepository(ExaminationProctorEventEntity).findOne({
      where: { id: eventId },
      relations: ['attempt'],
    });
    if (!event) throw new NotFoundException('Proctor event not found.');
    await this.assertExaminationInstructor(event.attempt.examinationId, user);
    event.reviewStatus = reviewStatus;
    event.reviewedByUserId = user.id;
    event.reviewedAt = new Date();
    event.reviewNotes = reviewNotes || null;
    await this.dataSource.getRepository(ExaminationProctorEventEntity).save(event);
    return { reviewed: true };
  }

  async reviewIdentity(attemptId: string, status: 'verified' | 'rejected', reviewNotes: string | undefined, user: UserEntity) {
    this.assertEnabled();
    const attempt = await this.attempts.findOneBy({ id: attemptId });
    if (!attempt) throw new NotFoundException('Attempt not found.');
    await this.assertExaminationInstructor(attempt.examinationId, user);
    if (attempt.identityReviewStatus === 'verified' && status === 'rejected') {
      throw new BadRequestException('A verified identity cannot be changed to rejected.');
    }
    attempt.identityReviewStatus = status;
    attempt.identityReviewedByUserId = user.id;
    attempt.identityReviewedAt = new Date();
    await this.attempts.save(attempt);
    if (reviewNotes) {
      await this.proctorEvents.save(this.proctorEvents.create({
        attemptId,
        eventType: 'identity_review',
        severity: status === 'rejected' ? 'critical' : 'info',
        details: { status, reviewNotes },
        retentionUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      }));
    }
    return { identityReviewStatus: status };
  }

  async purgeExpiredProctorEvents(user: UserEntity) {
    this.assertEnabled();
    if (!this.dataSource || user.accountStatus !== 'active') throw new ForbiddenException('Privacy cleanup is unavailable.');
    if (!user.emailVerifiedAt) throw new ForbiddenException('An active verified identity is required.');
    const authorized: Array<{ allowed: boolean }> = await this.dataSource.query(
      `SELECT EXISTS (
         SELECT 1
         FROM user_role_assignments ura
         JOIN roles r ON r.id=ura.role_id
         JOIN role_permissions rp ON rp.role_id=r.id
         JOIN permissions p ON p.id=rp.permission_id
         WHERE ura.user_id=$1 AND r.code='system_admin'
           AND ura.scope_type='global' AND ura.scope_id IS NULL
           AND ura.revoked_at IS NULL AND ura.assigned_at <= now()
           AND p.code='academic.security.manage'
       ) AS allowed`,
      [user.id],
    );
    if (authorized[0]?.allowed !== true) {
      throw new ForbiddenException('An explicitly authorized global system administrator is required.');
    }
    const result = await this.dataSource
      .getRepository(ExaminationProctorEventEntity)
      .createQueryBuilder()
      .delete()
      .where('retention_until IS NOT NULL')
      .andWhere('retention_until <= now()')
      .execute();
    return { deleted: result.affected || 0 };
  }

  private async ownedAttempt(attemptId: string, user: UserEntity) {
    const attempt = await this.attempts.findOne({ where: { id: attemptId, studentUserId: user.id } });
    if (!attempt) throw new ForbiddenException('Attempt is not owned by this student.');
    return attempt;
  }

  private async ownedActiveAttempt(attemptId: string, user: UserEntity) {
    const attempt = await this.ownedAttempt(attemptId, user);
    if (attempt.status !== 'in_progress') throw new BadRequestException('Attempt is no longer active.');
    if (attempt.serverEndsAt <= new Date()) throw new BadRequestException('Attempt time has expired.');
    return attempt;
  }

  async authorizeProctoringAttempt(attemptId: string, user: UserEntity): Promise<{ attempt: ExaminationAttemptEntity; examination: ExaminationEntity }> {
    this.assertEnabled();
    const attempt = await this.ownedActiveAttempt(attemptId, user);
    const examination = await this.examinations.findOneByOrFail({ id: attempt.examinationId });
    if (!examination.requiresProctoring) throw new ForbiddenException('Live proctoring is not required for this examination.');
    return { attempt, examination };
  }

  async authorizeProctoringExamination(examinationId: string, attemptId: string, user: UserEntity): Promise<{ attempt: ExaminationAttemptEntity; examination: ExaminationEntity }> {
    this.assertEnabled();
    const examination = await this.assertExaminationInstructor(examinationId, user);
    if (!examination.requiresProctoring) throw new ForbiddenException('Live proctoring is not required for this examination.');
    const attempt = await this.attempts.findOne({
      where: { id: attemptId, examinationId, status: 'in_progress' },
    });
    if (!attempt) throw new ForbiddenException('Attempt is not active in this examination.');
    if (attempt.serverEndsAt <= new Date()) throw new ForbiddenException('Attempt time has expired.');
    return { attempt, examination };
  }
}
