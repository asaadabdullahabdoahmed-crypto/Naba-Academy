import { Check, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('learning_modules') export class LearningModuleEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'section_id'}) sectionId!: string;
  @Column({type:'varchar',length:255,name:'title_ar'}) titleAr!: string;
  @Column({type:'varchar',length:255,name:'title_en'}) titleEn!: string;
  @Column({type:'text',nullable:true,name:'description_ar'}) descriptionAr!: string|null;
  @Column({type:'text',nullable:true,name:'description_en'}) descriptionEn!: string|null;
  @Column({type:'integer',name:'display_order'}) displayOrder!: number;
  @Column({type:'varchar',length:16,default:'draft'}) status!: string;
  @Column({type:'uuid',name:'created_by_user_id'}) createdByUserId!: string;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
  @UpdateDateColumn({type:'timestamptz',name:'updated_at'}) updatedAt!: Date;
}
@Entity('learning_lessons') export class LearningLessonEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'module_id'}) moduleId!: string;
  @Column({type:'varchar',length:255,name:'title_ar'}) titleAr!: string;
  @Column({type:'varchar',length:255,name:'title_en'}) titleEn!: string;
  @Column({type:'varchar',length:16,name:'content_type'}) contentType!: string;
  @Column({type:'varchar',length:500,nullable:true,name:'private_object_key'}) privateObjectKey!: string|null;
  @Column({type:'text',nullable:true,name:'text_content'}) textContent!: string|null;
  @Column({type:'integer',name:'display_order'}) displayOrder!: number;
  @Column({type:'varchar',length:16,default:'draft'}) status!: string;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
  @UpdateDateColumn({type:'timestamptz',name:'updated_at'}) updatedAt!: Date;
}
@Entity('learning_progress') export class LearningProgressEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'lesson_id'}) lessonId!: string;
  @Column({type:'uuid',name:'student_user_id'}) studentUserId!: string;
  @Column({type:'varchar',length:16,default:'in_progress'}) status!: string;
  @Column({type:'smallint',name:'progress_percent',default:0}) progressPercent!: number;
  @CreateDateColumn({type:'timestamptz',name:'started_at'}) startedAt!: Date;
  @Column({type:'timestamptz',nullable:true,name:'completed_at'}) completedAt!: Date|null;
  @UpdateDateColumn({type:'timestamptz',name:'updated_at'}) updatedAt!: Date;
}
@Entity('graduation_projects') export class GraduationProjectEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'student_user_id'}) studentUserId!: string;
  @Column({type:'uuid',nullable:true,name:'supervisor_user_id'}) supervisorUserId!: string|null;
  @Column({type:'varchar',length:255,name:'title_ar'}) titleAr!: string;
  @Column({type:'varchar',length:255,name:'title_en'}) titleEn!: string;
  @Column({type:'text',nullable:true}) proposal!: string|null;
  @Column({type:'varchar',length:16,default:'draft'}) status!: string;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
  @UpdateDateColumn({type:'timestamptz',name:'updated_at'}) updatedAt!: Date;
}
@Entity('graduation_project_milestones') export class GraduationProjectMilestoneEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'project_id'}) projectId!: string;
  @Column({type:'varchar',length:255}) title!: string;
  @Column({type:'text',nullable:true}) description!: string|null;
  @Column({type:'timestamptz',nullable:true,name:'due_at'}) dueAt!: Date|null;
  @Column({type:'varchar',length:16,default:'pending'}) status!: string;
  @Column({type:'text',nullable:true,name:'review_notes'}) reviewNotes!: string|null;
  @Column({type:'timestamptz',nullable:true,name:'completed_at'}) completedAt!: Date|null;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
}
@Entity('field_training') export class FieldTrainingEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'student_user_id'}) studentUserId!: string;
  @Column({type:'varchar',length:255,name:'site_name'}) siteName!: string;
  @Column({type:'varchar',length:255,name:'supervisor_name'}) supervisorName!: string;
  @Column({type:'timestamptz',name:'starts_at'}) startsAt!: Date;
  @Column({type:'timestamptz',name:'ends_at'}) endsAt!: Date;
  @Column({type:'integer',name:'required_hours'}) requiredHours!: number;
  @Column({type:'integer',name:'completed_hours',default:0}) completedHours!: number;
  @Column({type:'varchar',length:16,default:'planned'}) status!: string;
  @Column({type:'jsonb',nullable:true}) evaluation!: unknown;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
  @UpdateDateColumn({type:'timestamptz',name:'updated_at'}) updatedAt!: Date;
}
@Entity('helpdesk_tickets') export class HelpdeskTicketEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'requester_user_id'}) requesterUserId!: string;
  @Column({type:'varchar',length:32}) category!: string;
  @Column({type:'varchar',length:255}) subject!: string;
  @Column({type:'text'}) description!: string;
  @Column({type:'varchar',length:16,default:'open'}) status!: string;
  @Column({type:'varchar',length:16,default:'normal'}) priority!: string;
  @Column({type:'uuid',nullable:true,name:'assigned_to_user_id'}) assignedToUserId!: string|null;
  @Column({type:'text',nullable:true}) resolution!: string|null;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
  @UpdateDateColumn({type:'timestamptz',name:'updated_at'}) updatedAt!: Date;
  @Column({type:'timestamptz',nullable:true,name:'resolved_at'}) resolvedAt!: Date|null;
}
@Entity('helpdesk_ticket_comments') export class HelpdeskTicketCommentEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'ticket_id'}) ticketId!: string;
  @Column({type:'uuid',name:'author_user_id'}) authorUserId!: string;
  @Column({type:'text'}) body!: string;
  @Column({type:'boolean',name:'is_internal',default:false}) isInternal!: boolean;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
}
@Entity('notifications') export class NotificationEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'recipient_user_id'}) recipientUserId!: string;
  @Column({type:'varchar',length:64}) type!: string;
  @Column({type:'varchar',length:255}) title!: string;
  @Column({type:'text'}) body!: string;
  @Column({type:'jsonb',nullable:true}) payload!: unknown;
  @Column({type:'varchar',length:16,default:'pending'}) status!: string;
  @Column({type:'integer',name:'attempt_count',default:0}) attemptCount!: number;
  @Column({type:'timestamptz',name:'next_attempt_at'}) nextAttemptAt!: Date;
  @Column({type:'timestamptz',nullable:true,name:'delivered_at'}) deliveredAt!: Date|null;
  @Column({type:'timestamptz',nullable:true,name:'read_at'}) readAt!: Date|null;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
}
@Entity('academic_calendar_events') export class AcademicCalendarEventEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'varchar',length:255}) title!: string;
  @Column({type:'text',nullable:true}) description!: string|null;
  @Column({type:'timestamptz',name:'starts_at'}) startsAt!: Date;
  @Column({type:'timestamptz',name:'ends_at'}) endsAt!: Date;
  @Column({type:'varchar',length:16,name:'scope_type'}) scopeType!: string;
  @Column({type:'uuid',nullable:true,name:'scope_id'}) scopeId!: string|null;
  @Column({type:'varchar',length:16,default:'published'}) status!: string;
  @Column({type:'uuid',name:'created_by_user_id'}) createdByUserId!: string;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
}
@Entity('alumni_profiles') export class AlumniProfileEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'uuid',name:'user_id'}) userId!: string;
  @Column({type:'boolean',name:'directory_visible',default:false}) directoryVisible!: boolean;
  @Column({type:'varchar',length:32,nullable:true,name:'employment_status'}) employmentStatus!: string|null;
  @Column({type:'varchar',length:255,nullable:true}) employer!: string|null;
  @Column({type:'varchar',length:255,nullable:true,name:'job_title'}) jobTitle!: string|null;
  @Column({type:'varchar',length:500,nullable:true,name:'linkedin_url'}) linkedinUrl!: string|null;
  @UpdateDateColumn({type:'timestamptz',name:'updated_at'}) updatedAt!: Date;
}
@Entity('academic_policy_values') export class AcademicPolicyValueEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({type:'varchar',length:32,name:'policy_type'}) policyType!: string;
  @Column({type:'varchar',length:64}) key!: string;
  @Column({type:'jsonb'}) value!: unknown;
  @Column({type:'timestamptz',name:'effective_from'}) effectiveFrom!: Date;
  @Column({type:'timestamptz',nullable:true,name:'effective_to'}) effectiveTo!: Date|null;
  @Column({type:'varchar',length:16,default:'draft'}) status!: string;
  @Column({type:'uuid',nullable:true,name:'approved_by_user_id'}) approvedByUserId!: string|null;
  @CreateDateColumn({type:'timestamptz',name:'created_at'}) createdAt!: Date;
}

export const REMAINING_ACADEMIC_ENTITIES = [
  LearningModuleEntity, LearningLessonEntity, LearningProgressEntity,
  GraduationProjectEntity, GraduationProjectMilestoneEntity, FieldTrainingEntity,
  HelpdeskTicketEntity, HelpdeskTicketCommentEntity, NotificationEntity,
  AcademicCalendarEventEntity, AlumniProfileEntity, AcademicPolicyValueEntity,
];
