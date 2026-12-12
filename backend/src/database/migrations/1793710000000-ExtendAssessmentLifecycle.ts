import { MigrationInterface, QueryRunner } from 'typeorm';

export class ExtendAssessmentLifecycle1793710000000 implements MigrationInterface {
  name = 'ExtendAssessmentLifecycle1793710000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "examination_question_banks" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "section_id" uuid NOT NULL,
      "title_ar" varchar(255) NOT NULL,
      "title_en" varchar(255) NOT NULL,
      "created_by_user_id" uuid NOT NULL,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "PK_examination_question_banks" PRIMARY KEY ("id"),
      CONSTRAINT "FK_question_banks_section" FOREIGN KEY ("section_id") REFERENCES "academic_sections"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_question_banks_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
    )`);
    await queryRunner.query(`CREATE INDEX "idx_examination_question_banks_section" ON "examination_question_banks" ("section_id")`);

    await queryRunner.query(`CREATE TABLE "examination_bank_questions" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "bank_id" uuid NOT NULL,
      "question_type" varchar(32) NOT NULL,
      "text_ar" text NOT NULL,
      "text_en" text NOT NULL,
      "options_ar" jsonb,
      "options_en" jsonb,
      "correct_answer" jsonb,
      "points" integer NOT NULL DEFAULT 0,
      "display_order" integer NOT NULL,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "PK_examination_bank_questions" PRIMARY KEY ("id"),
      CONSTRAINT "FK_bank_questions_bank" FOREIGN KEY ("bank_id") REFERENCES "examination_question_banks"("id") ON DELETE CASCADE,
      CONSTRAINT "CHK_bank_questions_points" CHECK ("points" >= 0),
      CONSTRAINT "CHK_bank_questions_type" CHECK ("question_type" IN ('multiple_choice','true_false','short_answer'))
    )`);
    await queryRunner.query(`CREATE UNIQUE INDEX "uq_examination_bank_question_order" ON "examination_bank_questions" ("bank_id", "display_order")`);

    await queryRunner.query(`ALTER TABLE "examination_attempts"
      ADD "approved_by_user_id" uuid,
      ADD "approved_at" timestamptz`);
    await queryRunner.query(`ALTER TABLE "examination_attempts"
      ADD CONSTRAINT "FK_examination_attempts_approver" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT`);
    await queryRunner.query(`ALTER TABLE "examination_answers"
      ADD "grader_notes" text,
      ADD "graded_by_user_id" uuid,
      ADD "graded_at" timestamptz`);
    await queryRunner.query(`ALTER TABLE "examination_answers"
      ADD CONSTRAINT "FK_examination_answers_grader" FOREIGN KEY ("graded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT`);
    await queryRunner.query(`ALTER TABLE "examination_proctor_events"
      ADD "review_status" varchar(16) NOT NULL DEFAULT 'pending',
      ADD "reviewed_by_user_id" uuid,
      ADD "reviewed_at" timestamptz,
      ADD "review_notes" text`);
    await queryRunner.query(`ALTER TABLE "examination_proctor_events"
      ADD CONSTRAINT "CHK_examination_proctor_review_status" CHECK ("review_status" IN ('pending','reviewed','dismissed'))`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['examination_bank_questions', 'examination_question_banks']) {
      const hasRows = await queryRunner.query(`SELECT EXISTS(SELECT 1 FROM "${table}" LIMIT 1) AS present`);
      if (hasRows[0]?.present) throw new Error(`Cannot revert assessment lifecycle migration: ${table} contains records`);
    }
    await queryRunner.query(`ALTER TABLE "examination_proctor_events" DROP CONSTRAINT "CHK_examination_proctor_review_status"`);
    await queryRunner.query(`ALTER TABLE "examination_proctor_events" DROP COLUMN "review_notes"`);
    await queryRunner.query(`ALTER TABLE "examination_proctor_events" DROP COLUMN "reviewed_at"`);
    await queryRunner.query(`ALTER TABLE "examination_proctor_events" DROP COLUMN "reviewed_by_user_id"`);
    await queryRunner.query(`ALTER TABLE "examination_proctor_events" DROP COLUMN "review_status"`);
    await queryRunner.query(`ALTER TABLE "examination_answers" DROP CONSTRAINT "FK_examination_answers_grader"`);
    await queryRunner.query(`ALTER TABLE "examination_answers" DROP COLUMN "graded_at"`);
    await queryRunner.query(`ALTER TABLE "examination_answers" DROP COLUMN "graded_by_user_id"`);
    await queryRunner.query(`ALTER TABLE "examination_answers" DROP COLUMN "grader_notes"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP CONSTRAINT "FK_examination_attempts_approver"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP COLUMN "approved_at"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP COLUMN "approved_by_user_id"`);
    await queryRunner.query(`DROP TABLE "examination_bank_questions"`);
    await queryRunner.query(`DROP TABLE "examination_question_banks"`);
  }
}
