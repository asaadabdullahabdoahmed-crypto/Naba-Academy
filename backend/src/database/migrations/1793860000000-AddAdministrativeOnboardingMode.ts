import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAdministrativeOnboardingMode1793860000000 implements MigrationInterface {
  name = 'AddAdministrativeOnboardingMode1793860000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" ADD COLUMN "onboarding_mode" varchar(6) NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_onboarding_mode"
      CHECK ("onboarding_mode" IS NULL OR "onboarding_mode" IN ('direct', 'invite'))
    `);
    // Recover pending invitations created by Block 41 before this migration.
    await queryRunner.query(`
      UPDATE "users" u SET "onboarding_mode" = 'invite'
      WHERE u."account_status" IN ('pending_verification', 'disabled')
        AND u."email_verified_at" IS NULL
        AND EXISTS (
          SELECT 1 FROM "user_account_status_events" e
          WHERE e."user_id" = u."id"
            AND e."previous_status" IS NULL
            AND e."reason" = 'Administrative account creation (invite)'
        )
    `);
    // Existing direct-mode credentials which have never been changed are temporary.
    await queryRunner.query(`
      UPDATE "users" u SET "onboarding_mode" = 'direct'
      WHERE u."password_changed_at" IS NULL
        AND EXISTS (
          SELECT 1 FROM "user_account_status_events" e
          WHERE e."user_id" = u."id"
            AND e."previous_status" IS NULL
            AND e."reason" = 'Administrative account creation (direct)'
        )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Rolling back with live onboarding accounts would remove their login protection.
    const rows = await queryRunner.query(
      'SELECT 1 FROM "users" WHERE "onboarding_mode" IS NOT NULL LIMIT 1',
    );
    if (rows.length) {
      throw new Error('Complete or resolve pending administrative onboarding before rollback.');
    }
    await queryRunner.query('ALTER TABLE "users" DROP CONSTRAINT "CHK_users_onboarding_mode"');
    await queryRunner.query('ALTER TABLE "users" DROP COLUMN "onboarding_mode"');
  }
}
