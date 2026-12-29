import { randomUUID } from 'node:crypto';
import {
  OBJECT_STORAGE,
  ObjectStorage,
} from '../../../infrastructure/storage/storage.interface';
import { AcademicSectionEntity } from '../infrastructure/persistence/academic-operations.entity';
import {
  LEARNING_MEDIA_MAX_BYTES,
  LearningMediaFile,
  validateLearningMedia,
} from './learning-media.util';
import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource, In, IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { UserEntity } from '../../identity/infrastructure/persistence/entities/user.entity';
import { UserRoleAssignmentEntity } from '../../identity/infrastructure/persistence/entities/user-role-assignment.entity';
import {
  LearningModuleEntity, LearningLessonEntity, LearningProgressEntity,
  GraduationProjectEntity, GraduationProjectMilestoneEntity, FieldTrainingEntity,
  HelpdeskTicketEntity, HelpdeskTicketCommentEntity, NotificationEntity,
  AcademicCalendarEventEntity, AlumniProfileEntity, AcademicPolicyValueEntity,
} from '../infrastructure/persistence/remaining-academic.entity';
import { AcademicStudentEnrollmentEntity, AcademicTeacherSectionAssignmentEntity } from '../infrastructure/persistence/academic-operations.entity';
import { AcademicAuthorizationService } from './academic-authorization.service';

@Injectable()
export class RemainingAcademicService {
  constructor(
    @InjectRepository(LearningModuleEntity) private readonly modules: Repository<LearningModuleEntity>,
    @InjectRepository(LearningLessonEntity) private readonly lessons: Repository<LearningLessonEntity>,
    @InjectRepository(LearningProgressEntity) private readonly progress: Repository<LearningProgressEntity>,
    @InjectRepository(GraduationProjectEntity) private readonly projects: Repository<GraduationProjectEntity>,
    @InjectRepository(GraduationProjectMilestoneEntity) private readonly milestones: Repository<GraduationProjectMilestoneEntity>,
    @InjectRepository(FieldTrainingEntity) private readonly training: Repository<FieldTrainingEntity>,
    @InjectRepository(HelpdeskTicketEntity) private readonly tickets: Repository<HelpdeskTicketEntity>,
    @InjectRepository(HelpdeskTicketCommentEntity) private readonly ticketComments: Repository<HelpdeskTicketCommentEntity>,
    @InjectRepository(NotificationEntity) private readonly notifications: Repository<NotificationEntity>,
    @InjectRepository(AcademicCalendarEventEntity) private readonly calendar: Repository<AcademicCalendarEventEntity>,
    @InjectRepository(AlumniProfileEntity) private readonly alumni: Repository<AlumniProfileEntity>,
    @InjectRepository(AcademicPolicyValueEntity) private readonly policies: Repository<AcademicPolicyValueEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly authorization: AcademicAuthorizationService,
    @Optional()
    @Inject(OBJECT_STORAGE)
    private readonly learningStorage?: ObjectStorage,
  ) {}

  private assertEnabled(): void {
    if (this.config.get<boolean>('completeAcademic.enabled') !== true) {
      throw new ForbiddenException({ code: 'COMPLETE_ACADEMIC_DISABLED', message: 'Remaining academic modules are not enabled.' });
    }
  }
  private assertActive(user: UserEntity): void {
    if (!user || user.accountStatus !== 'active' || !user.emailVerifiedAt) throw new ForbiddenException('An active verified identity is required.');
  }
  private async assertSectionTeacher(sectionId: string, user: UserEntity): Promise<void> {
    this.assertActive(user);
    const assignment = await this.dataSource.getRepository(AcademicTeacherSectionAssignmentEntity).findOne({ where: { sectionId, teacherUserId: user.id, status: 'active' } });
    if (!assignment) throw new ForbiddenException('Instructor is not assigned to this section.');
  }
  private activeRoleAssignments(user: UserEntity): Promise<UserRoleAssignmentEntity[]> {
    return this.dataSource.getRepository(UserRoleAssignmentEntity).find({
      where: {
        userId: user.id,
        revokedAt: IsNull(),
        assignedAt: LessThanOrEqual(new Date()),
      },
      relations: { role: true },
    });
  }
  private async audit(actor: UserEntity, action: string, entityType: string, entityId: string, details: unknown): Promise<void> {
    await this.dataSource.query(`INSERT INTO "complete_academic_audit_events" ("actor_user_id","action","entity_type","entity_id","details") VALUES ($1,$2,$3,$4,$5)`, [actor.id, action, entityType, entityId, JSON.stringify(details || {})]);
  }

