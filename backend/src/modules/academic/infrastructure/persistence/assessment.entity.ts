import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserEntity } from '../../../identity/infrastructure/persistence/entities/user.entity';
import { AcademicSectionEntity } from './academic-operations.entity';

export type ExaminationStatus = 'draft' | 'scheduled' | 'in_progress' | 'closed' | 'published';
export type ExaminationAttemptStatus = 'in_progress' | 'submitted' | 'grading' | 'graded' | 'published';
export type QuestionType = 'multiple_choice' | 'true_false' | 'short_answer';
export type ProctorEventSeverity = 'info' | 'warning' | 'critical';

@Entity('examination_question_banks')
@Index('idx_examination_question_banks_section', { synchronize: false })
export class ExaminationQuestionBankEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'section_id' }) sectionId!: string;
  @ManyToOne(() => AcademicSectionEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'section_id' }) section!: AcademicSectionEntity;
  @Column({ type: 'varchar', length: 255, name: 'title_ar' }) titleAr!: string;
  @Column({ type: 'varchar', length: 255, name: 'title_en' }) titleEn!: string;
  @Column({ type: 'uuid', name: 'created_by_user_id' }) createdByUserId!: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_user_id' }) createdBy!: UserEntity;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' }) updatedAt!: Date;
}

@Entity('examination_bank_questions')
@Index('uq_examination_bank_question_order', { synchronize: false })
@Check(`"points" >= 0`)
@Check(`"question_type" IN ('multiple_choice', 'true_false', 'short_answer')`)
export class ExaminationBankQuestionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'bank_id' }) bankId!: string;
  @ManyToOne(() => ExaminationQuestionBankEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'bank_id' }) bank!: ExaminationQuestionBankEntity;
  @Column({ type: 'varchar', length: 32, name: 'question_type' }) questionType!: QuestionType;
  @Column({ type: 'text', name: 'text_ar' }) textAr!: string;
  @Column({ type: 'text', name: 'text_en' }) textEn!: string;
  @Column({ type: 'jsonb', nullable: true, name: 'options_ar' }) optionsAr!: string[] | null;
  @Column({ type: 'jsonb', nullable: true, name: 'options_en' }) optionsEn!: string[] | null;
  @Column({ type: 'jsonb', nullable: true, name: 'correct_answer' }) correctAnswer!: unknown;
  @Column({ type: 'integer', default: 0 }) points!: number;
  @Column({ type: 'integer', name: 'display_order' }) displayOrder!: number;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
}

@Entity('examinations')
@Index('idx_examinations_section_start', { synchronize: false })
@Check(`"duration_minutes" > 0`)
@Check(`"max_attempts" > 0`)
@Check(`"status" IN ('draft', 'scheduled', 'in_progress', 'closed', 'published')`)
export class ExaminationEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'section_id' }) sectionId!: string;
  @ManyToOne(() => AcademicSectionEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'section_id' }) section!: AcademicSectionEntity;
  @Column({ type: 'varchar', length: 255, name: 'title_ar' }) titleAr!: string;
  @Column({ type: 'varchar', length: 255, name: 'title_en' }) titleEn!: string;
  @Column({ type: 'varchar', length: 32 }) type!: 'quiz' | 'midterm' | 'final';
  @Column({ type: 'integer', name: 'duration_minutes' }) durationMinutes!: number;
  @Column({ type: 'integer', name: 'max_attempts', default: 1 }) maxAttempts!: number;
  @Column({ type: 'integer', name: 'total_marks' }) totalMarks!: number;
  @Column({ type: 'timestamptz', name: 'starts_at' }) startsAt!: Date;
  @Column({ type: 'timestamptz', name: 'ends_at' }) endsAt!: Date;
  @Column({ type: 'varchar', length: 16, default: 'draft' }) status!: ExaminationStatus;
  @Column({ type: 'boolean', default: false, name: 'requires_proctoring' }) requiresProctoring!: boolean;
  @Column({ type: 'jsonb', nullable: true, name: 'instructions' }) instructions!: Record<string, string[]> | null;
  @Column({ type: 'uuid', name: 'created_by_user_id' }) createdByUserId!: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_user_id' }) createdBy!: UserEntity;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' }) updatedAt!: Date;
}

@Entity('examination_questions')
@Index('idx_examination_questions_exam_order', { synchronize: false })
@Check(`"points" >= 0`)
@Check(`"question_type" IN ('multiple_choice', 'true_false', 'short_answer')`)
export class ExaminationQuestionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'examination_id' }) examinationId!: string;
  @ManyToOne(() => ExaminationEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'examination_id' }) examination!: ExaminationEntity;
  @Column({ type: 'varchar', length: 32, name: 'question_type' }) questionType!: QuestionType;
  @Column({ type: 'text', name: 'text_ar' }) textAr!: string;
  @Column({ type: 'text', name: 'text_en' }) textEn!: string;
  @Column({ type: 'jsonb', nullable: true, name: 'options_ar' }) optionsAr!: string[] | null;
  @Column({ type: 'jsonb', nullable: true, name: 'options_en' }) optionsEn!: string[] | null;
  @Column({ type: 'jsonb', nullable: true, name: 'correct_answer' }) correctAnswer!: unknown;
  @Column({ type: 'integer', default: 0 }) points!: number;
  @Column({ type: 'integer', name: 'display_order' }) displayOrder!: number;
}

