import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRemainingAcademicModules1793760000000 implements MigrationInterface {
  name = 'CreateRemainingAcademicModules1793760000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "learning_modules" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "section_id" uuid NOT NULL,
        "title_ar" varchar(255) NOT NULL,
        "title_en" varchar(255) NOT NULL,
        "description_ar" text NULL,
        "description_en" text NULL,
        "display_order" integer NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "created_by_user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_learning_module_status" CHECK ("status" IN ('draft','published','archived')),
        CONSTRAINT "chk_learning_module_order" CHECK ("display_order" >= 1),
        CONSTRAINT "fk_learning_module_section" FOREIGN KEY ("section_id") REFERENCES "academic_sections"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_learning_module_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE UNIQUE INDEX "uq_learning_module_order" ON "learning_modules"("section_id","display_order");
      CREATE TABLE "learning_lessons" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "module_id" uuid NOT NULL,
        "title_ar" varchar(255) NOT NULL,
        "title_en" varchar(255) NOT NULL,
        "content_type" varchar(16) NOT NULL,
        "private_object_key" varchar(500) NULL,
        "text_content" text NULL,
        "display_order" integer NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_learning_lesson_type" CHECK ("content_type" IN ('text','video','document','link')),
        CONSTRAINT "chk_learning_lesson_status" CHECK ("status" IN ('draft','published','archived')),
        CONSTRAINT "chk_learning_lesson_order" CHECK ("display_order" >= 1),
        CONSTRAINT "fk_learning_lesson_module" FOREIGN KEY ("module_id") REFERENCES "learning_modules"("id") ON DELETE CASCADE
      );
      CREATE UNIQUE INDEX "uq_learning_lesson_order" ON "learning_lessons"("module_id","display_order");
      CREATE TABLE "learning_progress" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "lesson_id" uuid NOT NULL,
        "student_user_id" uuid NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'in_progress',
        "progress_percent" smallint NOT NULL DEFAULT 0,
        "started_at" timestamptz NOT NULL DEFAULT now(),
        "completed_at" timestamptz NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_learning_progress_status" CHECK ("status" IN ('in_progress','completed')),
        CONSTRAINT "chk_learning_progress_percent" CHECK ("progress_percent" BETWEEN 0 AND 100),
        CONSTRAINT "uq_learning_progress_lesson_student" UNIQUE ("lesson_id","student_user_id"),
        CONSTRAINT "fk_learning_progress_lesson" FOREIGN KEY ("lesson_id") REFERENCES "learning_lessons"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_learning_progress_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "graduation_projects" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "student_user_id" uuid NOT NULL,
        "supervisor_user_id" uuid NULL,
        "title_ar" varchar(255) NOT NULL,
        "title_en" varchar(255) NOT NULL,
        "proposal" text NULL,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_graduation_project_status" CHECK ("status" IN ('draft','submitted','approved','active','completed','rejected')),
        CONSTRAINT "fk_graduation_project_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_graduation_project_supervisor" FOREIGN KEY ("supervisor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE TABLE "graduation_project_milestones" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "project_id" uuid NOT NULL,
        "title" varchar(255) NOT NULL,
        "description" text NULL,
        "due_at" timestamptz NULL,
        "status" varchar(16) NOT NULL DEFAULT 'pending',
        "review_notes" text NULL,
        "completed_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_graduation_project_milestone_status" CHECK ("status" IN ('pending','submitted','approved','rejected')),
        CONSTRAINT "fk_graduation_project_milestone_project" FOREIGN KEY ("project_id") REFERENCES "graduation_projects"("id") ON DELETE CASCADE
      );
      CREATE TABLE "field_training" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "student_user_id" uuid NOT NULL,
        "site_name" varchar(255) NOT NULL,
        "supervisor_name" varchar(255) NOT NULL,
        "starts_at" timestamptz NOT NULL,
        "ends_at" timestamptz NOT NULL,
        "required_hours" integer NOT NULL,
        "completed_hours" integer NOT NULL DEFAULT 0,
        "status" varchar(16) NOT NULL DEFAULT 'planned',
        "evaluation" jsonb NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_field_training_dates" CHECK ("ends_at" > "starts_at"),
        CONSTRAINT "chk_field_training_hours" CHECK ("required_hours" >= 0 AND "completed_hours" BETWEEN 0 AND "required_hours"),
        CONSTRAINT "chk_field_training_status" CHECK ("status" IN ('planned','active','completed','cancelled')),
        CONSTRAINT "fk_field_training_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "helpdesk_tickets" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "requester_user_id" uuid NOT NULL,
        "category" varchar(32) NOT NULL,
        "subject" varchar(255) NOT NULL,
        "description" text NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'open',
        "priority" varchar(16) NOT NULL DEFAULT 'normal',
        "assigned_to_user_id" uuid NULL,
        "resolution" text NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "resolved_at" timestamptz NULL,
        CONSTRAINT "chk_helpdesk_status" CHECK ("status" IN ('open','in_progress','waiting','resolved','closed','cancelled')),
        CONSTRAINT "chk_helpdesk_priority" CHECK ("priority" IN ('low','normal','high','urgent')),
        CONSTRAINT "fk_helpdesk_requester" FOREIGN KEY ("requester_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_helpdesk_assignee" FOREIGN KEY ("assigned_to_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE TABLE "helpdesk_ticket_comments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "ticket_id" uuid NOT NULL,
        "author_user_id" uuid NOT NULL,
        "body" text NOT NULL,
        "is_internal" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_helpdesk_comment_ticket" FOREIGN KEY ("ticket_id") REFERENCES "helpdesk_tickets"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_helpdesk_comment_author" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "recipient_user_id" uuid NOT NULL,
        "type" varchar(64) NOT NULL,
        "title" varchar(255) NOT NULL,
        "body" text NOT NULL,
        "payload" jsonb NULL,
        "status" varchar(16) NOT NULL DEFAULT 'pending',
        "attempt_count" integer NOT NULL DEFAULT 0,
        "next_attempt_at" timestamptz NOT NULL DEFAULT now(),
        "delivered_at" timestamptz NULL,
        "read_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_notification_status" CHECK ("status" IN ('pending','delivered','failed','cancelled')),
        CONSTRAINT "chk_notification_attempt" CHECK ("attempt_count" >= 0),
        CONSTRAINT "fk_notification_recipient" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE
      );
      CREATE INDEX "idx_notification_dispatch" ON "notifications"("status","next_attempt_at","attempt_count");
      CREATE TABLE "academic_calendar_events" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "title" varchar(255) NOT NULL,
        "description" text NULL,
        "starts_at" timestamptz NOT NULL,
        "ends_at" timestamptz NOT NULL,
        "scope_type" varchar(16) NOT NULL,
        "scope_id" uuid NULL,
        "status" varchar(16) NOT NULL DEFAULT 'published',
        "created_by_user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_calendar_dates" CHECK ("ends_at" >= "starts_at"),
        CONSTRAINT "chk_calendar_scope" CHECK (("scope_type"='global' AND "scope_id" IS NULL) OR ("scope_type"!='global' AND "scope_id" IS NOT NULL)),
        CONSTRAINT "fk_calendar_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "alumni_profiles" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "directory_visible" boolean NOT NULL DEFAULT false,
        "employment_status" varchar(32) NULL,
        "employer" varchar(255) NULL,
        "job_title" varchar(255) NULL,
        "linkedin_url" varchar(500) NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_alumni_profile_user" UNIQUE ("user_id"),
        CONSTRAINT "fk_alumni_profile_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "academic_policy_values" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "policy_type" varchar(32) NOT NULL,
        "key" varchar(64) NOT NULL,
        "value" jsonb NOT NULL,
        "effective_from" timestamptz NOT NULL,
        "effective_to" timestamptz NULL,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "approved_by_user_id" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_academic_policy_status" CHECK ("status" IN ('draft','active','retired')),
        CONSTRAINT "chk_academic_policy_window" CHECK ("effective_to" IS NULL OR "effective_to" > "effective_from"),
        CONSTRAINT "uq_academic_policy_active" UNIQUE ("policy_type","key","effective_from"),
        CONSTRAINT "fk_academic_policy_approver" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      'academic_policy_values','alumni_profiles','academic_calendar_events','notifications',
      'helpdesk_ticket_comments','helpdesk_tickets','field_training','graduation_project_milestones',
      'graduation_projects','learning_progress','learning_lessons','learning_modules',
    ]) {
      const rows = await queryRunner.query(`SELECT EXISTS(SELECT 1 FROM "${table}" LIMIT 1) AS present`);
      if (rows[0]?.present) throw new Error(`Cannot revert remaining academic migration: ${table} contains records`);
      await queryRunner.query(`DROP TABLE "${table}"`);
    }
  }
}
