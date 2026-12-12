import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAssessmentPrivacyAndConsent1793730000000 implements MigrationInterface {
  name = 'AddAssessmentPrivacyAndConsent1793730000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "examination_attempts"
      ADD "consent_accepted" boolean NOT NULL DEFAULT false,
      ADD "consent_version" varchar(64),
      ADD "consent_accepted_at" timestamptz,
      ADD "identity_review_status" varchar(16) NOT NULL DEFAULT 'pending',
      ADD "identity_reviewed_by_user_id" uuid,
      ADD "identity_reviewed_at" timestamptz`);
    await queryRunner.query(`ALTER TABLE "examination_attempts"
      ADD CONSTRAINT "FK_examination_attempts_identity_reviewer" FOREIGN KEY ("identity_reviewed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT`);
    await queryRunner.query(`ALTER TABLE "examination_attempts"
      ADD CONSTRAINT "CHK_examination_attempts_identity_review" CHECK ("identity_review_status" IN ('pending','verified','rejected'))`);
    await queryRunner.query(`ALTER TABLE "examination_proctor_events" ADD "retention_until" timestamptz`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasRows = await queryRunner.query(`SELECT EXISTS(SELECT 1 FROM "examination_attempts" WHERE "consent_accepted" = true OR "identity_review_status" <> 'pending' LIMIT 1) AS present`);
    if (hasRows[0]?.present) throw new Error('Cannot revert assessment privacy migration: consent or identity records exist');
    await queryRunner.query(`ALTER TABLE "examination_proctor_events" DROP COLUMN "retention_until"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP CONSTRAINT "CHK_examination_attempts_identity_review"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP CONSTRAINT "FK_examination_attempts_identity_reviewer"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP COLUMN "identity_reviewed_at"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP COLUMN "identity_reviewed_by_user_id"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP COLUMN "identity_review_status"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP COLUMN "consent_accepted_at"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP COLUMN "consent_version"`);
    await queryRunner.query(`ALTER TABLE "examination_attempts" DROP COLUMN "consent_accepted"`);
  }
}