  async createModule(sectionId: string, titleAr: string, titleEn: string, displayOrder: number, user: UserEntity) {
    this.assertEnabled(); await this.assertSectionTeacher(sectionId, user);
    const existing = await this.modules.findOne({ where: { sectionId, displayOrder } });
    if (existing) throw new BadRequestException('A learning module already uses this display order.');
    const saved = await this.modules.save(this.modules.create({ sectionId,titleAr,titleEn,displayOrder,status:'draft',createdByUserId:user.id }));
    await this.audit(user,'LEARNING_MODULE_CREATED','learning_module',saved.id,{sectionId}); return saved;
  }
  async listPublishedModules(sectionId: string, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const enrollment = await this.dataSource.getRepository(AcademicStudentEnrollmentEntity).findOne({
      where: { sectionId, studentUserId: user.id, status: 'active' } as never,
    });
    if (!enrollment) throw new ForbiddenException('Student is not enrolled in this section.');
    const modules = await this.modules.find({
      where: { sectionId, status: 'published' },
      order: { displayOrder: 'ASC' },
    });
    return modules.map(({ id, sectionId: publishedSectionId, titleAr, titleEn, descriptionAr, descriptionEn, displayOrder }) => ({
      id,
      sectionId: publishedSectionId,
      titleAr,
      titleEn,
      descriptionAr,
      descriptionEn,
      displayOrder,
    }));
  }
  async listInstructorModules(sectionId: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertSectionTeacher(sectionId, user);
    const modules = await this.modules.find({
      where: { sectionId },
      order: { displayOrder: 'ASC' },
    });
    return modules.map(({ id, sectionId: moduleSectionId, titleAr, titleEn, displayOrder, status }) => ({
      id,
      sectionId: moduleSectionId,
      titleAr,
      titleEn,
      displayOrder,
      status,
    }));
  }
  async listInstructorLessons(moduleId: string, user: UserEntity) {
    this.assertEnabled();
    const module = await this.modules.findOneBy({ id: moduleId });
    if (!module) throw new NotFoundException('Learning module not found.');
    await this.assertSectionTeacher(module.sectionId, user);
    const lessons = await this.lessons.find({
      where: { moduleId },
      order: { displayOrder: 'ASC' },
    });
    return lessons.map(({ id, moduleId: lessonModuleId, titleAr, titleEn, contentType, displayOrder, status }) => ({
      id,
      moduleId: lessonModuleId,
      titleAr,
      titleEn,
      contentType,
      displayOrder,
      status,
    }));
  }
  async publishModule(id: string, user: UserEntity) {
    this.assertEnabled(); const module = await this.modules.findOneBy({id}); if (!module) throw new NotFoundException('Learning module not found.');
    await this.assertSectionTeacher(module.sectionId,user); module.status='published'; const saved=await this.modules.save(module);
    await this.audit(user,'LEARNING_MODULE_PUBLISHED','learning_module',id,{}); return saved;
  }
  async createLesson(moduleId: string, input: {titleAr:string;titleEn:string;contentType:'text'|'video'|'document'|'link';textContent?:string;privateObjectKey?:string;displayOrder:number}, user: UserEntity) {
    this.assertEnabled(); const module=await this.modules.findOneBy({id:moduleId}); if(!module) throw new NotFoundException('Learning module not found.');
    await this.assertSectionTeacher(module.sectionId,user);
    if (
      input.privateObjectKey ||
      input.contentType === 'video' ||
      input.contentType === 'document'
    ) {
      throw new BadRequestException('Use the lesson media upload endpoint.');
    }

    const saved=await this.lessons.save(this.lessons.create({moduleId,titleAr:input.titleAr,titleEn:input.titleEn,contentType:input.contentType,textContent:input.textContent||null,privateObjectKey:input.privateObjectKey||null,displayOrder:input.displayOrder,status:'draft'}));
    await this.audit(user,'LEARNING_LESSON_CREATED','learning_lesson',saved.id,{}); return saved;
  }
  async publishLesson(id: string, user: UserEntity) {
    this.assertEnabled(); const lesson=await this.lessons.findOneBy({id}); if(!lesson) throw new NotFoundException('Lesson not found.');
    const module=await this.modules.findOneBy({id:lesson.moduleId}); if(!module) throw new NotFoundException('Learning module not found.');
    await this.assertSectionTeacher(module.sectionId,user); lesson.status='published'; const saved=await this.lessons.save(lesson);
    await this.audit(user,'LEARNING_LESSON_PUBLISHED','learning_lesson',id,{}); return saved;
  }
  async listLessons(moduleId: string, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const module = await this.modules.findOneBy({ id: moduleId });
    if (!module || module.status !== 'published') throw new NotFoundException('Learning module not found.');
    const enrollment = await this.dataSource.getRepository(AcademicStudentEnrollmentEntity).findOne({
      where: { sectionId: module.sectionId, studentUserId: user.id, status: 'active' } as never,
    });
    if (!enrollment) throw new ForbiddenException('Student is not enrolled in this section.');
    const lessons = await this.lessons.find({
      where: { moduleId, status: 'published' },
      order: { displayOrder: 'ASC' },
    });
    const progressRows = lessons.length
      ? await this.progress.find({
          where: { lessonId: In(lessons.map(({ id }) => id)), studentUserId: user.id },
        })
      : [];
    const progressByLesson = new Map(progressRows.map((row) => [row.lessonId, row]));
    return lessons.map(({ id, moduleId: publishedModuleId, titleAr, titleEn, contentType, textContent, displayOrder }) => ({
      id,
      moduleId: publishedModuleId,
      titleAr,
      titleEn,
      contentType,
      textContent,
      displayOrder,
      progressPercent: progressByLesson.get(id)?.progressPercent ?? 0,
    }));
  }
  async updateProgress(id: string, progressPercent: number, user: UserEntity) {
    this.assertEnabled(); this.assertActive(user); if(!Number.isInteger(progressPercent)||progressPercent<0||progressPercent>100) throw new BadRequestException('Progress must be an integer from 0 to 100.');
    const lesson = await this.lessons.findOneBy({ id, status: 'published' });
    if (!lesson) throw new NotFoundException('Published lesson not found.');
    const module = await this.modules.findOneBy({ id: lesson.moduleId, status: 'published' });
    if (!module) throw new NotFoundException('Published learning module not found.');
    const enrollment = await this.dataSource.getRepository(AcademicStudentEnrollmentEntity).findOne({
      where: { sectionId: module.sectionId, studentUserId: user.id, status: 'active' } as never,
    });
    if (!enrollment) throw new ForbiddenException('Student is not enrolled in this section.');
    let row=await this.progress.findOne({where:{lessonId:id,studentUserId:user.id}});
    if(!row) row=this.progress.create({lessonId:id,studentUserId:user.id,status:'in_progress',progressPercent:0});
    row.progressPercent=progressPercent; row.status=progressPercent===100?'completed':'in_progress'; row.completedAt=progressPercent===100?new Date():null;
    const saved=await this.progress.save(row); await this.audit(user,'LEARNING_PROGRESS_UPDATED','learning_progress',saved.id,{progressPercent}); return saved;
  }


