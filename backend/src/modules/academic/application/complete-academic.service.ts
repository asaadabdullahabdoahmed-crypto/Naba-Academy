import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { UserEntity } from '../../identity/infrastructure/persistence/entities/user.entity';
import { AcademicAuthorizationService } from './academic-authorization.service';
import {
  AdmissionApplicationEntity,
  FinanceLedgerEntryEntity,
  AcademicDocumentEntity,
  AcademicMessageEntity,
  AcademicSurveyEntity,
  AcademicSurveyResponseEntity,
  LibraryResourceEntity,
  LibraryReservationEntity,
  GraduationClearanceEntity,
} from '../infrastructure/persistence/complete-academic.entity';

@Injectable()
export class CompleteAcademicService {
  constructor(
    @InjectRepository(AdmissionApplicationEntity) private readonly admissions: Repository<AdmissionApplicationEntity>,
    @InjectRepository(FinanceLedgerEntryEntity) private readonly finance: Repository<FinanceLedgerEntryEntity>,
    @InjectRepository(AcademicDocumentEntity) private readonly documents: Repository<AcademicDocumentEntity>,
    @InjectRepository(AcademicMessageEntity) private readonly messages: Repository<AcademicMessageEntity>,
    @InjectRepository(AcademicSurveyEntity) private readonly surveys: Repository<AcademicSurveyEntity>,
    @InjectRepository(AcademicSurveyResponseEntity) private readonly surveyResponses: Repository<AcademicSurveyResponseEntity>,
    @InjectRepository(LibraryResourceEntity) private readonly libraryResources: Repository<LibraryResourceEntity>,
    @InjectRepository(LibraryReservationEntity) private readonly libraryReservations: Repository<LibraryReservationEntity>,
    @InjectRepository(GraduationClearanceEntity) private readonly clearances: Repository<GraduationClearanceEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly authorization?: AcademicAuthorizationService,
  ) {}

  private assertEnabled(): void {
    if (this.config.get<boolean>('completeAcademic.enabled') !== true) {
      throw new ForbiddenException({ code: 'COMPLETE_ACADEMIC_DISABLED', message: 'Complete academic modules are not enabled.' });
    }
  }

  private assertActive(user: UserEntity): void {
    if (!user || user.accountStatus !== 'active' || !user.emailVerifiedAt) {
      throw new ForbiddenException('An active verified identity is required.');
    }
  }

