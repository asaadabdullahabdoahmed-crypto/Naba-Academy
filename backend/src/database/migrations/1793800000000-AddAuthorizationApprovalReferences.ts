import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAuthorizationApprovalReferences1793800000000 implements MigrationInterface {
  name = 'AddAuthorizationApprovalReferences1793800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "role_permissions"
        ADD COLUMN IF NOT EXISTS "approval_reference" varchar(120) NULL;
      ALTER TABLE "user_role_assignments"
        ADD COLUMN IF NOT EXISTS "approval_reference" varchar(120) NULL;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [existing] = (await queryRunner.query(`
      SELECT
        EXISTS (
          SELECT 1 FROM "role_permissions"
          WHERE "approval_reference" IS NOT NULL
        ) AS "role_grants_exist",
        EXISTS (
          SELECT 1 FROM "user_role_assignments"
          WHERE "approval_reference" IS NOT NULL
        ) AS "role_assignments_exist"
    `)) as Array<{ role_grants_exist: boolean; role_assignments_exist: boolean }>;
    if (existing?.role_grants_exist || existing?.role_assignments_exist) {
      throw new Error(
        'Refusing to remove authorization approval references while they are in use.',
      );
    }

    await queryRunner.query(`
      ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "approval_reference";
      ALTER TABLE "user_role_assignments" DROP COLUMN IF EXISTS "approval_reference";
    `);
  }
}
