import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAcademicWorkflowFoundation1793720000000 implements MigrationInterface {
  name = 'CreateAcademicWorkflowFoundation1793720000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "academic_assignments" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "section_id" uuid NOT NULL,
      "title_ar" varchar(255) NOT NULL, "title_en" varchar(255) NOT NULL,
      "brief_ar" text NOT NULL, "brief_en" text NOT NULL, "due_at" timestamptz NOT NULL,
      "max_points" integer NOT NULL, "allow_late" boolean NOT NULL DEFAULT false,
      "status" varchar(16) NOT NULL DEFAULT 'draft', "created_by_user_id" uuid NOT NULL,
      "created_at" timestamptz NOT NULL DEFAULT now(), "updated_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "PK_academic_assignments" PRIMARY KEY ("id"),
      CONSTRAINT "FK_academic_assignments_section" FOREIGN KEY ("section_id") REFERENCES "academic_sections"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_academic_assignments_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "CHK_academic_assignments_points" CHECK ("max_points" >= 0),
      CONSTRAINT "CHK_academic_assignments_status" CHECK ("status" IN ('draft','published','closed'))
    )`);
    await queryRunner.query(`CREATE INDEX "idx_academic_assignments_section_due" ON "academic_assignments" ("section_id","due_at")`);
    await queryRunner.query(`CREATE TABLE "academic_assignment_submissions" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "assignment_id" uuid NOT NULL, "student_user_id" uuid NOT NULL,
      "private_object_key" varchar(500) NOT NULL, "status" varchar(16) NOT NULL DEFAULT 'submitted',
      "awarded_points" integer, "feedback" text, "graded_by_user_id" uuid,
      "submitted_at" timestamptz NOT NULL DEFAULT now(), "graded_at" timestamptz,
      CONSTRAINT "PK_academic_assignment_submissions" PRIMARY KEY ("id"),
      CONSTRAINT "FK_assignment_submissions_assignment" FOREIGN KEY ("assignment_id") REFERENCES "academic_assignments"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_assignment_submissions_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_assignment_submissions_grader" FOREIGN KEY ("graded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
    )`);
    await queryRunner.query(`CREATE UNIQUE INDEX "uq_academic_assignment_submission_active" ON "academic_assignment_submissions" ("assignment_id","student_user_id")`);

    await queryRunner.query(`CREATE TABLE "academic_attendance_sessions" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "section_id" uuid NOT NULL, "starts_at" timestamptz NOT NULL,
      "closed_at" timestamptz, "created_by_user_id" uuid NOT NULL, "created_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "PK_academic_attendance_sessions" PRIMARY KEY ("id"),
      CONSTRAINT "FK_attendance_session_section" FOREIGN KEY ("section_id") REFERENCES "academic_sections"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_attendance_session_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
    )`);
    await queryRunner.query(`CREATE INDEX "idx_academic_attendance_section_starts" ON "academic_attendance_sessions" ("section_id","starts_at")`);
    await queryRunner.query(`CREATE TABLE "academic_attendance_records" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "session_id" uuid NOT NULL, "student_user_id" uuid NOT NULL,
      "status" varchar(16) NOT NULL, "notes" text, "recorded_by_user_id" uuid NOT NULL,
      "recorded_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "PK_academic_attendance_records" PRIMARY KEY ("id"),
      CONSTRAINT "FK_attendance_record_session" FOREIGN KEY ("session_id") REFERENCES "academic_attendance_sessions"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_attendance_record_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_attendance_record_recorder" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "CHK_academic_attendance_status" CHECK ("status" IN ('present','late','absent','excused'))
    )`);
    await queryRunner.query(`CREATE UNIQUE INDEX "uq_academic_attendance_session_student" ON "academic_attendance_records" ("session_id","student_user_id")`);

    await queryRunner.query(`CREATE TABLE "academic_grade_appeals" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "student_user_id" uuid NOT NULL, "academic_record_id" uuid NOT NULL,
      "reason" text NOT NULL, "status" varchar(16) NOT NULL DEFAULT 'submitted', "reviewed_by_user_id" uuid,
      "decision_notes" text, "submitted_at" timestamptz NOT NULL DEFAULT now(), "resolved_at" timestamptz,
      CONSTRAINT "PK_academic_grade_appeals" PRIMARY KEY ("id"),
      CONSTRAINT "FK_academic_appeal_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "CHK_academic_appeal_status" CHECK ("status" IN ('submitted','under_review','accepted','rejected','resolved'))
    )`);
    await queryRunner.query(`CREATE INDEX "idx_academic_grade_appeals_student_status" ON "academic_grade_appeals" ("student_user_id","status")`);

    await queryRunner.query(`CREATE TABLE "academic_integrity_violations" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "student_user_id" uuid NOT NULL, "section_id" uuid,
      "attempt_id" uuid, "violation_type" varchar(64) NOT NULL, "description" text NOT NULL,
      "status" varchar(16) NOT NULL DEFAULT 'reported', "reported_by_user_id" uuid NOT NULL,
      "reviewed_by_user_id" uuid, "decision_notes" text,
      "reported_at" timestamptz NOT NULL DEFAULT now(), "resolved_at" timestamptz,
      CONSTRAINT "PK_academic_integrity_violations" PRIMARY KEY ("id"),
      CONSTRAINT "FK_academic_violation_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "FK_academic_violation_reporter" FOREIGN KEY ("reported_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "CHK_academic_violation_status" CHECK ("status" IN ('reported','under_review','confirmed','dismissed','resolved'))
    )`);
    await queryRunner.query(`CREATE INDEX "idx_academic_integrity_violations_student_status" ON "academic_integrity_violations" ("student_user_id","status")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['academic_assignment_submissions','academic_assignments','academic_attendance_records','academic_attendance_sessions','academic_grade_appeals','academic_integrity_violations']) {
      const hasRows = await queryRunner.query(`SELECT EXISTS(SELECT 1 FROM "${table}" LIMIT 1) AS present`);
      if (hasRows[0]?.present) throw new Error(`Cannot revert academic workflow migration: ${table} contains records`);
    }
    await queryRunner.query(`DROP TABLE "academic_integrity_violations"`);
    await queryRunner.query(`DROP TABLE "academic_grade_appeals"`);
    await queryRunner.query(`DROP TABLE "academic_attendance_records"`);
    await queryRunner.query(`DROP TABLE "academic_attendance_sessions"`);
    await queryRunner.query(`DROP TABLE "academic_assignment_submissions"`);
    await queryRunner.query(`DROP TABLE "academic_assignments"`);
  }
}
