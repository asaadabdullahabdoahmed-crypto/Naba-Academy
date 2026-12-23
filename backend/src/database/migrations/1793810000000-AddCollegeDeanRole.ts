import { MigrationInterface, QueryRunner } from 'typeorm';

/** Registers the role only; grants and assignments require a later scoped workflow. */
export class AddCollegeDeanRole1793810000000 implements MigrationInterface {
  name = 'AddCollegeDeanRole1793810000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "roles" ("code", "name_ar", "name_en", "is_system")
      VALUES ('college_dean', 'عميد الكلية', 'College Dean', true)
      ON CONFLICT ("code") DO NOTHING;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Foreign keys intentionally block rollback if assignments or grants exist.
    await queryRunner.query(`DELETE FROM "roles" WHERE "code" = 'college_dean';`);
  }
}