@Entity('examination_attempts')
@Index('idx_examination_attempts_exam_student', { synchronize: false })
@Check(`"status" IN ('in_progress', 'submitted', 'grading', 'graded', 'published')`)
export class ExaminationAttemptEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'examination_id' }) examinationId!: string;
  @ManyToOne(() => ExaminationEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'examination_id' }) examination!: ExaminationEntity;
  @Column({ type: 'uuid', name: 'student_user_id' }) studentUserId!: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'student_user_id' }) student!: UserEntity;
  @Column({ type: 'varchar', length: 16, default: 'in_progress' }) status!: ExaminationAttemptStatus;
  @Column({ type: 'timestamptz', name: 'started_at' }) startedAt!: Date;
  @Column({ type: 'timestamptz', name: 'server_ends_at' }) serverEndsAt!: Date;
  @Column({ type: 'timestamptz', nullable: true, name: 'submitted_at' }) submittedAt!: Date | null;
  @Column({ type: 'integer', nullable: true }) score!: number | null;
  @Column({ type: 'uuid', nullable: true, name: 'graded_by_user_id' }) gradedByUserId!: string | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'published_at' }) publishedAt!: Date | null;
  @Column({ type: 'uuid', nullable: true, name: 'approved_by_user_id' }) approvedByUserId!: string | null;
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'approved_by_user_id' }) approvedBy!: UserEntity | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'approved_at' }) approvedAt!: Date | null;
  @Column({ type: 'boolean', default: false, name: 'consent_accepted' }) consentAccepted!: boolean;
  @Column({ type: 'varchar', length: 64, nullable: true, name: 'consent_version' }) consentVersion!: string | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'consent_accepted_at' }) consentAcceptedAt!: Date | null;
  @Column({ type: 'varchar', length: 16, default: 'pending', name: 'identity_review_status' }) identityReviewStatus!: 'pending' | 'verified' | 'rejected';
  @Column({ type: 'uuid', nullable: true, name: 'identity_reviewed_by_user_id' }) identityReviewedByUserId!: string | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'identity_reviewed_at' }) identityReviewedAt!: Date | null;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' }) updatedAt!: Date;
}

@Entity('examination_answers')
@Index('uq_examination_attempt_answer', { synchronize: false })
export class ExaminationAnswerEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'attempt_id' }) attemptId!: string;
  @ManyToOne(() => ExaminationAttemptEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'attempt_id' }) attempt!: ExaminationAttemptEntity;
  @Column({ type: 'uuid', name: 'question_id' }) questionId!: string;
  @ManyToOne(() => ExaminationQuestionEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'question_id' }) question!: ExaminationQuestionEntity;
  @Column({ type: 'jsonb', name: 'answer_payload' }) answerPayload!: unknown;
  @Column({ type: 'integer', nullable: true, name: 'awarded_points' }) awardedPoints!: number | null;
  @Column({ type: 'text', nullable: true, name: 'grader_notes' }) graderNotes!: string | null;
  @Column({ type: 'uuid', nullable: true, name: 'graded_by_user_id' }) gradedByUserId!: string | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'graded_at' }) gradedAt!: Date | null;
  @CreateDateColumn({ type: 'timestamptz', name: 'saved_at' }) savedAt!: Date;
  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' }) updatedAt!: Date;
}

@Entity('examination_proctor_events')
@Index('idx_examination_proctor_attempt_created', { synchronize: false })
@Check(`"severity" IN ('info', 'warning', 'critical')`)
export class ExaminationProctorEventEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'attempt_id' }) attemptId!: string;
  @ManyToOne(() => ExaminationAttemptEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'attempt_id' }) attempt!: ExaminationAttemptEntity;
  @Column({ type: 'varchar', length: 64, name: 'event_type' }) eventType!: string;
  @Column({ type: 'varchar', length: 16 }) severity!: ProctorEventSeverity;
  @Column({ type: 'jsonb', nullable: true }) details!: Record<string, unknown> | null;
  @Column({ type: 'varchar', length: 16, default: 'pending', name: 'review_status' }) reviewStatus!: 'pending' | 'reviewed' | 'dismissed';
  @Column({ type: 'uuid', nullable: true, name: 'reviewed_by_user_id' }) reviewedByUserId!: string | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'reviewed_at' }) reviewedAt!: Date | null;
  @Column({ type: 'text', nullable: true, name: 'review_notes' }) reviewNotes!: string | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'retention_until' }) retentionUntil!: Date | null;
  @CreateDateColumn({ type: 'timestamptz', name: 'occurred_at' }) occurredAt!: Date;
}

export const ASSESSMENT_ENTITIES = [
  ExaminationQuestionBankEntity,
  ExaminationBankQuestionEntity,
  ExaminationEntity,
  ExaminationQuestionEntity,
  ExaminationAttemptEntity,
  ExaminationAnswerEntity,
  ExaminationProctorEventEntity,
];
