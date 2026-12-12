import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCompleteAcademicModules1793750000000 implements MigrationInterface {
  name = 'CreateCompleteAcademicModules1793750000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "admission_applications" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "applicant_user_id" uuid NULL,
        "email" varchar(320) NOT NULL,
        "national_id" varchar(20) NULL,
        "program_id" uuid NULL,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "submitted_at" timestamptz NULL,
        "decided_at" timestamptz NULL,
        "decided_by_user_id" uuid NULL,
        "decision_notes" text NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_admission_status" CHECK ("status" IN ('draft','submitted','under_review','accepted','rejected','waitlisted','withdrawn','matriculated')),
        CONSTRAINT "fk_admission_applicant" FOREIGN KEY ("applicant_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_admission_decider" FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE UNIQUE INDEX "uq_admission_email_pending" ON "admission_applications"(lower("email")) WHERE "status" IN ('draft','submitted','under_review');
    `);

    await queryRunner.query(`
      CREATE TABLE "finance_ledger_entries" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "student_user_id" uuid NOT NULL,
        "entry_type" varchar(16) NOT NULL,
        "amount_minor" bigint NOT NULL,
        "currency" varchar(3) NOT NULL DEFAULT 'SAR',
        "description" varchar(500) NOT NULL,
        "reference" varchar(128) NULL,
        "posted_by_user_id" uuid NOT NULL,
        "posted_at" timestamptz NOT NULL DEFAULT now(),
        "voided_at" timestamptz NULL,
        CONSTRAINT "chk_finance_entry_type" CHECK ("entry_type" IN ('charge','payment','adjustment','waiver')),
        CONSTRAINT "chk_finance_amount" CHECK ("amount_minor" <> 0),
        CONSTRAINT "chk_finance_currency" CHECK (btrim("currency") <> ''),
        CONSTRAINT "fk_finance_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_finance_actor" FOREIGN KEY ("posted_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE INDEX "idx_finance_student_posted" ON "finance_ledger_entries"("student_user_id","posted_at");
    `);

    await queryRunner.query(`
      CREATE TABLE "academic_documents" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "student_user_id" uuid NOT NULL,
        "document_type" varchar(32) NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'requested',
        "private_object_key" varchar(500) NULL,
        "verification_code" varchar(64) NOT NULL,
        "requested_at" timestamptz NOT NULL DEFAULT now(),
        "issued_at" timestamptz NULL,
        "issued_by_user_id" uuid NULL,
        "requested_by_user_id" uuid NOT NULL,
        CONSTRAINT "chk_document_status" CHECK ("status" IN ('requested','processing','issued','rejected','revoked')),
        CONSTRAINT "uq_document_verification_code" UNIQUE ("verification_code"),
        CONSTRAINT "fk_document_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_document_requester" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_document_issuer" FOREIGN KEY ("issued_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "academic_messages" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "sender_user_id" uuid NOT NULL,
        "recipient_user_id" uuid NOT NULL,
        "subject" varchar(255) NOT NULL,
        "body" text NOT NULL,
        "sent_at" timestamptz NOT NULL DEFAULT now(),
        "read_at" timestamptz NULL,
        "deleted_at" timestamptz NULL,
        CONSTRAINT "chk_message_subject" CHECK (btrim("subject") <> ''),
        CONSTRAINT "fk_message_sender" FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_message_recipient" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE INDEX "idx_message_recipient_read" ON "academic_messages"("recipient_user_id","read_at","sent_at");
    `);

    await queryRunner.query(`
      CREATE TABLE "academic_surveys" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "title_ar" varchar(255) NOT NULL,
        "title_en" varchar(255) NOT NULL,
        "survey_type" varchar(32) NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "opens_at" timestamptz NULL,
        "closes_at" timestamptz NULL,
        "created_by_user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_survey_status" CHECK ("status" IN ('draft','open','closed')),
        CONSTRAINT "fk_survey_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE TABLE "academic_survey_responses" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "survey_id" uuid NOT NULL,
        "respondent_user_id" uuid NOT NULL,
        "answers" jsonb NOT NULL,
        "submitted_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_survey_response" UNIQUE ("survey_id","respondent_user_id"),
        CONSTRAINT "fk_survey_response_survey" FOREIGN KEY ("survey_id") REFERENCES "academic_surveys"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_survey_response_user" FOREIGN KEY ("respondent_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "library_resources" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "title_ar" varchar(255) NOT NULL,
        "title_en" varchar(255) NOT NULL,
        "resource_type" varchar(32) NOT NULL,
        "isbn" varchar(32) NULL,
        "private_object_key" varchar(500) NULL,
        "status" varchar(16) NOT NULL DEFAULT 'available',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_library_status" CHECK ("status" IN ('available','reserved','unavailable','retired'))
      );
      CREATE TABLE "library_reservations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "resource_id" uuid NOT NULL,
        "student_user_id" uuid NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'reserved',
        "reserved_at" timestamptz NOT NULL DEFAULT now(),
        "fulfilled_at" timestamptz NULL,
        "cancelled_at" timestamptz NULL,
        CONSTRAINT "chk_library_reservation_status" CHECK ("status" IN ('reserved','fulfilled','cancelled','expired')),
        CONSTRAINT "fk_library_reservation_resource" FOREIGN KEY ("resource_id") REFERENCES "library_resources"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_library_reservation_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE UNIQUE INDEX "uq_library_active_reservation" ON "library_reservations"("resource_id","student_user_id") WHERE "status" = 'reserved';
    `);

    await queryRunner.query(`
      CREATE TABLE "graduation_clearance" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "student_user_id" uuid NOT NULL,
        "program_id" uuid NULL,
        "status" varchar(16) NOT NULL DEFAULT 'in_progress',
        "requirements" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "submitted_at" timestamptz NULL,
        "approved_at" timestamptz NULL,
        "approved_by_user_id" uuid NULL,
        "conferral_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_graduation_status" CHECK ("status" IN ('in_progress','ready','submitted','approved','denied','conferred')),
        CONSTRAINT "uq_graduation_student" UNIQUE ("student_user_id"),
        CONSTRAINT "fk_graduation_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_graduation_approver" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "complete_academic_audit_events" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "actor_user_id" uuid NULL,
        "action" varchar(64) NOT NULL,
        "entity_type" varchar(64) NOT NULL,
        "entity_id" uuid NULL,
        "details" jsonb NULL,
        "trace_id" varchar(64) NULL,
        "occurred_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_complete_academic_audit_actor" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      );
      CREATE INDEX "idx_complete_academic_audit_entity" ON "complete_academic_audit_events"("entity_type","entity_id","occurred_at");
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      'complete_academic_audit_events',
      'graduation_clearance',
      'library_reservations',
      'library_resources',
      'academic_survey_responses',
      'academic_surveys',
      'academic_messages',
      'academic_documents',
      'finance_ledger_entries',
      'admission_applications',
    ]) {
      const rows = await queryRunner.query(`SELECT EXISTS(SELECT 1 FROM "${table}" LIMIT 1) AS present`);
      if (rows[0]?.present) throw new Error(`Cannot revert complete academic modules: ${table} contains records`);
      await queryRunner.query(`DROP TABLE "${table}"`);
    }
  }
}
