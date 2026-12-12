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

@Entity('academic_assignments')
@Index('idx_academic_assignments_section_due', { synchronize: false })
@Check(`"max_points" >= 0`)
export class AcademicAssignmentEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'section_id' }) sectionId!: string;
  @ManyToOne(() => AcademicSectionEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'section_id' }) section!: AcademicSectionEntity;
  @Column({ type: 'varchar', length: 255, name: 'title_ar' }) titleAr!: string;
  @Column({ type: 'varchar', length: 255, name: 'title_en' }) titleEn!: string;
  @Column({ type: 'text', name: 'brief_ar' }) briefAr!: string;
  @Column({ type: 'text', name: 'brief_en' }) briefEn!: string;
  @Column({ type: 'timestamptz', name: 'due_at' }) dueAt!: Date;
  @Column({ type: 'integer', name: 'max_points' }) maxPoints!: number;
  @Column({ type: 'boolean', default: false, name: 'allow_late' }) allowLate!: boolean;
  @Column({ type: 'varchar', length: 16, default: 'draft' }) status!: 'draft' | 'published' | 'closed';
  @Column({ type: 'uuid', name: 'created_by_user_id' }) createdByUserId!: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_user_id' }) createdBy!: UserEntity;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' }) updatedAt!: Date;
}

@Entity('academic_assignment_submissions')
@Index('uq_academic_assignment_submission_active', { synchronize: false })
export class AcademicAssignmentSubmissionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'assignment_id' }) assignmentId!: string;
  @ManyToOne(() => AcademicAssignmentEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'assignment_id' }) assignment!: AcademicAssignmentEntity;
  @Column({ type: 'uuid', name: 'student_user_id' }) studentUserId!: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'student_user_id' }) student!: UserEntity;
  @Column({ type: 'varchar', length: 500, name: 'private_object_key' }) privateObjectKey!: string;
  @Column({ type: 'varchar', length: 16, default: 'submitted' }) status!: 'submitted' | 'graded' | 'returned';
  @Column({ type: 'integer', nullable: true, name: 'awarded_points' }) awardedPoints!: number | null;
  @Column({ type: 'text', nullable: true, name: 'feedback' }) feedback!: string | null;
  @Column({ type: 'uuid', nullable: true, name: 'graded_by_user_id' }) gradedByUserId!: string | null;
  @CreateDateColumn({ type: 'timestamptz', name: 'submitted_at' }) submittedAt!: Date;
  @Column({ type: 'timestamptz', nullable: true, name: 'graded_at' }) gradedAt!: Date | null;
}

@Entity('academic_attendance_sessions')
@Index('idx_academic_attendance_section_starts', { synchronize: false })
export class AcademicAttendanceSessionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'section_id' }) sectionId!: string;
  @ManyToOne(() => AcademicSectionEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'section_id' }) section!: AcademicSectionEntity;
  @Column({ type: 'timestamptz', name: 'starts_at' }) startsAt!: Date;
  @Column({ type: 'timestamptz', nullable: true, name: 'closed_at' }) closedAt!: Date | null;
  @Column({ type: 'uuid', name: 'created_by_user_id' }) createdByUserId!: string;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
}

@Entity('academic_attendance_records')
@Index('uq_academic_attendance_session_student', { synchronize: false })
@Check(`"status" IN ('present','late','absent','excused')`)
export class AcademicAttendanceRecordEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'session_id' }) sessionId!: string;
  @ManyToOne(() => AcademicAttendanceSessionEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' }) session!: AcademicAttendanceSessionEntity;
  @Column({ type: 'uuid', name: 'student_user_id' }) studentUserId!: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'student_user_id' }) student!: UserEntity;
  @Column({ type: 'varchar', length: 16 }) status!: 'present' | 'late' | 'absent' | 'excused';
  @Column({ type: 'text', nullable: true }) notes!: string | null;
  @Column({ type: 'uuid', name: 'recorded_by_user_id' }) recordedByUserId!: string;
  @CreateDateColumn({ type: 'timestamptz', name: 'recorded_at' }) recordedAt!: Date;
}

@Entity('academic_grade_appeals')
@Index('idx_academic_grade_appeals_student_status', { synchronize: false })
@Check(`"status" IN ('submitted','under_review','accepted','rejected','resolved')`)
export class AcademicGradeAppealEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'student_user_id' }) studentUserId!: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'student_user_id' }) student!: UserEntity;
  @Column({ type: 'uuid', name: 'academic_record_id' }) academicRecordId!: string;
  @Column({ type: 'text', name: 'reason' }) reason!: string;
  @Column({ type: 'varchar', length: 16, default: 'submitted' }) status!: 'submitted' | 'under_review' | 'accepted' | 'rejected' | 'resolved';
  @Column({ type: 'uuid', nullable: true, name: 'reviewed_by_user_id' }) reviewedByUserId!: string | null;
  @Column({ type: 'text', nullable: true, name: 'decision_notes' }) decisionNotes!: string | null;
  @CreateDateColumn({ type: 'timestamptz', name: 'submitted_at' }) submittedAt!: Date;
  @Column({ type: 'timestamptz', nullable: true, name: 'resolved_at' }) resolvedAt!: Date | null;
}

@Entity('academic_integrity_violations')
@Index('idx_academic_integrity_violations_student_status', { synchronize: false })
@Check(`"status" IN ('reported','under_review','confirmed','dismissed','resolved')`)
export class AcademicIntegrityViolationEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'student_user_id' }) studentUserId!: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'student_user_id' }) student!: UserEntity;
  @Column({ type: 'uuid', nullable: true, name: 'section_id' }) sectionId!: string | null;
  @Column({ type: 'uuid', nullable: true, name: 'attempt_id' }) attemptId!: string | null;
  @Column({ type: 'varchar', length: 64, name: 'violation_type' }) violationType!: string;
  @Column({ type: 'text' }) description!: string;
  @Column({ type: 'varchar', length: 16, default: 'reported' }) status!: 'reported' | 'under_review' | 'confirmed' | 'dismissed' | 'resolved';
  @Column({ type: 'uuid', name: 'reported_by_user_id' }) reportedByUserId!: string;
  @Column({ type: 'uuid', nullable: true, name: 'reviewed_by_user_id' }) reviewedByUserId!: string | null;
  @Column({ type: 'text', nullable: true, name: 'decision_notes' }) decisionNotes!: string | null;
  @CreateDateColumn({ type: 'timestamptz', name: 'reported_at' }) reportedAt!: Date;
  @Column({ type: 'timestamptz', nullable: true, name: 'resolved_at' }) resolvedAt!: Date | null;
}

export const ACADEMIC_WORKFLOW_ENTITIES = [
  AcademicAssignmentEntity,
  AcademicAssignmentSubmissionEntity,
  AcademicAttendanceSessionEntity,
  AcademicAttendanceRecordEntity,
  AcademicGradeAppealEntity,
  AcademicIntegrityViolationEntity,
];
