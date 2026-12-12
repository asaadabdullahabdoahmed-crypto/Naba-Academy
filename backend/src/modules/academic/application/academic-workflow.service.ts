import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { OBJECT_STORAGE, ObjectStorage } from '../../../infrastructure/storage/storage.interface';
import { UserEntity } from '../../identity/infrastructure/persistence/entities/user.entity';
import {
  AcademicAssignmentEntity,
  AcademicAssignmentSubmissionEntity,
  AcademicAttendanceSessionEntity,
  AcademicAttendanceRecordEntity,
  AcademicGradeAppealEntity,
  AcademicIntegrityViolationEntity,
} from '../infrastructure/persistence/academic-workflow.entity';
import { AcademicStudentEnrollmentEntity, AcademicTeacherSectionAssignmentEntity } from '../infrastructure/persistence/academic-operations.entity';

@Injectable()
export class AcademicWorkflowService {
  constructor(
    @InjectRepository(AcademicAssignmentEntity) private readonly assignments: Repository<AcademicAssignmentEntity>,
    @InjectRepository(AcademicAssignmentSubmissionEntity) private readonly submissions: Repository<AcademicAssignmentSubmissionEntity>,
    @InjectRepository(AcademicAttendanceSessionEntity) private readonly attendanceSessions: Repository<AcademicAttendanceSessionEntity>,
    @InjectRepository(AcademicAttendanceRecordEntity) private readonly attendanceRecords: Repository<AcademicAttendanceRecordEntity>,
    @InjectRepository(AcademicGradeAppealEntity) private readonly appeals: Repository<AcademicGradeAppealEntity>,
    @InjectRepository(AcademicIntegrityViolationEntity) private readonly violations: Repository<AcademicIntegrityViolationEntity>,
    @InjectRepository(AcademicStudentEnrollmentEntity) private readonly enrollments: Repository<AcademicStudentEnrollmentEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  private assertEnabled(): void {
    if (this.config.get<boolean>('academicWorkflows.enabled') !== true) {
      throw new ForbiddenException({ code: 'ACADEMIC_WORKFLOWS_DISABLED', message: 'Academic workflows are not enabled.' });
    }
  }

  private async assertActivePrincipal(user: UserEntity): Promise<void> {
    if (!user || user.accountStatus !== 'active' || !user.emailVerifiedAt) {
      throw new ForbiddenException('An active authenticated identity is required.');
    }
  }

  private async assertAssignedInstructor(sectionId: string, user: UserEntity): Promise<void> {
    await this.assertActivePrincipal(user);
    const assignment = await this.dataSource.getRepository(AcademicTeacherSectionAssignmentEntity).findOne({
      where: { sectionId, teacherUserId: user.id, status: 'active' },
    });
    if (!assignment) throw new ForbiddenException('The instructor is not assigned to this section.');
  }

  async createAssignment(input: {
    sectionId: string; titleAr: string; titleEn: string; briefAr: string; briefEn: string;
    dueAt: string; maxPoints: number; allowLate?: boolean;
  }, user: UserEntity) {
    this.assertEnabled();
    await this.assertAssignedInstructor(input.sectionId, user);
    const dueAt = new Date(input.dueAt);
    if (Number.isNaN(dueAt.getTime()) || dueAt <= new Date()) throw new BadRequestException('A future due date is required.');
    const assignment = this.assignments.create({
      sectionId: input.sectionId,
      titleAr: input.titleAr,
      titleEn: input.titleEn,
      briefAr: input.briefAr,
      briefEn: input.briefEn,
      dueAt,
      maxPoints: input.maxPoints,
      allowLate: input.allowLate === true,
      status: 'draft',
      createdByUserId: user.id,
    });
    return this.assignments.save(assignment);
  }

  async publishAssignment(assignmentId: string, user: UserEntity) {
    this.assertEnabled();
    const assignment = await this.assignments.findOneBy({ id: assignmentId });
    if (!assignment) throw new NotFoundException('Assignment not found.');
    await this.assertAssignedInstructor(assignment.sectionId, user);
    assignment.status = 'published';
    return this.assignments.save(assignment);
  }

  async submitAssignment(assignmentId: string, privateObjectKey: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    const assignment = await this.assignments.findOneBy({ id: assignmentId });
    if (!assignment) throw new NotFoundException('Assignment not found.');
    if (assignment.status !== 'published') throw new BadRequestException('Assignment is not open for submission.');
    const enrolled = await this.enrollments.findOne({
      where: { sectionId: assignment.sectionId, studentUserId: user.id, status: 'active' },
    });
    if (!enrolled) throw new ForbiddenException('Student is not enrolled in this section.');
    if (new Date() > assignment.dueAt && !assignment.allowLate) throw new BadRequestException('The submission deadline has passed.');
    const existing = await this.submissions.findOne({ where: { assignmentId, studentUserId: user.id } });
    if (existing) throw new BadRequestException('The assignment submission has already been recorded.');
    return this.submissions.save(this.submissions.create({
      assignmentId,
      studentUserId: user.id,
      privateObjectKey,
      status: 'submitted',
    }));
  }

  async createAssignmentUploadUrl(assignmentId: string, fileName: string, contentType: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    const assignment = await this.assignments.findOneBy({ id: assignmentId });
    if (!assignment) throw new NotFoundException('Assignment not found.');
    if (assignment.status !== 'published') throw new BadRequestException('Assignment is not open for submission.');
    const enrolled = await this.enrollments.findOne({
      where: { sectionId: assignment.sectionId, studentUserId: user.id, status: 'active' },
    });
    if (!enrolled) throw new ForbiddenException('Student is not enrolled in this section.');
    const safeName = fileName.replace(/[^A-Za-z0-9_.]/g, '-').replace(/^-+|-+$/g, '').slice(0, 180) || 'submission';
    const key = `assignments/${assignmentId}/${user.id}/${randomUUID()}-${safeName}`;
    const uploadUrl = await this.storage.createSignedUploadUrl(key, contentType || 'application/octet-stream', 900);
    return { key, uploadUrl, expiresInSeconds: 900 };
  }

  async createSubmissionDownloadUrl(submissionId: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    const submission = await this.submissions.findOne({ where: { id: submissionId }, relations: ['assignment'] });
    if (!submission) throw new NotFoundException('Submission not found.');
    if (submission.studentUserId !== user.id) {
      await this.assertAssignedInstructor(submission.assignment.sectionId, user);
    }
    const downloadUrl = await this.storage.createSignedDownloadUrl(submission.privateObjectKey, 900);
    return { key: submission.privateObjectKey, downloadUrl, expiresInSeconds: 900 };
  }

  async gradeSubmission(submissionId: string, awardedPoints: number, feedback: string | undefined, user: UserEntity) {
    this.assertEnabled();
    const submission = await this.submissions.findOne({ where: { id: submissionId }, relations: ['assignment'] });
    if (!submission) throw new NotFoundException('Submission not found.');
    await this.assertAssignedInstructor(submission.assignment.sectionId, user);
    if (awardedPoints > submission.assignment.maxPoints) throw new BadRequestException('Awarded points exceed the assignment maximum.');
    submission.awardedPoints = awardedPoints;
    submission.feedback = feedback || null;
    submission.status = 'graded';
    submission.gradedByUserId = user.id;
    submission.gradedAt = new Date();
    return this.submissions.save(submission);
  }

  async createAttendanceSession(sectionId: string, startsAt: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertAssignedInstructor(sectionId, user);
    const starts = new Date(startsAt);
    if (Number.isNaN(starts.getTime())) throw new BadRequestException('A valid attendance session time is required.');
    return this.attendanceSessions.save(this.attendanceSessions.create({
      sectionId,
      startsAt: starts,
      createdByUserId: user.id,
    }));
  }

  async recordAttendance(sessionId: string, studentUserId: string, status: 'present'|'late'|'absent'|'excused', notes: string | undefined, user: UserEntity) {
    this.assertEnabled();
    const session = await this.attendanceSessions.findOneBy({ id: sessionId });
    if (!session) throw new NotFoundException('Attendance session not found.');
    await this.assertAssignedInstructor(session.sectionId, user);
    if (session.closedAt) throw new BadRequestException('Attendance session is closed.');
    const existing = await this.attendanceRecords.findOne({ where: { sessionId, studentUserId } });
    if (existing) {
      existing.status = status;
      existing.notes = notes || null;
      existing.recordedByUserId = user.id;
      return this.attendanceRecords.save(existing);
    }
    return this.attendanceRecords.save(this.attendanceRecords.create({
      sessionId,
      studentUserId,
      status,
      notes: notes || null,
      recordedByUserId: user.id,
    }));
  }

  async closeAttendanceSession(sessionId: string, user: UserEntity) {
    this.assertEnabled();
    const session = await this.attendanceSessions.findOneBy({ id: sessionId });
    if (!session) throw new NotFoundException('Attendance session not found.');
    await this.assertAssignedInstructor(session.sectionId, user);
    session.closedAt = new Date();
    return this.attendanceSessions.save(session);
  }

  async listStudentAttendance(user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    const records = await this.attendanceRecords.find({
      where: { studentUserId: user.id },
      relations: ['session'],
      order: { recordedAt: 'DESC' },
    });
    return records.map((record) => ({
      id: record.id,
      sessionId: record.sessionId,
      sectionId: record.session.sectionId,
      startsAt: record.session.startsAt,
      closedAt: record.session.closedAt,
      status: record.status,
      notes: record.notes,
      recordedAt: record.recordedAt,
    }));
  }

  async listInstructorAttendance(sectionId: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertAssignedInstructor(sectionId, user);
    const sessions = await this.attendanceSessions.find({
      where: { sectionId },
      order: { startsAt: 'DESC' },
    });
    return Promise.all(sessions.map(async (session) => {
      const records = await this.attendanceRecords.find({
        where: { sessionId: session.id },
        relations: ['student'],
        order: { recordedAt: 'DESC' },
      });
      return {
        id: session.id,
        sectionId: session.sectionId,
        startsAt: session.startsAt,
        closedAt: session.closedAt,
        records: records.map((record) => ({
          id: record.id,
          studentUserId: record.studentUserId,
          studentNameAr: record.student.nameAr,
          studentNameEn: record.student.nameEn,
          status: record.status,
          notes: record.notes,
          recordedAt: record.recordedAt,
        })),
      };
    }));
  }

  async createAppeal(academicRecordId: string, reason: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    return this.appeals.save(this.appeals.create({
      studentUserId: user.id,
      academicRecordId,
      reason,
      status: 'submitted',
    }));
  }

  async listStudentAppeals(user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    const appeals = await this.appeals.find({
      where: { studentUserId: user.id },
      order: { submittedAt: 'DESC' },
    });
    return appeals.map((appeal) => ({ ...appeal, createdAt: appeal.submittedAt }));
  }

  async listAppealsForReview(user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    const appeals = await this.appeals.find({ order: { submittedAt: 'DESC' } });
    return appeals.map((appeal) => ({ ...appeal, createdAt: appeal.submittedAt }));
  }

  async reviewAppeal(appealId: string, status: 'accepted'|'rejected'|'resolved', decisionNotes: string | undefined, user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    const appeal = await this.appeals.findOneBy({ id: appealId });
    if (!appeal) throw new NotFoundException('Appeal not found.');
    appeal.status = status;
    appeal.reviewedByUserId = user.id;
    appeal.decisionNotes = decisionNotes || null;
    appeal.resolvedAt = new Date();
    return this.appeals.save(appeal);
  }

  async reportViolation(input: {
    studentUserId: string; sectionId?: string; attemptId?: string; violationType: string; description: string;
  }, user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    return this.violations.save(this.violations.create({
      studentUserId: input.studentUserId,
      sectionId: input.sectionId || null,
      attemptId: input.attemptId || null,
      violationType: input.violationType,
      description: input.description,
      status: 'reported',
      reportedByUserId: user.id,
    }));
  }

  async reviewViolation(violationId: string, status: 'under_review'|'confirmed'|'dismissed'|'resolved', decisionNotes: string | undefined, user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    const violation = await this.violations.findOneBy({ id: violationId });
    if (!violation) throw new NotFoundException('Violation not found.');
    violation.status = status;
    violation.reviewedByUserId = user.id;
    violation.decisionNotes = decisionNotes || null;
    if (status === 'confirmed' || status === 'dismissed' || status === 'resolved') violation.resolvedAt = new Date();
    return this.violations.save(violation);
  }
}
