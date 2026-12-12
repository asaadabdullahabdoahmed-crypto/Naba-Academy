import { MigrationInterface, QueryRunner } from 'typeorm';

export class HardenAssessmentConcurrency1793740000000 implements MigrationInterface {
  name = 'HardenAssessmentConcurrency1793740000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_examination_active_attempt" ON "examination_attempts" ("examination_id", "student_user_id") WHERE "status" = 'in_progress'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_examination_active_attempt"`);
  }
}