  private async audit(actor: UserEntity, action: string, entityType: string, entityId: string | null, details: unknown): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO "complete_academic_audit_events" ("actor_user_id","action","entity_type","entity_id","details") VALUES ($1,$2,$3,$4,$5)`,
      [actor.id, action, entityType, entityId, JSON.stringify(details || {})],
    );
  }

  async submitAdmission(email: string, nationalId: string | null, programId: string | null, user: UserEntity | null) {
    this.assertEnabled();
    const application = this.admissions.create({
      applicantUserId: user?.id || null,
      email: email.trim().toLowerCase(),
      nationalId: nationalId || null,
      programId: programId || null,
      status: 'submitted',
      submittedAt: new Date(),
    });
    const saved = await this.admissions.save(application);
    if (user) await this.audit(user, 'ADMISSION_SUBMITTED', 'admission_application', saved.id, { email: saved.email });
    return saved;
  }

  async getPublicAdmissionStatus(id: string, nationalId: string) {
    this.assertEnabled();
    const application = await this.admissions.findOne({ where: { id } });
    if (!application || application.nationalId !== nationalId.trim()) {
      throw new NotFoundException('Admission application not found.');
    }
    return {
      id: application.id,
      status: application.status,
      submittedAt: application.submittedAt,
      decidedAt: application.decidedAt,
    };
  }

  async decideAdmission(id: string, status: 'accepted'|'rejected'|'waitlisted', notes: string | undefined, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const application = await this.admissions.findOneBy({ id });
    if (!application) throw new NotFoundException('Admission application not found.');
    if (!application.programId) {
      throw new ForbiddenException('Admission decisions require a verifiable program department scope.');
    }
    const programs = await this.dataSource.query(
      `SELECT "department_id" AS "departmentId" FROM "academic_programs" WHERE "id" = $1 AND "status" = 'active' AND "deleted_at" IS NULL`,
      [application.programId],
    ) as Array<{ departmentId: string }>;
    const departmentId = programs[0]?.departmentId;
    if (!departmentId) throw new ForbiddenException('Admission application has no active department scope.');
    if (!this.authorization) throw new ForbiddenException('Academic authorization is unavailable.');
    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.admissions.manage',
      roleCodes: ['department_head', 'system_admin'],
      scopeType: 'department',
      scopeId: departmentId,
    });
    application.status = status;
    application.decidedAt = new Date();
    application.decidedByUserId = user.id;
    application.decisionNotes = notes || null;
    const saved = await this.admissions.save(application);
    await this.audit(user, 'ADMISSION_DECISION', 'admission_application', id, { status, notes });
    return saved;
  }

  async postFinanceEntry(studentUserId: string, entryType: 'charge'|'payment'|'adjustment'|'waiver', amountMinor: number, currency: string, description: string, reference: string | undefined, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    if (!Number.isSafeInteger(amountMinor) || amountMinor === 0) throw new BadRequestException('A non-zero integer minor amount is required.');
    const saved = await this.finance.save(this.finance.create({
      studentUserId,
      entryType,
      amountMinor: String(amountMinor),
      currency: currency.trim().toUpperCase(),
      description,
      reference: reference || null,
      postedByUserId: user.id,
    }));
    await this.audit(user, 'FINANCE_POSTED', 'finance_ledger_entry', saved.id, { studentUserId, entryType, amountMinor, currency });
    return saved;
  }

  async getFinanceBalance(studentUserId: string, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    if (studentUserId !== user.id) {
      throw new ForbiddenException('Only the student or an authorized finance administrator may read this balance.');
    }
    const entries = (await this.finance.find({ where: { studentUserId } })).filter((entry) => !entry.voidedAt);
    const balanceMinor = entries.reduce((sum, entry) => {
      const amount = Number(entry.amountMinor);
      return sum + (entry.entryType === 'charge' || entry.entryType === 'adjustment' ? amount : -amount);
    }, 0);
    return { studentUserId, balanceMinor, currency: entries[0]?.currency || 'SAR' };
  }

  async requestDocument(documentType: string, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const code = `NABA-${randomBytes(12).toString('hex').toUpperCase()}`;
    const saved = await this.documents.save(this.documents.create({
      studentUserId: user.id,
      documentType,
      status: 'requested',
      verificationCode: code,
      requestedByUserId: user.id,
    }));
    await this.audit(user, 'DOCUMENT_REQUESTED', 'academic_document', saved.id, { documentType });
    return saved;
  }

  async verifyDocument(code: string) {
    this.assertEnabled();
    const document = await this.documents.findOne({ where: { verificationCode: code.trim().toUpperCase(), status: 'issued' } });
    if (!document) throw new NotFoundException('Issued document not found.');
    return { verificationCode: document.verificationCode, documentType: document.documentType, issuedAt: document.issuedAt, status: document.status };
  }

  async sendMessage(recipientUserId: string, subject: string, body: string, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    if (recipientUserId === user.id) throw new BadRequestException('You cannot send a message to yourself.');
    const saved = await this.messages.save(this.messages.create({ senderUserId: user.id, recipientUserId, subject, body }));
    await this.audit(user, 'MESSAGE_SENT', 'academic_message', saved.id, { recipientUserId });
    return saved;
  }

  async inbox(user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    return this.messages.find({ where: { recipientUserId: user.id, deletedAt: undefined } as never, order: { sentAt: 'DESC' } });
  }

  async openSurvey(titleAr: string, titleEn: string, surveyType: string, closesAt: string | undefined, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const saved = await this.surveys.save(this.surveys.create({
      titleAr, titleEn, surveyType, status: 'open', opensAt: new Date(), closesAt: closesAt ? new Date(closesAt) : null, createdByUserId: user.id,
    }));
    await this.audit(user, 'SURVEY_OPENED', 'academic_survey', saved.id, { surveyType });
    return saved;
  }

  async respondSurvey(id: string, answers: unknown, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const survey = await this.surveys.findOneBy({ id });
    if (!survey || survey.status !== 'open') throw new BadRequestException('Survey is not open.');
    if (survey.closesAt && survey.closesAt <= new Date()) throw new BadRequestException('Survey has closed.');
    const saved = await this.surveyResponses.save(this.surveyResponses.create({ surveyId: id, respondentUserId: user.id, answers }));
    await this.audit(user, 'SURVEY_SUBMITTED', 'academic_survey_response', saved.id, { surveyId: id });
    return saved;
  }

  async reserveResource(id: string, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    return this.dataSource.transaction(async (manager) => {
      const resources = manager.getRepository(LibraryResourceEntity);
      const reservations = manager.getRepository(LibraryReservationEntity);
      const resource = await resources.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!resource || resource.status !== 'available') throw new BadRequestException('Library resource is unavailable.');

      const saved = await reservations.save(reservations.create({ resourceId: id, studentUserId: user.id, status: 'reserved' }));
      resource.status = 'reserved';
      await resources.save(resource);
      await manager.query(
        `INSERT INTO "complete_academic_audit_events" ("actor_user_id","action","entity_type","entity_id","details") VALUES ($1,$2,$3,$4,$5)`,
        [user.id, 'LIBRARY_RESERVED', 'library_reservation', saved.id, JSON.stringify({ resourceId: id })],
      );
      return saved;
    });
  }

  async listAvailableLibraryResources(search: string | undefined, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const normalizedSearch = search?.trim() || null;
    const searchPattern = normalizedSearch?.replace(/[\\%_]/g, '\\$&');
    return this.dataSource.query(
      `SELECT id,
              title_ar AS "titleAr",
              title_en AS "titleEn",
              resource_type AS "resourceType",
              isbn,
              status
       FROM library_resources
       WHERE status = 'available'
         AND ($1::text IS NULL
           OR title_ar ILIKE $2 ESCAPE E'\\\\'
           OR title_en ILIKE $2 ESCAPE E'\\\\'
           OR COALESCE(isbn, '') ILIKE $2 ESCAPE E'\\\\')
       ORDER BY title_en ASC, id ASC
       LIMIT 100`,
      [normalizedSearch, searchPattern ? `%${searchPattern}%` : null],
    );
  }

  async listMyLibraryReservations(user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    return this.dataSource.query(
      `SELECT reservation.id,
              reservation.status,
              reservation.reserved_at AS "reservedAt",
              reservation.fulfilled_at AS "fulfilledAt",
              reservation.cancelled_at AS "cancelledAt",
              resource.id AS "resourceId",
              resource.title_ar AS "titleAr",
              resource.title_en AS "titleEn",
              resource.resource_type AS "resourceType",
              resource.isbn
       FROM library_reservations reservation
       INNER JOIN library_resources resource ON resource.id = reservation.resource_id
       WHERE reservation.student_user_id = $1
       ORDER BY reservation.reserved_at DESC, reservation.id DESC
       LIMIT 100`,
      [user.id],
    );
  }

  async listLibraryResourcesForAdministration(search: string | undefined, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const normalizedSearch = search?.trim() || null;
    const searchPattern = normalizedSearch?.replace(/[\\%_]/g, '\\$&');
    return this.dataSource.query(
      `SELECT id,
              title_ar AS "titleAr",
              title_en AS "titleEn",
              resource_type AS "resourceType",
              isbn,
              status,
              created_at AS "createdAt"
       FROM library_resources
       WHERE ($1::text IS NULL
         OR title_ar ILIKE $2 ESCAPE E'\\\\'
         OR title_en ILIKE $2 ESCAPE E'\\\\'
         OR COALESCE(isbn, '') ILIKE $2 ESCAPE E'\\\\')
       ORDER BY title_en ASC, id ASC
       LIMIT 200`,
      [normalizedSearch, searchPattern ? `%${searchPattern}%` : null],
    );
  }

  async createLibraryResourceForAdministration(
    titleAr: string,
    titleEn: string,
    resourceType: string,
    isbn: string | undefined,
    user: UserEntity,
  ) {
    this.assertEnabled();
    this.assertActive(user);
    const resource = await this.libraryResources.save(
      this.libraryResources.create({
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim(),
        resourceType: resourceType.trim(),
        isbn: isbn?.trim() || null,
        privateObjectKey: null,
        status: 'available',
      }),
    );
    await this.audit(user, 'LIBRARY_RESOURCE_CREATED', 'library_resource', resource.id, {
      resourceType: resource.resourceType,
    });
    return {
      id: resource.id,
      titleAr: resource.titleAr,
      titleEn: resource.titleEn,
      resourceType: resource.resourceType,
      isbn: resource.isbn,
      status: resource.status,
    };
  }

  async submitClearance(requirements: Record<string, unknown>, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    let clearance = await this.clearances.findOne({ where: { studentUserId: user.id } });
    if (!clearance) clearance = this.clearances.create({ studentUserId: user.id, programId: null, status: 'in_progress', requirements: {} });
    clearance.requirements = requirements;
    clearance.status = 'submitted';
    clearance.submittedAt = new Date();
    const saved = await this.clearances.save(clearance);
    await this.audit(user, 'CLEARANCE_SUBMITTED', 'graduation_clearance', saved.id, { requirements });
    return saved;
  }

  async reportSummary(user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const [students, admissions, finance, documents, surveys, library, clearances] = await Promise.all([
      this.dataSource.query(`SELECT count(*)::int AS count FROM "users"`),
      this.admissions.count(),
      this.finance.count(),
      this.documents.count(),
      this.surveys.count(),
      this.libraryReservations.count(),
      this.clearances.count(),
    ]);
    return {
      users: students[0]?.count || 0,
      admissions,
      financeEntries: finance,
      documents,
      surveys,
      libraryReservations: library,
      graduationClearances: clearances,
    };
  }

  async listUsersForAdministration(actor: UserEntity, query: { search?: string; role?: 'system_admin' | 'college_dean' | 'department_head' | 'instructor' | 'student' } = {}) {
    this.assertEnabled();
    this.assertActive(actor);
    return this.dataSource.query(`
      SELECT u.id,u.email,u.name_ar AS "nameAr",u.name_en AS "nameEn",u.account_status AS "accountStatus",u.email_verified_at AS "emailVerifiedAt",
             COALESCE(json_agg(DISTINCT jsonb_build_object(
               'code',r.code,'nameEn',r.name_en,'nameAr',r.name_ar,
               'scopeType',ura.scope_type,'scopeId',ura.scope_id,
               'scopeNameAr',CASE ura.scope_type
                 WHEN 'college' THEN sc.name_ar
                 WHEN 'department' THEN sd.name_ar
                 WHEN 'program' THEN sp.name_ar
                 WHEN 'course_offering' THEN so.code
                 ELSE NULL END,
               'scopeNameEn',CASE ura.scope_type
                 WHEN 'college' THEN sc.name_en
                 WHEN 'department' THEN sd.name_en
                 WHEN 'program' THEN sp.name_en
                 WHEN 'course_offering' THEN so.code
                 ELSE NULL END
             )) FILTER (WHERE r.id IS NOT NULL),'[]'::json) AS roles
      FROM users u
      LEFT JOIN user_role_assignments ura ON ura.user_id=u.id AND ura.revoked_at IS NULL AND ura.assigned_at<=now()
      LEFT JOIN roles r ON r.id=ura.role_id
      LEFT JOIN colleges sc
        ON ura.scope_type='college' AND sc.id=ura.scope_id
      LEFT JOIN departments sd
        ON ura.scope_type='department' AND sd.id=ura.scope_id
      LEFT JOIN academic_programs sp
        ON ura.scope_type='program' AND sp.id=ura.scope_id
      LEFT JOIN course_offerings so
        ON ura.scope_type='course_offering' AND so.id=ura.scope_id
      WHERE ($1::text='' OR strpos(lower(u.name_ar),lower($1))>0
        OR strpos(lower(u.name_en),lower($1))>0 OR strpos(lower(u.email),lower($1))>0)
        AND ($2::text IS NULL OR EXISTS (
          SELECT 1 FROM user_role_assignments sa JOIN roles sr ON sr.id=sa.role_id
          WHERE sa.user_id=u.id AND sa.revoked_at IS NULL AND sa.assigned_at<=now() AND sr.code=$2
        ))
      GROUP BY u.id,u.email,u.name_ar,u.name_en,u.account_status,u.email_verified_at
      ORDER BY u.name_ar,u.name_en,u.id
      LIMIT 100
    `, [query.search?.trim() || '', query.role ?? null]);
  }

  async getUserForAdministration(userId: string, actor: UserEntity) {
    this.assertEnabled();
    this.assertActive(actor);
    const users = await this.dataSource.query(`
      SELECT u.id,u.email,u.name_ar AS "nameAr",u.name_en AS "nameEn",u.account_status AS "accountStatus",u.email_verified_at AS "emailVerifiedAt",
             COALESCE(json_agg(DISTINCT jsonb_build_object(
               'code',r.code,'nameEn',r.name_en,'nameAr',r.name_ar,
               'scopeType',ura.scope_type,'scopeId',ura.scope_id,
               'scopeNameAr',CASE ura.scope_type
                 WHEN 'college' THEN sc.name_ar
                 WHEN 'department' THEN sd.name_ar
                 WHEN 'program' THEN sp.name_ar
                 WHEN 'course_offering' THEN so.code
                 ELSE NULL END,
               'scopeNameEn',CASE ura.scope_type
                 WHEN 'college' THEN sc.name_en
                 WHEN 'department' THEN sd.name_en
                 WHEN 'program' THEN sp.name_en
                 WHEN 'course_offering' THEN so.code
                 ELSE NULL END
             )) FILTER (WHERE r.id IS NOT NULL),'[]'::json) AS roles
      FROM users u
      LEFT JOIN user_role_assignments ura ON ura.user_id=u.id AND ura.revoked_at IS NULL
      LEFT JOIN roles r ON r.id=ura.role_id
      LEFT JOIN colleges sc
        ON ura.scope_type='college' AND sc.id=ura.scope_id
      LEFT JOIN departments sd
        ON ura.scope_type='department' AND sd.id=ura.scope_id
      LEFT JOIN academic_programs sp
        ON ura.scope_type='program' AND sp.id=ura.scope_id
      LEFT JOIN course_offerings so
        ON ura.scope_type='course_offering' AND so.id=ura.scope_id
      WHERE u.id=$1
      GROUP BY u.id,u.email,u.name_ar,u.name_en,u.account_status,u.email_verified_at
    `, [userId]) as Array<{
      id: string;
      email: string;
      nameAr: string;
      nameEn: string;
      accountStatus: string;
      emailVerifiedAt: Date | null;
      roles: Array<{ code: string; nameEn: string; nameAr: string; scopeType: string; scopeId: string | null; scopeNameAr?: string | null; scopeNameEn?: string | null }>;
    }>;
    const user = users[0];
    if (!user) throw new NotFoundException('User account not found.');
    return user;
  }

  async listStudentsForAdministration(search?: string, limit = 100) {
    this.assertEnabled();
    const boundedLimit = Math.min(Math.max(Number.isInteger(limit) ? limit : 100, 1), 100);
    return this.dataSource.query(`
      SELECT DISTINCT u.id,u.email,u.account_status AS "accountStatus",u.email_verified_at AS "emailVerifiedAt",
             p.id AS "placementId",p.academic_program_id AS "programId",CASE WHEN p.id IS NOT NULL THEN 'active' ELSE NULL END AS "placementStatus"
      FROM users u
      JOIN user_role_assignments ura ON ura.user_id=u.id AND ura.revoked_at IS NULL
      JOIN roles r ON r.id=ura.role_id AND r.code='student'
      LEFT JOIN student_academic_placements p ON p.user_id=u.id AND p.effective_to IS NULL
      WHERE ($1::text IS NULL OR u.email ILIKE '%'||$1||'%' OR u.national_id::text ILIKE '%'||$1||'%')
      ORDER BY u.email
      LIMIT $2
    `, [search?.trim() || null, boundedLimit]);
  }

  async setUserAccountStatus(userId: string, status: 'active'|'disabled', actor: UserEntity) {
    this.assertEnabled();
    this.assertActive(actor);
    if (!['active','disabled'].includes(status)) throw new BadRequestException('Only active or disabled status is allowed.');
    await this.dataSource.transaction(async (manager) => {
      const result = await manager.query(
        `UPDATE users SET account_status=$2,updated_at=now() WHERE id=$1 RETURNING id`,
        [userId,status],
      );
      if (!result.length) throw new NotFoundException('User not found.');
      await manager.query(
        `INSERT INTO complete_academic_audit_events (actor_user_id,action,entity_type,entity_id,details)
         VALUES ($1,'USER_ACCOUNT_STATUS_UPDATED','user',$2,$3)`,
        [actor.id,userId,JSON.stringify({status})],
      );
    });
    return { id: userId, accountStatus: status };
  }

  async assignUserRole(userId: string, roleCode: 'system_admin'|'department_head'|'instructor'|'student', scopeType: 'global'|'department'|'program'|'course_offering', scopeId: string|null, actor: UserEntity) {
    this.assertEnabled();
    this.assertActive(actor);
    const allowedRoles = new Set(['system_admin','department_head','instructor','student']);
    const allowedScopes = new Set(['global','department','program','course_offering']);
    if (!allowedRoles.has(roleCode) || !allowedScopes.has(scopeType)) throw new BadRequestException('Invalid role or scope.');
    if ((scopeType === 'global') !== (scopeId === null)) throw new BadRequestException('Global roles require no scope; scoped roles require an ID.');

    const roleScopes: Record<string, readonly string[]> = {
      system_admin: ['global'],
      department_head: ['department'],
      instructor: ['department'],
      student: ['global', 'department', 'program'],
    };

    if (!roleScopes[roleCode]?.includes(scopeType)) {
      throw new BadRequestException(
        'Role is incompatible with the selected scope.'
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const role = await manager.query(`SELECT id FROM roles WHERE code=$1`, [roleCode]);
      if (!role.length) throw new NotFoundException('Role not found.');
      const user = await manager.query(`SELECT id FROM users WHERE id=$1`, [userId]);
      if (!user.length) throw new NotFoundException('User not found.');
      if (scopeId !== null) {
        const scopeTables = {
          department: 'departments',
          program: 'academic_programs',
          course_offering: 'course_offerings',
        } as const;

        if (scopeType === 'global') {
          throw new BadRequestException('Invalid global scope.');
        }

        const table = scopeTables[scopeType];

        if (!table) {
          throw new BadRequestException('Invalid academic scope.');
        }

        const scope = await manager.query(
          scopeType === 'department'
            ? `SELECT d.id
               FROM departments d
               JOIN colleges c ON c.id=d.college_id
               WHERE d.id=$1
                 AND d.status='active'
                 AND d.deleted_at IS NULL
                 AND c.status='active'
                 AND c.deleted_at IS NULL
                 AND (
                   c.university_id IS NULL OR EXISTS (
                     SELECT 1 FROM universities u
                     WHERE u.id=c.university_id
                       AND u.status='active'
                       AND u.deleted_at IS NULL
                   )
                 )
               FOR SHARE OF d,c`
            : `SELECT p.id
               FROM academic_programs p
               JOIN departments d ON d.id=p.department_id
               JOIN colleges c ON c.id=d.college_id
               WHERE p.id=$1
                 AND p.status='active'
                 AND p.deleted_at IS NULL
                 AND d.status='active'
                 AND d.deleted_at IS NULL
                 AND c.status='active'
                 AND c.deleted_at IS NULL
                 AND (
                   c.university_id IS NULL OR EXISTS (
                     SELECT 1 FROM universities u
                     WHERE u.id=c.university_id
                       AND u.status='active'
                       AND u.deleted_at IS NULL
                   )
                 )
               FOR SHARE OF p,d,c`,
          [scopeId],
        );

        if (!scope.length) {
          throw new NotFoundException('Academic role scope does not exist.');
        }
      }

      await manager.query(
        `INSERT INTO user_role_assignments (user_id,role_id,scope_type,scope_id,assigned_by_user_id,assigned_at)
         VALUES ($1,$2,$3,$4,$5,now())
         ON CONFLICT DO NOTHING`,
        [userId,role[0].id,scopeType,scopeId,actor.id],
      );
      await manager.query(
        `INSERT INTO complete_academic_audit_events (actor_user_id,action,entity_type,entity_id,details)
         VALUES ($1,'USER_ROLE_ASSIGNED','user',$2,$3)`,
        [actor.id,userId,JSON.stringify({roleCode,scopeType,scopeId})],
      );
    });
    return { id: userId, roleCode, scopeType, scopeId };
  }

  async revokeUserRole(userId: string, roleCode: 'system_admin'|'department_head'|'instructor'|'student', scopeType: 'global'|'department'|'program'|'course_offering', scopeId: string|null, actor: UserEntity) {
    this.assertEnabled();
    this.assertActive(actor);
    await this.dataSource.transaction(async (manager) => {
      const result = await manager.query(`
        UPDATE user_role_assignments ura SET revoked_at=now(),revoked_by_user_id=$5,revocation_reason='Administrative role revocation'
        FROM roles r
        WHERE ura.role_id=r.id AND ura.user_id=$1 AND r.code=$2 AND ura.scope_type=$3
          AND (($4::uuid IS NULL AND ura.scope_id IS NULL) OR ura.scope_id=$4)
          AND ura.revoked_at IS NULL
        RETURNING ura.id
      `, [userId,roleCode,scopeType,scopeId,actor.id]);
      if (!result.length) throw new NotFoundException('Active role assignment not found.');
      await manager.query(
        `INSERT INTO complete_academic_audit_events (actor_user_id,action,entity_type,entity_id,details)
         VALUES ($1,'USER_ROLE_REVOKED','user',$2,$3)`,
        [actor.id,userId,JSON.stringify({roleCode,scopeType,scopeId})],
      );
    });
    return { id: userId, roleCode, scopeType, scopeId, revoked: true };
  }

  /** Explicit, audited administrator action; never runs during startup or migration. */
  async enableInstructorTeaching(policyVersion: string, actor: UserEntity) {
    this.assertEnabled();
    this.assertActive(actor);
    if (policyVersion !== 'instructor-teaching-v1') throw new BadRequestException('Unknown permission policy');
    const permissionCodes = ['academic.sections.read', 'academic.sections.manage',
      'academic.assessments.manage', 'academic.grades.manage'];
    return this.dataSource.transaction(async manager => {
      const administrators = await manager.query(`
        SELECT ura.id FROM user_role_assignments ura
        JOIN roles r ON r.id=ura.role_id
        JOIN role_permissions rp ON rp.role_id=r.id
        JOIN permissions p ON p.id=rp.permission_id
        WHERE ura.user_id=$1 AND ura.revoked_at IS NULL AND ura.assigned_at<=now()
          AND r.code='system_admin' AND ura.scope_type='global' AND ura.scope_id IS NULL
          AND p.code='academic.roles.manage'
        LIMIT 1`, [actor.id]);
      if (!administrators.length) throw new ForbiddenException('A global permission administrator is required');
      const roles = await manager.query(`SELECT id FROM roles WHERE code='instructor' FOR UPDATE`);
      const permissions = await manager.query(`SELECT id,code FROM permissions WHERE code=ANY($1::text[])`, [permissionCodes]);
      if (roles.length !== 1 || permissions.length !== permissionCodes.length) {
        throw new BadRequestException('Instructor role or required permission definitions are missing');
      }
      let added = 0;
      for (const permission of permissions) {
        const rows = await manager.query(`INSERT INTO role_permissions (role_id,permission_id,approval_reference)
          VALUES ($1,$2,$3) ON CONFLICT (role_id,permission_id) DO NOTHING RETURNING role_id`,
          [roles[0].id, permission.id, `UI:${actor.id}:${policyVersion}`]);
        added += rows.length;
      }
      await manager.query(`INSERT INTO complete_academic_audit_events
        (actor_user_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,$5)`,
        [actor.id, 'INSTRUCTOR_TEACHING_PERMISSIONS_APPROVED', 'role', roles[0].id,
          JSON.stringify({ policyVersion, permissionCodes, added })]);
      return { added, alreadyPresent: permissionCodes.length - added };
    });
  }

  async listRolePermissions() {
    this.assertEnabled();
    return this.dataSource.query(`
      SELECT r.code AS "roleCode",COALESCE(json_agg(jsonb_build_object(
        'code',p.code,'nameEn',p.name_en,'nameAr',p.name_ar
      ) ORDER BY p.code) FILTER (WHERE p.id IS NOT NULL),'[]'::json) AS permissions
      FROM roles r
      LEFT JOIN role_permissions rp ON rp.role_id=r.id
      LEFT JOIN permissions p ON p.id=rp.permission_id
      GROUP BY r.code
      ORDER BY r.code
    `);
  }

  async listAdmissions(limit = 100) {
    this.assertEnabled();
    const boundedLimit = Math.min(Math.max(Number.isInteger(limit) ? limit : 100, 1), 100);
    return this.dataSource.query(`
      SELECT id,email,program_id AS "programId",status,
             submitted_at AS "submittedAt",decided_at AS "decidedAt",decision_notes AS "decisionNotes",updated_at AS "updatedAt"
      FROM admission_applications ORDER BY submitted_at DESC NULLS LAST LIMIT $1
    `, [boundedLimit]);
  }

  async listFinance(limit = 100) {
    this.assertEnabled();
    const boundedLimit = Math.min(Math.max(Number.isInteger(limit) ? limit : 100, 1), 100);
    return this.dataSource.query(`
      SELECT e.id,e.student_user_id AS "studentUserId",u.email AS "studentEmail",e.entry_type AS "entryType",
             e.amount_minor::text AS "amountMinor",e.currency,e.description,e.reference,e.posted_at AS "postedAt",e.voided_at AS "voidedAt"
      FROM finance_ledger_entries e
      LEFT JOIN users u ON u.id=e.student_user_id
      ORDER BY e.posted_at DESC LIMIT $1
    `, [boundedLimit]);
  }

  async listDocuments(limit = 100) {
    this.assertEnabled();
    const boundedLimit = Math.min(Math.max(Number.isInteger(limit) ? limit : 100, 1), 100);
    return this.dataSource.query(`
      SELECT d.id,d.student_user_id AS "studentUserId",u.email AS "studentEmail",d.document_type AS "documentType",
             d.status,d.verification_code AS "verificationCode",d.requested_at AS "requestedAt",d.issued_at AS "issuedAt"
      FROM academic_documents d LEFT JOIN users u ON u.id=d.student_user_id
      ORDER BY d.requested_at DESC LIMIT $1
    `, [boundedLimit]);
  }

  async listGraduation(limit = 100) {
    this.assertEnabled();
    const boundedLimit = Math.min(Math.max(Number.isInteger(limit) ? limit : 100, 1), 100);
    return this.dataSource.query(`
      SELECT g.id,g.student_user_id AS "studentUserId",u.email AS "studentEmail",g.program_id AS "programId",
             g.status,g.requirements,g.submitted_at AS "submittedAt",g.approved_at AS "approvedAt",g.conferral_at AS "conferralAt"
      FROM graduation_clearance g LEFT JOIN users u ON u.id=g.student_user_id
      ORDER BY g.updated_at DESC LIMIT $1
    `, [boundedLimit]);
  }

  async listLibrary(limit = 100) {
    this.assertEnabled();
    const boundedLimit = Math.min(Math.max(Number.isInteger(limit) ? limit : 100, 1), 100);
    const [resources,reservations] = await Promise.all([
      this.dataSource.query(`SELECT id,title_ar AS "titleAr",title_en AS "titleEn",resource_type AS "resourceType",isbn,status,created_at AS "createdAt" FROM library_resources ORDER BY created_at DESC LIMIT $1`, [boundedLimit]),
      this.dataSource.query(`SELECT r.id,r.resource_id AS "resourceId",r.student_user_id AS "studentUserId",u.email AS "studentEmail",r.status,r.reserved_at AS "reservedAt",r.fulfilled_at AS "fulfilledAt",r.cancelled_at AS "cancelledAt" FROM library_reservations r LEFT JOIN users u ON u.id=r.student_user_id ORDER BY r.reserved_at DESC LIMIT $1`, [boundedLimit]),
    ]);
    return { resources, reservations };
  }

  async listStudyPlans(search?: string, limit = 100) {
    this.assertEnabled();
    const boundedLimit = Math.min(Math.max(Number.isInteger(limit) ? limit : 100, 1), 100);
    return this.dataSource.query(`
      SELECT sp.id,sp.program_id AS "programId",sp.name_ar AS "nameAr",sp.name_en AS "nameEn",
             sp.version,sp.status,sp.effective_from AS "effectiveFrom",sp.effective_to AS "effectiveTo",
             sp.created_at AS "createdAt",sp.updated_at AS "updatedAt",
             COALESCE(json_agg(jsonb_build_object(
               'courseId',spc.course_id,'recommendedTerm',spc.recommended_term,
               'courseType',spc.course_type,'required',spc.required,'minimumGrade',spc.minimum_grade
             ) ORDER BY spc.recommended_term) FILTER (WHERE spc.course_id IS NOT NULL),'[]'::json) AS courses
      FROM study_plans sp
      LEFT JOIN study_plan_courses spc ON spc.study_plan_id=sp.id
      WHERE ($1::text IS NULL OR sp.name_en ILIKE '%'||$1||'%' OR sp.name_ar ILIKE '%'||$1||'%')
      GROUP BY sp.id
      ORDER BY sp.updated_at DESC
      LIMIT $2
    `, [search?.trim() || null,boundedLimit]);
  }

  async createStudyPlan(input: { programId:string; nameAr:string; nameEn:string; effectiveFrom?:string|null }, actor: UserEntity) {
    this.assertEnabled();
    this.assertActive(actor);
    const programId = input.programId?.trim();
    const nameAr = input.nameAr?.trim();
    const nameEn = input.nameEn?.trim();
    if (!programId || !nameAr || !nameEn) throw new BadRequestException('Program and bilingual plan names are required.');
    const result = await this.dataSource.query(`
      INSERT INTO study_plans (program_id,name_ar,name_en,version,status,effective_from,created_by_user_id)
      SELECT $1,$2,$3,COALESCE(MAX(version),0)+1,'draft',$4,$5
      FROM study_plans WHERE program_id=$1
      RETURNING id,name_ar AS "nameAr",name_en AS "nameEn",version,status
    `, [programId,nameAr,nameEn,input.effectiveFrom ? new Date(input.effectiveFrom) : null,actor.id]);
    await this.audit(actor,'STUDY_PLAN_CREATED','study_plan',result[0].id,{programId,nameEn});
    return result[0];
  }

  async listPlatformSettings() {
    this.assertEnabled();
    return this.dataSource.query(`
      SELECT key,value,updated_by_user_id AS "updatedByUserId",created_at AS "createdAt",updated_at AS "updatedAt"
      FROM platform_settings ORDER BY key
    `);
  }

  async updatePlatformSetting(key: string, value: unknown, actor: UserEntity) {
    this.assertEnabled();
    this.assertActive(actor);
    const normalizedKey = key?.trim();
    if (!normalizedKey || normalizedKey.length > 100) throw new BadRequestException('A valid setting key is required.');
    if (value === null || typeof value !== 'object') throw new BadRequestException('Setting value must be a JSON object.');
    await this.dataSource.transaction(async (manager) => {
      await manager.query(`
        INSERT INTO platform_settings (key,value,updated_by_user_id)
        VALUES ($1,$2,$3)
        ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value,updated_by_user_id=EXCLUDED.updated_by_user_id,updated_at=now()
      `, [normalizedKey,JSON.stringify(value),actor.id]);
      await manager.query(`
        INSERT INTO complete_academic_audit_events (actor_user_id,action,entity_type,entity_id,details)
        VALUES ($1,'PLATFORM_SETTING_UPDATED','platform_setting',$2,$3)
      `, [actor.id,normalizedKey,JSON.stringify({key:normalizedKey,value})]);
    });
    return { key: normalizedKey, value };
  }

  async listAuditEvents(actor: UserEntity, limit = 100) {
    this.assertEnabled();
    this.assertActive(actor);
    const boundedLimit = Math.min(Math.max(Number.isInteger(limit) ? limit : 100, 1), 100);
    return this.dataSource.query(
      `SELECT id,actor_user_id AS "actorUserId",action,entity_type AS "entityType",entity_id AS "entityId",details,occurred_at AS "occurredAt"
       FROM complete_academic_audit_events
       UNION ALL
       SELECT id,actor_user_id AS "actorUserId",event_type AS "action",'academic_operation' AS "entityType",COALESCE(section_id,target_user_id,department_id) AS "entityId",details,created_at AS "occurredAt"
       FROM academic_operation_audit_events
       ORDER BY "occurredAt" DESC
       LIMIT $1`,
      [boundedLimit],
    );
  }
}