  private async assertMediaTeacher(
    module: LearningModuleEntity,
    user: UserEntity,
  ): Promise<void> {
    await this.assertSectionTeacher(module.sectionId, user);

    const section = await this.dataSource
      .getRepository(AcademicSectionEntity)
      .findOne({
        where: { id: module.sectionId },
        relations: { courseOffering: { course: true } },
      });

    const departmentId = section?.courseOffering?.course?.departmentId;
    if (!departmentId) {
      throw new ForbiddenException('A valid course department is required.');
    }

    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.sections.manage',
      roleCodes: ['instructor'],
      scopeType: 'department',
      scopeId: departmentId,
    });
  }

  async createMediaLesson(
    moduleId: string,
    input: { titleAr: string; titleEn: string; displayOrder: number },
    file: LearningMediaFile | undefined,
    user: UserEntity,
  ) {
    this.assertEnabled();
    this.assertActive(user);

    const module = await this.modules.findOneBy({ id: moduleId });
    if (!module || module.status !== 'published') {
      throw new NotFoundException('Publish the learning module first.');
    }

    await this.assertMediaTeacher(module, user);
    const media = validateLearningMedia(file);

    if (
      !input.titleAr?.trim() ||
      !input.titleEn?.trim() ||
      input.titleAr.trim().length > 255 ||
      input.titleEn.trim().length > 255 ||
      !Number.isInteger(input.displayOrder) ||
      input.displayOrder < 1
    ) {
      throw new BadRequestException('Valid lesson titles and order are required.');
    }

    const storage = this.learningStorage;
    if (!storage || await storage.checkHealth() !== 'up') {
      throw new ServiceUnavailableException({
        code: 'LEARNING_STORAGE_UNAVAILABLE',
        message: 'Private lesson storage is not available.',
      });
    }

    const id = randomUUID();
    const key = `learning/${module.id}/${id}`;
    let uploaded = false;

    try {
      await storage.putObject(
        key,
        file!.buffer,
        media.contentType,
        { lessonId: id, uploadedBy: user.id },
      );
      uploaded = true;

      // Recheck access after the upload and before saving the lesson.
      await this.assertMediaTeacher(module, user);

      await this.dataSource.transaction(async manager => {
        await manager.save(
          LearningLessonEntity,
          this.lessons.create({
            id,
            moduleId,
            titleAr: input.titleAr.trim(),
            titleEn: input.titleEn.trim(),
            contentType: media.lessonType,
            privateObjectKey: key,
            textContent: null,
            displayOrder: input.displayOrder,
            status: 'draft',
          }),
        );

        await manager.query(
          `INSERT INTO complete_academic_audit_events
           (actor_user_id,action,entity_type,entity_id,details)
           VALUES ($1,$2,$3,$4,$5)`,
          [
            user.id,
            'LEARNING_MEDIA_UPLOADED',
            'learning_lesson',
            id,
            JSON.stringify({
              moduleId,
              contentType: media.contentType,
              size: file!.size,
            }),
          ],
        );
      });

      return { id, moduleId, contentType: media.lessonType, status: 'draft' };
    } catch (error) {
      if (uploaded) {
        await storage.deleteObject(key).catch(() => undefined);
      }
      throw error;
    }
  }

  async getStudentLessonMedia(lessonId: string, user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);

    const lesson = await this.lessons.findOneBy({
      id: lessonId,
      status: 'published',
    });
    if (!lesson || !['document', 'video'].includes(lesson.contentType)) {
      throw new NotFoundException('Published lesson media not found.');
    }

    const module = await this.modules.findOneBy({
      id: lesson.moduleId,
      status: 'published',
    });
    if (!module) {
      throw new NotFoundException('Published learning module not found.');
    }

    const enrollment = await this.dataSource
      .getRepository(AcademicStudentEnrollmentEntity)
      .findOne({
        where: {
          sectionId: module.sectionId,
          studentUserId: user.id,
          status: 'active',
        },
      });

    if (!enrollment) {
      throw new ForbiddenException('Active course enrollment is required.');
    }

    const expectedKey = `learning/${module.id}/${lesson.id}`;
    if (lesson.privateObjectKey !== expectedKey) {
      throw new ForbiddenException('The lesson media reference is not supported.');
    }

    const storage = this.learningStorage;
    if (!storage) {
      throw new ServiceUnavailableException('Private lesson storage is unavailable.');
    }

    const object = await storage.headObject(expectedKey);
    const contentType = object.metadata?.contentType;
    const size = object.metadata?.size;

    const allowedTypes = lesson.contentType === 'document'
      ? ['application/pdf']
      : ['video/mp4', 'video/webm'];

    if (
      !object.exists ||
      !contentType ||
      !allowedTypes.includes(contentType) ||
      !size ||
      size > LEARNING_MEDIA_MAX_BYTES
    ) {
      throw new NotFoundException('The lesson file is missing or invalid.');
    }

    const expiresInSeconds = 120;
    const url = await storage.createSignedDownloadUrl(
      expectedKey,
      expiresInSeconds,
    );

    return { url, contentType, expiresInSeconds };
  }

  async createProject(titleAr:string,titleEn:string,proposal:string|undefined,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user); const saved=await this.projects.save(this.projects.create({studentUserId:user.id,titleAr,titleEn,proposal:proposal||null,status:'draft'}));
    await this.audit(user,'GRADUATION_PROJECT_CREATED','graduation_project',saved.id,{}); return saved;
  }
  async submitProject(id:string,user:UserEntity) {
    this.assertEnabled(); const project=await this.projects.findOneBy({id}); if(!project) throw new NotFoundException('Graduation project not found.');
    if(project.studentUserId!==user.id) throw new ForbiddenException('Only the student owner can submit this project.');
    project.status='submitted'; const saved=await this.projects.save(project); await this.audit(user,'GRADUATION_PROJECT_SUBMITTED','graduation_project',id,{}); return saved;
  }
  async reviewProject(id:string,status:'approved'|'rejected',notes:string|undefined,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user);
    const project=await this.projects.findOneBy({id}); if(!project) throw new NotFoundException('Graduation project not found.');
    if (project.supervisorUserId !== user.id) {
      const placements = await this.dataSource.query(
        `SELECT program."department_id" AS "departmentId"
         FROM "student_academic_placements" placement
         INNER JOIN "academic_programs" program
           ON program."id" = placement."academic_program_id"
         WHERE placement."user_id" = $1
           AND placement."effective_to" IS NULL
           AND placement."effective_from" <= CURRENT_DATE
           AND program."status" = 'active'
           AND program."deleted_at" IS NULL
         ORDER BY placement."effective_from" DESC, placement."recorded_at" DESC
         LIMIT 1`,
        [project.studentUserId],
      ) as Array<{ departmentId: string }>;
      const departmentId = placements[0]?.departmentId;
      if (!departmentId) {
        throw new ForbiddenException('Project review requires the assigned supervisor or a department-scoped reviewer.');
      }
      await this.authorization.assertScopedPermission(user, {
        permissionCode: 'academic.graduation.manage',
        roleCodes: ['department_head', 'system_admin'],
        scopeType: 'department',
        scopeId: departmentId,
      });
    }
    project.status=status; const saved=await this.projects.save(project); await this.audit(user,'GRADUATION_PROJECT_REVIEWED','graduation_project',id,{status,notes}); return saved;
  }
  async createMilestone(projectId:string,title:string,description:string|undefined,dueAt:string|undefined,user:UserEntity) {
    this.assertEnabled(); const project=await this.projects.findOneBy({id:projectId}); if(!project) throw new NotFoundException('Graduation project not found.');
    if(project.supervisorUserId!==user.id) throw new ForbiddenException('Only the assigned supervisor can manage milestones.');
    const saved=await this.milestones.save(this.milestones.create({projectId,title,description:description||null,dueAt:dueAt?new Date(dueAt):null,status:'pending'}));
    await this.audit(user,'PROJECT_MILESTONE_CREATED','graduation_project_milestone',saved.id,{}); return saved;
  }

  async createTraining(studentUserId:string,siteName:string,supervisorName:string,startsAt:string,endsAt:string,requiredHours:number,user:UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const start=new Date(startsAt), end=new Date(endsAt);
    if(!Number.isInteger(requiredHours)||requiredHours<0||end<=start) throw new BadRequestException('A valid training period and non-negative required hours are required.');
    await this.assertTrainingManagementScope(user, studentUserId);
    const saved=await this.training.save(this.training.create({studentUserId,siteName,supervisorName,startsAt:start,endsAt:end,requiredHours,completedHours:0,status:'planned'}));
    await this.audit(user,'FIELD_TRAINING_CREATED','field_training',saved.id,{}); return saved;
  }
  async updateTraining(id:string,completedHours:number,status:string,evaluation:unknown,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user); const row=await this.training.findOneBy({id}); if(!row) throw new NotFoundException('Field training record not found.');
    await this.assertTrainingManagementScope(user, row.studentUserId);
    if(!Number.isInteger(completedHours)||completedHours<0||completedHours>row.requiredHours) throw new BadRequestException('Completed hours exceed the valid range.');
    if(!['planned','active','completed','cancelled'].includes(status)) throw new BadRequestException('Invalid field-training status.');
    row.completedHours=completedHours; row.status=status; row.evaluation=evaluation||null; const saved=await this.training.save(row);
    await this.audit(user,'FIELD_TRAINING_UPDATED','field_training',id,{completedHours,status}); return saved;
  }

  private async assertTrainingManagementScope(user: UserEntity, studentUserId: string): Promise<void> {
    const placements = (await this.dataSource.query(
      `SELECT program."department_id" AS "departmentId"
       FROM "student_academic_placements" placement
       INNER JOIN "academic_programs" program
         ON program."id" = placement."academic_program_id"
       WHERE placement."user_id" = $1
         AND placement."effective_to" IS NULL
         AND placement."effective_from" <= CURRENT_DATE
         AND program."status" = 'active'
         AND program."deleted_at" IS NULL
       ORDER BY placement."effective_from" DESC, placement."recorded_at" DESC
       LIMIT 1`,
      [studentUserId],
    )) as Array<{ departmentId: string }>;
    const departmentId = placements[0]?.departmentId;
    if (!departmentId) {
      throw new ForbiddenException('Field training requires an active student department placement.');
    }
    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.graduation.manage',
      roleCodes: ['department_head', 'system_admin'],
      scopeType: 'department',
      scopeId: departmentId,
    });
  }

  async createTicket(category:string,subject:string,description:string,priority:'low'|'normal'|'high'|'urgent',user:UserEntity) {
    this.assertEnabled(); this.assertActive(user); const saved=await this.tickets.save(this.tickets.create({requesterUserId:user.id,category,subject,description,status:'open',priority}));
    await this.audit(user,'HELPDESK_TICKET_CREATED','helpdesk_ticket',saved.id,{}); return saved;
  }
  async ticketInbox(user:UserEntity) { this.assertEnabled(); this.assertActive(user); return this.tickets.find({where:{requesterUserId:user.id},order:{createdAt:'DESC'}}); }
  async listTickets(user:UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const tickets = await this.tickets.find({order:{createdAt:'DESC'},take:100});
    const authorized = [];
    for (const ticket of tickets) {
      try {
        await this.assertSupportTicketScope(user, ticket.requesterUserId);
        authorized.push(ticket);
      } catch (error) {
        if (!(error instanceof ForbiddenException)) throw error;
      }
    }
    return authorized;
  }
  async listTicketsForAdministration(user:UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    return this.tickets.find({order:{createdAt:'DESC'},take:100});
  }
  async updateTicket(id:string,status:string,priority:string,assignedToUserId:string|undefined,resolution:string|undefined,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user); const ticket=await this.tickets.findOneBy({id}); if(!ticket) throw new NotFoundException('Ticket not found.');
    await this.assertSupportTicketScope(user, ticket.requesterUserId);
    return this.persistTicketUpdate(ticket,id,status,priority,assignedToUserId,resolution,user);
  }
  async updateTicketForAdministration(id:string,status:string,priority:string,assignedToUserId:string|undefined,resolution:string|undefined,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user); const ticket=await this.tickets.findOneBy({id}); if(!ticket) throw new NotFoundException('Ticket not found.');
    return this.persistTicketUpdate(ticket,id,status,priority,assignedToUserId,resolution,user);
  }
  private async persistTicketUpdate(ticket:HelpdeskTicketEntity,id:string,status:string,priority:string,assignedToUserId:string|undefined,resolution:string|undefined,user:UserEntity) {
    if(!['open','in_progress','waiting','resolved','closed','cancelled'].includes(status)||!['low','normal','high','urgent'].includes(priority)) throw new BadRequestException('Invalid ticket status or priority.');
    ticket.status=status; ticket.priority=priority; ticket.assignedToUserId=assignedToUserId||ticket.assignedToUserId; ticket.resolution=resolution||ticket.resolution; ticket.resolvedAt=['resolved','closed'].includes(status)?new Date():null;
    const saved=await this.tickets.save(ticket); await this.audit(user,'HELPDESK_TICKET_UPDATED','helpdesk_ticket',id,{status,priority}); return saved;
  }
  private async assertSupportTicketScope(user: UserEntity, requesterUserId: string): Promise<void> {
    const placements = await this.dataSource.query(
      `SELECT program."department_id" AS "departmentId"
       FROM "student_academic_placements" placement
       INNER JOIN "academic_programs" program ON program."id" = placement."academic_program_id"
       WHERE placement."user_id" = $1
         AND placement."effective_to" IS NULL
         AND placement."effective_from" <= CURRENT_DATE
         AND program."status" = 'active'
         AND program."deleted_at" IS NULL
       ORDER BY placement."effective_from" DESC, placement."recorded_at" DESC
       LIMIT 1`,
      [requesterUserId],
    ) as Array<{ departmentId: string }>;
    const departmentId = placements[0]?.departmentId;
    if (!departmentId) throw new ForbiddenException('Support ticket has no verifiable department scope.');
    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.support.manage',
      roleCodes: ['department_head'],
      scopeType: 'department',
      scopeId: departmentId,
    });
  }
  async addTicketComment(id:string,body:string,isInternal:boolean,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user);
    const ticket=await this.tickets.findOneBy({id}); if(!ticket) throw new NotFoundException('Ticket not found.');
    if (ticket.requesterUserId === user.id) {
      if (isInternal) throw new ForbiddenException('Ticket requesters cannot post internal comments.');
    } else {
      const staffRoles = new Set(['instructor', 'department_head', 'system_admin']);
      const assignments = await this.activeRoleAssignments(user);
      const hasStaffRole = assignments.some((assignment) =>
        staffRoles.has(assignment.role?.code ?? ''),
      );
      if (ticket.assignedToUserId !== user.id || !hasStaffRole) {
        throw new ForbiddenException('Only the requester or assigned support staff can comment on this ticket.');
      }
    }
    const saved=await this.ticketComments.save(this.ticketComments.create({ticketId:id,authorUserId:user.id,body,isInternal}));
    await this.audit(user,'HELPDESK_COMMENT_ADDED','helpdesk_ticket_comment',saved.id,{ticketId:id}); return saved;
  }

  async enqueueNotification(recipientUserId:string,type:string,title:string,body:string,payload:unknown,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user);
    const placements = await this.dataSource.query(
      `SELECT program."department_id" AS "departmentId"
       FROM "student_academic_placements" placement
       INNER JOIN "academic_programs" program ON program."id" = placement."academic_program_id"
       WHERE placement."user_id" = $1
         AND placement."effective_to" IS NULL
         AND placement."effective_from" <= CURRENT_DATE
         AND program."status" = 'active'
         AND program."deleted_at" IS NULL
       ORDER BY placement."effective_from" DESC, placement."recorded_at" DESC
       LIMIT 1`,
      [recipientUserId],
    ) as Array<{ departmentId: string }>;
    const departmentId = placements[0]?.departmentId;
    if (!departmentId) throw new ForbiddenException('Notification recipient has no verifiable department scope.');
    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.support.manage',
      roleCodes: ['department_head'],
      scopeType: 'department',
      scopeId: departmentId,
    });
    const saved=await this.notifications.save(this.notifications.create({recipientUserId,type,title,body,payload:payload||null,status:'pending',attemptCount:0,nextAttemptAt:new Date()}));
    await this.audit(user,'NOTIFICATION_ENQUEUED','notification',saved.id,{}); return saved;
  }
  async notificationsForUser(user:UserEntity) { this.assertEnabled(); this.assertActive(user); return this.notifications.find({where:{recipientUserId:user.id},order:{createdAt:'DESC'}}); }
  async markNotificationRead(id:string,user:UserEntity) { this.assertEnabled(); const row=await this.notifications.findOneBy({id}); if(!row||row.recipientUserId!==user.id) throw new ForbiddenException('Notification is not owned by this student.');
    row.readAt=new Date(); return this.notifications.save(row);
  }
  async dispatchPendingNotifications(limit = 100) {
    this.assertEnabled();
    const now = new Date();
    const pending = await this.notifications.find({
      where: { status: 'pending' } as never,
      order: { nextAttemptAt: 'ASC' },
      take: Math.min(Math.max(limit, 1), 100),
    });
    let delivered = 0;
    for (const notification of pending) {
      if (notification.nextAttemptAt > now) continue;
      notification.attemptCount += 1;
      notification.status = 'delivered';
      notification.deliveredAt = now;
      await this.notifications.save(notification);
      delivered += 1;
    }
    return { delivered };
  }
  async createCalendarEvent(title:string,description:string|undefined,startsAt:string,endsAt:string,scopeType:string,scopeId:string|undefined,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user); const start=new Date(startsAt), end=new Date(endsAt); if(end<start) throw new BadRequestException('Calendar end cannot precede start.');
    if(!['global','department','section'].includes(scopeType)) throw new BadRequestException('Invalid calendar scope.');
    if(scopeType!=='global'&&!scopeId) throw new BadRequestException('Scoped calendar events require scope ID.');
    if (scopeType === 'global') {
      throw new ForbiddenException('Department or section users cannot publish global calendar events.');
    }
    if (scopeType === 'department') {
      if ((user as UserEntity & { departmentId?: string }).departmentId &&
          (user as UserEntity & { departmentId?: string }).departmentId !== scopeId) {
        throw new ForbiddenException('Department-scoped calendar events require an exact assigned department scope.');
      }
      await this.authorization.assertScopedPermission(user, {
        permissionCode: 'academic.sections.manage',
        roleCodes: ['department_head'],
        scopeType: 'department',
        scopeId: scopeId!,
      });
    }
    if (scopeType === 'section') {
      await this.assertSectionTeacher(scopeId!, user);
    }
    const saved=await this.calendar.save(this.calendar.create({title,description:description||null,startsAt:start,endsAt:end,scopeType,scopeId:scopeType==='global'?null:scopeId||null,status:'published',createdByUserId:user.id}));
    await this.audit(user,'CALENDAR_EVENT_CREATED','academic_calendar_event',saved.id,{}); return saved;
  }

  async broadcastAnnouncement(sectionId: string, title: string, body: string, user: UserEntity) {
    this.assertEnabled();
    await this.assertSectionTeacher(sectionId, user);
    const enrollments = await this.dataSource.getRepository(AcademicStudentEnrollmentEntity).find({
      where: { sectionId, status: 'active' } as never,
    });
    const recipientIds = Array.from(new Set(enrollments.map((row) => row.studentUserId)));
    for (const recipientUserId of recipientIds) {
      await this.notifications.save(this.notifications.create({
        recipientUserId,
        type: 'course_announcement',
        title,
        body,
        payload: { sectionId },
        status: 'pending',
        attemptCount: 0,
        nextAttemptAt: new Date(),
      }));
    }
    await this.audit(user, 'COURSE_ANNOUNCEMENT_SENT', 'academic_calendar_event', sectionId, { title, recipientCount: recipientIds.length });
    return { recipientCount: recipientIds.length };
  }
  async calendarFeed(user: UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    return this.calendar.find({
      where: { status: 'published' } as never,
      order: { startsAt: 'ASC' },
    });
  }

  async updateAlumniProfile(directoryVisible:boolean,employmentStatus:string|null,employer:string|null,jobTitle:string|null,linkedinUrl:string|null,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user); let profile=await this.alumni.findOne({where:{userId:user.id}});
    if(!profile) profile=this.alumni.create({userId:user.id});
    profile.directoryVisible=directoryVisible; profile.employmentStatus=employmentStatus; profile.employer=employer; profile.jobTitle=jobTitle; profile.linkedinUrl=linkedinUrl;
    const saved=await this.alumni.save(profile); await this.audit(user,'ALUMNI_PROFILE_UPDATED','alumni_profile',saved.id,{}); return saved;
  }
  async getAlumniProfile(user:UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    const profile = await this.alumni.findOne({ where: { userId: user.id } });
    return {
      nameAr: user.nameAr,
      nameEn: user.nameEn,
      email: user.email,
      directoryVisible: profile?.directoryVisible ?? false,
      employmentStatus: profile?.employmentStatus ?? null,
      employer: profile?.employer ?? null,
      jobTitle: profile?.jobTitle ?? null,
      linkedinUrl: profile?.linkedinUrl ?? null,
    };
  }
  async directory(user:UserEntity) {
    this.assertEnabled();
    this.assertActive(user);
    return this.dataSource.query(
      `SELECT users.name_ar AS "nameAr",
              users.name_en AS "nameEn",
              alumni.employment_status AS "employmentStatus",
              alumni.employer,
              alumni.job_title AS "jobTitle"
       FROM alumni_profiles alumni
       INNER JOIN users ON users.id = alumni.user_id
       WHERE alumni.directory_visible = true
         AND users.account_status = 'active'
       ORDER BY users.name_en ASC, users.id ASC
       LIMIT 200`,
    );
  }

  async setPolicy(policyType:string,key:string,value:unknown,effectiveFrom:string,effectiveTo:string|undefined,user:UserEntity) {
    this.assertEnabled(); this.assertActive(user); const start=new Date(effectiveFrom), end=effectiveTo?new Date(effectiveTo):null;
    if(end&&end<=start) throw new BadRequestException('Policy effective period is invalid.');
    const saved=await this.policies.save(this.policies.create({policyType,key,value,effectiveFrom:start,effectiveTo:end,status:'draft'}));
    await this.audit(user,'ACADEMIC_POLICY_DRAFT_CREATED','academic_policy_value',saved.id,{}); return saved;
  }

  async addPrerequisite(input: { courseId:string; prerequisiteCourseId:string; ruleGroup:string; minimumOutcome:unknown; effectiveFrom:string }, user:UserEntity) {
    this.assertEnabled(); this.assertActive(user);
    if (input.courseId === input.prerequisiteCourseId) throw new BadRequestException('A course cannot prerequisite itself.');
    const effectiveFrom = new Date(input.effectiveFrom);
    if (Number.isNaN(effectiveFrom.getTime())) throw new BadRequestException('A valid prerequisite effective date is required.');
    const courseRows = await this.dataSource.query(
      `SELECT "department_id" AS "departmentId" FROM "courses" WHERE "id" = $1 AND "deleted_at" IS NULL`,
      [input.courseId],
    ) as Array<{ departmentId: string }>;
    const prerequisiteRows = await this.dataSource.query(
      `SELECT "department_id" AS "departmentId" FROM "courses" WHERE "id" = $1 AND "deleted_at" IS NULL`,
      [input.prerequisiteCourseId],
    ) as Array<{ departmentId: string }>;
    const courseDepartmentId = courseRows[0]?.departmentId;
    const prerequisiteDepartmentId = prerequisiteRows[0]?.departmentId;
    if (!courseDepartmentId || !prerequisiteDepartmentId) throw new NotFoundException('Course or prerequisite course not found.');
    if (courseDepartmentId !== prerequisiteDepartmentId) {
      throw new ForbiddenException('Cross-department prerequisites require an authorized central administrator.');
    }
    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.structure.manage',
      roleCodes: ['department_head', 'system_admin'],
      scopeType: 'department',
      scopeId: courseDepartmentId,
    });
    await this.dataSource.query(
      `INSERT INTO "course_prerequisites" ("course_id","prerequisite_course_id","rule_group","minimum_outcome","effective_from","status","created_by_user_id") VALUES ($1,$2,$3,$4,$5,'draft',$6)`,
      [input.courseId,input.prerequisiteCourseId,input.ruleGroup,JSON.stringify(input.minimumOutcome||{}),effectiveFrom,user.id],
    );
    return { created: true };
  }

  async createGradeRecord(input: { studentUserId:string; sectionId:string; courseId:string; termId?:string; pointsEarned:number; pointsPossible:number; letterGrade?:string }, user:UserEntity) {
    this.assertEnabled(); this.assertActive(user);
    if (!Number.isInteger(input.pointsEarned)||!Number.isInteger(input.pointsPossible)||input.pointsEarned<0||input.pointsPossible<=0||input.pointsEarned>input.pointsPossible) {
      throw new BadRequestException('Grade points are invalid.');
    }
    const sectionRows = await this.dataSource.query(
      `SELECT course."id" AS "courseId",
              course."department_id" AS "departmentId",
              offering."academic_term_id" AS "termId"
       FROM "academic_sections" section
       INNER JOIN "course_offerings" offering
         ON offering."id" = section."course_offering_id"
       INNER JOIN "courses" course
         ON course."id" = offering."course_id"
       WHERE section."id" = $1`,
      [input.sectionId],
    ) as Array<{ courseId: string; departmentId: string; termId: string }>;
    const section = sectionRows[0];
    if (!section) throw new NotFoundException('Academic section not found.');
    if (section.courseId !== input.courseId) {
      throw new BadRequestException('Course does not match the selected section.');
    }
    if (input.termId && section.termId !== input.termId) {
      throw new BadRequestException('Term does not match the selected section.');
    }

    const assignments = await this.activeRoleAssignments(user);
    const teacherAssignment = await this.dataSource
      .getRepository(AcademicTeacherSectionAssignmentEntity)
      .findOne({
        where: {
          sectionId: input.sectionId,
          teacherUserId: user.id,
          status: 'active',
        },
      });
    const isAssignedInstructor = Boolean(teacherAssignment) && assignments.some(
      (assignment) =>
        assignment.role?.code === 'instructor' &&
        assignment.scopeType === 'department' &&
        assignment.scopeId === section.departmentId,
    );
    await this.authorization.assertScopedPermission(user, {
      permissionCode: 'academic.grades.manage',
      roleCodes: isAssignedInstructor
        ? ['instructor']
        : ['department_head', 'system_admin'],
      scopeType: 'department',
      scopeId: section.departmentId,
    });

    const enrollment = await this.dataSource
      .getRepository(AcademicStudentEnrollmentEntity)
      .findOne({
        where: {
          sectionId: input.sectionId,
          studentUserId: input.studentUserId,
          status: 'active',
        },
      });
    if (!enrollment) {
      throw new ForbiddenException('The student must have an active enrollment in this section.');
    }

    const rows = await this.dataSource.query(
      `INSERT INTO "academic_grade_records" ("student_user_id","section_id","course_id","term_id","points_earned","points_possible","letter_grade","status","approved_by_user_id","approved_at") VALUES ($1,$2,$3,$4,$5,$6,$7,'approved',$8,now()) RETURNING "id","student_user_id","section_id","course_id","points_earned","points_possible","letter_grade","status"`,
      [input.studentUserId,input.sectionId,input.courseId,input.termId||section.termId,input.pointsEarned,input.pointsPossible,input.letterGrade||null,user.id],
    );
    await this.audit(user,'ACADEMIC_GRADE_APPROVED','academic_grade_record',rows[0].id,{courseId:input.courseId,sectionId:input.sectionId});
    return rows[0];
  }

  async calculateGpa(studentUserId:string, user:UserEntity) {
    this.assertEnabled(); this.assertActive(user);
    if (studentUserId!==user.id) throw new ForbiddenException('Only the student or an authorized administrator may calculate this GPA.');
    const policyRows = await this.dataSource.query(
      `SELECT "value" FROM "academic_policy_values" WHERE "policy_type"='gpa' AND "status"='active' AND "effective_from"<=now() AND ("effective_to" IS NULL OR "effective_to">now()) ORDER BY "effective_from" DESC LIMIT 1`,
    );
    if (!policyRows.length) return { calculated:false, gpa:null, reason:'No active institutional GPA policy' };
    const policy=policyRows[0].value as { scale?:number; gradePoints?:Record<string,number> };
    if (!policy.scale||typeof policy.scale!=='number') return { calculated:false,gpa:null,reason:'Active GPA policy is incomplete' };
    const scale = policy.scale;
    const grades=await this.dataSource.query(
      `SELECT "letter_grade","points_earned","points_possible" FROM "academic_grade_records" WHERE "student_user_id"=$1 AND "status" IN ('approved','published')`,
      [studentUserId],
    );
    if (!grades.length) return { calculated:true,gpa:0,scale:policy.scale,count:0 };
    const mapping=policy.gradePoints||{};
    const values=grades.map((grade:{letter_grade:string|null;points_earned:string;points_possible:string})=>{
      if(grade.letter_grade&&typeof mapping[grade.letter_grade]==='number') return mapping[grade.letter_grade];
      const ratio=Number(grade.points_earned)/Number(grade.points_possible);
      return ratio*scale;
    });
    const gpa=values.reduce((sum:number,value:number)=>sum+value,0)/values.length;
    return { calculated:true,gpa:Number(gpa.toFixed(3)),scale:policy.scale,count:values.length };
  }
}
