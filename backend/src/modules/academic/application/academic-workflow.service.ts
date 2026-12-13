import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { OBJECT_STORAGE, ObjectStorage } from '../../../infrastructure/storage/storage.interface';
import { UserEntity } from '../../identity/infrastructure/persistence/entities/user.entity';
import { UserRoleAssignmentEntity } from '../../identity/infrastructure/persistence/entities/user-role-assignment.entity';
import { AcademicAuthorizationService } from './academic-authorization.service';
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
    private readonly authorization: AcademicAuthorizationService,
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

  private async assertAssignedInstructor(
    sectionId: string,
    user: UserEntity,
    permissionCode = 'academic.sections.read',
  ): Promise<void> {
    await this.assertActivePrincipal(user);
    const sectionRows: Array<{ departmentId: string }> = await this.dataSource.query(
      `SELECT course.department_id AS "departmentId"
       FROM academic_sections section
       JOIN course_offerings offering ON offering.id=section.course_offering_id
       JOIN courses course ON course.id=offering.course_id
       WHERE section.id=$1`,
      [sectionId],
    );
    const departmentId = sectionRows[0]?.departmentId;
    if (!departmentId) throw new NotFoundException('Academic section not found.');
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
      throw new ForbiddenException('The required academic workflow permission is not granted.');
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
      await this.assertAssignedInstructor(
        submission.assignment.sectionId,
        user,
        'academic.grades.manage',
      );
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
    const records = (await this.dataSource.query(
      `SELECT "id" FROM "academic_grade_records" WHERE "id" = $1 AND "student_user_id" = $2`,
      [academicRecordId, user.id],
    )) as Array<{ id: string }>;
    if (!records[0]) throw new NotFoundException('Academic record not found.');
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
    const departmentScopes = new Map(
      (await this.appealDepartmentScopes()).map(({ appealId, departmentId }) => [
        appealId,
        departmentId,
      ]),
    );
    const authorizationByDepartment = new Map<string, Promise<void>>();
    const authorizedAppeals = [];
    for (const appeal of appeals) {
      const departmentId = departmentScopes.get(appeal.id);
      if (!departmentId) continue;
      let authorization = authorizationByDepartment.get(departmentId);
      if (!authorization) {
        authorization = this.assertAppealReviewPermission(user, departmentId);
        authorizationByDepartment.set(departmentId, authorization);
      }
      try {
        await authorization;
        authorizedAppeals.push({ ...appeal, createdAt: appeal.submittedAt });
      } catch (error) {
        if (!(error instanceof ForbiddenException)) throw error;
      }
    }
    return authorizedAppeals;
  }

  async reviewAppeal(appealId: string, status: 'accepted'|'rejected'|'resolved', decisionNotes: string | undefined, user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    const appeal = await this.appeals.findOneBy({ id: appealId });
    if (!appeal) throw new NotFoundException('Appeal not found.');
    const scope = (await this.appealDepartmentScopes(appeal.id))[0];
    if (!scope) throw new NotFoundException('Academic record not found.');
    await this.assertAppealReviewPermission(user, scope.departmentId);
    appeal.status = status;
    appeal.reviewedByUserId = user.id;
    appeal.decisionNotes = decisionNotes || null;
    appeal.resolvedAt = new Date();
    return this.appeals.save(appeal);
  }

  private async appealDepartmentScopes(
    appealId?: string,
  ): Promise<Array<{ appealId: string; departmentId: string }>> {
    return this.dataSource.query(
      `SELECT appeal."id" AS "appealId", course."department_id" AS "departmentId"
       FROM "academic_grade_appeals" appeal
       INNER JOIN "academic_grade_records" grade
         ON grade."id" = appeal."academic_record_id"
        AND grade."student_user_id" = appeal."student_user_id"
       INNER JOIN "academic_sections" section
         ON section."id" = grade."section_id"
       INNER JOIN "course_offerings" offering
         ON offering."id" = section."course_offering_id"
        AND offering."course_id" = grade."course_id"
       INNER JOIN "courses" course
         ON course."id" = offering."course_id"
       WHERE ($1::uuid IS NULL OR appeal."id" = $1)`,
      [appealId ?? null],
    );
  }

  private async assertAppealReviewPermission(user: UserEntity, departmentId: string): Promise<void> {
    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.grades.manage',
      roleCodes: ['department_head', 'system_admin'],
      scopeType: 'department',
      scopeId: departmentId,
    });
  }

  async reportViolation(input: {
    studentUserId: string; sectionId?: string; attemptId?: string; violationType: string; description: string;
  }, user: UserEntity) {
    this.assertEnabled();
    await this.assertActivePrincipal(user);
    let sectionId = input.sectionId;
    if (input.attemptId) {
      const attempts = (await this.dataSource.query(
        `SELECT attempt."student_user_id" AS "studentUserId", examination."section_id" AS "sectionId"
         FROM "examination_attempts" attempt
         INNER JOIN "examinations" examination
           ON examination."id" = attempt."examination_id"
         WHERE attempt."id" = $1`,
        [input.attemptId],
      )) as Array<{ studentUserId: string; sectionId: string }>;
      const attempt = attempts[0];
      if (
        !attempt ||
        attempt.studentUserId !== input.studentUserId ||
        (sectionId && sectionId !== attempt.sectionId)
      ) {
        throw new NotFoundException('Examination attempt not found.');
      }
      sectionId = attempt.sectionId;
    }
    if (!sectionId) {
      throw new BadRequestException('A section or examination attempt is required to scope a violation report.');
    }
    const enrolled = await this.enrollments.findOne({
      where: { sectionId, studentUserId: input.studentUserId, status: 'active' },
    });
    if (!enrolled) throw new ForbiddenException('The student is not enrolled in this section.');
    const departmentId = await this.sectionDepartmentId(sectionId);
    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.assessments.manage',
      roleCodes: ['instructor', 'department_head', 'system_admin'],
      scopeType: 'department',
      scopeId: departmentId,
    });
    const assignments = await this.activeRoleAssignments(user.id);
    if (assignments.some((assignment) => assignment.role?.code === 'instructor')) {
      await this.assertAssignedInstructor(sectionId, user);
    }
    return this.violations.save(this.violations.create({
      studentUserId: input.studentUserId,
      sectionId,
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
    const sectionId = violation.sectionId ?? (violation.attemptId
      ? await this.examinationAttemptSectionId(violation.attemptId)
      : null);
    if (!sectionId) throw new ForbiddenException('The violation has no verifiable academic section scope.');
    const departmentId = await this.sectionDepartmentId(sectionId);
    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.assessments.manage',
      roleCodes: ['department_head', 'system_admin'],
      scopeType: 'department',
      scopeId: departmentId,
    });
    violation.status = status;
    violation.reviewedByUserId = user.id;
    violation.decisionNotes = decisionNotes || null;
    if (status === 'confirmed' || status === 'dismissed' || status === 'resolved') violation.resolvedAt = new Date();
    return this.violations.save(violation);
  }

  private async examinationAttemptSectionId(attemptId: string): Promise<string | null> {
    const attempts = (await this.dataSource.query(
      `SELECT examination."section_id" AS "sectionId"
       FROM "examination_attempts" attempt
       INNER JOIN "examinations" examination
         ON examination."id" = attempt."examination_id"
       WHERE attempt."id" = $1`,
      [attemptId],
    )) as Array<{ sectionId: string }>;
    return attempts[0]?.sectionId ?? null;
  }

  private async sectionDepartmentId(sectionId: string): Promise<string> {
    const sections = (await this.dataSource.query(
      `SELECT course."department_id" AS "departmentId"
       FROM "academic_sections" section
       INNER JOIN "course_offerings" offering
         ON offering."id" = section."course_offering_id"
       INNER JOIN "courses" course
         ON course."id" = offering."course_id"
       WHERE section."id" = $1`,
      [sectionId],
    )) as Array<{ departmentId: string }>;
    const departmentId = sections[0]?.departmentId;
    if (!departmentId) throw new NotFoundException('Academic section not found.');
    return departmentId;
  }

  private activeRoleAssignments(userId: string): Promise<UserRoleAssignmentEntity[]> {
    return this.dataSource.getRepository(UserRoleAssignmentEntity).find({
      where: {
        userId,
        revokedAt: IsNull(),
        assignedAt: LessThanOrEqual(new Date()),
      },
      relations: { role: true },
    });
  }
}
