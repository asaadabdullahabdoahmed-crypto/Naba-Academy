import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('admission_applications')
@Check(`"status" IN ('draft','submitted','under_review','accepted','rejected','waitlisted','withdrawn','matriculated')`)
export class AdmissionApplicationEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', nullable: true, name: 'applicant_user_id' }) applicantUserId!: string | null;
  @Column({ type: 'varchar', length: 320 }) email!: string;
  @Column({ type: 'varchar', length: 20, nullable: true, name: 'national_id' }) nationalId!: string | null;
  @Column({ type: 'uuid', nullable: true, name: 'program_id' }) programId!: string | null;
  @Column({ type: 'varchar', length: 16, default: 'draft' }) status!: string;
  @Column({ type: 'timestamptz', nullable: true, name: 'submitted_at' }) submittedAt!: Date | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'decided_at' }) decidedAt!: Date | null;
  @Column({ type: 'uuid', nullable: true, name: 'decided_by_user_id' }) decidedByUserId!: string | null;
  @Column({ type: 'text', nullable: true, name: 'decision_notes' }) decisionNotes!: string | null;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' }) updatedAt!: Date;
}

@Entity('finance_ledger_entries')
@Check(`"amount_minor" <> 0`)
export class FinanceLedgerEntryEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'student_user_id' }) studentUserId!: string;
  @Column({ type: 'varchar', length: 16, name: 'entry_type' }) entryType!: 'charge'|'payment'|'adjustment'|'waiver';
  @Column({ type: 'bigint', name: 'amount_minor' }) amountMinor!: string;
  @Column({ type: 'varchar', length: 3, default: 'SAR' }) currency!: string;
  @Column({ type: 'varchar', length: 500 }) description!: string;
  @Column({ type: 'varchar', length: 128, nullable: true }) reference!: string | null;
  @Column({ type: 'uuid', name: 'posted_by_user_id' }) postedByUserId!: string;
  @CreateDateColumn({ type: 'timestamptz', name: 'posted_at' }) postedAt!: Date;
  @Column({ type: 'timestamptz', nullable: true, name: 'voided_at' }) voidedAt!: Date | null;
}

@Entity('academic_documents')
export class AcademicDocumentEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'student_user_id' }) studentUserId!: string;
  @Column({ type: 'varchar', length: 32, name: 'document_type' }) documentType!: string;
  @Column({ type: 'varchar', length: 16, default: 'requested' }) status!: string;
  @Column({ type: 'varchar', length: 500, nullable: true, name: 'private_object_key' }) privateObjectKey!: string | null;
  @Column({ type: 'varchar', length: 64, name: 'verification_code' }) verificationCode!: string;
  @CreateDateColumn({ type: 'timestamptz', name: 'requested_at' }) requestedAt!: Date;
  @Column({ type: 'timestamptz', nullable: true, name: 'issued_at' }) issuedAt!: Date | null;
  @Column({ type: 'uuid', nullable: true, name: 'issued_by_user_id' }) issuedByUserId!: string | null;
  @Column({ type: 'uuid', name: 'requested_by_user_id' }) requestedByUserId!: string;
}

@Entity('academic_messages')
@Index('idx_academic_messages_recipient_sent', ['recipientUserId','sentAt'])
export class AcademicMessageEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'sender_user_id' }) senderUserId!: string;
  @Column({ type: 'uuid', name: 'recipient_user_id' }) recipientUserId!: string;
  @Column({ type: 'varchar', length: 255 }) subject!: string;
  @Column({ type: 'text' }) body!: string;
  @CreateDateColumn({ type: 'timestamptz', name: 'sent_at' }) sentAt!: Date;
  @Column({ type: 'timestamptz', nullable: true, name: 'read_at' }) readAt!: Date | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'deleted_at' }) deletedAt!: Date | null;
}

@Entity('academic_surveys')
export class AcademicSurveyEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'varchar', length: 255, name: 'title_ar' }) titleAr!: string;
  @Column({ type: 'varchar', length: 255, name: 'title_en' }) titleEn!: string;
  @Column({ type: 'varchar', length: 32, name: 'survey_type' }) surveyType!: string;
  @Column({ type: 'varchar', length: 16, default: 'draft' }) status!: string;
  @Column({ type: 'timestamptz', nullable: true, name: 'opens_at' }) opensAt!: Date | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'closes_at' }) closesAt!: Date | null;
  @Column({ type: 'uuid', name: 'created_by_user_id' }) createdByUserId!: string;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
}

@Entity('academic_survey_responses')
export class AcademicSurveyResponseEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'survey_id' }) surveyId!: string;
  @Column({ type: 'uuid', name: 'respondent_user_id' }) respondentUserId!: string;
  @Column({ type: 'jsonb' }) answers!: unknown;
  @CreateDateColumn({ type: 'timestamptz', name: 'submitted_at' }) submittedAt!: Date;
}

@Entity('library_resources')
export class LibraryResourceEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'varchar', length: 255, name: 'title_ar' }) titleAr!: string;
  @Column({ type: 'varchar', length: 255, name: 'title_en' }) titleEn!: string;
  @Column({ type: 'varchar', length: 32, name: 'resource_type' }) resourceType!: string;
  @Column({ type: 'varchar', length: 32, nullable: true }) isbn!: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true, name: 'private_object_key' }) privateObjectKey!: string | null;
  @Column({ type: 'varchar', length: 16, default: 'available' }) status!: string;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
}

@Entity('library_reservations')
export class LibraryReservationEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'resource_id' }) resourceId!: string;
  @Column({ type: 'uuid', name: 'student_user_id' }) studentUserId!: string;
  @Column({ type: 'varchar', length: 16, default: 'reserved' }) status!: string;
  @CreateDateColumn({ type: 'timestamptz', name: 'reserved_at' }) reservedAt!: Date;
  @Column({ type: 'timestamptz', nullable: true, name: 'fulfilled_at' }) fulfilledAt!: Date | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'cancelled_at' }) cancelledAt!: Date | null;
}

@Entity('graduation_clearance')
export class GraduationClearanceEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'student_user_id' }) studentUserId!: string;
  @Column({ type: 'uuid', nullable: true, name: 'program_id' }) programId!: string | null;
  @Column({ type: 'varchar', length: 16, default: 'in_progress' }) status!: string;
  @Column({ type: 'jsonb', default: '{}' }) requirements!: Record<string, unknown>;
  @Column({ type: 'timestamptz', nullable: true, name: 'submitted_at' }) submittedAt!: Date | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'approved_at' }) approvedAt!: Date | null;
  @Column({ type: 'uuid', nullable: true, name: 'approved_by_user_id' }) approvedByUserId!: string | null;
  @Column({ type: 'timestamptz', nullable: true, name: 'conferral_at' }) conferralAt!: Date | null;
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' }) createdAt!: Date;
  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' }) updatedAt!: Date;
}

export const COMPLETE_ACADEMIC_ENTITIES = [
  AdmissionApplicationEntity,
  FinanceLedgerEntryEntity,
  AcademicDocumentEntity,
  AcademicMessageEntity,
  AcademicSurveyEntity,
  AcademicSurveyResponseEntity,
  LibraryResourceEntity,
  LibraryReservationEntity,
  GraduationClearanceEntity,
];
