import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAssessmentExaminationFoundation1793700000000 implements MigrationInterface {
  name = 'CreateAssessmentExaminationFoundation1793700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "examinations" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "section_id" uuid NOT NULL,
      "title_ar" varchar(255) NOT NULL,
      "title_en" varchar(255) NOT NULL,
      "type" varchar(32) NOT NULL,
      "duration_minutes" integer NOT NULL,
      "max_attempts" integer NOT NULL DEFAULT 1,
      "total_marks" integer NOT NULL,
      "starts_at" timestamptz NOT NULL,
      "ends_at" timestamptz NOT NULL,
      "status" varchar(16) NOT NULL DEFAULT 'draft',
      "requires_proctoring" boolean NOT NULL DEFAULT false,
      "instructions" jsonb,
      "created_by_user_id" uuid NOT NULL,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "PK_examinations" PRIMARY KEY ("id"),
      CONSTRAINT "FK_examinations_section" FOREIGN KEY ("section_id") REFERENCES "academic_sections"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_examinations_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "CHK_examinations_duration" CHECK ("duration_minutes" > 0),
      CONSTRAINT "CHK_examinations_attempts" CHECK ("max_attempts" > 0),
      CONSTRAINT "CHK_examinations_status" CHECK ("status" IN ('draft','scheduled','in_progress','closed','published')),
      CONSTRAINT "CHK_examinations_window" CHECK ("ends_at" > "starts_at")
    )`);
    await queryRunner.query(`CREATE INDEX "idx_examinations_section_start" ON "examinations" ("section_id", "starts_at")`);

    await queryRunner.query(`CREATE TABLE "examination_questions" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "examination_id" uuid NOT NULL,
      "question_type" varchar(32) NOT NULL,
      "text_ar" text NOT NULL,
      "text_en" text NOT NULL,
      "options_ar" jsonb,
      "options_en" jsonb,
      "correct_answer" jsonb,
      "points" integer NOT NULL DEFAULT 0,
      "display_order" integer NOT NULL,
      CONSTRAINT "PK_examination_questions" PRIMARY KEY ("id"),
      CONSTRAINT "FK_examination_questions_exam" FOREIGN KEY ("examination_id") REFERENCES "examinations"("id") ON DELETE CASCADE,
      CONSTRAINT "CHK_examination_questions_points" CHECK ("points" >= 0),
      CONSTRAINT "CHK_examination_questions_type" CHECK ("question_type" IN ('multiple_choice','true_false','short_answer'))
    )`);
    await queryRunner.query(`CREATE INDEX "idx_examination_questions_exam_order" ON "examination_questions" ("examination_id", "display_order")`);

    await queryRunner.query(`CREATE TABLE "examination_attempts" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "examination_id" uuid NOT NULL,
      "student_user_id" uuid NOT NULL,
      "status" varchar(16) NOT NULL DEFAULT 'in_progress',
      "started_at" timestamptz NOT NULL,
      "server_ends_at" timestamptz NOT NULL,
      "submitted_at" timestamptz,
      "score" integer,
      "graded_by_user_id" uuid,
      "published_at" timestamptz,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "PK_examination_attempts" PRIMARY KEY ("id"),
      CONSTRAINT "FK_examination_attempts_exam" FOREIGN KEY ("examination_id") REFERENCES "examinations"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_examination_attempts_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_examination_attempts_grader" FOREIGN KEY ("graded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "CHK_examination_attempts_status" CHECK ("status" IN ('in_progress','submitted','grading','graded','published'))
    )`);
    await queryRunner.query(`CREATE INDEX "idx_examination_attempts_exam_student" ON "examination_attempts" ("examination_id", "student_user_id")`);

    await queryRunner.query(`CREATE TABLE "examination_answers" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "attempt_id" uuid NOT NULL,
      "question_id" uuid NOT NULL,
      "answer_payload" jsonb NOT NULL,
      "awarded_points" integer,
      "saved_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "PK_examination_answers" PRIMARY KEY ("id"),
      CONSTRAINT "FK_examination_answers_attempt" FOREIGN KEY ("attempt_id") REFERENCES "examination_attempts"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_examination_answers_question" FOREIGN KEY ("question_id") REFERENCES "examination_questions"("id") ON DELETE RESTRICT
    )`);
    await queryRunner.query(`CREATE UNIQUE INDEX "uq_examination_attempt_answer" ON "examination_answers" ("attempt_id", "question_id")`);

    await queryRunner.query(`CREATE TABLE "examination_proctor_events" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "attempt_id" uuid NOT NULL,
      "event_type" varchar(64) NOT NULL,
      "severity" varchar(16) NOT NULL,
      "details" jsonb,
      "occurred_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "PK_examination_proctor_events" PRIMARY KEY ("id"),
      CONSTRAINT "FK_examination_proctor_events_attempt" FOREIGN KEY ("attempt_id") REFERENCES "examination_attempts"("id") ON DELETE CASCADE,
      CONSTRAINT "CHK_examination_proctor_events_severity" CHECK ("severity" IN ('info','warning','critical'))
    )`);
    await queryRunner.query(`CREATE INDEX "idx_examination_proctor_attempt_created" ON "examination_proctor_events" ("attempt_id", "occurred_at")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['examination_proctor_events', 'examination_answers', 'examination_attempts', 'examination_questions', 'examinations']) {
      const hasRows = await queryRunner.query(`SELECT EXISTS(SELECT 1 FROM "${table}" LIMIT 1) AS present`);
      if (hasRows[0]?.present) {
        throw new Error(`Cannot revert assessment migration: ${table} contains academic records`);
      }
    }
    await queryRunner.query(`DROP TABLE "examination_proctor_events"`);
    await queryRunner.query(`DROP TABLE "examination_answers"`);
    await queryRunner.query(`DROP TABLE "examination_attempts"`);
    await queryRunner.query(`DROP TABLE "examination_questions"`);
    await queryRunner.query(`DROP TABLE "examinations"`);
  }
}
