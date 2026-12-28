import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, In, IsNull, LessThanOrEqual } from 'typeorm';
import { normalizeEmail } from '../../identity/infrastructure/security/email-normalizer';
import { UserEntity } from '../../identity/infrastructure/persistence/entities/user.entity';
import { UserRoleAssignmentEntity } from '../../identity/infrastructure/persistence/entities/user-role-assignment.entity';
import {
  AcademicProgramEntity,
  CourseOfferingEntity,
  StudentAcademicPlacementEntity,
} from '../infrastructure/persistence/academic-catalog.entity';
import { AcademicCatalogQueryDto } from '../presentation/dto/academic-catalog-query.dto';
import {
  AcademicOperationAuditEventEntity,
  AcademicOperationAuditDetails,
  AcademicSectionEntity,
  AcademicSectionMeeting,
  AcademicStudentEnrollmentEntity,
  AcademicTeacherSectionAssignmentEntity,
} from '../infrastructure/persistence/academic-operations.entity';
import { AcademicAuthorizationService } from './academic-authorization.service';
import {
  AcademicOperationsQueryDto,
  AvailableSectionsQueryDto,
  CreateAcademicSectionDto,
  UpdateAcademicSectionDto,
} from '../presentation/dto/academic-operations.dto';

const ADMIN_ROLES = ['system_admin', 'department_head'] as const;
const ACTIVE_ENROLLMENT = 'active';

@Injectable()
export class AcademicOperationsService {
  constructor(
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly authorization: AcademicAuthorizationService,
  ) {}

