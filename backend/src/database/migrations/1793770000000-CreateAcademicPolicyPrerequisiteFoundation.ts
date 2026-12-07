import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAcademicPolicyPrerequisiteFoundation1793770000000 implements MigrationInterface {
  name = 'CreateAcademicPolicyPrerequisiteFoundation1793770000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "course_prerequisites" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "course_id" uuid NOT NULL,
        "prerequisite_course_id" uuid NOT NULL,
        "rule_group" varchar(64) NOT NULL DEFAULT 'required',
        "minimum_outcome" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "effective_from" timestamptz NOT NULL,
        "effective_to" timestamptz NULL,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "created_by_user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_course_prerequisite_status" CHECK ("status" IN ('draft','active','retired')),
        CONSTRAINT "chk_course_prerequisite_window" CHECK ("effective_to" IS NULL OR "effective_to" > "effective_from"),
        CONSTRAINT "chk_course_prerequisite_distinct" CHECK ("course_id" <> "prerequisite_course_id"),
        CONSTRAINT "uq_course_prerequisite" UNIQUE ("course_id","prerequisite_course_id","rule_group","effective_from"),
        CONSTRAINT "fk_course_prerequisite_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_course_prerequisite_required" FOREIGN KEY ("prerequisite_course_id") REFERENCES "courses"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_course_prerequisite_actor" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE TABLE "academic_grade_records" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "student_user_id" uuid NOT NULL,
        "section_id" uuid NOT NULL,
        "course_id" uuid NOT NULL,
        "term_id" uuid NULL,
        "points_earned" numeric(8,3) NOT NULL,
        "points_possible" numeric(8,3) NOT NULL,
        "letter_grade" varchar(16) NULL,
        "grade_points" numeric(8,3) NULL,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "approved_by_user_id" uuid NULL,
        "approved_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_academic_grade_points" CHECK ("points_possible" > 0 AND "points_earned" >= 0 AND "points_earned" <= "points_possible"),
        CONSTRAINT "chk_academic_grade_status" CHECK ("status" IN ('draft','approved','published','voided')),
        CONSTRAINT "fk_academic_grade_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_academic_grade_section" FOREIGN KEY ("section_id") REFERENCES "academic_sections"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_academic_grade_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_academic_grade_term" FOREIGN KEY ("term_id") REFERENCES "academic_terms"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_academic_grade_approver" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
      CREATE UNIQUE INDEX "uq_academic_grade_student_section" ON "academic_grade_records"("student_user_id","section_id") WHERE "status" <> 'voided';
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['academic_grade_records','course_prerequisites']) {
      const rows=await queryRunner.query(`SELECT EXISTS(SELECT 1 FROM "${table}" LIMIT 1) AS present`);
      if(rows[0]?.present) throw new Error(`Cannot revert policy/prerequisite migration: ${table} contains records`);
      await queryRunner.query(`DROP TABLE "${table}"`);
    }
  }
}