  async listSections(query: AcademicOperationsQueryDto, principal: UserEntity) {
    this.assertEnabled();
    await this.assertManager(
      principal,
      query.departmentId,
      'academic.sections.manage',
    );
    const builder = this.sectionQuery()
      .where('department.id = :departmentId', { departmentId: query.departmentId });
    if (query.status) builder.andWhere('section.status = :status', { status: query.status });
    this.applySearch(builder, query.search);

    const [sections, total] = await builder
      .orderBy('section.code', 'ASC')
      .addOrderBy('section.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    const counts = await this.activeEnrollmentCounts(sections.map(({ id }) => id));
    return this.page(
      sections.map((section) => this.sectionSummary(section, counts.get(section.id) ?? 0)),
      query,
      total,
    );
  }

  async listAvailableSections(query: AvailableSectionsQueryDto, principal: UserEntity) {
    this.assertEnabled();
    await this.authorization.assertStudentOwns(principal, principal.id);
    const placement = await this.currentPlacement(principal.id);
    if (!placement) {
      // Unplaced global students may receive explicit administrator enrollments,
      // but cannot browse or self-register for institutional sections.
      if (await this.hasUnplacedGlobalStudentRole(principal.id)) {
        return this.page([], query, 0);
      }
      throw new ForbiddenException('An active academic placement is required for section discovery');
    }
    if (
      !(await this.hasRoleInInstitution(
        principal.id,
        'student',
        placement.program.departmentId,
        placement.program.id,
      ))
    ) {
      throw new ForbiddenException('An active student role in this institution is required');
    }

    const builder = this.sectionQuery()
      .where('department.id = :departmentId', {
        departmentId: placement.program.departmentId,
      })
      .andWhere('section.status = :sectionStatus', { sectionStatus: 'open' })
      .andWhere('offering.status = :offeringStatus', { offeringStatus: 'open' })
      .andWhere('term.status <> :cancelled', { cancelled: 'cancelled' });
    this.applySearch(builder, query.search);
    const [sections, total] = await builder
      .orderBy('section.code', 'ASC')
      .addOrderBy('section.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();

    const counts = await this.activeEnrollmentCounts(sections.map(({ id }) => id));
    const existingOfferings = await this.activeOfferingEnrollments(
      principal.id,
      sections.map(({ courseOfferingId }) => courseOfferingId),
    );
    const now = new Date();
    return this.page(
      sections.map((section) => {
        const enrolled = counts.get(section.id) ?? 0;
        const windowOpen = this.isWindowOpen(section, now);
        const alreadyInOffering = existingOfferings.has(section.courseOfferingId);
        return {
          ...this.sectionSummary(section, enrolled),
          canEnroll:
            windowOpen &&
            enrolled < section.capacity &&
            !alreadyInOffering,
          eligibilityMessage: alreadyInOffering
            ? 'already_enrolled_in_offering'
            : !windowOpen
              ? 'enrollment_window_closed'
              : enrolled >= section.capacity
                ? 'section_full'
                : null,
        };
      }),
      query,
      total,
    );
  }

  async listMySections(query: AcademicCatalogQueryDto, principal: UserEntity) {
    this.assertEnabled();
    const [assignments, totalItems] = await this.dataSource
      .getRepository(AcademicTeacherSectionAssignmentEntity)
      .createQueryBuilder('assignment')
      .innerJoinAndSelect('assignment.section', 'section')
      .innerJoinAndSelect('section.courseOffering', 'offering')
      .innerJoinAndSelect('offering.course', 'course')
      .innerJoinAndSelect('course.department', 'department')
      .innerJoinAndSelect('offering.term', 'term')
      .where('assignment.teacherUserId = :userId', { userId: principal.id })
      .andWhere('assignment.status = :active', { active: 'active' })
      .orderBy('section.code', 'ASC')
      .addOrderBy('section.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();

    for (const assignment of assignments) {
      await this.assertInstructorSectionAccess(principal, assignment.section);
    }
    const counts = await this.activeEnrollmentCounts(
      assignments.map(({ section }) => section.id),
    );
    return this.page(
      assignments.map(({ section }) =>
        this.sectionSummary(section, counts.get(section.id) ?? 0),
      ),
      query,
      totalItems,
    );
  }

  async getSection(sectionId: string, principal: UserEntity) {
    this.assertEnabled();
    const section = await this.requireSection(sectionId);
    const departmentId = section.courseOffering.course.departmentId;
    if (await this.hasManagerRole(principal, departmentId, 'academic.sections.manage')) {
      return this.sectionSummary(
        section,
        await this.countActiveEnrollments(section.id),
      );
    }

    const assignments = await this.dataSource
      .getRepository(UserRoleAssignmentEntity)
      .find({
        where: {
          userId: principal.id,
          revokedAt: IsNull(),
          assignedAt: LessThanOrEqual(new Date()),
        },
        relations: { role: true },
      });
    if (assignments.some(({ role }) => role?.code === 'instructor')) {
      try {
        await this.assertInstructorSectionAccess(principal, section);
        return this.sectionSummary(section, await this.countActiveEnrollments(section.id));
      } catch (error) {
        // An account can have both roles. Lack of teacher assignment must not
        // suppress its separately authorized student access.
        if (!(error instanceof ForbiddenException) || !assignments.some(({ role }) => role?.code === 'student')) throw error;
      }
    }

    try {
      await this.assertStudentForSection(principal, section);
    } catch (error) {
      if (!(error instanceof ForbiddenException)) throw error;
      await this.authorization.assertStudentOwns(principal, principal.id);
      if (!(await this.hasUnplacedGlobalStudentRole(principal.id))) throw error;
      const enrollment = await this.dataSource.getRepository(AcademicStudentEnrollmentEntity)
        .findOne({ where: { sectionId, studentUserId: principal.id, status: ACTIVE_ENROLLMENT } });
      if (!enrollment) throw error;
    }
    if (section.status !== 'open' || section.courseOffering.status !== 'open') {
      const activeEnrollment = await this.dataSource
        .getRepository(AcademicStudentEnrollmentEntity)
        .findOne({
          where: {
            sectionId,
            studentUserId: principal.id,
            status: ACTIVE_ENROLLMENT,
          },
        });
      if (!activeEnrollment) {
        throw new ForbiddenException('Students may view only open sections or their own enrollments');
      }
    }
    return this.sectionSummary(
      section,
      await this.countActiveEnrollments(section.id),
    );
  }

  /**
   * Resolve the single internal teaching group of an offering without exposing it
   * to the administrator. Serialize with other offering-level writes.
   */
  async ensureDefaultSection(
    offeringId: string,
    capacity: number,
    principal: UserEntity,
    deanOnly = false,
  ) {
    this.assertEnabled();
    const offering = await this.requireOffering(offeringId);
    const departmentId = offering.course.departmentId;
    if (deanOnly) {
      await this.assertDeanDepartment(principal, departmentId);
    } else {
      await this.assertManager(principal, departmentId, 'academic.sections.manage');
    }
    const id = await this.dataSource.transaction(async manager => {
      const locked = await this.lockOffering(manager, offeringId);
      if (!locked || locked.deletedAt || !['planned', 'open'].includes(locked.status) ||
          !['planned', 'active'].includes(locked.term.status) || locked.term.deletedAt ||
          locked.course.departmentId !== departmentId) {
        throw new ConflictException('Offering is not available for academic assignment');
      }
      if (deanOnly) {
        await this.assertDeanDepartment(principal, departmentId, manager);
      }

      const repo = manager.getRepository(AcademicSectionEntity);
      const existing = await repo.find({ where: { courseOfferingId: offeringId }, take: 2 });
      if (existing.length > 1) {
        throw new ConflictException('This offering has multiple sections; use advanced section management');
      }
      if (existing.length === 1) return existing[0].id;
      const created = await repo.save({
        courseOfferingId: offeringId, code: 'DEFAULT', capacity, status: 'planned',
        schedule: [], enrollmentOpensAt: null, enrollmentClosesAt: null,
        createdByUserId: principal.id, updatedByUserId: principal.id,
      });
      await this.audit(manager, {
        sectionId: created.id, departmentId, actorUserId: principal.id,
        eventType: 'section_created', details: { code: created.code, capacity },
      });
      return created.id;
    });
    if (deanOnly) {
      const section = await this.requireSection(id);
      await this.assertDeanDepartment(
        principal, section.courseOffering.course.departmentId
      );
      return this.sectionSummary(
        section, await this.countActiveEnrollments(id)
      );
    }

    return this.getSection(id, principal);
  }

  /** Only return eligible accounts within the exact authorized department. */
  async listAssignmentCandidates(
    offeringId: string, kind: 'teacher' | 'student', query: AcademicCatalogQueryDto,
    principal: UserEntity,
    deanOnly = false,
  ) {
    this.assertEnabled();
    const offering = await this.requireOffering(offeringId);
    const departmentId = offering.course.departmentId;
    if (deanOnly) {
      await this.assertDeanDepartment(principal, departmentId);
    } else {
      await this.assertManager(principal, departmentId,
        kind === 'teacher'
          ? 'academic.teacher_assignments.manage'
          : 'academic.enrollments.manage');
    }
    const search = query.search?.trim() || '';
    const scope = kind === 'teacher'
      ? `EXISTS (SELECT 1 FROM user_role_assignments a JOIN roles r ON r.id=a.role_id
          WHERE a.user_id=u.id AND a.revoked_at IS NULL AND a.assigned_at<=now()
            AND r.code='instructor' AND a.scope_type='department' AND a.scope_id=$1)`
      : `EXISTS (SELECT 1 FROM student_academic_placements sp
          JOIN academic_programs p ON p.id=sp.academic_program_id
          JOIN credential_levels l ON l.id=p.credential_level_id
          WHERE sp.user_id=u.id AND sp.effective_to IS NULL AND p.department_id=$1
            AND p.status='active' AND p.deleted_at IS NULL
            AND l.status='active' AND l.deleted_at IS NULL
            AND EXISTS (SELECT 1 FROM user_role_assignments a JOIN roles r ON r.id=a.role_id
              WHERE a.user_id=u.id AND a.revoked_at IS NULL AND a.assigned_at<=now() AND r.code='student'
                AND ((a.scope_type='global' AND a.scope_id IS NULL)
                  OR (a.scope_type='department' AND a.scope_id=$1)
                  OR (a.scope_type='program' AND a.scope_id=p.id))))`;
    const existing = kind === 'teacher'
      ? `NOT EXISTS (SELECT 1 FROM academic_teacher_section_assignments a JOIN academic_sections s ON s.id=a.section_id
          WHERE a.teacher_user_id=u.id AND a.status='active' AND s.course_offering_id=$3)`
      : `NOT EXISTS (SELECT 1 FROM academic_student_enrollments e JOIN academic_sections s ON s.id=e.section_id
          WHERE e.student_user_id=u.id AND e.status='active' AND s.course_offering_id=$3)`;
    // Dynamic predicates are fixed allowlisted fragments; values are parameterized.
    const where = `FROM users u WHERE u.account_status='active' AND u.email_verified_at IS NOT NULL
      AND (${scope}) AND (${existing}) AND ($2::text='' OR strpos(lower(u.name_ar),lower($2))>0
        OR strpos(lower(u.name_en),lower($2))>0)`;
    const [rows, counts] = await Promise.all([
      this.dataSource.query(`SELECT u.id,u.name_ar AS "nameAr",u.name_en AS "nameEn"
        ${where} ORDER BY u.name_ar,u.name_en,u.id LIMIT $4 OFFSET $5`,
        [departmentId, search, offeringId, query.pageSize, (query.page-1)*query.pageSize]),
      this.dataSource.query(`SELECT count(*)::int AS count ${where}`, [departmentId, search, offeringId]),
    ]);
    return this.page(rows as Array<{ id: string; nameAr: string; nameEn: string }>,
      query, Number(counts[0].count));
  }

  async createSection(input: CreateAcademicSectionDto, principal: UserEntity) {
    this.assertEnabled();
    this.assertWindowPair(input.enrollmentOpensAt, input.enrollmentClosesAt);
    this.assertSchedule(input.schedule);
    const offering = await this.requireOffering(input.courseOfferingId);
    await this.assertManager(
      principal,
      offering.course.departmentId,
      'academic.sections.manage',
    );
    if (offering.status === 'cancelled' || offering.deletedAt) {
      throw new ConflictException('A section cannot be created for a cancelled offering');
    }
    let section: AcademicSectionEntity;
    try {
      section = await this.dataSource.transaction(async (manager) => {
        const locked = await this.lockOffering(manager, offering.id);
        if (!locked || locked.deletedAt || locked.status === 'cancelled' ||
            locked.course.departmentId !== offering.course.departmentId) {
          throw new ConflictException('A section cannot be created for a cancelled or unavailable offering');
        }
        const created = await manager.getRepository(AcademicSectionEntity).save({
          courseOfferingId: offering.id,
          code: input.code,
          capacity: input.capacity,
          status: 'planned',
          schedule: input.schedule,
          enrollmentOpensAt: this.toDate(input.enrollmentOpensAt),
          enrollmentClosesAt: this.toDate(input.enrollmentClosesAt),
          createdByUserId: principal.id,
          updatedByUserId: principal.id,
        });
        await this.audit(manager, {
          sectionId: created.id,
          departmentId: offering.course.departmentId,
          actorUserId: principal.id,
          eventType: 'section_created',
          details: { code: created.code, capacity: created.capacity },
        });
        return created;
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('Section code already exists within this course offering');
      }
      throw error;
    }
    return this.getSection(section.id, principal);
  }

  async updateSection(
    sectionId: string,
    input: UpdateAcademicSectionDto,
    principal: UserEntity,
  ) {
    this.assertEnabled();
    if (input.schedule) this.assertSchedule(input.schedule);
    const existing = await this.requireSection(sectionId);
    const departmentId = existing.courseOffering.course.departmentId;
    await this.assertManager(principal, departmentId, 'academic.sections.manage');

    try {
      await this.dataSource.transaction(async (manager) => {
        const section = await this.lockSection(manager, sectionId);
        if (!section) throw new NotFoundException('Academic section not found');
        this.assertWindowPair(
          input.enrollmentOpensAt === undefined
            ? section.enrollmentOpensAt?.toISOString() ?? null
            : input.enrollmentOpensAt,
          input.enrollmentClosesAt === undefined
            ? section.enrollmentClosesAt?.toISOString() ?? null
            : input.enrollmentClosesAt,
        );
        const activeCount = await manager
          .getRepository(AcademicStudentEnrollmentEntity)
          .count({
            where: { sectionId, status: ACTIVE_ENROLLMENT },
          });
        if (input.capacity !== undefined && input.capacity < activeCount) {
          throw new ConflictException('Capacity cannot be lower than current active enrollment');
        }

        const details: AcademicOperationAuditDetails = {};
        if (input.code !== undefined) {
          section.code = input.code;
          details.code = input.code;
        }
        if (input.capacity !== undefined) {
          section.capacity = input.capacity;
          details.capacity = input.capacity;
        }
        if (input.schedule !== undefined) {
          section.schedule = input.schedule;
          details.scheduleUpdated = true;
        }
        if (input.enrollmentOpensAt !== undefined) {
          section.enrollmentOpensAt = this.toDate(input.enrollmentOpensAt);
          details.enrollmentOpensAt = input.enrollmentOpensAt;
        }
        if (input.enrollmentClosesAt !== undefined) {
          section.enrollmentClosesAt = this.toDate(input.enrollmentClosesAt);
          details.enrollmentClosesAt = input.enrollmentClosesAt;
        }
        section.updatedByUserId = principal.id;
        await manager.getRepository(AcademicSectionEntity).save(section);
        await this.audit(manager, {
          sectionId,
          departmentId,
          actorUserId: principal.id,
          eventType: 'section_updated',
          details,
        });
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('Section code already exists within this course offering');
      }
      throw error;
    }
    return this.getSection(sectionId, principal);
  }

  async setSectionStatus(
    sectionId: string,
    status: 'open' | 'closed',
    principal: UserEntity,
    deanOnly = false,
  ) {
    this.assertEnabled();
    const existing = await this.requireSection(sectionId);
    const departmentId = existing.courseOffering.course.departmentId;
    if (deanOnly) {
      await this.assertDeanDepartment(principal, departmentId);
    } else {
      await this.assertManager(
        principal, departmentId, 'academic.sections.manage'
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const section = await this.lockSection(manager, sectionId);
      if (!section) throw new NotFoundException('Academic section not found');
      if (deanOnly) {
        await this.assertDeanDepartment(
          principal,
          section.courseOffering.course.departmentId,
          manager
        );
      }

      if (section.status === status) return;
      if (status === 'open') {
        const offering = await manager.getRepository(CourseOfferingEntity).findOne({
          where: { id: section.courseOfferingId },
          relations: {
            course: { department: { college: { university: true } } },
            term: true,
          },
        });
        if (
          !offering ||
          offering.status !== 'open' ||
          offering.deletedAt ||
          offering.course.status !== 'active' ||
          offering.course.deletedAt ||
          offering.course.department.status !== 'active' ||
          offering.course.department.deletedAt ||
          offering.course.department.college.status !== 'active' ||
          offering.course.department.college.deletedAt ||
          (offering.course.department.college.universityId !== null &&
            (!offering.course.department.college.university ||
              offering.course.department.college.university.status !== 'active' ||
              offering.course.department.college.university.deletedAt)) ||
          offering.term.deletedAt ||
          offering.term.status === 'completed' ||
          (deanOnly && offering.term.status !== 'active')
        ) {
          throw new ConflictException('Only a valid open course offering can have an open section');
        }
      }
      section.status = status;
      section.updatedByUserId = principal.id;
      await manager.getRepository(AcademicSectionEntity).save(section);
      await this.audit(manager, {
        sectionId,
        departmentId,
        actorUserId: principal.id,
        eventType: status === 'open' ? 'section_opened' : 'section_closed',
        details: { status },
      });
    });
    if (deanOnly) {
      const section = await this.requireSection(sectionId);
      await this.assertDeanDepartment(
        principal, section.courseOffering.course.departmentId
      );
      return { id: section.id, status: section.status };
    }

    return this.getSection(sectionId, principal);
  }

  async listSectionTeachers(
    sectionId: string,
    query: AcademicCatalogQueryDto,
    principal: UserEntity,
    deanOnly = false,
  ) {
    this.assertEnabled();
    const section = await this.requireSection(sectionId);
    if (deanOnly) {
      await this.assertDeanDepartment(
        principal, section.courseOffering.course.departmentId
      );
    } else {
      await this.assertManager(
        principal,
        section.courseOffering.course.departmentId,
        'academic.teacher_assignments.manage',
      );
    }
    const [assignments, totalItems] = await this.dataSource
      .getRepository(AcademicTeacherSectionAssignmentEntity)
      .findAndCount({
        where: { sectionId },
        relations: { teacher: true },
        order: { assignedAt: 'DESC' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
    return this.page(
      assignments.map((assignment) => ({
        id: assignment.id,
        teacherUserId: assignment.teacherUserId,
        teacherNameAr: assignment.teacher.nameAr,
        teacherNameEn: assignment.teacher.nameEn,
        status: assignment.status,
        assignedAt: assignment.assignedAt.toISOString(),
        revokedAt: assignment.revokedAt?.toISOString() ?? null,
      })),
      query,
      totalItems,
    );
  }

  async assignTeacher(
    sectionId: string,
    teacherUserId: string,
    principal: UserEntity,
    deanOnly = false,
  ) {
    this.assertEnabled();
    const section = await this.requireSection(sectionId);
    const departmentId = section.courseOffering.course.departmentId;
    if (deanOnly) {
      await this.assertDeanDepartment(principal, departmentId);
    } else {
      await this.assertManager(
        principal,
        departmentId,
        'academic.teacher_assignments.manage',
      );
    }
    if (section.status === 'closed') {
      throw new ConflictException('A teacher cannot be assigned to a closed section');
    }
    await this.assertActiveTeacher(teacherUserId, departmentId);

    try {
      return await this.dataSource.transaction(async (manager) => {
        if (deanOnly) {
          await this.assertDeanDepartment(
            principal, departmentId, manager
          );
        }

        const sectionForUpdate = await this.lockSection(manager, sectionId);
        if (!sectionForUpdate || sectionForUpdate.status === 'closed') {
          throw new ConflictException('A teacher cannot be assigned to a closed section');
        }
        if (deanOnly) {
          if (sectionForUpdate.courseOffering.course.departmentId !== departmentId) {
            throw new ForbiddenException('Section department changed');
          }

          const eligible = await manager.query(
            `SELECT a.id
             FROM user_role_assignments a
             JOIN roles r ON r.id=a.role_id
             JOIN users u ON u.id=a.user_id
             WHERE a.user_id=$1
               AND r.code='instructor'
               AND a.scope_type='department'
               AND a.scope_id=$2
               AND a.revoked_at IS NULL
               AND a.assigned_at<=now()
               AND u.account_status='active'
               AND u.email_verified_at IS NOT NULL
             FOR SHARE OF a,u`,
            [teacherUserId, departmentId]
          );

          if (!eligible.length) {
            throw new ForbiddenException('Instructor eligibility denied');
          }
        }

        const active = await manager.getRepository(AcademicTeacherSectionAssignmentEntity).findOne({
          where: { sectionId, teacherUserId, status: 'active' },
        });
        if (active) throw new ConflictException('Teacher is already assigned to this section');
        const assignment = await manager
          .getRepository(AcademicTeacherSectionAssignmentEntity)
          .save({
            sectionId,
            teacherUserId,
            assignedByUserId: principal.id,
            status: 'active',
            revokedAt: null,
            revokedByUserId: null,
          });
        await this.audit(manager, {
          sectionId,
          departmentId,
          targetUserId: teacherUserId,
          actorUserId: principal.id,
          eventType: 'teacher_assigned',
          details: { assignmentId: assignment.id },
        });
        return assignment;
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('Teacher is already assigned to this section');
      }
      throw error;
    }
  }

  async unassignTeacher(
    sectionId: string,
    teacherUserId: string,
    principal: UserEntity,
  ) {
    this.assertEnabled();
    const section = await this.requireSection(sectionId);
    const departmentId = section.courseOffering.course.departmentId;
    await this.assertManager(
      principal,
      departmentId,
      'academic.teacher_assignments.manage',
    );
    return this.dataSource.transaction(async (manager) => {
      const assignment = await manager
        .getRepository(AcademicTeacherSectionAssignmentEntity)
        .findOne({
          where: { sectionId, teacherUserId, status: 'active' },
          lock: { mode: 'pessimistic_write' },
        });
      if (!assignment) throw new NotFoundException('Active teacher assignment not found');
      assignment.status = 'revoked';
      assignment.revokedAt = new Date();
      assignment.revokedByUserId = principal.id;
      await manager.getRepository(AcademicTeacherSectionAssignmentEntity).save(assignment);
      await this.audit(manager, {
        sectionId,
        departmentId,
        targetUserId: teacherUserId,
        actorUserId: principal.id,
        eventType: 'teacher_unassigned',
        details: { assignmentId: assignment.id },
      });
      return { id: assignment.id, status: assignment.status, revokedAt: assignment.revokedAt };
    });
  }

  async listEnrolledStudents(
    sectionId: string,
    query: AcademicCatalogQueryDto,
    principal: UserEntity,
    deanOnly = false,
  ) {
    this.assertEnabled();
    const section = await this.requireSection(sectionId);
    const departmentId = section.courseOffering.course.departmentId;
    if (deanOnly) {
      await this.assertDeanDepartment(principal, departmentId);
    } else if (await this.hasManagerRole(principal, departmentId, 'academic.enrollments.manage')) {
      // Authorized administrator; scope was checked against the exact section department.
    } else {
      await this.assertInstructorSectionAccess(principal, section);
    }
    const [enrollments, totalItems] = await this.dataSource
      .getRepository(AcademicStudentEnrollmentEntity)
      .createQueryBuilder('enrollment')
      .innerJoinAndSelect('enrollment.student', 'student')
      .where('enrollment.sectionId = :sectionId', { sectionId })
      .andWhere('enrollment.status = :status', { status: ACTIVE_ENROLLMENT })
      .orderBy('student.nameEn', 'ASC')
      .addOrderBy('student.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    return this.page(
      enrollments.map((enrollment) => ({
        enrollmentId: enrollment.id,
        studentUserId: enrollment.studentUserId,
        nameAr: enrollment.student.nameAr,
        nameEn: enrollment.student.nameEn,
        enrolledAt: enrollment.enrolledAt.toISOString(),
      })),
      query,
      totalItems,
    );
  }

  async enrollStudent(sectionId: string, principal: UserEntity) {
    this.assertEnabled();
    const section = await this.requireSection(sectionId);
    await this.assertStudentForSection(principal, section);
    return this.enroll(sectionId, principal.id, principal.id);
  }

  async adminEnrollStudent(
    sectionId: string,
    studentUserId: string,
    principal: UserEntity,
    deanOnly = false,
  ) {
    this.assertEnabled();
    const section = await this.requireSection(sectionId);
    const departmentId = section.courseOffering.course.departmentId;
    if (deanOnly) {
      await this.assertDeanDepartment(principal, departmentId);
    } else {
      await this.assertManager(
        principal, departmentId, 'academic.enrollments.manage'
      );
    }
    await this.assertStudentForSection(
      await this.requireUser(studentUserId),
      section,
    );
    return this.enroll(
      sectionId, studentUserId, principal.id,
      deanOnly, deanOnly ? principal : undefined
    );
  }

  /**
   * Manual admission to a course, not account signup or public registration.
   * Retains existing department permission, verified student identity, scope,
   * active course/term and capacity; no fabricated academic placement.
   */
  async adminEnrollStudentByEmail(sectionId: string, email: string, principal: UserEntity) {
    this.assertEnabled();
    const section = await this.requireSection(sectionId);
    await this.assertManager(principal, section.courseOffering.course.departmentId, 'academic.enrollments.manage');
    const student = await this.dataSource.getRepository(UserEntity).findOne({
      where: { normalizedEmail: normalizeEmail(email).normalizedEmail },
    });
    if (!student || student.accountStatus !== 'active' || !student.emailVerifiedAt) {
      throw new NotFoundException('An active verified student account was not found');
    }
    // A placed student must still satisfy the existing placement and scoped policy.
    // Only an unplaced, globally assigned student may use the provisional workflow.
    await this.authorization.assertStudentOwns(student, student.id);
    if (!(await this.hasUnplacedGlobalStudentRole(student.id))) {
      await this.assertStudentForSection(student, section);
    }
    return this.enroll(sectionId, student.id, principal.id, true);
  }

  async listMyEnrollments(query: AcademicCatalogQueryDto, principal: UserEntity) {
    this.assertEnabled();
    await this.authorization.assertStudentOwns(principal, principal.id);
    const [enrollments, totalItems] = await this.dataSource
      .getRepository(AcademicStudentEnrollmentEntity)
      .createQueryBuilder('enrollment')
      .innerJoinAndSelect('enrollment.section', 'section')
      .innerJoinAndSelect('section.courseOffering', 'offering')
      .innerJoinAndSelect('offering.course', 'course')
      .innerJoinAndSelect('course.department', 'department')
      .innerJoinAndSelect('offering.term', 'term')
      .where('enrollment.studentUserId = :userId', { userId: principal.id })
      .orderBy('enrollment.enrolledAt', 'DESC')
      .addOrderBy('enrollment.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    // Fetch public instructor names in one batch, only for the caller's active enrollments.
    const activeSectionIds = enrollments.filter(row => row.status === 'active').map(row => row.sectionId);
    const teachers = activeSectionIds.length ? await this.dataSource
      .getRepository(AcademicTeacherSectionAssignmentEntity)
      .find({
        where: { sectionId: In(activeSectionIds), status: 'active' },
        relations: { teacher: true },
        order: { assignedAt: 'ASC', id: 'ASC' },
      }) : [];
    const instructorNames = new Map<string, Array<{ nameAr: string; nameEn: string }>>();
    for (const assignment of teachers) {
      if (!assignment.teacher || assignment.teacher.accountStatus !== 'active') continue;
      const names = instructorNames.get(assignment.sectionId) ?? [];
      names.push({ nameAr: assignment.teacher.nameAr, nameEn: assignment.teacher.nameEn });
      instructorNames.set(assignment.sectionId, names);
    }
    return this.page(
      enrollments.map((enrollment) => ({
        enrollmentId: enrollment.id,
        status: enrollment.status,
        enrolledAt: enrollment.enrolledAt.toISOString(),
        cancelledAt: enrollment.cancelledAt?.toISOString() ?? null,
        section: { ...this.sectionSummary(enrollment.section), instructors: instructorNames.get(enrollment.sectionId) ?? [] },
      })),
      query,
      totalItems,
    );
  }

  async cancelMyEnrollment(
    enrollmentId: string,
    reason: string | undefined,
    principal: UserEntity,
  ) {
    this.assertEnabled();
    await this.authorization.assertStudentOwns(principal, principal.id);
    const enrollment = await this.requireEnrollment(enrollmentId);
    if (enrollment.studentUserId !== principal.id) {
      throw new ForbiddenException('Students may cancel only their own enrollment');
    }
    return this.cancelEnrollment(enrollmentId, principal.id, principal.id, reason);
  }

  async adminCancelEnrollment(
    enrollmentId: string,
    reason: string | undefined,
    principal: UserEntity,
  ) {
    this.assertEnabled();
    const enrollment = await this.requireEnrollment(enrollmentId);
    const departmentId = enrollment.section.courseOffering.course.departmentId;
    await this.assertManager(principal, departmentId, 'academic.enrollments.manage');
    return this.cancelEnrollment(
      enrollmentId,
      enrollment.studentUserId,
      principal.id,
      reason,
      true,
    );
  }

  private async enroll(
    sectionId: string,
    studentUserId: string,
    actorUserId: string,
    manualEnrollment = false,
    deanPrincipal?: UserEntity,
  ) {
    try {
      return await this.dataSource.transaction(async (manager) => {
        if (manualEnrollment) {
          const users = await manager.query(
            "SELECT id FROM users WHERE id=$1 AND account_status='active' AND email_verified_at IS NOT NULL FOR UPDATE",
            [studentUserId]);
          if (!users.length) throw new ForbiddenException('An active verified student account is required');
        }
        const sectionRepository = manager.getRepository(AcademicSectionEntity);
        const initial = await sectionRepository.findOne({ where: { id: sectionId } });
        if (!initial) throw new NotFoundException('Academic section not found');
        const offering = await this.lockOffering(manager, initial.courseOfferingId);
        const section = await this.lockSection(manager, sectionId);
        if (!offering || !section) throw new NotFoundException('Academic section not found');
        if (deanPrincipal) {
          await this.assertDeanDepartment(
            deanPrincipal, offering.course.departmentId, manager
          );

          const placements = await manager.query(
            `SELECT sp.id
             FROM student_academic_placements sp
             JOIN academic_programs p ON p.id=sp.academic_program_id
             JOIN credential_levels l ON l.id=p.credential_level_id
             WHERE sp.user_id=$1
               AND sp.effective_to IS NULL
               AND sp.effective_from<=CURRENT_DATE
               AND p.department_id=$2
               AND p.status='active'
               AND p.deleted_at IS NULL
               AND l.status='active'
               AND l.deleted_at IS NULL
             FOR SHARE OF sp,p,l`,
            [studentUserId, offering.course.departmentId]
          );

          if (placements.length !== 1) {
            throw new ForbiddenException(
              'An active student placement in this department is required'
            );
          }
        }

        this.assertOpenForEnrollment(section, offering, !manualEnrollment);
        if (manualEnrollment) {
          if (offering.term.status !== 'active') throw new ConflictException('Manual enrollment requires an active term');
          const eligibleRoles = await manager.query(
            `SELECT a.id FROM user_role_assignments a JOIN roles r ON r.id=a.role_id
             WHERE a.user_id=$1 AND a.revoked_at IS NULL AND a.assigned_at<=now() AND r.code='student'
               AND (
                 (a.scope_type='global' AND a.scope_id IS NULL AND NOT EXISTS (
                   SELECT 1 FROM student_academic_placements sp WHERE sp.user_id=$1 AND sp.effective_to IS NULL
                 ))
                 OR EXISTS (
                   SELECT 1 FROM student_academic_placements sp
                   JOIN academic_programs p ON p.id=sp.academic_program_id
                   JOIN credential_levels l ON l.id=p.credential_level_id
                   WHERE sp.user_id=$1 AND sp.effective_to IS NULL AND sp.effective_from<=CURRENT_DATE
                     AND p.department_id=$2 AND p.status='active' AND p.deleted_at IS NULL
                     AND l.status='active' AND l.deleted_at IS NULL
                     AND ((a.scope_type='global' AND a.scope_id IS NULL)
                       OR (a.scope_type='department' AND a.scope_id=$2)
                       OR (a.scope_type='program' AND a.scope_id=p.id))
                 )
               ) FOR SHARE OF a`, [studentUserId, offering.course.departmentId]);
          if (!eligibleRoles.length) throw new ForbiddenException('An eligible student role and department are required');
        }

        const duplicate = await manager.getRepository(AcademicStudentEnrollmentEntity).findOne({
          where: { sectionId, studentUserId, status: ACTIVE_ENROLLMENT },
        });
        if (duplicate) throw new ConflictException('Student is already enrolled in this section');
        const sameOffering = await manager
          .getRepository(AcademicStudentEnrollmentEntity)
          .createQueryBuilder('enrollment')
          .innerJoin('enrollment.section', 'enrolledSection')
          .where('enrollment.studentUserId = :studentUserId', { studentUserId })
          .andWhere('enrollment.status = :status', { status: ACTIVE_ENROLLMENT })
          .andWhere('enrolledSection.courseOfferingId = :offeringId', {
            offeringId: section.courseOfferingId,
          })
          .getOne();
        if (sameOffering) {
          throw new ConflictException('Student is already enrolled in another section of this offering');
        }
        const activeCount = await manager.getRepository(AcademicStudentEnrollmentEntity).count({
          where: { sectionId, status: ACTIVE_ENROLLMENT },
        });
        if (activeCount >= section.capacity) {
          throw new ConflictException('Academic section has no remaining capacity');
        }

        const enrollment = await manager.getRepository(AcademicStudentEnrollmentEntity).save({
          sectionId,
          studentUserId,
          enrolledByUserId: actorUserId,
          status: ACTIVE_ENROLLMENT,
          cancelledAt: null,
          cancelledByUserId: null,
        });
        await this.audit(manager, {
          sectionId,
          departmentId: offering.course.departmentId,
          targetUserId: studentUserId,
          actorUserId,
          eventType: 'student_enrolled',
          details: { enrollmentId: enrollment.id, ...(manualEnrollment ? { manualEnrollment: true } : {}) },
        });
        return {
          enrollmentId: enrollment.id,
          status: enrollment.status,
          enrolledAt: enrollment.enrolledAt.toISOString(),
        };
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('Duplicate active enrollment or assignment is not allowed');
      }
      throw error;
    }
  }

  private async cancelEnrollment(
    enrollmentId: string,
    expectedStudentId: string,
    actorUserId: string,
    reason?: string,
    manualCancellation = false,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const enrollmentRepository = manager.getRepository(AcademicStudentEnrollmentEntity);
      const initialEnrollment = await enrollmentRepository.findOne({
        where: { id: enrollmentId },
      });
      if (!initialEnrollment || initialEnrollment.studentUserId !== expectedStudentId) {
        throw new NotFoundException('Active enrollment not found');
      }
      const initialSection = await manager
        .getRepository(AcademicSectionEntity)
        .findOne({ where: { id: initialEnrollment.sectionId } });
      if (!initialSection) throw new NotFoundException('Academic section not found');
      const offering = await this.lockOffering(
        manager,
        initialSection.courseOfferingId,
      );
      const section = await this.lockSection(manager, initialSection.id);
      if (!section) throw new NotFoundException('Academic section not found');
      const enrollment = await enrollmentRepository.findOne({
        where: { id: enrollmentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!offering) throw new NotFoundException('Course offering not found');
      if (!enrollment || enrollment.studentUserId !== expectedStudentId) {
        throw new NotFoundException('Active enrollment not found');
      }
      if (enrollment.status !== ACTIVE_ENROLLMENT) {
        throw new ConflictException('Enrollment is already cancelled');
      }
      // The scoped administrator can undo a manual admission even when public
      // self-registration is closed. Student cancellation still follows the window.
      if (!manualCancellation) this.assertWindowOpen(section);

      enrollment.status = 'cancelled';
      enrollment.cancelledAt = new Date();
      enrollment.cancelledByUserId = actorUserId;
      await enrollmentRepository.save(enrollment);
      await this.audit(manager, {
        sectionId: section.id,
        departmentId: offering.course.departmentId,
        targetUserId: expectedStudentId,
        actorUserId,
        eventType: 'enrollment_cancelled',
        details: { enrollmentId, reason: reason ?? null, ...(manualCancellation ? { manualCancellation: true } : {}) },
      });
      return {
        enrollmentId,
        status: enrollment.status,
        cancelledAt: enrollment.cancelledAt.toISOString(),
      };
    });
  }

  private async hasUnplacedGlobalStudentRole(userId: string): Promise<boolean> {
    // Do not treat an inactive or future placement as absent.
    const placements = await this.dataSource.getRepository(StudentAcademicPlacementEntity)
      .count({ where: { userId, effectiveTo: IsNull() } });
    if (placements !== 0) return false;
    const assignments = await this.dataSource.getRepository(UserRoleAssignmentEntity).find({
      where: { userId, revokedAt: IsNull(), assignedAt: LessThanOrEqual(new Date()), scopeType: 'global', scopeId: IsNull() },
      relations: ['role'],
    });
    return assignments.some(assignment => assignment.role?.code === 'student');
  }

  private async assertStudentForSection(student: UserEntity, section: AcademicSectionEntity) {
    await this.authorization.assertStudentOwns(student, student.id);
    const placement = await this.currentPlacement(student.id);
    if (
      !placement ||
      placement.program.departmentId !== section.courseOffering.course.departmentId
    ) {
      throw new ForbiddenException('An active placement in this section department is required');
    }
    const hasStudentScope = await this.hasRoleInInstitution(
      student.id,
      'student',
      section.courseOffering.course.departmentId,
      placement.program.id,
    );
    if (!hasStudentScope) {
      throw new ForbiddenException('An active student role in this institution is required');
    }
  }

  private async assertActiveTeacher(teacherUserId: string, departmentId: string) {
    const teacher = await this.requireUser(teacherUserId);
    const assignments = await this.dataSource.getRepository(UserRoleAssignmentEntity).find({
      where: {
        userId: teacher.id,
        revokedAt: IsNull(),
        assignedAt: LessThanOrEqual(new Date()),
      },
      relations: { role: true },
    });
    if (
      teacher.accountStatus !== 'active' ||
      !teacher.emailVerifiedAt ||
      !assignments.some(
        (assignment) =>
          assignment.role?.code === 'instructor' &&
          assignment.scopeType === 'department' &&
          assignment.scopeId === departmentId,
      )
    ) {
      throw new ForbiddenException('Teacher must have an active instructor role in this department');
    }
  }

  private async assertInstructorSectionAccess(
    principal: UserEntity,
    section: AcademicSectionEntity,
  ) {
    const departmentId = section.courseOffering.course.departmentId;
    await this.authorization.assertScopedPermission(principal, {
      permissionCode: 'academic.sections.read',
      roleCodes: ['instructor'],
      scopeType: 'department',
      scopeId: departmentId,
    });
    const assigned = await this.dataSource
      .getRepository(AcademicTeacherSectionAssignmentEntity)
      .findOne({
        where: {
          sectionId: section.id,
          teacherUserId: principal.id,
          status: 'active',
        },
      });
    if (!assigned) {
      throw new ForbiddenException('An active teacher assignment to this section is required');
    }
  }

  async listDeanOfferings(principal: UserEntity) {
    this.assertEnabled();

    return this.dataSource.transaction(async manager => {
      const departments = await manager.query(`
        SELECT DISTINCT d.id
        FROM departments d
        JOIN colleges c ON c.id=d.college_id
        JOIN college_dean_appointments a ON a.college_id=c.id
        WHERE a.user_id=$1
          AND a.ended_at IS NULL
          AND d.status='active'
          AND d.deleted_at IS NULL
          AND c.status='active'
          AND c.deleted_at IS NULL
        ORDER BY d.id
      `, [principal.id]);

      const ids: string[] = departments.map(
        (department: { id: string }) => department.id
      );

      if (!ids.length) return [];

      for (const departmentId of ids) {
        await this.assertDeanDepartment(
          principal, departmentId, manager
        );
      }

      const offerings = await manager
        .getRepository(CourseOfferingEntity)
        .createQueryBuilder('offering')
        .innerJoinAndSelect('offering.course', 'course')
        .innerJoinAndSelect('course.department', 'department')
        .innerJoinAndSelect('offering.term', 'term')
        .where('course.departmentId IN (:...ids)', { ids })
        .andWhere('offering.deletedAt IS NULL')
        .andWhere('course.deletedAt IS NULL')
        .andWhere('course.status = :active', { active: 'active' })
        .andWhere('term.deletedAt IS NULL')
        .andWhere('offering.status IN (:...statuses)', {
          statuses: ['planned', 'open']
        })
        .andWhere('term.status IN (:...termStatuses)', {
          termStatuses: ['planned', 'active']
        })
        .orderBy('course.nameAr', 'ASC')
        .addOrderBy('offering.code', 'ASC')
        .getMany();

      return offerings.map(offering => ({
        id: offering.id,
        code: offering.code,
        status: offering.status,
        courseId: offering.course.id,
        courseNameAr: offering.course.nameAr,
        courseNameEn: offering.course.nameEn,
        departmentId: offering.course.departmentId,
        departmentNameAr: offering.course.department.nameAr,
        departmentNameEn: offering.course.department.nameEn,
        termId: offering.term.id,
        termNameAr: offering.term.nameAr,
        termNameEn: offering.term.nameEn,
        termStatus: offering.term.status,
      }));
    });
  }


  async getDeanOfferingSection(
    offeringId: string,
    principal: UserEntity,
  ) {
    this.assertEnabled();

    return this.dataSource.transaction(async manager => {
      const offering = await this.requireOffering(offeringId);

      await this.assertDeanDepartment(
        principal,
        offering.course.departmentId,
        manager,
      );

      const sections = await manager
        .getRepository(AcademicSectionEntity)
        .find({
          where: { courseOfferingId: offeringId },
          take: 2,
        });

      if (sections.length > 1) {
        throw new ConflictException(
          'Multiple sections require administrator review'
        );
      }

      if (!sections.length) return null;

      const section = sections[0];

      return {
        id: section.id,
        status: section.status,
        capacity: section.capacity,
      };
    });
  }

  private async assertDeanDepartment(
    principal: UserEntity,
    departmentId: string,
    manager: EntityManager = this.dataSource.manager,
  ) {
    const rows = await manager.query(`
      SELECT d.id
      FROM departments d
      JOIN colleges c ON c.id=d.college_id
      JOIN college_dean_appointments a ON a.college_id=c.id
      JOIN users u ON u.id=a.user_id
      JOIN user_role_assignments ura ON ura.user_id=u.id
      JOIN roles r ON r.id=ura.role_id
      WHERE d.id=$1
        AND u.id=$2
        AND a.ended_at IS NULL
        AND u.account_status='active'
        AND u.email_verified_at IS NOT NULL
        AND r.code='college_dean'
        AND ura.scope_type='college'
        AND ura.scope_id=c.id
        AND ura.revoked_at IS NULL
        AND ura.assigned_at <= now()
        AND d.status='active'
        AND d.deleted_at IS NULL
        AND c.status='active'
        AND c.deleted_at IS NULL
        AND (
          c.university_id IS NULL OR EXISTS (
            SELECT 1 FROM universities un
            WHERE un.id=c.university_id
              AND un.status='active'
              AND un.deleted_at IS NULL
          )
        )
      FOR SHARE OF d,c,a,u,ura
    `, [departmentId, principal.id]);

    if (rows.length !== 1) {
      throw new ForbiddenException('College department scope denied');
    }
  }

  private async assertManager(
    principal: UserEntity,
    departmentId: string,
    permissionCode: string,
  ) {
    await this.authorization.assertScopedPermission(principal, {
      permissionCode,
      roleCodes: ADMIN_ROLES,
      scopeType: 'department',
      scopeId: departmentId,
    });
  }

  private async hasManagerRole(
    principal: UserEntity,
    departmentId: string,
    permissionCode: string,
  ): Promise<boolean> {
    try {
      await this.assertManager(principal, departmentId, permissionCode);
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) return false;
      throw error;
    }
  }

  private async hasRoleInInstitution(
    userId: string,
    roleCode: 'student',
    departmentId: string,
    programId: string,
  ) {
    const assignments = await this.dataSource.getRepository(UserRoleAssignmentEntity).find({
      where: {
        userId,
        revokedAt: IsNull(),
        assignedAt: LessThanOrEqual(new Date()),
      },
      relations: { role: true },
    });
    return assignments.some(
      (assignment) =>
        assignment.role?.code === roleCode &&
        ((assignment.scopeType === 'global' && assignment.scopeId === null) ||
          (assignment.scopeType === 'department' && assignment.scopeId === departmentId) ||
          (assignment.scopeType === 'program' && assignment.scopeId === programId)),
    );
  }

  private async currentPlacement(userId: string) {
    return this.dataSource
      .getRepository(AcademicProgramEntity)
      .manager.getRepository(StudentAcademicPlacementEntity)
      .createQueryBuilder('placement')
      .innerJoinAndSelect('placement.program', 'program')
      .innerJoinAndSelect('program.department', 'department')
      .innerJoinAndSelect('department.college', 'college')
      .leftJoinAndSelect('college.university', 'university')
      .innerJoin('program.credentialLevel', 'credentialLevel')
      .where('placement.userId = :userId', { userId })
      .andWhere('placement.effectiveTo IS NULL')
      .andWhere('placement.effectiveFrom <= CURRENT_DATE')
      .andWhere('program.status = :active', { active: 'active' })
      .andWhere('program.deletedAt IS NULL')
      .andWhere('department.status = :active', { active: 'active' })
      .andWhere('department.deletedAt IS NULL')
      .andWhere('college.status = :active', { active: 'active' })
      .andWhere('college.deletedAt IS NULL')
      .andWhere(
        '(college.universityId IS NULL OR (university.status = :active AND university.deletedAt IS NULL))',
        { active: 'active' },
      )
      .andWhere('credentialLevel.status = :active', { active: 'active' })
      .andWhere('credentialLevel.deletedAt IS NULL')
      .getOne();
  }

  private async requireUser(userId: string) {
    const user = await this.dataSource.getRepository(UserEntity).findOne({
      where: { id: userId },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private async requireOffering(offeringId: string) {
    const offering = await this.dataSource.getRepository(CourseOfferingEntity).findOne({
      where: { id: offeringId },
      relations: {
        course: { department: { college: { university: true } } },
        term: true,
      },
    });
    if (
      !offering ||
      offering.deletedAt ||
      offering.course.status !== 'active' ||
      offering.course.deletedAt ||
      offering.course.department.status !== 'active' ||
      offering.course.department.deletedAt ||
      offering.course.department.college.status !== 'active' ||
      offering.course.department.college.deletedAt ||
      (offering.course.department.college.universityId !== null &&
        (!offering.course.department.college.university ||
          offering.course.department.college.university.status !== 'active' ||
          offering.course.department.college.university.deletedAt)) ||
      offering.term.deletedAt
    ) {
      throw new NotFoundException('Active course offering not found');
    }
    return offering;
  }

  private async requireSection(sectionId: string) {
    const section = await this.dataSource
      .getRepository(AcademicSectionEntity)
      .findOne({
        where: { id: sectionId },
        relations: {
          courseOffering: {
            course: { department: { college: { university: true } } },
            term: true,
          },
        },
      });
    if (!section) throw new NotFoundException('Academic section not found');
    return section;
  }

  private async requireEnrollment(enrollmentId: string) {
    const enrollment = await this.dataSource
      .getRepository(AcademicStudentEnrollmentEntity)
      .findOne({
        where: { id: enrollmentId },
        relations: {
          section: {
            courseOffering: {
              course: { department: { college: { university: true } } },
              term: true,
            },
          },
        },
      });
    if (!enrollment) throw new NotFoundException('Enrollment not found');
    return enrollment;
  }

  private sectionQuery() {
    return this.dataSource
      .getRepository(AcademicSectionEntity)
      .createQueryBuilder('section')
      .innerJoinAndSelect('section.courseOffering', 'offering')
      .innerJoinAndSelect('offering.course', 'course')
      .innerJoinAndSelect('course.department', 'department')
      .innerJoinAndSelect('department.college', 'college')
      .leftJoinAndSelect('college.university', 'university')
      .innerJoinAndSelect('offering.term', 'term')
      .andWhere('offering.deletedAt IS NULL')
      .andWhere('course.status = :courseActive', { courseActive: 'active' })
      .andWhere('course.deletedAt IS NULL')
      .andWhere('department.status = :departmentActive', {
        departmentActive: 'active',
      })
      .andWhere('department.deletedAt IS NULL')
      .andWhere('college.status = :collegeActive', { collegeActive: 'active' })
      .andWhere('college.deletedAt IS NULL')
      .andWhere(
        '(college.universityId IS NULL OR (university.status = :universityActive AND university.deletedAt IS NULL))',
        { universityActive: 'active' },
      )
      .andWhere('term.deletedAt IS NULL');
  }

  private applySearch(builder: ReturnType<AcademicOperationsService['sectionQuery']>, search?: string) {
    if (!search) return;
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    builder.andWhere(
      '(section.code ILIKE :search OR offering.code ILIKE :search OR course.code ILIKE :search OR course.nameAr ILIKE :search OR course.nameEn ILIKE :search)',
      { search: pattern },
    );
  }

  private async lockSection(manager: EntityManager, sectionId: string) {
    return manager
      .getRepository(AcademicSectionEntity)
      .createQueryBuilder('section')
      .leftJoinAndSelect('section.courseOffering', 'courseOffering')
      .leftJoinAndSelect('courseOffering.course', 'course')
      .leftJoinAndSelect('course.department', 'department')
      .leftJoinAndSelect('department.college', 'college')
      .leftJoinAndSelect('college.university', 'university')
      .leftJoinAndSelect('courseOffering.term', 'term')
      .where('section.id = :sectionId', { sectionId })
      .setLock('pessimistic_write', undefined, ['section'])
      .getOne();
  }

  private async lockOffering(manager: EntityManager, offeringId: string) {
    return manager
      .getRepository(CourseOfferingEntity)
      .createQueryBuilder('offering')
      .leftJoinAndSelect('offering.course', 'course')
      .leftJoinAndSelect('course.department', 'department')
      .leftJoinAndSelect('department.college', 'college')
      .leftJoinAndSelect('college.university', 'university')
      .leftJoinAndSelect('offering.term', 'term')
      .where('offering.id = :offeringId', { offeringId })
      .setLock('pessimistic_write', undefined, ['offering'])
      .getOne();
  }

  private async activeEnrollmentCounts(sectionIds: string[]) {
    if (sectionIds.length === 0) return new Map<string, number>();
    const rows = await this.dataSource
      .getRepository(AcademicStudentEnrollmentEntity)
      .createQueryBuilder('enrollment')
      .select('enrollment.sectionId', 'section_id')
      .addSelect('COUNT(*)', 'active_count')
      .where('enrollment.sectionId IN (:...sectionIds)', { sectionIds })
      .andWhere('enrollment.status = :status', { status: ACTIVE_ENROLLMENT })
      .groupBy('enrollment.sectionId')
      .getRawMany<{ section_id: string; active_count: string }>();
    return new Map(rows.map((row) => [row.section_id, Number(row.active_count)]));
  }

  private async countActiveEnrollments(sectionId: string) {
    return this.dataSource.getRepository(AcademicStudentEnrollmentEntity).count({
      where: { sectionId, status: ACTIVE_ENROLLMENT },
    });
  }

  private async activeOfferingEnrollments(studentUserId: string, offeringIds: string[]) {
    if (!offeringIds.length) return new Set<string>();
    const rows = await this.dataSource
      .getRepository(AcademicStudentEnrollmentEntity)
      .createQueryBuilder('enrollment')
      .innerJoin('enrollment.section', 'section')
      .select('DISTINCT section.courseOfferingId', 'offering_id')
      .where('enrollment.studentUserId = :studentUserId', { studentUserId })
      .andWhere('enrollment.status = :status', { status: ACTIVE_ENROLLMENT })
      .andWhere('section.courseOfferingId IN (:...offeringIds)', { offeringIds })
      .getRawMany<{ offering_id: string }>();
    return new Set(rows.map(({ offering_id }) => offering_id));
  }

  private sectionSummary(section: AcademicSectionEntity, activeEnrollmentCount?: number) {
    const offering = section.courseOffering;
    const course = offering.course;
    const term = offering.term;
    return {
      id: section.id,
      courseOfferingId: section.courseOfferingId,
      code: section.code,
      capacity: section.capacity,
      activeEnrollmentCount,
      seatsAvailable:
        activeEnrollmentCount === undefined
          ? undefined
          : Math.max(0, section.capacity - activeEnrollmentCount),
      status: section.status,
      schedule: section.schedule,
      enrollmentOpensAt: section.enrollmentOpensAt?.toISOString() ?? null,
      enrollmentClosesAt: section.enrollmentClosesAt?.toISOString() ?? null,
      course: {
        id: course.id,
        code: course.code,
        nameAr: course.nameAr,
        nameEn: course.nameEn,
        departmentId: course.departmentId,
      },
      term: {
        id: term.id,
        code: term.code,
        nameAr: term.nameAr,
        nameEn: term.nameEn,
        startsOn: term.startsOn,
        endsOn: term.endsOn,
        status: term.status,
      },
    };
  }

  private page<T>(
    data: T[],
    query: Pick<AcademicOperationsQueryDto, 'page' | 'pageSize'>,
    totalItems: number,
  ) {
    const totalPages = Math.ceil(totalItems / query.pageSize);
    return {
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages,
        hasNext: query.page < totalPages,
        hasPrevious: query.page > 1,
      },
    };
  }

  private async audit(
    manager: EntityManager,
    event: {
      sectionId?: string;
      departmentId: string;
      targetUserId?: string;
      actorUserId: string;
      eventType: string;
      details: AcademicOperationAuditDetails;
    },
  ) {
    await manager.getRepository(AcademicOperationAuditEventEntity).insert({
      sectionId: event.sectionId ?? null,
      departmentId: event.departmentId,
      targetUserId: event.targetUserId ?? null,
      actorUserId: event.actorUserId,
      eventType: event.eventType,
      details: event.details,
    });
  }

  private assertOpenForEnrollment(
    section: AcademicSectionEntity,
    offering: CourseOfferingEntity,
    requireWindow = true,
  ) {
    if (
      section.status !== 'open' ||
      offering.status !== 'open' ||
      offering.deletedAt ||
      offering.course.status !== 'active' ||
      offering.course.deletedAt ||
      offering.course.department.status !== 'active' ||
      offering.course.department.deletedAt ||
      offering.course.department.college.status !== 'active' ||
      offering.course.department.college.deletedAt ||
      (offering.course.department.college.universityId !== null &&
        (!offering.course.department.college.university ||
          offering.course.department.college.university.status !== 'active' ||
          offering.course.department.college.university.deletedAt)) ||
      offering.term.status === 'cancelled' ||
      offering.term.deletedAt
    ) {
      throw new ConflictException('Section is not open for enrollment');
    }
    if (requireWindow) this.assertWindowOpen(section);
  }

  private assertWindowOpen(
    section: Pick<AcademicSectionEntity, 'enrollmentOpensAt' | 'enrollmentClosesAt'>,
    now = new Date(),
  ) {
    if (!this.isWindowOpen(section, now)) {
      throw new ConflictException('Enrollment window is not open');
    }
  }

  private isWindowOpen(
    section: Pick<AcademicSectionEntity, 'enrollmentOpensAt' | 'enrollmentClosesAt'>,
    now: Date,
  ) {
    return Boolean(
      section.enrollmentOpensAt &&
        section.enrollmentClosesAt &&
        now >= section.enrollmentOpensAt &&
        now < section.enrollmentClosesAt,
    );
  }

  private assertWindowPair(opensAt?: string | null, closesAt?: string | null) {
    if ((opensAt == null) !== (closesAt == null)) {
      throw new ConflictException('Both enrollment window boundaries must be configured together');
    }
    if (opensAt && closesAt && new Date(closesAt) <= new Date(opensAt)) {
      throw new ConflictException('Enrollment window closing time must be after its opening time');
    }
  }

  private assertSchedule(schedule: AcademicSectionMeeting[]) {
    for (const meeting of schedule) {
      if (meeting.endsAt <= meeting.startsAt) {
        throw new ConflictException('Each meeting must end after it starts on the same day');
      }
    }
  }

  private toDate(value?: string | null) {
    return value == null ? null : new Date(value);
  }

  private assertEnabled() {
    if (!this.config.get<boolean>('academicOperations.enabled', false)) {
      throw new ServiceUnavailableException(
        'Academic operations are disabled until explicitly enabled in this environment',
      );
    }
  }

  private isUniqueViolation(error: unknown) {
    if (typeof error !== 'object' || error === null) return false;
    if ('code' in error && error.code === '23505') return true;
    if ('driverError' in error) {
      const driverError = error.driverError;
      return (
        typeof driverError === 'object' &&
        driverError !== null &&
        'code' in driverError &&
        driverError.code === '23505'
      );
    }
    return false;
  }
}
